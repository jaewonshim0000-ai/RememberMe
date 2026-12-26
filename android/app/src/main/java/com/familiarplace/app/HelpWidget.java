package com.familiarplace.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.BitmapShader;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Shader;
import android.util.Base64;
import android.widget.RemoteViews;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;

/**
 * The big button for the Home Screen: "You're Peggy / Tap for help". It shows
 * only what a helper allowed, which the web app hands over (src/lib/widget.ts).
 */
public class HelpWidget extends AppWidgetProvider {

    /** On the intent that opens the app, so it goes straight to help. */
    static final String HELP = "com.familiarplace.app.HELP";
    private static final String PREFS = "familiar_place";
    private static final String KEY_NAME = "widget_name";

    static void save(Context context, String name, String photo) throws IOException {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY_NAME, name).apply();
        File file = photoFile(context);
        if (photo.isEmpty()) file.delete();
        else {
            try (FileOutputStream out = new FileOutputStream(file)) {
                out.write(Base64.decode(photo, Base64.DEFAULT));
            }
        }
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        manager.updateAppWidget(new ComponentName(context, HelpWidget.class), views(context));
    }

    static boolean isAdded(Context context) {
        return AppWidgetManager.getInstance(context).getAppWidgetIds(new ComponentName(context, HelpWidget.class)).length > 0;
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        manager.updateAppWidget(ids, views(context));
    }

    private static File photoFile(Context context) {
        return new File(context.getFilesDir(), "widget.jpg");
    }

    private static RemoteViews views(Context context) {
        String name = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_NAME, "");
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.help_widget);
        views.setTextViewText(R.id.widget_who, name.isEmpty() ? context.getString(R.string.widget_who) : context.getString(R.string.widget_you, name));
        Bitmap photo = BitmapFactory.decodeFile(photoFile(context).getPath());
        if (photo == null) views.setImageViewResource(R.id.widget_photo, R.drawable.widget_house);
        else views.setImageViewBitmap(R.id.widget_photo, round(photo));

        Intent open = new Intent(context, MainActivity.class).setAction(HELP);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        views.setOnClickPendingIntent(
            R.id.widget,
            PendingIntent.getActivity(context, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT)
        );
        return views;
    }

    private static Bitmap round(Bitmap photo) {
        int side = Math.min(photo.getWidth(), photo.getHeight());
        Bitmap circle = Bitmap.createBitmap(side, side, Bitmap.Config.ARGB_8888);
        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        paint.setShader(new BitmapShader(photo, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP));
        new Canvas(circle).drawCircle(side / 2f, side / 2f, side / 2f, paint);
        return circle;
    }
}
