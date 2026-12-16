const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
(async () => {
  const [W, gens, out, lay] = [+process.argv[2], +process.argv[3], process.argv[4], process.argv[5] || '{"titleBottom":0,"foot":52}'];
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] }); const p = await b.newPage();
  p.on('pageerror', e => console.log('[err]', e.message));
  await p.goto('file://' + path.resolve(__dirname, 'harness.html'));
  const geo = await p.evaluate(async ([W, g, lay]) => {
    const c = document.createElement('canvas'); c.width = W; c.height = W * 1.5; const o = {};
    await PosterArt.render(c, 'arbor', { people: samplePeople(g, 11) }, { gen: g, guide: true, layout: JSON.parse(lay), out: o });
    window.__c = c; return o;
  }, [W, gens, lay]);
  const b64 = await p.evaluate(() => window.__c.toDataURL('image/jpeg', 0.9).split(',')[1]);
  fs.writeFileSync(out, Buffer.from(b64, 'base64')); fs.writeFileSync(out + '.json', JSON.stringify(geo));
  await b.close();
})();
