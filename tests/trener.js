// Smoke scénář: trener – záložka Trenér (Co o tobě vím: VDOT, tempa, čerstvost, aerobní forma, síla), chat s historií, paměť, deník, bezpečnost, rozbor týdne, dotaz k běhu z Dnes
const { chromium } = require('playwright'); const SP = process.env.OUT;
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); await p.clock.install({ time: new Date(process.env.FAKE_NOW) });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/TUNNEL|Failed to load/.test(m.text())) errs.push(m.text()); });
  await p.goto(process.env.DEMO_URL); await p.waitForTimeout(500);
  // 6 týdnů realistických dat (smyšlená): běhy Po/Čt/So s tepem, gym Út/St/Pá/Ne s váhami, spánek, váha, kcal
  await p.evaluate(() => {
    const days = {}, add = (k, n) => { const d = new Date(k + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
    let mon = '2026-10-05';
    for (let w = 0; w < 6; w++, mon = add(mon, 7)) {
      for (let i = 0; i < 7; i++) {
        const k = add(mon, i); if (k > '2026-11-14') continue;
        const d = { date: k, bed: '23:10', wake: '06:40', energy: 4, weight: 86 + w * 0.15 + (i % 3) * 0.1, kcal: 3500 + (i % 2) * 300, protein: 165, habits: {} };
        if (i === 0) { d.training = true; d.run = '15 min rozklus, 4× 1 km v 4:35/km, výklus'; d.runLog = { km: 8, sec: 8 * 300 - w * 30, hr: 165, feel: 4 }; d.rpe = 8; }
        if (i === 3) { d.training = true; d.run = '7 km lehce'; d.runLog = { km: 7, sec: 7 * (370 - w * 3), hr: 148 - w, feel: 2 }; d.rpe = 4; }
        if (i === 5) { d.training = true; d.run = 'long run'; d.runLog = { km: 11 + w, sec: Math.round((11 + w) * (375 - w * 2)), hr: 150, feel: 3 }; d.rpe = 6; }
        if (i === 1) { d.training = true; d.lifts = { bulgar: { w: 30 + w * 2.5, r: 7 }, rdl: { w: 80, r: 8 } }; d.rpe = 8; }
        if (i === 2) { d.training = true; d.lifts = { bench: { w: 80, r: 6 } }; d.rpe = 7; }
        if (i === 4) { d.training = true; d.lifts = { pull: { w: 10 + w * 1.25, r: 8 }, ohp: { w: 50, r: 7 } }; d.rpe = 7; }
        if (i === 6) { d.training = true; d.lifts = { incline: { w: 60 + w * 2.5, r: 7 } }; d.rpe = 7; }
        days[k] = d;
      }
    }
    days['2026-11-07'].runLog = { km: 5, sec: 23 * 60 + 10, hr: 176, feel: 5, max: true }; days['2026-11-07'].run = 'test 5 km na plno';
    localStorage.setItem('tvt-days', JSON.stringify(days));
    localStorage.setItem('tvt-settings', JSON.stringify({ runProfile: 'Test profil: max tep 192.', hmGoal: '1:40:00', kcalTarget: 3800 }));
    localStorage.removeItem('tvt-coach');
  });
  await p.reload(); await p.waitForTimeout(800);
  const tabs = await p.$$eval('#tabs button', bs => bs.map(x => x.dataset.view));
  await p.click('#tabs [data-view="coach"]'); await p.waitForTimeout(400);
  const card = await p.evaluate(() => ({ kpis: document.getElementById('tcKpis').innerText, paces: document.getElementById('tcPaces').innerText, more: document.getElementById('tcMore').innerText }));
  const st = await p.evaluate(() => JSON.parse(document.getElementById('tcRaw').textContent));
  await p.screenshot({ path: SP + '/tr1_card.png', fullPage: true });
  // chat: rychlá otázka, pak navazující, pak paměť
  await p.click('#tcQuick [data-q]'); await p.waitForTimeout(700);
  await p.fill('#tcIn', 'Co mám dělat zítra? Mám v plánu tempo.'); await p.click('#tcSend'); await p.waitForTimeout(700);
  await p.fill('#tcIn', 'Po dlouhém běhu mě bolí lýtko.'); await p.press('#tcIn', 'Enter'); await p.waitForTimeout(700);
  const chat1 = await p.$$eval('#tcChat .tmsg', ms => ms.map(m => m.className.split(' ')[1] + ': ' + m.querySelector('p').innerText.slice(0, 140)));
  const pend = await p.evaluate(() => { const c = JSON.parse(localStorage.getItem('tvt-coach')); return c.mem.map(m => m.t).join('|'); }); // ukládá se samo
  const mem = await p.textContent('#tcMemList');
  await p.click('[data-logok]'); await p.waitForTimeout(200);
  const log = await p.evaluate(() => document.getElementById('tcLog').innerText);
  // bezpečnost
  await p.fill('#tcIn', 'Při běhu mám tlak na hrudi.'); await p.click('#tcSend'); await p.waitForTimeout(400);
  const safety = await p.evaluate(() => { const m = [...document.querySelectorAll('#tcChat .tmsg')].pop(); return { safe: m.classList.contains('safe'), t: m.innerText.slice(0, 80) }; });
  // rozbor týdne
  await p.click('#tabs [data-view="overview"]'); await p.waitForTimeout(300); await p.click('#openReview'); await p.waitForTimeout(400); await p.click('#tcWeekBtn'); await p.waitForTimeout(700);
  const week = await p.evaluate(() => document.getElementById('tcWeekOut').innerText + ' MSG:' + document.getElementById('tcWeekMsg').innerText);
  await p.screenshot({ path: SP + '/tr2_chat.png', fullPage: true });
  await p.click('#tabs [data-view="coach"]'); await p.waitForTimeout(300);
  // dotaz k běhu z Dnes (sobota 14. 11.) → připnutý k běhu, vidět i v Trenérovi
  await p.click('#tabs [data-view="today"]'); await p.waitForTimeout(300);
  await p.click('#prevDay'); await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelectorAll('.foldrow:not([hidden])').forEach(b => b.click())); await p.waitForTimeout(150);
  await p.fill('#rlAsk', 'Byl ten long run moc rychlý?'); await p.click('#rlAskBtn'); await p.waitForTimeout(700);
  const thread = await p.evaluate(() => document.getElementById('rlAnswer').innerText);
  await p.locator('#runLog').screenshot({ path: SP + '/tr3_runthread.png' });
  await p.click('#rlMax'); await p.waitForTimeout(700);
  const maxSaved = await p.evaluate(() => JSON.parse(localStorage.getItem('tvt-days'))['2026-11-14'].runLog.max);
  // po reloadu zůstává historie
  await p.reload(); await p.waitForTimeout(800);
  await p.click('#tabs [data-view="coach"]'); await p.waitForTimeout(400);
  const after = await p.evaluate(() => ({ n: document.querySelectorAll('#tcChat .tmsg').length, tag: !!document.querySelector('#tcChat .ttag'), mem: document.getElementById('tcMemList').innerText }));
  // dlouhá historie → shrnutí starších zpráv
  await p.evaluate(() => { const c = JSON.parse(localStorage.getItem('tvt-coach')); for (let i = 0; i < 30; i++) c.msgs.unshift({ id: 'old' + i, at: 1760000000000 + i, role: i % 2 ? 'coach' : 'me', text: 'stará zpráva ' + i }); localStorage.setItem('tvt-coach', JSON.stringify(c)); });
  await p.reload(); await p.waitForTimeout(800); await p.click('#tabs [data-view="coach"]'); await p.waitForTimeout(300);
  const olderBtn = await p.isVisible('#tcOlder');
  await p.fill('#tcIn', 'A co dál?'); await p.click('#tcSend'); await p.waitForTimeout(700);
  const sum = await p.evaluate(() => { const c = JSON.parse(localStorage.getItem('tvt-coach')); return { summary: c.summary, sumUpto: c.sumUpto, n: c.msgs.length }; });
  await p.click('#tcCopy'); await p.waitForTimeout(300);
  const copy = await p.textContent('#tcCopyMsg');
  // Nastavení: cílový čas
  await p.click('#openSet'); await p.waitForTimeout(300);
  const hmGoal = await p.evaluate(() => JSON.parse(localStorage.getItem('tvt-settings')).hmGoal);
  const out = { tabs, card, vdot: st.beh && st.beh.forma_vdot, hm: st.beh && st.beh.odhad_pulmaraton, tempa: st.beh && st.beh.tempa, aer: st.aerobni_forma, eh: st.lehce_vs_tvrde_28_dni, sila: (st.sila || []).slice(0, 3), telo: st.telo, chat1, pend, mem, log, safety, week, thread, maxSaved, after, olderBtn, sum, copy, hmGoal, errs };
  console.log(JSON.stringify(out, null, 1));
  const ok = tabs.includes('coach') && st.beh && st.beh.forma_vdot > 40 && st.beh.forma_vdot < 48 && /test/.test(st.beh.zdroj) && !('zatez' in st) && st.sila.length >= 4
    && chat1.length >= 6 && /Historie: [24]/.test(chat1.join('|')) && /lýtko/.test(pend) && /lýtko/.test(mem) && /Dodržel/.test(log) && safety.safe && /hrudi|155/.test(safety.t)
    && /Hlavní věc/.test(week) && /long run/.test(thread) && /k běhu/.test(thread) && maxSaved === true && after.n >= 9 && after.tag && /lýtko/.test(after.mem)
    && olderBtn && sum.summary && sum.sumUpto > 0 && /Zkopírováno|Kopírování/.test(copy) && hmGoal === '1:40:00' && !errs.length;
  console.log(ok ? 'PASS' : 'FAIL'); await b.close(); process.exit(ok ? 0 : 1);
})();
