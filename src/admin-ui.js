// The site owner's page (/admin), laid out as full-width tabs: Overview, Accounts, Traffic, Trees and sharing, Plans,
// Feedback, Storage, Security and system, Tools. This file only builds the frame, the Accounts table (search, filter, sort,
// CSV) and the shared client script. The numbers come from admin-stats.js and the feedback tab from feedback.js.
//
// Privacy: owner-only page. Everything shown is an aggregate, except the Accounts table, which lists the owner's own users
// (name, email, counts) the way the old list did. No family data (names of people, tree contents) is ever read here.

import { ADMIN_FEEDBACK_HTML, ADMIN_FEEDBACK_CSS, ADMIN_FEEDBACK_JS } from "./feedback.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// JSON that is safe inside a <script type="application/json"> block
const safeJson = (o) => JSON.stringify(o).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");

const TABS = [
  ["overview", "Overview"], ["accounts", "Accounts"], ["traffic", "Traffic"], ["trees", "Trees and sharing"],
  ["plans", "Plans and billing"], ["feedback", "Feedback"], ["storage", "Storage and backups"], ["security", "Security and system"], ["tools", "Tools"],
];

export const ADMIN_CSS = `
body{place-items:start center!important;grid-template-columns:minmax(0,1fr)!important;padding:14px clamp(8px,2vw,28px)!important}
.adm [hidden]{display:none!important}.adm>a>.mark{display:none}.adm th.n{text-align:right}.adm .h3{margin-top:10px}
main.card.adm{max-width:1560px;padding:20px clamp(14px,2.4vw,36px) 40px}
.adm h1{text-align:left;font-size:1.6rem;margin:0}.adm .sub{text-align:left}
.adm .atop{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding-right:52px;margin:0 0 12px}
.adm .atop img{width:40px;height:40px}.adm .atop .ttl{flex:1;min-width:180px}.adm .atop small{display:block;color:var(--muted);font-size:.82rem}
.adm .atop a{color:var(--fern);font-size:.9rem}
.adm .tabs2{display:flex;gap:4px;overflow-x:auto;border-bottom:1px solid var(--line);margin:0 -4px 20px;padding:0 4px;position:sticky;top:0;background:var(--card);z-index:6;scrollbar-width:thin}
.adm .tabs2 button{flex:none;font:600 .9rem Inter,system-ui,sans-serif;padding:11px 14px;border:0;border-bottom:3px solid transparent;background:none;color:var(--muted);cursor:pointer;white-space:nowrap}
.adm .tabs2 button:hover{color:var(--ink)}.adm .tabs2 button[aria-selected=true]{color:var(--ink);border-bottom-color:var(--fern)}
.adm .tabs2 .bdg{display:inline-block;min-width:18px;padding:0 5px;margin-left:6px;border-radius:9px;background:var(--fern);color:var(--fern-ink);font-size:.72rem;line-height:18px;text-align:center}
.adm .pane[hidden]{display:none}
.adm .stats{grid-template-columns:repeat(auto-fill,minmax(190px,1fr))}
.adm .grid2{grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr))}
.adm input[type=search],.adm select{display:inline-block;width:auto;margin:0;height:36px;padding:0 10px;border:1px solid var(--line);border-radius:6px;background:var(--field);color:var(--ink);font:14px Inter,system-ui,sans-serif}
.adm input[type=search]{min-width:min(100%,240px);flex:1 1 220px;max-width:420px}
.adm .tbar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0 12px}.adm .tbar .cnt{color:var(--muted);font-size:.85rem;margin-left:auto}
.adm .btn{height:34px;padding:0 12px;font-size:13px}
.adm .tw{overflow-x:auto;border:1px solid var(--line);border-radius:8px}
.adm table{width:100%;border-collapse:collapse;font-size:.88rem}.adm th{position:sticky;top:0;text-align:left;font:600 .76rem Inter,system-ui,sans-serif;letter-spacing:.04em;text-transform:uppercase;color:var(--muted);padding:9px 12px;background:var(--paper);border-bottom:1px solid var(--line);white-space:nowrap;cursor:pointer;user-select:none}
.adm th[aria-sort]::after{content:" \\25B2";font-size:.65rem}.adm th[aria-sort=descending]::after{content:" \\25BC"}
.adm td{padding:9px 12px;border-bottom:1px solid var(--line);vertical-align:top}.adm tr:last-child td{border-bottom:0}.adm tbody tr:hover{background:var(--hover)}
.adm td.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.adm td:nth-child(2){white-space:nowrap}.adm td small{display:block;color:var(--muted)}
.adm td .nm{font:600 .98rem "Source Serif 4",Georgia,serif}.adm td .em{overflow-wrap:anywhere}
.adm .pill{display:inline-block;padding:1px 8px;border-radius:999px;font-size:.74rem;font-weight:600;border:1px solid var(--line);white-space:nowrap}.adm .pill.plus{background:color-mix(in srgb,var(--gold) 20%,transparent);border-color:var(--gold)}.adm .pill.seat{background:color-mix(in srgb,var(--fern) 14%,transparent);border-color:var(--fern)}
.adm .acts{display:flex;gap:6px;flex-wrap:wrap}.adm .rbox td{background:var(--paper)}
.adm .more{display:block;margin:12px auto 0}
.adm .kv .hr{visibility:hidden}.adm .toolc{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))}.adm .toolc>div{border:1px solid var(--line);border-radius:10px;padding:14px 16px}.adm .toolc h3{margin:0 0 4px;font:600 1rem "Source Serif 4",Georgia,serif}.adm .toolc p{margin:0 0 10px;color:var(--muted);font-size:.86rem}
@media(max-width:640px){main.card.adm{padding:14px 12px 30px}.adm .stats{grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}.adm .tbar .cnt{margin-left:0;width:100%}.adm .atop .ttl{min-width:0}}
@media print{.adm .tabs2,.adm .tbar,.adm .acts{display:none}.adm .pane[hidden]{display:block}}
${ADMIN_FEEDBACK_CSS}`;

const FILTERS = [["", "Everyone"], ["plus", "Plus, paying"], ["seat", "Plus, shared seat"], ["free", "Free"], ["notree", "No tree yet"], ["limit", "Free, near the 250-person limit"], ["store", "Using 80%+ of file space"], ["inactive", "Not logged in for 30+ days"], ["norec", "No recovery code"], ["no2fa", "No 2 Factor Authentication"], ["new7", "Joined in the last 7 days"]];
const SORTS = [["joined-", "Newest first"], ["joined+", "Oldest first"], ["last-", "Logged in most recently"], ["last+", "Logged in longest ago"], ["trees-", "Most trees"], ["people-", "Most people"], ["bytes-", "Most file space"], ["name+", "Name A to Z"]];

function accountsPane(resetHours) {
  return `<div class="tbar"><input type="search" id="aQ" placeholder="Search name or email" aria-label="Search accounts" autocomplete="off">
<select id="aF" aria-label="Filter accounts">${FILTERS.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join("")}</select>
<select id="aS" aria-label="Sort accounts">${SORTS.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join("")}</select>
<button type="button" class="btn" id="aX">Export CSV</button><span class="cnt" id="aC"></span></div>
<div class="tw"><table><thead><tr><th data-s="name">Account</th><th data-s="joined">Joined</th><th data-s="last">Last login</th><th data-s="trees" class="n">Trees</th><th data-s="people" class="n">People</th><th data-s="bytes" class="n">Files</th><th data-s="plan">Plan</th><th>Security</th><th></th></tr></thead><tbody id="aB"></tbody></table></div>
<button type="button" class="btn more" id="aM" hidden>Show more</button>
<p class="sm">Password reset links are for someone who forgot their password and lost their recovery code. Make a link and send it to them yourself, by text or in person. It works once, for ${resetHours} hours. Only make one for someone you're sure is the account's owner.</p>
<p class="err" id="err" role="alert"></p>`;
}

function toolsPane() {
  return `<div class="toolc">
<div><h3>Accounts spreadsheet</h3><p>Every account with its dates, counts, plan and security settings, as a CSV file you can open in a spreadsheet.</p><button type="button" class="btn" id="tA">Download accounts CSV</button></div>
<div><h3>Daily numbers</h3><p>Visits, new accounts and new trees for each of the last 30 days.</p><button type="button" class="btn" id="tD">Download daily CSV</button></div>
<div><h3>Feedback spreadsheet</h3><p>Opens the Feedback tab. Use its Export CSV button; it respects the filter and search you set there.</p><button type="button" class="btn" id="tF">Go to Feedback</button></div>
<div><h3>Refresh the numbers</h3><p>Numbers are read when the page loads. Reload to see the newest.</p><button type="button" class="btn" id="tR">Reload now</button></div>
<div><h3>Quick links</h3><p><a href="/account">My trees</a> · <a href="/download">Download page</a> · <a href="/feedback">Feedback form</a> · <a href="/privacy">Privacy</a> · <a href="/terms">Terms</a></p></div>
<div><h3>Print this tab</h3><p>Prints the tab you are on without the controls.</p><button type="button" class="btn" id="tP">Print</button></div>
</div>`;
}

const ADMIN_JS = String.raw`
(function(){
var $=function(i){return document.getElementById(i)};
function csv(name,head,rows){var q=function(v){v=v==null?"":String(v);if(/^[=+\-@\t\r]/.test(v))v="'"+v;return /[",\n\r]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v};
var t=[head].concat(rows).map(function(r){return r.map(q).join(",")}).join("\r\n"),b=new Blob(["\ufeff"+t],{type:"text/csv;charset=utf-8"}),a=document.createElement("a");
a.href=URL.createObjectURL(b);a.download="family-remnants-"+name+"-"+new Date().toISOString().slice(0,10)+".csv";document.body.appendChild(a);a.click();setTimeout(function(){URL.revokeObjectURL(a.href);a.remove()},500)}
window.frCsv=csv;
// ---- tabs
var tabs=[].slice.call(document.querySelectorAll(".tabs2 button")),panes=[].slice.call(document.querySelectorAll(".pane"));
function show(id,push){if(!$("p-"+id))id="overview";tabs.forEach(function(b){b.setAttribute("aria-selected",b.dataset.pane===id);b.tabIndex=b.dataset.pane===id?0:-1});panes.forEach(function(p){p.hidden=p.id!=="p-"+id});
if(push!==false)history.replaceState(null,"","#"+id);document.title=tabs.filter(function(b){return b.dataset.pane===id})[0].textContent.replace(/\d+$/,"")+" · Site owner · Family Remnants"}
tabs.forEach(function(b,i){b.onclick=function(){show(b.dataset.pane)};b.onkeydown=function(e){var d=e.key==="ArrowRight"?1:e.key==="ArrowLeft"?-1:0;if(d){var n=tabs[(i+d+tabs.length)%tabs.length];n.focus();show(n.dataset.pane);e.preventDefault()}}});
addEventListener("hashchange",function(){show(location.hash.slice(1),false)});show(location.hash.slice(1)||"overview",false);
// ---- accounts
var D=JSON.parse($("accD").textContent),A=D.accounts,ME=D.me,shown=50,F={q:"",f:"",s:"joined-"};
var PL={plus:"Plus",seat:"Plus seat",free:"Free"};
function ago(iso){if(!iso)return"not recorded";var d=Math.floor((Date.now()-Date.parse(iso))/864e5);if(!(d>=1))return"today";if(d<31)return d+(d===1?" day ago":" days ago");if(d<365){var m=Math.floor(d/30);return m+(m===1?" month ago":" months ago")}var y=Math.floor(d/365);return y+(y===1?" year ago":" years ago")}
function mb(n){return n>=1073741824?(n/1073741824).toFixed(1)+" GB":n>=1048576?(n/1048576).toFixed(n>=10485760?0:1)+" MB":n>=1024?Math.round(n/1024)+" KB":n?n+" B":"0"}
var cap=function(a){return a.plan==="free"?20971520:10737418240};
var tests={plus:function(a){return a.plan==="plus"},seat:function(a){return a.plan==="seat"},free:function(a){return a.plan==="free"},notree:function(a){return!a.trees},limit:function(a){return a.plan==="free"&&a.people>=200},store:function(a){return a.bytes>=.8*cap(a)},inactive:function(a){return!a.last||Date.now()-Date.parse(a.last)>2592e6},norec:function(a){return!a.rec},no2fa:function(a){return!a.tfa},new7:function(a){return Date.now()-Date.parse(a.joined)<7*864e5+864e5}};
function list(){var q=F.q.toLowerCase(),r=A.filter(function(a){return(!q||(a.name+" "+a.email).toLowerCase().indexOf(q)>-1)&&(!F.f||tests[F.f](a))}),k=F.s.slice(0,-1),dir=F.s.slice(-1)==="+"?1:-1;
r.sort(function(a,b){var x,y;if(k==="name"){x=(a.name||a.email).toLowerCase();y=(b.name||b.email).toLowerCase();return x<y?-dir:x>y?dir:0}
if(k==="plan"){var o={plus:0,seat:1,free:2};x=o[a.plan];y=o[b.plan]}else if(k==="joined"||k==="last"){x=a[k]||"";y=b[k]||"";if(k==="last"){x=x?Date.parse(x):0;y=y?Date.parse(y):0}}else{x=a[k];y=b[k]}
return x<y?-dir:x>y?dir:0});return r}
function td(tr,cls,txt){var c=document.createElement("td");if(cls)c.className=cls;if(txt!=null)c.textContent=txt;tr.appendChild(c);return c}
function small(c,t){var s=document.createElement("small");s.textContent=t;c.appendChild(s)}
function draw(){var r=list(),B=$("aB");B.textContent="";$("aC").textContent=r.length+" of "+A.length+" accounts";
r.slice(0,shown).forEach(function(a){var tr=document.createElement("tr"),c=td(tr),n=document.createElement("span");n.className="nm";n.textContent=a.name||a.email;c.appendChild(n);
if(a.name){var e=document.createElement("small");e.className="em";e.textContent=a.email;c.appendChild(e)}
td(tr,"",a.joined);var l=td(tr,"",ago(a.last));if(a.last)l.title=a.last.slice(0,16).replace("T"," ")+" UTC";
td(tr,"n",a.trees);td(tr,"n",a.people);var f=td(tr,"n",mb(a.bytes));if(a.bytes>=.8*cap(a))f.style.color="var(--err)";
var p=td(tr),pl=document.createElement("span");pl.className="pill "+a.plan;pl.textContent=PL[a.plan]+(a.interval?" · "+a.interval+"ly":"");p.appendChild(pl);
var s=td(tr);s.textContent=(a.rec?"Recovery code":"No recovery code");small(s,a.tfa?"2 Factor on":"2 Factor off");
var ac=td(tr),w=document.createElement("div");w.className="acts";var b1=document.createElement("button");b1.type="button";b1.className="btn";b1.textContent="Make reset link";b1.onclick=function(){reset(a,b1,tr)};w.appendChild(b1);
if(a.id!==ME){var b2=document.createElement("button");b2.type="button";b2.className="btn ghost danger";b2.textContent="Delete account";b2.onclick=function(){del(a,b2,tr)};w.appendChild(b2)}ac.appendChild(w);B.appendChild(tr)});
$("aM").hidden=r.length<=shown;document.querySelectorAll("th[data-s]").forEach(function(h){var k=F.s.slice(0,-1);if(h.dataset.s===k)h.setAttribute("aria-sort",F.s.slice(-1)==="+"?"ascending":"descending");else h.removeAttribute("aria-sort")});$("aS").value=[].some.call($("aS").options,function(o){return o.value===F.s})?F.s:$("aS").value}
$("aQ").oninput=function(e){F.q=e.target.value.trim();shown=50;draw()};$("aF").onchange=function(e){F.f=e.target.value;shown=50;draw()};$("aS").onchange=function(e){F.s=e.target.value;draw()};
$("aM").onclick=function(){shown+=100;draw()};
document.querySelectorAll("th[data-s]").forEach(function(h){h.onclick=function(){var k=h.dataset.s,cur=F.s.slice(0,-1);F.s=k+(cur===k&&F.s.slice(-1)==="-"?"+":cur===k?"-":(k==="name"||k==="plan"?"+":"-"));draw()}});
function acsv(){csv("accounts",["Name","Email","Joined","Last login","Trees","People","File bytes","Plan","Billing interval","Recovery code saved","2 Factor on"],list().map(function(a){return[a.name,a.email,a.joined,a.last,a.trees,a.people,a.bytes,a.plan,a.interval,a.rec?"yes":"no",a.tfa?"yes":"no"]}))}
$("aX").onclick=acsv;$("tA").onclick=acsv;
$("tD").onclick=function(){csv("daily",["Day","Visits","New accounts","New trees"],D.days.map(function(d){return[d.day,d.visits,d.accounts,d.trees]}))};
$("tF").onclick=function(){show("feedback")};$("tR").onclick=function(){location.reload()};$("tP").onclick=function(){print()};
async function reset(a,b,tr){b.disabled=true;$("err").textContent="";
try{var j=await post("/api/admin/reset",{user:a.id}),nx=tr.nextElementSibling,box;
if(!nx||!nx.classList.contains("rbox")){box=document.createElement("tr");box.className="rbox";var c=document.createElement("td");c.colSpan=9;box.appendChild(c);tr.after(box)}else box=nx;
var until=new Date(j.expires).toLocaleString(undefined,{weekday:"short",hour:"numeric",minute:"2-digit"}),c2=box.firstChild;c2.textContent="";
var w=document.createElement("div");w.className="rlink";var i=document.createElement("input");i.type="text";i.readOnly=true;i.setAttribute("aria-label","Reset link");i.value=j.url;var cp=document.createElement("button");cp.type="button";cp.className="btn pri";cp.textContent="Copy";w.appendChild(i);w.appendChild(cp);c2.appendChild(w);
var nt=document.createElement("p");nt.className="rnote";nt.textContent="Send this to "+a.email+" yourself. It works once, until "+until+". Making another link switches this one off.";c2.appendChild(nt);
cp.onclick=function(){i.select();(navigator.clipboard?navigator.clipboard.writeText(j.url):Promise.reject()).then(function(){cp.textContent="Copied";setTimeout(function(){cp.textContent="Copy"},1600)},function(){document.execCommand("copy")})};
i.focus();i.select();b.textContent="Make a new link";b.disabled=false}
catch(x){$("err").textContent=x.message;b.disabled=false}}
async function del(a,b,tr){var v=prompt("This permanently deletes "+a.email+" and any trees only they own. It can't be undone.\n\nType their email to confirm:");if(v===null)return;b.disabled=true;$("err").textContent="";
try{await post("/api/admin/delete",{user:a.id,confirm:v});A.splice(A.indexOf(a),1);draw()}catch(x){$("err").textContent=x.message;b.disabled=false}}
draw();
})();`;

// stats = the object adminStats() returns; user = the signed-in owner; post = POST_JSON helper source
export function adminPageHtml(stats, user, resetHours) {
  const panes = {
    overview: stats.panels.overview + stats.note,
    accounts: accountsPane(resetHours),
    traffic: stats.panels.traffic,
    trees: stats.panels.trees,
    plans: stats.panels.plans,
    feedback: ADMIN_FEEDBACK_HTML,
    storage: stats.panels.storage,
    security: stats.panels.security,
    tools: toolsPane(),
  };
  const nav = `<div class="tabs2" role="tablist" aria-label="Site owner sections">${TABS.map(([id, l]) => `<button type="button" role="tab" data-pane="${id}" aria-selected="false" aria-controls="p-${id}">${esc(l)}${id === "feedback" ? `<span class="bdg" id="fbBadge"${stats.fbUnread ? "" : " hidden"}>${stats.fbUnread || ""}</span>` : ""}</button>`).join("")}</div>`;
  const data = { accounts: stats.accounts, days: stats.series.days, me: user.id };
  return `${stats.css}
<div class="atop"><a href="/" aria-label="Family Remnants home"><img src="/logo.svg" alt=""></a><div class="ttl"><h1>Site owner</h1><small>Numbers read at <span id="asof"></span></small></div><a href="/account">← My trees</a></div>
${nav}
${TABS.map(([id]) => `<section class="pane" id="p-${id}" role="tabpanel" hidden>${panes[id]}</section>`).join("\n")}
<script type="application/json" id="accD">${safeJson(data)}</script>`;
}

export const ADMIN_SCRIPT = (postJson) => `${postJson}
document.getElementById("asof").textContent=new Date().toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});
${ADMIN_JS}
${ADMIN_FEEDBACK_JS}`;
