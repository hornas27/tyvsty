// Smoke scénář: plus – rychlý zápis z lišty odkudkoli, Jako včera + Zpět, obrazovka Jídlo (jedna karta na dvou místech, makra), režim dne, kruhy u minulého dne
const { chromium } = require('playwright'); const SP = process.env.OUT;
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); p.setDefaultTimeout(6000); await p.clock.install({ time: new Date(process.env.FAKE_NOW) });
  const errs = [], bad = []; const ok = (c, n, x) => { if (!c) bad.push(n + ' ' + JSON.stringify(x ?? '')); }; p.on('pageerror', e => errs.push(e.message));
  await p.goto(process.env.DEMO_URL); await p.evaluate(() => { localStorage.clear();
    localStorage['tvt-days'] = JSON.stringify({ '2026-11-14': { date: '2026-11-14', weight: 85, bed: '23:00', wake: '07:00', energy: 4, kcal: 1500, protein: 90, carbs: 150, fat: 40, meals: [{ id: 'a', t: '08:00', name: 'Kaše', kcal: 600, protein: 30, carbs: 80, fat: 10 }, { id: 'b', t: '13:00', name: 'Rýže', kcal: 900, protein: 60, carbs: 70, fat: 30 }] } });
    localStorage['tvt-settings'] = JSON.stringify({ kcalTarget: 4000, proteinPerKg: 2, favorites: [{ id: 'f1', name: 'Shake', kcal: 700, protein: 50, carbs: 80, fat: 15 }] }); });
  await p.reload(); await p.waitForTimeout(800);
  const day = k => p.evaluate(k => JSON.parse(localStorage['tvt-days'])[k] || {}, k), T = '2026-11-15', wait = n => p.waitForTimeout(n || 250);
  const view = () => p.evaluate(() => [...document.querySelectorAll('section[id^="v-"]')].filter(s => !s.hidden).map(s => s.id).join());
  const plus = async (id, from) => { await p.click('nav.tabs [data-view="' + (from || 'overview') + '"]'); await wait(); await p.click('#plusBtn'); await wait(100); await p.click('[data-add="' + id + '"]'); await wait(); };
  const focus = () => p.evaluate(() => document.activeElement.id);
  await plus('yday'); let d = await day(T); ok(await view() === 'v-today' && d.meals.length === 2 && d.kcal === 1500 && d.carbs === 150, 'jako včera', d);
  ok(new Set(d.meals.map(m => m.id)).size === 2 && !d.meals.some(m => m.id === 'a'), 'nová id', d.meals); await p.click('#undoBar button'); await wait(); d = await day(T); ok(!d.meals.length && d.kcal === null, 'zpět', d);
  await plus('weight', 'coach'); ok(await focus() === 'f-weight', 'váha', await focus()); await p.keyboard.type('86.1'); await p.waitForTimeout(800); ok((await day(T)).weight === 86.1, 'váha uložená');
  await plus('sleep'); ok(await focus() === 'f-bed', 'spánek'); await plus('text'); ok(await focus() === 'f-foodText', 'popsat'); await plus('manual'); ok(await focus() === 'p-name', 'ručně');
  await p.fill('#p-kcal', '500'); await p.fill('#p-prot', '40'); await p.fill('#p-carbs', '50'); await p.fill('#p-fat', '10'); await p.click('#aiAdd'); await wait(); ok((await day(T)).carbs === 50, 'ruční jídlo');
  for (const id of ['photo', 'gallery']) { const [ch] = await Promise.all([p.waitForEvent('filechooser', { timeout: 5000 }), plus(id)]); ok(!!ch, id); }
  for (const id of ['fav', 'energy', 'gym']) { await plus(id); ok(await view() === 'v-today', id); }
  await plus('run', 'notes'); ok(await p.isVisible('#runLog'), 'běh i v den gymu'); await p.fill('#rl-km', '5'); await p.waitForTimeout(800); ok(((await day(T)).runLog || {}).km === 5, 'běh uložený', await day(T));
  await plus('task'); ok(await view() === 'v-notes' && await focus() === 'tkText', 'úkol', [await view(), await focus()]);
  await p.click('#plusBtn'); await p.keyboard.press('Escape'); ok(!(await p.isVisible('#addSheet')), 'escape');
  // Jídlo
  await p.click('nav.tabs [data-view="today"]'); await p.click('[data-ring="food"]'); await wait(); ok(await view() === 'v-food' && await p.isVisible('#foodSlot #foodCard'), 'detail jídla');
  await p.click('#favList [data-fv="add"]'); await wait(); d = await day(T); ok(d.kcal === 1200 && /1.200/.test(await p.innerText('#fwNow')) && /2.800/.test(await p.innerText('#fwSide')), 'oblíbené v Jídle', [d.kcal, await p.innerText('#fwNow'), await p.innerText('#fwSide')]);
  await p.click('#fwTabs [data-m="fat"]'); ok(/^25/.test(await p.innerText('#fwNow')) && /cíl 110/.test(await p.innerText('#fwSide')), 'tuky', await p.innerText('#fwSide')); await p.screenshot({ path: SP + '/pl_jidlo.png', fullPage: true });
  await p.click('nav.tabs [data-view="today"]'); await wait(); ok(await p.isVisible('#v-today > #foodCard'), 'karta zpět na Dnes');
  // minulý den a režim
  await p.click('#prevDay'); await wait(); ok(/%/.test(await p.innerText('#rReady')) && await p.isVisible('#ringCard'), 'včera kruhy'); await p.click('#nextDay'); await p.click('#nextDay'); await wait(); ok(!(await p.isVisible('#ringCard')) && !(await p.isVisible('#modePill')), 'zítra bez kruhů'); await p.click('#goToday');
  await p.click('#modePill'); await p.click('[data-mode="sick"]'); await wait(); ok(/Nemoc/.test(await p.innerText('#modePill')) && await p.isVisible('#pauseBanner'), 'nemoc'); await p.click('#pauseEnd'); await wait(); ok(/Normální/.test(await p.innerText('#modePill')), 'zdravý');
  await p.click('#modePill'); await p.click('[data-mode="vac"]'); await wait(); ok(await view() === 'v-settings' && await p.isVisible('#psTo'), 'dovolená v Nastavení');
  for (const w of [320, 360]) { await p.setViewportSize({ width: w, height: 720 }); for (const v of ['today', 'overview', 'coach', 'notes']) { await p.click('nav.tabs [data-view="' + v + '"]'); await wait(300); const sw = await p.evaluate(() => document.documentElement.scrollWidth); ok(sw <= w, 'přetéká ' + v + ' ' + w, sw); } }
  console.log(JSON.stringify({ bad, errs }, null, 1)); await b.close(); if (bad.length || errs.length) process.exit(1); })();
