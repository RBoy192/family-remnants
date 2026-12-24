// Loads the starter page in a headless browser and fails on script errors or console errors.
//   needs playwright-core (CI installs it with --no-save) and a Chrome/Chromium: CHROME_PATH, or the "chrome" channel.
//   node tools/build-page.mjs && node tools/smoke-test.mjs
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const root = path.resolve("public");
const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (p === "/" || p === "/start") p = "/index.html";
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
}).listen(0);
await new Promise((r) => server.once("listening", r));
const url = `http://127.0.0.1:${server.address().port}/start`;

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ["--no-sandbox"] } : { channel: "chrome", args: ["--no-sandbox"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const problems = [];
page.on("pageerror", (e) => problems.push("script error: " + String(e.message).split("\n")[0].slice(0, 160)));
// "Failed to load resource" is the static server having no /api/*: expected here. Everything else on the console that is an error counts.
page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) problems.push("console error: " + m.text().slice(0, 160)); });
await page.goto(url, { waitUntil: "load" });
await page.waitForTimeout(2500);
const info = await page.evaluate(() => ({ cards: document.querySelectorAll(".card, [class*=card]").length, title: document.title, body: document.body.innerText.length }));
if (info.body < 50) problems.push("page looks empty");
await browser.close(); server.close();
console.log(`Smoke test: ${url.replace(/:\d+/, ":PORT")} loaded, ${info.body} characters of text, ${problems.length} problem(s)`);
for (const p of problems) console.log("::error title=Smoke test::" + p);
process.exit(problems.length ? 1 : 0);
