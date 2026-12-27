// Smoke scénář: mozek – znalosti trenéra opravdu jdou do AI, přehled z Gemini → čísla → potvrzení, start 20 km, rozbor sám, Dnes nestíhám, přepínač váhy
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), SP = process.env.OUT, RACE = '2027-03-13';
const errs = [], out = {}; const ok = (c, t, x) => { if (!c) errs.push('NESEDÍ: ' + t + (x === undefined ? '' : ' ' + JSON.stringify(x))); };
(async () => {
  // 1) ai.js: co se skutečně pošle modelu
  const ai = fs.readFileSync(path.join(__dirname, '..', 'ai.js'), 'utf8'), win = {}; new Function('window', fs.readFileSync(path.join(__dirname, '..', 'znalosti.js'), 'utf8'))(win);
  const cut = (a, b) => ai.slice(ai.indexOf(a), ai.indexOf(b)), parts = new Function('window', cut('const COACH = `', 'const CHAT_TASK') + cut('function coachParts', 'const txt') + 'return coachParts;')(win)('ÚKOL', { profile: 'PROFIL-X', data: { a: 1 } }, 'NAVÍC'), all = parts.join('\n');
  ok(win.COACH_KNOW.length === 10 && win.COACH_KNOW.every(k => k.pts.length >= 2 && /^https:/.test(k.url)), 'deset zdrojů'); win.COACH_KNOW.forEach(k => k.pts.forEach(p => ok(all.includes(p), 'zápisek v promptu', p))); ok(/PROFIL-X/.test(all) && /NAVÍC/.test(all), 'profil v promptu'); out.znaku = all.length;
  const b = await chromium.launch();
  const open = async (day, days, set) => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Europe/Prague' }), p = await c.newPage(); await p.clock.install({ time: new Date(day + 'T12:00:00') });
    p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/TUNNEL|Failed to load/.test(m.text())) errs.push(m.text()); });
    await p.goto(process.env.DEMO_URL); await p.waitForTimeout(300); await p.evaluate(([d, s]) => { localStorage.setItem('tvt-days', JSON.stringify(d)); localStorage.setItem('tvt-settings', JSON.stringify(s)); }, [days, { kcalTarget: 3500, sleepTarget: 7, ...set }]); await p.reload(); await p.waitForTimeout(600);
    p.view = async v => { await p.click(`[data-view="${v}"]`); await p.waitForTimeout(250); }; p.get = k => p.evaluate(x => JSON.parse(localStorage.getItem(x)), k); p.raw = async () => { await p.view('coach'); return p.evaluate(() => JSON.parse(document.getElementById('tcRaw').textContent)); }; return p; };
  const add = (k, n) => { const d = new Date(k + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const prep = { hmDate: RACE, hmGoal: '1:50:00', racePrep: { from: '2026-12-28', race: RACE, goal: 6600, base: [{ mon: '2026-12-28', km: 12, long: 4, phase: 'comeback' }] } };
  const days = {}; for (let n = -40; n < 0; n++) { const k = add('2026-12-28', n); days[k] = { date: k, weight: +(86 + n * 0.03 + (n % 2) * 0.4).toFixed(1), kcal: 3500, protein: 170, habits: {} }; } days['2026-12-05'].runLog = { km: 5, sec: 1900, hr: 150, feel: 2 };

  // 2) pondělí = první den: 6 km v klidu, starý plán se sám přepočítá
  const p = await open('2026-12-28', days, { ...prep, goals: [{ id: 'gw', type: 'weight', target: 90, from: '2026-12-01', to: '2027-04-01', start: 85 }] });
  const plan = await p.innerText('#runPlanTxt'); out.pondeli = plan; ok(/^Rozjezd · 6 km/.test(plan), 'pondělí 6 km', plan);
  await p.view('coach'); await p.waitForTimeout(3400); const s1 = await p.get('tvt-settings'); out.tydny = s1.racePrep.base.map(x => x.km + '/' + x.long).join(', '); ok(s1.racePrep.v === 2 && s1.racePrep.base[0].km === 20 && s1.racePrep.base[1].km === 22, 'plán přepočítaný', s1.racePrep.base.slice(0, 3));
  const raw = await p.raw(); out.sobota = raw.pristich_7_dni.find(x => x.den === 'So').plan_behu; ok(/Long run · 8 km/.test(out.sobota) && /6 km/.test(raw.pristich_7_dni.find(x => x.den === 'Čt').plan_behu) && raw.upozorneni_planu_tydne.length === 0, 'týden 6 + 6 + 8', raw.pristich_7_dni);
  await p.locator('#tcPrep').screenshot({ path: SP + '/mz_plan.png' }); await p.click('[data-start="16"]'); await p.waitForTimeout(300); ok((await p.get('tvt-settings')).racePrep.base[0].km <= 16.5, 'jiný začátek'); await p.click('[data-start="20"]'); await p.waitForTimeout(300);
  await p.click('#tcKnowCard summary'); ok((await p.locator('#tcKnow details').count()) === 10 && /10 zdrojů/.test(await p.innerText('#tcKnowN')), 'zdroje vidět'); await p.click('#tcKnow details >> nth=3'); await p.locator('#tcKnowCard').screenshot({ path: SP + '/mz_zdroje.png' });

  // 3) Dnes nestíhám: přesunout na čtvrtek a vrátit, zkrátit, vynechat
  await p.view('today'); await p.click('[data-busy="open"]'); await p.locator('#trainCard').screenshot({ path: SP + '/mz_nestiham.png' }); ok(/čtvrtek/.test(await p.innerText('#busyBox')), 'nabídne čtvrtek'); await p.click('[data-busy="move"]'); await p.waitForTimeout(300);
  let d = await p.get('tvt-days'); ok(/^Rozjezd · 6 km/.test(d['2026-12-31'].run) && d['2026-12-28'].runSkip && /bez běhu/.test(await p.innerText('#runPlanTxt')), 'přesunuto', d['2026-12-31']); await p.click('[data-busy="undo"]'); await p.waitForTimeout(300); d = await p.get('tvt-days'); ok(!d['2026-12-31'].run && !d['2026-12-28'].runSkip && /^Rozjezd · 6 km/.test(await p.innerText('#runPlanTxt')), 'vráceno');
  await p.click('[data-busy="open"]'); await p.click('[data-busy="short"]'); await p.waitForTimeout(300); ok(/3 km/.test(await p.innerText('#runPlanTxt')), 'zkráceno'); await p.click('[data-busy="undo"]'); await p.waitForTimeout(300);
  // 4) rozbor sám po zápisu
  await p.fill('#rl-km', '6'); await p.fill('#rl-time', '37:30'); await p.press('#rl-time', 'Tab'); await p.click('[data-feel="2"]'); await p.waitForTimeout(300); ok(!(await p.isVisible('#rlOut')) && await p.isVisible('#rlAuto') && !(await p.isVisible('#busyBox')), 'zatím bez rozboru'); await p.clock.runFor(21000); await p.waitForTimeout(600); d = await p.get('tvt-days');
  ok(d['2026-12-28'].runLog.review && d['2026-12-28'].runLog.review.auto == null && await p.isVisible('#rlApply'), 'rozbor přišel sám, přidání km jen jako návrh', d['2026-12-28'].runLog.review); await p.locator('#runLog').screenshot({ path: SP + '/mz_rozbor.png' });

  // 5) váha: přepínač
  await p.view('overview'); const avgT = await p.innerText('#wCard'); out.prumer = [await p.innerText('#wNow'), await p.innerText('#wNowS'), await p.innerText('#wGoal')]; ok(/posledních 7 dní · [+−±]/.test(avgT) && /Cíl 90 kg/.test(avgT) && /chybí/.test(avgT), 'průměr', out.prumer); await p.locator('#wCard').screenshot({ path: SP + '/mz_vaha_prumer.png' });
  await p.click('#wMode [data-m="now"]'); out.aktualni = [await p.innerText('#wNow'), await p.innerText('#wNowS')]; ok(/vážení včera/.test(out.aktualni[1]) && (await p.locator('#wChart circle').count()) > 20, 'aktuální', out.aktualni); await p.locator('#wCard').screenshot({ path: SP + '/mz_vaha_aktualni.png' }); await p.reload(); await p.waitForTimeout(500); await p.view('overview'); ok(await p.getAttribute('#wMode [data-m="now"]', 'aria-pressed') === 'true', 'volba se pamatuje');

  // 6) přehled z Gemini → čísla → potvrzení → trenér s nimi počítá
  await p.click('#openSet'); await p.evaluate(() => document.querySelectorAll('details.setsec').forEach(x => { x.open = true; })); await p.fill('#rpText', 'Smyšlený přehled'); await p.click('#rpSave'); await p.waitForTimeout(700); const f = await p.innerText('#rpFacts'); out.fakta = f; ok(/Sedí to/.test(f) && /10 km/.test(f) && /50:00/.test(f) && !/1:10/.test(f) && !(await p.get('tvt-settings')).runFacts, 'nabídne čísla, nesmysl zahodí', f);
  await p.locator('#rpCard').screenshot({ path: SP + '/mz_fakta.png' }); await p.click('[data-rpdel="injuries.0"]'); await p.click('#rpOk'); await p.waitForTimeout(400); const s2 = await p.get('tvt-settings'); ok(s2.runFacts.records.length === 1 && s2.runFacts.records[0].sec === 3000 && s2.runFacts.injuries.length === 0, 'potvrzeno', s2.runFacts);
  const r2 = await p.raw(); out.beh = r2.beh; ok(/starší výkon/.test(r2.beh.zdroj) && /Tep do 146/.test(r2.pristich_7_dni.find(x => x.den === 'Čt').plan_behu), 'forma a tep z minulosti', r2.beh); ok(!/NaN|undefined/.test(await p.innerText('#v-coach')), 'text'); await p.screenshot({ path: SP + '/mz_trener.png', fullPage: true });
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nepřetéká');

  // 7) po dvou týdnech: splněno → 25 km a první rychlejší běh, vynechaný týden → stupeň se opakuje
  for (const done of [true, false]) { const dd = JSON.parse(JSON.stringify(days)); [['2026-12-28', 6], ['2026-12-31', 6], ['2027-01-02', 8], ...(done ? [['2027-01-04', 7], ['2027-01-07', 6], ['2027-01-09', 9]] : [])].forEach(([k, km]) => { dd[k] = { date: k, training: true, run: 'Rozjezd · ' + km + ' km', runLog: { km, sec: km * 370, hr: 145, feel: 2, review: { verdict: 'ok', head: 'x', text: 'x' } } }; });
    const q = await open('2027-01-11', dd, { ...prep, racePrep: { ...prep.racePrep, v: 2 } }), t = await q.innerText('#runPlanTxt'); out['tyden3_' + done] = t; ok(done ? /^První rychlejší běh/.test(t) : /^Rozjezd · 7 km/.test(t), 'třetí týden ' + done, t); if (done) { const w = await q.innerText('#v-today'); ok(!/km tento týden \(\+/.test(w), 'hlídač se nehádá s plánem'); } }
  console.log(JSON.stringify({ out, errs }, null, 1)); await b.close(); if (errs.length) process.exit(1); })();
