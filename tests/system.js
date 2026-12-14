// Smoke scénář: system – mise s levely (váha, půlmaraton), oblasti života, souboj měsíce, týdenní kontrola se 3 věcmi, Dnes karta Mise a týden
const { chromium } = require('playwright'); const SP = process.env.OUT;
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); await p.clock.install({ time: new Date(process.env.FAKE_NOW) });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/TUNNEL|Failed to load/.test(m.text())) errs.push(m.text()); });
  await p.goto(process.env.DEMO_URL); await p.waitForTimeout(500);
  // smyšlená data od 5. 10. (celý říjen = minulý měsíc pro souboj listopadu)
  await p.evaluate(() => {
    const days = {}, add = (k, n) => { const d = new Date(k + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
    for (let k = '2026-10-05', i = 0; k <= '2026-11-14'; k = add(k, 1), i++) {
      const wd = new Date(k + 'T12:00:00').getDay();
      const d = { date: k, bed: i % 4 ? '23:00' : '00:40', wake: '06:45', energy: 4, weight: 86 + i * 0.03, kcal: i % 3 ? 3900 : 3300, protein: 170, habits: {} };
      if ([1, 4, 6].includes(wd)) { d.training = true; d.runLog = { km: wd === 6 ? 12 : 7, sec: (wd === 6 ? 12 : 7) * 360, hr: 150, feel: 3 }; }
      if ([2, 3, 5, 0].includes(wd) && i % 5) { d.training = true; d.lifts = { bench: { w: 80, r: 6 } }; }
      days[k] = d;
    }
    days['2026-11-07'].runLog = { km: 5, sec: 1390, hr: 176, feel: 5, max: true };
    localStorage.setItem('tvt-days', JSON.stringify(days));
    localStorage.setItem('tvt-settings', JSON.stringify({ kcalTarget: 3800, goals: [
      { id: 'gw', type: 'weight', target: 90, from: '2026-10-05', to: '2026-12-31', start: 86 },
      { id: 'gh', type: 'hm', target: 6000, from: '2026-10-20', to: '2027-06-30', start: 6800 },
      { id: 'gc', type: 'custom', name: 'Videa', unit: 'ks', target: 12, start: 0, cur: 2, from: '2026-11-01', to: '2026-12-31' }],
      weekGoals: { '2026-11-09': [{ type: 'bed', n: 5 }, { type: 'text', t: 'Natočit 1 video' }] } }));
    localStorage.removeItem('tvt-coach');
  });
  await p.reload(); await p.waitForTimeout(900);
  const today = await p.evaluate(() => ({ card: document.getElementById('goalCard').innerText, hidden: document.getElementById('goalCard').hidden, hero: document.getElementById('goalLines').innerText, banner: !document.getElementById('sumBanner').hidden }));
  const lvSaved = await p.evaluate(() => JSON.parse(localStorage.getItem('tvt-settings')).goals.map(g => [g.id, g.lv, g.lvAt || null]));
  await p.click('#goalCard [data-wgdone="1"]'); await p.waitForTimeout(400);
  const wkDone = await p.evaluate(() => JSON.parse(localStorage.getItem('tvt-settings')).weekGoals['2026-11-09'][1].done);
  await p.locator('#goalCard').screenshot({ path: SP + '/sy1_today.png' });
  // týdenní kontrola z banneru
  await p.click('#tabs [data-view="overview"]'); await p.waitForTimeout(300); await p.click('#openReview'); await p.waitForTimeout(500);
  const rv1 = await p.evaluate(() => ({ had: document.getElementById('rvHad').innerText, duel: document.getElementById('rvDuel').innerText, areas: document.getElementById('rvAreas').innerText, goal: document.getElementById('rvGoal').innerText }));
  // oblasti
  const ins = await p.$$('#rvAreas .arrow input');
  await ins[0].fill('Tělo'); await ins[1].fill('90 kg a půlmaraton pod 1:40'); await p.click('#arSave'); await p.waitForTimeout(400);
  await p.click('#arEdit'); await p.waitForTimeout(200);
  const ins2 = await p.$$('#rvAreas .arrow input'); await ins2[2].fill('Byznys'); await ins2[3].fill('Stabilní příjem'); await p.click('#arSave'); await p.waitForTimeout(400);
  const areas = await p.evaluate(() => JSON.parse(localStorage.getItem('tvt-settings')).areas);
  // 3 věci na další týden
  await p.click('#rvGoal [data-sug="0"]'); await p.waitForTimeout(300);
  await p.fill('#rvText', 'Natočit 2 videa'); await p.click('#rvSave'); await p.waitForTimeout(300);
  await p.click('#rvGoal [data-sug="0"]'); await p.waitForTimeout(300);
  const g3 = await p.evaluate(() => ({ list: JSON.parse(localStorage.getItem('tvt-settings')).weekGoals['2026-11-16'], txt: document.getElementById('rvGoal').innerText }));
  await p.click('#rvGoal [data-wgdel="2"]'); await p.waitForTimeout(300);
  const g2 = await p.evaluate(() => JSON.parse(localStorage.getItem('tvt-settings')).weekGoals['2026-11-16'].length);
  // souboj: prohodit metriku
  const before = await p.evaluate(() => [...document.querySelectorAll('#rvDuel .drow span')].map(x => x.textContent));
  await p.click('#rvDuel [data-dswap]'); await p.waitForTimeout(300);
  const after = await p.evaluate(() => [...document.querySelectorAll('#rvDuel .drow span')].map(x => x.textContent));
  await p.click('#tcWeekBtn'); await p.waitForTimeout(700);
  const coachWk = await p.textContent('#tcWeekOut');
  await p.screenshot({ path: SP + '/sy2_review.png', fullPage: true });
  // mise do oblasti přes Nastavení (půlmaraton)
  await p.click('#arMise'); await p.waitForTimeout(400);
  await p.click('#gsType [data-t="hm"]'); await p.waitForTimeout(150);
  await p.fill('#gsTarget', '1:45:00'); await p.selectOption('#gsArea', { label: 'Tělo' }); await p.fill('#gsTo', '2027-05-01'); await p.click('#gsSave'); await p.waitForTimeout(400);
  const newHm = await p.evaluate(() => JSON.parse(localStorage.getItem('tvt-settings')).goals.find(g => g.type === 'hm' && g.target === 6300));
  // level up: váha vyskočí → Nový level
  await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('tvt-days')); ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15'].forEach(k => { d[k] = { ...(d[k] || { date: k }), weight: 88.4 }; }); localStorage.setItem('tvt-days', JSON.stringify(d)); });
  await p.reload(); await p.waitForTimeout(900);
  const lvUp = await p.evaluate(() => ({ card: document.getElementById('goalCard').innerText, g: JSON.parse(localStorage.getItem('tvt-settings')).goals.find(g => g.id === 'gw') }));
  await p.locator('#goalCard').screenshot({ path: SP + '/sy3_levelup.png' });
  await p.click('#tabs [data-view="coach"]'); await p.waitForTimeout(300);
  const st = await p.evaluate(() => JSON.parse(document.getElementById('tcRaw').textContent));
  const out = { today, lvSaved, wkDone, rv1, areas, g3, g2, before, after, coachWk, newHm, lvUp: { card: lvUp.card.slice(0, 400), lv: lvUp.g.lv, lvAt: lvUp.g.lvAt }, ai: { oblasti: st.oblasti_zivota, mise: st.mise, tri: st.tri_veci_tento_tyden, souboj: st.souboj_mesice }, errs };
  console.log(JSON.stringify(out, null, 1));
  const ok = !today.hidden && /Mise/i.test(today.card) && /Level \d\/4/.test(today.card) && /Souboj/i.test(today.card) && /Tento týden/i.test(today.card) && /L\d\/4/.test(today.hero)
    && lvSaved.every(x => x[1] != null && x[2] === null) && wkDone === true && /Vedeš|Prohráváš|remíza/.test(rv1.duel) && /3 věci tohoto týdne/.test(rv1.had)
    && areas.length === 2 && areas[0].name === 'Tělo' && g3.list.length === 3 && /Máš 3 věci/.test(g3.txt) && g2 === 2 && before.join() !== after.join() && /Hlavní věc/.test(coachWk)
    && newHm && newHm.area === areas[0].id && lvUp.g.lv >= 2 && lvUp.g.lvAt === '2026-11-15' && /Nový level/.test(lvUp.card)
    && st.oblasti_zivota.length === 2 && st.mise.some(m => m.level) && st.tri_veci_tento_tyden.length === 2 && st.souboj_mesice && !errs.length;
  console.log(ok ? 'PASS' : 'FAIL'); await b.close(); process.exit(ok ? 0 : 1);
})();
