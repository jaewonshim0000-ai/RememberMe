package com.familiarplace.app;

import android.Manifest;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** Lets the web app set the plan's reminder times. See src/lib/reminders.ts. */
@CapacitorPlugin(
    name = "Reminders",
    permissions = { @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }) }
)
public class RemindersPlugin extends Plugin {

    @PluginMethod
    public void set(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        if (enabled && Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notificationsAnswered");
            return;
        }
        apply(call, enabled);
    }

    @PermissionCallback
    private void notificationsAnswered(PluginCall call) {
        apply(call, getPermissionState("notifications") == PermissionState.GRANTED);
    }

    private void apply(PluginCall call, boolean enabled) {
        boolean on = enabled && LockHelpNotifier.canPost(getContext());
        JSArray rules = call.getArray("rules", new JSArray());
        Reminders.setRules(getContext(), on ? rules : new JSArray());
        JSObject result = new JSObject();
        result.put("enabled", on);
        call.resolve(result);
    }

    @PluginMethod
    public void status(PluginCall call) {
        // Asked on the way back from Android's settings, where on-time alarms may just have been allowed.
        Reminders.scheduleNext(getContext());
        JSObject result = new JSObject();
        result.put("notifications", LockHelpNotifier.canPost(getContext()));
        result.put("exact", Reminders.canBeExact(getContext()));
        call.resolve(result);
    }

    @PluginMethod
    public void openExactSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 31) {
            Intent intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
            intent.setData(Uri.parse("package:" + getContext().getPackageName()));
            getActivity().startActivity(intent);
        }
        call.resolve();
    }
}
