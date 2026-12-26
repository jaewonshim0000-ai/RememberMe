package com.familiarplace.app;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Intent;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;

/** Lets the web app fill in the Home Screen button, and hear when it's tapped. See src/lib/widget.ts. */
@CapacitorPlugin(name = "HelpWidget")
public class HelpWidgetPlugin extends Plugin {

    @Override
    public void load() {
        tapped(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        tapped(intent);
    }

    private void tapped(Intent intent) {
        if (intent == null || !HelpWidget.HELP.equals(intent.getAction())) return;
        // Once only: Android hands the same intent back if it has to rebuild the screen.
        intent.setAction(Intent.ACTION_MAIN);
        notifyListeners("help", new JSObject(), true);
    }

    @PluginMethod
    public void show(PluginCall call) {
        try {
            HelpWidget.save(getContext(), call.getString("name", ""), call.getString("photo", ""));
            call.resolve();
        } catch (IOException | IllegalArgumentException e) {
            call.reject("The photo couldn't be saved.", e);
        }
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(new JSObject().put("added", HelpWidget.isAdded(getContext())));
    }

    /** Opens Android's own "Add to Home screen" question. */
    @PluginMethod
    public void add(PluginCall call) {
        AppWidgetManager manager = AppWidgetManager.getInstance(getContext());
        boolean asked =
            Build.VERSION.SDK_INT >= 26 &&
            manager.isRequestPinAppWidgetSupported() &&
            manager.requestPinAppWidget(new ComponentName(getContext(), HelpWidget.class), null, null);
        call.resolve(new JSObject().put("asked", asked));
    }
}
