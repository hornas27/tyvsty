// Smoke scénář: pauza – nemoc (Nastavení → banner, plán kouče, příznaky, série se nepřeruší, mapa roku, Už jsem zdravý → návrat 80 %), dovolená (trénink cokoli, váhy mimo progresi), překryv, Bilance
const { chromium } = require('playwright'); const SP = process.env.OUT;
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); await p.clock.install({ time: new Date(process.env.FAKE_NOW) });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/TUNNEL|Failed to load/.test(m.text())) errs.push(m.text()); });
  await p.goto(process.env.DEMO_URL); await p.waitForTimeout(500);
  await p.evaluate(() => {
    const H = { mobil: true, hygiena: true, gauc: true, zapis: true, budik: true }, days = {};
    ['2026-11-10', '2026-11-11', '2026-11-12'].forEach(k => { days[k] = { date: k, habits: { ...H } }; });
    days['2026-11-08'] = { date: '2026-11-08', lifts: { incline: { w: 60, r: 8 } } };
    localStorage.setItem('tvt-days', JSON.stringify(days));
  });
  await p.reload(); await p.waitForTimeout(700);
  const S = () => p.evaluate(() => JSON.parse(localStorage.getItem('tvt-settings') || '{}'));
  // 1) Nastavení → Nemoc od 13. 11.
  await p.click('nav.tabs button[data-view="settings"]'); await p.waitForTimeout(300); await p.evaluate(() => document.querySelectorAll('#v-settings details.setsec').forEach(d => { d.open = true; }));
  await p.fill('#psFrom', '2026-11-13'); await p.click('#psSave'); await p.waitForTimeout(300);
  const pauses = (await S()).pauses;
  await p.locator('#pauseCard').screenshot({ path: SP + '/p1_settings.png' });
  // 2) Dnes v nemoci
  await p.click('nav.tabs button[data-view="today"]'); await p.waitForTimeout(300);
  await p.click('#pauseTrain [data-sick="neck"]'); await p.waitForTimeout(300);
  const sick = await p.evaluate(() => ({ banner: document.getElementById('pauseBanner').innerText, coach: document.getElementById('coachPlan').innerText, ready: document.getElementById('coachReady').innerText, watch: document.getElementById('coachWatch').innerText, train: document.getElementById('pauseTrain').innerText, trainBoxHidden: document.getElementById('trainBox').hidden, exHidden: document.getElementById('exList').hidden }));
  const daySick = await p.evaluate(() => JSON.parse(localStorage.getItem('tvt-days'))['2026-11-15'].sick);
  await p.screenshot({ path: SP + '/p2_sick.png', fullPage: true });
  // série a mapa
  await p.click('nav.tabs button[data-view="overview"]'); await p.waitForTimeout(400);
  const streak = await p.textContent('#k-streak'); const mapPause = await p.evaluate(() => document.querySelectorAll('#mapGrid .lp').length);
  const trainKpi = await p.evaluate(() => document.getElementById('k-train').innerText + ' | ' + document.getElementById('k-trainS').innerText);
  // 3) Už jsem zdravý → návrat
  await p.click('nav.tabs button[data-view="today"]'); await p.waitForTimeout(300);
  await p.click('#pauseEnd'); await p.waitForTimeout(400);
  const back = await p.evaluate(() => ({ pauses: JSON.parse(localStorage.getItem('tvt-settings')).pauses, bannerHidden: document.getElementById('pauseBanner').hidden, coach: document.getElementById('coachPlan').innerText, hint: (document.querySelector('small[data-hint="incline"]') || {}).innerText }));
  // 4) Dovolená 16.–22. 11.
  await p.click('nav.tabs button[data-view="settings"]'); await p.waitForTimeout(300); await p.evaluate(() => document.querySelectorAll('#v-settings details.setsec').forEach(d => { d.open = true; }));
  await p.click('#psType [data-t="vac"]'); await p.fill('#psFrom', '2026-11-16'); await p.fill('#psTo', '2026-11-22'); await p.selectOption('#psPer', '3'); await p.click('#psSave'); await p.waitForTimeout(300);
  // překryv
  await p.click('#psType [data-t="sick"]'); await p.fill('#psFrom', '2026-11-18'); await p.click('#psSave'); await p.waitForTimeout(200);
  const clash = await p.textContent('#psMsg');
  await p.locator('#pauseCard').screenshot({ path: SP + '/p3_settings2.png' });
  await p.click('nav.tabs button[data-view="today"]'); await p.waitForTimeout(300);
  await p.click('#nextDay'); await p.waitForTimeout(300);
  await p.click('#pauseTrain [data-vac="gym"]'); await p.waitForTimeout(300);
  const vac = await p.evaluate(() => ({ banner: document.getElementById('pauseBanner').innerText, train: document.getElementById('pauseTrain').innerText, exVisible: !document.getElementById('exList').hidden, runLogVisible: !document.getElementById('runLog').hidden }));
  await p.fill('li[data-ex="pull"] input[data-f="w"]', '40').catch(() => {}); await p.waitForTimeout(200);
  const vacHint = await p.evaluate(() => (document.querySelector('small[data-hint]') || {}).innerText);
  await p.click('#pauseTrain [data-vac="beh"]'); await p.waitForTimeout(300);
  const vacRun = await p.evaluate(() => ({ runLogVisible: !document.getElementById('runLog').hidden, day: JSON.parse(localStorage.getItem('tvt-days'))['2026-11-16'] }));
  await p.screenshot({ path: SP + '/p4_vac.png', fullPage: true });
  // 5) Bilance týdne 9. 11.
  await p.click('nav.tabs button[data-view="overview"]'); await p.waitForTimeout(300);
  await p.click('#openReview'); await p.waitForTimeout(400);
  const review = await p.evaluate(() => document.getElementById('rvRows').innerText.split('\n').filter(l => /Pauza|nemoc|Tréninky|\/ /.test(l)).join(' | '));
  console.log(JSON.stringify({ pauses, sick, daySick, streak, mapPause, trainKpi, back, clash, vac, vacHint, vacRun, review, errs }, null, 1)); await b.close(); })();
