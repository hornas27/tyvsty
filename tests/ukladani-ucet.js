// Smoke scénář: ukladani-ucet – falešný Firestore: nic se nepřepíše před načtením, zapisují se jen změněná pole, dvě zařízení si data nesmažou
const { chromium } = require('playwright');
const fake = (o) => {
  const S = window.__S = { docs: o.docs, writes: [], subs: [] };
  const clone = v => JSON.parse(JSON.stringify(v));
  const deep = (a, b) => { const r = { ...a }; Object.keys(b).forEach(k => { r[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a && a[k] && typeof a[k] === 'object' && !Array.isArray(a[k]) ? deep(a[k], b[k]) : b[k]; }); return r; };
  const snap = (id, cache) => ({ id, exists: !cache && !!S.docs[id], data: () => clone(S.docs[id] || {}), metadata: { fromCache: !!cache } });
  const fire = () => S.subs.forEach(f => f());
  S.fire = fire; S.offline = !!o.offline;
  const doc = path => ({
    collection: c => col(path + '/' + c),
    onSnapshot: cb => { const f = () => { if (S.offline) cb(snap(path, true)); else cb(snap(path)); }; S.subs.push(f); setTimeout(f, 0); return () => {}; },
    set: (d, opt) => { S.writes.push({ path, d: clone(d), opt: opt || null }); if (!opt) S.docs[path] = clone(d); else if (opt.merge) S.docs[path] = deep(S.docs[path] || {}, clone(d)); else { S.docs[path] = { ...(S.docs[path] || {}) }; opt.mergeFields.forEach(k => { S.docs[path][k] = clone(d[k]); }); } setTimeout(fire, 0); return Promise.resolve(); },
    delete: () => { delete S.docs[path]; setTimeout(fire, 0); return Promise.resolve(); }
  });
  const col = path => ({ doc: id => doc(path + '/' + id), onSnapshot: cb => { const f = () => { const xs = S.offline ? [] : Object.keys(S.docs).filter(k => k.startsWith(path + '/')).map(k => ({ id: k.slice(path.length + 1), data: () => clone(S.docs[k]) })); cb({ forEach: g => xs.forEach(g) }); }; S.subs.push(f); setTimeout(f, 0); return () => {}; } });
  const db = { enablePersistence: () => Promise.resolve(), collection: c => col(c), runTransaction: () => Promise.resolve() };
  const auth = { onAuthStateChanged: cb => setTimeout(() => cb({ uid: 'u', email: 'test@example.com' }), 0) };
  Object.defineProperty(window, 'firebase', { value: { initializeApp() {}, auth: () => auth, firestore: () => db }, writable: false }); // skutečné SDK ho nepřepíše
};
(async () => {
  const b = await chromium.launch(), errs = [], out = {}, ok = (c, t, x) => { if (!c) errs.push('NESEDÍ: ' + t + (x ? ' ' + JSON.stringify(x) : '')); };
  const DAY = '2026-11-15', docs = () => ({
    'users/u/meta/settings': { goalsClean: 1, kodexSeeded: true, kcalTarget: 3500, runProfile: 'Profil', goals: [], weekGoals: {}, coachSnooze: { a: '2026-11-01' } },
    'users/u/meta/coach': { msgs: [{ id: 'm1', at: 1, role: 'me', text: 'ahoj' }], mem: [{ id: 'x', t: 'stará věc', at: 1 }], memPending: [{ id: 'y', t: 'čekající věc', at: 2 }], log: [] },
    ['users/u/days/' + DAY]: { date: DAY, weight: 80, kcal: 1000, lifts: { bench: { w: 60, r: 8 } } } });
  const open = async o => { const c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' }); await c.route(/^https:/, r => /compat/.test(r.request().url()) ? r.fulfill({ contentType: 'text/javascript', body: '' }) : r.abort()); c.setDefaultTimeout(5000); const p = await c.newPage(); p.on('pageerror', e => { errs.push(e.message); }); await p.clock.install({ time: new Date(DAY + 'T12:00:00') }); await p.addInitScript(fake, o); await p.goto(process.env.REAL_URL); await p.waitForTimeout(700); if (!(await p.isVisible('#app'))) { console.log(errs, await p.evaluate(() => [typeof firebase, Object.keys(window.__S || {}), document.getElementById('app').hidden])); process.exit(1); } p.S = f => p.evaluate(f); return p; };
  const add = async (p, t) => { await p.click('[data-view="coach"]'); await p.waitForTimeout(200); await p.evaluate(x => { document.getElementById('tcMemIn').value = x; document.getElementById('tcMemAdd').click(); }, t); await p.waitForTimeout(300); };
  // 1) bez signálu a bez kopie v zařízení: nic se do účtu nepřepíše
  { const p = await open({ docs: docs(), offline: true }); await add(p, 'nová'); const w = await p.S(() => window.__S.writes.filter(x => /meta/.test(x.path))); ok(!w.length, 'bez načtení se nezapisuje', w);
    await p.S(() => { window.__S.offline = false; window.__S.fire(); }); await p.waitForTimeout(300); const d = await p.S(() => window.__S.docs); ok(d['users/u/meta/coach'].msgs.length === 1 && d['users/u/meta/settings'].runProfile === 'Profil', 'po připojení je vše na místě'); ok((await p.innerText('#tcMemList')).includes('stará věc'), 'paměť se ukáže'); }
  // 2) uloží se jen změněná pole; mezitím změněný profil z druhého zařízení zůstane
  { const p = await open({ docs: docs() }); await p.S(() => { window.__S.docs['users/u/meta/coach'].log = [{ id: 'l', day: '2026-11-14', text: 'z mobilu', followed: null }]; window.__S.docs['users/u/meta/settings'].runProfile = 'Novější z mobilu'; }); // zatím bez oznámení
    await add(p, 'nová'); const r = await p.S(() => ({ w: window.__S.writes.filter(x => /coach/.test(x.path)), d: window.__S.docs['users/u/meta/coach'] })); out.poleTrenera = r.w.map(x => x.opt && x.opt.mergeFields);
    ok(r.w.length === 1 && !r.w[0].opt.mergeFields.includes('msgs') && !r.w[0].opt.mergeFields.includes('log'), 'trenér: jen změněná pole', out.poleTrenera); ok(r.d.mem.length === 3 && !r.d.memPending.length && r.d.log.length === 1 && r.d.msgs.length === 1, 'paměť se uloží sama a nic nezmizí', r.d);
    await p.click('#openSet'); await p.waitForTimeout(200); await p.evaluate(() => { document.querySelectorAll('details.setsec').forEach(d => { d.open = true; }); });
    await p.evaluate(() => { document.getElementById('rpText').value = 'Můj nový profil'; document.getElementById('rpSave').click(); }); await p.waitForTimeout(300); const s = await p.S(() => ({ w: window.__S.writes.filter(x => /settings/.test(x.path)).map(x => x.opt && x.opt.mergeFields), d: window.__S.docs['users/u/meta/settings'] })); out.poleNastaveni = s.w; ok(s.w.length && s.w.every(x => x && !x.includes('kcalTarget') && !x.includes('goals')) && s.d.kcalTarget === 3500 && s.d.runProfile === 'Můj nový profil', 'nastavení: jen změněná pole', s.w); }
  // 3) den: jde jen změna, jídlo z druhého zařízení zůstane, rychlé zápisy po sobě se neztratí
  { const p = await open({ docs: docs() }); await p.S(() => { window.__S.docs['users/u/days/2026-11-15'].kcal = 2222; });
    await p.evaluate(() => { const set = (id, v) => { const e = document.getElementById(id); e.value = v; ['input', 'change'].forEach(t => e.dispatchEvent(new Event(t, { bubbles: true }))); }; set('f-weight', '81.5'); set('f-bed', '22:30'); set('f-wake', '06:30'); }); await p.waitForTimeout(1200);
    const d = await p.S(() => ({ d: window.__S.docs['users/u/days/2026-11-15'], w: window.__S.writes.filter(x => /days/.test(x.path)).map(x => Object.keys(x.d)) })); out.den = d; ok(d.d.weight === 81.5 && d.d.bed === '22:30' && d.d.wake === '06:30', 'všechna pole dne uložená', d.d); ok(d.d.kcal === 2222 && d.d.lifts.bench.w === 60, 'cizí změna dne se nepřepíše', d.d); }
  out.errs = errs; console.log(JSON.stringify(out, null, 1)); await b.close(); process.exit(errs.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
