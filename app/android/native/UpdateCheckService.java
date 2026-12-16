package com.familyremnants.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.os.Build;
import android.util.Log;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import org.json.JSONObject;

// A few times a day (only when the phone is online) asks familyremnants.com whether a newer build exists and, if so,
// shows an "Update available" notification, even when the app is closed. Tapping it opens the app on the update popup.
public class UpdateCheckService extends JobService {
  static final int JOB_ID = 7001;
  static final String PREFS = "fr_update";
  static final String CHANNEL = "updates";
  static final String TAG = "FRUpdateCheck";

  static void schedule(Context ctx) {
    JobScheduler js = (JobScheduler) ctx.getSystemService(Context.JOB_SCHEDULER_SERVICE);
    if (js == null || js.getPendingJob(JOB_ID) != null) return;
    JobInfo job = new JobInfo.Builder(JOB_ID, new ComponentName(ctx, UpdateCheckService.class))
        .setPeriodic(6L * 60 * 60 * 1000)
        .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
        .setPersisted(true)
        .build();
    js.schedule(job);
  }

  static boolean wanted(Context ctx) {
    return ctx.getSharedPreferences(PREFS, MODE_PRIVATE).getBoolean("notify", true);
  }

  static long myBuild(Context ctx) {
    try {
      PackageInfo pi = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0);
      return Build.VERSION.SDK_INT >= 28 ? pi.getLongVersionCode() : pi.versionCode;
    } catch (Exception e) { return 0; }
  }

  // returns the newest build number the website lists, or -1 if it could not be read
  static long remoteBuild() {
    try {
      HttpURLConnection c = (HttpURLConnection) new URL("https://familyremnants.com/app-version.json").openConnection();
      c.setConnectTimeout(15000);
      c.setReadTimeout(15000);
      InputStream in = c.getInputStream();
      try {
        java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int n;
        while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
        return new JSONObject(bo.toString("UTF-8")).optLong("build", -1);
      } finally { in.close(); }
    } catch (Exception e) {
      Log.i(TAG, "could not check: " + e);
      return -1;
    }
  }

  // runs the check; posts the notification when there is something new, it is wanted and it was not shown for this build yet
  static boolean check(Context ctx) {
    long mine = myBuild(ctx), remote = remoteBuild();
    SharedPreferences p = ctx.getSharedPreferences(PREFS, MODE_PRIVATE);
    boolean newer = remote > mine && mine > 0;
    boolean fresh = p.getLong("notified", 0) < remote;
    Log.i(TAG, "remote=" + remote + " local=" + mine + " newer=" + newer + " wanted=" + wanted(ctx));
    if (!newer || !fresh || !wanted(ctx)) return false;
    NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
    if (nm == null || !nm.areNotificationsEnabled()) return false;
    if (Build.VERSION.SDK_INT >= 26) nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Updates", NotificationManager.IMPORTANCE_DEFAULT));
    Intent open = new Intent(ctx, MainActivity.class).putExtra("fr_open_update", true).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
    PendingIntent pi = PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(ctx, CHANNEL) : new Notification.Builder(ctx);
    b.setSmallIcon(android.R.drawable.stat_sys_download_done)
        .setContentTitle("Update available")
        .setContentText("A new version of Family Remnants is ready. Tap to install it.")
        .setContentIntent(pi)
        .setAutoCancel(true);
    nm.notify(1, b.build());
    p.edit().putLong("notified", remote).apply();
    return true;
  }

  @Override
  public boolean onStartJob(final JobParameters params) {
    new Thread(new Runnable() {
      @Override public void run() {
        try { check(getApplicationContext()); } catch (Exception e) { Log.i(TAG, "failed: " + e); }
        jobFinished(params, false);
      }
    }).start();
    return true;
  }

  @Override
  public boolean onStopJob(JobParameters params) { return true; }
}
