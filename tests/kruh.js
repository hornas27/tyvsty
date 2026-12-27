// Smoke scénář: kruh – kruh dne (body 0–100), texty podle denní doby (ráno nehodnotí, večer ano), chybí jako tlačítka, týden v tečkách, série, pauza, sbalení
const { chromium } = require('playwright'); const SP = process.env.OUT;
(async () => { const b = await chromium.launch(); const errs = [], bad = []; const ok = (n, c, x) => { if (!c) bad.push(n + ' ' + JSON.stringify(x)); };
  const H = ['mobil', 'hygiena', 'gauc', 'zapis', 'budik', 'kreatin'], all = Object.fromEntries(H.map(x => [x, true]));
  const full = (k, o) => ({ date: k, training: true, habits: all, kcal: 4100, bed: '23:00', wake: '07:00', ...o });
  const mk = async (time, days, settings) => { const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); await p.clock.install({ time: new Date(time) }); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/TUNNEL|Failed to load/.test(m.text())) errs.push(m.text()); });
    await p.goto(process.env.DEMO_URL); await p.evaluate(([d, s]) => { localStorage.clear(); localStorage['tvt-days'] = JSON.stringify(d); localStorage['tvt-settings'] = JSON.stringify({ kcalTarget: 4000, ...s }); }, [days, settings || {}]); await p.reload(); await p.waitForTimeout(900); await p.locator('#climbCard').scrollIntoViewIfNeeded(); await p.waitForTimeout(400); return p; };
  const st = p => p.evaluate(() => { const $ = id => document.getElementById(id); return { num: $('dRing').querySelector('.dnum').textContent, col: ($('dRing').querySelectorAll('circle')[1] || {}).getAttribute && [...$('dRing').querySelectorAll('circle')].map(c => c.getAttribute('stroke')).pop(), head: $('dHead').textContent, cls: $('dHead').className, sub: $('dSub').textContent, chips: [...$('dMiss').querySelectorAll('.drow:not(.ok):not(.no)')].map(c => c.querySelector('b').firstChild.textContent + ' ' + c.querySelector('em').textContent + (c.classList.contains('go') ? '*' : '')), week: [...$('dWeek').querySelectorAll('i')].map(i => i.className || '-').join(''), wt: $('dWeekT').textContent }; });
  // 1) neděle 15. 11. ráno 8:00: spal do 23:30, nic jiného; včera a předevčírem silné dny
  const days = { '2026-11-09': full('2026-11-09'), '2026-11-10': { date: '2026-11-10', habits: { mobil: true } }, '2026-11-13': full('2026-11-13'), '2026-11-14': full('2026-11-14'), '2026-11-15': { date: '2026-11-15', bed: '23:10', wake: '07:00' } };
  let p = await mk('2026-11-15T08:00:00+01:00', days), s = await st(p);
  ok('ráno bez hodnocení', s.head === 'Dobré ráno' && s.cls === 'dh' && /Začni tím největším: trénink \(\+40\)/.test(s.sub) && s.num === '15' && s.col === 'url(#rgD)', s);
  ok('chybí, největší zvýrazněný', s.chips.join() === 'Trénink chybí 40*,Návyky chybí 30,Jídlo chybí 15', s.chips);
  ok('týden', s.week === 'gsssgg-', s.week); ok('série', /Máš 2 dny v řadě. Dnešek je 3. den./.test(s.wt), s.wt);
  await p.locator('#climbCard').screenshot({ path: SP + '/r1_rano.png' });
  // splnit trénink → 55, jídlo pak stačí jedna věc
  await p.click('#trainBox .chk'); await p.waitForTimeout(900); s = await st(p); ok('po tréninku', s.num === '55' && /Jídlo a máš silný den|Návyky a máš silný den/.test(s.sub), s);
  for (const x of H) await p.click(`#habitBox [data-id="h-${x}"]`); await p.waitForTimeout(1200); s = await st(p);
  ok('silný den, zelená', s.num === '85' && s.head === 'Silný den je tvůj' && s.col === 'var(--good)' && /3 dny v řadě/.test(s.wt), s);
  await p.evaluate(() => { document.getElementById('sumDet').open = true; }); await p.fill('#f-kcal', '4000'); await p.locator('#climbCard').scrollIntoViewIfNeeded(); await p.waitForTimeout(1200); s = await st(p); ok('100', s.num === '100' && s.head === 'Den splněný' && !s.chips.length, s);
  await p.locator('#climbCard').screenshot({ path: SP + '/r2_hotovo.png' });
  // klepnutí na chybějící vede ke kartě (rozbalí ji)
  await p.context().close(); p = await mk('2026-11-15T15:00:00+01:00', days);
  await p.evaluate(() => localStorage.setItem('tvt-folds2', JSON.stringify({ train: true }))); await p.reload(); await p.waitForTimeout(900); await p.locator('#climbCard').scrollIntoViewIfNeeded();
  s = await st(p); ok('odpoledne', s.head === 'Rozjeto' && /Do silného dne\s*65\s*Do 100\s*85/.test(await p.innerText('#dNums')) && /15/.test(await p.innerText('#dBig')) && await p.locator('#dBig circle').count() === 5, s);
  await p.click('#dMiss [data-must="training"]'); await p.waitForTimeout(700); ok('trénink rozbalen a vidět', !(await p.evaluate(() => document.getElementById('trainCard').classList.contains('folded'))) && await p.evaluate(() => { const r = document.getElementById('trainCard').getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }), 0);
  await p.context().close();
  // 2) večer 21:00 s 55 → hodnotí (žlutá), 23:30 bez výčitek
  const eve = { ...days, '2026-11-15': { date: '2026-11-15', bed: '23:10', wake: '07:00', training: true } };
  p = await mk('2026-11-15T21:00:00+01:00', eve); s = await st(p); ok('večer', s.head === 'Ještě to zachráníš' && /a máš silný den/.test(s.sub) && s.cls === 'dh warn' && s.col === 'url(#rgD)', s); await p.locator('#climbCard').screenshot({ path: SP + '/r3_vecer.png' }); await p.context().close();
  p = await mk('2026-11-15T23:30:00+01:00', eve); s = await st(p); ok('pozdě', s.head === 'Zítra znovu', s); await p.context().close();
  // 3) pozdní usnutí: spánek ve Chybí není
  p = await mk('2026-11-15T10:00:00+01:00', { '2026-11-15': { date: '2026-11-15', bed: '01:00', wake: '08:00' } }); s = await st(p); ok('spánek nejde', !s.chips.some(c => /Spánek/.test(c)) && s.num === '0' && /nová sérii|novou sérii/.test(s.wt), s); await p.context().close();
  // 4) nemoc
  p = await mk('2026-11-15T10:00:00+01:00', { '2026-11-13': full('2026-11-13'), '2026-11-14': full('2026-11-14') }, { pauses: [{ id: 'x', type: 'sick', from: '2026-11-15', to: null }] }); s = await st(p);
  ok('nemoc', s.head === 'Uzdrav se' && s.num === '–' && !s.chips.length && /2 dny v řadě/.test(s.wt) && /p$/.test(s.week), s); await p.locator('#climbCard').screenshot({ path: SP + '/r4_nemoc.png' });
  // 5) sbalení si pamatuje + souhrn
  await p.click('#climbCard .foldbtn'); await p.reload(); await p.waitForTimeout(800); ok('sbalené', await p.evaluate(() => document.getElementById('climbCard').classList.contains('folded')) && /Body dne/.test(await p.innerText('#climbCard .foldrow')), await p.innerText('#climbCard .foldrow'));
  ok('Přehled bez metrů', await (async () => { await p.click('nav.tabs button[data-view="overview"]'); await p.waitForTimeout(400); const t = await p.innerText('#discCard'); return !/ m\b|metr/.test(t) && /v řadě aspoň 80/.test(t); })(), await p.innerText('#discAlt'));
  await p.context().close();
  console.log(JSON.stringify({ bad, errs }, null, 1)); await b.close(); if (bad.length || errs.length) process.exit(1); })();
