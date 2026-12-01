/* Ty vs. Ty — výstup: animace schodů postavených z metrů disciplíny (canvas, bez knihoven).
   window.TVTClimb(canvas, {onAlt}) → { set(data), replay(), stop() }
   data = { day, past: [{p: 0–1 | null (pauza), lab}], items: [{id, m, done}] (jen schody, které jde postavit), ghost: metry včera | null, alt, altFrom, pause: bool, intro: bool } */
(function () {
  "use strict";
  const L = (a, b, k) => a + (b - a) * k, C = v => Math.max(0, Math.min(1, v)), E = u => u * u * (3 - 2 * u);
  const INK = "#F0F0EC", SOFT = "#8C9299", GOOD = "#8DBE88", BAD = "#D8806B", H = 236, DAY_W = 50, DAY_H = 36, STEP_W = 34, TODAY_H = 112, PLAT_W = 46;
  window.TVTClimb = function (cv, opts) {
    const c = cv.getContext && cv.getContext("2d"); if (!c) return { set() {}, replay() {}, stop() {} };
    const mq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
    let W = 360, data = null, sig = "", past = [], steps = [], order = [], X0 = 0, Y0 = 0, t = 0, last = 0, raf = 0, vis = false, idle = 0, pend = null;
    const r = { x: 0, y: 0, I: 0, ph: 0 }, g = { x: 0, y: 0, I: 0, ph: 0, on: false }, cam = { x: 0, y: 0 };
    let intro = 1, burst = 0, shake = 0, win = 0, fired = false, sun = 0, alt = 0, pts = [];
    const stars = Array.from({ length: 46 }, (x, i) => [(i * 0.618) % 1, (i * 0.377) % 1, 0.5 + (i % 5) * 0.28, i]);
    const ik = (x1, y1, x2, y2, a, b, dir) => { const dx = x2 - x1, dy = y2 - y1, d = Math.min(Math.hypot(dx, dy), a + b - 0.01) || 0.01, k = Math.acos(Math.max(-1, Math.min(1, (a * a + d * d - b * b) / (2 * a * d)))), q = Math.atan2(dy, dx) + dir * k; return [x1 + Math.cos(q) * a, y1 + Math.sin(q) * a]; };
    function seg(p, w) { c.lineWidth = w; c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); }
    function runner(x, gy, s, o, col, far, up, lamp) {
      c.save(); c.translate(x, gy); c.scale(s, s); c.lineCap = c.lineJoin = "round";
      const I = o.I, ph = o.ph, hy = L(-56, -50, C(I * 2.5)) - Math.abs(Math.sin(ph * 6.283)) * 5 * I - Math.sin(t * 2.4) * 1.1 * (1 - C(I)), sx = 4 + 10 * I * (1 - up), sy = hy - 31, st = 25 * I, li = 30 * I;
      if (lamp) { c.fillStyle = "rgba(240,240,236,.07)"; c.beginPath(); c.moveTo(sx + 12, sy - 18); c.lineTo(sx + 150, sy - 70); c.lineTo(sx + 150, sy + 30); c.closePath(); c.fill(); }
      const leg = (off, k) => { const q = (ph + off) % 1; let fx, fy; if (q < 0.36) { fx = L(st, -st, q / 0.36); fy = 0; } else { const u = (q - 0.36) / 0.64; fx = L(-st, st, E(u)); fy = -li * Math.sin(Math.PI * u) * (1.15 - 0.4 * u); } if (I < 0.06) { fx = off ? -7 : 7; fy = 0; } const kn = ik(0, hy, fx, fy - 3, 28, 28, -1); c.strokeStyle = k; seg([0, hy, kn[0], kn[1]], 10); seg([kn[0], kn[1], fx, fy - 3, fx + 8, fy - 2], 7.5); };
      const arm = (off, k) => { const a = Math.sin((ph + off) * 6.283) * 0.95 * I + 1.72, f = a - (0.35 + 1.15 * C(I)), a2 = L(a, -1.57 + (off ? 0.42 : -0.42), up), f2 = L(f, -1.57 + (off ? 0.2 : -0.2), up), ex = sx + Math.cos(a2) * 17, ey = sy + 3 + Math.sin(a2) * 17; c.strokeStyle = k; seg([sx, sy + 3, ex, ey, ex + Math.cos(f2) * 16, ey + Math.sin(f2) * 16], 6.5); };
      leg(0.5, far); arm(0, far); c.strokeStyle = col; seg([0, hy, sx, sy], 15); leg(0, col); arm(0.5, col); c.fillStyle = col; c.beginPath(); c.arc(sx + 4 + 2 * I, sy - 16, 9.5, 0, 7); c.fill(); c.restore();
    }
    function size() { const d = Math.min(2.5, window.devicePixelRatio || 1), w = cv.clientWidth; if (!w) return false; W = w; if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); } c.setTransform(d, 0, 0, d, 0, 0); return true; }
    const built = () => order.filter(id => data.items.some(i => i.id === id && i.done)).length;
    // schody dneška: hotové v pořadí splnění, za nimi zbývající
    function layout() {
      const keep = {}; steps.forEach(s => { keep[s.id] = s; });
      order = order.filter(id => data.items.some(i => i.id === id && i.done)); data.items.forEach(i => { if (i.done && !order.includes(i.id)) order.push(i.id); });
      const ids = order.concat(data.items.filter(i => !i.done).map(i => i.id)); let cum = 0;
      steps = ids.map((id, i) => { const it = data.items.find(x => x.id === id), o = keep[id] || { k: 0, v: 0 }; cum += it.m; return { id, m: it.m, x: X0 + PLAT_W + i * STEP_W, h: it.m / 100 * TODAY_H, y: Y0 - cum / 100 * TODAY_H, cum, k: o.k, v: o.v }; });
      const gm = data.ghost; g.on = gm != null && !data.pause;
      if (g.on) { const s = steps.find(q => q.cum >= gm - 0.01); g.x = gm <= 0 || !steps.length ? X0 + 12 : (s || steps[steps.length - 1]).x + STEP_W / 2; g.y = gm <= 0 ? Y0 : s ? s.y : Y0 - gm / 100 * TODAY_H; }
    }
    function top(x) { const n = built(); let y = past.length ? past[0].y : Y0; for (const s of past) if (x >= s.x) y = s.y; if (x >= X0) y = Y0; for (let i = 0; i < n && i < steps.length; i++) if (x >= steps[i].x) y = L(steps[i].y + steps[i].h, steps[i].y, C(steps[i].k)); return y; }
    const homeX = () => { const n = built(); return n ? steps[n - 1].x + STEP_W / 2 : X0 + 20; };
    function set(d) {
      const s = JSON.stringify([d.day, d.past, d.pause]), fresh = s !== sig, was = data ? built() : 0, pd = data; data = d;
      const mid = fresh && pd && pd.day === d.day && intro < 1; // data se během běhu doplnila (synchronizace) → běží dál
      if (fresh) {
        sig = s; let y = 0; past = d.past.map((q, i) => { if (q.p != null) y -= q.p * DAY_H; return { x: i * DAY_W, w: DAY_W, y, p: q.p, lab: q.lab }; }); X0 = past.length * DAY_W; Y0 = y; steps = []; order = [];
      }
      layout();
      const n = built();
      if (fresh) {
        steps.forEach((q, i) => { q.k = i < n ? 1 : 0; q.v = 0; }); pts = []; win = 0; fired = n > 0 && n === steps.length;
        if (mid) r.y = top(r.x); else if (d.intro && past.length && !mq.matches) startIntro(); else { intro = 1; r.x = homeX(); r.y = top(r.x); alt = d.alt; }
        if (!mid) { cam.x = r.x - W * 0.42; cam.y = r.y - H * 0.68; }
      } else if (n > was && pd) { burst = 1; shake = 0.55; intro = 1; const q = steps[n - 1]; if (q) for (let j = 0; j < 14; j++) pts.push({ x: q.x + Math.random() * STEP_W, y: q.y + 12, vx: (Math.random() - 0.5) * 110, vy: -20 - Math.random() * 70, l: 0.7, s: 2 + Math.random() * 2, c: SOFT }); }
      if (n < steps.length) fired = false;
      wake();
    }
    function startIntro() { intro = 0; r.x = 12; r.y = past[0].y; r.I = 0; alt = data.altFrom; cam.x = r.x - W * 0.42; cam.y = r.y - H * 0.68; sun = 0; }
    function ridge(par, base, amp, col, st) { c.fillStyle = col; c.beginPath(); c.moveTo(-10, H); for (let x = -10; x <= W + 20; x += 12) { const u = (x + cam.x * par) / st; c.lineTo(x, base - cam.y * par * 0.2 - amp * (0.55 + 0.3 * Math.sin(u) + 0.25 * Math.sin(u * 2.3 + 1) + 0.12 * Math.sin(u * 5.1))); } c.lineTo(W + 20, H); c.fill(); }
    function tent(x, y) { c.fillStyle = "#3A3F44"; c.beginPath(); c.moveTo(x - 17, y); c.lineTo(x, y - 22); c.lineTo(x + 17, y); c.fill(); c.fillStyle = "#0B0C0D"; c.beginPath(); c.moveTo(x - 5, y); c.lineTo(x, y - 12); c.lineTo(x + 5, y); c.fill(); }
    function label(tx, x, y) { c.fillStyle = SOFT; c.font = '500 11px "DM Sans",sans-serif'; c.textAlign = "center"; c.fillText(tx, x, y); }
    function draw() {
      const n = built(), sh = shake > 0.02 ? (Math.random() - 0.5) * 7 * shake : 0;
      c.fillStyle = "#0B0C0D"; c.fillRect(0, 0, W, H); c.save(); c.translate(sh, sh * 0.6);
      stars.forEach(s => { c.globalAlpha = (0.25 + 0.3 * Math.abs(Math.sin(t + s[3]))) * (1 - 0.5 * sun); c.fillStyle = INK; c.fillRect((s[0] * W * 1.3 - cam.x * 0.03 % W + W * 2) % W, s[1] * 140, s[2], s[2]); }); c.globalAlpha = 1;
      const sx = W * 0.8, sy = L(132, 74, sun); for (let i = 4; i > 0; i--) { c.fillStyle = "rgba(240,240,236," + (0.012 + 0.028 * sun) + ")"; c.beginPath(); c.arc(sx, sy, 22 + i * 20 * (0.5 + sun), 0, 7); c.fill(); } c.fillStyle = "rgba(240,240,236," + (0.16 + 0.8 * sun) + ")"; c.beginPath(); c.arc(sx, sy, 16, 0, 7); c.fill();
      ridge(0.06, 200, 105, "#121416", 95); ridge(0.14, 226, 80, "#171A1D", 70);
      c.save(); c.translate(-cam.x, -cam.y);
      const block = (x, y, w, fill, edge) => { c.fillStyle = fill; c.fillRect(x, y, w, 460); c.fillStyle = edge; c.fillRect(x, y, w - 1, 4); };
      past.forEach(s => {
        if (s.x - cam.x > W + 60 || s.x + s.w - cam.x < -60) return;
        if (s.p == null) { block(s.x, s.y, s.w, "#1A1D20", "#3A3F44"); tent(s.x + 25, s.y); } else block(s.x, s.y, s.w, s.p < 0.4 ? "#17191B" : "#1E2225", s.p < 0.4 ? BAD : s.p >= 0.8 ? INK : SOFT);
        label(s.lab, s.x + s.w / 2, s.y + 21); if (s.p != null) label(Math.round(s.p * 100) + " m", s.x + s.w / 2, s.y + 36);
      });
      block(X0, Y0, PLAT_W, "#24282C", INK); label("dnes", X0 + PLAT_W / 2, Y0 + 21); if (data.pause) tent(X0 + 34, Y0);
      const gm = data.ghost;
      steps.forEach((s, i) => {
        if (i >= n || s.k < 0.5) { c.strokeStyle = "#3A3F44"; c.lineWidth = 1.5; c.setLineDash([4, 5]); c.strokeRect(s.x + 1, s.y, STEP_W - 2, 260); c.setLineDash([]); }
        if (s.k > 0.02) block(s.x, L(s.y + 60, s.y, s.k), STEP_W, "#24282C", gm != null && s.cum > gm ? GOOD : INK);
      });
      if (g.on) { c.globalAlpha = 0.55; runner(g.x, g.y, 0.6, g, SOFT, "#5E646B", 0, 0); c.globalAlpha = 1; label("ty včera", g.x, g.y - 70); }
      if (steps.length) { const e = steps[steps.length - 1], fx = e.x + STEP_W - 7, fy = e.y, wv = Math.sin(t * 5) * 3; c.fillStyle = SOFT; c.fillRect(fx, fy - 54, 2.5, 54); c.fillStyle = n === steps.length ? GOOD : INK; c.beginPath(); c.moveTo(fx + 2, fy - 54); c.lineTo(fx + 28, fy - 46 + wv); c.lineTo(fx + 2, fy - 37); c.fill(); }
      if (burst > 0.06) { c.strokeStyle = "rgba(240,240,236," + 0.4 * burst + ")"; c.lineWidth = 2; for (let i = 0; i < 6; i++) { const ly = r.y - 12 - i * 11, q = 26 * burst + i * 7 % 13; c.beginPath(); c.moveTo(r.x - 24, ly + 8); c.lineTo(r.x - 24 - q, ly + 8 + q * 0.35); c.stroke(); } }
      const cm = n ? steps[n - 1].cum : 0, up = intro >= 1 && gm != null && cm > gm; runner(r.x, r.y, 0.8, r, up ? GOOD : INK, up ? "#5C8258" : "#A6A8A6", win, 1);
      pts.forEach(o => { c.globalAlpha = C(o.l); c.fillStyle = o.c; c.fillRect(o.x, o.y, o.s, o.s); }); c.globalAlpha = 1; c.restore(); c.restore();
    }
    function tick(dt, real) {
      const n = built(), full = steps.length > 0 && n === steps.length, ox = r.x, hx = homeX(); t += dt;
      if (intro < 1) { intro = Math.min(1, intro + dt / Math.max(1.6, 0.6 + past.length * 0.26)); r.x = L(12, X0 + 20, E(intro)); } else r.x += Math.max(-190, Math.min(190, (hx - r.x) * 4.2)) * dt;
      const sp = Math.abs(r.x - ox) / dt; r.y += (top(r.x + 5) - r.y) * (1 - Math.exp(-dt * 15));
      r.I += ((sp > 8 ? C(0.45 + sp / 230) : 0) - r.I) * (1 - Math.exp(-dt * 9)); r.ph = (r.ph + dt * (sp > 8 ? 1.35 + sp / 300 : 0)) % 1;
      let move = intro < 1 || sp > 3;
      steps.forEach((s, i) => { const to = i < n && intro >= 1 ? 1 : 0; s.v += ((to - s.k) * 210 - s.v * 17) * dt; s.k += s.v * dt; if (Math.abs(to - s.k) > 0.004 || Math.abs(s.v) > 0.02) move = true; });
      burst *= Math.exp(-dt * 2); shake *= Math.exp(-dt * 7); win += ((full && intro >= 1 && Math.abs(hx - r.x) < 8 ? 1 : 0) - win) * (1 - Math.exp(-dt * 6));
      const st = intro >= 1 && steps.length ? (n ? steps[n - 1].cum : 0) / 100 : 0; sun += (st - sun) * (1 - Math.exp(-dt * 2)); if (Math.abs(st - sun) > 0.01) move = true;
      cam.x += (r.x + (intro < 1 ? 25 : 40) - W * 0.45 - cam.x) * (1 - Math.exp(-dt * 5)); cam.y += (r.y - H * 0.68 - cam.y) * (1 - Math.exp(-dt * 4));
      if (sp > 60 && Math.random() < 0.35) pts.push({ x: r.x - 8, y: r.y - 2, vx: -30 - Math.random() * 50, vy: -10 - Math.random() * 30, l: 0.5, s: 2, c: SOFT });
      if (win > 0.5 && !fired) { fired = true; shake = 0.8; for (let j = 0; j < 60; j++) pts.push({ x: r.x + Math.random() * 40 - 20, y: r.y - 70, vx: (Math.random() - 0.5) * 230, vy: -80 - Math.random() * 190, l: 1.8, s: 2.5 + Math.random() * 3, c: Math.random() < 0.45 ? GOOD : INK }); if (opts.onWin) opts.onWin(); }
      pts.forEach(o => { o.x += o.vx * dt; o.y += o.vy * dt; o.vy += 240 * dt; o.l -= dt; }); pts = pts.filter(o => o.l > 0); if (pts.length) move = true;
      const goal = intro < 1 ? L(data.altFrom, data.altBase, E(intro)) : data.alt; alt += (goal - alt) * (1 - Math.exp(-dt * 7)); if (Math.abs(goal - alt) > 0.5) move = true; else alt = goal; if (opts.onAlt) opts.onAlt(Math.round(alt));
      idle = move ? 0 : idle + real;
    }
    function settle() { intro = 1; const n = built(); steps.forEach((s, i) => { s.k = i < n ? 1 : 0; s.v = 0; }); r.x = homeX(); r.y = top(r.x); r.I = 0; win = steps.length && n === steps.length ? 1 : 0; fired = true; sun = steps.length ? (n ? steps[n - 1].cum : 0) / 100 : 0; alt = data.alt; burst = shake = 0; pts = []; cam.x = r.x + 40 - W * 0.45; cam.y = r.y - H * 0.68; if (opts.onAlt) opts.onAlt(Math.round(alt)); }
    // běží jen když je vidět; po 5 s klidu se zastaví a stojí na posledním snímku
    function frame(now) {
      raf = 0; if (!vis || document.hidden || !data || !size()) return;
      const real = Math.max(0.001, (now - last) / 1000), dt = Math.min(0.04, real); last = now;
      if (mq.matches) { settle(); draw(); return; }
      tick(dt, real); draw(); if (idle < 5) raf = requestAnimationFrame(frame);
    }
    function wake() { idle = 0; if (!data || !vis || document.hidden) { pend = true; if (data && intro >= 1 && opts.onAlt) opts.onAlt(Math.round(data.alt)); return; } pend = null; if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } }
    if (window.IntersectionObserver) new IntersectionObserver(es => { vis = es[es.length - 1].isIntersecting; if (vis) wake(); else if (data && intro >= 1 && opts.onAlt) opts.onAlt(Math.round(data.alt)); }, { threshold: 0.15 }).observe(cv); else vis = true;
    document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); });
    window.addEventListener("resize", wake);
    cv.addEventListener("pointerdown", wake);
    return { set, replay() { if (data && past.length && !mq.matches) { startIntro(); wake(); } }, stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }, debug: () => ({ x: r.x, home: data ? homeX() : 0, intro, built: data ? built() : 0, steps: steps.length, past: past.length, running: !!raf, pend: !!pend }) };
  };
})();
