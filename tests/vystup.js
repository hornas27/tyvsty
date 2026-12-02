// Smoke scénář: vystup – metry dne (součet 100), výška, řetěz dní, „Co dnes musíš“ (odškrtnutí = totéž jako karty), nesplnitelný spánek, volitelný den, pauza, zmražený cíl kalorií, milník, animace (úvod 1× denně, uspání, méně pohybu)
const { chromium } = require('playwright'); const SP = process.env.OUT;
(async () => { const b = await chromium.launch(); const errs = [], bad = []; const ok = (n, c, x) => { if (!c) bad.push(n + ' ' + JSON.stringify(x)); };
  const H = ['mobil', 'hygiena', 'gauc', 'zapis', 'budik', 'kreatin'], all = Object.fromEntries(H.map(x => [x, true]));
  const full = (k, o) => ({ date: k, training: true, habits: all, kcal: 4100, bed: '23:00', wake: '07:00', ...o });
  const mk = async (time, days, settings, opt = {}) => { const ctx = await b.newContext({ viewport: { width: opt.w || 390, height: 844 }, reducedMotion: opt.rm ? 'reduce' : 'no-preference' }); const p = await ctx.newPage(); await p.clock.install({ time: new Date(time) }); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/TUNNEL|Failed to load/.test(m.text())) errs.push(m.text()); });
    await p.goto(process.env.DEMO_URL); await p.evaluate(([d, s, ls]) => { localStorage.clear(); localStorage['tvt-days'] = JSON.stringify(d); localStorage['tvt-settings'] = JSON.stringify({ kcalTarget: 4000, ...s }); Object.entries(ls || {}).forEach(([k, v]) => { localStorage[k] = v; }); }, [days, settings || {}, opt.ls]); await p.reload(); await p.waitForTimeout(700); return p; };
  const num = s => Number(String(s).replace(/[^\d-]/g, '')), alt = p => p.evaluate(() => document.getElementById('climbAlt').textContent), dbg = p => p.evaluate(() => window.__climb.debug()), txt = (p, id) => p.innerText('#' + id), rows = p => p.$$eval('#mustList .must', e => e.map(x => x.dataset.must + ':' + x.className.replace('must ', '') + ':' + x.querySelector('em').textContent)), wait = async (p, ms) => { for (let i = 0; i < ms / 250; i++) await p.waitForTimeout(250); };
  // 1) neděle 15. 11. (gym povinný), včera plný den 100 m, předevčírem jen půl návyků
  const days = { '2026-11-13': { date: '2026-11-13', habits: { mobil: true, hygiena: true, gauc: true } }, '2026-11-14': full('2026-11-14'), '2026-11-15': { date: '2026-11-15', bed: '23:10', wake: '07:00' } };
  let p = await mk('2026-11-15T12:00:00+01:00', days);
  const r1 = await rows(p), doneM = num(await p.innerText('#mustDone em'));
  ok('řádky: trénink, návyky jedním řádkem, jídlo', r1.join() === 'training:open:+40 m,habits:open:+0/30 m,food:open:+15 m', r1);
  ok('součet 100 m', await p.evaluate(() => 0) === 0 && 40 + 30 + 15 + doneM === 100, doneM);
  ok('návyky na Dnes jen jednou', await p.$$eval('#mustList [data-must^="h-"]', e => e.length) === 0, 0);
  ok('kouč nahoře, výstup u návyků', await p.evaluate(() => { const ids = [...document.querySelectorAll('#v-today > .card')].map(c => c.id).filter(Boolean); return ids.indexOf('coachCard') < ids.indexOf('ranoCard') && ids.indexOf('climbCard') === ids.indexOf('habitCard') - 1; }), 0); ok('spánek splněný ze zápisu', doneM === 15, doneM);
  ok('mimo obrazovku čeká', (await dbg(p)).intro === 0 && !(await dbg(p)).running, await dbg(p)); await p.locator('#climbCard').scrollIntoViewIfNeeded(); await p.waitForTimeout(300);
  ok('úvod běží', (await dbg(p)).intro < 1, await dbg(p)); await p.screenshot({ path: SP + '/w1_uvod.png' }); await wait(p, 4500); const d1 = await dbg(p); ok('úvod doběhl na dnešek', d1.intro === 1 && Math.abs(d1.x - d1.home) < 6 && d1.built === 1, d1);
  // výška: 13. 11. = 15 m (půl návyků z 30), 14. 11. = 100, dnes 15
  ok('výška 130 m', num(await alt(p)) === 130, await alt(p)); ok('hláška', /předběhneš|Stoupáš|Stojíš/.test(await txt(p, 'climbHead')), await txt(p, 'climbHead'));
  await p.locator('#climbCard').screenshot({ path: SP + '/w2_karta.png' }); await p.screenshot({ path: SP + '/w2_dnes.png', fullPage: true });
  // odškrtnutí v seznamu = karta Trénink a Návyky
  await p.click('[data-must="training"]'); await wait(p, 500); ok('trénink i na kartě + náročnost', await p.getAttribute('#trainBox .chk', 'aria-checked') === 'true' && await p.isVisible('#rpeBox [data-rpe="5"]'), 0); ok('chvíli zůstane na místě', /training:done/.test((await rows(p))[0]), await rows(p)); await wait(p, 1500); ok('pak do Hotovo', !(await rows(p)).some(x => /^training/.test(x)), await rows(p));
  await p.click('#habitBox [data-id="h-mobil"]'); await wait(p, 400); ok('karta Návyky → schod', (await dbg(p)).built === 3 && /habits:open:\+5\/30 m/.test((await rows(p)).join()), [await dbg(p), await rows(p)]);
  await p.click('#habitBox [data-id="h-mobil"]'); await wait(p, 400); ok('odznačení zpět', (await dbg(p)).built === 2, await dbg(p));
  await p.click('[data-must="habits"]'); await wait(p, 700); ok('řádek návyků vede dolů', await p.evaluate(() => { const r = document.getElementById('habitCard').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }), 0);
  for (const x of H) { await p.click(`#habitBox [data-id="h-${x}"]`); await wait(p, 250); } await p.locator('#climbCard').scrollIntoViewIfNeeded(); await wait(p, 2000);
  ok('85 m, včera 100', num(await alt(p)) === 200 && /Stoupáš/.test(await txt(p, 'climbHead')), [await alt(p), await txt(p, 'climbHead')]);
  // jídlo se plní zápisem
  await p.fill('#f-kcal', '4000'); await p.locator('#climbCard').scrollIntoViewIfNeeded(); await wait(p, 3500); ok('vrchol', /Vrchol dne/.test(await txt(p, 'climbHead')) && num(await alt(p)) === 215, [await txt(p, 'climbHead'), await alt(p)]); ok('řetěz 2 dny', /2 dny v řadě/.test(await txt(p, 'discLine')), await txt(p, 'discLine'));
  await p.locator('#climbCard').screenshot({ path: SP + '/w3_vrchol.png' });
  ok('cíl dne uložen', await p.evaluate(() => JSON.parse(localStorage['tvt-days'])['2026-11-15'].kcalT) === 4000, 0);
  await wait(p, 8000); ok('po klidu se animace uspí', !(await dbg(p)).running, await dbg(p));
  await p.click('#climbReplay'); await p.waitForTimeout(400); ok('přehrát znovu', (await dbg(p)).intro < 1, 0);
  await p.reload(); await p.waitForTimeout(700); ok('úvod jen 1× denně', (await dbg(p)).intro === 1, 0);
  ok('Přehled', /215 m/.test(await (async () => { await p.click('nav.tabs button[data-view="overview"]'); await p.waitForTimeout(400); return txt(p, 'discAlt'); })()), 0); await p.locator('#discCard').screenshot({ path: SP + '/w4_prehled.png' });
  await p.click('nav.tabs button[data-view="today"]'); await p.click('#prevDay'); await p.waitForTimeout(250); ok('jiný den bez karty', await p.isHidden('#coachCard'), 0); await p.context().close();
  // 2) změna cíle kalorií nepřepíše minulost
  p = await mk('2026-11-15T12:00:00+01:00', { '2026-11-14': full('2026-11-14', { kcal: 3300, kcalT: 3200 }) }, { kcalTarget: 4500 }, { ls: { 'tvt-climbday': '2026-11-15' } }); await wait(p, 700); ok('zmražený cíl', num(await alt(p)) === 100, await alt(p)); await p.context().close();
  // 3) pozdní usnutí: spánek nejde, maximum dne 85; čtvrtek volitelný běh: bez tréninku se rozdělí 100
  p = await mk('2026-11-12T20:00:00+01:00', { '2026-11-12': { date: '2026-11-12', bed: '01:00', wake: '08:00', habits: { mobil: true, hygiena: true, gauc: true, zapis: true, budik: true }, kcal: 4200 } }, {}, { rm: true }); await wait(p, 500);
  const r3 = await rows(p); ok('čtvrtek bez tréninku, spánek nejde', r3.join() === 'sleep:fail:0 m' && /Dnes už maximum: 75 m/.test(await txt(p, 'climbHead')), [r3, await txt(p, 'climbHead')]); const d3 = await dbg(p); ok('méně pohybu: rovnou hotovo a stojí', d3.intro === 1 && !d3.running, d3);
  await p.click('[data-must="sleep"]'); await wait(p, 500); ok('spánek vede na zápis', await p.evaluate(() => document.activeElement.id) === 'f-bed', 0); await p.context().close();
  // 4) nemoc: tábor, nic se nepočítá, řetěz drží
  p = await mk('2026-11-15T12:00:00+01:00', { '2026-11-11': full('2026-11-11'), '2026-11-12': full('2026-11-12') }, { pauses: [{ id: 'x', type: 'sick', from: '2026-11-13', to: null }] }, { ls: { 'tvt-climbday': '2026-11-15' } }); await wait(p, 700);
  ok('tábor', /Tábor/.test(await txt(p, 'climbHead')) && await p.isHidden('#mustWrap') && num(await alt(p)) === 200 && /2 dny v řadě/.test(await txt(p, 'discLine')), [await txt(p, 'climbHead'), await alt(p), await txt(p, 'discLine')]); await p.locator('#climbCard').screenshot({ path: SP + '/w5_nemoc.png' }); await p.context().close();
  // 5) milník: poprvé potichu, pak při překročení
  const many = {}; for (let i = 1; i <= 10; i++) { const d = new Date('2026-11-15T12:00:00'); d.setDate(d.getDate() - i); const k = d.toISOString().slice(0, 10); many[k] = full(k, i === 10 ? { kcal: 100 } : {}); } many['2026-11-15'] = { date: '2026-11-15' };
  p = await mk('2026-11-15T12:00:00+01:00', many, {}, { ls: { 'tvt-climbday': '2026-11-15' } }); await wait(p, 700); ok('potichu', !/milník/.test(await txt(p, 'climbText')), await txt(p, 'climbText')); await p.locator('#climbCard').scrollIntoViewIfNeeded(); await p.click('[data-must="training"]'); await wait(p, 600); ok('1 000 m', /Nový milník: 1 000 m/.test(await txt(p, 'climbText')), [await txt(p, 'climbText'), await alt(p)]); await p.context().close();
  // 6) úplně prázdná appka, úzký displej, vypnutý kouč
  p = await mk('2026-11-15T12:00:00+01:00', {}, {}, { w: 340 }); await wait(p, 500); ok('prázdno', /Stojíš/.test(await txt(p, 'climbHead')) && num(await alt(p)) === 0, await txt(p, 'climbHead')); ok('šířka 340', await p.evaluate(() => document.documentElement.scrollWidth <= 340), 0); await p.click('#habitBox [data-id="h-mobil"]'); await p.locator('#climbCard').scrollIntoViewIfNeeded(); await wait(p, 900); ok('první schod', num(await alt(p)) === 5, await alt(p)); await p.context().close();
  p = await mk('2026-11-15T12:00:00+01:00', days, { coachOff: true }); ok('vypnutý kouč', await p.isHidden('#coachCard') && await p.isHidden('#climbCard'), 0);
  console.log(JSON.stringify({ bad, errs }, null, 1)); await b.close(); if (bad.length || errs.length) process.exit(1); })();
