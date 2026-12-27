// Smoke scénář: vzhled – 5 týdnů realistických dat a screenshoty všech obrazovek (Dnes, Přehled s detaily, Plán týdne, Nastavení, Bilance, Poznámky) pro kontrolu vzhledu
const { chromium } = require('playwright'); const SP = process.env.OUT;
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); await p.clock.install({ time: new Date(process.env.FAKE_NOW) });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/TUNNEL|Failed to load/.test(m.text())) errs.push(m.text()); });
  await p.goto(process.env.DEMO_URL); await p.waitForTimeout(500);
  await p.evaluate(() => {
    const days = {}, H = ['mobil', 'hygiena', 'gauc', 'zapis', 'budik', 'kreatin'];
    const LIFT = { incline: 60, rowwide: 55, lateral: 12.5, reardeltc: 15, triceps: 22.5, bayes: 12.5, bench: 80, dbincline: 26, flyes: 50, rope: 30, crunch: 40, pull: 80, rowclose: 70, pdclose: 65, ohp: 25, reardeltm: 40, pdsingle: 20, hyper: 15, bulgar: 30, rdl: 90, legpress: 140, zakopy: 40, predkopy: 50, trisla: 45, lytka: 80 };
    const EXD = { 0: ['incline', 'rowwide', 'lateral', 'reardeltc', 'triceps', 'bayes'], 2: ['bulgar', 'rdl', 'legpress', 'zakopy', 'predkopy', 'trisla', 'lytka'], 3: ['bench', 'dbincline', 'flyes', 'lateral', 'bayes', 'rope', 'crunch'], 5: ['pull', 'rowclose', 'pdclose', 'ohp', 'reardeltm', 'triceps', 'pdsingle', 'hyper'] };
    for (let i = 35; i >= 1; i--) {
      const dt = new Date('2026-11-15T12:00:00'); dt.setDate(dt.getDate() - i); const k = dt.toISOString().slice(0, 10), wd = dt.getDay(), wk = Math.floor((35 - i) / 7);
      const d = { date: k, weight: Math.round((84 + (35 - i) * 0.07 + Math.sin(i) * 0.3) * 10) / 10, bed: ['22:50', '23:20', '00:10', '23:05', '23:40'][i % 5], wake: ['06:50', '07:10', '07:30', '06:40', '07:00'][i % 5], energy: 2 + (i % 4), kcal: 3500 + (i % 6) * 140, protein: 150 + (i % 5) * 8, carbs: 430 + (i % 4) * 35, fat: 85 + (i % 3) * 14, habits: {} };
      H.forEach((h, j) => { if ((i + j) % 4) d.habits[h] = true; });
      if (EXD[wd]) { d.training = i % 9 !== 0; d.rpe = 6 + (i % 3); d.lifts = {}; EXD[wd].forEach((id, j) => { if (d.training) d.lifts[id] = { w: LIFT[id] + wk * (j % 2 ? 2.5 : 0), r: 6 + ((i + j) % 4) }; }); }
      if (wd === 1 || wd === 4 || wd === 6) { d.training = wd !== 4 || i % 2 === 0; if (d.training) { const km = wd === 6 ? 12 + wk : wd === 1 ? 8 : 6; d.runLog = { km, sec: Math.round(km * (wd === 1 ? 300 : 345)), hr: wd === 1 ? 162 : 145, feel: 3 }; d.rpe = wd === 1 ? 8 : 5; d.run = wd === 1 ? 'Intervaly 5× 1 km v 4:50/km' : wd === 6 ? 'Long run ' + km + ' km lehce' : '6 km lehce, zóna 2'; } }
      if (wd === 2 || wd === 3 || wd === 5) d.morningRun = { km: 4, sec: 1380 };
      days[k] = d;
    }
    days['2026-11-15'] = { date: '2026-11-15', weight: 86.6, bed: '23:10', wake: '07:20', energy: 4, kcal: 1850, protein: 95, carbs: 230, fat: 42, habits: { mobil: true, hygiena: true }, meals: [{ id: 'm1', t: '08:10', name: 'Ovesná kaše s tvarohem', kcal: 650, protein: 45, carbs: 80, fat: 12 }, { id: 'm2', t: '12:30', name: 'Kuře s rýží', kcal: 1200, protein: 50, carbs: 150, fat: 30 }] };
    localStorage.setItem('tvt-days', JSON.stringify(days));
    localStorage.setItem('tvt-settings', JSON.stringify({ startWeight: 84, startDate: '2026-10-11', targetWeight: 95, kcalTarget: 4000, sleepTarget: 7.5, hmDate: '2027-06-30', proteinPerKg: 2, hmGoal: '1:50:00', favorites: [{ id: 'f1', name: 'Tvarohový shake', kcal: 720, protein: 52, carbs: 80, fat: 18 }, { id: 'f2', name: 'Vejce a chleba', kcal: 610, protein: 38, carbs: 50, fat: 28 }], goals: [{ id: 'g1', type: 'weight', target: 88, from: '2026-10-20', to: '2027-01-20', start: 84.5 }], weekGoals: { '2026-11-09': [{ type: 'text', t: 'Třikrát protažení', done: true }, { type: 'text', t: 'Vařit doma' }] }, runProfile: 'Test profil.' }));
  });
  await p.reload(); await p.waitForTimeout(900);
  await p.screenshot({ path: SP + '/v_dnes.png', fullPage: true });
  await p.locator('#habitCard').screenshot({ path: SP + '/v_habits.png' });
  await p.click('#openFood'); await p.waitForTimeout(400); await p.screenshot({ path: SP + '/v_jidlo.png', fullPage: true }); await p.click('#foodBack');
  await p.click('#plusBtn'); await p.waitForTimeout(300); await p.screenshot({ path: SP + '/v_plus.png' }); await p.click('[data-add="run"]'); await p.waitForTimeout(300); await p.locator('#trainCard').screenshot({ path: SP + '/v_beh_zapis.png' });
  await p.click('nav.tabs button[data-view="coach"]'); await p.waitForTimeout(300); await p.fill('#rpDate', '2027-03-20'); await p.click('[data-prep="build"]'); await p.waitForTimeout(400); await p.screenshot({ path: SP + '/v_trener.png', fullPage: true });
  await p.click('nav.tabs button[data-view="overview"]'); await p.waitForTimeout(500);
  await p.screenshot({ path: SP + '/v_prehled.png', fullPage: true });
  await p.locator('#discCard').screenshot({ path: SP + '/v_disc.png' }); await p.locator('#runCard').screenshot({ path: SP + '/v_run.png' });
  await p.evaluate(() => document.querySelectorAll('#v-overview details').forEach(d => { d.open = true; })); await p.waitForTimeout(400);
  await p.screenshot({ path: SP + '/v_prehled_detail.png', fullPage: true });
  await p.click('#openReview'); await p.waitForTimeout(400); await p.screenshot({ path: SP + '/v_bilance.png', fullPage: true });
  await p.click('nav.tabs button[data-view="today"]'); await p.waitForTimeout(300);
  await p.click('#openPlan'); await p.waitForTimeout(400); await p.screenshot({ path: SP + '/v_plan.png', fullPage: true });
  await p.click('#pvBack'); await p.click('#openSet'); await p.waitForTimeout(300);
  await p.screenshot({ path: SP + '/v_nastaveni.png', fullPage: true });
  await p.evaluate(() => document.querySelectorAll('#v-settings details.setsec').forEach(d => { d.open = true; })); await p.waitForTimeout(300);
  await p.screenshot({ path: SP + '/v_nastaveni_open.png', fullPage: true });
  await p.click('nav.tabs button[data-view="notes"]'); await p.waitForTimeout(400); await p.screenshot({ path: SP + '/v_poznamky.png', fullPage: true });
  await p.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
  await p.click('nav.tabs button[data-view="today"]'); await p.waitForTimeout(400); await p.screenshot({ path: SP + '/v_dnes_light.png', fullPage: true });
  await p.click('nav.tabs button[data-view="overview"]'); await p.waitForTimeout(400); await p.screenshot({ path: SP + '/v_prehled_light.png', fullPage: true });
  const wide = await p.evaluate(() => document.documentElement.scrollWidth); if (wide > 390) errs.push('přetéká do šířky ' + wide);
  console.log(JSON.stringify({ errs }, null, 1)); await b.close(); })();
