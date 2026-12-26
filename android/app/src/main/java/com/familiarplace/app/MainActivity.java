package com.familiarplace.app;

import android.content.Intent;
import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(LockHelpPlugin.class);
        registerPlugin(RemindersPlugin.class);
        registerPlugin(CallsPlugin.class);
        registerPlugin(HelpWidgetPlugin.class);
        // Rebuilt after Android cleared it away: the widget tap that first opened it is old news.
        if (savedInstanceState != null && HelpWidget.HELP.equals(getIntent().getAction())) getIntent().setAction(Intent.ACTION_MAIN);
        super.onCreate(savedInstanceState);
        backGoesBackAPage(this, () -> moveTaskToBack(true));
        // Make sure "Tap for help" is on the lock screen whenever it should be.
        if (LockHelpNotifier.isEnabled(this)) LockHelpNotifier.post(this);
    }

    /**
     * Android's back gesture goes back a page, as people expect, instead of leaving
     * RememberMe from any screen. The web app's router still decides what may show,
     * so going back while locked can only reach the help screens.
     */
    static void backGoesBackAPage(BridgeActivity activity, Runnable atFirstPage) {
        activity.getOnBackPressedDispatcher().addCallback(activity, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView web = activity.getBridge().getWebView();
                if (web.canGoBack()) web.goBack();
                else atFirstPage.run();
            }
        });
    }
}
