// Smoke scénář: google-kalendar – úkoly do Google Kalendáře (mock): přepínač „i do Googlu“, celodenní úkol, úprava, hotovo, výpadek a synchronizace, starý režim „jen kalendář“
const { chromium } = require('playwright'); const SP = process.env.OUT;
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Europe/Prague' }); const p = await ctx.newPage(); await p.clock.install({ time: new Date('2026-11-15T12:00:00+01:00') });
  const errs = [], bad = []; p.on('pageerror', e => errs.push(e.message)); const ok = (n, c, x) => { if (!c) bad.push(n + ' ' + JSON.stringify(x)); };
  const calls = [], events = {}; let n = 0, failNext = false; const w = () => calls.filter(c => c.m !== 'GET');
  await ctx.route('https://accounts.google.com/gsi/client', r => r.fulfill({ contentType: 'text/javascript', body: `window.google={accounts:{oauth2:{initTokenClient:c=>({requestAccessToken:o=>{window.__tok=(window.__tok||0)+1;setTimeout(()=>c.callback({access_token:'T',expires_in:3600,scope:c.scope}),50)}}),hasGrantedAllScopes:()=>true,revoke:(t,cb)=>cb&&cb()}}};` }));
  await ctx.route('https://www.googleapis.com/calendar/v3/**', async r => {
    const q = r.request(), m = q.method(), u = new URL(q.url()), id = decodeURIComponent((u.pathname.split('/events')[1] || '').slice(1)), body = q.postData() ? JSON.parse(q.postData()) : null; calls.push({ m, id, body });
    const js = (s, o) => r.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(o) });
    if (m === 'GET') return js(200, { items: Object.values(events) });
    if (failNext) { failNext = false; return js(503, {}); }
    const clean = o => Object.fromEntries(Object.entries(o).filter(x => x[1] != null)), fix = e => { ['start', 'end'].forEach(k => { e[k] = clean(e[k]); if (e[k].dateTime && e[k].dateTime.length === 19) e[k].dateTime += '+01:00'; }); return e; };
    if (m === 'POST') { const e = fix({ id: 'ev@' + (++n), ...body }); events[e.id] = e; return js(200, e); }
    if (m === 'PATCH') { if (!events[id]) return js(404, {}); Object.assign(events[id], { ...body, start: { ...events[id].start, ...body.start }, end: { ...events[id].end, ...body.end } }); return js(200, fix(events[id])); }
    if (m === 'DELETE') { delete events[id]; return r.fulfill({ status: 204 }); }
  });
  await p.goto(process.env.DEMO_URL); await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); localStorage.setItem('tvt-settings', JSON.stringify({ noteFolders: [{ id: 'kodex', name: 'Kodex', numbered: true }, { id: 'myslenky', name: 'Myšlenky' }, { id: 'uk', name: 'Úkoly', tasks: true }], kodexSeeded: true })); localStorage.setItem('tvt-notes', JSON.stringify({ c1: { id: 'c1', folder: 'uk', text: 'Jen v kalendáři', remindAt: '2026-11-15T11:00', calMode: 'cal', createdAt: 1 } })); });
  await p.reload(); await p.waitForTimeout(800); await p.click('nav.tabs button[data-view="notes"]');
  const N = t => p.evaluate(t => Object.values(JSON.parse(localStorage['tvt-notes'])).find(n => n.text === t), t), open = t => p.click(`#calAgenda .cev:has-text("${t}") [data-ce="open"]`);
  ok('„jen kalendář“ v appce nic nevyskočí', await p.isHidden('#remindToast'), 0);
  // 1) jen v appce
  await p.click('#tkText'); await p.fill('#tkText', 'Jen appka'); await p.fill('#tkTime', '14:00'); await p.click('#tkAdd'); await p.waitForTimeout(400); ok('bez Googlu žádné volání', !calls.length && !(await p.evaluate(() => window.__tok)), calls);
  // 2) s časem do Googlu
  await p.click('#tkText'); await p.fill('#tkText', 'Nohy\ndetail'); await p.fill('#tkTime', '15:00'); await p.check('#tkG'); await p.click('#tkAdd'); await p.waitForTimeout(700);
  ok('POST s časem', w().length === 1 && w()[0].body.summary === 'Nohy' && w()[0].body.start.dateTime === '2026-11-15T15:00:00' && w()[0].body.reminders.overrides[0].minutes === 0 && !('date' in w()[0].body.start), w());
  ok('v seznamu jednou', await p.$$eval('#calAgenda .cev', e => e.filter(x => /Nohy/.test(x.innerText)).length) === 1, 0);
  // 3) jen den → celodenní, přepínač si pamatuje
  await p.click('#tkText'); ok('pamatuje si', await p.isChecked('#tkG'), 0); await p.fill('#tkText', 'Celý den'); await p.click('#tkDays [data-tk="2026-11-16"]'); await p.click('#tkAdd'); await p.waitForTimeout(600);
  ok('celodenní', w()[1].body.start.date === '2026-11-16' && w()[1].body.end.date === '2026-11-17', w()[1]); ok('celodenní jednou', await p.$$eval('#calAgenda .cev', e => e.filter(x => /Celý den/.test(x.innerText)).length) === 1, 0);
  // bez termínu: Google se nenabízí
  await p.click('#tkText'); await p.click('#tkDays [data-tk="none"]'); ok('bez termínu bez Googlu', await p.isHidden('#tkGWrap') && await p.isHidden('#tkTimeWrap'), 0); await p.click('#tkCancel'); await p.click('#tkText'); await p.click('#tkDays [data-tk="2026-11-15"]'); await p.click('#tkCancel');
  // 4) celodenní → čas
  await open('Celý den'); await p.fill('#tfH', '08:00'); await p.click('[data-ce="tsave"]'); await p.waitForTimeout(600); const last = () => w()[w().length - 1]; ok('PATCH vynuluje date', last().m === 'PATCH' && last().body.start.date === null && last().body.start.dateTime === '2026-11-16T08:00:00', last()); ok('pořád jednou', await p.$$eval('#calAgenda .cev', e => e.filter(x => /Celý den/.test(x.innerText)).length) === 1, 0);
  // 5) hotovo → DELETE, zpět → POST
  await p.click('#calAgenda .cev:has-text("Nohy") [data-cdone]'); await p.waitForTimeout(600); ok('hotovo smaže', last().m === 'DELETE', last()); await p.click('#calAgenda .cev:has-text("Nohy") [data-cdone]'); await p.waitForTimeout(600); ok('zpět založí', last().m === 'POST', last());
  // 6) výpadek → čeká → synchronizovat
  failNext = true; await p.click('#tkText'); await p.fill('#tkText', 'Výpadek'); await p.click('#tkAdd'); await p.waitForTimeout(700); ok('čeká', /Google: čeká/.test(await p.innerText('#calAgenda')) && await p.isVisible('#calRetry'), 0); await p.click('#calRetry'); await p.waitForTimeout(700); ok('dorovnáno', await p.isHidden('#calRetry') && (await N('Výpadek')).calEventId, 0);
  // 7) starý režim „jen kalendář“ se úpravou nezmění; vypnutí Googlu událost smaže
  await open('Jen v kalendáři'); await p.fill('#tfH', '16:00'); await p.click('[data-ce="tsave"]'); await p.waitForTimeout(600); ok('cal zůstal', (await N('Jen v kalendáři')).calMode === 'cal', await N('Jen v kalendáři'));
  await open('Výpadek'); await p.uncheck('#tfG'); await p.click('[data-ce="tsave"]'); await p.waitForTimeout(600); ok('vypnutí smaže událost', last().m === 'DELETE' && !(await N('Výpadek')).calEventId, last());
  // 8) smazání úkolu smaže i událost
  await open('Celý den'); await p.click('[data-ce="tdel"]'); await p.click('[data-ce="tdel"]'); await p.waitForTimeout(600); ok('smazané hned zmizí', !/Celý den/.test(await p.innerText('#calAgenda')), 0); ok('smazání', last().m === 'DELETE' && !Object.values(events).some(e => e.summary === 'Celý den'), last());
  await p.screenshot({ path: SP + '/u3_cal.png', fullPage: true });
  // reload: token ze session → žádné nové přihlášení
  await p.reload(); await p.waitForTimeout(800); await p.click('#taskList li:has-text("Nohy") .tchk'); await p.waitForTimeout(600); ok('bez nového přihlášení', !(await p.evaluate(() => window.__tok)) && last().m === 'DELETE', last());
  console.log(JSON.stringify({ bad, errs }, null, 1)); await b.close(); if (bad.length || errs.length) process.exit(1); })();
