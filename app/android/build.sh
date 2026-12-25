#!/usr/bin/env bash
# Builds the Android app (an installable .apk) from the offline tree page. Run from app/android.
# Needs: Node 20+, Java 21 and the Android SDK (all on the GitHub Actions Ubuntu runner).
# Output: app/android/dist/FamilyRemnants.apk
set -euo pipefail
: "${ANDROID_KEYSTORE_FILE:?set ANDROID_KEYSTORE_FILE (path to the signing keystore, see README)}"
: "${ANDROID_KEYSTORE_PASSWORD:?}" "${ANDROID_KEY_PASSWORD:?}" "${ANDROID_KEY_ALIAS:?}"
cd "$(dirname "$0")"
VERSION_NAME="${VERSION_NAME:-1.0.0}"
VERSION_CODE="${VERSION_CODE:-1}"

# the npm registry sometimes serves a damaged download (EINTEGRITY); retry with a clean cache
for try in 1 2 3; do
  npm ci && break
  [ "$try" = 3 ] && exit 1
  echo "npm ci failed (try $try), clearing the npm cache and retrying"
  npm cache clean --force || true
  sleep $((try * 10))
done
node ../tools/build-www.mjs

rm -rf android dist
npx cap add android
# the app's picture: the gold tree on navy, in every size the phone asks for
RES=android/app/src/main/res
cp -r ../brand/android-icons/. "$RES/"

# edge-to-edge phones draw apps under the status bar and the gesture bar: keep the page between them
cat > android/app/src/main/java/com/familyremnants/app/MainActivity.java <<'JAVA'
package com.familyremnants.app;

import android.graphics.Color;
import android.os.Bundle;
import android.view.View;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import com.getcapacitor.WebViewListener;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
  private boolean hooked = false;
  private long lastFix = 0;

  /* if Android throws the page's renderer away in the background, start the screen over instead of showing nothing */
  @Override
  public void onStart() {
    super.onStart();
    if (!hooked && getBridge() != null) {
      hooked = true;
      getBridge().addWebViewListener(new WebViewListener() {
        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
          runOnUiThread(() -> recreate());
          return true;
        }
      });
    }
  }

  /* coming back from another app or a dark screen: repaint, and if the page is gone or empty, load it again */
  @Override
  public void onResume() {
    super.onResume();
    if (getBridge() == null) return;
    final WebView wv = getBridge().getWebView();
    if (wv == null) return;
    wv.postDelayed(() -> {
      wv.invalidate();
      final boolean[] answered = { false };
      try {
        wv.evaluateJavascript("(function(){var b=document.body;return !!(b&&b.children.length>0&&location.href.indexOf('about:')!==0)})()", v -> {
          answered[0] = true;
          if (!"true".equals(v)) fixPage(wv);
        });
      } catch (Exception e) { fixPage(wv); }
      wv.postDelayed(() -> { if (!answered[0]) fixPage(wv); }, 2500);
    }, 300);
  }

  private void fixPage(WebView wv) {
    long now = System.currentTimeMillis();
    if (now - lastFix < 8000) return;
    lastFix = now;
    String u = wv.getUrl();
    if (u == null || u.startsWith("about:")) wv.loadUrl(getBridge().getServerUrl());
    else wv.reload();
  }

  @Override
  public void onCreate(Bundle savedInstanceState) {
    registerPlugin(AppUpdatePlugin.class);
    super.onCreate(savedInstanceState);
    try { UpdateCheckService.schedule(this); } catch (Exception e) { /* the update check must never stop the app from opening */ }
    View root = findViewById(android.R.id.content);
    root.setBackgroundColor(Color.parseColor("#F7F3EC"));
    WindowCompat.getInsetsController(getWindow(), root).setAppearanceLightStatusBars(true);
    ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
      Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
      Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
      v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
      return WindowInsetsCompat.CONSUMED;
    });
  }
}
JAVA
cp native/AppUpdatePlugin.java native/UpdateCheckService.java android/app/src/main/java/com/familyremnants/app/
# what the page may ask of the phone: camera (snap an old photo), microphone (voice memories)
MAN=android/app/src/main/AndroidManifest.xml
sed -i 's#<application#<uses-permission android:name="android.permission.CAMERA" />\n    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />\n    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />\n    <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />\n    <uses-permission android:name="android.permission.RECORD_AUDIO" />\n    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />\n    <uses-feature android:name="android.hardware.camera" android:required="false" />\n    <uses-feature android:name="android.hardware.microphone" android:required="false" />\n    <application#' "$MAN"
# Android 11+ hides other apps unless asked: without this the phone can't find a browser to open links in
sed -i 's#<application#<queries>\n        <intent><action android:name="android.intent.action.VIEW" /><data android:scheme="https" /></intent>\n        <intent><action android:name="android.intent.action.VIEW" /><data android:scheme="http" /></intent>\n    </queries>\n    <application#' "$MAN"
# the background check for new versions
sed -i 's#</application>#<service android:name=".UpdateCheckService" android:permission="android.permission.BIND_JOB_SERVICE" android:exported="false" />\n    </application>#' "$MAN"
sed -i "s/versionCode [0-9]*/versionCode $VERSION_CODE/; s/versionName \"[^\"]*\"/versionName \"$VERSION_NAME\"/" android/app/build.gradle

npx cap sync android
(cd android && ./gradlew --no-daemon assembleRelease)

# sign: the same key every time, so a new version installs over the old one and keeps the tree
BT="$(ls -d "${ANDROID_HOME:-${ANDROID_SDK_ROOT:-$HOME/Android/Sdk}}"/build-tools/* | sort -V | tail -1)"
mkdir -p dist
UNSIGNED="$(ls android/app/build/outputs/apk/release/*.apk | head -1)"
"$BT/zipalign" -f -p 4 "$UNSIGNED" dist/aligned.apk
"$BT/apksigner" sign --ks "$ANDROID_KEYSTORE_FILE" --ks-pass env:ANDROID_KEYSTORE_PASSWORD --key-pass env:ANDROID_KEY_PASSWORD --ks-key-alias "$ANDROID_KEY_ALIAS" --out dist/FamilyRemnants.apk dist/aligned.apk
rm -f dist/aligned.apk dist/*.idsig
"$BT/apksigner" verify dist/FamilyRemnants.apk
ls -la dist
