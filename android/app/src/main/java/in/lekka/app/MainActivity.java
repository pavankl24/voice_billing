package in.lekka.app;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(LekkaSpeechPlugin.class); // Android's speech recogniser for the web code
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
