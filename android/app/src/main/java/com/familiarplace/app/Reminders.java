package com.familiarplace.app;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import java.util.Calendar;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Plan reminders: a notification when something in the plan starts. The web app
 * passes in weekly times (src/lib/reminders.ts); this keeps them and sets one
 * alarm at a time, for whichever comes next, so reminders carry on when
 * RememberMe isn't open. Alarms are lost on a restart and wrong after a clock
 * change, so both set the next one again.
 */
public class Reminders extends BroadcastReceiver {

    private static final String ACTION_DUE = "com.familiarplace.app.REMINDER_DUE";
    private static final String CHANNEL = "plan_reminders";
    /** Notification ids from here up; 1 and 2 are the lock-screen help ones. */
    private static final int FIRST_ID = 100;
    private static final String PREFS = "familiar_place";
    private static final String KEY_RULES = "reminder_rules";
    private static final String KEY_NEXT = "reminder_next";
    /** Matches how long Today shows something as "Now". Later than this, a reminder would only confuse. */
    private static final long CURRENT_MS = 30 * 60 * 1000L;

    @Override
    public void onReceive(Context context, Intent intent) {
        if (ACTION_DUE.equals(intent.getAction())) showDue(context);
        scheduleNext(context);
    }

    /** Replaces the saved times. An empty list turns reminders off. */
    static void setRules(Context context, JSONArray rules) {
        prefs(context).edit().putString(KEY_RULES, rules.toString()).apply();
        scheduleNext(context);
    }

    /** False when Android would hold alarms back (from Android 12, on-time alarms need the person's OK). */
    static boolean canBeExact(Context context) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        return Build.VERSION.SDK_INT < 31 || (alarms != null && alarms.canScheduleExactAlarms());
    }

    static void scheduleNext(Context context) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        if (alarms == null) return;
        long now = System.currentTimeMillis();
        long next = Long.MAX_VALUE;
        JSONArray rules = rules(context);
        for (int i = 0; i < rules.length(); i++) next = Math.min(next, nextTime(rules.optJSONObject(i), now));

        PendingIntent due = PendingIntent.getBroadcast(
            context,
            0,
            new Intent(context, Reminders.class).setAction(ACTION_DUE),
            PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT
        );
        alarms.cancel(due);
        prefs(context).edit().putLong(KEY_NEXT, next).apply();
        if (next == Long.MAX_VALUE) return;
        if (canBeExact(context)) alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, due);
        else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, due);
    }

    /** The first time after `after` that this rule falls on, or MAX_VALUE. */
    static long nextTime(JSONObject rule, long after) {
        JSONArray days = rule == null ? null : rule.optJSONArray("days");
        if (days == null) return Long.MAX_VALUE;
        int minutes = rule.optInt("minutes");
        long from = Math.max(after, rule.optLong("notBefore") - 1);
        // Only something on one day has an end.
        long until = rule.optLong("until", Long.MAX_VALUE);
        Calendar at = Calendar.getInstance();
        at.setTimeInMillis(from);
        at.set(Calendar.HOUR_OF_DAY, minutes / 60);
        at.set(Calendar.MINUTE, minutes % 60);
        at.set(Calendar.SECOND, 0);
        at.set(Calendar.MILLISECOND, 0);
        // Eight days, so a weekly time that has just passed finds next week's.
        for (int i = 0; i < 8 && at.getTimeInMillis() < until; i++) {
            if (at.getTimeInMillis() > from) {
                for (int d = 0; d < days.length(); d++) {
                    // Calendar counts Sunday as 1; the web app counts it as 0.
                    if (days.optInt(d, -1) == at.get(Calendar.DAY_OF_WEEK) - 1) return at.getTimeInMillis();
                }
            }
            at.add(Calendar.DAY_OF_MONTH, 1);
        }
        return Long.MAX_VALUE;
    }

    private static void showDue(Context context) {
        long due = prefs(context).getLong(KEY_NEXT, Long.MAX_VALUE);
        long late = System.currentTimeMillis() - due;
        if (late < 0 || late > CURRENT_MS) return;
        JSONArray rules = rules(context);
        for (int i = 0; i < rules.length(); i++) {
            JSONObject rule = rules.optJSONObject(i);
            if (nextTime(rule, due - 1) == due) show(context, FIRST_ID + i, rule.optString("text"), CURRENT_MS - late);
        }
    }

    private static void show(Context context, int id, String text, long forMs) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null || !LockHelpNotifier.canPost(context)) return;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel channel =
                new NotificationChannel(CHANNEL, "Plan reminders", NotificationManager.IMPORTANCE_HIGH);
            channel.setDescription("When something in the plan starts.");
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            channel.enableVibration(true);
            manager.createNotificationChannel(channel);
        }
        Intent open = new Intent(context, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent tap =
            PendingIntent.getActivity(context, 2, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        // Public on purpose: the words are generic unless the helper chose "Say what it is".
        Notification notification = new NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_help)
            .setContentTitle(text)
            .setContentText("Tap to see today's plan.")
            .setContentIntent(tap)
            .setAutoCancel(true)
            // Otherwise Android groups it with the silent "Tap for help" one, and it makes no sound.
            .setGroup(CHANNEL + id)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setTimeoutAfter(Math.max(1, forMs))
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .build();
        manager.notify(id, notification);
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static JSONArray rules(Context context) {
        try {
            return new JSONArray(prefs(context).getString(KEY_RULES, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }
}
