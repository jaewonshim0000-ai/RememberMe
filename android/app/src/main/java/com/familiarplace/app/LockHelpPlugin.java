package com.familiarplace.app;

import android.Manifest;
import android.app.Activity;
import android.app.KeyguardManager;
import android.app.admin.DevicePolicyManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** Lets the web app turn lock-screen help on and off, and leave over-lock mode. See src/lib/lockHelp.ts. */
@CapacitorPlugin(
    name = "LockHelp",
    permissions = { @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }) }
)
public class LockHelpPlugin extends Plugin {

    @PluginMethod
    public void setEnabled(PluginCall call) {
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        if (!enabled) {
            LockHelpNotifier.setEnabled(getContext(), false);
            resolveEnabled(call, false);
            return;
        }
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "notificationsAnswered");
            return;
        }
        enable(call);
    }

    @PermissionCallback
    private void notificationsAnswered(PluginCall call) {
        if (getPermissionState("notifications") == PermissionState.GRANTED) {
            enable(call);
        } else {
            LockHelpNotifier.setEnabled(getContext(), false);
            resolveEnabled(call, false);
        }
    }

    private void enable(PluginCall call) {
        LockHelpNotifier.setEnabled(getContext(), true);
        resolveEnabled(call, LockHelpNotifier.canPost(getContext()));
    }

    private static void resolveEnabled(PluginCall call, boolean enabled) {
        JSObject result = new JSObject();
        result.put("enabled", enabled);
        call.resolve(result);
    }

    /** Help after wrong PINs on the phone's own lock screen (LockWatchAdmin). */
    @PluginMethod
    public void watchStatus(PluginCall call) {
        JSObject result = new JSObject();
        result.put("active", LockWatchAdmin.isActive(getContext()));
        result.put("notifications", LockHelpNotifier.canPost(getContext()));
        result.put("fullScreen", LockWatchAdmin.canShowFullScreen(getContext()));
        call.resolve(result);
    }

    /**
     * Opens Android's own "Activate device admin app?" screen. Only the person
     * holding the phone can say yes there; the web app checks watchStatus again
     * when it comes back to the front.
     */
    @PluginMethod
    public void startWatch(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "watchNotificationsAnswered");
            return;
        }
        askForAdmin(call);
    }

    @PermissionCallback
    private void watchNotificationsAnswered(PluginCall call) {
        // Ask for the admin either way: the status will say if notifications are still off.
        askForAdmin(call);
    }

    private void askForAdmin(PluginCall call) {
        if (!LockWatchAdmin.isActive(getContext())) {
            Intent intent = new Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN);
            intent.putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, LockWatchAdmin.component(getContext()));
            intent.putExtra(
                DevicePolicyManager.EXTRA_ADD_EXPLANATION,
                getContext().getString(R.string.lock_watch_description)
            );
            getActivity().startActivity(intent);
        }
        call.resolve();
    }

    @PluginMethod
    public void stopWatch(PluginCall call) {
        LockWatchAdmin.deactivate(getContext());
        call.resolve();
    }

    /** Android 14 and later: the page where full-screen notifications are allowed for this app. */
    @PluginMethod
    public void openFullScreenSettings(PluginCall call) {
        Intent intent;
        if (Build.VERSION.SDK_INT >= 34) {
            intent = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT);
            intent.setData(Uri.parse("package:" + getContext().getPackageName()));
        } else {
            intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
            intent.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
        }
        try {
            getActivity().startActivity(intent);
        } catch (ActivityNotFoundException e) {
            Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
            fallback.setData(Uri.parse("package:" + getContext().getPackageName()));
            getActivity().startActivity(fallback);
        }
        call.resolve();
    }

    @PluginMethod
    public void isOverLock(PluginCall call) {
        // Fail closed: inside LockHelpActivity always means over-lock, even if the phone was
        // unlocked while the page loaded (the activity can still show over the lock screen later).
        // Tapping the notification on an unlocked phone never gets here: onCreate opens the main app.
        boolean overLock = getActivity() instanceof LockHelpActivity;
        JSObject result = new JSObject();
        result.put("overLock", overLock);
        call.resolve(result);
    }

    @PluginMethod
    public void requestUnlock(PluginCall call) {
        Activity activity = getActivity();
        KeyguardManager keyguard = getContext().getSystemService(KeyguardManager.class);
        if (keyguard == null || !keyguard.isKeyguardLocked()) {
            LockHelpActivity.openMainApp(activity);
            call.resolve();
            return;
        }
        if (Build.VERSION.SDK_INT < 26) {
            // ponytail: Android 7 has no unlock prompt API; the person unlocks the phone themselves.
            call.resolve();
            return;
        }
        activity.runOnUiThread(() ->
            keyguard.requestDismissKeyguard(activity, new KeyguardManager.KeyguardDismissCallback() {
                @Override
                public void onDismissSucceeded() {
                    LockHelpActivity.openMainApp(activity);
                    call.resolve();
                }

                @Override
                public void onDismissCancelled() {
                    call.resolve();
                }

                @Override
                public void onDismissError() {
                    call.resolve();
                }
            })
        );
    }
}
