// Smoke scénář: ukoly-pripominky – zadání úkolu v Kalendáři (čas / jen den / bez termínu), připomínka, odložení, odškrtnutí, přesun na zítra, karta na Dnes, staré úkoly zůstávají
const { chromium } = require('playwright'); const SP = process.env.OUT;
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true, timezoneId: 'Europe/Prague' }); const p = await ctx.newPage(); await p.clock.install({ time: new Date('2026-11-15T12:00:00+01:00') });
  const errs = [], bad = []; p.on('pageerror', e => errs.push(e.message)); const ok = (n, c, x) => { if (!c) bad.push(n + ' ' + JSON.stringify(x)); };
  await p.goto(process.env.DEMO_URL); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(800);
  const N = () => p.evaluate(() => Object.values(JSON.parse(localStorage['tvt-notes'])).filter(n => n.folder !== 'kodex'));
  const add = async (t, day, time) => { await p.click('#tkText'); await p.fill('#tkText', t); if (day) await p.click(`#tkDays [data-tk="${day}"]`); if (time) await p.fill('#tkTime', time); await p.click('#tkAdd'); await p.waitForTimeout(250); };
  const rows = sel => p.$$eval(sel + ' .cev', e => e.map(x => x.querySelector('.cwhen').innerText.replace(/\s+/g, ' ') + '|' + x.querySelector('.cwhat b').textContent));
  await p.click('nav.tabs button[data-view="notes"]');
  ok('výchozí je Kalendář', await p.isVisible('#calView') && await p.isHidden('#notesView'), 0);
  // žádná složka úkolů → první úkol ji založí
  await add('Zavolat do banky', '2026-11-15', '14:00'); await add('Vyfotit produkt', '2026-11-15', '11:59'); await add('Koupit vločky', '2026-11-16'); await add('Někdy uklidit', 'none');
  let n = await N(); const by = t => n.find(x => x.text === t);
  ok('složka založena', await p.evaluate(() => JSON.parse(localStorage['tvt-settings']).noteFolders.some(f => f.tasks && f.name === 'Úkoly')), 0);
  ok('čas', by('Zavolat do banky').remindAt === '2026-11-15T14:00' && by('Zavolat do banky').day === null, by('Zavolat do banky'));
  ok('jen den', by('Koupit vločky').day === '2026-11-16' && by('Koupit vločky').remindAt === null, by('Koupit vločky'));
  ok('bez termínu', !by('Někdy uklidit').day && !by('Někdy uklidit').remindAt, by('Někdy uklidit'));
  ok('dnešek podle času', (await rows('[data-day="2026-11-15"]')).join() === '11:59|Vyfotit produkt,14:00|Zavolat do banky', await rows('[data-day="2026-11-15"]'));
  ok('zítra bez času', (await rows('[data-day="2026-11-16"]')).join() === '|Koupit vločky', await rows('[data-day="2026-11-16"]'));
  ok('bez termínu se otevřelo', /Někdy uklidit/.test(await p.innerText('#calAgenda')), 0);
  await p.screenshot({ path: SP + '/u1_tasks.png', fullPage: true });
  ok('připomínka', /Připomínka|Zmeškaná/.test(await p.textContent('#rtTitle')) && /Vyfotit produkt/.test(await p.textContent('#rtText')), 0);
  await p.click('#rtLater'); await p.waitForTimeout(250); ok('odloženo', await p.isHidden('#remindToast') && (await N()).find(x => x.text === 'Vyfotit produkt').remindAt === '2026-11-15T12:10', 0);
  await p.click('#tkText'); await p.fill('#tkText', 'Rozepsaný'); await p.locator('#tkForm').screenshot({ path: SP + '/u4_form.png' }); await p.click('#tkCancel');
  // prázdný úkol, čas bez dne
  await p.click('#tkText'); await p.click('#tkAdd'); ok('prázdný nejde', (await N()).length === 4, 0); await p.click('#tkCancel');
  // úprava v řádku: rozepsané přežije uložení jiného úkolu na pozadí, pak změna textu, dne a času
  const key = t => p.$eval(`.cev:has-text("${t}")`, e => e.dataset.key), open = async t => p.click(`.cev:has-text("${t}") [data-ce="open"]`);
  await open('Koupit vločky'); await p.fill('#tfT', 'Koupit vločky a mléko'); await p.click('.cev:has-text("Zavolat do banky") [data-cdone]'); await p.waitForTimeout(250);
  ok('rozepsané zůstalo', await p.inputValue('#tfT') === 'Koupit vločky a mléko', 0); await p.fill('#tfH', '09:30'); await p.click('[data-ce="tsave"]'); await p.waitForTimeout(250);
  n = await N(); ok('upraveno', by('Koupit vločky a mléko').remindAt === '2026-11-16T09:30' && by('Zavolat do banky').done, by('Koupit vločky a mléko'));
  // čas bez dne → hláška
  await open('Koupit vločky a mléko'); await p.fill('#tfD', ''); await p.click('[data-ce="tsave"]'); ok('čas bez dne', /vyber den/.test(await p.innerText('#evMsg')), 0);
  await p.fill('#tfH', ''); await p.click('[data-ce="tsave"]'); await p.waitForTimeout(250); n = await N(); ok('bez termínu úpravou', !by('Koupit vločky a mléko').day && !by('Koupit vločky a mléko').remindAt, 0);
  await open('Koupit vločky a mléko'); await p.click('[data-ce="tnext"]'); await p.waitForTimeout(250); n = await N(); ok('na zítra', by('Koupit vločky a mléko').day === '2026-11-16', by('Koupit vločky a mléko'));
  // jiný kalendář (.ics), hotové, smazání na 2 klepnutí
  await open('Vyfotit produkt'); const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-ce="ics"]')]); await dl.saveAs(SP + '/ukol.ics');
  await p.click('[data-ce="tdel"]'); ok('1. klepnutí nemaže', (await N()).some(x => x.text === 'Vyfotit produkt'), 0); await p.click('[data-ce="tdel"]'); await p.waitForTimeout(250); ok('smazáno', !(await N()).some(x => x.text === 'Vyfotit produkt'), 0);
  await p.click('[data-sec="done"]'); ok('Hotové', /Zavolat do banky/.test(await p.innerText('#calAgenda section:last-child')), 0);
  // starý úkol (před sjednocením) po termínu + karta na Dnes
  await p.evaluate(() => { const a = JSON.parse(localStorage['tvt-notes']); const f = Object.values(a).find(x => x.text === 'Někdy uklidit').folder; a.old = { id: 'old', folder: f, text: 'Starý úkol', remindAt: '2026-11-13T10:00', reminded: true, createdAt: 1 }; a.dnes = { id: 'dnes', folder: f, text: 'Dnešní bez času', day: '2026-11-15', createdAt: 2 }; localStorage['tvt-notes'] = JSON.stringify(a); });
  await p.reload(); await p.waitForTimeout(800);
  ok('Dnes karta', (await p.$$eval('#taskList li', e => e.map(x => x.innerText.replace(/\s+/g, ' ').trim()))).join('; ') === 'Starý úkol 13. 11. 10:00; Dnešní bez času dnes', await p.$$eval('#taskList li', e => e.map(x => x.innerText.replace(/\s+/g, ' ').trim())));
  await p.locator('#taskCard').screenshot({ path: SP + '/u2_today.png' });
  await p.click('#taskList li[data-id="old"] span'); await p.waitForTimeout(400); ok('z Dnes rovnou úprava', await p.isVisible('#calView') && await p.inputValue('#tfT') === 'Starý úkol', 0); ok('po termínu', /Po termínu/.test(await p.innerText('.agd.late')), 0);
  await p.click('[data-ce="tnext"]'); await p.waitForTimeout(250); ok('po termínu → zítra', (await N()).find(x => x.id === 'old').remindAt === '2026-11-16T10:00' && !(await p.$('.agd.late')), 0);
  // Poznámky: složka úkolů v seznamu není, hledání úkol najde
  await p.click('#nvSeg [data-m="notes"]'); ok('Úkoly nejsou ve složkách', !/Úkoly/.test(await p.innerText('#folderBar')), 0); await p.fill('#noteSearch', 'starý'); ok('hledání', /Starý úkol/.test(await p.innerText('#noteList')), 0);
  // poznámka přesunutá do Úkolů je v Kalendáři
  await p.fill('#noteSearch', ''); await p.fill('#noteText', 'Z poznámky úkol'); await p.click('#noteSave'); await p.waitForTimeout(200); await p.click('#noteList .note-t'); await p.selectOption('#noteList .note select', { label: 'Úkoly' }); await p.waitForTimeout(200); await p.click('#nvSeg [data-m="cal"]'); await p.click('[data-sec="none"]'); ok('přesun z poznámek', /Z poznámky úkol/.test(await p.innerText('#calAgenda')), 0);
  await p.reload(); await p.waitForTimeout(700); ok('připomínka se neopakuje', await p.isHidden('#remindToast'), 0);
  console.log(JSON.stringify({ bad, errs }, null, 1)); await b.close(); if (bad.length || errs.length) process.exit(1); })();
