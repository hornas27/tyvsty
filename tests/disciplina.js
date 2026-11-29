// Smoke scénář: disciplina – skóre týdne (Dnes v kouči, Přehled, Bilance), série týdnů se všemi tréninky, skluz 2 dny po sobě, „nikdy 2× po sobě“ v plánu kouče
const { chromium } = require('playwright'); const SP = process.env.OUT;
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage(); await p.clock.install({ time: new Date(process.env.FAKE_NOW) });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/TUNNEL|Failed to load/.test(m.text())) errs.push(m.text()); });
  await p.goto(process.env.DEMO_URL); await p.waitForTimeout(500);
  await p.evaluate(() => {
    const H = { mobil: true, hygiena: true, gauc: true, zapis: true, budik: true, kreatin: true }, days = {};
    const day = (k, o) => { days[k] = { date: k, ...o }; };
    // týden 26. 10. a 2. 11.: všechno (tréninky Po Út St Pá So Ne + návyky + jídlo + spánek)
    for (const mon of ['2026-10-26', '2026-11-02']) for (let i = 0; i < 7; i++) { const dt = new Date(mon + 'T12:00:00'); dt.setDate(dt.getDate() + i); const k = dt.toISOString().slice(0, 10); day(k, { training: i !== 3, habits: { ...H, rannibeh: false }, kcal: 4100, bed: '23:00', wake: '07:00' }); }
    // tento týden: Po–Čt dobře, Pá a So skluz (bez tréninku, bez návyků)
    ['2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12'].forEach(k => day(k, { training: true, habits: H, kcal: 4000, bed: '23:10', wake: '07:00' }));
    day('2026-11-13', { kcal: 2500, bed: '01:00' }); day('2026-11-14', { kcal: 2800, bed: '00:30', habits: { mobil: true } });
    localStorage.setItem('tvt-days', JSON.stringify(days));
  });
  await p.reload(); await p.waitForTimeout(800);
  const today = await p.evaluate(() => ({ line: document.getElementById('discLine').innerText, plan: document.getElementById('coachPlan').innerText.split('\n').slice(0, 6).join(' | '), watch: document.getElementById('coachWatch').innerText }));
  await p.locator('#coachCard').screenshot({ path: SP + '/d1_coach.png' });
  await p.click('nav.tabs button[data-view="overview"]'); await p.waitForTimeout(400);
  const ov = await p.evaluate(() => ({ status: document.getElementById('discStatus').innerText, streak: document.getElementById('discStreak').innerText, parts: document.getElementById('discParts').innerText.replace(/\n/g, ' ') }));
  await p.locator('#discCard').screenshot({ path: SP + '/d2_card.png' });
  await p.click('#openReview'); await p.waitForTimeout(400);
  const review = await p.evaluate(() => [...document.querySelectorAll('#rvRows .rvrow')].map(r => r.innerText.replace(/\n/g, ' ')).filter(t => /Disciplína/i.test(t)));
  console.log(JSON.stringify({ today, ov, review, errs }, null, 1)); await b.close(); })();
