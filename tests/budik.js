// Smoke scénář: budik – budík a večerka: výpočet večerky (Po–Pá / víkend), Dnešní plán, spánek do kruhu jen s dost hodinami, kouč (2 krátké noci), opakované události v Google Kalendáři (mock)
const { chromium } = require('playwright'); const SP = process.env.OUT;
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Europe/Prague' }); const p = await ctx.newPage(); await p.clock.install({ time: new Date('2026-11-15T12:00:00+01:00') });
  const errs = [], bad = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/TUNNEL|Failed to load/.test(m.text())) errs.push(m.text()); }); const ok = (n, c, x) => { if (!c) bad.push(n + ' ' + JSON.stringify(x)); };
  const calls = [], events = {}; let n = 0;
  await ctx.route('https://accounts.google.com/gsi/client', r => r.fulfill({ contentType: 'text/javascript', body: `window.google={accounts:{oauth2:{initTokenClient:c=>({requestAccessToken:o=>{setTimeout(()=>c.callback({access_token:'T',expires_in:3600,scope:c.scope}),10)}}),hasGrantedAllScopes:()=>true,revoke:(t,f)=>f&&f()}}};` }));
  await ctx.route('https://www.googleapis.com/calendar/v3/**', async r => {
    const q = r.request(), m = q.method(), id = decodeURIComponent((new URL(q.url()).pathname.split('/events')[1] || '').slice(1)), body = q.postData() ? JSON.parse(q.postData()) : null; calls.push({ m, id, body });
    const js = (s, o) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(o) });
    if (m === 'GET') return js(200, { items: [] });
    if (m === 'POST') { const e = { id: 'ev' + (++n), ...body }; events[e.id] = e; return js(200, e); }
    if (m === 'DELETE') { delete events[id]; return r.fulfill({ status: 204 }); }
    return js(200, {});
  });
  await p.goto(process.env.DEMO_URL);
  await p.evaluate(() => { localStorage.clear(); localStorage['tvt-days'] = JSON.stringify({ '2026-11-14': { date: '2026-11-14', bed: '00:30', wake: '06:00' }, '2026-11-15': { date: '2026-11-15', bed: '23:00', wake: '05:00' } }); localStorage['tvt-settings'] = JSON.stringify({ kcalTarget: 4000, sleepTarget: 7 }); });
  await p.reload(); await p.waitForTimeout(800);
  const before = await p.evaluate(() => document.getElementById('coachPlan').textContent);
  ok('bez budíku stará večerka', /Do postele do 23:30/.test(before), before);
  // Nastavení
  await p.click('#openSet'); await p.evaluate(() => { document.getElementById('spCard').open = true; });
  await p.fill('#spWake', '06:30'); await p.fill('#spWakeWe', '08:00'); await p.click('#spSave'); await p.waitForTimeout(400);
  const info = await p.innerText('#spInfo');
  ok('výpočet', /Večerka 23:15 před pracovním dnem/.test(info) && /00:45 před víkendem/.test(info) && /od 6,5 h/.test(info), info);
  // Kalendář
  await p.click('#spCal'); await p.waitForTimeout(800);
  const posts = calls.filter(c => c.m === 'POST').map(c => c.body);
  ok('2 opakované události', posts.length === 2 && posts[0].recurrence[0] === 'RRULE:FREQ=WEEKLY;BYDAY=SU,MO,TU,WE,TH' && posts[0].start.dateTime === '2026-11-15T23:15:00' && posts[1].recurrence[0] === 'RRULE:FREQ=WEEKLY;BYDAY=SA,SU' && posts[1].start.dateTime === '2026-11-21T00:45:00' && posts[0].reminders.overrides[0].minutes === 30, posts.map(x => [x.start, x.recurrence]));
  ok('uložená ID', (await p.evaluate(() => JSON.parse(localStorage['tvt-settings']).sleepPlan.calIds)).length === 2, 0);
  ok('stav', /Večerka je v Kalendáři/.test(await p.innerText('#spCalState')), await p.innerText('#spCalState'));
  await p.locator('#spCard').screenshot({ path: SP + '/b1_nastaveni.png' });
  // změna času → přepíše události (token platí)
  await p.fill('#spWake', '06:00'); await p.click('#spSave'); await p.waitForTimeout(800);
  ok('aktualizace', calls.filter(c => c.m === 'DELETE').length === 2 && Object.keys(events).length === 2 && Object.values(events).some(e => e.start.dateTime === '2026-11-15T22:45:00'), Object.values(events).map(e => e.start));
  // Dnes: večerka podle budíku na zítra (Po 6:00), spánek 6 h = nesplněno, kouč 2 krátké noci
  await p.click('nav.tabs button[data-view="today"]'); await p.waitForTimeout(500);
  const t = await p.evaluate(() => ({ plan: document.getElementById('coachPlan').textContent, watch: document.getElementById('coachWatch').innerText, chips: [...document.querySelectorAll('#dMiss .drow:not(.ok):not(.no)')].map(c => c.querySelector('b').firstChild.textContent + ' ' + c.querySelector('em').textContent) }));
  ok('Dnešní plán', /Do postele do 22:45/.test(t.plan) && /Budík 06:00 → 7 h spánku/.test(t.plan) && /Mobil pryč v 21:45/.test(t.plan), t.plan);
  ok('krátký spánek nejde do kruhu', !t.chips.some(c => /Spánek/.test(c)), t.chips);
  ok('kouč 2 krátké noci', /2 noci pod 6,5 h/.test(t.watch), t.watch);
  // vypnout kalendář
  await p.click('#openSet'); await p.evaluate(() => { document.getElementById('spCard').open = true; });
  await p.click('#spCalOff'); await p.waitForTimeout(600);
  ok('odebráno', !Object.keys(events).length && !(await p.evaluate(() => JSON.parse(localStorage['tvt-settings']).sleepPlan.calIds)).length, events);
  console.log(JSON.stringify({ info, t, bad, errs }, null, 1)); await b.close(); if (bad.length || errs.length) process.exit(1); })();
