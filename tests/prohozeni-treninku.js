// Smoke scénář: prohozeni-treninku – prohození dnů v Plánu týdne (⇄ Prohodit), plán běhu na Dnes jen ke čtení, vrácení týdne, trvalost po reloadu
const { chromium } = require('playwright'); const SP = process.env.OUT;
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 390, height: 844 } }); await p.clock.install({ time: new Date(process.env.FAKE_NOW) });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(process.env.DEMO_URL); await p.evaluate(() => { localStorage.clear(); localStorage.setItem('tvt-days', JSON.stringify({ '2026-11-16': { date: '2026-11-16', run: '6x 2 min rychle' } })); }); await p.reload(); await p.waitForTimeout(800);
  const o = {}; const st = async () => ({ day: await p.textContent('#daySub'), train: (await p.textContent('#trainBox b')).trim(), ex: !(await p.isHidden('#exList')), runF: !(await p.isHidden('#runField')), run: await p.textContent('#runPlanTxt') });
  o.sunday = await st();
  await p.click('#nextDay'); await p.waitForTimeout(200);
  o.monBefore = await st();
  // Plán týdne: Po ↔ Út
  await p.click('#openPlan'); await p.waitForTimeout(400);
  await p.click('[data-pv="swapopen"][data-slot="2026-11-16"]'); await p.waitForTimeout(150);
  await p.click('[data-pv="swap"][data-to="2026-11-17"]'); await p.waitForTimeout(300);
  o.undoTxt = await p.textContent('#undoTxt');
  await p.click('#pvBack'); await p.waitForTimeout(300);
  o.monAfter = await st();
  await p.click('#nextDay'); await p.waitForTimeout(200); o.tueAfter = await st();
  await p.screenshot({ path: SP + '/swap_tue.png', fullPage: false });
  const tb = await p.$('.blk-train'); await tb.screenshot({ path: SP + '/swap_card.png' });
  // reload drží
  await p.reload(); await p.waitForTimeout(800); await p.click('#nextDay'); await p.click('#nextDay'); await p.waitForTimeout(200); o.tueReload = await st();
  // vrátit týden
  await p.click('#openPlan'); await p.waitForTimeout(400); await p.click('#pvReset'); await p.waitForTimeout(300); await p.click('#pvBack'); await p.waitForTimeout(300);
  o.tueReset = await st();
  await p.click('#prevDay'); await p.waitForTimeout(200); o.monReset = await st();
  // tento týden: Ne ↔ Čt a přehled
  await p.click('#goToday'); await p.waitForTimeout(200);
  await p.click('#openPlan'); await p.waitForTimeout(400);
  await p.click('[data-pv="swapopen"][data-slot="2026-11-15"]'); await p.waitForTimeout(150); await p.click('[data-pv="swap"][data-to="2026-11-12"]'); await p.waitForTimeout(300);
  await p.click('#pvBack'); await p.waitForTimeout(300); o.sunSwap = await st();
  await p.click('nav.tabs button[data-view="overview"]'); await p.waitForTimeout(400); o.kTrain = await p.textContent('#k-train');
  o.stored = await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('tvt-days')); return Object.fromEntries(Object.entries(d).map(([k, v]) => [k, { plan: v.plan, run: v.run }])); });
  console.log(JSON.stringify({ ...o, errs }, null, 1)); await b.close(); })();
