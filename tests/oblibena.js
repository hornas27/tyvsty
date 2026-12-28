// Smoke scénář: oblibena – rozbalovací oblíbená jídla: pořadí, +, porce, Zpět, úprava, smazání, vrácení dřívějších, bez limitu
const { chromium } = require('playwright'); const SP = process.env.OUT;
(async () => { const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }), p = await c.newPage(), errs = []; p.setDefaultTimeout(5000);
  const ok = (v, t, x) => { if (!v) errs.push('NESEDÍ: ' + t + ' ' + JSON.stringify(x ?? '')); }; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: new Date('2026-11-15T12:00:00') }); await p.goto(process.env.DEMO_URL); await p.waitForTimeout(300);
  await p.evaluate(() => { const m = (n, k, src) => ({ id: n + Math.random(), t: '10:00', name: n, kcal: k, protein: 20, carbs: 30, fat: 10, src: src || 'text' });
    localStorage['tvt-days'] = JSON.stringify({ '2026-11-12': { date: '2026-11-12', kcal: 1, meals: [m('Jídlo 7', 107), m('Jídlo 7', 107), m('Ztracené', 444, 'oblíbené'), m('Častá kaše', 300), m('Častá kaše (2×)', 640)] }, '2026-11-13': { date: '2026-11-13', kcal: 1, meals: [m('Častá kaše (2×)', 640), m('Jednou', 99)] } });
    localStorage['tvt-settings'] = JSON.stringify({ kcalTarget: 4000, favorites: Array.from({ length: 13 }, (_, i) => ({ id: 'f' + i, name: 'Jídlo ' + i, kcal: 100 + i, protein: 10, carbs: 10, fat: 5 })) }); });
  await p.reload(); await p.waitForTimeout(600);
  const T = '2026-11-15', day = () => p.evaluate(k => JSON.parse(localStorage['tvt-days'])[k] || {}, T), favs = () => p.evaluate(() => JSON.parse(localStorage['tvt-settings']).favorites), w = () => p.waitForTimeout(250), names = () => p.$$eval('#favList [data-id] b', x => x.map(e => e.textContent));
  const hTog = (await p.locator('#favBox').boundingBox()).height; ok(hTog < 50 && !await p.isVisible('#favList') && /13 jídel/.test(await p.innerText('#favTog')), 'zavřené = jeden řádek', hTog);
  await p.click('#favTog'); let n = await names(); ok(n.length === 5 && n[0] === 'Jídlo 7', 'nejčastější první', n);
  await p.click('#favList [data-id="f7"] [data-fv="add"]'); await w(); let d = await day(); ok(d.kcal === 107 && d.meals.length === 1 && d.meals[0].fav === 'f7', '+ přidá', d);
  await p.click('#undoBtn'); await w(); d = await day(); ok(d.kcal === null && !d.meals.length, 'Zpět', d);
  await p.click('#favList [data-id="f7"] [data-fv="por"]'); await p.locator('#foodCard').screenshot({ path: SP + '/obl_porce.png' });
  await p.click('#favList .fv-q [data-i="2"]'); await w(); d = await day(); ok(d.kcal === 161 && d.meals[0].name === 'Jídlo 7 (1½)', 'porce 1½', d);
  await p.click('[data-fv="all"]'); ok((await names()).length === 13, 'všechna');
  await p.click('[data-fv="edit"]'); const back = await p.$$eval('#favList [data-key]', x => x.map(e => e.innerText)); ok(back.length === 2 && /Ztracené/.test(back[0]) && /Častá kaše\n320/.test(back[1]), 'dřívější (na 1 porci)', back);
  await p.click('#favList [data-key="ztracené"] [data-fv="back"]'); await w(); let f = await favs(); ok(f.length === 14 && f[13].kcal === 444, 'vráceno, bez limitu', f.length);
  await p.click('#favList [data-id="f0"] [data-fv="form"]'); await p.fill('#favList [data-f="name"]', 'Nový název'); await p.fill('#favList [data-f="kcal"]', '555'); await p.click('#undoBar', { trial: true }).catch(() => {}); await p.evaluate(() => { document.getElementById('undoBar').hidden = true; }); await p.locator('#foodCard').screenshot({ path: SP + '/obl_uprava.png' });
  await p.click('[data-fv="save"]'); await w(); f = await favs(); ok(f[0].name === 'Nový název' && f[0].kcal === 555 && f[0].id === 'f0', 'úprava', f[0]);
  await p.click('#favList [data-id="f1"] [data-fv="del"]'); ok((await favs()).length === 14, 'první klepnutí nemaže'); await p.click('#favList [data-id="f1"] [data-fv="del"]'); await w(); f = await favs(); ok(f.length === 13 && !f.some(x => x.id === 'f1'), 'smazání', f.length);
  await p.click('#favTog'); ok(!await p.isVisible('#favList'), 'zavře se');
  // uložení ze zapsaného jídla
  await p.click('#btnManual'); await p.fill('#p-name', 'Guláš'); await p.fill('#p-kcal', '800'); await p.click('#aiAdd'); await w(); await p.click('#mealList .meal:last-child .meal-main'); await w(); await p.click('#aiFav'); await p.click('#aiCancel'); await w(); f = await favs(); ok(f.length === 14 && f[13].name === 'Guláš', 'ze zapsaného jídla', f.slice(-1));
  await p.click('#plusBtn'); await p.click('[data-add="fav"]'); await p.waitForTimeout(500); ok(await p.isVisible('#favList [data-fv="add"]'), 'přes plus se otevře'); await p.locator('#foodCard').screenshot({ path: SP + '/obl_otevrene.png' });
  // bez oblíbených: nabídne dřívější
  await p.evaluate(() => { const s = JSON.parse(localStorage['tvt-settings']); s.favorites = []; localStorage['tvt-settings'] = JSON.stringify(s); }); await p.reload(); await p.waitForTimeout(600); await p.click('#favTog'); ok(await p.locator('#favList [data-key]').count() >= 2, 'prázdná nabídnou dřívější'); await p.locator('#foodCard').screenshot({ path: SP + '/obl_prazdne.png' });
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nepřetéká');
  console.log(JSON.stringify({ n, back, errs }, null, 1)); await b.close(); process.exit(errs.length ? 1 : 0); })().catch(e => { console.error(e); process.exit(1); });
