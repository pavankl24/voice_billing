package in.lekka.app;

import android.content.res.Configuration;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.PixelFormat;
import android.graphics.drawable.Drawable;
import android.os.Build;
import android.view.View;
import android.view.Window;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * The strips behind the clock and behind the Back / Home buttons, in the app's own colours, with
 * icons that can be read on them. (With a newer web view the page itself reaches under the bars and
 * covers these strips; with an older one Capacitor keeps the page out of them and they would be white.)
 */
@CapacitorPlugin(name = "OpeskaBars")
public class BarsPlugin extends Plugin {

    private int top = Color.WHITE, bottom = Color.WHITE;
    private boolean set;

    @PluginMethod
    public void set(PluginCall call) {
        try {
            top = color(call.getString("top", ""));
            bottom = color(call.getString("bottom", ""));
        } catch (IllegalArgumentException e) {
            call.reject("not a colour");
            return;
        }
        getBridge().executeOnMainThread(() -> {
            set = true;
            paint();
            call.resolve();
        });
    }

    /** "#005A63", or the short "#fff" the web build makes of it */
    private static int color(String css) {
        return Color.parseColor(css.length() == 4 ? css.replaceAll("([0-9a-fA-F])", "$1$1") : css);
    }

    /** Capacitor puts its own colours back when the phone turns or changes to dark mode: ours go on after that. */
    @Override
    protected void handleOnConfigurationChanged(Configuration c) {
        super.handleOnConfigurationChanged(c);
        View decor = getActivity().getWindow().getDecorView();
        decor.post(() -> decor.post(this::paint));
    }

    private static boolean light(int c) {
        return Color.luminance(c) > 0.4;
    }

    private void paint() {
        if (!set) return;
        Window w = getActivity().getWindow();
        View decor = w.getDecorView();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) w.setNavigationBarContrastEnforced(false);
        WindowInsetsControllerCompat icons = WindowCompat.getInsetsController(w, decor);
        icons.setAppearanceLightStatusBars(light(top));
        icons.setAppearanceLightNavigationBars(light(bottom));
        decor.setBackground(new Strips(decor, top, bottom));
    }

    private static final class Strips extends Drawable {

        private final View view;
        private final Paint top = new Paint(), bottom = new Paint();

        Strips(View view, int top, int bottom) {
            this.view = view;
            this.top.setColor(top);
            this.bottom.setColor(bottom);
        }

        @Override
        public void draw(Canvas c) {
            c.drawRect(getBounds(), bottom);
            c.drawRect(getBounds().left, 0, getBounds().right, view.getPaddingTop(), top);
        }

        @Override
        public void setAlpha(int alpha) {}

        @Override
        public void setColorFilter(ColorFilter f) {}

        @Override
        public int getOpacity() {
            return PixelFormat.OPAQUE;
        }
    }
}
