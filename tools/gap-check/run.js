// node run.js hooked-page.html cases.json out.json  (Playwright: walks each case and measures the layout)
const { chromium } = require('playwright'); const fs = require('fs');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1600, height: 1000 } });
  p.on('pageerror', e => console.log('ERR', e.message));
  await p.goto('file://' + process.argv[2]); await p.waitForTimeout(1200);
  const cases = JSON.parse(fs.readFileSync(process.argv[3])); const out = [];
  for (const c of cases) {
    const r = await p.evaluate(c => { const t = performance.now(); let path; try { path = __H.walk(c.o, c.seed, c.steps, c.down); } catch (e) { return { err: String(e && e.stack || e) }; } const ms = performance.now() - t; return { path, ms: Math.round(ms), m: __H.met(), f: __H.fresh() }; }, c);
    out.push({ c, ...r });
  }
  fs.writeFileSync(process.argv[4], JSON.stringify(out)); await b.close();
})();
