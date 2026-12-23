package com.familiarplace.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.admin.DeviceAdminReceiver;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

/**
 * Watches the phone's own lock screen. Android tells a device admin app with
 * the "watch login" policy (res/xml/lock_watch_admin.xml) about every wrong and
 * right PIN, pattern or password. It never learns what was typed.
 *
 * After WRONG_IN_A_ROW wrong tries in a row, the help screen opens over the lock
 * screen through a full-screen notification (apps can't start a screen from the
 * background themselves). A correct unlock starts the count again.
 *
 * Android has no way for an app to replace the lock screen itself; this is as
 * close as it allows.
 */
public class LockWatchAdmin extends DeviceAdminReceiver {

    /** Matches RememberMe's own lock: the 4th wrong PIN in a row opens help. */
    static final int WRONG_IN_A_ROW = 4;
    /** Wrong tries further apart than this don't add up. */
    private static final long SEQUENCE_GAP_MS = 10 * 60 * 1000L;

    private static final String CHANNEL = "lock_watch";
    private static final int NOTIFICATION_ID = 2;
    private static final String PREFS = "familiar_place";
    private static final String KEY_COUNT = "lock_watch_count";
    private static final String KEY_LAST = "lock_watch_last";

    @Override
    @SuppressWarnings("deprecation") // the (context, intent, user) form calls this one; this one also covers Android 7
    public void onPasswordFailed(Context context, Intent intent) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        long now = System.currentTimeMillis();
        int count = now - prefs.getLong(KEY_LAST, 0) > SEQUENCE_GAP_MS ? 1 : prefs.getInt(KEY_COUNT, 0) + 1;
        if (count >= WRONG_IN_A_ROW) {
            showHelp(context);
            count = 0; // a further run of wrong tries opens help again
        }
        prefs.edit().putInt(KEY_COUNT, count).putLong(KEY_LAST, now).apply();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onPasswordSucceeded(Context context, Intent intent) {
        reset(context);
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager != null) manager.cancel(NOTIFICATION_ID);
    }

    @Override
    public void onDisabled(Context context, Intent intent) {
        reset(context);
    }

    private static void reset(Context context) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().remove(KEY_COUNT).remove(KEY_LAST).apply();
    }

    static ComponentName component(Context context) {
        return new ComponentName(context, LockWatchAdmin.class);
    }

    static boolean isActive(Context context) {
        DevicePolicyManager dpm = context.getSystemService(DevicePolicyManager.class);
        return dpm != null && dpm.isAdminActive(component(context));
    }

    static void deactivate(Context context) {
        DevicePolicyManager dpm = context.getSystemService(DevicePolicyManager.class);
        if (dpm != null && dpm.isAdminActive(component(context))) dpm.removeActiveAdmin(component(context));
    }

    /** Android 14 and later let people turn full-screen notifications off per app. */
    static boolean canShowFullScreen(Context context) {
        if (Build.VERSION.SDK_INT < 34) return true;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        return manager != null && manager.canUseFullScreenIntent();
    }

    static void showHelp(Context context) {
        if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;
        if (Build.VERSION.SDK_INT >= 26) {
            // High importance is what lets a full-screen notification open its screen straight away.
            NotificationChannel channel =
                new NotificationChannel(CHANNEL, "Help after wrong PINs", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("Opens help over the lock screen after several wrong tries.");
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            channel.setShowBadge(false);
            channel.setSound(null, null);
            channel.enableVibration(false);
            manager.createNotificationChannel(channel);
        }
        Intent open = new Intent(context, LockHelpActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent help =
            PendingIntent.getActivity(context, 1, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        // Generic words on purpose: anyone can read a lock-screen notification.
        Notification notification = new NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_help)
            .setContentTitle(context.getString(R.string.app_name))
            .setContentText("Tap for help")
            .setContentIntent(help)
            .setFullScreenIntent(help, true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setAutoCancel(true)
            // Both needed for the screen to open (tried on Android 16): its own group, so Android doesn't fold it in
            // with the always-there "Tap for help", and no setSilent. The channel already has no sound or vibration.
            .setGroup(CHANNEL)
            .setTimeoutAfter(SEQUENCE_GAP_MS)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .build();
        manager.notify(NOTIFICATION_ID, notification);
    }
}
