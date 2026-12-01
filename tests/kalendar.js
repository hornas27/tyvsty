// Smoke scénář: kalendar – měsíc v Poznámkách (mock Google): nenačteno ≠ volno, vytížení dnů, volná okna, duplicity úkolů, oprava / celodenní / smazání události, hosté jen ke čtení, cache bez internetu, odpojení
const { chromium } = require('playwright'); const SP = process.env.OUT;
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Europe/Prague' }); const p = await ctx.newPage(); await p.clock.install({ time: new Date(process.env.FAKE_NOW) });
  const errs = [], bad = []; p.on('pageerror', e => errs.push(e.message)); const ok = (n, c, x) => { if (!c) bad.push(n + ' ' + JSON.stringify(x)); };
  const T = (d, h) => ({ dateTime: `2026-11-${d}T${h}:00+01:00` }), D = d => ({ date: '2026-11-' + d });
  const ev = {}; let mode = 'ok'; const calls = [];
  [{ id: 'a', summary: 'Zubař', location: 'Brno', description: 'nechat', start: T(16, '09:00'), end: T(16, '10:00') }, { id: 'a2', summary: 'Porada', start: T(16, '09:30'), end: T(16, '11:00') },
    { id: 'bd', summary: 'Narozeniny', eventType: 'birthday', start: D(17), end: D(18) }, { id: 'tr', summary: 'Výlet', start: D(18), end: D(20) },
    { id: 'no', summary: 'Odmítnuto', start: T(21, '10:00'), end: T(21, '11:00'), attendees: [{ self: true, responseStatus: 'declined' }] },
    { id: 'g', summary: 'Schůzka s hosty', start: T(23, '13:00'), end: T(23, '14:00'), attendees: [{ email: 'x' }], htmlLink: 'https://www.google.com/calendar/event?eid=1' },
    { id: 'r_1', recurringEventId: 'r', summary: 'Kurz', start: T(24, '08:00'), end: T(24, '15:00') },
    { id: 'n1', summary: 'Noc', start: T(25, '22:00'), end: { dateTime: '2026-11-26T00:00:00+01:00' } },
    { id: 't1', summary: 'Koupit protein', start: T(27, '17:00'), end: T(27, '17:30'), extendedProperties: { private: { tvt: 'u1' } } },
    { id: 't2', summary: 'Zavolat', start: T(28, '18:00'), end: T(28, '18:30'), extendedProperties: { private: { tvt: 'u2' } } },
    { id: 'x', summary: '<img src=x onerror=alert(1)>', start: T(29, '10:00'), end: T(29, '11:00'), htmlLink: 'javascript:alert(1)' }].forEach(e => { ev[e.id] = e; });
  await ctx.route('https://accounts.google.com/gsi/client', r => r.fulfill({ contentType: 'text/javascript', body: `window.google={accounts:{oauth2:{initTokenClient:c=>({requestAccessToken:()=>{window.__tok=(window.__tok||0)+1;setTimeout(()=>c.callback({access_token:'T',expires_in:3600,scope:c.scope}),30)}}),hasGrantedAllScopes:()=>true,revoke:(t,cb)=>cb&&cb()}}};` }));
  await ctx.route('https://www.googleapis.com/calendar/v3/**', async r => {
    const q = r.request(), m = q.method(), u = new URL(q.url()), id = decodeURIComponent((u.pathname.split('/events')[1] || '').slice(1)), body = q.postData() ? JSON.parse(q.postData()) : null; calls.push({ m, id, body, q: u.search });
    const js = (s, o) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(o) });
    if (mode === 'off') return r.abort(); if (mode === '401') return js(401, {}); if (mode === '403') return js(403, {});
    if (m === 'GET') { const all = Object.values(ev); return u.searchParams.get('pageToken') ? js(200, { items: all.slice(5) }) : js(200, { items: all.slice(0, 5), nextPageToken: 'p2' }); }
    if (m === 'PATCH') { const e = ev[id]; ['start', 'end'].forEach(k => { if (body[k]) e[k] = Object.fromEntries(Object.entries({ ...e[k], ...body[k] }).filter(x => x[1] != null)); if (e[k].dateTime && !/[+Z]/.test(e[k].dateTime.slice(10))) e[k].dateTime += '+01:00'; }); if (body.summary) e.summary = body.summary; if ('location' in body) e.location = body.location; return js(200, e); }
    if (m === 'DELETE') { delete ev[id]; return r.fulfill({ status: 204 }); }
  });
  await p.goto(process.env.DEMO_URL);
  await p.evaluate(() => { localStorage.clear(); sessionStorage.clear();
    localStorage.setItem('tvt-settings', JSON.stringify({ noteFolders: [{ id: 'kodex', name: 'Kodex', numbered: true }, { id: 'myslenky', name: 'Myšlenky' }, { id: 'uk', name: 'Úkoly', tasks: true }], kodexSeeded: true }));
    const n = (id, text, remindAt, x) => ({ id, folder: 'uk', text, remindAt, createdAt: 1, reminded: true, calMode: 'app', ...x });
    localStorage.setItem('tvt-notes', JSON.stringify({ u1: n('u1', 'Koupit protein', '2026-11-27T17:00', { calMode: 'both', calEventId: 't1' }), u2: n('u2', 'Zavolat', '2026-11-28T12:00', { calMode: 'both', calEventId: 't2' }), u3: n('u3', 'Jen v appce', '2026-11-16T15:00') })); });
  await p.reload(); await p.waitForTimeout(700);
  const open = async () => { await p.click('nav.tabs button[data-view="notes"]'); await p.click('#nvSeg [data-m="cal"]'); if (/Celý měsíc/.test(await p.innerText('#calViewBtn'))) await p.click('#calViewBtn'); await p.waitForTimeout(500); };
  const day = async d => { await p.click(`#calGrid [data-cd="2026-11-${d}"]`); await p.waitForTimeout(100); return p.evaluate(() => { const $ = id => document.getElementById(id); const s = $('calAgenda').querySelector('[data-day]'), f = s.querySelector('.calfw'); return { t: s.querySelector('.agh').innerText, s: s.querySelector('.agh em').innerText, f: f ? f.innerText : '', l: [...s.querySelectorAll('.cev')].map(x => x.innerText.replace(/\s+/g, ' ')) }; }); };
  const cell = d => p.$eval(`#calGrid [data-cd="2026-11-${d}"]`, e => e.className + '|' + e.querySelector('small').textContent);
  const evOpen = id => p.click(`#calAgenda [data-day]:first-of-type .cev[data-key^="e:${id}@"] [data-ce="open"], #calAgenda .cev[data-key^="e:${id}@"] [data-ce="open"]`);
  await open(); await p.screenshot({ path: SP + '/k0_prazdny.png', fullPage: true });
  ok('nenačteno není volno', !/volno/.test(await cell(20)) && await p.isHidden('#calSum'), await cell(20));
  ok('bez klepnutí žádné přihlášení', !(await p.evaluate(() => window.__tok)), 0);
  ok('úkol vidět i bez Googlu', /1×/.test(await cell(16)), await cell(16));
  await p.click('#calRefresh'); await p.waitForTimeout(700); await p.screenshot({ path: SP + '/k1_mesic.png', fullPage: true });
  ok('stránkování', calls.filter(c => c.m === 'GET').length === 2 && /singleEvents=true/.test(calls[0].q), calls);
  ok('volno', /volno/.test(await cell(20)) && /volno/.test(await cell(17)) && /volno/.test(await cell(21)), [await cell(20), await cell(17), await cell(21)]);
  const d16 = await day(16); ok('překryv 9–11 = 2 h, 3 věci', /3 věci · 2 h$/.test(d16.s) && /7:00–9:00, 11:00–22:00/.test(d16.f) && /l2/.test(await cell(16)), d16);
  await p.screenshot({ path: SP + '/k2_den.png', fullPage: true });
  ok('vícedenní celodenní', /[12]×/.test(await cell(18)) && /[12]×/.test(await cell(19)) && /volno/.test(await cell(20)), 0);
  ok('konec o půlnoci nepatří dál', /volno/.test(await cell(26)), await cell(26)); ok('7 h = nabitý', /l3/.test(await cell(24)), await cell(24));
  const d27 = await day(27); ok('úkol jen jednou', d27.l.length === 1, d27);
  const d28 = await day(28); ok('posunutý v Googlu vidět obojí', d28.l.length === 2, d28);
  await evOpen('t2'); await p.click('[data-ce="take"]'); await p.waitForTimeout(300); ok('převzít čas', (await day(28)).l.length === 1, await day(28));
  await day(29); ok('XSS', !(await p.$('#calAgenda img')), 0); await evOpen('x'); ok('javascript: odkaz pryč', !(await p.$('#evForm a')), 0);
  await day(23); await evOpen('g'); ok('hosté jen ke čtení', !(await p.$('#evForm')) && await p.isVisible('#calAgenda a[href^="https://www.google.com"]'), 0);
  // oprava: posun začátku drží délku, pošle se jen změněné
  await day(16); await evOpen('a'); await p.fill('#evS', '2026-11-20T14:00'); await p.press('#evS', 'Tab'); await p.$eval('#evS', e => e.dispatchEvent(new Event('change', { bubbles: true }))); ok('délka drží', await p.inputValue('#evE') === '2026-11-20T15:00', await p.inputValue('#evE'));
  await p.locator('#evForm').screenshot({ path: SP + '/k3_oprava.png' });
  await p.click('[data-ce="save"]'); await p.waitForTimeout(500); const pa = calls.filter(c => c.m === 'PATCH').pop();
  ok('PATCH jen čas', pa && pa.id === 'a' && Object.keys(pa.body).join() === 'start,end' && pa.body.start.dateTime === '2026-11-20T14:00:00', pa);
  ok('po opravě', /[12]×/.test(await cell(20)) && ev.a.description === 'nechat', await cell(20)); await day(20);
  await evOpen('a'); await p.fill('#evE', '2026-11-20T13:00'); await p.click('[data-ce="save"]'); ok('konec před začátkem', /po začátku/.test(await p.innerText('#evMsg')), 0);
  await p.check('#evAll'); await p.click('[data-ce="save"]'); await p.waitForTimeout(500); ok('celodenní', ev.a.start.date === '2026-11-20' && ev.a.end.date === '2026-11-21' && !ev.a.start.dateTime, ev.a);
  // chyba Googlu nic nezmění a rozepsané zůstane
  mode = '403'; await evOpen('a'); await p.fill('#evT', 'X'); await p.click('[data-ce="save"]'); await p.waitForTimeout(400); ok('403', /nepovolil/.test(await p.innerText('#evMsg')) && await p.inputValue('#evT') === 'X' && ev.a.summary === 'Zubař', 0); mode = 'ok'; await p.click('[data-ce="close"]');
  // opakovaná: smazání jen výskytu, 2 klepnutí
  await day(24); await evOpen('r_1'); ok('opakovaná hint', /jen pro tenhle den/.test(await p.innerText('#evForm')), 0);
  await p.click('[data-ce="del"]'); await p.waitForTimeout(150); ok('1. klepnutí nemaže', !!ev.r_1, 0);
  await p.click('[data-ce="del"]'); await p.waitForTimeout(400); ok('smazán výskyt', !ev.r_1 && /volno/.test(await cell(24)), await cell(24));
  // úkol: odškrtnutí a úprava s návratem do kalendáře
  await day(16); await p.click('[data-cdone="u3"]'); await p.waitForTimeout(200); ok('splněný úkol se nepočítá', /1×/.test(await cell(16)), await cell(16));
  await p.click('.cev[data-key^="t:u3@"] [data-ce="open"]'); await p.fill('#tfD', '2026-11-30'); await p.click('[data-ce="tsave"]'); await p.waitForTimeout(300); ok('úkol přesunut a vidět', /30\. 11\./.test((await p.innerText('#calAgenda'))), 0);
  await day(19); await evOpen('tr'); await p.click('[data-ce="enext"]'); await p.waitForTimeout(500); ok('událost na zítra i s délkou', ev.tr.start.date === '2026-11-19' && ev.tr.end.date === '2026-11-21', ev.tr);
  // jiný měsíc se načte sám (platný token)
  const g0 = calls.length; await p.click('#calNext'); await p.click('#calNext'); await p.waitForTimeout(500); ok('leden načten', calls.length > g0 && /leden/i.test(await p.innerText('#calTitle')), 0); await p.click('#calToday');
  // výpadek → zůstane uložené + hláška; reload bez tokenu → cache
  mode = 'off'; await p.click('#calRefresh'); await p.waitForTimeout(500); ok('výpadek', /internet/.test(await p.innerText('#calInfo')) && /[12]×/.test(await cell(19)), await p.innerText('#calInfo'));
  mode = '401'; await p.evaluate(() => sessionStorage.clear());
  await p.reload(); await p.waitForTimeout(700); await open(); ok('cache po startu', /[12]×/.test(await cell(19)) && /načtený/.test(await p.innerText('#calInfo')), await p.innerText('#calInfo'));
  await p.click('#calRefresh'); await p.waitForTimeout(500); ok('401', /vypršelo/.test(await p.innerText('#calInfo')), await p.innerText('#calInfo')); mode = 'ok';
  ok('šířka', await p.evaluate(() => document.documentElement.scrollWidth <= 390), 0);
  // ostatní složky jako dřív, odpojení, soukromí
  await p.click('#calViewBtn'); ok('týden', await p.$$eval('#calGrid .cday', e => e.length) === 14, 0); await p.screenshot({ path: SP + '/k4_tyden.png', fullPage: true }); await p.click('#nvSeg [data-m="notes"]'); ok('poznámky zvlášť', await p.isVisible('#noteText') && await p.isHidden('#calCard') && !/Úkoly/.test(await p.innerText('#folderBar')), 0); await p.click('#nvSeg [data-m="cal"]');
  await p.click('#gcalOff'); ok('odpojení smaže uložené', await p.evaluate(() => !localStorage.getItem('tvt-gcalcache')), 0);
  ok('nic z kalendáře v datech appky', await p.evaluate(() => !/Zubař|Výlet/.test(localStorage['tvt-days'] + localStorage['tvt-notes'] + localStorage['tvt-settings'])), 0);
  await p.setViewportSize({ width: 340, height: 700 }); ok('šířka 340', await p.evaluate(() => document.documentElement.scrollWidth <= 340), 0);
  console.log(JSON.stringify({ bad, errs }, null, 1)); await b.close(); if (bad.length || errs.length) process.exit(1);
})();
