package ch.duartesantos.opengym;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(InstallPlugin.class);
        registerPlugin(PrintPlugin.class);
        registerPlugin(WidgetBridgePlugin.class);
        registerPlugin(LiveCardPlugin.class);
        registerPlugin(HeartRatePlugin.class);
        registerPlugin(SpeechPlugin.class);
        registerPlugin(AppIconPlugin.class);
        registerPlugin(ReminderSoundPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
