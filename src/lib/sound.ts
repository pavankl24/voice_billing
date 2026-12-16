let ctx: AudioContext | null = null;

/** Short confirmation beep. Higher = item added, lower = warning. */
export function beep(kind: "ok" | "warn" | "start" | "end" = "ok") {
  try {
    ctx ??= new AudioContext();
    const tones: Record<string, number[]> = { ok: [880], warn: [330, 260], start: [660, 990], end: [990, 660, 880] };
    let t = ctx.currentTime;
    for (const f of tones[kind]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      o.type = "sine";
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 0.13);
      t += 0.1;
    }
  } catch {
    /* audio not available */
  }
}

/** Speak a short phrase, in Kannada if the phone has a Kannada voice. */
export function speak(kn: string, en: string) {
  if (!("speechSynthesis" in window)) return;
  const voices = speechSynthesis.getVoices();
  const knVoice = voices.find((v) => v.lang.toLowerCase().startsWith("kn"));
  const u = new SpeechSynthesisUtterance(knVoice ? kn : en);
  if (knVoice) u.voice = knVoice;
  u.lang = knVoice ? "kn-IN" : "en-IN";
  u.rate = 1;
  speechSynthesis.cancel();
  speechSynthesis.speak(u);
}
