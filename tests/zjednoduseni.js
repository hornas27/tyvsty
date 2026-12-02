// Smoke scénář: zjednoduseni – sbalení hotových karet na Dnes (Ráno, Trénink, Návyky) a rozbalení, Nastavení v sekcích, záloha (stáhnout + nahrát)
const { chromium } = require('playwright'); const SP = process.env.OUT; const fs = require('fs');
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true }); const p = await ctx.newPage(); await p.clock.install({ time: new Date(process.env.FAKE_NOW) });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/TUNNEL|Failed to load/.test(m.text())) errs.push(m.text()); });
  await p.goto(process.env.DEMO_URL); await p.waitForTimeout(500);
  await p.evaluate(() => {
    const H = { mobil: true, hygiena: true, gauc: true, zapis: true, budik: true, kreatin: true };
    localStorage.setItem('tvt-days', JSON.stringify({ '2026-11-15': { date: '2026-11-15', weight: 86.6, bed: '23:00', wake: '07:10', energy: 4, training: true, habits: H, lifts: { incline: { w: 60, r: 8 } } } }));
  });
  await p.reload(); await p.waitForTimeout(800);
  const CARDS = ['ranoCard', 'trainCard', 'foodCard', 'climbCard', 'habitCard'], st = () => p.evaluate(c => c.map(id => { const x = document.getElementById(id); return id + ': ' + (x.classList.contains('folded') ? 'sbaleno · ' + x.querySelector('.foldrow').innerText.replace(/\n/g, ' | ') : 'otevřeno'); }), CARDS);
  const bad = [], ok = (n, c, x) => { if (!c) bad.push(n + ' ' + JSON.stringify(x)); };
  ok('nic se nesbalí samo', (await st()).every(x => /otevřeno/.test(x)), await st());
  for (const id of CARDS) { await p.click(`#${id} .foldbtn`); await p.waitForTimeout(100); }
  const folds = await st(); ok('vše ručně sbaleno', folds.every(x => /sbaleno/.test(x)), folds);
  await p.screenshot({ path: SP + '/z1_folded.png', fullPage: true });
  await p.reload(); await p.waitForTimeout(800); ok('po znovuotevření zůstane', (await st()).every(x => /sbaleno/.test(x)), await st());
  await p.click('#ranoCard .foldrow'); await p.waitForTimeout(200);
  const ranoOpen = await p.isVisible('#f-weight');
  await p.click('#trainCard .foldbtn').catch(() => {}); await p.click('#foodCard .foldrow'); await p.reload(); await p.waitForTimeout(800); ok('poslední stav drží', /rano.*otevřeno/i.test((await st())[0]) && /otevřeno/.test((await st())[2]) && /sbaleno/.test((await st())[1]), await st());
  if (bad.length) errs.push(...bad);
  // Nastavení: sekce zavřené, otevřít Data a záloha
  await p.click('nav.tabs button[data-view="settings"]'); await p.waitForTimeout(300);
  const secs = await p.$$eval('#v-settings details.setsec', e => e.map(d => d.querySelector('summary b').textContent + (d.open ? ' (otevřeno)' : '')));
  await p.screenshot({ path: SP + '/z2_settings.png', fullPage: true });
  await p.click('#dataCard summary'); await p.waitForTimeout(200);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#bkDown')]);
  const file = SP + '/zaloha.json'; await dl.saveAs(file);
  const bk = JSON.parse(fs.readFileSync(file, 'utf8'));
  // nahrát zálohu s jedním dnem navíc
  bk.days['2026-11-01'] = { date: '2026-11-01', weight: 85.1 };
  fs.writeFileSync(file, JSON.stringify(bk));
  await p.setInputFiles('#bkFile', file); await p.waitForTimeout(300);
  const confirmTxt = await p.textContent('#bkMsg');
  await p.click('#bkConfirm'); await p.waitForTimeout(400);
  const after = await p.evaluate(() => ({ msg: document.getElementById('bkMsg').textContent, day: JSON.parse(localStorage.getItem('tvt-days'))['2026-11-01'], keep: !!JSON.parse(localStorage.getItem('tvt-days'))['2026-11-15'] }));
  console.log(JSON.stringify({ folds, ranoOpen, secs, backup: { name: dl.suggestedFilename(), app: bk.app, days: Object.keys(bk.days).length }, confirmTxt, after, errs }, null, 1)); await b.close(); })();
