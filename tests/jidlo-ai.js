// Smoke scénář: jidlo-ai – odhad jídla z popisu i z fotky (demo AI): stopky během odhadu, „hotovo za X s“, fotka zmenšená na 768 px
const { chromium } = require('playwright'); const SP = process.env.OUT;
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); await p.clock.install({ time: new Date(process.env.FAKE_NOW) });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/TUNNEL|Failed to load/.test(m.text())) errs.push(m.text()); });
  await p.goto(process.env.DEMO_URL); await p.waitForTimeout(700);
  // popis
  await p.click('#btnText'); await p.fill('#f-foodText', 'kuře s rýží 200 g'); await p.click('#btnTextGo');
  await p.waitForTimeout(150); const during = await p.textContent('#aiStatus');
  await p.waitForTimeout(1200); const after = await p.textContent('#aiStatus');
  await p.locator('#aiBox').screenshot({ path: SP + '/j1_ai.png' });
  // fotka 2000×1500 → zmenšit
  await p.click('#aiCancel').catch(() => {});
  const big = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 2000; c.height = 1500; const g = c.getContext('2d'); g.fillStyle = '#c84'; g.fillRect(0, 0, 2000, 1500); return c.toDataURL('image/jpeg', 0.9).split(',')[1]; });
  await p.setInputFiles('#f-gallery', { name: 'jidlo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(big, 'base64') }); await p.waitForTimeout(1300);
  const photo = await p.evaluate(() => new Promise(r => { const i = document.getElementById('aiImg'); const im = new Image(); im.onload = () => r({ w: im.naturalWidth, h: im.naturalHeight, status: document.getElementById('aiStatus').textContent }); im.src = i.src; }));
  console.log(JSON.stringify({ during, after, photo, errs }, null, 1)); await b.close(); })();
