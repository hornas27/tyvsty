// Smoke scénář: zavod – cesta k půlmaratonu (plán km po týdnech, fáze, data pro trenéra) a zdraví appky v budoucích dnech (přelom roku, ladění, den závodu, po závodě)
const { chromium } = require('playwright'); const SP = process.env.OUT; const RACE = '2027-03-13';
(async () => { const b = await chromium.launch(); const errs = [], out = {};
  for (const day of ['2026-12-26', '2026-12-31', '2027-01-01', '2027-02-10', '2027-03-03', '2027-03-09', '2027-03-13', '2027-03-20', '2027-04-05']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Europe/Prague' }); const p = await ctx.newPage(); await p.clock.install({ time: new Date(day + 'T12:00:00') });
    p.on('pageerror', e => errs.push(day + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/TUNNEL|Failed to load/.test(m.text())) errs.push(day + ': ' + m.text()); });
    await p.goto(process.env.DEMO_URL); await p.waitForTimeout(300);
    // smyšlená data: 8 týdnů do včerejška
    await p.evaluate(({ day, RACE }) => {
      const days = {}, add = (k, n) => { const d = new Date(k + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
      for (let n = -56; n < 0; n++) {
        const k = add(day, n), i = new Date(k + 'T12:00:00Z').getUTCDay();
        const d = { date: k, bed: '23:10', wake: '06:40', energy: 4, weight: 85 + (n % 3) * 0.1, kcal: 3500, protein: 165, habits: {}, training: true, rpe: 6 };
        if (i === 1) d.runLog = { km: 8, sec: 2400, hr: 165, feel: 4 };
        if (i === 4) d.runLog = { km: 7, sec: 2500, hr: 148, feel: 2 };
        if (i === 6) d.runLog = { km: 12, sec: 4400, hr: 150, feel: 3 };
        if ([0, 2, 3, 5].includes(i)) d.lifts = { bench: { w: 80, r: 6 } };
        days[k] = d;
      }
      localStorage.setItem('tvt-days', JSON.stringify(days));
      localStorage.setItem('tvt-settings', JSON.stringify({ kcalTarget: 3500, sleepTarget: 7, hmDate: RACE, hmGoal: '1:45:00', hmCourse: 'kopce a les' }));
    }, { day, RACE });
    await p.reload(); await p.waitForTimeout(700);
    const r = { line: await p.locator('#raceLine').innerText().catch(() => null) };
    for (const v of ['today', 'overview', 'coach', 'notes', 'settings']) {
      const t = p.locator(`[data-view="${v}"]`).first(); if (!await t.count()) { errs.push(day + ': chybí záložka ' + v); continue; }
      await t.click(); await p.waitForTimeout(250);
      const bad = (await p.locator('body').innerText()).match(/.{0,30}(NaN|undefined|Infinity|Invalid Date).{0,30}/); if (bad) errs.push(day + ' ' + v + ': ' + bad[0]);
      if (v === 'overview') {
        r.now = await p.locator('#raceNow').innerText().catch(() => null);
        r.plan = (await p.locator('#racePlanList li').allTextContents()).map(x => x.replace(/\s+/g, ' '));
        if (day === '2026-12-26') { await p.evaluate(() => { document.querySelector('#racePlanDet').open = true; }); await p.locator('#raceCard').screenshot({ path: SP + '/zavod_karta.png' }); }
      }
    }
    if (day === '2026-12-26') {
      await p.evaluate(() => document.querySelectorAll('details.setsec').forEach(d => { d.open = true; }));
      await p.click('[data-gsadd="run"]'); r.course = await p.locator('#gsCourse').inputValue();
      await p.fill('#gsTarget', '1.45.00'); await p.fill('#gsTo', RACE); await p.fill('#gsCourse', 'kopce, les 75 %'); await p.click('#gsSave'); await p.waitForTimeout(300);
      r.saved = await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('tvt-settings')); return [s.hmCourse, s.hmDate, s.hmGoal]; });
      await p.locator('#goalSet').screenshot({ path: SP + '/zavod_trat.png' });
    }
    out[day] = r; await ctx.close();
  }
  const pl = out['2026-12-26'].plan;
  if (pl.length !== 12) errs.push('plán má mít 12 týdnů, má ' + pl.length);
  if (!/závod/.test(pl[pl.length - 1])) errs.push('poslední týden není závod');
  if (out['2027-03-20'].plan.length) errs.push('po závodě nemá být plán');
  console.log(JSON.stringify({ out, errs }, null, 1)); await b.close();
})();
