// Emulator check: run the page's own "open this link" function and see that a browser (not the app) comes to the front.
import { execSync } from "node:child_process";
const sh = (c) => execSync(c, { encoding: "utf8" });
const unix = sh("adb shell cat /proc/net/unix");
const m = unix.match(/webview_devtools_remote_\d+/);
if (!m) { console.log("SMOKE-OPEN FAIL: no debuggable webview"); process.exit(1); }
sh(`adb forward tcp:9222 localabstract:${m[0]}`);
const tabs = await (await fetch("http://127.0.0.1:9222/json")).json();
const ws = new WebSocket(tabs.find((t) => t.webSocketDebuggerUrl).webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
ws.send(JSON.stringify({ id: 1, method: "Runtime.evaluate", params: { expression: 'typeof window.__frOpenUrl==="function" ? (window.__frOpenUrl("https://familyremnants.com/download"), "called") : "missing"', userGesture: true } }));
const reply = await new Promise((r) => (ws.onmessage = (e) => r(e.data)));
console.log("evaluate:", reply);
await new Promise((r) => setTimeout(r, 8000));
console.log("browser:", sh("adb shell cmd package resolve-activity --brief -a android.intent.action.VIEW -d https://familyremnants.com/download || true"));
console.log("log:", sh("adb logcat -d | grep -E 'Capacitor|START u0|ActivityNotFound|chrome' | tail -25 || true"));
const top = sh('adb shell dumpsys window | grep -E mCurrentFocus || true');
console.log("front:", top);
sh("adb exec-out screencap -p > shot-2.png");
if (/com\.familyremnants\.app/.test(top) || !top.trim()) { console.log("SMOKE-OPEN FAIL: the app is still in front"); process.exit(1); }
console.log("SMOKE-OPEN OK");
process.exit(0);
