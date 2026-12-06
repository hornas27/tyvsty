// Smoke scénář: cile – cíle s termínem (váha a cvik): přidání v Nastavení, karta na Dnes, hero, Přehled, kalorie podle tempa, kouč, úprava a smazání
const { chromium } = require('playwright'); const SP = process.env.OUT;
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); await p.clock.install({ time: new Date(process.env.FAKE_NOW) });
  const errs = [], bad = []; const ok = (n, c, x) => { if (!c) bad.push(n + ' ' + JSON.stringify(x)); };
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/TUNNEL|Failed to load/.test(m.text())) errs.push(m.text()); });
  await p.goto(process.env.DEMO_URL); await p.waitForTimeout(500);
  await p.evaluate(() => {
    const days = {}, add = (k, o) => { days[k] = { date: k, ...days[k], ...o }; };
    // 3 týdny vážení: 85,8 → 86,5 (pomalu, ~0,3 kg/týden); bench (Ne = hořejšek?) zapisujeme do historie
    for (let i = 20; i >= 0; i--) { const dt = new Date('2026-11-15T12:00:00'); dt.setDate(dt.getDate() - i); const k = dt.toISOString().slice(0, 10); add(k, { weight: Math.round((86.5 - i * 0.035) * 10) / 10, kcal: 3800 }); }
    add('2026-11-04', { lifts: { bench: { w: 80, r: 7 } } }); add('2026-11-11', { lifts: { bench: { w: 82.5, r: 6 } } });
    localStorage.setItem('tvt-days', JSON.stringify(days));
  });
  await p.reload(); await p.waitForTimeout(800);
  ok('bez cílů karta skrytá', await p.evaluate(() => document.getElementById('goalCard').hidden), 0);
  // Nastavení → Cíle s termínem
  await p.click('nav.tabs button[data-view="settings"]'); await p.waitForTimeout(300);
  await p.evaluate(() => { document.getElementById('goalSet').open = true; });
  await p.fill('#gsTarget', '90'); await p.fill('#gsTo', '2026-12-31'); await p.click('#gsSave'); await p.waitForTimeout(500);
  await p.click('#gsType [data-t="lift"]'); await p.selectOption('#gsEx', 'bench'); await p.fill('#gsTarget', '90'); await p.fill('#gsReps', '6'); await p.fill('#gsTo', '2027-01-31'); await p.click('#gsSave'); await p.waitForTimeout(500);
  const list = await p.$$eval('#gsList li span', x => x.map(e => e.textContent));
  ok('seznam', list.length === 2 && list.some(t => /Váha 90 kg · do 31\. 12\./.test(t)) && list.some(t => /Bench.*90 kg × 6/i.test(t)), list);
  await p.locator('#goalSet').screenshot({ path: SP + '/g1_nastaveni.png' });
  const goals = await p.evaluate(() => JSON.parse(localStorage['tvt-settings']).goals);
  ok('start váhy', goals[0].start > 86 && goals[0].start < 86.6, goals);
  // Dnes
  await p.click('nav.tabs button[data-view="today"]'); await p.waitForTimeout(500);
  const today = await p.evaluate(() => ({ hidden: document.getElementById('goalCard').hidden, txt: document.getElementById('goalToday').innerText, hero: document.getElementById('heroGoal').innerText.replace(/\n/g, ' '), watch: document.getElementById('coachWatch').innerText }));
  ok('karta Dnes', !today.hidden && /Váha 90 kg/.test(today.txt) && /Potřebuješ \+0,5 kg týdně/.test(today.txt) && /Pozadu/.test(today.txt) === false, today.txt);
  ok('kcal návrh', /Na tempo jez ~/.test(today.txt), today.txt);
  ok('hero', /90 kg do 31\. 12\./.test(today.hero), today.hero);
  ok('kouč bez starého tempa', !/Nabíráš pomalu/.test(today.watch), today.watch);
  await p.locator('#goalCard').screenshot({ path: SP + '/g2_dnes.png' });
  // nastavit kalorie tlačítkem
  const want = await p.getAttribute('#goalToday [data-gkcal]', 'data-gkcal');
  await p.click('#goalToday [data-gkcal]'); await p.waitForTimeout(500);
  const kt = await p.evaluate(() => JSON.parse(localStorage['tvt-settings']).kcalTarget);
  ok('kcal nastaveny', String(kt) === want, [kt, want]);
  ok('po změně čeká týden', /Dej tomu týden/.test(await p.innerText('#goalToday')), await p.innerText('#goalToday'));
  // Přehled
  await p.click('nav.tabs button[data-view="overview"]'); await p.waitForTimeout(500);
  const ov = await p.evaluate(() => ({ list: document.getElementById('goalOvList').innerText, rate: document.getElementById('rateStatus').innerText, ks: document.getElementById('kcalSuggest').hidden }));
  ok('Přehled', /Váha 90 kg/.test(ov.list) && /Bench/i.test(ov.list) && /Na cíl potřebuješ \+0,5 kg\/týden/.test(ov.rate) && ov.ks, ov);
  await p.locator('#goalOv').screenshot({ path: SP + '/g3_prehled.png' });
  // úprava: termín 28. 2. → menší tempo; smazání cviku
  await p.click('#goalOvSet'); await p.waitForTimeout(400);
  await p.click('#gsList [data-gsed="' + goals.find(g => g.type === 'weight').id + '"]'); await p.fill('#gsTo', '2027-02-28'); await p.click('#gsSave'); await p.waitForTimeout(400);
  const g2 = await p.evaluate(() => JSON.parse(localStorage['tvt-settings']).goals);
  ok('úprava', g2.length === 2 && g2.some(g => g.type === 'weight' && g.to === '2027-02-28' && g.start === goals[0].start), g2);
  const delSel = '#gsList [data-gsdel="' + g2.find(g => g.type === 'lift').id + '"]';
  await p.click(delSel); await p.click(delSel); await p.waitForTimeout(400);
  ok('smazání', (await p.evaluate(() => JSON.parse(localStorage['tvt-settings']).goals)).length === 1, 0);
  // pozadu: termín za týden, pak kouč hlásí
  await p.evaluate(() => { const s = JSON.parse(localStorage['tvt-settings']); s.goals[0].from = '2026-10-25'; s.goals[0].to = '2026-11-29'; s.goals[0].start = 85.8; delete s.kcalChangedAt; localStorage['tvt-settings'] = JSON.stringify(s); });
  await p.reload(); await p.waitForTimeout(800);
  const late = await p.evaluate(() => ({ txt: document.getElementById('goalToday').innerText, watch: document.getElementById('coachWatch').innerText }));
  ok('pozadu', /Pozadu/.test(late.txt) && /Cíl Váha 90 kg: pozadu/.test(late.watch), late);
  // vlastní cíle: s číslem (počítadlo) a splněno/nesplněno; vše nahoře v hlavičce
  await p.click('nav.tabs button[data-view="settings"]'); await p.waitForTimeout(300); await p.evaluate(() => { document.getElementById('goalSet').open = true; });
  await p.click('#gsType [data-t="custom"]'); await p.fill('#gsName', 'Kliky'); await p.fill('#gsTarget', '1000'); await p.fill('#gsUnit', 'ks'); await p.fill('#gsStart', '200'); await p.fill('#gsTo', '2026-12-31'); await p.click('#gsSave'); await p.waitForTimeout(400);
  await p.click('#gsType [data-t="custom"]'); await p.fill('#gsName', 'Otužování'); await p.fill('#gsTo', '2026-12-31'); await p.click('#gsSave'); await p.waitForTimeout(400);
  await p.locator('#goalSet').screenshot({ path: SP + '/g4_vlastni.png' });
  await p.click('nav.tabs button[data-view="today"]'); await p.waitForTimeout(500);
  const cu = await p.evaluate(() => ({ txt: document.getElementById('goalToday').innerText, lines: document.getElementById('goalLines').innerText, hero: document.getElementById('heroGoal').hidden }));
  ok('vlastní na Dnes', /Kliky 1000 ks|Kliky 1.000 ks/.test(cu.txt) && /Teď 200 \/ 1.000 ks/.test(cu.txt) && /Otužování/.test(cu.txt) && /Splněno ✓/.test(cu.txt), cu.txt);
  ok('hlavička', /Kliky za 46 dní · 200\/1.000/.test(cu.lines) && /Otužování za 46 dní/.test(cu.lines) && /Váha 90 kg/.test(cu.lines) && cu.hero, cu.lines);
  const kid = await p.evaluate(() => JSON.parse(localStorage['tvt-settings']).goals.find(g => g.name === 'Kliky').id);
  await p.fill(`#goalToday [data-gcin="${kid}"]`, '450'); await p.click(`#goalToday [data-gcur="${kid}"]`); await p.waitForTimeout(500);
  await p.click('#goalToday .btn[data-gdone]'); await p.waitForTimeout(500);
  const cu2 = await p.evaluate(() => ({ txt: document.getElementById('goalToday').innerText, lines: document.getElementById('goalLines').innerText }));
  ok('zápis stavu', /Teď 450 \/ 1.000 ks/.test(cu2.txt) && /450\/1.000/.test(cu2.lines), cu2);
  ok('splněno', /Otužování splněno ✓/.test(cu2.lines) && /Hotovo/.test(cu2.txt), cu2);
  await p.locator('.hero, #heroGoal').first().screenshot({ path: SP + '/g5_hlavicka.png' }).catch(() => {});
  await p.screenshot({ path: SP + '/g6_dnes_cela.png' });
  console.log(JSON.stringify({ today, ov, late, cu, cu2, bad, errs }, null, 1)); await b.close(); if (bad.length || errs.length) process.exit(1); })();
