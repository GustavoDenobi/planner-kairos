package com.d9digital.leitormusical;

import android.content.Intent;
import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(IncomingFilesPlugin.class);
        registerPlugin(SaveFilePlugin.class);
        if (savedInstanceState != null) {
            // O sistema recriou a tela: o arquivo recebido já foi tratado da primeira vez.
            setIntent(new Intent(Intent.ACTION_MAIN));
        }
        super.onCreate(savedInstanceState);
    }
}
