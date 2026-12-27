// Smoke scénář: navsteva – režim Návštěva: jedno klepnutí na Dnes, +1 den, jídlo odhadem, trénink zůstává a počítá se, den se nehodnotí, zpětně za včerejšek, Nastavení
const { chromium } = require('playwright'); const SP = process.env.OUT;
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); await p.clock.install({ time: new Date(process.env.FAKE_NOW) });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/TUNNEL|Failed to load/.test(m.text())) errs.push(m.text()); });
  const ok = (c, t) => { if (!c) errs.push('NESEDÍ: ' + t); };
  await p.goto(process.env.DEMO_URL); await p.waitForTimeout(400);
  await p.evaluate(() => {
    const days = {}, add = (k, n) => { const d = new Date(k + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
    for (let n = -35; n < 0; n++) { const k = add('2026-11-15', n), i = new Date(k + 'T12:00:00Z').getUTCDay();
      const d = { date: k, bed: '23:00', wake: '06:40', energy: 4, weight: 85, kcal: 3600, protein: 175, training: true, rpe: 6, habits: { mobil: true, hygiena: true, gauc: true, zapis: true, budik: true, kreatin: true } };
      if (i === 1) d.runLog = { km: 8, sec: 2500, feel: 3 }; if (i === 6 && n < -7) d.runLog = { km: 12, sec: 4300, feel: 3 }; days[k] = d; }
    days['2026-11-14'].kcal = 900; days['2026-11-14'].protein = 40; days['2026-11-14'].training = false; days['2026-11-14'].habits = {};
    localStorage.setItem('tvt-days', JSON.stringify(days)); localStorage.setItem('tvt-settings', JSON.stringify({ kcalTarget: 3500, sleepTarget: 7, hmDate: '2027-03-13' }));
  });
  await p.reload(); await p.waitForTimeout(700);
  const S = () => p.evaluate(() => JSON.parse(localStorage.getItem('tvt-settings')).pauses || []), D = k => p.evaluate(x => JSON.parse(localStorage.getItem('tvt-days'))[x] || {}, k);
  const kAvg = async () => { await p.click('nav.tabs button[data-view="overview"]'); await p.waitForTimeout(300); const t = await p.textContent('#foodSum'); await p.click('nav.tabs button[data-view="today"]'); await p.waitForTimeout(300); return t.replace(/\s+/g, ' ').slice(0, 110); };
  const vis = id => p.evaluate(x => { const e = document.getElementById(x); return !!e && e.offsetParent !== null; }, id);
  const foodBefore = await kAvg();
  // 1) zpětně za včerejšek
  await p.click('#prevDay'); await p.waitForTimeout(300); await p.click('#modePill'); await p.click('#visitStart'); await p.waitForTimeout(300);
  let ps = await S(); ok(ps.length === 1 && ps[0].type === 'visit' && ps[0].from === '2026-11-14' && ps[0].to === '2026-11-14', 'včerejšek');
  // 2) +1 den = i dnešek
  await p.click('#visitMore'); await p.waitForTimeout(300); ps = await S(); ok(ps[0].to === '2026-11-15', '+1 den');
  await p.click('#nextDay'); await p.waitForTimeout(300);
  const foodAfter = await kAvg(); ok(foodBefore !== foodAfter, 'průměr jídla bez návštěvy');
  const today = await p.evaluate(() => ({ banner: document.getElementById('pauseBanner').innerText, coach: document.getElementById('coachPlan').textContent, ring: document.getElementById('climbCard').innerText.slice(0, 160) }));
  ok(await vis('trainBox'), 'trénink je vidět'); ok(await vis('exList'), 'cviky jsou vidět'); ok(!(await vis('visitStart')), 'start schovaný'); ok(await vis('visitBox'), 'jídlo odhadem');
  ok(/Dlouhý běh/.test(today.coach), 'dlouhý běh v plánu');
  await p.click('[data-vf="normal"]'); await p.waitForTimeout(300); ok((await D('2026-11-15')).visitFood === 'normal', 'visitFood');
  await p.screenshot({ path: SP + '/nv_dnes.png', fullPage: true });
  await p.setViewportSize({ width: 340, height: 700 }); await p.locator('#pauseBanner').screenshot({ path: SP + '/nv_banner.png' }); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'přetéká na šířku'); await p.setViewportSize({ width: 390, height: 844 });
  // 3) série a týdenní kontrola
  await p.click('nav.tabs button[data-view="overview"]'); await p.waitForTimeout(1500); const streak = await p.textContent('#k-streak'); ok(parseInt(streak) >= 30, 'série návyků ' + streak);
  await p.click('#openReview'); await p.waitForTimeout(400); const review = await p.evaluate(() => document.getElementById('rvRows').innerText); ok(/návštěva 2/.test(review), 'řádek v týdenní kontrole');
  // 4) ukončit dnes → zůstane včerejšek; pak zrušit včerejšek
  await p.click('nav.tabs button[data-view="today"]'); await p.waitForTimeout(300); await p.click('#pauseEnd'); await p.waitForTimeout(300);
  ps = await S(); ok(ps.length === 1 && ps[0].to === '2026-11-14', 'ukončení'); const watch = await p.evaluate(() => document.getElementById('coachWatch').innerText + ' | ' + document.getElementById('coachPlan').textContent.slice(0, 200)); ok(!/včera chybělo|Nikdy 2×/.test(watch), 'po návštěvě nevyčítá');
  await p.click('#prevDay'); await p.waitForTimeout(300); await p.click('#pauseEnd'); await p.waitForTimeout(300); ok((await S()).length === 0, 'zrušení');
  // 5) Nastavení: bez „Do“ = 1 den
  await p.click('#openSet'); await p.waitForTimeout(300); await p.evaluate(() => document.querySelectorAll('details.setsec').forEach(d => { d.open = true; }));
  await p.click('#psType [data-t="visit"]'); await p.fill('#psFrom', '2026-11-20'); await p.click('#psSave'); await p.waitForTimeout(300); ps = await S(); ok(ps.length === 1 && ps[0].to === '2026-11-20', 'Nastavení');
  await p.locator('#pauseCard').screenshot({ path: SP + '/nv_nastaveni.png' });
  console.log(JSON.stringify({ foodBefore, foodAfter, today, streak, review: review.slice(0, 300), watch, errs }, null, 1)); await b.close(); })();
