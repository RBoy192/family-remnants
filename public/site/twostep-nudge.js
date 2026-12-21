/* Offers 2 Factor Authentication once an owner has put a few people in their tree (it used to be asked at sign-up,
 * which made the first step longer). A small card in the corner: "Set it up" opens /security, "Not now" hides it for
 * good on this device. Only for signed-in owners who haven't turned it on; never while the first-run steps are open. */
(function () {
  "use strict";
  var F = window.__fr, S = window.__SITE || {};
  if (!F || !S.user || S.user.two || S.mode !== "owner" || S.coOwner || F.RO) return;
  var KEY = "fr-2fa-nudge";
  var T = function (s) { return window.__i18n && window.__i18n.t ? window.__i18n.t(s) : s; };
  try { if (localStorage.getItem(KEY)) return; } catch (e) { return; }
  var iv = setInterval(function () {
    if (document.hidden || (window.__frOnboard && window.__frOnboard.active) || document.querySelector(".fro-coach,.fro-sc")) return;
    var n = F.state && F.state.people ? F.state.people.length : 0;
    if (n < 5) return;
    clearInterval(iv); show();
  }, 4000);
  function show() {
    var c = document.createElement("div"); c.setAttribute("role", "status");
    c.style.cssText = "position:fixed;left:16px;bottom:16px;z-index:9300;max-width:min(340px,calc(100vw - 32px));background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:14px;padding:14px 16px;box-shadow:0 10px 40px #0003;font:14px/1.45 Inter,system-ui,sans-serif";
    var b = document.createElement("b"); b.style.cssText = "display:block;font:600 17px 'Source Serif 4',Georgia,serif;margin-bottom:4px"; b.textContent = T("Add an extra lock to your account?");
    var p = document.createElement("span"); p.style.color = "var(--mute)"; p.textContent = T("Your tree is growing. 2 Factor Authentication asks for a code from your phone when you log in. It takes about a minute.");
    var row = document.createElement("div"); row.style.cssText = "display:flex;gap:10px;margin-top:12px;align-items:center";
    var go = document.createElement("a"); go.href = "/security"; go.textContent = T("Set it up");
    go.style.cssText = "background:var(--fern);color:var(--fernink);border-radius:10px;padding:8px 16px;font:600 14px Inter,sans-serif;text-decoration:none";
    var no = document.createElement("button"); no.type = "button"; no.textContent = T("Not now");
    no.style.cssText = "background:none;border:0;color:var(--mute);font:14px Inter,sans-serif;cursor:pointer;padding:8px 4px";
    function done() { try { localStorage.setItem(KEY, "1"); } catch (e) {} c.remove(); }
    no.onclick = done; go.onclick = function () { try { localStorage.setItem(KEY, "1"); } catch (e) {} };
    row.append(go, no); c.append(b, p, row); document.body.appendChild(c);
  }
})();
