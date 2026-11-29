// Smoke scénář: zatez – hodnocení náročnosti 1–10 po tréninku, zátěž gym + běh (Přehled, kouč), cesta k půlmaratonu (řádek na Dnes, fáze v Přehledu, hlídač kvalitních běhů)
const { chromium } = require('playwright'); const SP = process.env.OUT;
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); await p.clock.install({ time: new Date(process.env.FAKE_NOW) });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/TUNNEL|Failed to load/.test(m.text())) errs.push(m.text()); });
  await p.goto(process.env.DEMO_URL); await p.waitForTimeout(500);
  await p.evaluate(() => {
    const days = {}, add = (k, rpe, extra) => { days[k] = { date: k, training: true, rpe, ...(extra || {}) }; };
    // 3 klidné týdny (Út, St, Pá, Ne gym rpe 6; So běh)
    ['2026-10-20', '2026-10-21', '2026-10-23', '2026-10-25', '2026-10-27', '2026-10-28', '2026-10-30', '2026-11-01', '2026-11-03', '2026-11-04', '2026-11-06', '2026-11-08'].forEach(k => add(k, 6));
    ['2026-10-24', '2026-10-31', '2026-11-07'].forEach(k => add(k, 5, { runLog: { km: 10, sec: 3600 } }));
    // tento týden výrazně víc
    ['2026-11-10', '2026-11-11', '2026-11-13'].forEach(k => add(k, 9, { trainMin: 90 }));
    add('2026-11-09', 8, { runLog: { km: 12, sec: 3900 } }); add('2026-11-12', 7, { runLog: { km: 10, sec: 3300 } });
    days['2026-11-14'] = { date: '2026-11-14', training: true, runLog: { km: 16, sec: 6000, feel: 4 } }; // bez hodnocení
    localStorage.setItem('tvt-days', JSON.stringify(days));
  });
  await p.reload(); await p.waitForTimeout(800);
  const today = await p.evaluate(() => ({ race: document.getElementById('raceLine').innerText, watch: document.getElementById('coachWatch').innerText }));
  // dnešní trénink: odškrtnout a ohodnotit
  await p.click('#trainBox .chk'); await p.waitForTimeout(300);
  const rpeShown = await p.isVisible('#rpeBox [data-rpe="7"]');
  await p.click('#rpeBox [data-rpe="7"]'); await p.fill('#rpeMin', '75'); await p.press('#rpeMin', 'Tab'); await p.waitForTimeout(300);
  const day = await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('tvt-days'))['2026-11-15']; return { rpe: d.rpe, trainMin: d.trainMin }; });
  await p.locator('#trainCard').screenshot({ path: SP + '/l1_rpe.png' });
  // Přehled
  await p.click('nav.tabs button[data-view="overview"]'); await p.waitForTimeout(400);
  const ov = await p.evaluate(() => ({ status: document.getElementById('loadStatus').innerText, stats: document.getElementById('loadStats').innerText, race: document.getElementById('raceNow').innerText, segs: [...document.querySelectorAll('#raceTrack .rseg')].map(s => s.innerText + (s.classList.contains('on') ? '*' : '')) }));
  await p.locator('#raceCard').screenshot({ path: SP + '/l2_race.png' });
  await p.locator('#loadCard').screenshot({ path: SP + '/l3_load.png' });
  // hlídač: v Základu max 1 kvalitní běh
  await p.click('nav.tabs button[data-view="today"]'); await p.waitForTimeout(300);
  await p.click('#openPlan'); await p.waitForTimeout(300); await p.click('#pvNext'); await p.waitForTimeout(200); await p.click('#pvPlanWeek'); await p.waitForTimeout(200);
  await p.fill('#wbText', 'Pondělí: Intervaly 6× 800 m\nčtvrtek: Tempo 5 km\nsobota: 12 km lehce'); await p.click('#wbSplit'); await p.waitForTimeout(200);
  const warn = await p.evaluate(() => { const w = document.querySelector('#wbMsg .planwarn'); return w ? w.innerText : null; });
  console.log(JSON.stringify({ today, rpeShown, day, ov, warn, errs }, null, 1)); await b.close(); })();
