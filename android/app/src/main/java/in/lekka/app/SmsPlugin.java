package in.lekka.app;

import android.Manifest;
import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.telephony.SmsManager;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import java.util.ArrayList;
import java.util.Arrays;

/**
 * Sends a bill as an SMS from the shop's own SIM, without opening the SMS app.
 *
 * Google Play allows SEND_SMS only to a few kinds of apps, so only a build made with
 * -PphoneSms asks for it (src/phoneSms/AndroidManifest.xml). In every other build available() is false and bills go
 * through Opeska's server instead (docs/MESSAGES.md).
 */
@CapacitorPlugin(name = "OpeskaSms", permissions = { @Permission(strings = { Manifest.permission.SEND_SMS }, alias = "sms") })
public class SmsPlugin extends Plugin {

    private static final long ANSWER_MS = 40000;
    private int next = 0;

    private boolean allowedByThisBuild() {
        try {
            String[] asked = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), PackageManager.GET_PERMISSIONS).requestedPermissions;
            return asked != null && Arrays.asList(asked).contains(Manifest.permission.SEND_SMS) &&
                getContext().getPackageManager().hasSystemFeature(PackageManager.FEATURE_TELEPHONY);
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    @PluginMethod
    public void available(PluginCall call) {
        JSObject r = new JSObject();
        r.put("available", allowedByThisBuild());
        call.resolve(r);
    }

    /** Opeska's page in the phone's settings: after two refusals Android no longer asks by itself. */
    @PluginMethod
    public void openSettings(PluginCall call) {
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getContext().getPackageName(), null));
        getActivity().startActivity(i);
        call.resolve();
    }

    /** Answers once the network has taken every part (or refused one). */
    @PluginMethod
    public void send(PluginCall call) {
        final String to = call.getString("to", ""), text = call.getString("text", "");
        if (!to.matches("\\+?\\d{10,13}") || text.isEmpty()) {
            call.reject("Check the mobile number.");
            return;
        }
        if (!allowedByThisBuild() || getPermissionState("sms") != PermissionState.GRANTED) {
            call.reject("Opeska isn't allowed to send SMS on this phone.");
            return;
        }
        final Context app = getContext().getApplicationContext();
        final String action = app.getPackageName() + ".SMS_SENT." + System.currentTimeMillis() + "." + next++;
        try {
            SmsManager sms = android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.S ? app.getSystemService(SmsManager.class) : SmsManager.getDefault();
            ArrayList<String> parts = sms.divideMessage(text);
            final Handler main = new Handler(Looper.getMainLooper());
            final int[] left = { parts.size() };
            final BroadcastReceiver[] receiver = new BroadcastReceiver[1];
            final Runnable stop = () -> {
                if (left[0] < 0) return;
                left[0] = -1;
                app.unregisterReceiver(receiver[0]);
            };
            final Runnable noAnswer = () -> {
                if (left[0] < 0) return;
                stop.run();
                call.reject("The network didn't answer. Check in the SMS app before sending again.");
            };
            receiver[0] = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) {
                    if (left[0] < 0) return;
                    if (getResultCode() != Activity.RESULT_OK) {
                        main.removeCallbacks(noAnswer);
                        stop.run();
                        call.reject(getResultCode() == SmsManager.RESULT_ERROR_NO_SERVICE || getResultCode() == SmsManager.RESULT_ERROR_RADIO_OFF
                            ? "No mobile signal. The SMS was not sent."
                            : "The SMS was not sent. Check the SIM's balance and SMS pack.");
                    } else if (--left[0] == 0) {
                        main.removeCallbacks(noAnswer);
                        stop.run();
                        call.resolve();
                    }
                }
            };
            ContextCompat.registerReceiver(app, receiver[0], new IntentFilter(action), ContextCompat.RECEIVER_NOT_EXPORTED);
            ArrayList<PendingIntent> sent = new ArrayList<>();
            for (int i = 0; i < parts.size(); i++) {
                sent.add(PendingIntent.getBroadcast(app, i, new Intent(action).setPackage(app.getPackageName()), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_ONE_SHOT));
            }
            main.postDelayed(noAnswer, ANSWER_MS);
            sms.sendMultipartTextMessage(to, null, parts, sent, null);
        } catch (RuntimeException e) {
            call.reject("This phone couldn't send the SMS.");
        }
    }
}
