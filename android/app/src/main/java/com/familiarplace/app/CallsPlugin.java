package com.familiarplace.app;

import android.Manifest;
import android.app.Activity;
import android.app.KeyguardManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Calls someone with one tap. See src/lib/calls.ts.
 *
 * Android never shows the dialer's number pad over a locked phone, so from the
 * lock-screen help a "tel:" link does nothing. A direct call does work there,
 * once phone calls have been allowed for RememberMe.
 */
@CapacitorPlugin(name = "Calls", permissions = { @Permission(alias = "phone", strings = { Manifest.permission.CALL_PHONE }) })
public class CallsPlugin extends Plugin {

    @PluginMethod
    public void status(PluginCall call) {
        resolveAllowed(call);
    }

    /** Only asked for from Helper setup, never in the moment someone needs to call. */
    @PluginMethod
    public void allow(PluginCall call) {
        if (getPermissionState("phone") == PermissionState.GRANTED) resolveAllowed(call);
        else requestPermissionForAlias("phone", call, "answered");
    }

    @PermissionCallback
    private void answered(PluginCall call) {
        resolveAllowed(call);
    }

    private void resolveAllowed(PluginCall call) {
        JSObject result = new JSObject();
        result.put("allowed", getPermissionState("phone") == PermissionState.GRANTED);
        call.resolve(result);
    }

    @PluginMethod
    public void call(PluginCall call) {
        Uri number = Uri.fromParts("tel", call.getString("phone", ""), null);
        Activity activity = getActivity();
        activity.runOnUiThread(() -> {
            if (getPermissionState("phone") == PermissionState.GRANTED) {
                try {
                    activity.startActivity(new Intent(Intent.ACTION_CALL, number));
                    call.resolve();
                    return;
                } catch (ActivityNotFoundException | SecurityException e) {
                    // Fall through to the number pad.
                }
            }
            showNumberPad(activity, number);
            call.resolve();
        });
    }

    /** On a locked phone, asks to unlock first: the number pad can't show before that. */
    private static void showNumberPad(Activity activity, Uri number) {
        KeyguardManager keyguard = activity.getSystemService(KeyguardManager.class);
        if (Build.VERSION.SDK_INT < 26 || keyguard == null || !keyguard.isKeyguardLocked()) {
            dial(activity, number);
            return;
        }
        keyguard.requestDismissKeyguard(activity, new KeyguardManager.KeyguardDismissCallback() {
            @Override
            public void onDismissSucceeded() {
                dial(activity, number);
            }
        });
    }

    private static void dial(Activity activity, Uri number) {
        try {
            activity.startActivity(new Intent(Intent.ACTION_DIAL, number));
        } catch (ActivityNotFoundException e) {
            // A tablet with no phone app: the screen shows the number to dial instead.
        }
    }
}
