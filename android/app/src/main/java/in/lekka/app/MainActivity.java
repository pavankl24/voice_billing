package in.lekka.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.google.firebase.FirebaseApp;
import com.google.firebase.FirebaseOptions;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // The phone-login plugin needs Firebase when the app starts. It is set up by
        // android/app/google-services.json; a build without that file must still open
        // (phone login then says it isn't set up).
        if (FirebaseApp.getApps(this).isEmpty()) {
            FirebaseApp.initializeApp(
                this,
                new FirebaseOptions.Builder().setApplicationId("1:1:android:1").setApiKey("not-set-up").setProjectId("not-set-up").build()
            );
        }
        registerPlugin(LekkaSpeechPlugin.class); // Android's speech recogniser for the web code
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
