package in.lekka.app;

import android.annotation.SuppressLint;
import android.content.Intent;
import android.media.AudioFormat;
import android.media.AudioRecord;
import android.media.MediaRecorder;
import android.os.ParcelFileDescriptor;
import android.speech.RecognizerIntent;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayDeque;
import java.util.Arrays;

/**
 * Opeska's own microphone, handed to the phone's speech recogniser
 * (RecognizerIntent.EXTRA_AUDIO_SOURCE: from Android 13; tried on older phones too).
 *
 * When Google's recogniser opens the microphone itself it plays a tone each time it starts,
 * stops or hears nothing. Opeska starts it again after every sentence, so ordinary talk at the
 * counter kept beeping. Fed like this, the recogniser plays no tones.
 *
 * The microphone also stays open between two phrases: what is said while one session ends and
 * the next one starts is kept (up to KEEP_MS) and goes to the next session, so no words are lost.
 */
@SuppressLint("InlinedApi") // the extras are only names: a recogniser that doesn't know them ignores them
class MicFeed {

    private static final int RATE = 16000;
    /** 20 ms of 16-bit mono sound */
    private static final int CHUNK = RATE / 50 * 2;
    /** sound kept while no session takes it */
    private static final int KEEP_MS = 3000;
    /** sound waiting for a session that is slow to start (no network yet…) */
    private static final int WAIT_MS = 8000;

    private AudioRecord mic;
    private Thread reader;
    private volatile boolean on;
    private final ArrayDeque<byte[]> queue = new ArrayDeque<>();
    private Session live;
    /** the session before, still handing back what the recogniser left unread */
    private Session ending;

    /** One recogniser session: a pipe the recogniser reads and a thread that fills it. */
    final class Session {
        private final ParcelFileDescriptor read, write;
        private volatile boolean open = true;
        /** bytes put into the recogniser's pipe so far */
        private volatile long sent;
        /** what is left in the pipe was heard another way: the next session must not hear it again */
        private volatile boolean heardElsewhere;

        Session() throws IOException {
            ParcelFileDescriptor[] pipe = ParcelFileDescriptor.createPipe();
            read = pipe[0];
            write = pipe[1];
        }

        void into(Intent intent) {
            intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, read);
            intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1);
            intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT);
            intent.putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, RATE);
        }

        /**
         * Is the recogniser reading this pipe? Words alone don't prove it: a recogniser that ignores the
         * pipe opens the microphone itself (with its tones) and finds words too.
         */
        boolean isRead() {
            try {
                // the stream only looks into the pipe; closing stays with `read`
                return sent - new FileInputStream(read.getFileDescriptor()).available() > RATE / 5;
            } catch (IOException | IllegalStateException e) {
                return false; // already closed
            }
        }

        void heardElsewhere() {
            heardElsewhere = true;
        }

        private void run() {
            try (FileOutputStream out = new ParcelFileDescriptor.AutoCloseOutputStream(write)) {
                while (open) {
                    byte[] b = next(this);
                    if (b == null) break;
                    out.write(b); // waits while the recogniser isn't reading yet
                    sent += b.length;
                }
            } catch (IOException ignored) {
                // the pipe is gone
            }
        }

        /**
         * Sound the recogniser didn't get to before the phrase ended goes to the next session, first in
         * line. (On its own thread: emptying the pipe also frees a writer that waits because it is full.)
         */
        private void handBack() {
            ArrayDeque<byte[]> left = new ArrayDeque<>();
            try (InputStream in = new ParcelFileDescriptor.AutoCloseInputStream(read)) {
                byte[] b = new byte[CHUNK];
                int n;
                while ((n = in.read(b)) > 0) left.addFirst(Arrays.copyOf(b, n)); // ends once the writer has stopped
            } catch (IOException ignored) {
                // nothing left to save
            }
            synchronized (queue) {
                if (on && !heardElsewhere) for (byte[] b : left) queue.addFirst(b);
                if (ending == this) ending = null;
                queue.notifyAll();
            }
        }

        /** The phrase is over; sound from now on is kept for the next session. */
        void finish() {
            synchronized (queue) {
                if (!open) return;
                open = false;
                if (live == this) live = null;
                ending = this;
                queue.notifyAll();
            }
            new Thread(this::handBack, "opeska-mic-rest").start();
        }
    }

    /** A new session on the open microphone; null when the microphone can't be opened. */
    Session session() {
        if (!open()) return null;
        Session before = live;
        if (before != null) before.finish();
        try {
            Session s = new Session();
            synchronized (queue) {
                live = s;
            }
            new Thread(s::run, "opeska-mic-feed").start();
            return s;
        } catch (IOException e) {
            return null;
        }
    }

    private byte[] next(Session s) {
        synchronized (queue) {
            while (s.open && on && (queue.isEmpty() || ending != null)) {
                try {
                    queue.wait();
                } catch (InterruptedException e) {
                    return null;
                }
            }
            return s.open && on ? queue.poll() : null;
        }
    }

    @SuppressLint("MissingPermission") // LekkaSpeechPlugin asks for the microphone before it starts
    private boolean open() {
        if (on) return true;
        int min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        if (min <= 0) return false;
        AudioRecord r;
        try {
            r = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min, CHUNK * 25));
            if (r.getState() != AudioRecord.STATE_INITIALIZED) {
                r.release();
                return false;
            }
            r.startRecording();
        } catch (RuntimeException e) {
            return false;
        }
        mic = r;
        on = true;
        reader = new Thread(() -> read(r), "opeska-mic");
        reader.start();
        return true;
    }

    private void read(AudioRecord r) {
        while (on) {
            byte[] b = new byte[CHUNK];
            int n = r.read(b, 0, CHUNK);
            if (n <= 0) break;
            if (n < CHUNK) b = Arrays.copyOf(b, n);
            synchronized (queue) {
                queue.add(b);
                int max = (live != null ? WAIT_MS : KEEP_MS) / 20;
                while (queue.size() > max) queue.poll();
                queue.notifyAll();
            }
        }
        r.release();
        synchronized (queue) {
            if (mic == r) {
                on = false;
                mic = null;
            }
            queue.notifyAll();
        }
    }

    /** Let the microphone go (mic off, or another app is in front). */
    void close() {
        Session s;
        synchronized (queue) {
            s = live;
            on = false;
            mic = null;
            ending = null;
            queue.clear();
            queue.notifyAll();
        }
        if (s != null) s.finish();
        Thread t = reader;
        reader = null;
        if (t != null) {
            try {
                t.join(300); // the last 20 ms chunk, then the microphone is free
            } catch (InterruptedException ignored) {
                Thread.currentThread().interrupt();
            }
        }
    }
}
