// node render.js style widthPx aspect(h/w) gens out.(png|jpg)
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
(async () => {
  const [style, wpx, asp, gens, out] = process.argv.slice(2);
  const W = +wpx, H = Math.round(W * +asp);
  const b = await chromium.launch({ args: ['--allow-file-access-from-files', '--js-flags=--max-old-space-size=8000'] });
  const p = await b.newPage();
  p.on('console', m => console.log('[page]', m.text())); p.on('pageerror', e => console.log('[err]', e.message));
  await p.goto('file://' + path.resolve(__dirname, 'harness.html'));
  const t = await p.evaluate(([s, W, H, g]) => window.go(s, W, H, g), [style, W, H, +gens]);
  const jpg = out.endsWith('.jpg');
  const b64 = await p.evaluate(([t, q]) => window.blobB64(t, q), [jpg ? 'image/jpeg' : 'image/png', 0.93]);
  fs.writeFileSync(out, Buffer.from(b64, 'base64'));
  console.log(style, W + 'x' + H, 'render ms', Math.round(t), '->', out);
  await b.close();
})();
