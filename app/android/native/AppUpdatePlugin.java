package com.familyremnants.app;

import android.Manifest;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import androidx.core.app.ActivityCompat;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

// Lets the page update the app from inside the app: download the new .apk from familyremnants.com, check it against
// the checksum the website published, then hand it to Android's own installer (which asks for one confirming tap).
@CapacitorPlugin(name = "AppUpdate")
public class AppUpdatePlugin extends Plugin {
  private static final String PREFIX = "https://familyremnants.com/download/";

  private File apkFile() {
    File dir = new File(getContext().getCacheDir(), "update");
    dir.mkdirs();
    return new File(dir, "Family-Remnants-Update.apk");
  }

  @PluginMethod
  public void download(final PluginCall call) {
    final String url = call.getString("url", "");
    final String want = call.getString("sha256", "").trim().toLowerCase();
    if (url == null || !url.startsWith(PREFIX)) { call.reject("That address is not allowed."); return; }
    if (want.length() != 64) { call.reject("The website did not give a way to check this download, so it was not installed."); return; }
    new Thread(new Runnable() {
      @Override public void run() {
        try {
          HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
          c.setConnectTimeout(20000);
          c.setReadTimeout(30000);
          long total = c.getContentLengthLong();
          File out = apkFile();
          MessageDigest md = MessageDigest.getInstance("SHA-256");
          long done = 0, last = 0;
          InputStream in = c.getInputStream();
          FileOutputStream fo = new FileOutputStream(out);
          try {
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) > 0) {
              fo.write(buf, 0, n);
              md.update(buf, 0, n);
              done += n;
              long now = System.currentTimeMillis();
              if (now - last > 150) {
                last = now;
                JSObject o = new JSObject();
                o.put("done", done);
                o.put("total", total);
                notifyListeners("progress", o);
              }
            }
          } finally {
            fo.close();
            in.close();
          }
          StringBuilder hex = new StringBuilder();
          for (byte b : md.digest()) hex.append(String.format("%02x", b));
          if (!hex.toString().equals(want)) {
            out.delete();
            call.reject("The download did not match what the website published, so it was not installed.");
            return;
          }
          JSObject o = new JSObject();
          o.put("done", done);
          o.put("total", done);
          notifyListeners("progress", o);
          call.resolve();
        } catch (Exception e) {
          call.reject("Could not download the update: " + e.getMessage());
        }
      }
    }).start();
  }

  @PluginMethod
  public void canInstall(PluginCall call) {
    JSObject o = new JSObject();
    o.put("allowed", getContext().getPackageManager().canRequestPackageInstalls());
    call.resolve(o);
  }

  // Android asks each app for permission to install other apps; this opens that one switch for this app
  @PluginMethod
  public void allowInstall(PluginCall call) {
    Context ctx = getContext();
    Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.getPackageName()));
    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    ctx.startActivity(i);
    call.resolve();
  }

  @PluginMethod
  public void install(PluginCall call) {
    Context ctx = getContext();
    File f = apkFile();
    if (!f.exists()) { call.reject("The update file is missing. Download it again."); return; }
    if (!ctx.getPackageManager().canRequestPackageInstalls()) { call.reject("Installing is not allowed for this app yet."); return; }
    Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", f);
    Intent i = new Intent(Intent.ACTION_VIEW);
    i.setDataAndType(uri, "application/vnd.android.package-archive");
    i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
    ctx.startActivity(i);
    call.resolve();
  }

  // ---- "Update available" notifications ----
  @PluginMethod
  public void notifyStatus(PluginCall call) {
    Context ctx = getContext();
    NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
    JSObject o = new JSObject();
    o.put("on", UpdateCheckService.wanted(ctx));
    o.put("allowed", nm != null && nm.areNotificationsEnabled());
    o.put("asked", ctx.getSharedPreferences(UpdateCheckService.PREFS, Context.MODE_PRIVATE).getBoolean("asked", false));
    call.resolve(o);
  }

  @PluginMethod
  public void setNotify(PluginCall call) {
    Context ctx = getContext();
    boolean on = Boolean.TRUE.equals(call.getBoolean("on", true));
    ctx.getSharedPreferences(UpdateCheckService.PREFS, Context.MODE_PRIVATE).edit().putBoolean("notify", on).putBoolean("asked", true).apply();
    if (on) {
      UpdateCheckService.schedule(ctx);
      NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
      if (android.os.Build.VERSION.SDK_INT >= 33 && nm != null && !nm.areNotificationsEnabled()) {
        ActivityCompat.requestPermissions(getActivity(), new String[] { Manifest.permission.POST_NOTIFICATIONS }, 4242);
      }
    }
    call.resolve();
  }

  // true once if the app was opened by tapping the notification
  @PluginMethod
  public void takeLaunchFlag(PluginCall call) {
    Intent i = getActivity().getIntent();
    boolean open = i != null && i.getBooleanExtra("fr_open_update", false);
    if (open) i.removeExtra("fr_open_update");
    JSObject o = new JSObject();
    o.put("open", open);
    call.resolve(o);
  }

  // the app was already running when the notification was tapped
  @Override
  protected void handleOnNewIntent(Intent intent) {
    super.handleOnNewIntent(intent);
    if (intent != null && intent.getBooleanExtra("fr_open_update", false)) {
      intent.removeExtra("fr_open_update");
      notifyListeners("openUpdate", new JSObject());
    }
  }

  // runs the same check the background job runs (used by the emulator test)
  @PluginMethod
  public void checkNow(final PluginCall call) {
    new Thread(new Runnable() {
      @Override public void run() {
        boolean shown = UpdateCheckService.check(getContext());
        JSObject o = new JSObject();
        o.put("notified", shown);
        call.resolve(o);
      }
    }).start();
  }
}
