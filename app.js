/* Ty vs. Ty — osobní tracker (Marek). Vanilla JS + Firebase (Auth email/heslo + Firestore). */
/* global google */
(function () {
  "use strict";

  // ---------- plán týdne (0 = neděle) ----------
  const S2 = "1 + 2 do selhání"; // rozcvičková + 2 pracovní do selhání
  const PLAN = {
    1: { type: "run", label: "Tempo / intervaly" },
    2: { type: "gym", label: "Nohy", ex: [
      ["Bulharské dřepy (smith)", "2 do selhání", "bulgar"], ["Rumunský mrtvý tah", S2, "rdl"], ["Leg press", S2, "legpress"],
      ["Zákopy", S2, "zakopy"], ["Předkopy", S2, "predkopy"], ["Třísla", S2, "trisla"], ["Lýtka", S2, "lytka"]] },
    3: { type: "gym", label: "Hrudník + biceps + břicho", ex: [
      ["Smith bench", S2, "bench"], ["Šikmý tlak s jednoručkami", S2, "dbincline"], ["Rozpažky na stroji", S2, "flyes"],
      ["Upažování na kladce", S2, "lateral"], ["Bayesian curl", S2, "bayes"], ["Zdvih s lanem na kladce", S2, "rope"], ["Kladkový crunch v kleku", S2, "crunch"]] },
    4: { type: "run", label: "Chill run", optional: true },
    5: { type: "gym", label: "Záda + ramena + triceps", ex: [
      ["Shyby se závažím / stahování na stroji", S2, "pull"], ["Přítahy úzké kladky vsedě", S2, "rowclose"], ["Úzké stahování kladky", S2, "pdclose"],
      ["Tlaky na ramena na stroji", S2, "ohp"], ["Zadní ramena na stroji", S2, "reardeltm"], ["Triceps za hlavou na kladce", S2, "triceps"],
      ["Stahování kladky jednoruč", S2, "pdsingle"], ["Hyperextenze se závažím", S2, "hyper"]] },
    6: { type: "run", label: "Long run" },
    0: { type: "gym", label: "Celý hořejšek", ex: [
      ["Smith incline bench", S2, "incline"], ["Přítahy vsedě širokým úchopem", S2, "rowwide"], ["Upažování na kladce", S2, "lateral"],
      ["Zadní ramena na kladce", S2, "reardeltc"], ["Triceps za hlavou", S2, "triceps"], ["Bayesian curl", S2, "bayes"]] }
  };
  // všechny cviky, u kterých se zapisuje nejtěžší série (váha × opakování); stejné ID = společná historie napříč dny
  const LIFTS = { bulgar: "Bulharské dřepy", rdl: "Rumunský mrtvý tah", bench: "Smith bench", pull: "Shyby / stahování", ohp: "Tlaky na ramena", incline: "Smith incline bench",
    legpress: "Leg press", zakopy: "Zákopy", predkopy: "Předkopy", trisla: "Třísla", lytka: "Lýtka",
    dbincline: "Šikmý tlak s jednoručkami", flyes: "Rozpažky na stroji", lateral: "Upažování na kladce", bayes: "Bayesian curl", rope: "Zdvih s lanem na kladce", crunch: "Kladkový crunch v kleku",
    rowclose: "Přítahy úzké kladky vsedě", pdclose: "Úzké stahování kladky", reardeltm: "Zadní ramena na stroji", triceps: "Triceps za hlavou", pdsingle: "Stahování kladky jednoruč", hyper: "Hyperextenze se závažím",
    rowwide: "Přítahy vsedě širokým úchopem", reardeltc: "Zadní ramena na kladce" };
  const MAIN_LIFTS = ["bulgar", "rdl", "bench", "pull", "ohp", "incline"]; // hlavní cviky (zeď rekordů)
  const GYM_DAYS = [2, 3, 5, 0];
  const RUN_DAYS = [1, 4, 6]; // Po, Čt, So
  const PLAN_AHEAD_DAYS = 14; // dopředu jde vložit běh z Gemini až na 14 dní
  const HABITS = [
    { k: "mobil", s: "Mobil od 21:00", t: "Mobil od 21:00 mimo dosah" },
    { k: "hygiena", s: "Hygiena a pleť", t: "Hygiena a pleť" },
    { k: "gauc", s: "Bez gauče", t: "Nespal jsem na gauči" },
    { k: "zapis", s: "Zápis do sešitu", t: "Zápis do sešitu: pocity, práce, sport + časy na zítřek" },
    { k: "budik", s: "1 budík", t: "Vstal jsem na 1 budík", since: "2026-11-10" },
    { k: "kreatin", s: "Kreatin", t: "Kreatin 10–15 g", since: "2026-11-13" },
    { k: "rannibeh", s: "Ranní běh", t: "Ranní běh 3–5 km", perWeek: 3, since: "2026-11-16", until: "2026-12-06" }, // zrušený od 7. 12. (historie zůstává)
    { k: "noporn", s: "Bez porna", t: "Nekoukat na porno", since: "2026-11-20" }
  ];
  // vlastní návyky jsou jen v settings.customHabits (soukromě ve Firestore, ne v kódu – repo je veřejné)
  const habitDefs = () => HABITS.concat((state.settings.customHabits || []).map(h => ({ ...h, s: h.t.length > 20 ? h.t.slice(0, 19) + "…" : h.t, custom: true })));
  const habitsFor = k => habitDefs().filter(h => !h.perWeek && (!h.since || k >= h.since) && (!h.until || k <= h.until)); // denní návyky (skóre, série, mapa)
  const weeklyFor = k => habitDefs().filter(h => h.perWeek && (!h.since || k >= h.since) && (!h.until || k <= h.until)); // X× týdně
  const weeklyCount = (h, k) => { const mon = mondayOf(k); let n = 0; for (let i = 0; i < 7; i++) if (((state.days[addDays(mon, i)] || {}).habits || {})[h.k]) n++; return n; };
  // trénink dne: podle dne v týdnu, nebo prohozený s jiným dnem téhož týdne (day.plan = číslo dne, jehož trénink se dělá)
  const planKey = k => { const p = (state.days[k] || {}).plan; return p != null && PLAN[p] ? Number(p) : parseKey(k).getDay(); };
  const planOf = k => PLAN[planKey(k)];
  // ---------- pauzy: nemoc / dovolená / návštěva (settings.pauses = [{id, type: "sick"|"vac"|"visit", from, to|null, perWeek}]) ----------
  const pausesAll = () => Array.isArray(state.settings.pauses) ? state.settings.pauses : [];
  const pauseOf = k => pausesAll().find(p => k >= p.from && (!p.to || k <= p.to)) || null;
  const isVac = k => (pauseOf(k) || {}).type === "vac";
  const isSick = k => (pauseOf(k) || {}).type === "sick";
  // návštěva: jsem pryč nebo je někdo u nás – den se nehodnotí, ale trénink i zápis zůstávají normálně k dispozici
  const isVisit = k => (pauseOf(k) || {}).type === "visit";
  const PAUSE_NAME = { sick: "Nemoc", vac: "Dovolená", visit: "Návštěva" };
  // jídlo z návštěvy je zapsané jen zčásti → do průměrů a varování nejde
  const foodDay = k => { const d = state.days[k] || {}; return isVisit(k) ? { ...d, kcal: null, protein: null } : d; };
  // 3 dny po nemoci = návrat (80 % vah, lehké běhy); 2 dny po dovolené = vítej zpět
  const backFrom = (k, type, days) => pausesAll().find(p => p.type === type && p.to && k > p.to && k <= addDays(p.to, days)) || null;
  const recentPause = (k, days) => pausesAll().some(p => p.from <= k && (!p.to || p.to >= addDays(k, p.type === "visit" ? -1 : -days)));
  const DEFAULT_SETTINGS = { startWeight: null, startDate: null, kcalTarget: 4000, sleepTarget: 7, hmDate: null, proteinPerKg: 2 };
  const DAYS_CS = ["neděle", "pondělí", "úterý", "středa", "čtvrtek", "pátek", "sobota"];
  const DAYS_SHORT = ["Ne", "Po", "Út", "St", "Čt", "Pá", "So"];

  // ---------- utils ----------
  const $ = id => document.getElementById(id);
  const pad = n => String(n).padStart(2, "0");
  const toKey = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  const parseKey = k => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d); };
  const addDays = (k, n) => { const d = parseKey(k); d.setDate(d.getDate() + n); return toKey(d); };
  const todayKey = () => toKey(new Date());
  const fmtDate = k => { const d = parseKey(k); return DAYS_CS[d.getDay()].slice(0, 2) + " " + d.getDate() + ". " + (d.getMonth() + 1) + ". " + d.getFullYear(); };
  const fmtShort = k => { const d = parseKey(k); return d.getDate() + ". " + (d.getMonth() + 1) + "."; };
  const nf1 = new Intl.NumberFormat("cs-CZ", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const nf0 = new Intl.NumberFormat("cs-CZ", { maximumFractionDigits: 0 });
  const num = v => (v === "" || v == null || isNaN(Number(v))) ? null : Number(v);
  const mondayOf = k => { const d = parseKey(k); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return toKey(d); };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function sleepHours(bed, wake) {
    if (!bed || !wake) return null;
    const [bh, bm] = bed.split(":").map(Number), [wh, wm] = wake.split(":").map(Number);
    let mins = (wh * 60 + wm) - (bh * 60 + bm);
    if (mins <= 0) mins += 1440;
    return mins / 60;
  }
  const fmtH = h => { const m = Math.round(h * 60); return Math.floor(m / 60) + " h " + pad(m % 60) + " min"; };

  // ---------- state ----------
  const state = { days: {}, notes: {}, settings: { ...DEFAULT_SETTINGS }, key: todayKey(), view: "today", formKey: null, loaded: false };

  // ---------- store (Firebase nebo demo) ----------
  const cfg = window.FIREBASE_CONFIG || {};
  // demo jen když chybí config – NIKDY ne kvůli výpadku sítě (jinak by se zápisy neuložily do účtu)
  const DEMO = !cfg.apiKey || String(cfg.apiKey).startsWith("VLOZ");
  let store;

  function makeDemoStore() {
    const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
    const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
    let daysCb = () => {}, setCb = () => {}, notesCb = () => {};
    return {
      label: "Demo · data jen v tomto zařízení",
      onAuth(cb) { setTimeout(() => cb({ email: "demo režim" }), 0); },
      signIn() {}, signUp() {}, signOut() { },
      watchDays(cb) { daysCb = cb; cb(read("tvt-days", {})); },
      watchSettings(cb) { setCb = cb; cb(read("tvt-settings", {})); },
      saveDay(k, data) { const all = read("tvt-days", {}); all[k] = data; write("tvt-days", all); return Promise.resolve(); },
      migrateSettings(fn) { const s = read("tvt-settings", {}), p = fn(s); if (p) write("tvt-settings", { ...s, ...p }); return Promise.resolve(); },
      saveSettings(s) { write("tvt-settings", s); setCb(s); return Promise.resolve(); },
      watchNotes(cb) { notesCb = cb; cb(read("tvt-notes", {})); },
      saveNote(n) { const all = read("tvt-notes", {}); all[n.id] = { ...(all[n.id] || {}), ...n }; write("tvt-notes", all); notesCb(all); return Promise.resolve(); },
      deleteNote(id) { const all = read("tvt-notes", {}); delete all[id]; write("tvt-notes", all); notesCb(all); return Promise.resolve(); },
      watchCoach(cb) { cb(read("tvt-coach", {})); },
      saveCoach(c) { write("tvt-coach", c); return Promise.resolve(); }
    };
  }

  // porovnání hodnot bez ohledu na pořadí klíčů (Firestore je vrací seřazené)
  const canon = v => Array.isArray(v) ? v.map(canon) : v && typeof v === "object" ? Object.keys(v).sort().reduce((o, k) => { if (v[k] !== undefined) o[k] = canon(v[k]); return o; }, {}) : v;
  const sameVal = (a, b) => JSON.stringify(canon(a)) === JSON.stringify(canon(b));
  function makeFirebaseStore() {
    firebase.initializeApp(cfg);
    const auth = firebase.auth();
    const db = firebase.firestore();
    try { db.enablePersistence({ synchronizeTabs: true }).catch(() => {}); } catch (e) {}
    let uid = null, unsubs = [];
    // nastavení a paměť trenéra: zapisují se jen změněná pole a nikdy dřív, než se načte to, co v účtu už je
    // (jinak by prázdný začátek bez signálu nebo starší kopie v druhém zařízení přepsaly všechno)
    const base = { settings: null, coach: null };
    const watchMeta = (id, cb) => unsubs.push(userRef().collection("meta").doc(id).onSnapshot(d => {
      if (!d.exists && d.metadata && d.metadata.fromCache) return;
      base[id] = d.exists ? d.data() : {}; cb(d.exists ? d.data() : {});
    }, err => showSave("Chyba načtení: " + err.code)));
    const saveMeta = (id, data) => {
      const b = base[id]; if (!b) return Promise.reject(new Error("data se ještě načítají, zkus to za chvíli"));
      const patch = {}; Object.keys(data).forEach(k => { if (data[k] !== undefined && !sameVal(data[k], b[k])) patch[k] = data[k]; });
      const keys = Object.keys(patch); if (!keys.length) return Promise.resolve();
      return userRef().collection("meta").doc(id).set(patch, { mergeFields: keys });
    };
    const userRef = () => db.collection("users").doc(uid);
    return {
      label: "Synchronizováno",
      onAuth(cb) { auth.onAuthStateChanged(u => { uid = u ? u.uid : null; unsubs.forEach(f => f()); unsubs = []; base.settings = base.coach = null; cb(u); }); },
      signIn: (e, p) => auth.signInWithEmailAndPassword(e, p),
      signUp: (e, p) => auth.createUserWithEmailAndPassword(e, p),
      signOut: () => auth.signOut(),
      watchDays(cb) {
        unsubs.push(userRef().collection("days").onSnapshot(snap => {
          const out = {}; snap.forEach(d => { out[d.id] = d.data(); }); cb(out);
        }, err => showSave("Chyba načtení: " + err.code)));
      },
      watchSettings(cb) {
        watchMeta("settings", cb);
      },
      saveDay: (k, data, patch) => userRef().collection("days").doc(k).set(patch || data, { merge: true }),
      // změna podle toho, co je opravdu na serveru (ne podle staré kopie v zařízení); offline se zkusí příště
      migrateSettings: fn => db.runTransaction(t => { const ref = userRef().collection("meta").doc("settings"); return t.get(ref).then(d => { const p = d.exists && fn(d.data()); if (p) t.set(ref, p, { merge: true }); }); }),
      saveSettings: s => saveMeta("settings", s),
      watchNotes(cb) {
        unsubs.push(userRef().collection("notes").onSnapshot(snap => { const out = {}; snap.forEach(d => { out[d.id] = d.data(); }); cb(out); }, err => showSave("Chyba načtení poznámek: " + err.code)));
      },
      saveNote: n => userRef().collection("notes").doc(n.id).set(n, { merge: true }),
      deleteNote: id => userRef().collection("notes").doc(id).delete(),
      watchCoach(cb) {
        watchMeta("coach", cb);
      },
      saveCoach: c => saveMeta("coach", c)
    };
  }

  // ---------- save handling ----------
  let saveTimer = null, saveMsgTimer = null, pendingRun = null;
  function flushSave() { if (saveTimer && pendingRun) { clearTimeout(saveTimer); const r = pendingRun; pendingRun = null; r(); } }
  const sync = { pending: 0 };
  function renderSync() {
    const el = $("mode"); if (!el) return;
    let t, c;
    if (DEMO) { t = "Demo · data jen v tomto zařízení"; c = "demo"; }
    else if (!navigator.onLine) { t = sync.pending ? "Offline · " + sync.pending + " " + (sync.pending === 1 ? "změna čeká" : "změny čekají") : "Offline · uloží se po připojení"; c = "off"; }
    else if (sync.pending) { t = "Ukládám…"; c = "busy"; }
    else { t = "Synchronizováno"; c = "ok"; }
    el.textContent = t; el.className = "mode " + c;
  }
  function trackSave(promise) {
    sync.pending++; renderSync();
    return Promise.resolve(promise).finally(() => { sync.pending = Math.max(0, sync.pending - 1); renderSync(); });
  }
  function showSave(t) {
    const el = $("saveState"); el.textContent = t; el.style.opacity = 1;
    clearTimeout(saveMsgTimer); saveMsgTimer = setTimeout(() => { el.style.opacity = 0; }, 1800);
  }
  function currentDay() { return state.days[state.key] || {}; }
  // co ještě neodešlo: {den: jen změněná pole} – do účtu jde jen změna, ne celá (třeba starší) kopie dne
  const pend = {};
  const mergeDay = (a, b) => { const d = { ...a, ...b }; ["habits", "lifts"].forEach(f => { if (b[f]) d[f] = { ...(a[f] || {}), ...b[f] }; }); return d; };
  function patchDay(patch, immediate, key) {
    const k = key || state.key, isCur = k === state.key;
    if ("kcal" in patch && k === todayKey()) patch = { ...patch, kcalT: state.settings.kcalTarget || null };
    patch = { ...patch, date: k, updatedAt: Date.now() };
    state.days[k] = mergeDay(state.days[k] || {}, patch); pend[k] = mergeDay(pend[k] || {}, patch);
    const run = () => {
      if (isCur) saveTimer = null;
      if (!navigator.onLine && !DEMO) showSave("Offline · uloží se po připojení");
      const out = pend[k]; delete pend[k];
      trackSave(store.saveDay(k, state.days[k], out)).then(() => showSave("Uloženo ✓")).catch(e => showSave("Neuloženo: " + (e.code || e.message)));
    };
    if (isCur) { clearTimeout(saveTimer); pendingRun = null; }
    if (immediate || !isCur) run(); else { pendingRun = run; saveTimer = setTimeout(() => { pendingRun = null; run(); }, 600); }
    if (isCur) renderTodayDerived();
  }

  // ---------- TODAY ----------
  const checkSvg = '<svg viewBox="0 0 24 24"><path d="M5 12l5 5L19 7"/></svg>';
  function chkHtml(id, title, sub, on, extraCls, pill) {
    return `<button type="button" class="chk ${extraCls || ""}" role="checkbox" aria-checked="${on ? "true" : "false"}" data-id="${id}">
      <span class="box">${checkSvg}</span><span class="tx"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span>${pill || ""}</button>`;
  }

  function renderHabitBox(k) {
    const d = state.days[k] || {};
    $("habitBox").innerHTML = habitsFor(k).map(h => chkHtml("h-" + h.k, h.t, "", !!(d.habits || {})[h.k])).join("") +
      weeklyFor(k).map(h => chkHtml("h-" + h.k, h.t, weeklyCount(h, k) + "/" + h.perWeek + " tento týden · " + h.perWeek + "× týdně", !!(d.habits || {})[h.k]) + (h.k === MR_HABIT ? mrBoxHtml(k) : "")).join("");
  }
  function fillForm() {
    const d = currentDay();
    $("f-weight").value = d.weight ?? "";
    $("f-bed").value = d.bed ?? "";
    $("f-wake").value = d.wake ?? "";
    $("f-kcal").value = d.kcal ?? "";
    $("f-prot").value = d.protein ?? "";
    $("f-note").value = d.note ?? "";
    fillRunLog();
    state.formKey = state.key; state.exKey = null;
  }

  function renderToday() {
    syncEx();
    const k = state.key, tk = todayKey();
    const wd = parseKey(k).getDay();
    $("dayTitle").textContent = k === tk ? "Dnes" : k === addDays(tk, -1) ? "Včera" : k === addDays(tk, 1) ? "Zítra" : DAYS_CS[wd][0].toUpperCase() + DAYS_CS[wd].slice(1);
    $("daySub").textContent = fmtDate(k);
    $("nextDay").disabled = k >= addDays(tk, PLAN_AHEAD_DAYS);
    $("goToday").hidden = k === tk;
    if (state.formKey !== k) fillForm();

    const d = currentDay(), p = planOf(k), pz = isVisit(k) ? null : pauseOf(k);
    renderPauseBanner(k); renderModePill(k);
    const inPause = renderPauseTrain(k, d);
    const pill = `<span class="pill ${p.optional ? "opt" : p.type}">${p.optional ? "volitelně" : p.type === "gym" ? "gym" : "běh"}</span>`;
    $("trainBox").innerHTML = inPause ? "" : chkHtml("training", (p.type === "gym" ? "Gym · " + p.label : "Běh · " + (((runTextOf(k) || "").match(/^([^·\n]{3,30}) · [\d,]+ km/) || [0, p.label])[1])), planKey(k) !== wd ? "Prohozeno · původně " + PLAN[wd].label : "Splněno", !!d.training, "train", pill);
    $("trainBox").hidden = inPause; $("openPlan").hidden = inPause;
    const hasEx = pz ? pz.type === "vac" && d.vacTrain === "gym" && d.training : p.type === "gym" || exIdsFor(k).length > 0;
    $("exList").hidden = !hasEx;
    $("runField").hidden = p.type !== "run" || inPause;
    const rt = p.type === "run" ? runTextOf(k) : d.run;
    $("runPlanTxt").innerHTML = d.runSkip ? "<b>Dnes bez běhu</b>" : rt ? esc(rt).replace(/^(.*)/, "<b>$1</b>").replace(/\n/g, "<br>") : '<span class="hint">Běh zatím nenaplánovaný.</span>';
    $("weekLink").textContent = rt ? "Upravit v Plánu týdne" : "Naplánovat běhy (trenér nebo Gemini)";
    if (hasEx) renderExList(k);
    renderRunLog(k); renderBusy(k, rt);
    renderRaceLine(k);
    renderHabitBox(k);
    renderEnergy(d);
    renderFavs();
    renderBanners();
    renderTaskBanner();
    renderGoals();
    if (food.dayKey !== k) closePending();
    renderMeals();
    renderTodayDerived();
  }

  // ---------- prohození tréninků mezi dny téhož týdne (počet tréninků v týdnu zůstává) ----------
  const weekKeys = k => { const mon = mondayOf(k); return [0, 1, 2, 3, 4, 5, 6].map(i => addDays(mon, i)); };
  const planName = p => (p.type === "gym" ? "Gym · " : "Běh · ") + p.label;
  function swapPlan(a, b) {
    flushSave();
    const pa = planKey(a), pb = planKey(b), da = state.days[a] || {}, db = state.days[b] || {};
    patchDay({ plan: pb === parseKey(a).getDay() ? null : pb, run: db.run ?? null }, true, a);
    patchDay({ plan: pa === parseKey(b).getDay() ? null : pa, run: da.run ?? null }, true, b);
    state.formKey = null; renderToday();
    showSave("Prohozeno: " + DAYS_SHORT[parseKey(a).getDay()] + " " + PLAN[pb].label + " ↔ " + DAYS_SHORT[parseKey(b).getDay()] + " " + PLAN[pa].label);
  }
  function resetWeekPlan(k) {
    flushSave();
    const ks = weekKeys(k), runs = {};
    ks.forEach(x => { const r = (state.days[x] || {}).run; if (r) runs[planKey(x)] = r; });
    ks.forEach(x => {
      const d = state.days[x] || {}, own = parseKey(x).getDay(), run = runs[own] ?? null;
      if (planKey(x) !== own || (d.run ?? null) !== run) patchDay({ plan: null, run }, true, x);
    });
    state.formKey = null; renderToday(); showSave("Týden vrácen na původní plán");
  }

  function renderTodayDerived() {
    const d = currentDay();
    renderCoach();
    const h = sleepHours(d.bed, d.wake);
    renderMorning(d, h);
    renderMacros(d);
    renderRings(state.key);
    if (state.view === "food") renderFoodWeek();
    renderFolds(state.key);
    document.querySelectorAll("#trainBox .chk, #habitBox .chk").forEach(el => {
      const id = el.dataset.id;
      const on = id === "training" ? !!d.training : !!(d.habits || {})[id.slice(2)];
      el.setAttribute("aria-checked", on ? "true" : "false");
    });
  }

  // ---------- Ráno: dlaždice s číslem, slovem a ukazatelem ----------
  function renderMorning(d, h) {
    const s = state.settings, k = state.key, b = bedMin(d.bed), em = (c, t) => `<span class="wchg ${c}">${t}</span>`;
    const at = (el, v, lo, hi, col) => { const p = v == null || hi <= lo ? null : Math.max(0, Math.min(1, (v - lo) / (hi - lo))); el.hidden = p == null; if (p != null) { el.style.setProperty("--at", (p * 82).toFixed(0) + "%"); el.style.setProperty("--k", "var(--" + col + ")"); } };
    const wa = avg7(k); $("weightWeek").textContent = wa != null ? "průměr " + nf1.format(wa) : "zapiš ráno";
    const ws = weightsBetween(addDays(k, -30), k); at($("vbW"), d.weight ?? null, Math.min(...ws) - 0.3, Math.max(...ws) + 0.3, "good");
    const short = h != null ? s.sleepTarget - h : 0, sc = h == null ? "" : short <= 0.05 ? "good" : short <= 1 ? "warn" : "bad";
    $("sleepVal").innerHTML = h != null ? fmtHM(h) + "<small>h</small>" : "—";
    $("sleepHint").innerHTML = h == null ? "spočítá se samo" : short <= 0.05 ? em(sc, "Dost") : em(sc, "O " + fmtHM(short) + " h míň");
    at($("vbS"), h, 4, 9.5, sc || "good");
    $("bedHint").innerHTML = b == null ? "" : b <= sleepLimit(k) ? em("good", "Včas") : em(b <= sleepLimit(k) + 45 ? "warn" : "bad", "Pozdě");
    $("wakeHint").textContent = wakeOn(k) ? "budík " + wakeOn(k) : "";
    const hs = habitsFor(k); $("habCnt").textContent = hs.length ? hs.filter(x => (d.habits || {})[x.k]).length + " z " + hs.length : "";
  }

  // ---------- kruhy (Připravenost, Jídlo, Body dne) ----------
  function ringSvg(id, frac, c1, c2, w = 17) {
    const R = 92 - w / 2, C = 2 * Math.PI * R, v = Math.max(0, Math.min(1, frac || 0));
    return `<svg viewBox="0 0 200 200" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><circle cx="100" cy="100" r="${R}" fill="none" stroke="var(--track)" stroke-width="${w}"/>${v > 0.004 ? `<circle cx="100" cy="100" r="${R}" fill="none" stroke="url(#${id})" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${(C * v).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 100 100)"/>` : ""}</svg>`;
  }
  const RCOL = { good: ["#35B85A", "#C9F04A"], warn: ["#F08A24", "#FFD75E"], bad: ["#E5533D", "#FF9A7A"], food: ["#6A63F0", "#B9BDFF"] };
  function renderRings(k) {
    const tk = todayKey(), d = state.days[k] || {}, s = state.settings; $("ringCard").hidden = k > tk; if (k > tk) return;
    const r = readiness(k), rc = RCOL[r ? r.cls : "good"], tgt = k === tk ? s.kcalTarget : d.kcalT || s.kcalTarget, f = tgt ? (d.kcal || 0) / tgt : 0;
    $("rReady").innerHTML = ringSvg("rgR", r ? r.score / 100 : 0, rc[0], rc[1]) + `<b>${r ? r.score + "<small>%</small>" : "—"}</b>`;
    $("rFood").innerHTML = ringSvg("rgF", f, ...RCOL.food) + `<b>${Math.round(f * 100)}<small>%</small></b>`;
    if (k !== tk || s.coachOff) { // minulý den nebo vypnutý kouč: kruh jen ukáže body, bez animace
      const m = dayMeters(k); cancelAnimationFrame(ringUI.raf); ringUI.raf = 0; ringUI.prev = null; ringUI.pop = 0; ringUI.pz = m == null; ringUI.shown = ringUI.to = m || 0; drawRing();
    }
  }
  function renderModePill(k) {
    const p = pauseOf(k), tk = todayKey();
    $("modePill").hidden = !p && (k > tk || k < addDays(tk, -1));
    $("modeTxt").innerHTML = `<b>${p ? PAUSE_NAME[p.type] : "Normální den"}</b><small>${p ? "série se nepřeruší" : "změnit"}</small>`;
  }

  // ---------- plus: rychlý zápis odkudkoli ----------
  const sheet = (id, on) => { $(id).hidden = !on; if (id === "addSheet") { $("plusBtn").setAttribute("aria-expanded", String(on)); $("plusBtn").classList.toggle("on", on); } };
  function goCard(fold, el, focus) { if (fold && folds()[fold]) setFold(fold, false); el.scrollIntoView({ block: focus ? "center" : "start" }); if (focus) el.focus({ preventScroll: true }); }
  function toToday() { if (state.view === "today") return; if (state.view !== "food") { state.key = todayKey(); state.formKey = null; } show("today"); }
  function copyYesterday() {
    const ms = mealsOf(state.days[addDays(state.key, -1)] || {}), k = state.key, before = mealsOf(currentDay()).slice();
    if (!ms.length) { showSave("Včera nemáš zapsané žádné jídlo"); return; }
    const t = Date.now().toString(36); setMeals(before.concat(ms.map((m, i) => ({ ...m, id: t + i }))));
    undoOffer("Přidáno včerejší jídlo (" + ms.length + "×)", { fn: () => setMealsOn(k, before) });
  }
  const ADD = {
    photo: () => $("f-photo").click(), gallery: () => $("f-gallery").click(), text: () => $("btnText").click(), manual: () => $("btnManual").click(),
    fav: () => { favOpen(true); goCard("food", $("favBox"), false); },
    yday: () => { goCard("food", $("foodCard")); copyYesterday(); },
    weight: () => goCard("rano", $("f-weight"), true), sleep: () => goCard("rano", $("f-bed"), true), energy: () => goCard("rano", $("energyBox")),
    run: () => { state.rlOpen = state.key; if (folds().train) setFold("train", false); renderRunLog(state.key); $("runLog").scrollIntoView({ block: "center" }); }, gym: () => goCard("train", $("trainCard"))
  };
  function bindSheets() {
    $("plusBtn").onclick = () => sheet("addSheet", $("addSheet").hidden);
    ["addSheet", "modeSheet"].forEach(id => $(id).addEventListener("click", e => { if (e.target.id === id) sheet(id, false); }));
    document.addEventListener("keydown", e => { if (e.key === "Escape") { sheet("addSheet", false); sheet("modeSheet", false); } });
    $("addSheet").addEventListener("click", e => {
      const b = e.target.closest("[data-add]"); if (!b) return; const id = b.dataset.add; sheet("addSheet", false);
      if (id === "task") { setNotesMode("cal"); show("notes"); tkOpen(true); $("tkText").focus(); return; }
      toToday(); if (["photo", "gallery", "text", "manual"].includes(id) && folds().food) setFold("food", false);
      ADD[id]();
    });
    $("modePill").onclick = () => { if (pauseOf(state.key)) $("pauseBanner").scrollIntoView({ block: "center" }); else sheet("modeSheet", true); };
    $("modeSheet").addEventListener("click", e => {
      const b = e.target.closest("[data-mode]"); if (!b) return; sheet("modeSheet", false); const k = state.key;
      if (b.dataset.mode === "sick" && !pausesAll().some(p => (p.to || "9999") >= k)) { saveSettingsPatch({ pauses: pausesAll().concat({ id: "p" + Date.now().toString(36), type: "sick", from: k, to: null, perWeek: null }) }, "Režim nemoc zapnutý. Uzdrav se!"); return; }
      state.psType = b.dataset.mode; show("settings"); const c = $("pauseCard"); c.open = true; $("psFrom").value = k; renderPauseSettings(); c.scrollIntoView({ block: "start" });
    });
    $("openSet").onclick = () => show("settings");
    $("racePill").onclick = () => show("coach");
    $("openFood").onclick = () => show("food"); $("foodBack").onclick = () => show("today");
    $("ringCard").addEventListener("click", e => { const b = e.target.closest("[data-ring]"); if (!b) return; if (b.dataset.ring === "food") show("food"); else if (b.dataset.ring === "sleep") goCard("rano", $("ranoCard")); else if (!$("climbCard").hidden) goCard("climb", $("climbCard")); });
    $("ydayBtn").onclick = copyYesterday; $("goalSetBtn").onclick = () => $("goalOvSet").click(); $("taskOpen").onclick = () => openCal(todayKey());
    $("fwTabs").addEventListener("click", e => { const b = e.target.closest("[data-m]"); if (b) { state.fwM = b.dataset.m; renderFoodWeek(); } });
  }

  // ---------- obrazovka Jídlo: týden, co chybí, a pod tím celá karta jídla ----------
  function macroTargets() { // bílkoviny podle váhy, tuky 25 % kalorií, zbytek sacharidy
    const kc = state.settings.kcalTarget || 0, p = proteinTarget(), f = Math.round(kc * 0.25 / 9 / 5) * 5;
    return { kcal: kc, protein: p, fat: f, carbs: Math.max(0, Math.round((kc - (p || 150) * 4 - f * 9) / 4 / 5) * 5) };
  }
  const FW = { kcal: ["kcal", "vio", "kalorií"], protein: ["g", "pink", "bílkovin"], carbs: ["g", "yel", "sacharidů"], fat: ["g", "blue", "tuků"] };
  function renderFoodWeek() {
    const k = state.key, d = currentDay(), T = macroTargets(), m = state.fwM || "kcal", [u, col, gen] = FW[m], tg = T[m] || 0, now = d[m] || 0, left = tg - now;
    $("foodDayT").textContent = k === todayKey() ? "dnes a posledních 7 dní" : fmtDate(k);
    document.querySelectorAll("#fwTabs button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.m === m)));
    $("fwNow").innerHTML = `${nf0.format(now)}<small>${u} dnes</small>`;
    $("fwSide").innerHTML = left > 0 ? `<b>Chybí ${nf0.format(left)} ${u}</b><small>cíl ${nf0.format(tg)}</small>` : `<b class="tgood">Cíl splněn</b><small>cíl ${nf0.format(tg)} ${u}</small>`;
    const it = [6, 5, 4, 3, 2, 1, 0].map(i => { const x = addDays(k, -i); return { x, v: (state.days[x] || {})[m] || 0 }; });
    const W = Math.max(280, $("fwChart").clientWidth || 320), H = 176, B = 24, tp = 20, hi = Math.max(tg, 1, ...it.map(x => x.v)) * 1.04, y = v => H - B - (H - B - tp) * v / hi, bw = W / 7, w = 26;
    $("fwChart").innerHTML = `<svg class="chart wbars" viewBox="0 0 ${W} ${H}" role="img" aria-label="Posledních 7 dní, ${gen}"><line x1="0" x2="${W}" y1="${y(tg).toFixed(1)}" y2="${y(tg).toFixed(1)}" stroke="var(--soft)" stroke-dasharray="3 5"/>` + it.map((o, i) => { const x = i * bw + (bw - w) / 2, c = x + w / 2, on = i === 6, h = Math.max(0, H - B - y(o.v)); return (o.v ? `<rect x="${x.toFixed(1)}" y="${y(o.v).toFixed(1)}" width="${w}" height="${h.toFixed(1)}" rx="7" fill="var(--${col})" opacity="${on ? 1 : 0.5}"><title>${fmtShort(o.x)}: ${nf0.format(o.v)} ${u}</title></rect><text class="val${on ? " cur" : ""}" x="${c.toFixed(1)}" y="${(y(o.v) - 6).toFixed(1)}" text-anchor="middle">${nf0.format(o.v)}</text>` : "") + `<text class="${on ? "cur" : ""}" x="${c.toFixed(1)}" y="${H - 5}" text-anchor="middle">${on && k === todayKey() ? "Dnes" : DAYS_SHORT[parseKey(o.x).getDay()]}</text>`; }).join("") + `</svg>`;
    $("fwRings").innerHTML = [["protein", "Bílkoviny", "#E0527A", "#FF9DB5"], ["carbs", "Sacharidy", "#F08A24", "#FFD75E"], ["fat", "Tuky", "#3F86F0", "#A8CCFF"]].map(([id, n, a1, a2]) => { const t = T[id], v = d[id] || 0, l = t ? t - v : null; return `<div><span class="rg">${ringSvg("rg" + id, t ? v / t : 0, a1, a2, 15)}<b>${l == null ? "—" : l > 0 ? nf0.format(l) + "<small>g chybí</small>" : "✓<small>splněno</small>"}</b></span>${n}</div>`; }).join("");
  }
  // karta jídla je jen jedna: v Jídle leží dole, jinak na Dnes nad tréninkem
  function placeFood(inFood) { const c = $("foodCard"); if (inFood) { if (c.parentNode !== $("foodSlot")) $("foodSlot").appendChild(c); } else if (c.parentNode !== $("v-today")) $("v-today").insertBefore(c, $("trainCard")); }

  let toggleItem = () => {}; // odškrtnutí tréninku / návyku (karta Trénink, Návyky i „Co dnes musíš“)
  function bindToday() {
    $("prevDay").onclick = () => { flushSave(); state.key = addDays(state.key, -1); renderToday(); };
    $("nextDay").onclick = () => { flushSave(); if (state.key < addDays(todayKey(), PLAN_AHEAD_DAYS)) { state.key = addDays(state.key, 1); renderToday(); } };
    $("goToday").onclick = () => { flushSave(); state.key = todayKey(); renderToday(); };
    const numField = (id, key) => $(id).addEventListener("input", e => patchDay({ [key]: num(e.target.value) }));
    numField("f-weight", "weight"); numField("f-kcal", "kcal"); numField("f-prot", "protein");
    $("f-bed").addEventListener("change", e => patchDay({ bed: e.target.value || null }));
    $("f-wake").addEventListener("change", e => patchDay({ wake: e.target.value || null }));
    $("f-note").addEventListener("input", e => patchDay({ note: e.target.value }));
    const toggle = e => { const el = e.target.closest(".chk"); if (el) toggleItem(el.dataset.id); };
    toggleItem = id => {
      const d = currentDay();
      if (id === "training") { patchDay({ training: !d.training }, true); }
      else { const hk = id.slice(2); patchDay({ habits: { [hk]: !(d.habits || {})[hk] } }, true); if (hk === MR_HABIT && !(d.habits || {})[hk] && !mrunOf(state.key) && state.key <= todayKey()) state.mrOpen = state.key; if (weeklyFor(state.key).some(h => h.k === hk)) renderToday(); }
    };
    $("trainBox").addEventListener("click", toggle);
    $("habitBox").addEventListener("click", toggle);
    $("energyBox").addEventListener("click", e => {
      const b = e.target.closest("button[data-e]"); if (!b) return;
      const n = Number(b.dataset.e); patchDay({ energy: currentDay().energy === n ? null : n }, true); renderEnergy(currentDay());
    });
  }


  // ---------- cviky + váhy hlavních cviků ----------
  const fmtLift = l => l ? nf1.format(l.w).replace(/,0$/, "") + " kg" + (l.r ? " × " + l.r : "") : "";
  const dni = n => n === 1 ? "den" : n >= 2 && n <= 4 ? "dny" : "dní";
  const fmtKg = w => nf1.format(w).replace(/,0$/, "");
  const e1rm = l => l && l.w != null ? l.w * (1 + (l.r || 1) / 30) : 0; // odhad maxima na 1 opakování (Epley)
  const LIFT_STEP = { rdl: 5, legpress: 5 }; // ostatní 2,5 kg
  function liftHistory(id, beforeK) {
    return Object.keys(state.days).filter(k => (!beforeK || k < beforeK) && ((state.days[k].lifts || {})[id] || {}).w != null && !isVac(k)).sort()
      .map(k => { const l = state.days[k].lifts[id]; return { k, w: l.w, r: l.r ?? null, e: e1rm(l) }; });
  }
  // návrh na dnešek: do selhání v rozsahu 6–8 → při 8+ přidej váhu, při 6–7 přidej opakování, pod 6 drž (2× po sobě pod 6 → uber)
  function liftSuggestion(id, k) {
    const sg = liftSuggestion0(id, k);
    if (!sg || !backFrom(k, "sick", 3)) return sg;
    const step = LIFT_STEP[id] || 2.5;
    return { ...sg, w: Math.max(step, Math.round(sg.w * 0.8 / step) * step), r: "6–8", why: "po nemoci ~80 %", back: true };
  }
  function liftSuggestion0(id, k) {
    const h = liftHistory(id, k); if (!h.length) return null;
    const last = h[h.length - 1], step = LIFT_STEP[id] || 2.5;
    if (last.r == null) return { w: last.w, r: "6–8", why: "minule bez opakování" };
    if (last.r >= 8) return { w: last.w + step, r: "6+", why: "minule " + last.r + " opakování → přidej váhu" };
    if (last.r >= 6) return { w: last.w, r: (last.r + 1) + "+", why: "stejná váha, o 1 opakování víc" };
    const prev = h[h.length - 2];
    if (prev && prev.w === last.w && prev.r != null && prev.r < 6 && last.w - step > 0) return { w: last.w - step, r: "6–8", why: "2× pod 6 opakování → uber a zpevni techniku" };
    return { w: last.w, r: "6", why: "stejná váha, cíl aspoň 6" };
  }
  // porovnání s minulým tréninkem: víc / stejně / míň (podle odhadu maxima)
  function liftCompare(cur, last) {
    if (!cur || cur.w == null || !last) return null;
    if (cur.w === last.w && (cur.r ?? null) === (last.r ?? null)) return { c: "eq", t: "= stejně jako minule" };
    if (!cur.r) return null;
    const d = e1rm(cur) - e1rm(last);
    if (Math.abs(d) < 0.05) return { c: "eq", t: "= stejně jako minule" };
    const parts = [];
    if (cur.w !== last.w) parts.push((cur.w > last.w ? "+" : "−") + fmtKg(Math.abs(cur.w - last.w)) + " kg");
    if (last.r != null && cur.r !== last.r) parts.push((cur.r > last.r ? "+" : "−") + Math.abs(cur.r - last.r) + " opak.");
    return d > 0 ? { c: "up", t: "▲ víc než minule" + (parts.length ? " (" + parts.join(", ") + ")" : "") } : { c: "down", t: "▼ míň než minule" + (parts.length ? " (" + parts.join(", ") + ")" : "") };
  }
  // stagnace: poslední 3 zápisy stejná váha i opakování
  function liftStalled(h) {
    if (h.length < 3) return false;
    const t = h.slice(-3); return t.every(x => x.w === t[0].w && x.r === t[0].r);
  }
  function liftHint(id, k, cur) {
    if (isVac(k)) return "Dovolená · zápis se do progrese nepočítá";
    const h = liftHistory(id, k), sg = liftSuggestion(id, k);
    if (!h.length) return cur && cur.w != null ? "první zápis · příště se porovná" : "zapiš nejtěžší sérii: kg × opakování";
    const last = h[h.length - 1], best = h.reduce((a, x) => x.e > a.e ? x : a, h[0]);
    const prev = `minule <b>${fmtLift(last)}</b> (${fmtShort(last.k)})`;
    if (cur && cur.w != null) {
      if (cur.r && e1rm(cur) > best.e + 0.01) return `<span class="pr">Nový osobní rekord</span> · ${prev} · předchozí max ${fmtLift(best)}`;
      const cmp = liftCompare(cur, last);
      if (cmp) return `<span class="cmp ${cmp.c}">${cmp.t}</span> · ${prev}`;
    }
    const stall = liftStalled(h) ? ` · <span class="cmp down">3× stejně – přidej opakování nebo váhu</span>` : "";
    return `${prev} · <b>dnes zkus ${fmtKg(sg.w)} kg × ${sg.r}</b>${sg.back ? " (po nemoci ~80 %)" : ""}${stall}`;
  }
  // ---------- cviky dne: pořadí a přesuny (jen tento týden = day.ex, natrvalo = settings.planEx[číslo dne plánu]) ----------
  const EX = {}; Object.values(PLAN).forEach(p => (p.ex || []).forEach(e => { if (e[2] && !EX[e[2]]) EX[e[2]] = { name: e[0], sets: e[1] }; }));
  // vlastní a přejmenované cviky: settings.exDefs = {id: {name, sets, custom?}} (jen ve Firestore, ne v kódu); stejné ID = společná historie
  const BASE_EX = JSON.parse(JSON.stringify(EX)), BASE_LIFTS = { ...LIFTS };
  let exDefsRef = null;
  function syncEx() {
    const defs = state.settings.exDefs || {};
    if (defs === exDefsRef) return;
    exDefsRef = defs;
    Object.keys(EX).forEach(id => delete EX[id]); Object.keys(LIFTS).forEach(id => delete LIFTS[id]);
    Object.assign(EX, JSON.parse(JSON.stringify(BASE_EX))); Object.assign(LIFTS, BASE_LIFTS);
    Object.entries(defs).forEach(([id, d]) => { if (d && d.name) { EX[id] = { name: d.name, sets: d.sets || S2 }; LIFTS[id] = d.name; } });
  }
  const exByName = n => { const t = n.trim().toLowerCase(); return Object.keys(EX).find(id => EX[id].name.toLowerCase() === t) || Object.keys(LIFTS).find(id => LIFTS[id].toLowerCase() === t) || null; };
  const planExIds = dn => { const pe = (state.settings.planEx || {})[dn]; return Array.isArray(pe) ? pe.filter(id => EX[id]) : (PLAN[dn].ex || []).map(e => e[2]); };
  const exIdsFor = k => { const d = state.days[k] || {}; return Array.isArray(d.ex) ? d.ex.filter(id => EX[id]) : planExIds(planKey(k)); };
  function renderExList(k) {
    const box = $("exList");
    if (state.exKey === k && box.contains(document.activeElement) && document.activeElement.matches("input")) return; // nepřepisuj během psaní
    state.exKey = k;
    const lifts = (state.days[k] || {}).lifts || {}, ids = exIdsFor(k), open = state.exOpen;
    box.innerHTML = `<li class="exnote">Do selhání · cíl min. 6–8 opakování · nejtěžší série</li>` + ids.map((id, i) => {
      const e = EX[id], cur = lifts[id] || {};
      const lift = `<div class="lift" data-lift="${id}">
          <div class="unit"><input type="number" inputmode="decimal" step="0.5" min="0" placeholder="0" value="${cur.w ?? ""}" data-f="w" aria-label="Váha ${esc(e.name)}"><span>kg</span></div>
          <span class="x">×</span>
          <div class="unit"><input type="number" inputmode="numeric" step="1" min="0" placeholder="opak." value="${cur.r ?? ""}" data-f="r" aria-label="Opakování ${esc(e.name)}"></div>
          <small data-hint="${id}">${liftHint(id, k, cur)}</small></div>`;
      const panel = open === id ? `<div class="exmove">
          <small>Přesunout jen tento týden na… (zápis jde s cvikem)</small>
          <div class="daychips">${[1, 2, 3, 4, 5, 6, 7].map(n => addDays(k, n)).map(x => `<button type="button" class="daychip${planOf(x).type === "gym" ? "" : " run"}" data-mvto="${x}"><b>${dayLabel(x)}</b><small>${esc(planOf(x).label)}</small></button>`).join("")}</div>
          <div class="exbtns"><button type="button" class="btn ghost sm" data-mv="up" ${i === 0 ? "disabled" : ""}>↑ Výš</button><button type="button" class="btn ghost sm" data-mv="down" ${i === ids.length - 1 ? "disabled" : ""}>↓ Níž</button><button type="button" class="btn ghost sm" data-mv="plan">Víc v Plánu týdne</button></div>
        </div>` : "";
      return `<li class="haslift" data-ex="${id}"><i>${i + 1}</i><span>${esc(e.name)}</span><span class="exr"><b>${esc(e.sets)}</b><button type="button" class="exmenu" data-menu="${id}" aria-expanded="${open === id}" aria-label="Pořadí a přesun: ${esc(e.name)}">⋯</button></span>${lift}${panel}</li>`;
    }).join("") + (ids.length ? "" : `<li class="exnote">Žádné cviky – všechny jsou přesunuté jinam.</li>`);
  }
  function keepExDraft() {
    const n = $("adName"), st = $("adSets");
    if (n && st) state.exDraft = { name: n.value, sets: st.value };
  }
  function addExercise(k) {
    keepExDraft();
    const dr = state.exDraft || {}, name = (dr.name || "").trim().replace(/\s+/g, " ").slice(0, 60), sets = (dr.sets || "").trim().slice(0, 40) || S2;
    if (!name) { const i = $("adName"); if (i) i.focus(); return; }
    let id = exByName(name);
    if (id && exIdsFor(k).includes(id)) { showSave("„" + EX[id].name + "“ už dnes máš"); return; }
    if (!id) {
      id = "x" + Date.now().toString(36);
      state.settings = { ...state.settings, exDefs: { ...(state.settings.exDefs || {}), [id]: { name, sets, custom: true, since: k } } };
      syncEx();
      if ((state.exScope || "week") !== "perm") trackSave(store.saveSettings(state.settings)).catch(e => showSave("Chyba: " + (e.code || e.message)));
    }
    state.exAdd = false; state.exDraft = null; state.exOpen = null;
    const perm = (state.exScope || "week") === "perm";
    editEx(k, l => l.includes(id) ? l : l.concat(id));
    showSave((perm ? "Přidáno natrvalo: " : "Přidáno jen tento týden: ") + EX[id].name);
  }
  function saveExEdit(id) {
    const name = (($("edName") || {}).value || "").trim().replace(/\s+/g, " ").slice(0, 60), sets = (($("edSets") || {}).value || "").trim().slice(0, 40) || S2;
    if (!name) { const i = $("edName"); if (i) i.focus(); return; }
    const other = exByName(name);
    if (other && other !== id) { showSave("Cvik „" + name + "“ už existuje – zvol jiný název"); return; }
    const defs = { ...(state.settings.exDefs || {}) };
    defs[id] = { ...(defs[id] || {}), name, sets };
    if (BASE_EX[id] && BASE_EX[id].name === name && BASE_EX[id].sets === sets && !defs[id].custom) delete defs[id];
    state.exEditId = null; state.exKey = null;
    saveSettingsPatch({ exDefs: defs }, "Cvik upraven ✓");
  }
  // úprava seznamu cviků: na dni (jen tento týden) nebo v plánu (natrvalo)
  function editEx(k, fn, k2, fn2) {
    flushSave();
    if ((state.exScope || "week") === "perm") {
      const pe = { ...(state.settings.planEx || {}) }, dn = planKey(k);
      pe[dn] = fn(planExIds(dn).slice());
      if (k2) { const dn2 = planKey(k2); pe[dn2] = fn2(planExIds(dn2).slice()); }
      // když má den i úpravu jen pro tento týden, promítni změnu i do ní
      [[k, fn], [k2, fn2]].forEach(([x, f]) => { const ov = x && (state.days[x] || {}).ex; if (Array.isArray(ov)) patchDay({ ex: f(ov.slice()) }, true, x); });
      saveSettingsPatch({ planEx: pe }, "Plán změněn natrvalo");
    } else {
      patchDay({ ex: fn(exIdsFor(k).slice()) }, true, k);
      if (k2) patchDay({ ex: fn2(exIdsFor(k2).slice()) }, true, k2);
      showSave("Změněno jen pro tento týden");
    }
    state.exKey = null; renderToday();
  }
  function bindLifts() {
    const box = $("exList");
    box.addEventListener("input", e => {
      const inp = e.target.closest("input[data-f]"); if (!inp) return;
      const id = inp.closest(".lift").dataset.lift, cur = { ...(((currentDay().lifts) || {})[id] || {}) };
      cur[inp.dataset.f] = num(inp.value);
      patchDay({ lifts: { [id]: cur } });
      const hint = box.querySelector(`[data-hint="${id}"]`); if (hint) hint.innerHTML = liftHint(id, state.key, cur);
    });
    box.addEventListener("click", e => {
      const mt = e.target.closest("[data-mvto]");
      if (mt) { const id = mt.closest("[data-ex]").dataset.ex; state.exOpen = null; exMove(id, { k: state.key, key: state.key }, { k: mt.dataset.mvto, key: mt.dataset.mvto }); return; }
      const m = e.target.closest("[data-menu]");
      if (m) { state.exOpen = state.exOpen === m.dataset.menu ? null : m.dataset.menu; state.exKey = null; renderExList(state.key); return; }
      const sc = e.target.closest("[data-scope]");
      if (sc) { keepExDraft(); state.exScope = sc.dataset.scope; state.exKey = null; renderExList(state.key); return; }
      const mv = e.target.closest("button[data-mv]"); if (!mv) return;
      const k = state.key, act = mv.dataset.mv;
      if (act === "plan") { state.exOpen = null; openPlan("today"); return; }
      const rerender = () => { state.exKey = null; renderExList(k); };
      if (act === "add") { state.exAdd = true; state.exOpen = null; state.exDraft = {}; rerender(); const i = $("adName"); if (i) i.focus(); return; }
      if (act === "addcancel") { state.exAdd = false; state.exDraft = null; rerender(); return; }
      if (act === "addsave") { addExercise(k); return; }
      if (act === "edit") { const id = mv.closest("[data-ex]").dataset.ex; state.exEditId = state.exEditId === id ? null : id; state.exDelArm = null; rerender(); return; }
      if (act === "editcancel") { state.exEditId = null; rerender(); return; }
      if (act === "editsave") { saveExEdit(mv.closest("[data-ex]").dataset.ex); return; }
      if (act === "del") {
        const id = mv.closest("[data-ex]").dataset.ex;
        if (state.exDelArm !== id) { state.exDelArm = id; rerender(); return; }
        state.exDelArm = null; state.exOpen = null; state.exEditId = null;
        const perm = (state.exScope || "week") === "perm";
        editEx(k, l => l.filter(x => x !== id));
        showSave((perm ? "Odebráno natrvalo: " : "Odebráno jen tento týden: ") + EX[id].name);
        return;
      }
      if (mv.dataset.mv === "reset") {
        flushSave();
        if (Array.isArray((state.days[k] || {}).ex)) patchDay({ ex: null }, true, k);
        const pe = { ...(state.settings.planEx || {}) }, dn = planKey(k);
        if (Array.isArray(pe[dn])) { delete pe[dn]; saveSettingsPatch({ planEx: pe }, "Původní cviky vráceny"); } else showSave("Původní cviky vráceny");
        state.exOpen = null; state.exKey = null; renderToday(); return;
      }
      const id = mv.closest("[data-ex]").dataset.ex, dir = mv.dataset.mv === "up" ? -1 : 1;
      editEx(k, l => { const i = l.indexOf(id), j = i + dir; if (i < 0 || j < 0 || j >= l.length) return l; [l[i], l[j]] = [l[j], l[i]]; return l; });
    });
    box.addEventListener("keydown", e => {
      if (e.key !== "Enter") return;
      if (e.target.closest("[data-ad]")) { e.preventDefault(); addExercise(state.key); }
      else if (e.target.closest("[data-ed]")) { e.preventDefault(); saveExEdit(e.target.closest("[data-ex]").dataset.ex); }
    });
    box.addEventListener("change", e => {
      const sel = e.target.closest("select[data-mv]"); if (!sel || !sel.value) return;
      const id = sel.closest("[data-ex]").dataset.ex, to = sel.value;
      state.exOpen = null;
      editEx(state.key, l => l.filter(x => x !== id), to, l => l.includes(id) ? l : l.concat(id));
      showSave(((state.exScope || "week") === "perm" ? "Natrvalo přesunuto na " : "Přesunuto na ") + DAYS_CS[parseKey(to).getDay()]);
    });
  }

  // ---------- cíle s termínem (settings.goals = [{id, type: "weight"|"lift", target, ex, reps, from, to, start}]) ----------
  const goalsAll = () => (state.settings.goals || []).filter(g => g && g.to && g.from);
  const GOALS_CLEAN = 1798388922996;
  function goalsCleanPatch(s) {
    if (s.goalsClean != null || !Object.keys(s).length) return null;
    const made = g => parseInt(String(g.id || "").slice(1), 36) || 0, old = {};
    ["goals", "racePrep", "hmDate", "hmGoal", "hmCourse", "targetWeight"].forEach(x => { if (s[x] != null) old[x] = s[x]; });
    return { goalsClean: 1, goalsOld: old, goals: (s.goals || []).filter(g => g && made(g) > GOALS_CLEAN && made(g) < GOALS_CLEAN * 2), racePrep: null, hmDate: null, hmGoal: null, targetWeight: null };
  }
  function cleanGoals(s) {
    const p = DEMO && !localStorage.getItem("tvt-test-clean") ? null : goalsCleanPatch(s); if (!p) return s;
    store.migrateSettings(goalsCleanPatch).catch(() => {}); return { ...s, ...p };
  }
  // běh: půlmaraton (type "hm", má plán přípravy) nebo jiná vzdálenost (type "run", km)
  const RUN_KM = [[5, "5 km"], [10, "10 km"], [21.0975, "Půlmaraton"], [42.195, "Maraton"]];
  const isRun = g => g.type === "hm" || g.type === "run", runKmOf = g => g.type === "hm" ? HM_KM : g.km, runName = km => (RUN_KM.find(x => x[0] === km) || [0, fmtKg(km) + " km"])[1];
  // opravdu zaběhnuté v rámci cíle: běh ± 3 % vzdálenosti v cílovém čase
  const goalRan = (g, k) => runsBetween(g.from, k < g.to ? k : g.to).some(x => x.l.sec > 0 && x.l.km >= runKmOf(g) * 0.985 && x.l.km <= runKmOf(g) * 1.03 && x.l.sec / x.l.km * runKmOf(g) <= g.target + 1);
  // půlmaraton má jeden zdroj: s postaveným plánem platí plán (hmDate, hmGoal), jinak cíl z Nastavení
  function normRace(s) {
    const tk = todayKey(), list = (s.goals || []).filter(Boolean), g = list.filter(x => x.type === "hm" && x.to >= tk).pop();
    if (s.racePrep && s.racePrep.race === s.hmDate && s.hmDate >= tk) {
      const target = parseDur(s.hmGoal) || s.racePrep.goal;
      return { ...s, goals: g ? list.map(x => x.type === "hm" && x.to >= tk ? { ...x, target, to: s.hmDate } : x) : list.concat({ id: "ghm", type: "hm", target, ex: null, reps: null, from: s.racePrep.from < tk ? s.racePrep.from : tk, to: s.hmDate, start: null }) };
    }
    return g ? { ...s, hmDate: g.to, hmGoal: fmtDur(g.target) } : s;
  }
  const goalLive = k => goalsAll().filter(g => g.from <= k && k <= addDays(g.to, 7)).sort((a, b) => a.to.localeCompare(b.to));
  const goalWeight = k => goalLive(k).find(g => g.type === "weight" && k <= g.to && !goalInfo(g, k).done) || null;
  const fmtDay = k => parseKey(k).toLocaleDateString("cs-CZ", { day: "numeric", month: "numeric" });
  const goalName = g => isRun(g) ? runName(runKmOf(g)) + " pod " + fmtRace(g.target) : g.type === "weight" ? "Váha " + fmtKg(g.target) + " kg" : g.type === "custom" ? (g.name || "Cíl") + (g.target ? " " + fmtKg(g.target) + (g.unit ? " " + g.unit : "") : "") : (LIFTS[g.ex] || g.ex) + " " + fmtKg(g.target) + " kg × " + (g.reps || 1);
  function goalBest(g, k) { // lift: nejlepší série od začátku cíle (jinak poslední před ním)
    const h = liftHistory(g.ex, addDays(k, 1)); if (!h.length) return null;
    const rec = h.filter(x => x.k >= g.from), pool = rec.length ? rec : h.slice(-1);
    return pool.reduce((a, x) => x.e > a.e ? x : a, pool[0]);
  }
  function goalNowVal(g, k) {
    if (isRun(g)) { const f = runFitness(k); return f && f.solid ? predictSec(f.vdot, runKmOf(g)) : null; }
    if (g.type === "custom") return g.target ? (g.cur ?? g.start ?? 0) : null;
    if (g.type === "weight") { const a = avg7(k); if (a != null) return a; const ks = Object.keys(state.days).filter(x => x <= k && state.days[x].weight != null).sort(); return ks.length ? state.days[ks[ks.length - 1]].weight : null; }
    const b = goalBest(g, k); return b ? b.e : null;
  }
  function goalInfo(g, k) {
    if (g.type === "custom" && !g.target) { // splněno / nesplněno
      const left = Math.max(0, daysBetween(k, g.to)), total = Math.max(1, daysBetween(g.from, g.to)), el = Math.max(0, Math.min(total, daysBetween(g.from, k)));
      return { yesno: true, done: !!g.done, pct: g.done ? 1 : 0, st: g.done ? "done" : k > g.to ? "miss" : "open", left, expPct: el / total, behind: 0, need: null };
    }
    const tgt = g.type === "lift" ? e1rm({ w: g.target, r: g.reps || 1 }) : g.target, now = goalNowVal(g, k), start = g.start ?? now;
    const end = g.aim && k < addDays(g.aim, -7) ? g.aim : g.to, total = Math.max(1, daysBetween(g.from, end)), el = Math.max(0, Math.min(total, daysBetween(g.from, k))), left = Math.max(0, daysBetween(k, g.to)), run = Math.max(0, daysBetween(k, end));
    const up = start == null || tgt >= start, exp = start != null ? start + (tgt - start) * el / total : null;
    const hit = now != null && (up ? now >= tgt - 0.05 : now <= tgt + 0.05), done = isRun(g) ? goalRan(g, k) : hit; // běh je splněný, až když je zaběhnutý, do té doby jen odhad
    const pct = hit ? 1 : start != null && now != null && tgt !== start ? Math.max(0, Math.min(1, (now - start) / (tgt - start))) : 0;
    const behind = now != null && exp != null && !hit ? (up ? exp - now : now - exp) : 0, tol = g.type === "weight" ? 0.3 : g.type === "custom" ? Math.abs(tgt - (start || 0)) * 0.1 : tgt * 0.02;
    const st = done ? "done" : k > g.to ? "miss" : now == null ? "none" : behind > tol ? "behind" : "ok";
    return { tgt, now, start, exp, done, pct, st, left, behind, expPct: el / total, need: now != null && run > 0 ? (tgt - now) / (run / 7) : null };
  }
  // kolik kcal na tempo cíle váhy: 1 kg/týden ≈ 1100 kcal denně navíc
  // kolik kcal opravdu obvykle jí (medián 14 dokončených dní, dnešek a návštěvy ne)
  function usualKcal(k) { const a = []; for (let i = 1; i <= 14; i++) { const v = foodDay(addDays(k, -i)).kcal; if (v > 0) a.push(v); } a.sort((x, y) => x - y); return a.length >= 5 ? Math.round((a[(a.length - 1) >> 1] + a[a.length >> 1]) / 2 / 10) * 10 : null; }
  function goalKcal(g, k, gi) {
    if (g.type !== "weight" || gi.done || gi.need == null) return null;
    const s = state.settings, r = rateAt(k);
    if (s.kcalChangedAt && s.kcalChangedAt > addDays(k, -7)) return { wait: s.kcalChangedAt };
    if (r == null) return { noRate: true };
    const d = Math.round(Math.max(-500, Math.min(1000, (gi.need - r) * 1100)) / 50) * 50;
    const u = usualKcal(k); if (u != null && s.kcalTarget - u > 150 && d > -100) return { eats: u, slow: d > 100, r }; // cíl kcal nejí: nezvedat ho, dokud ho nedojídá
    return Math.abs(d) < 100 ? { fine: true, r } : { delta: d, to: s.kcalTarget + d, r };
  }
  const GST = { ok: ["good", "Podle plánu"], behind: ["warn", "Pozadu"], done: ["good", "Splněno"], miss: ["bad", "Nestihl jsi"], none: ["none", "Chybí data"], open: ["none", "Čeká"] };
  const GKIND = { hm: ["Běh", "run"], run: ["Běh", "run"], weight: ["Váha", "weight"], lift: ["Síla", "gym"], custom: ["Vlastní", "fav"] }, GORDER = ["hm", "run", "weight", "lift", "custom"];
  const goalIcon = t => { const s = document.querySelector('#addSheet [data-add="' + GKIND[t][1] + '"] svg'); return s ? s.outerHTML : ""; };
  const goalSort = l => l.slice().sort((a, b) => GORDER.indexOf(a.type) - GORDER.indexOf(b.type) || a.to.localeCompare(b.to));
  const goalDate = k => k.slice(0, 4) === todayKey().slice(0, 4) ? fmtDay(k) : parseKey(k).toLocaleDateString("cs-CZ");
  // jeden cíl = jeden blok: druh, tři čísla (teď / cíl / chybí), čára a co s tím
  function goalRow(g, k, full) {
    const gi = goalInfo(g, k), w = g.type === "weight", sg = v => (v >= 0 ? "+" : "−") + nf1.format(Math.abs(v)), open = !gi.done && k <= g.to;
    let [c, t] = GST[gi.st], sub = "", nums = null; const lines = [];
    if (gi.yesno) {
      sub = g.name;
      lines.push(gi.done ? "Hotovo" + (g.doneAt ? " " + fmtDay(g.doneAt) : "") + ` <button type="button" class="linkbtn" data-gdone="${g.id}">Vrátit</button>` : `<button type="button" class="btn sm" data-gdone="${g.id}">Splněno ✓</button>`);
    } else if (g.type === "custom") {
      const u = g.unit ? " " + esc(g.unit) : ""; sub = g.name;
      nums = [fmtKg(gi.now), fmtKg(gi.tgt) + u, fmtKg(Math.abs(gi.tgt - gi.now))];
      if (open && gi.need != null) lines.push("Potřebuješ " + (gi.need >= 0 ? "+" : "−") + fmtKg(Math.abs(gi.need) >= 10 ? Math.round(Math.abs(gi.need)) : Math.round(Math.abs(gi.need) * 10) / 10) + u + " týdně." + (g.curAt ? " Naposledy zapsáno " + fmtDay(g.curAt) : ""));
      lines.push(`<span class="gcnt"><input type="number" inputmode="decimal" step="any" data-gcin="${g.id}" value="${gi.now}" aria-label="Aktuální stav"><button type="button" class="btn sm" data-gcur="${g.id}">Zapsat stav</button></span>`);
    } else if (isRun(g)) {
      sub = runName(runKmOf(g)); nums = [gi.now != null ? fmtRace(gi.now) : "—", fmtRace(gi.tgt), gi.now != null ? fmtRace(Math.max(0, gi.now - gi.tgt)) : "—"];
      if (g.type === "hm" && racePrep() && open) { const v = raceVerdict(k); c = v.c; t = v.t; lines.push(v.s); }
      else if (open) { if (gi.now == null) lines.push("Čas odhadnu z běhu, který označíš „Na plno“ (aspoň 3 km)."); else if (gi.now <= gi.tgt) lines.push("Podle odhadu na to máš. Teď to udržet."); else if (gi.need != null) lines.push("Potřebuješ zrychlit o " + Math.max(1, Math.round(-gi.need)) + " s týdně."); if (g.type === "hm" && gi.left >= 14) lines.push('Plán ještě nemáš. <button type="button" class="btn sm" data-gprep>Postavit plán</button>'); }
    } else if (w) {
      nums = [gi.now != null ? nf1.format(gi.now) + " kg" : "—", fmtKg(gi.tgt) + " kg", gi.now != null ? nf1.format(Math.abs(gi.tgt - gi.now)) + " kg" : "—"];
      if (gi.now == null) lines.push("Zatím bez vážení. Važ se každé ráno.");
      if (open && gi.need != null) { const r = rateAt(k); lines.push("Potřebuješ " + sg(gi.need) + " kg týdně" + (r != null ? ", teď jedeš " + sg(r) + "." : ".")); }
      const kc = open ? goalKcal(g, k, gi) : null;
      if (kc && kc.delta) lines.push(`<span class="gkc">Na tempo jez ~${nf0.format(kc.to)} kcal denně (${kc.delta > 0 ? "+" : "−"}${nf0.format(Math.abs(kc.delta))}).</span> <button type="button" class="btn sm" data-gkcal="${kc.to}">Nastavit</button>`);
      else if (kc && kc.eats) lines.push(kc.slow ? "Cíl kalorií nezvedej, nejdřív ho dojídej: obvykle jíš ~" + nf0.format(kc.eats) + " z " + nf0.format(state.settings.kcalTarget) + " kcal." : "Přibíráš, jak máš, i když obvykle jíš ~" + nf0.format(kc.eats) + " kcal. Drž to a cíl nezvedej.");
      else if (kc && kc.wait) lines.push("Kalorie jsi upravil " + fmtDay(kc.wait) + " Dej tomu týden, pak přepočítám.");
      else if (kc && kc.noRate) lines.push("Kolik jíst ti řeknu po 2 týdnech vážení.");
      else if (kc && kc.fine && full) lines.push("Kalorie sedí, drž " + nf0.format(state.settings.kcalTarget) + " kcal.");
    } else {
      const b = goalBest(g, k), atR = gi.now != null ? gi.now / (1 + (g.reps || 1) / 30) : null;
      sub = LIFTS[g.ex] || g.ex; nums = [b ? fmtLift(b) : "—", fmtKg(g.target) + " kg × " + (g.reps || 1), b ? fmtKg(Math.max(0, Math.round((g.target - atR) * 2) / 2)) + " kg" : "—"];
      if (!b) lines.push("Zatím žádná zapsaná série.");
      if (open && exIdsFor(k).includes(g.ex) && planOf(k).type === "gym") { const s2 = liftSuggestion(g.ex, k); lines.push("Dnes je na řadě." + (s2 ? " Zkus " + fmtKg(s2.w) + " kg × " + s2.r + "." : "")); }
      else if (gi.st === "behind") lines.push("Každý trénink aspoň +1 opakování.");
    }
    if (gi.st === "done" && !gi.yesno) lines.push(w ? "Drž to. Cíl je udržet průměr." : "Máš to. Nastav si další cíl.");
    if (gi.st === "miss") lines.push("Termín byl " + fmtDay(g.to) + ". Posuň ho nebo dej nový.");
    return `<div class="goal" data-kind="${g.type}"><div class="gtop"><i>${goalIcon(g.type)}</i><b>${GKIND[g.type][0]}${sub ? `<small>${esc(sub)}</small>` : ""}</b><span class="status ${c}">${t}</span></div>
      ${nums ? `<div class="gnum"><div><small>Teď</small><b>${nums[0]}</b></div><div><small>Cíl</small><b>${nums[1]}</b></div><div><small>${gi.done ? "Stav" : "Chybí"}</small><b>${gi.done ? "splněno" : nums[2]}</b></div></div>` : ""}
      ${gi.now == null || gi.yesno ? "" : `<div class="gtrack"><i style="width:${Math.max(gi.pct * 100, 2).toFixed(1)}%"></i></div>`}
      ${lines.map(x => `<p class="gsub">${x}</p>`).join("")}
      <div class="gfoot"><span>do ${goalDate(g.to)}${open ? " · ještě " + gi.left + " " + dni(gi.left) : ""}</span><span>${g.type === "hm" && racePrep() ? `<button type="button" class="linkbtn" data-gprep>Plán</button>` : ""}<button type="button" class="linkbtn" data-gedit="${g.id}">Upravit</button></span></div></div>`;
  }
  const GNONE = `<div class="gnone"><p>Zatím žádný cíl.</p><button type="button" class="btn sm" data-gadd>Přidat cíl</button></div>`;
  function renderGoals() {
    const tk = todayKey(), k = state.key, live = goalLive(tk);
    const wk = wgList(mondayOf(tk));
    $("goalCard").hidden = k !== tk;
    if (k !== tk) { $("goalToday").innerHTML = ""; return; }
    $("goalToday").innerHTML = (wk.length ? `<p class="gsec">Tento týden</p>${wkHtml(mondayOf(tk), true)}` : "") + (live.length ? (wk.length ? `<p class="gsec">S termínem</p>` : "") + goalSort(live).map(g => goalRow(g, tk)).join("") : GNONE);
  }
  function renderGoalsOv() {
    const tk = todayKey(), live = goalLive(tk);
    $("goalOvList").innerHTML = (live.length ? goalSort(live).map(g => goalRow(g, tk, true)).join("") : GNONE);
  }
  function renderGoalSettings() {
    const type = state.gsType || "weight", all = goalsAll().slice().sort((a, b) => b.to.localeCompare(a.to)), hm = type === "run";
    $("gsForm").hidden = !state.gsOpen; $("gsList").hidden = !!state.gsOpen;
    $("gsFormT").innerHTML = goalIcon(type) + "<b>" + { run: "Běh", weight: "Váha", lift: "Síla: cvik", custom: "Vlastní cíl" }[type] + "</b>";
    $("gsFromWrap").hidden = hm; $("gsRunWrap").hidden = !hm; $("gsKmWrap").hidden = !hm || state.gsKm !== 0; $("gsCourseWrap").hidden = !hm || state.gsKm !== HM_KM; $("gsHint").hidden = !hm;
    document.querySelectorAll("#gsDist button").forEach(b => b.setAttribute("aria-pressed", Number(b.dataset.km) === state.gsKm));
    if (hm) $("gsHint").textContent = state.gsKm === HM_KM ? (racePrep() && state.gsEdit ? "Plán k závodu se upraví sám." : "Po uložení ti trenér rovnou postaví plán po týdnech. Nahradí běhy, které máš naplánované dopředu.") : "Uvidíš odhad času a kolik chybí. Plán po týdnech umí trenér zatím jen na půlmaraton.";
    $("gsToL").textContent = hm ? "Den závodu" : "Do kdy";
    $("gsExWrap").hidden = type !== "lift"; $("gsRepsWrap").hidden = type !== "lift"; $("gsCustWrap").hidden = type !== "custom"; $("gsStartWrap").hidden = type !== "custom" || !!state.gsEdit; $("gsUnitWrap").hidden = type !== "custom";
    $("gsTargetL").textContent = type === "custom" ? "Cílové číslo (nepovinné)" : hm ? "Cílový čas" : type === "weight" ? "Cílová váha" : "Cílová váha na čince"; $("gsTargetU").hidden = type === "custom" || hm;
    $("gsTarget").type = hm ? "text" : "number"; $("gsTarget").placeholder = !hm ? "" : state.gsKm === 5 ? "25.00" : state.gsKm === 10 ? "52.00" : state.gsKm === 0 ? "čas" : state.gsKm > 40 ? "3.59.00" : "1.55.00";
    if (!$("gsEx").options.length) $("gsEx").innerHTML = Object.keys(LIFTS).sort((a, b) => (MAIN_LIFTS.includes(b) - MAIN_LIFTS.includes(a)) || LIFTS[a].localeCompare(LIFTS[b], "cs")).map(id => `<option value="${esc(id)}">${esc(LIFTS[id])}</option>`).join("");
    if (!$("gsFrom").value) $("gsFrom").value = todayKey();
    renderGoalTip();
    $("gsSave").textContent = state.gsEdit ? "Uložit změny" : "Přidat cíl"; $("gsCancel").hidden = false;
    $("gsList").innerHTML = ["run", "weight", "lift", "custom"].map(t => { const list = all.filter(g => (isRun(g) ? "run" : g.type) === t);
      return `<div class="gsg"><div class="gsgh">${goalIcon(t)}<b>${GKIND[t][0]}</b><button type="button" class="linkbtn" data-gsadd="${t}">+ Přidat</button></div>${list.length ? `<ul class="chlist">${list.map(g => `<li><span>${esc(t === "run" ? runName(runKmOf(g)) + " za " + fmtRace(g.target) : goalName(g))}<small>do ${goalDate(g.to)}</small></span><button type="button" class="linkbtn" data-gsed="${g.id}">Upravit</button><button type="button" class="linkbtn del${state.gsArm === g.id ? " armed" : ""}" data-gsdel="${g.id}">${state.gsArm === g.id ? (g.type === "hm" && racePrep() ? "Smazat i plán?" : "Opravdu smazat?") : "Smazat"}</button></li>`).join("")}</ul>` : `<p class="hint">Žádný cíl.</p>`}</div>`; }).join("");
  }
  // realistické datum pro cíl váhy: 0,35 kg/týden nahoru, 0,5 dolů, termín o 2 týdny později = rezerva
  function weightDate(target) {
    const now = goalNowVal({ type: "weight" }, todayKey()); if (!target || now == null || Math.abs(target - now) < 0.3) return null;
    const rate = target > now ? 0.35 : 0.5, aim = addDays(todayKey(), Math.ceil(Math.abs(target - now) / rate) * 7);
    return { now, rate, aim, to: addDays(aim, 14) };
  }
  const gsKmNow = () => state.gsKm || num($("gsKm").value) || null;
  function renderGoalTip() {
    if (state.gsType === "run") { const km = gsKmNow(), v = $("gsTarget").value, s = parseRace(v, km); $("gsTip").hidden = !v; $("gsTip").innerHTML = v ? `<span>${s ? `Beru jako <b>${fmtRace(s)}</b>, tempo ${fmtPace(s / km)}.` : km ? "Tomu času zatím nerozumím. Napiš třeba " + ($("gsTarget").placeholder.replace("čas", "45.30")) + "." : "Napiš nejdřív, kolik km."}</span>` : ""; return; }
    const w = (state.gsType || "weight") === "weight" ? weightDate(num($("gsTarget").value)) : null; $("gsTip").hidden = !w; if (!w) return;
    $("gsTip").innerHTML = `<span>Teď Ø ${nf1.format(w.now)} kg. Zdravým tempem ${String(w.rate).replace(".", ",")} kg týdně tam budeš <b>${parseKey(w.aim).toLocaleDateString("cs-CZ")}</b>. Termín s rezervou 2 týdny: <b>${parseKey(w.to).toLocaleDateString("cs-CZ")}</b>.</span><button type="button" class="btn sm" id="gsTipUse">Použít</button>`;
  }
  let openGoals = () => {}; // (id cíle | null, typ nového cíle)
  const NORACE = { racePrep: null, hmDate: null, hmGoal: null };
  function bindGoals() {
    $("gsTarget").addEventListener("input", () => { $("gsMsg").textContent = ""; renderGoalTip(); });
    $("gsTip").addEventListener("click", e => { if (!e.target.closest("#gsTipUse")) return; const w = weightDate(num($("gsTarget").value)); if (w) { $("gsFrom").value = todayKey(); $("gsTo").value = w.to; } });
    $("gsKm").addEventListener("input", renderGoalTip);
    $("gsDist").addEventListener("click", e => { const b = e.target.closest("[data-km]"); if (!b) return; state.gsKm = Number(b.dataset.km); $("gsMsg").textContent = ""; renderGoalSettings(); });
    $("gsTarget").addEventListener("change", () => { if (state.gsType !== "run") return; const s = parseRace($("gsTarget").value, gsKmNow()); if (s) $("gsTarget").value = fmtRace(s); });
    const reset = () => { state.gsEdit = null; state.gsOpen = false; state.gsKm = HM_KM; $("gsKm").value = ""; $("gsCourse").value = state.settings.hmCourse || ""; $("gsName").value = ""; $("gsUnit").value = ""; $("gsStart").value = ""; $("gsTarget").value = ""; $("gsReps").value = ""; $("gsTo").value = ""; $("gsFrom").value = todayKey(); $("gsMsg").textContent = ""; };
    $("gsCancel").onclick = () => { reset(); renderGoalSettings(); };
    $("gsSave").onclick = () => {
      const run = state.gsType === "run", km = run ? gsKmNow() : null, type = run ? (km === HM_KM ? "hm" : "run") : state.gsType || "weight", target = run ? parseRace($("gsTarget").value, km) : num($("gsTarget").value), reps = type === "lift" ? Math.round(num($("gsReps").value) || 0) : null;
      const from = (run && !state.gsEdit ? todayKey() : $("gsFrom").value) || todayKey(), to = $("gsTo").value, ex = type === "lift" ? $("gsEx").value : null;
      const name = $("gsName").value.trim().slice(0, 60), unit = $("gsUnit").value.trim().slice(0, 20);
      if (type === "custom" && !name) { $("gsMsg").textContent = "Napiš, co je cíl."; return; }
      if (run && (!km || km < 1 || km > 200)) { $("gsMsg").textContent = "Vyplň, kolik km."; return; }
      if (type !== "custom" && (!target || target <= 0)) { $("gsMsg").textContent = run ? "Vyplň cílový čas, třeba " + $("gsTarget").placeholder.replace("čas", "45.30") + "." : "Vyplň cílovou váhu."; return; }
      if (type === "lift" && (!reps || reps < 1 || reps > 30)) { $("gsMsg").textContent = "Vyplň opakování (1–30)."; return; }
      if (!to || to <= from) { $("gsMsg").textContent = run ? (to ? "Den musí být až po dnešku." : "Vyplň den závodu.") : "Termín musí být po začátku."; return; }
      const old = goalsAll().find(g => g.id === state.gsEdit), prep = racePrep(), soon = to < addDays(todayKey(), 14);
      if (type === "hm" && goalsAll().some(g => g.type === "hm" && g.id !== state.gsEdit && g.to >= todayKey())) { $("gsMsg").textContent = "Půlmaraton už mezi cíli máš. Uprav ho, nebo ho nejdřív smaž."; return; }
      const g = { id: old ? old.id : "g" + Date.now().toString(36), type, target: target && target > 0 ? target : null, ex, reps, from, to, start: null, ...(type === "run" ? { km } : {}) };
      if (type === "custom") { Object.assign(g, { name, unit, cur: old && old.type === "custom" ? old.cur ?? null : null, curAt: old ? old.curAt || null : null, done: old ? !!old.done : false, doneAt: old ? old.doneAt || null : null }); g.start = old && old.type === "custom" ? old.start ?? 0 : num($("gsStart").value) ?? 0; if (g.cur == null) g.cur = g.start; }
      else g.start = old && old.type === type && old.ex === ex && (old.km || null) === (type === "run" ? km : null) && old.from === from && old.start != null ? old.start : goalNowVal(g, from) ?? goalNowVal(g, todayKey());
      if (type === "weight") { const w = weightDate(target); if (w && w.to === to) g.aim = w.aim; else if (old && old.aim && old.to === to && old.target === target) g.aim = old.aim; }
      const list = goalsAll().filter(x => x.id !== g.id).concat(g);
      const course = $("gsCourse").value.trim().slice(0, 300), race = type === "hm" ? { hmDate: to, hmGoal: fmtDur(target), hmCourse: course, racePrep: prep && !soon ? { ...prep, race: to, goal: target } : null } : old && old.type === "hm" ? NORACE : {};
      reset(); saveSettingsPatch({ goals: list, ...race }, old ? "Cíl upraven ✓" : "Cíl nastaven ✓ Uvidíš ho na Dnes.");
      if (type === "hm" && !prep && !soon) buildRacePrep(to, target, course);
    };
    const editGoal = id => { const g = goalsAll().find(x => x.id === id); if (!g) return; reset(); state.gsEdit = g.id; state.gsType = isRun(g) ? "run" : g.type; if (isRun(g)) { state.gsKm = RUN_KM.some(x => x[0] === runKmOf(g)) ? runKmOf(g) : 0; if (!state.gsKm) $("gsKm").value = g.km; } state.gsOpen = true; renderGoalSettings(); if (g.ex) $("gsEx").value = g.ex; $("gsTarget").value = isRun(g) ? fmtRace(g.target) : g.target ?? ""; $("gsName").value = g.name || ""; $("gsUnit").value = g.unit || ""; $("gsStart").value = g.start ?? ""; $("gsReps").value = g.reps || ""; $("gsFrom").value = g.from; $("gsTo").value = g.to; renderGoalTip(); };
    openGoals = (id, add) => { show("settings"); const d = $("goalSet"); d.open = true; reset(); renderGoalSettings(); if (id) editGoal(id); else if (add) { state.gsType = add; state.gsOpen = true; renderGoalSettings(); } setTimeout(() => d.scrollIntoView({ block: "start", behavior: "smooth" }), 50); };
    $("goalSet").addEventListener("click", e => {
      const ad = e.target.closest("[data-gsadd]"); if (ad) { reset(); state.gsType = ad.dataset.gsadd; state.gsOpen = true; renderGoalSettings(); $("gsMsg").textContent = ""; return; }
      const ed = e.target.closest("[data-gsed]");
      if (ed) { editGoal(ed.dataset.gsed); return; }
      const dl = e.target.closest("[data-gsdel]"); if (!dl) return;
      if (state.gsArm !== dl.dataset.gsdel) { state.gsArm = dl.dataset.gsdel; renderGoalSettings(); return; }
      state.gsArm = null; if (state.gsEdit === dl.dataset.gsdel) reset(); const gone = goalsAll().find(g => g.id === dl.dataset.gsdel); saveSettingsPatch({ goals: goalsAll().filter(g => g !== gone), ...(gone && gone.type === "hm" && gone.to >= todayKey() ? NORACE : {}) }, "Cíl smazán");
    });
    const upd = (id, f, msg) => saveSettingsPatch({ goals: goalsAll().map(g => g.id === id ? { ...g, ...f(g) } : g) }, msg);
    const kcalBtn = e => {
      if (e.target.closest("[data-gadd]")) { openGoals(); return; }
      const ge = e.target.closest("[data-gedit]"); if (ge) { openGoals(ge.dataset.gedit); return; }
      if (e.target.closest("[data-gprep]")) { show("coach"); setTimeout(() => $("tcPrep").scrollIntoView({ block: "start" }), 50); return; }
      const dn = e.target.closest("[data-gdone]"); if (dn) { upd(dn.dataset.gdone, g => ({ done: !g.done, doneAt: g.done ? null : todayKey() }), "Uloženo ✓"); return; }
      const cu = e.target.closest("[data-gcur]"); if (cu) { const inp = cu.parentElement.querySelector("[data-gcin]"), v = num(inp && inp.value); if (v == null) return; upd(cu.dataset.gcur, () => ({ cur: v, curAt: todayKey() }), "Stav zapsán ✓"); return; }
      const b = e.target.closest("[data-gkcal]"); if (!b) return; const v = Number(b.dataset.gkcal); saveSettingsPatch({ kcalTarget: v, kcalChangedAt: todayKey() }, "Cíl kalorií: " + nf0.format(v) + " kcal ✓"); };
    $("goalCard").addEventListener("click", kcalBtn); $("goalOv").addEventListener("click", kcalBtn); $("tcPrep").addEventListener("click", kcalBtn);
    $("goalCard").addEventListener("click", e => { const b = e.target.closest("[data-wgdone]"); if (b) wgToggle(mondayOf(todayKey()), Number(b.dataset.wgdone)); });
    $("goalOvSet").onclick = () => openGoals();
  }

  // ---------- energie 1–5 ----------
  const ENERGY = ["", "Vyčerpaný", "Unavený", "OK", "Dobrý", "Nabitý"];
  function renderEnergy(d) {
    const v = d.energy || 0;
    $("energyBox").innerHTML = [1, 2, 3, 4, 5].map(n => `<button type="button" class="en${v === n ? " on" : ""}" data-e="${n}" aria-pressed="${v === n}" title="${ENERGY[n]}">${n}</button>`).join("");
    $("energyTxt").textContent = v ? ENERGY[v] : "Jak se dnes cítíš?";
  }

  // ---------- běhy na týden ----------
  // celé názvy dnů stačí samy, zkratky (Po, Čt…) jen s oddělovačem („Po:“, „Po –“, „Po 10. 11.“), ať „Po rozklusu…“ není pondělí
  const DAY_RE = /^[\s*#>\-•_]*(?:\*\*|__)?\s*(?:(pondělí|pondeli|úterý|utery|středa|streda|čtvrtek|ctvrtek|pátek|patek|sobota|neděle|nedele)(?![\p{L}])|(po|út|ut|st|čt|ct|pá|pa|so|ne)(?=\s*(?:[:\-–—).]|$|\d{1,2}\.\s*\d{1,2}\.)))/iu;
  const DAY_NUM = { po: 1, pondělí: 1, pondeli: 1, út: 2, ut: 2, úterý: 2, utery: 2, st: 3, středa: 3, streda: 3, čt: 4, ct: 4, čtvrtek: 4, ctvrtek: 4, pá: 5, pa: 5, pátek: 5, patek: 5, so: 6, sobota: 6, ne: 0, neděle: 0, nedele: 0 };
  function parseWeekPlan(text) {
    const out = {}; let cur = null;
    String(text).split(/\r?\n/).forEach(line => {
      const m = line.match(DAY_RE);
      if (m) {
        cur = DAY_NUM[(m[1] || m[2]).toLowerCase()];
        const rest = line.slice(m[0].length).replace(/^[\s.]*(\(?\d{1,2}\.\s*\d{1,2}\.(\s*\d{2,4})?\)?)?[\s*_:\-–—).]*/, "").replace(/\*\*/g, "").trim();
        out[cur] = out[cur] || []; if (rest) out[cur].push(rest);
      }
      else if (cur != null && line.trim()) out[cur].push(line.trim().replace(/\*\*/g, ""));
    });
    const res = {}; Object.keys(out).forEach(k => { const t = out[k].join("\n").trim(); if (t) res[k] = t; });
    return res;
  }
  const weekOf = k => mondayOf(k);
  const runKeys = mon => RUN_DAYS.map(wd => { const ks = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(mon, i)); return ks.find(k => planKey(k) === wd) || addDays(mon, (wd + 6) % 7); });
  function openWeekBox(mon) {
    state.weekMon = mon || weekOf(state.key);
    const [a, b] = [state.weekMon, addDays(state.weekMon, 6)];
    $("wbTitle").textContent = "Běhy na týden " + fmtShort(a) + " – " + fmtShort(b);
    $("wbText").value = ""; $("wbPreview").hidden = true; $("wbStep1").hidden = false; $("wbMsg").textContent = ""; $("wbReportMsg").textContent = ""; $("wbCoachMsg").textContent = state.settings.runProfile ? "" : "Tip: bez profilu běžce (Nastavení) bude trenér opatrný.";
    if (state.view !== "plan") { state.pvFrom = state.view; state.pvSel = null; state.pvMon = state.weekMon; show("plan"); }
    else if (state.pvMon !== state.weekMon) { state.pvMon = state.weekMon; renderPlan(); }
    $("weekBox").hidden = false; $("weekBox").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function renderBanners() {
    const tk = todayKey(), mon = weekOf(state.key), d = parseKey(tk);
    void mon;
    const noGoal = !wgList(mondayOf(tk)).length;
    $("sumBanner").hidden = !(state.key === tk && ((d.getDay() === 0 && new Date().getHours() >= 17) || (d.getDay() === 1 && noGoal)));
  }
  function bindWeekBox() {
    $("weekLink").onclick = () => { if (runTextOf(state.key)) openPlan("today"); else openWeekBox(weekOf(state.key)); };
    $("wbCancel").onclick = $("wbCancel2").onclick = () => { $("weekBox").hidden = true; renderBanners(); };
    $("wbSplit").onclick = () => {
      const t = $("wbText").value.trim(); if (!t) { $("wbText").focus(); return; }
      const parsed = parseWeekPlan(t);
      const keys = runKeys(state.weekMon);
      const found = RUN_DAYS.filter(wd => parsed[wd]).length;
      RUN_DAYS.forEach((wd, i) => {
        $("wb-" + wd).value = parsed[wd] || (runTextOf(keys[i]) || "");
        { const dn = DAYS_CS[parseKey(keys[i]).getDay()]; $("wbl-" + wd).textContent = dn[0].toUpperCase() + dn.slice(1) + " " + fmtShort(keys[i]) + " · " + PLAN[wd].label; }
      });
      const other = Object.keys(parsed).map(Number).filter(wd => !RUN_DAYS.includes(wd));
      $("wbMsg").textContent = !found && !other.length ? "Nenašel jsem dny (Po/Čt/So). Celý text jsem dal k pondělí – rozděl ho prosím ručně."
        : other.length ? "Pozor: plán obsahuje i jiné dny (" + other.map(w => DAYS_SHORT[w]).join(", ") + "). Ty se neuloží – případně je přesuň do polí." : "Zkontroluj rozdělení a ulož.";
      if (!found && !other.length) $("wb-1").value = t;
      const warn = planChecks(keys.map((k, i) => ({ key: k, km: null, text: $("wb-" + RUN_DAYS[i]).value })));
      if (warn.length) $("wbMsg").innerHTML = esc($("wbMsg").textContent) + checksHtml(warn);
      $("wbStep1").hidden = true; $("wbPreview").hidden = false;
    };
    $("wbSave").onclick = () => {
      const keys = runKeys(state.weekMon);
      RUN_DAYS.forEach((wd, i) => { const v = $("wb-" + wd).value.trim(); patchDay({ run: v || null }, true, keys[i]); });
      $("weekBox").hidden = true; state.formKey = null; renderCurrent(); showSave("Běhy rozložené do dní ✓");
    };
    $("sumBannerBtn").onclick = () => { state.rvWeek = null; show("review"); };
  }

  // ---------- běžecký trenér: návrh týdne, zápis běhu, rozbor, dotaz (Gemini přes ai.js; v demu demoAI) ----------
  const FEEL = ["", "Lehké", "Pohoda", "Akorát", "Těžké", "Na doraz"];
  // čas jde psát i s tečkou, čárkou nebo mezerou: 45.30 = 45:30, 1.55.00 = 1:55:00; jedna číslice za tečkou = desetiny minuty (45,5)
  const parseDur = t => {
    const s = String(t || "").trim().replace(/[.,;:\s]+$/, "").replace(/\s*[.,;:\s]\s*(?=\d{2}(?!\d))/g, ":"), m = s.match(/^(?:(\d{1,2}):)?(\d{1,3}):(\d{2})$/);
    if (!m) { const x = Number(s.replace(",", ".")); return isFinite(x) && x > 0 ? Math.round(x * 60) : null; }
    return (Number(m[1] || 0) * 3600) + Number(m[2]) * 60 + Number(m[3]);
  };
  // cílový čas na danou vzdálenost: 1:55, 1.55.00, 1 55, 155, 15500, 115 (minut), u 5 km 25.00 i 25 → sekundy; víc možností = ta s rozumným tempem
  const parseRace = (t, km = HM_KM) => {
    const p = String(t || "").match(/\d+/g), c = []; if (!p || !km) return null;
    const add = (h, m, s) => { h = Number(h); m = Number(m); s = Number(s); if (s < 60 && (!h || m < 60)) c.push(h * 3600 + m * 60 + s); };
    if (p.length === 3) add(p[0], p[1], p[2]);
    else if (p.length === 2) { add(p[0], p[1], 0); add(0, p[0], p[1]); }
    else if (p.length === 1) { const d = p[0], x = d.slice(0, -2), y = d.slice(-2); if (d.length <= 3) add(0, d, 0); if (d.length === 3 || d.length === 4) { add(x, y, 0); add(0, x, y); } if (d.length > 4) add(d.slice(0, -4), d.slice(-4, -2), y); }
    const ok = c.filter(s => s / km >= 150 && s / km <= 720); return ok.length ? ok.reduce((a, s) => Math.abs(s / km - 300) < Math.abs(a / km - 300) ? s : a) : null;
  };
  // „1.32“ u 16 km = 1:32 h, ne minuta a půl
  const fixDur = (sec, km) => sec && km && sec / km < 120 && sec * 60 / km < 900 ? sec * 60 : sec;
  const fmtDur = sec => { if (!sec) return ""; const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(s).padStart(2, "0"); };
  const paceOf = l => l && l.km > 0 && l.sec > 0 ? l.sec / l.km : null;
  const fmtPace = sp => { if (!sp) return ""; const t = Math.round(sp); return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0") + "/km"; };
  const coachAI = () => DEMO ? demoAI : window.TVT_AI;
  function coachErrText(e) {
    const m = String((e && (e.message || e.code)) || e);
    if (!coachAI() || !coachAI().runPlan) return "Trenér se ještě načítá. Zkus to za chvíli.";
    if (/app.?check|attestation|unauthenticated|401/i.test(m)) return "AI blokuje ochrana App Check. Zkus to později.";
    if (/high demand|overloaded|unavailable|try again later|\[50[0-4]/i.test(m)) return "Gemini je teď přetížený. Zkus to za pár minut.";
    if (/quota|\[429|resource.?exhausted|rate.?limit/i.test(m)) return "Denní limit AI je vyčerpaný. Zítra to pojede.";
    if (/network|failed to fetch|offline/i.test(m) || !navigator.onLine) return "Chybí internet.";
    if (/JSON|Unexpected token/i.test(m)) return "Trenér vrátil nečitelnou odpověď. Zkus to znovu.";
    return "Nepovedlo se: " + m.slice(0, 140);
  }
  function runLogOut(l) {
    if (!l || !(l.km || l.sec || l.hr || l.feel || l.note)) return null;
    return { km: l.km || null, cas: fmtDur(l.sec) || null, tempo: fmtPace(paceOf(l)) || null, tep: l.hr || null, pocit: FEEL[l.feel] || null, poznamka: l.note || null, z_hodinek: l.extra || null };
  }
  // kontext pro trenéra: profil + běhy 8 týdnů + regenerace 7 dní + gym dny
  function coachCtx(extra) {
    const tk = todayKey(), s = state.settings, runs = [], weeks = {};
    const prep = racePrep(), vr = prep ? raceVerdict(tk) : null, pn = painState(tk);
    for (let i = Math.max(56, prep ? Math.min(140, daysBetween(prep.from, tk) + 28) : 0); i >= -PLAN_AHEAD_DAYS; i--) {
      const k = addDays(tk, -i), d = state.days[k] || {}, p = planOf(k), res = runLogOut(d.runLog);
      const mres = runLogOut(mrunOf(k));
      if (mres) runs.push({ datum: k, den: DAYS_SHORT[parseKey(k).getDay()], role: "ranní lehký běh (návyk, navíc k plánu)", vysledek: mres });
      const rt = d.run || (i <= 0 ? runTextOf(k) : null);
      if (p.type === "run" && rt || res) runs.push({ datum: k, den: DAYS_SHORT[parseKey(k).getDay()], role: p.type === "run" ? p.label : "navíc", plan: rt ? rt.slice(0, 400) : null, vysledek: res, bolest: res && painOf(d.runLog) ? (painOf(d.runLog) === 2 ? "silná" : "mírná") : undefined, odbehnuto: !!d.training && p.type === "run" });
      if (i >= 0 && !mres && (d.habits || {}).rannibeh) runs.push({ datum: k, den: DAYS_SHORT[parseKey(k).getDay()], role: "ranní lehký běh (odškrtnutý, bez zápisu)" });
    }
    const recovery = [];
    for (let i = 6; i >= 0; i--) { const k = addDays(tk, -i), d = state.days[k] || {}, h = sleepHours(d.bed, d.wake), p = planOf(k); recovery.push({ datum: k, spanek_h: h != null ? Math.round(h * 10) / 10 : null, usnul: d.bed || null, energie: d.energy || null, trenink: (p.type === "gym" ? "gym " : "běh ") + p.label + (d.training ? " (splněno)" : "") }); }
    const gym = []; for (let i = -3; i <= PLAN_AHEAD_DAYS; i++) { const k = addDays(tk, i), p = planOf(k); if (p.type === "gym") gym.push({ datum: k, den: DAYS_SHORT[parseKey(k).getDay()], co: p.label }); }
    const r = readiness(tk);
    for (let i = 7; i >= 0; i--) { const m = addDays(mondayOf(tk), -7 * i), w = runWeekKm(m); if (w.n) weeks[m] = { km_celkem: w.km, z_toho_ranni_km: w.mkm, behu: w.n }; }
    return { profile: s.runProfile || "", data: { dnes: tk, fakta_z_minulosti: s.runFacts ? { ...s.runFacts, records: (s.runFacts.records || []).map(r => ({ km: r.km, cas: fmtDur(r.sec), datum: r.date })) } : null, den_zavodu: s.hmDate || null, cil_cas: s.hmDate ? fmtRace(hmGoalSec()) : null, trenujeme_na_cas: s.hmDate ? fmtRace(raceTargetSec()) + " (o 2 % rychleji než cíl = rezerva)" : null, priprava: prep ? { od: prep.from, stav: vr.t + ". " + vr.s, splneno_km_proc: vr.kept, behu: vr.n + "/" + vr.of, tydny_plan_vs_skutecnost: prep.base.filter(b => b.mon < mondayOf(tk)).map(b => ({ tyden: b.mon, plan_km: b.km, skutecne_km: runWeekKm(b.mon, null, false).km })) } : "plán k závodu zatím není založený", bolest_ted: pn ? { od: pn.k, stupen: pn.lvl === 2 ? "silná: stop běhu" : "mírná: kratší a lehké běhy" } : "žádná hlášená", trat_zavodu: s.hmCourse || null, plan_do_zavodu: (rp => rp ? rp.map(w => ({ tyden_od: w.mon, faze: PHASES[w.phase].name, typ: w.type, kontrolni_beh: w.test || undefined, km_hlavni_behy: w.km, nejdelsi_beh_km: w.long, poznamka: w.type === "závod" ? "km bez závodu" : undefined })) : null)(racePlan(tk)), vaha: lastWeight(), pripravenost_dnes: r ? r.score + "/100 – " + r.why : null, faze_pripravy: (ph => ph ? { faze: ph.name, do_zavodu_dni: ph.days, cil_behu: ph.goal, gym: ph.gym, kvalitnich_behu_tydne_max: ph.q ?? 1 } : null)(racePhase(tk)), pauzy: pausesAll().filter(p => !p.to || p.to >= addDays(tk, -60)).map(p => ({ typ: PAUSE_NAME[p.type], od: p.from, do: p.to || "trvá", ...(p.type === "visit" ? { jidlo_odhadem: Object.keys(state.days).filter(x => x >= p.from && x <= p.to && state.days[x].visitFood).map(x => x + " " + VISIT_FOOD[state.days[x].visitFood]).join(", ") || undefined } : {}) })), beh_km_po_tydnech: weeks, ranni_behy: "Ranní běhy (návyk) jsou od 7. 12. 2026 zrušené. Starší zapsané ranní běhy jsou v historii ", stav: coachState(tk), pamet_trenera: coachData().mem.map(m => m.t), pouceni_z_vysledku: runLessons(tk), behy_po_mesicich: runMonths(tk), denik_rad: coachData().log.slice(-15).map(l => ({ datum: l.day, rada: l.text, dodrzel: l.followed == null ? "nevím" : l.followed ? "ano" : "ne", jak_to_dopadlo: advResult(l) || undefined })), behy: runs, regenerace: recovery, gym_dny: gym, ...extra } };
  }
  // návrh týdne → náhled v okně „Běhy na týden“ → Rozložit do dní
  async function coachPlanWeek() {
    const ai = coachAI(); if (!ai || !ai.runPlan) { $("wbCoachMsg").textContent = coachErrText(); return; }
    const mon = state.weekMon, keys = runKeys(mon);
    const week = keys.map((k, i) => ({ zaklad_z_appky: sessTxt(sessionFor(k)) || undefined, datum: k, den: DAYS_CS[parseKey(k).getDay()], role: PLAN[RUN_DAYS[i]].label + (PLAN[RUN_DAYS[i]].optional ? " (volitelný, lehký)" : "") }));
    const gymWeek = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(mon, i)).filter(k => planOf(k).type === "gym").map(k => ({ datum: k, den: DAYS_CS[parseKey(k).getDay()], co: planOf(k).label }));
    $("wbCoach").disabled = true; $("wbCoachMsg").textContent = "Trenér plánuje týden…";
    try {
      const res = await ai.runPlan(coachCtx({ planovany_tyden: { od: mon, do: addDays(mon, 6), bezecke_dny: week, gym_v_tydnu: gymWeek } }));
      const byKey = {}; res.days.forEach(d => { byKey[d.key] = d; });
      let n = 0;
      RUN_DAYS.forEach((wd, i) => {
        const d = byKey[keys[i]];
        $("wb-" + wd).value = d ? (d.title + (d.km ? " · " + nf1.format(d.km) + " km" : "") + "\n" + d.text).trim() : (runTextOf(keys[i]) || "");
        if (d) n++;
        const dn = DAYS_CS[parseKey(keys[i]).getDay()]; $("wbl-" + wd).textContent = dn[0].toUpperCase() + dn.slice(1) + " " + fmtShort(keys[i]) + " · " + PLAN[wd].label;
      });
      const kmSum = res.days.reduce((a, d) => a + (d.km || 0), 0);
      const warn = planChecks(keys.map(k => ({ key: k, km: byKey[k] ? byKey[k].km : null, text: byKey[k] ? byKey[k].title + "\n" + byKey[k].text : runTextOf(k) })));
      $("wbMsg").innerHTML = `<b>Trenér:</b> ${esc(res.intro)}${kmSum ? " <b>Celkem " + nf1.format(kmSum) + " km.</b>" : ""}${res.tip ? "<br>" + esc(res.tip) : ""}${n < keys.length ? "<br>Některé dny trenér nevyplnil, doplň je ručně." : ""}${checksHtml(warn)}<small>Uprav, co chceš, a klepni na Rozložit do dní.</small>`;
      $("wbCoachMsg").textContent = ""; $("wbStep1").hidden = true; $("wbPreview").hidden = false;
    } catch (e) { $("wbCoachMsg").textContent = coachErrText(e); }
    finally { $("wbCoach").disabled = false; }
  }
  // „Dnes nestíhám“: zkrátit, přesunout, nebo vynechat; stav se dá vrátit (day.runCut)
  function busyMove(k) { // kam přesunout: jiný běžecký den tohoto týdne, jinak prohodit se zítřkem
    const end = addDays(mondayOf(k), 6), free = x => !runOf(x) && !pauseOf(x);
    for (let x = addDays(k, 1); x <= end; x = addDays(x, 1)) if (planOf(x).type === "run" && planOf(x).optional && free(x)) return { x, how: "run", t: "Dát na " + DAYS_CS[parseKey(x).getDay()] };
    const x = addDays(k, 1); return x <= end && planOf(x).type === "gym" && !(state.days[x] || {}).training && free(x) ? { x, how: "swap", t: "Prohodit se zítřkem (dnes " + planOf(x).label + ")" } : null;
  }
  function renderBusy(k, rt) {
    const box = $("busyBox"), d = state.days[k] || {}, c = d.runCut, show = k === todayKey() && !runOf(k) && !pauseOf(k) && (c || planOf(k).type === "run" && rt);
    box.hidden = !show; if (!show) { state.busyOpen = false; return; }
    if (c) { box.innerHTML = `<p class="hint" style="margin:0">${c.how === "short" ? "Zkráceno. I 20 minut se počítá." : c.how === "skip" ? "Vynecháno. Nenaháněj ho, další týden se podle toho přepočítá." : "Přesunuto na " + DAYS_CS[parseKey(c.x).getDay()] + "."} <button type="button" class="linkbtn" data-busy="undo">Vrátit</button></p>`; return; }
    const m = busyMove(k);
    box.innerHTML = state.busyOpen ? `<div class="busyopt"><button type="button" class="btn" data-busy="short">Jen 20 minut</button>${m ? `<button type="button" class="btn ghost" data-busy="move">${esc(m.t)}</button>` : ""}<button type="button" class="btn ghost" data-busy="skip">Vynechat</button><button type="button" class="linkbtn" data-busy="close">Zavřít</button></div>` : `<button type="button" class="btn ghost" data-busy="open">Dnes nestíhám</button>`;
  }
  function busyAct(a) {
    const k = state.key, d = currentDay(), was = d.run || null, m = busyMove(k), done = () => { state.busyOpen = false; state.formKey = null; renderToday(); };
    if (a === "open" || a === "close") { state.busyOpen = a === "open"; renderBusy(k, runTextOf(k)); return; }
    flushSave();
    if (a === "short") patchDay({ run: "Krátký běh · 3 km\n20 minut volně, musíš zvládnout mluvit. Důležité je vyběhnout, ne kolik.", runCut: { how: "short", was } }, true, k);
    else if (a === "skip") patchDay({ runSkip: true, runCut: { how: "skip", was } }, true, k);
    else if (a === "move" && m && m.how === "run") { const o = (state.days[m.x] || {}).run || null; patchDay({ run: runTextOf(k) }, true, m.x); patchDay({ runSkip: true, runCut: { how: "run", x: m.x, was, o } }, true, k); }
    else if (a === "move" && m) { const t = runTextOf(k); swapPlan(k, m.x); patchDay({ run: t }, true, m.x); patchDay({ runCut: { how: "swap", x: m.x, was } }, true, k); }
    else if (a === "undo" && d.runCut) { const c = d.runCut;
      if (c.how === "swap") swapPlan(k, c.x);
      if (c.how === "run") patchDay({ run: c.o || null }, true, c.x);
      patchDay({ run: c.was || null, runSkip: null, runCut: null }, true, k); }
    done();
  }
  // zápis běhu na běžecký den
  function fillRunLog() {
    const l = currentDay().runLog || {};
    $("rl-km").value = l.km ?? ""; $("rl-time").value = fmtDur(l.sec); $("rl-hr").value = l.hr ?? ""; $("rl-note").value = l.note ?? "";
    if (state.rlKey !== state.key) { state.rlKey = state.key; state.coachErr = null; $("rlMsg").textContent = ""; }
  }
  function renderRunLog(k) {
    const d = state.days[k] || {}, p = planOf(k), l = d.runLog || {};
    const pz = isVisit(k) ? null : pauseOf(k);
    const show = k <= todayKey() && (pz ? pz.type === "vac" && d.vacTrain === "beh" && d.training : p.type === "run" || !!runLogOut(l) || state.rlOpen === k);
    $("runLog").hidden = !show; if (!show) return;
    $("rlFeel").innerHTML = [1, 2, 3, 4, 5].map(n => `<button type="button" class="en${l.feel === n ? " on" : ""}" data-feel="${n}" aria-pressed="${l.feel === n}">${n}</button>`).join("");
    $("rlFeelTxt").textContent = l.feel ? FEEL[l.feel] : "1 = lehké, 5 = na doraz";
    const pace = paceOf(l); $("rlPace").textContent = pace ? "Tempo " + fmtPace(pace) : "";
    $("rlExtra").hidden = !l.extra; $("rlExtra").textContent = l.extra ? "Z hodinek: " + l.extra : "";
    const pn = runLogOut(l) ? painOf(l) : 0; $("rlPain").hidden = !pn;
    if (pn) $("rlPain").innerHTML = `<span>${pn === 2 ? "Bolest beru vážně: další běh stop, pak krátká zkouška." : "Bolest beru v potaz: další běhy budou kratší a lehké."}</span><button type="button" class="btn ghost sm" id="rlNoPain">Nic mě nebolí</button>`;
    const rv = l.review;
    $("rlOut").hidden = !rv;
    if (rv) {
      const nx = rv.next, nxd = nx && state.days[nx.key];
      $("rlOut").className = "coachout " + (rv.verdict || "ok");
      $("rlOut").innerHTML = `<b>${esc(rv.head || "Rozbor")}</b><p>${esc(rv.text)}</p>` + (nx ? `<div class="coachnext"><small>Úprava běhu ${DAYS_SHORT[parseKey(nx.key).getDay()]} ${fmtShort(nx.key)}:</small><p>${esc(nx.text).replace(/\n/g, "<br>")}</p>${rv.nextApplied || (nxd && nxd.run === nx.text) ? `<small>${rv.auto ? "Upravil jsem ho sám ✓" : "Použito ✓"}</small>${rv.auto && nxd && nxd.run === nx.text && nx.key >= todayKey() ? ' <button type="button" class="linkbtn" id="rlUnapply">Vrátit původní</button>' : ""}` : `<button type="button" class="btn sm" id="rlApply">Použít úpravu</button>`}</div>` : "");
    }
    $("rlReview").textContent = rv ? "Nový rozbor" : "Rozbor hned"; $("rlAuto").hidden = !!rv || !!state.settings.coachOff;
    $("rlMax").setAttribute("aria-pressed", String(!!l.max)); $("rlMax").classList.toggle("on", !!l.max);
    renderRunThread(k);
  }
  // po otevření appky: dnešní nebo včerejší běh bez rozboru
  function reviewOnOpen() { if (state.rvOpen) return; state.rvOpen = true; setTimeout(() => { const k = [todayKey(), addDays(todayKey(), -1)].find(x => { const l = runOf(x); return l && l.km && l.sec && (l.feel || l.note) && !l.review; }); if (k) autoReview(k, 5000); }, 15000); }
  function saveRunLog(patch) {
    const l = { ...(currentDay().runLog || {}), ...patch };
    const auto = !currentDay().run && planOf(state.key).type === "run" ? runTextOf(state.key) : null; // plán dne se zápisem zamkne, ať je s čím srovnat
    if (l.max == null && TEST_RE.test(currentDay().run || auto || "") && l.km >= 3 && l.km <= 6.5 && l.sec) l.max = true; // kontrolní běh = 5 km naplno
    patchDay(auto ? { runLog: l, run: auto } : { runLog: l }, "review" in patch);
    renderRunLog(state.key); renderBusy(state.key, runTextOf(state.key)); autoReview(state.key);
  }
  // auto = trenér napíše rozbor sám po zápisu; když další běh jen ubírá, rovnou ho i upraví (dá se vrátit)
  async function coachReview(k = state.key, auto = false) {
    const say = t => { if (state.key === k) $("rlMsg").textContent = t; }, log = () => (state.days[k] || {}).runLog || {}, l = log();
    if (!l.km && !l.sec) { say("Zapiš aspoň km nebo čas."); return; }
    if (state.rvBusy) return;
    if (!state.coach) { say("Trenér se ještě načítá, zkus to za chvíli."); return; }
    const ai = coachAI(); if (!ai || !ai.runReview) { if (!auto) say(coachErrText()); return; }
    flushSave();
    const upcoming = []; for (let i = 1; i <= 7; i++) { const x = addDays(k, i); if (planOf(x).type === "run" && !runOf(x)) upcoming.push({ datum: x, den: DAYS_SHORT[parseKey(x).getDay()], role: planOf(x).label, plan: runTextOf(x) }); }
    state.rvBusy = true; $("rlReview").disabled = true; say("Trenér se dívá na běh…");
    try {
      const res = await ai.runReview(coachCtx2({ tento_beh: { datum: k, role: planOf(k).label, plan: runTextOf(k), vysledek: runLogOut(l) }, dalsi_naplanovane_behy: upcoming }));
      const target = res.next && upcoming.find(u => u.datum === res.next.key); if (!target || target.datum < todayKey()) res.next = null;
      const was = res.next ? (state.days[res.next.key] || {}).run || null : null, a = res.next && kmOfText(target.plan), b = res.next && kmOfText(res.next.text), use = !!(auto && res.next && a && b && b <= a);
      if (use) patchDay({ run: res.next.text }, true, res.next.key);
      patchDay({ runLog: { ...log(), review: { verdict: res.verdict, head: res.head, text: res.text, next: res.next, nextApplied: use, auto: use || null, was, at: Date.now() } } }, true, k);
      if (state.key === k && state.view === "today") renderRunLog(k);
      const c = coachData(), msg = { id: cid(), at: Date.now(), role: "coach", text: "Rozbor běhu: " + (res.head ? res.head + ". " : "") + res.text + (res.next ? "\n" + (use ? "Další běh jsem upravil (" : "Návrh úpravy dalšího běhu (") + fmtShort(res.next.key) + "): " + res.next.text : ""), day: k };
      saveCoach({ msgs: c.msgs.concat(msg), log: res.next ? c.log.concat({ id: cid(), at: Date.now(), day: k, text: "Úprava běhu " + fmtShort(res.next.key) + ": " + res.next.text.split("\n")[0], src: "rozbor", na: res.next.key, followed: null }).slice(-120) : c.log });
      say("");
    } catch (e) { say(auto ? "Rozbor se teď nepovedl, klepni na něj sám. " + coachErrText(e) : coachErrText(e)); }
    finally { state.rvBusy = false; $("rlReview").disabled = false; }
  }
  // kdy sám: běh má km, čas a pocit nebo poznámku a 20 s se v zápisu nic neděje; po otevření appky i včerejší běh bez rozboru
  let rvTimer = null; const rvTried = {};
  function autoReview(k, wait = 20000) {
    clearTimeout(rvTimer); const l = (state.days[k] || {}).runLog;
    if (state.settings.coachOff || !l || !l.km || !l.sec || l.review || rvTried[k] || k < addDays(todayKey(), -1) || !(l.feel || l.note)) return;
    rvTimer = setTimeout(() => {
      const f = document.activeElement; if (f && f.closest && f.closest("#runLog") && f.id !== "rlReview" && /^(INPUT|TEXTAREA)$/.test(f.tagName)) { if (wait > 5000) { autoReview(k, wait); return; } }
      const n = (state.days[k] || {}).runLog; if (rvTried[k] || !n || n.review || !navigator.onLine) return; rvTried[k] = true; coachReview(k, true);
    }, wait);
  }
  // dotaz k běhu = zpráva do chatu trenéra připnutá k tomuto dni (historie zůstává)
  async function coachAsk() {
    const q = $("rlAsk").value.trim(); if (!q) { $("rlAsk").focus(); return; }
    $("rlAsk").value = ""; state.coachErr = null; $("rlAskBtn").disabled = true;
    try { await coachSend(q, state.key); } finally { $("rlAskBtn").disabled = false; renderRunThread(state.key); }
  }
  // screenshot / fotka běhu → AI přečte km, čas, tep… a vyplní zápis
  async function runFromPhoto(files) {
    const ai = coachAI(); if (!ai || !ai.runFromImages) { $("rlMsg").textContent = coachErrText(); return; }
    const list = Array.from(files || []).slice(0, 3); if (!list.length) return;
    $("rlPhotoBtn").disabled = true; $("rlMsg").textContent = "Čtu běh z " + (list.length > 1 ? list.length + " obrázků…" : "obrázku…");
    try {
      const imgs = []; for (const f of list) imgs.push(await compressImage(f, 1600));
      const r = await ai.runFromImages(imgs);
      if (!r.isRun || !(r.km || r.time)) { $("rlMsg").textContent = "Na obrázku jsem nenašel záznam běhu. Zkus jiný screenshot, nebo hodnoty zapiš ručně."; return; }
      const extra = [r.hrMax && "max tep " + r.hrMax, r.pace && "tempo " + r.pace, r.cadence && "kadence " + r.cadence, r.elevation && "převýšení " + r.elevation + " m", r.calories && r.calories + " kcal", r.splits && "úseky: " + r.splits, r.other].filter(Boolean).join(" · ");
      const patch = { extra: extra || null, fromPhoto: true };
      if (r.km) patch.km = Math.round(r.km * 100) / 100;
      const sec = parseDur(r.time); if (sec) patch.sec = sec;
      if (r.hr) patch.hr = Math.round(r.hr);
      saveRunLog(patch); fillRunLog();
      $("rlMsg").textContent = "Načteno ze screenshotu ✓ Zkontroluj hodnoty, doplň pocit a dej rozbor." + (r.date && r.date !== state.key ? " Pozor: na obrázku je datum " + fmtShort(r.date) + "." : "");
    } catch (e) { $("rlMsg").textContent = coachErrText(e); }
    finally { $("rlPhotoBtn").disabled = false; $("rl-photo").value = ""; }
  }
  function bindRunCoach() {
    $("wbCoach").onclick = coachPlanWeek;
    $("wbReport").onclick = () => copyText(geminiReport(state.weekMon), () => { $("wbReportMsg").textContent = "Zkopírováno ✓ Vlož do Gemini a jeho odpověď sem."; }, () => { $("wbReportMsg").textContent = "Kopírování nejde, zkus to znovu."; });
    $("rlPhotoBtn").onclick = () => $("rl-photo").click();
    $("rl-photo").addEventListener("change", e => runFromPhoto(e.target.files));
    $("rl-km").addEventListener("input", e => saveRunLog({ km: num(e.target.value) }));
    $("rl-hr").addEventListener("input", e => saveRunLog({ hr: num(e.target.value) }));
    $("rl-time").addEventListener("change", e => { const sec = fixDur(parseDur(e.target.value), num($("rl-km").value)); saveRunLog({ sec }); e.target.value = fmtDur(sec); });
    $("rl-note").addEventListener("input", e => saveRunLog({ note: e.target.value.slice(0, 500) || null, pain: null }));
    $("rlFeel").addEventListener("click", e => { const b = e.target.closest("[data-feel]"); if (!b) return; const n = Number(b.dataset.feel); saveRunLog({ feel: (currentDay().runLog || {}).feel === n ? null : n }); });
    $("rlReview").onclick = () => { clearTimeout(rvTimer); rvTried[state.key] = true; coachReview(); };
    $("rlPain").addEventListener("click", e => { if (e.target.closest("#rlNoPain")) saveRunLog({ pain: 0 }); });
    $("rlMax").onclick = () => {
      const on = !(currentDay().runLog || {}).max;
      if (on && REPS_RE.test(runTextOf(state.key) || "") && state.maxArm !== state.key) { state.maxArm = state.key; $("rlMsg").textContent = "V plánu byly úseky s pauzami. „Na plno“ dej, jen když jsi celou vzdálenost běžel naplno. Pokud ano, klepni ještě jednou."; return; }
      state.maxArm = null; $("rlMsg").textContent = ""; saveRunLog({ max: on || null });
    };
    $("rlOut").addEventListener("click", e => {
      if (e.target.closest("#rlUnapply")) { const r = currentDay().runLog.review; patchDay({ run: r.was || null }, true, r.next.key); saveRunLog({ review: { ...r, auto: null, nextApplied: false } }); showSave("Původní běh vrácen ✓"); return; }
      if (!e.target.closest("#rlApply")) return;
      const rv = (currentDay().runLog || {}).review; if (!rv || !rv.next) return;
      patchDay({ run: rv.next.text }, true, rv.next.key);
      saveRunLog({ review: { ...rv, nextApplied: true } });
      showSave("Běh " + DAYS_SHORT[parseKey(rv.next.key).getDay()] + " " + fmtShort(rv.next.key) + " upraven ✓");
    });
    $("busyBox").addEventListener("click", e => { const b = e.target.closest("[data-busy]"); if (b) busyAct(b.dataset.busy); });
    $("rlAskBtn").onclick = coachAsk;
    $("rlAsk").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); coachAsk(); } });
  }

  // ================= TRENÉR 2.0 =================
  // Čísla počítá appka podle ověřených vzorců (Daniels VDOT, zátěž CTL/ATL, aerobní efektivita, e1RM); AI je jen vysvětluje a plánuje v mezích.
  const vo2At = v => -4.6 + 0.182258 * v + 0.000104 * v * v; // v = m/min
  const pctAt = t => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t); // t = min
  function vdotOf(km, sec) { if (!(km >= 1.5) || !(sec > 0)) return null; const t = sec / 60, x = vo2At(km * 1000 / t) / pctAt(t); return x > 15 && x < 90 ? x : null; }
  const speedAtVo2 = vo2 => (-0.182258 + Math.sqrt(0.182258 ** 2 + 4 * 0.000104 * (vo2 + 4.6))) / (2 * 0.000104);
  const paceAtPct = (vdot, pct) => 60000 / speedAtVo2(vdot * pct); // s/km
  function predictSec(vdot, km) { let lo = km * 2.5, hi = km * 14; for (let i = 0; i < 60; i++) { const t = (lo + hi) / 2; if (vo2At(km * 1000 / t) / pctAt(t) > vdot) lo = t; else hi = t; } return Math.round((lo + hi) / 2 * 60); }
  const HM_KM = 21.0975;
  const hmGoalSec = () => parseDur(state.settings.hmGoal || "1:40:00") || 6000; // cílový čas půlmaratonu (Nastavení)
  const fmtRace = sec => { if (!sec) return "—"; const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = Math.round(sec % 60); return (h ? h + ":" + pad2(m) : m) + ":" + pad2(s); };
  const runHard = (k, l, m) => !m && (!!l.max || (l.feel || 0) >= 4 || ((state.days[k] || {}).run ? isQuality(state.days[k].run) : planOf(k).type === "run" && planOf(k).label === "Tempo / intervaly" && !!runOf(k)));
  function runsBetween(from, to) { const out = []; for (let k = from; k <= to; k = addDays(k, 1)) logsOf(k).forEach(x => out.push({ k, l: x.l, m: x.m, hard: runHard(k, x.l, x.m) })); return out; }
  // forma: VDOT z posledního testu na plno (≤ 70 dní), jinak z nejlepšího tréninku
  // výkony z přehledu z Gemini (do 200 dní): po pauze ubírám 4 % formy, první test na plno je nahradí
  function factRuns(k) {
    const f = state.settings.runFacts; if (!f || !f.records) return [];
    return f.records.filter(r => r.date && r.date <= k && r.date >= addDays(k, -200) && r.km >= 3).map(r => ({ k: r.date, l: { km: r.km, sec: r.sec }, old: true, v: (vdotOf(r.km, r.sec) || 0) * 0.96 })).filter(x => x.v);
  }
  function runFitness(k) {
    const rs = runsBetween(addDays(k, -70), k).filter(x => x.l.km >= 3 && x.l.sec > 0).map(x => ({ ...x, v: vdotOf(x.l.km, x.l.sec) })).filter(x => x.v);
    const maxes = rs.filter(x => x.l.max), old = maxes.length ? [] : factRuns(k);
    if (!rs.length && !old.length) return null;
    const pool = maxes.length ? maxes : rs.concat(old), best = pool.reduce((a, x) => x.v > a.v ? x : a, pool[0]);
    const recent = maxes.filter(x => x.k > addDays(k, -35)), older = maxes.filter(x => x.k <= addDays(k, -35)); // jen běhy naplno, lehký běh proti lehkému o formě nic neříká
    const bm = a => a.length ? Math.max(...a.map(x => x.v)) : null, trend = bm(recent) != null && bm(older) != null ? bm(recent) - bm(older) : null;
    const v = best.v, hm = predictSec(v, HM_KM), goal = hmGoalSec();
    return { vdot: v, solid: maxes.length > 0 || !!best.old || rs.some(x => x.hard), src: maxes.length ? "test" : best.old ? "drive" : "trenink", from: best.k, fromRun: best.l, trend, hm, tenK: predictSec(v, 10), fiveK: predictSec(v, 5), goal, goalVdot: vdotOf(HM_KM, goal),
      paces: { E: [paceAtPct(v, 0.70), paceAtPct(v, 0.62)], M: predictSec(v, 42.195) / 42.195, HM: hm / HM_KM, T: paceAtPct(v, 0.88), I: paceAtPct(v, 0.98) } };
  }
  // aerobní forma: tempo lehkých běhů přepočtené na tep 150 (posl. 3 týdny proti 3–9 týdnům zpět)
  function aerobic(k) {
    const ef = a => { const xs = a.filter(x => !x.hard && x.l.hr >= 100 && x.l.km >= 2 && x.l.sec > 0).map(x => (x.l.km * 1000 / (x.l.sec / 60)) / x.l.hr); return xs.length ? { e: avg(xs), n: xs.length } : null; };
    const now = ef(runsBetween(addDays(k, -20), k)), was = ef(runsBetween(addDays(k, -62), addDays(k, -21)));
    if (!now) return null;
    const at150 = e => 60000 / (e * 150);
    return { now: at150(now.e), was: was ? at150(was.e) : null, diff: was ? at150(now.e) - at150(was.e) : null, n: now.n };
  }
  function easyHard(k) {
    const rs = runsBetween(addDays(k, -27), k), min = x => x.l.sec ? x.l.sec / 60 : (x.l.km || 0) * 6;
    const tot = rs.reduce((a, x) => a + min(x), 0), hard = rs.filter(x => x.hard).reduce((a, x) => a + min(x), 0);
    return tot ? { easy: Math.round((1 - hard / tot) * 100), n: rs.length, hardN: rs.filter(x => x.hard).length } : null;
  }
  function strengthState(k) {
    return Object.keys(LIFTS).map(id => {
      const h = liftHistory(id, addDays(k, 1)); if (!h.length) return null;
      const last = h[h.length - 1], rec = h.filter(x => x.k > addDays(k, -28)), old = h.filter(x => x.k <= addDays(k, -28) && x.k > addDays(k, -70));
      const bm = a => a.length ? Math.max(...a.map(x => x.e)) : null, ch = bm(rec) != null && bm(old) != null ? (bm(rec) / bm(old) - 1) * 100 : null;
      const sg = liftSuggestion(id, addDays(k, 1));
      return { id, name: LIFTS[id], main: MAIN_LIFTS.includes(id), last, e1: Math.round(bm(h.slice(-3)) * 10) / 10, ch, stall: liftStalled(h), n: h.length, next: sg ? fmtKg(sg.w) + " kg × " + sg.r : null };
    }).filter(Boolean).filter(x => x.last.k > addDays(k, -60)).sort((a, b) => (b.main - a.main) || (b.n - a.n));
  }
  function athlete(k) {
    const s = state.settings, mon = mondayOf(k), fit = runFitness(k), aer = aerobic(k), eh = easyHard(k), str = strengthState(k);
    const weeks = [7, 6, 5, 4, 3, 2, 1, 0].map(i => { const m = addDays(mon, -7 * i), w = runWeekKm(m, k); return { m, km: w.km, n: w.n }; });
    const longest = runsBetween(addDays(k, -13), k).reduce((a, x) => Math.max(a, x.l.km || 0), 0);
    const ks7 = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(k, -i)), dd = ks7.map(x => state.days[x] || {});
    const sl = dd.map(d => sleepHours(d.bed, d.wake)).filter(v => v != null), fd = ks7.map(x => foodDay(addDays(x, -1))), kc = fd.filter(d => d.kcal != null), pr = fd.filter(d => d.protein != null);
    return { k, fit, aer, eh, str, weeks, longest, phase: racePhase(k), ready: readiness(k),
      body: { w: avg7(k) ?? lastWeight(), rate: rateAt(k), kcal: kc.length ? Math.round(avg(kc.map(d => d.kcal))) : null, kcalT: s.kcalTarget, prot: pr.length ? Math.round(avg(pr.map(d => d.protein))) : null, protT: proteinTarget() },
      sleep: { h: sl.length ? avg(sl) : null, n: sl.length, ok: ks7.filter(x => sleepSt(x) === "done").length, target: s.sleepTarget || 7 },
      disc: disciplineWeek(mon), discPrev: disciplineWeek(addDays(mon, -7)), streak: dayStreak(),
      goals: goalLive(k).map(g => { const gi = goalInfo(g, k); return { g, gi }; }), pause: pauseOf(k) };
  }
  // stav pro AI: krátké, hotové fakty (žádné surové řádky)
  function coachState(k = todayKey()) {
    const A = athlete(k), f = A.fit, r1 = v => v == null ? null : Math.round(v * 10) / 10, fp = sec => sec ? fmtPace(sec) : null;
    const next = []; for (let i = 0; i <= 7; i++) { const x = addDays(k, i), p = planOf(x); next.push({ datum: x, den: DAYS_SHORT[parseKey(x).getDay()], trenink: p.type === "gym" ? "gym: " + p.label : "běh: " + p.label + (p.optional ? " (volitelný)" : ""), plan_behu: p.type === "run" ? runTextOf(x) : null, cviky: p.type === "gym" ? exIdsFor(x).map(id => (EX[id] || { name: LIFTS[id] || id }).name).join(", ") : null, pauza: pauseOf(x) ? PAUSE_NAME[pauseOf(x).type] : null }); }
    const mon = mondayOf(k), ck = planChecks(runKeys(mon).map(x => ({ key: x, km: null, text: runTextOf(x) || "" })));
    return {
      dnes: k, den: DAYS_CS[parseKey(k).getDay()],
      beh: f ? { forma_vdot: r1(f.vdot), zdroj: !f.solid ? "jen lehké běhy: odhad je hodně pod skutečnou formou, časy na závod z něj neříkej" : f.src === "test" ? "test/závod na plno " + f.from : f.src === "drive" ? "starší výkon z přehledu (" + f.from + "), po pauze ubráno 4 %" : "nejlepší trénink " + f.from + " (skutečná forma bude spíš vyšší)", trend_vdot_5_tydnu: r1(f.trend),
        odhad_pulmaraton: fmtRace(f.hm), cil_pulmaraton: state.settings.hmDate ? fmtRace(f.goal) : null, vdot_potrebne_na_cil: state.settings.hmDate ? r1(f.goalVdot) : null, odhad_10km: fmtRace(f.tenK), odhad_5km: fmtRace(f.fiveK),
        tempa: { lehce: fp(f.paces.E[0]) + "–" + fp(f.paces.E[1]), maraton: fp(f.paces.M), pulmaraton: fp(f.paces.HM), tempovy_prah: fp(f.paces.T), intervaly: fp(f.paces.I) } } : "zatím žádný zapsaný běh s časem (aspoň 3 km)",
      aerobni_forma: A.aer ? { tempo_pri_tepu_150: fmtPace(A.aer.now), pred_3_az_9_tydny: A.aer.was ? fmtPace(A.aer.was) : null, zmena_s_na_km: A.aer.diff != null ? Math.round(A.aer.diff) : null } : null,
      lehce_vs_tvrde_28_dni: A.eh ? { lehce_procent_casu: A.eh.easy, behu: A.eh.n, tvrdych: A.eh.hardN, cil: "80 % lehce" } : null,
      km_po_tydnech: A.weeks.map(w => ({ tyden: w.m, km: w.km, behu: w.n })), nejdelsi_beh_14_dni_km: r1(A.longest),
      sila: A.str.slice(0, 14).map(x => ({ cvik: x.name, posledni: fmtLift(x.last) + " (" + x.last.k + ")", odhad_max_1rm: x.e1, zmena_4_tydny_proc: x.ch != null ? Math.round(x.ch) : null, stoji_3x: x.stall || undefined, navrh_priste: x.next })),
      telo: { vaha_prumer_7_dni: r1(A.body.w), tempo_kg_tyden: r1(A.body.rate), kcal_prumer: A.body.kcal, kcal_cil: A.body.kcalT, bilkoviny_prumer: A.body.prot, bilkoviny_cil: A.body.protT },
      spanek_7_dni: { prumer_h: r1(A.sleep.h), zapsanych_noci: A.sleep.n, dobrych_noci: A.sleep.ok, cil_h: A.sleep.target },
      pripravenost_dnes: A.ready ? A.ready.score + "/100 – " + A.ready.why : null,
      disciplina: { tento_tyden: A.disc ? A.disc.score : null, minuly_tyden: A.discPrev ? A.discPrev.score : null, dny_v_rade_80_plus: A.streak.cur },
      faze_pripravy: A.phase ? { faze: A.phase.name, do_zavodu_dni: A.phase.days, cil_faze: A.phase.goal, gym: A.phase.gym, kvalitnich_behu_tydne_max: A.phase.q ?? 1 } : null,
      cile: A.goals.map(({ g, gi }) => ({ cil: goalName(g), do: g.to, stav: GST[gi.st][1], potreba_za_tyden: gi.need != null && !(isRun(g) && gi.now <= gi.tgt) ? (isRun(g) ? "zrychlit o " + Math.round(-gi.need) + " s" : r1(gi.need)) : null })),
      tri_veci_tento_tyden: wgList(mondayOf(k)).map(g => { const w = wgState(g, mondayOf(k)); return goalText(g) + (w.txt ? " (" + w.txt + ")" : w.done ? " (hotovo)" : ""); }),
      pauza: A.pause ? PAUSE_NAME[A.pause.type] + " od " + A.pause.from : null,
      upozorneni_planu_tydne: ck.slice(0, 5),
      pristich_7_dni: next
    };
  }

  // ---------- data trenéra: chat, paměť, deník, týdenní rozbory (Firestore meta/coach; demo localStorage) ----------
  const COACH0 = { pain: null, painOk: null, msgs: [], mem: [], memPending: [], log: [], weekly: {}, summary: "", sumUpto: 0 };
  const coachData = () => { const c = { ...COACH0, ...(state.coach || {}) }; return c.memPending.length ? { ...c, mem: c.mem.concat(c.memPending), memPending: [] } : c; }; // dřív se nové věci musely potvrzovat, teď se ukládají samy
  const cid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  function saveCoach(patch) {
    state.coach = { ...coachData(), ...patch };
    const c = state.coach; if (c.msgs.length > 400) state.coach = { ...c, msgs: c.msgs.slice(-400), sumUpto: Math.max(0, c.sumUpto - (c.msgs.length - 400)) };
    trackSave(store.saveCoach(state.coach)).catch(e => showSave("Trenér se neuložil: " + (e.code || e.message)));
    if (state.view === "coach") renderCoachView(); else if (state.view === "today") renderRunThread(state.key); else if (state.view === "review") renderReview();
  }
  const SAFETY_RE = /bolest\w* na hrudi|hrud\w* bol|tlak na hrudi|píchá mě na hrudi|bušení srdce|nepravideln\w* tep|omdl|mdlob|dušnost|nemůžu dýchat|vykašl\w* krev|horečk/i;
  const SAFETY_TXT = "Tohle neřeší trenér. Dnes netrénuj vůbec. Při bolesti na hrudi, dušnosti nebo mdlobě volej hned 155, jinak se ještě dnes ozvi doktorovi. Trénink počká.";
  function coachCtx2(extra) {
    const c = coachData(), base = coachCtx(extra);
    base.data.shrnuti_starsi_konverzace = c.summary || null;
    return base;
  }
  async function coachSend(text, day) {
    text = String(text || "").trim().slice(0, 1500); if (!text || state.coachBusy) return;
    if (!state.coach) { state.coachErr = "Trenér se ještě načítá, zkus to za chvíli."; if (state.view === "coach") { $("tcIn").value = text; renderCoachView(); } else renderRunThread(state.key); return; }
    const c = coachData(), me = { id: cid(), at: Date.now(), role: "me", text, day: day || null };
    const msgs = c.msgs.concat(me);
    const pl = /\?/.test(text) && !/bolí mě|bolí me/i.test(text) ? 0 : painText(text);
    state.coachBusy = true; saveCoach(pl ? { msgs, pain: { k: todayKey(), lvl: pl }, painOk: null } : { msgs });
    if (SAFETY_RE.test(text)) { state.coachBusy = false; saveCoach({ msgs: msgs.concat({ id: cid(), at: Date.now(), role: "coach", text: SAFETY_TXT, day: day || null, safety: true }) }); return; }
    const ai = coachAI();
    try {
      if (!ai || !ai.coachChat) throw new Error(coachErrText());
      flushSave();
      const hist = msgs.slice(-17, -1), old = c.msgs.slice(c.sumUpto, Math.max(c.sumUpto, msgs.length - 17)).slice(-60);
      const d = day ? state.days[day] || {} : null;
      const ctx = coachCtx2(day ? { otazka_k_behu: { datum: day, role: planOf(day).label, plan: runTextOf(day), vysledek: runLogOut(d.runLog), rozbor: d.runLog && d.runLog.review ? d.runLog.review.text : null } } : null);
      const res = await ai.coachChat(ctx, { history: hist.map(m => ({ kdo: m.role === "me" ? "Marek" : "trenér", kdy: new Date(m.at).toISOString().slice(0, 16).replace("T", " "), k_behu: m.day || undefined, text: m.text })), old: old.map(m => (m.role === "me" ? "Marek: " : "Trenér: ") + m.text), question: text });
      const cur = coachData(), patch = { msgs: cur.msgs.concat({ id: cid(), at: Date.now(), role: "coach", text: res.answer, day: day || null }) };
      const known = new Set(cur.mem.map(m => m.t.toLowerCase()));
      const rem = (res.remember || []).filter(t => t && !known.has(t.toLowerCase())).slice(0, 2).map(t => ({ id: cid(), t, at: Date.now() }));
      if (rem.length) patch.mem = cur.mem.concat(rem.map(m => ({ ...m, src: "coach" }))).slice(-80);
      if (res.advice) patch.log = cur.log.concat({ id: cid(), at: Date.now(), day: todayKey(), text: res.advice, src: "chat", followed: null }).slice(-120);
      if (res.summary && old.length) { patch.summary = res.summary; patch.sumUpto = Math.max(0, patch.msgs.length - 17); }
      state.coachBusy = false; saveCoach(patch);
    } catch (e) {
      state.coachBusy = false; state.coachErr = coachErrText(e);
      if (state.view === "coach") renderCoachView(); else renderRunThread(state.key);
    }
  }
  async function coachWeekReview() {
    const ai = coachAI(), tk = todayKey(), mon = state.rvWeek || reviewWeekDefault();
    if (!ai || !ai.coachWeek) { $("tcWeekMsg").textContent = coachErrText(); return; }
    $("tcWeekBtn").disabled = true; $("tcWeekMsg").textContent = "Trenér prochází týden…";
    try {
      const st = reviewStats(mon);
      const res = await ai.coachWeek(coachCtx2({ hodnoceny_tyden: { od: mon, do: addDays(mon, 6), bilance: reviewRows(st).split("</div></div>").map(r => r.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim()).filter(Boolean) } }));
      const c = coachData(), w = { ...c.weekly, [mon]: { ...res, at: Date.now() } };
      const log = res.focus ? c.log.concat({ id: cid(), at: Date.now(), day: tk, text: "Na týden: " + res.focus, src: "tyden", followed: null }).slice(-120) : c.log;
      const msg = { id: cid(), at: Date.now(), role: "coach", text: "Rozbor týdne " + fmtShort(mon) + " – " + fmtShort(addDays(mon, 6)) + ": " + res.head + (res.focus ? "\nHlavní věc na další týden: " + res.focus : ""), day: null, week: mon };
      $("tcWeekMsg").textContent = ""; saveCoach({ weekly: w, log, msgs: c.msgs.concat(msg) });
    } catch (e) { $("tcWeekMsg").textContent = coachErrText(e); }
    finally { $("tcWeekBtn").disabled = false; }
  }
  // co se stalo s upraveným během: podle toho trenér pozná, jestli rada pomohla
  function advResult(l) {
    if (!l.na || l.na >= todayKey() && !runOf(l.na)) return null; const r = runOf(l.na); if (!r) return "neběžel";
    return "běžel " + [r.km ? nf1.format(r.km) + " km" : "", paceOf(r) ? "po " + fmtPace(paceOf(r)) : "", painOf(r) ? "s bolestí" : "bez bolesti"].filter(Boolean).join(", ");
  }
  // poslední lehké běhy proti tempu, které měl držet
  function easyFast(k, n = 4) {
    const f = runFitness(k); if (!f || !f.solid) return null; const top = f.paces.E[0];
    const xs = runsBetween(addDays(k, -60), k).filter(x => !x.m && !x.hard && paceOf(x.l)).slice(-n); if (!xs.length) return null;
    return { top, xs, fast: xs.filter(x => paceOf(x.l) < top - 10), avg: avg(xs.map(x => paceOf(x.l))), last: xs[xs.length - 1] };
  }
  // poučení spočítaná ze všech zapsaných běhů (žádná AI): vidí je Marek v Trenérovi a dostane je AI
  function runLessons(k) {
    const out = [], e = easyFast(k);
    if (e && e.xs.length >= 2 && e.fast.length * 2 >= e.xs.length) out.push("Lehké běhy běháš moc rychle: " + e.fast.length + " z posledních " + e.xs.length + ", Ø " + fmtPace(e.avg) + " místo " + fmtPace(e.top) + " a pomaleji.");
    else if (e && e.xs.length >= 3 && !e.fast.length) out.push("Lehké tempo držíš: poslední " + e.xs.length + " běhy bez přepálení.");
    const all = runsBetween(addDays(k, -180), k).filter(x => !x.m), hurt = all.filter(x => painOf(x.l)), p = hurt.map(x => paceOf(x.l)).filter(Boolean);
    if (hurt.length) out.push("Bolest jsi zapsal u " + hurt.length + " z " + all.length + " běhů (" + hurt.slice(-3).map(x => fmtShort(x.k)).join(", ") + ")" + (p.length ? ", tempo Ø " + fmtPace(avg(p)) : "") + (all[all.length - 1].k > hurt[hurt.length - 1].k ? ". Poslední běh už bez bolesti." : "."));
    let of = 0, n = 0; for (let i = 1; i <= 28; i++) { const x = addDays(k, -i), d = state.days[x] || {}; if (planOf(x).type !== "run" || planOf(x).optional || pauseOf(x) || !(d.run || runOf(x))) continue; of++; if (runOf(x) || d.training) n++; }
    if (of >= 3) out.push("Za 4 týdny jsi splnil " + n + " z " + of + " hlavních běhů.");
    return out;
  }
  // dlouhá paměť: běhy po měsících od začátku, i když už v podrobném výpisu nejsou
  function runMonths(k) {
    const m = {}; Object.keys(state.days).filter(x => x <= k).sort().forEach(x => logsOf(x).forEach(({ l }) => { const a = m[x.slice(0, 7)] = m[x.slice(0, 7)] || { km: 0, n: 0, sec: 0, pkm: 0, max: 0, pain: 0 }; a.km += l.km || 0; a.n++; if (l.km && l.sec) { a.sec += l.sec; a.pkm += l.km; } a.max = Math.max(a.max, l.km || 0); if (painOf(l)) a.pain++; }));
    return Object.keys(m).slice(-24).map(x => ({ mesic: x, km: Math.round(m[x].km), behu: m[x].n, prumerne_tempo: m[x].pkm ? fmtPace(m[x].sec / m[x].pkm) : null, nejdelsi_km: Math.round(m[x].max * 10) / 10, behu_s_bolesti: m[x].pain }));
  }
  // text pro Gemini / Clauda (druhý názor)
  function coachExport() {
    const c = coachData();
    return ["Jsi můj osobní trenér (hybrid: běh + posilovna, příprava na půlmaraton). Níže je všechno, co o mně ví moje appka Ty vs. Ty. Čísla spočítala appka, ber je jako fakta. Odpovídej česky, konkrétně a podle těch dat.", "",
      "STAV (spočítáno appkou):", JSON.stringify(coachState(), null, 1), "",
      ...(racePhase(todayKey()) ? ["ZÁVOD: půlmaraton " + fmtDate(state.settings.hmDate) + ", cíl " + fmtRace(hmGoalSec()) + (state.settings.hmCourse ? ", trať: " + state.settings.hmCourse : ""), ...(racePlan(todayKey()) || []).map(w => "- týden od " + w.mon + ": " + racePlanTxt(w) + " (" + w.type + ")"), ""] : []),
      "PROFIL BĚŽCE:", state.settings.runProfile || "(chybí)", "",
      "PAMĚŤ TRENÉRA:", ...(c.mem.length ? c.mem.map(m => "- " + m.t) : ["(prázdná)"]), "",
      "DENÍK RAD:", ...(c.log.length ? c.log.slice(-15).map(l => "- " + l.day + ": " + l.text + (l.followed == null ? "" : l.followed ? " (dodržel)" : " (nedodržel)")) : ["(prázdný)"]), "",
      "POSLEDNÍ KONVERZACE:", ...c.msgs.slice(-20).map(m => (m.role === "me" ? "Já: " : "Trenér: ") + m.text)].join("\n");
  }

  // ---------- záložka Trenér ----------
  const msgHtml = m => `<div class="tmsg ${m.role === "me" ? "me" : "co"}${m.safety ? " safe" : ""}">${m.day ? `<small class="ttag">k běhu ${DAYS_SHORT[parseKey(m.day).getDay()]} ${fmtShort(m.day)}</small>` : ""}<p>${esc(m.text).replace(/\n/g, "<br>")}</p><small class="tat">${new Date(m.at).toLocaleString("cs-CZ", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" })}</small></div>`;
  function renderCoachView() {
    const k = todayKey(), A = athlete(k), f = A.fit, c = coachData();
    const tile = (l, v, sub, cls) => `<div class="kpi"><div class="l">${l}</div><div class="v sm ${cls || ""}">${v}</div><div class="s">${sub}</div></div>`;
    const arrow = (v, good) => v == null ? "" : Math.abs(v) < 0.2 ? " →" : (v > 0) === good ? " ↑" : " ↓";
    $("tcKpis").innerHTML =
      tile("Forma (VDOT)", f ? nf1.format(f.vdot) + arrow(f.trend, true) : "—", f ? (f.src === "test" ? "z testu " + fmtShort(f.from) : f.src === "drive" ? "z přehledu, běh " + fmtShort(f.from) : "z tréninku " + fmtShort(f.from)) : "zapiš běh s časem") +
      tile("Půlmaraton teď", f ? fmtRace(f.hm) : "—", f ? (f.hm <= f.goal ? "cíl " + fmtRace(f.goal) + " máš ✓" : "cíl " + fmtRace(f.goal) + " · chybí " + fmtRace(f.hm - f.goal)) : "odhad z běhů", f ? (f.hm <= f.goal ? "good" : "") : "") +
      tile("Nejdelší běh", A.longest ? nf1.format(A.longest) + " km" : "—", "za 14 dní") +
      tile("Aerobní forma", A.aer ? fmtPace(A.aer.now) : "—", A.aer ? (A.aer.diff != null ? "při tepu 150 · " + (A.aer.diff <= 0 ? "o " + Math.round(-A.aer.diff) + " s rychleji" : "o " + Math.round(A.aer.diff) + " s pomaleji") + " než dřív" : "při tepu 150") : "zapisuj tep u lehkých běhů");
    $("tcPaces").innerHTML = f ? `<p class="wsub">Tvoje tempa</p><div class="tpaces">${[["Lehce", fmtPace(f.paces.E[0]) + " – " + fmtPace(f.paces.E[1])], ["Půlmaraton", fmtPace(f.paces.HM)], ["Tempový práh", fmtPace(f.paces.T)], ["Intervaly", fmtPace(f.paces.I)]].map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join("")}</div>
      <p class="hint">${f.src === "test" ? "Spočítáno z testu na plno " + fmtShort(f.from) : f.src === "drive" ? "Spočítáno z tvého běhu " + fmtShort(f.from) + " (" + nf1.format(f.fromRun.km) + " km za " + fmtDur(f.fromRun.sec) + ") z přehledu z Gemini, po pauze jsem formu o 4 % snížil. Přesně ji ukáže kontrolní běh." : "Spočítáno z nejlepšího tréninku " + fmtShort(f.from) + " (" + nf1.format(f.fromRun.km) + " km za " + fmtDur(f.fromRun.sec) + "). Přesnější bude, když jednou za 4–6 týdnů dáš 5 km na plno a u zápisu označíš „Na plno“."}</p>` : `<p class="hint">Tempa spočítám, až zapíšeš běh aspoň 3 km s časem.</p>`;
    const sp = A.str.filter(x => x.main).slice(0, 6), stall = A.str.filter(x => x.stall);
    const eh = A.eh, w = A.weeks[A.weeks.length - 1];
    $("tcMore").innerHTML = `<div class="tcrows">
      <div><span>Běh tento týden</span><b>${nf1.format(w.km)} km</b><small>${A.weeks.slice(-4, -1).filter(x => x.n).length ? "Ø 3 týdny " + nf1.format(avg(A.weeks.slice(-4, -1).map(x => x.km))) + " km" : ""}${A.longest ? " · nejdelší za 14 dní " + nf1.format(A.longest) + " km" : ""}</small></div>
      <div><span>Lehce / tvrdě</span><b>${eh ? eh.easy + " % lehce" : "—"}</b><small>${eh ? (eh.easy >= 75 ? "sedí, cíl 80 %" : "moc tvrdě, cíl 80 % lehce") + " · 28 dní" : "28 dní"}</small></div>
      <div><span>Síla</span><b>${sp.length ? sp.map(x => esc(x.name) + " " + fmtLift(x.last)).slice(0, 3).join(" · ") : "—"}</b><small>${stall.length ? "stojí: " + stall.map(x => esc(x.name)).slice(0, 3).join(", ") : sp.some(x => x.ch != null) ? "za 4 týdny " + sp.filter(x => x.ch != null).map(x => esc(x.name) + " " + (x.ch >= 0 ? "+" : "") + Math.round(x.ch) + " %").slice(0, 3).join(", ") : ""}</small></div>
      <div><span>Tělo</span><b>${A.body.w != null ? nf1.format(A.body.w) + " kg" : "—"}</b><small>${A.body.kcal != null ? "Ø " + nf0.format(A.body.kcal) + " / " + nf0.format(A.body.kcalT) + " kcal" : ""}${A.body.prot != null && A.body.protT ? " · bílkoviny " + A.body.prot + " / " + A.body.protT + " g" : ""}</small></div>
      <div><span>Spánek 7 dní</span><b>${A.sleep.h != null ? fmtH(A.sleep.h) : "—"}</b><small>${A.sleep.n ? A.sleep.ok + "/7 dobrých nocí" : "zapisuj spánek"}</small></div>
      <div><span>Disciplína</span><b>${A.disc && A.disc.score != null ? A.disc.score + " / 100" : "—"}</b><small>${A.streak.cur ? A.streak.cur + " " + dni(A.streak.cur) + " v řadě 80+" : "tento týden"}</small></div></div>`;
    renderPrep();
    $("tcRaw").textContent = JSON.stringify(coachState(k), null, 1);
    // chat
    const shown = state.coachAll ? c.msgs : c.msgs.slice(-30);
    $("tcOlder").hidden = state.coachAll || c.msgs.length <= 30;
    $("tcChat").innerHTML = shown.length ? shown.map(msgHtml).join("") + (state.coachBusy ? `<div class="tmsg co busy"><p>Trenér píše…</p></div>` : "") : `<p class="hint" style="margin:0">Zeptej se na cokoli: jak jsi na tom, co dnes, jak upravit týden, co s bolestí. Trenér vidí všechna tvoje data a pamatuje si, o čem jste mluvili.</p>${state.coachBusy ? `<div class="tmsg co busy"><p>Trenér píše…</p></div>` : ""}`;
    $("tcMsg").textContent = state.coachErr || ""; $("tcSend").disabled = !!state.coachBusy;
    if (!state.coachAll || state.coachBusy) $("tcChat").scrollTop = $("tcChat").scrollHeight;
    // paměť
    const ls = runLessons(todayKey()); $("tcLess").hidden = !ls.length; $("tcLess").innerHTML = ls.length ? `<p class="wsub">Z tvých výsledků</p><ul class="tmemlist">${ls.map(t => `<li><span>${esc(t)}</span></li>`).join("")}</ul>` : "";
    $("tcMemList").innerHTML = c.mem.length ? c.mem.map(m => `<li><span>${esc(m.t)}</span><small>${new Date(m.at).toLocaleDateString("cs-CZ")}</small><button type="button" class="linkbtn del${state.memArm === m.id ? " armed" : ""}" data-memdel="${m.id}">${state.memArm === m.id ? "Opravdu?" : "Smazat"}</button></li>`).join("") : `<li class="empty">Zatím nic. Trenér si důležité věci z chatu ukládá sám, nebo je napiš sem.</li>`;
    const kn = window.COACH_KNOW || []; $("tcKnowN").textContent = kn.length + " zdrojů, " + kn.reduce((a, x) => a + x.pts.length, 0) + " zápisků" + (state.settings.runProfile ? " a tvoje historie" : "");
    if (!$("tcKnow").childElementCount) $("tcKnow").innerHTML = kn.map(x => `<details class="det"><summary><span><b>${esc(x.who)}</b><small>${esc(x.t)}</small></span></summary><ul class="tknow">${x.pts.map(p => `<li>${esc(p)}</li>`).join("")}</ul><a href="${esc(x.url)}" target="_blank" rel="noopener">Otevřít zdroj</a></details>`).join("");
    // deník
    const lg = c.log.slice(-10).reverse();
    $("tcLog").innerHTML = lg.length ? lg.map(l => `<li><div><small>${fmtShort(l.day)}${advResult(l) ? " · " + esc(advResult(l)) : ""}</small><span>${esc(l.text)}</span></div><div class="tlb"><button type="button" class="tlbtn${l.followed === true ? " on" : ""}" data-logok="${l.id}" aria-pressed="${l.followed === true}">Dodržel</button><button type="button" class="tlbtn${l.followed === false ? " on no" : ""}" data-logno="${l.id}" aria-pressed="${l.followed === false}">Ne</button></div></li>`).join("") : `<li class="empty">Sem se ukládají rady trenéra. Označ, jestli jsi je dodržel. Trenér pak ví, co funguje.</li>`;
  }
  function renderCoachWeek(mon) {
    const wr = coachData().weekly[mon];
    $("tcWeekBtn").textContent = wr ? "Nový rozbor od trenéra" : "Rozbor týdne od trenéra";
    $("tcWeekBtn").classList.toggle("ghost", !!wr);
    $("tcWeekOut").hidden = !wr;
    if (wr) $("tcWeekOut").innerHTML = `<b>${esc(wr.head || "")}</b>${(wr.good || []).length ? `<p class="tgood">${wr.good.map(esc).join("<br>")}</p>` : ""}${(wr.bad || []).length ? `<p class="tbad">${wr.bad.map(esc).join("<br>")}</p>` : ""}${wr.focus ? `<p><b>Hlavní věc:</b> ${esc(wr.focus)}</p>` : ""}${wr.next ? `<p><b>Další týden:</b> ${esc(wr.next).replace(/\n/g, "<br>")}</p>` : ""}`;
  }
  function renderRunThread(k) {
    const box = $("rlAnswer"); if (!box) return;
    const ms = coachData().msgs.filter(m => m.day === k);
    box.hidden = !ms.length && !state.coachBusy && !state.coachErr;
    box.innerHTML = ms.map(msgHtml).join("") + (state.coachBusy ? `<div class="tmsg co busy"><p>Trenér přemýšlí…</p></div>` : "") + (state.coachErr ? `<p class="hint">${esc(state.coachErr)}</p>` : "");
  }
  function bindCoachView() {
    const send = () => { const t = $("tcIn").value; if (!t.trim()) return; state.coachErr = null; $("tcIn").value = ""; coachSend(t); };
    $("tcSend").onclick = send;
    $("tcIn").addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } });
    $("tcQuick").addEventListener("click", e => { const b = e.target.closest("[data-q]"); if (!b) return; state.coachErr = null; coachSend(b.dataset.q); });
    $("tcOlder").onclick = () => { state.coachAll = true; renderCoachView(); };
    $("tcWeekBtn").onclick = coachWeekReview;
    $("tcCopy").onclick = () => copyText(coachExport(), () => { $("tcCopyMsg").textContent = "Zkopírováno ✓ Vlož to do Gemini nebo Clauda."; }, () => { $("tcCopyMsg").textContent = "Kopírování nejde, zkus to znovu."; });
    $("tcMemAdd").onclick = () => { const t = $("tcMemIn").value.trim().slice(0, 200); if (!t) return; $("tcMemIn").value = ""; saveCoach({ mem: coachData().mem.concat({ id: cid(), t, at: Date.now(), src: "me" }) }); };
    $("v-coach").addEventListener("click", e => {
      const c = coachData(), id = x => e.target.closest(x);
      let b;
      if ((b = id("[data-memdel]"))) { if (state.memArm !== b.dataset.memdel) { state.memArm = b.dataset.memdel; renderCoachView(); return; } state.memArm = null; saveCoach({ mem: c.mem.filter(x => x.id !== b.dataset.memdel) }); }
      else if ((b = id("[data-logok]")) || (b = id("[data-logno]"))) { const ok = !!b.dataset.logok, lid = b.dataset.logok || b.dataset.logno; saveCoach({ log: c.log.map(l => l.id === lid ? { ...l, followed: l.followed === ok ? null : ok } : l) }); }
    });
  }

  // ---------- běh: statistiky, hlídací pravidla, report pro placené Gemini ----------
  const QUALITY_RE = /interval|tempo(?!\s*\d+:\d)(?!\s*\/)|tempov|rychl|úsek|usek|fartlek|kopc|\d+\s*[×x]\s*\d+/i;
  const LONG_RE = /long|dlouh/i;
  // rychlý trénink? rozhoduje nadpis; „nezrychluj“ nebo „žádná kvalita“ v textu lehkého běhu z něj rychlý neudělá
  const EASY_HEAD = /chill|lehk|regener|voln|rozjezd|long|dlouh|aerob/i, REPS_RE = /\d+\s*[×x]\s*\d+(?:[.,]\d+)?\s*(?:m|km|min)(?![a-zá-ž])/i;
  function isQuality(t) {
    t = String(t || "").replace(/nezrychl\S*|(?:žádn|bez)\S*\s+(?:kvalit|interval|temp|rychl)\S*/gi, " "); const head = t.split("\n")[0];
    return EASY_HEAD.test(head) && !QUALITY_RE.test(head) ? REPS_RE.test(t) : QUALITY_RE.test(t);
  }
  const runOf = k => { const l = (state.days[k] || {}).runLog; return l && (l.km > 0 || l.sec > 0) ? l : null; };
  const mrunOf = k => { const l = (state.days[k] || {}).morningRun; return l && (l.km > 0 || l.sec > 0) ? l : null; };
  const logsOf = (k, withMorning = true) => [withMorning && mrunOf(k) && { k, l: mrunOf(k), m: true }, runOf(k) && { k, l: runOf(k), m: false }].filter(Boolean);
  // ranní běhy se do hlídání objemu počítají, až jsou zapsané ve všech 3 předchozích týdnech (jinak falešný skok)
  const morningCounts = mon => [1, 2, 3].every(i => [0, 1, 2, 3, 4, 5, 6].some(j => mrunOf(addDays(mon, -7 * i + j))));
  const isLegs = k => { const p = planOf(k); return p.type === "gym" && /noh/i.test(p.label); };
  function runWeekKm(mon, upto, withMorning = true) { let km = 0, n = 0, mkm = 0; for (let i = 0; i < 7; i++) { const k = addDays(mon, i); if (upto && k > upto) break; logsOf(k, withMorning).forEach(x => { km += x.l.km || 0; n++; if (x.m) mkm += x.l.km || 0; }); } return { km: Math.round(km * 10) / 10, n, mkm: Math.round(mkm * 10) / 10 }; }
  // Ø km za 3 předchozí týdny (jen týdny se zápisem); null když jsou data jen z 1 týdne
  function runBaseKm(mon, withMorning = morningCounts(mon)) { const w = [1, 2, 3].map(i => runWeekKm(addDays(mon, -7 * i), null, withMorning)).filter(x => x.n); return w.length >= 2 ? w.reduce((a, x) => a + x.km, 0) / w.length : null; }
  const kmOfText = t => { const m = String(t || "").match(/(\d+(?:[.,]\d+)?)\s*km/i); return m ? Number(m[1].replace(",", ".")) : null; };
  // pravidla nad plánem týdne (z trenéra i z Gemini): objem +10 %, kvalita den po nohách, long run před nohama
  function planChecks(items) {
    const out = [], base = runBaseKm(mondayOf(items[0].key), false), sum = items.reduce((a, x) => a + (x.km ?? kmOfText(x.text) ?? 0), 0);
    const raceWk = state.settings.hmDate && mondayOf(state.settings.hmDate) === mondayOf(items[0].key);
    const rp = planWeek(items[0].key), limit = base == null ? null : Math.max(base * 1.1, rp ? rp.km : 0) + 1; // po odlehčovacím týdnu platí plán do závodu
    if (!raceWk && base != null && sum > limit) out.push("Plán má " + nf1.format(sum) + " km, hlavní běhy poslední 3 týdny Ø " + nf1.format(base) + " km (+" + nf0.format((sum / base - 1) * 100) + " %). Bezpečně je max +10 %.");
    const ph = racePhase(items[0].key), nq = items.filter(x => x.text && isQuality(x.text)).length;
    if (ph && ph.q === 0 && nq) out.push(ph.name + ": zatím všechno lehce, rychlé běhy až pak.");
    else if (ph && ph.q && nq > ph.q) out.push(ph.name + ": max " + ph.q + " " + (ph.q === 1 ? "kvalitní běh" : "kvalitní běhy") + " týdně, plán jich má " + nq + ".");
    if (ph && ph.id === "taper" && !raceWk && base != null && sum > base * 0.8) out.push("Před závodem dej o 20–40 % méně km než obvykle, ať jsi na závod odpočatý.");
    items.forEach(x => {
      if (!x.text) return;
      const dn = DAYS_SHORT[parseKey(x.key).getDay()];
      if (isQuality(x.text) && isLegs(addDays(x.key, -1))) out.push(dn + ": kvalitní běh hned den po nohách. Dej ho lehce, nebo ho posuň.");
      if ((LONG_RE.test(x.text) || (x.km ?? kmOfText(x.text) ?? 0) >= 14) && isLegs(addDays(x.key, 1))) out.push(dn + ": dlouhý běh den před nohama. Nohy pak půjdou hůř.");
    });
    return out;
  }
  const checksHtml = w => w.length ? `<div class="planwarn"><b>Hlídač:</b><ul>${w.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>` : "";
  function copyText(t, ok, fail) {
    const fb = () => { const ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); ok(); } catch (e) { fail(); } ta.remove(); };
    if (navigator.clipboard) navigator.clipboard.writeText(t).then(ok).catch(fb); else fb();
  }
  function geminiReport(mon) {
    const keys = runKeys(mon), tk = todayKey(), L = [];
    L.push("Ahoj, posílám data z mé aplikace. Naplánuj mi prosím běhy na týden " + fmtShort(mon) + " – " + fmtShort(addDays(mon, 6)));
    L.push("Běžecké dny: " + keys.map((k, i) => DAYS_SHORT[parseKey(k).getDay()] + " " + fmtShort(k) + " (" + PLAN[RUN_DAYS[i]].label + (PLAN[RUN_DAYS[i]].optional ? ", volitelný lehký" : "") + ")").join(", ") + ".");
    L.push("Posilovna: " + [0, 1, 2, 3, 4, 5, 6].map(i => addDays(mon, i)).filter(k => planOf(k).type === "gym").map(k => DAYS_SHORT[parseKey(k).getDay()] + " " + planOf(k).label).join(", ") + ".");
    if (state.settings.hmDate && state.settings.hmDate >= mon) L.push("Cíl: půlmaraton " + fmtDate(state.settings.hmDate) + " za " + fmtRace(hmGoalSec()) + (state.settings.hmCourse ? ". Trať: " + state.settings.hmCourse : "") + ".");
    L.push("", "Moje běhy za poslední 3 týdny:");
    let any = false;
    for (let i = 21; i >= 0; i--) {
      const k = addDays(tk, -i), d = state.days[k] || {}, l = runOf(k), o = runLogOut(l), mo = runLogOut(mrunOf(k));
      if (mo) { any = true; L.push("- " + DAYS_SHORT[parseKey(k).getDay()] + " " + fmtShort(k) + " ranní lehký běh → " + [mo.km && nf1.format(mo.km) + " km", mo.cas, mo.tempo, mo.tep && "tep " + mo.tep].filter(Boolean).join(", ")); }
      if (!o && !(planOf(k).type === "run" && d.run)) continue; any = true;
      L.push("- " + DAYS_SHORT[parseKey(k).getDay()] + " " + fmtShort(k) + (d.run ? " plán: " + d.run.replace(/\s*\n\s*/g, "; ").slice(0, 160) : "") + (o ? " → " + [o.km && nf1.format(o.km) + " km", o.cas, o.tempo, o.tep && "tep " + o.tep, o.pocit && "pocit " + o.pocit, o.z_hodinek, o.poznamka && "„" + o.poznamka + "“"].filter(Boolean).join(", ") : " → nezapsáno" + (d.training ? " (odběhnuto)" : "")));
    }
    if (!any) L.push("- zatím nic zapsaného");
    L.push("", "Km po týdnech (včetně ranních běhů): " + [5, 4, 3, 2, 1, 0].map(i => { const m = addDays(mondayOf(tk), -7 * i), w = runWeekKm(m); return fmtShort(m) + " " + nf1.format(w.km) + " km" + (w.mkm ? " (ranní " + nf1.format(w.mkm) + ")" : ""); }).join(" · "));
    const sl = [], en = []; for (let i = 0; i < 7; i++) { const d = state.days[addDays(tk, -i)] || {}, h = sleepHours(d.bed, d.wake); if (h != null) sl.push(h); if (d.energy) en.push(d.energy); }
    L.push("Posledních 7 dní: Ø spánek " + (sl.length ? fmtHM(avg(sl)) : "—") + ", Ø energie " + (en.length ? nf1.format(avg(en)) + "/5" : "—") + ".");
    L.push("", "Odpověz prosím přesně v tomto formátu, ať to aplikace rozdělí do dnů:", "Pondělí: název · km", "celý trénink (rozklus, hlavní část s tempem nebo tep. zónou, výklus)", "Čtvrtek: název · km", "…", "Sobota: název · km", "…");
    return L.join("\n");
  }
  // Přehled → Běh
  function renderRunCard() {
    const tk = todayKey(), mon = mondayOf(tk), cur = runWeekKm(mon), prev = runWeekKm(addDays(mon, -7));
    const weeks = [7, 6, 5, 4, 3, 2, 1, 0].map(i => { const m = addDays(mon, -7 * i); return { m, ...runWeekKm(m) }; });
    const all = [].concat(...Object.keys(state.days).sort().map(k => logsOf(k)));
    const last28 = all.filter(x => x.k > addDays(tk, -28)), paces = last28.map(x => paceOf(x.l)).filter(Boolean), hrs = last28.map(x => x.l.hr).filter(Boolean);
    const avg4 = weeks.slice(4).reduce((a, w) => a + w.km, 0) / 4;
    const pw = planWeek(mon), n3 = (l, v, sub) => `<div><small>${l}</small><b>${v}</b>${sub ? `<small>${sub}</small>` : ""}</div>`, mor = weeks.some(w => w.mkm);
    $("runNow").innerHTML = nf1.format(cur.km) + "<small>km</small>";
    $("runSide").innerHTML = pw && racePrep() ? `<b>plán ${nf1.format(pw.km)} km</b><small>minule ${nf1.format(prev.km)} km</small>` : `<b>minule ${nf1.format(prev.km)} km</b><small>${cur.n}× běh${cur.mkm ? ", z toho ranní " + nf1.format(cur.mkm) + " km" : ""}</small>`;
    $("runStats").innerHTML = n3("Ø tempo", paces.length ? fmtPace(avg(paces)) : "—", "28 dní") + n3("Ø tep", hrs.length ? nf0.format(avg(hrs)) : "—", "28 dní") + n3("Ø týden", nf1.format(avg4) + " km", "4 týdny");
    const mInc = morningCounts(mon), base = runBaseKm(mon, mInc), curV = runWeekKm(mon, null, mInc);
    $("runStatus").innerHTML = !all.length ? '<span class="status none">Sbírám data</span>' : base != null && curV.km > base * 1.1 + 1 ? '<span class="status warn">Objem roste o víc než 10 %</span>' : '<span class="status good">Objem v pohodě</span>';
    if (all.length) weekBars($("runChart"), weeks.map(w => ({ m: w.m, parts: [{ v: w.km - (w.mkm || 0), fill: "var(--good)" }, { v: w.mkm || 0, fill: "var(--soft)" }], label: w.km ? nf0.format(w.km) : "" })), { min: 5, aria: "Km po týdnech" }), mor && $("runChart").insertAdjacentHTML("beforeend", `<div class="legend"><span><i class="lg-bar" style="background:var(--good)"></i>hlavní běhy</span><span><i class="lg-bar" style="background:var(--soft)"></i>ranní</span></div>`);
    else $("runChart").innerHTML = `<p class="empty">Zatím žádné zapsané běhy. Po běhu dej na Dnes „Ze screenshotu“.</p>`;
    const best = min => { const c = all.filter(x => x.l.km >= min && paceOf(x.l)); return c.length ? c.reduce((a, x) => paceOf(x.l) < paceOf(a.l) ? x : a) : null; };
    const longest = all.filter(x => x.l.km).reduce((a, x) => !a || x.l.km > a.l.km ? x : a, null);
    const rt = (x, km) => x && fmtDur(Math.round(paceOf(x.l) * km)), sub = x => x ? fmtPace(paceOf(x.l)) + " · " + fmtShort(x.k) : "zatím nic", b5 = best(5), b10 = best(10), b21 = best(21);
    $("runRecs").innerHTML = n3("5 km", b5 ? rt(b5, 5) : "—", sub(b5)) + n3("10 km", b10 ? rt(b10, 10) : "—", sub(b10)) + (b21 ? n3("Půlka", rt(b21, HM_KM), sub(b21)) : "") + n3("Nejdelší", longest ? nf1.format(longest.l.km) + " km" : "—", longest ? fmtShort(longest.k) : "zatím nic");
    $("runList").innerHTML = all.length ? all.slice(-6).reverse().map(x => `<li><div class="sp"><span>${DAYS_SHORT[parseKey(x.k).getDay()]} ${fmtShort(x.k)}${x.m ? " <em>ranní</em>" : ""}${x.l.max ? " <em>na plno</em>" : ""}</span><span>${x.l.feel ? FEEL[x.l.feel] : ""}</span></div><div class="n4"><b class="bignum">${x.l.km ? nf1.format(x.l.km) : "—"}<small>km</small></b>${[["tempo", fmtPace(paceOf(x.l)).replace("/km", "")], ["čas", fmtDur(x.l.sec)], ["tep", x.l.hr]].map(v => `<div><small>${v[0]}</small><b>${v[1] || "—"}</b></div>`).join("")}</div></li>`).join("") : `<li class="empty">Zatím nic.</li>`;
    const f = runFitness(tk), ae = aerobic(tk);
    $("runTiles").innerHTML = `<div class="card tile"><span class="tl">Odhad půlky</span><span class="tv">${f && f.solid ? fmtRace(f.hm) : "—"}</span><em>${f && f.solid ? (state.settings.hmDate ? "cíl " + fmtRace(hmGoalSec()) : "půlmaraton teď") : "čeká na běh naplno"}</em></div><div class="card tile"><span class="tl">Tempo v klidu</span><span class="tv">${ae ? fmtPace(ae.now) : "—"}</span><em>${ae ? (ae.diff == null || Math.abs(ae.diff) < 1 ? "při tepu 150" : `<span class="wchg ${ae.diff <= 0 ? "good" : "warn"}">${Math.round(Math.abs(ae.diff))} s ${ae.diff <= 0 ? "rychleji" : "pomaleji"}</span> při tepu 150`) : "zapisuj tep"}</em></div>`;
  }

  // ---------- ranní běh (návyk rannibeh): day.morningRun = {km, sec, hr, note, extra, fromPhoto} ----------
  const MR_HABIT = "rannibeh";
  // popis „4 km, 5:30/km“, „3,5 km za 20 min“, „5 km 27:30 tep 150“ → {km, sec, hr}
  function parseRunText(t) {
    const s = String(t || "").replace(/,(?=\d)/g, "."), out = {};
    const km = s.match(/(\d+(?:\.\d+)?)\s*km(?!\s*\/)/i); if (km) out.km = Number(km[1]);
    const pace = s.match(/(\d{1,2}):(\d{2})\s*(?:min\s*)?\/\s*km/i) || s.match(/tempo\s*(\d{1,2}):(\d{2})/i);
    const tm = s.match(/(?:za|čas|cas)\s*(\d{1,2}(?::\d{2}){1,2})/i) || s.match(/(?:^|[\s,])(\d{1,2}:\d{2}(?::\d{2})?)(?!\s*(?:min\s*)?\/)(?![\d:])/);
    const mins = s.match(/(\d+(?:\.\d+)?)\s*(?:min|minut)(?!\s*\/)/i);
    if (tm) out.sec = parseDur(tm[1]); else if (mins) out.sec = Math.round(Number(mins[1]) * 60);
    if (!out.sec && pace && out.km) out.sec = Math.round((Number(pace[1]) * 60 + Number(pace[2])) * out.km);
    const hr = s.match(/(?:tep|hr|puls)\D{0,3}(\d{2,3})/i) || s.match(/(\d{2,3})\s*(?:tep|bpm)/i); if (hr) out.hr = Number(hr[1]);
    return out;
  }
  const mrSummary = l => [l.km && nf1.format(l.km) + " km", fmtDur(l.sec), fmtPace(paceOf(l)), l.hr && l.hr + " tep"].filter(Boolean).join(" · ");
  function mrBoxHtml(k) {
    if (k > todayKey()) return "";
    const l = mrunOf(k), open = state.mrOpen === k, dr = state.mrDraft || {};
    const head = `<div class="mrun-h"><span>${l ? "Ranní běh: <b>" + esc(mrSummary(l)) + "</b>" : "Zapiš ranní běh: km, tempo nebo screenshot"}</span><button type="button" class="btn ghost sm" data-mr="${open ? "close" : "open"}">${open ? "Zavřít" : l ? "Upravit" : "Zapsat"}</button></div>`;
    if (!open) return `<div class="mrun" id="mrunBox">${head}</div>`;
    const v = f => dr[f] != null ? dr[f] : f === "time" ? fmtDur(l && l.sec) : f === "km" ? (l && l.km) ?? "" : f === "hr" ? (l && l.hr) ?? "" : "";
    return `<div class="mrun open" id="mrunBox">${head}
      <div class="field"><label for="mrText">Popiš běh</label><input id="mrText" type="text" maxlength="200" placeholder="Např. 4 km, 5:30/km nebo 3,5 km za 20 min" value="${esc(dr.text ?? (l && l.note) ?? "")}"></div>
      <div class="fields fields3">
        <div class="field"><label for="mrKm">Km</label><input id="mrKm" type="number" inputmode="decimal" step="0.01" min="0" placeholder="—" value="${esc(v("km"))}"></div>
        <div class="field"><label for="mrTime">Čas</label><input id="mrTime" type="text" inputmode="numeric" placeholder="22:00" value="${esc(v("time"))}"></div>
        <div class="field"><label for="mrHr">Ø tep</label><input id="mrHr" type="number" inputmode="numeric" min="0" placeholder="—" value="${esc(v("hr"))}"></div>
      </div>
      ${l && l.extra ? `<div class="hint mrextra">Z hodinek: ${esc(l.extra)}</div>` : ""}
      <div class="mrun-b"><button type="button" class="btn sm" data-mr="save">Uložit</button><button type="button" class="btn ghost sm" data-mr="photo">Ze screenshotu</button>${l ? `<button type="button" class="btn ghost sm${state.mrDelArm ? " armed" : ""}" data-mr="del">${state.mrDelArm ? "Opravdu smazat?" : "Smazat"}</button>` : ""}</div>
      <div class="hint" id="mrMsg">${esc(state.mrMsg || "")}</div></div>`;
  }
  function mrKeepDraft() {
    if (!$("mrText")) return;
    state.mrDraft = { text: $("mrText").value, km: $("mrKm").value, time: $("mrTime").value, hr: $("mrHr").value };
  }
  function mrRerender() { renderHabitBox(state.key); }
  function mrSave(k) {
    mrKeepDraft();
    const dr = state.mrDraft || {}, fromText = parseRunText(dr.text);
    const km = num(dr.km) || fromText.km || null, sec = fixDur(parseDur(dr.time), km) || fromText.sec || null, hr = num(dr.hr) || fromText.hr || null;
    if (!km && !sec) { state.mrMsg = "Napiš aspoň km nebo čas (např. „4 km, 5:30/km“)."; mrRerender(); return; }
    const prev = mrunOf(k) || (state.days[k] || {}).morningRun || {};
    const l = { ...prev, km: km ? Math.round(km * 100) / 100 : null, sec, hr: hr ? Math.round(hr) : null, note: (dr.text || "").trim().slice(0, 200) || null };
    patchDay({ morningRun: l, habits: { [MR_HABIT]: true } }, true, k);
    state.mrOpen = null; state.mrDraft = null; state.mrMsg = ""; state.mrDelArm = false;
    showSave("Ranní běh zapsán ✓ " + mrSummary(l));
    renderToday();
  }
  async function mrFromPhoto(files) {
    const ai = coachAI(), list = Array.from(files || []).slice(0, 3); if (!list.length) return;
    if (!ai || !ai.runFromImages) { state.mrMsg = coachErrText(); mrRerender(); return; }
    mrKeepDraft(); state.mrMsg = "Čtu běh ze screenshotu…"; mrRerender();
    try {
      const imgs = []; for (const f of list) imgs.push(await compressImage(f, 1600));
      const r = await ai.runFromImages(imgs);
      if (!r.isRun || !(r.km || r.time)) { state.mrMsg = "Na obrázku jsem nenašel záznam běhu."; mrRerender(); return; }
      const k = state.key, extra = [r.hrMax && "max tep " + r.hrMax, r.cadence && "kadence " + r.cadence, r.elevation && "převýšení " + r.elevation + " m", r.splits && "úseky: " + r.splits, r.other].filter(Boolean).join(" · ") || null;
      const prev = (state.days[k] || {}).morningRun || {};
      patchDay({ morningRun: { ...prev, extra, fromPhoto: true } }, true, k);
      state.mrDraft = { ...(state.mrDraft || {}), km: r.km ? String(Math.round(r.km * 100) / 100) : "", time: fmtDur(parseDur(r.time)) || "", hr: r.hr ? String(Math.round(r.hr)) : "" };
      state.mrMsg = "Načteno ✓ Zkontroluj a dej Uložit." + (r.date && r.date !== k ? " Pozor: na obrázku je datum " + fmtShort(r.date) + "." : "");
    } catch (e) { state.mrMsg = coachErrText(e); }
    $("mr-photo").value = ""; mrRerender();
  }
  function bindMorningRun() {
    $("habitBox").addEventListener("click", e => {
      const b = e.target.closest("[data-mr]"); if (!b) return;
      const k = state.key, a = b.dataset.mr;
      if (a === "open") { state.mrOpen = k; state.mrDraft = null; state.mrMsg = ""; state.mrDelArm = false; mrRerender(); const t = $("mrText"); if (t && !mrunOf(k)) t.focus(); }
      else if (a === "close") { state.mrOpen = null; state.mrDraft = null; mrRerender(); }
      else if (a === "save") mrSave(k);
      else if (a === "photo") { mrKeepDraft(); $("mr-photo").click(); }
      else if (a === "del") {
        if (!state.mrDelArm) { mrKeepDraft(); state.mrDelArm = true; mrRerender(); return; }
        patchDay({ morningRun: null, habits: { [MR_HABIT]: false } }, true, k);
        state.mrOpen = null; state.mrDraft = null; state.mrDelArm = false; showSave("Ranní běh smazán"); renderToday();
      }
    });
    $("habitBox").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.closest("#mrunBox input")) { e.preventDefault(); mrSave(state.key); } });
    $("habitBox").addEventListener("input", e => { if (e.target.id === "mrText") { const p = parseRunText(e.target.value); if (p.km && !$("mrKm").value) $("mrKm").placeholder = nf1.format(p.km); if (p.sec && !$("mrTime").value) $("mrTime").placeholder = fmtDur(p.sec); } });
    $("mr-photo").addEventListener("change", e => mrFromPhoto(e.target.files));
  }

  // ---------- PLÁN TÝDNE: přehled dnů, přesun / kopie / úprava cviků, běh, prohození dnů, Zpět ----------
  const PV_WD = [1, 2, 3, 4, 5, 6, 0];
  const clone = v => v == null ? null : JSON.parse(JSON.stringify(v));
  const dayLabel = k => DAYS_SHORT[parseKey(k).getDay()] + " " + fmtShort(k);
  // slot = {k} (jen tento týden, konkrétní den) nebo {dn} (natrvalo, den v týdnu)
  const slotIds = sl => sl.k ? exIdsFor(sl.k) : planExIds(sl.dn);
  const slotName = sl => sl.k ? dayLabel(sl.k) : DAYS_CS[sl.dn];
  // snímek pro Zpět: dny (ex, lifts, plan, run) + plán natrvalo a definice cviků
  function pvSnap(keys) {
    const ks = Array.from(new Set(keys));
    return { s: { planEx: clone(state.settings.planEx || null), exDefs: clone(state.settings.exDefs || null) },
      d: ks.map(k => { const d = state.days[k] || {}; return [k, { ex: clone(d.ex ?? null), lifts: clone(d.lifts || {}), plan: d.plan ?? null, run: d.run ?? null }]; }) };
  }
  const snapKeys = (...ks) => [].concat(...ks.filter(Boolean).map(weekKeys), weekKeys(todayKey()), weekKeys(addDays(todayKey(), 7)));
  let undoTimer = null;
  function undoOffer(msg, snap) {
    state.undo = snap; $("undoTxt").textContent = msg; $("undoBar").hidden = false;
    clearTimeout(undoTimer); undoTimer = setTimeout(() => { $("undoBar").hidden = true; state.undo = null; }, 8000);
  }
  function undoApply() {
    const sn = state.undo; if (!sn) return;
    flushSave(); clearTimeout(undoTimer); $("undoBar").hidden = true; state.undo = null;
    if (sn.fn) { sn.fn(); return; }
    sn.d.forEach(([k, f]) => {
      const cur = state.days[k] || {}, lifts = { ...f.lifts };
      Object.keys(cur.lifts || {}).forEach(id => { if (!(id in lifts)) lifts[id] = null; });
      if (!state.days[k] && f.ex == null && f.plan == null && f.run == null && !Object.keys(lifts).length) return;
      const same = JSON.stringify(cur.ex ?? null) === JSON.stringify(f.ex) && JSON.stringify(cur.lifts || {}) === JSON.stringify(f.lifts) && (cur.plan ?? null) === f.plan && (cur.run ?? null) === f.run;
      if (!same) { patchDay({ ex: f.ex, plan: f.plan, run: f.run }, true, k); state.days[k].lifts = lifts; patchDay({}, true, k); }
    });
    state.exKey = null; state.formKey = null;
    saveSettingsPatch({ planEx: sn.s.planEx, exDefs: sn.s.exDefs }, "Vráceno zpět");
  }
  // změna seznamů cviků ve více slotech najednou (natrvalo promítne i do úprav „jen tento týden“ v tomto a příštím týdnu)
  function pvEdit(changes) {
    flushSave();
    const perm = changes.filter(c => c.sl.dn != null);
    changes.filter(c => c.sl.k).forEach(c => patchDay({ ex: c.fn(exIdsFor(c.sl.k).slice()) }, true, c.sl.k));
    if (perm.length) {
      const pe = { ...(state.settings.planEx || {}) };
      perm.forEach(c => { pe[c.sl.dn] = c.fn(planExIds(c.sl.dn).slice()); });
      weekKeys(todayKey()).concat(weekKeys(addDays(todayKey(), 7))).forEach(x => {
        const ov = (state.days[x] || {}).ex; if (!Array.isArray(ov)) return;
        let l = ov.slice(); perm.forEach(c => { if (planKey(x) === c.sl.dn) l = c.fn(l); });
        if (JSON.stringify(l) !== JSON.stringify(ov)) patchDay({ ex: l }, true, x);
      });
      saveSettingsPatch({ planEx: pe });
    }
    state.exKey = null;
  }
  // zápis váhy jde s cvikem (jen u konkrétních dnů)
  function moveLift(id, from, to) {
    const l = ((state.days[from] || {}).lifts || {})[id];
    if (!l || l.w == null || (((state.days[to] || {}).lifts || {})[id] || {}).w != null) return false;
    patchDay({ lifts: { [id]: { ...l } } }, true, to);
    patchDay({ lifts: { [id]: null } }, true, from);
    return true;
  }
  function exMove(id, from, to) {
    const snap = pvSnap(snapKeys(from.k, to.k));
    pvEdit([{ sl: from, fn: l => l.filter(x => x !== id) }, { sl: to, fn: l => l.includes(id) ? l : l.concat(id) }]);
    const moved = from.k && to.k ? moveLift(id, from.k, to.k) : false;
    afterPlanChange(EX[id].name + " → " + slotName(to) + (moved ? " (i se zápisem)" : ""), snap);
  }
  function exCopy(id, from, to) {
    if (slotIds(to).includes(id)) { showSave(slotName(to) + " už tenhle cvik má"); return; }
    const snap = pvSnap(snapKeys(from.k, to.k));
    pvEdit([{ sl: to, fn: l => l.concat(id) }]);
    afterPlanChange(EX[id].name + " zkopírován na " + slotName(to), snap);
  }
  function exRemove(id, sl) {
    const snap = pvSnap(snapKeys(sl.k));
    pvEdit([{ sl, fn: l => l.filter(x => x !== id) }]);
    afterPlanChange(EX[id].name + " odebrán (" + slotName(sl) + ")", snap);
  }
  function exShift(id, sl, dir) {
    const snap = pvSnap(snapKeys(sl.k));
    pvEdit([{ sl, fn: l => { const i = l.indexOf(id), j = i + dir; if (i < 0 || j < 0 || j >= l.length) return l; [l[i], l[j]] = [l[j], l[i]]; return l; } }]);
    afterPlanChange(null, snap);
  }
  // nový cvik nebo existující podle názvu (stejný název = společná historie)
  function ensureEx(name, sets, since) {
    let id = exByName(name);
    if (!id) { id = "x" + Date.now().toString(36); state.settings = { ...state.settings, exDefs: { ...(state.settings.exDefs || {}), [id]: { name, sets: sets || S2, custom: true, since } } }; syncEx(); }
    return id;
  }
  function afterPlanChange(msg, snap) {
    trackSave(store.saveSettings(state.settings)).catch(e => showSave("Chyba: " + (e.code || e.message)));
    state.pvSel = null; state.formKey = null; state.exKey = null; state.exOpen = null;
    if (msg) undoOffer(msg, snap);
    renderCurrent();
  }
  function pvSlots() {
    const perm = state.pvScope === "perm", mon = state.pvMon || mondayOf(todayKey());
    return PV_WD.map((wd, i) => perm ? { dn: wd, p: PLAN[wd], key: "dn" + wd } : { k: addDays(mon, i), p: planOf(addDays(mon, i)), key: addDays(mon, i) });
  }
  const findSlot = key => pvSlots().find(s => s.key === key);
  function pvChips(act, sl, id) {
    return `<div class="daychips">${pvSlots().filter(s => s.key !== sl.key).map(s => `<button type="button" class="daychip${s.p.type === "gym" ? "" : " run"}" data-pv="${act}" data-to="${s.key}"${id ? ` data-id="${id}"` : ""}><b>${s.k ? dayLabel(s.k) : DAYS_SHORT[s.dn]}</b><small>${esc(s.p.label)}</small></button>`).join("")}</div>`;
  }
  function renderPlan() {
    const box = $("pvDays");
    if (box.contains(document.activeElement) && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
    syncEx();
    const perm = state.pvScope === "perm", mon = state.pvMon || (state.pvMon = mondayOf(todayKey())), sel = state.pvSel || {}, tk = todayKey();
    $("pvTitle").textContent = perm ? "Každý týden" : fmtShort(mon) + " – " + fmtShort(addDays(mon, 6)) + (mon === mondayOf(tk) ? " · tento týden" : mon === addDays(mondayOf(tk), 7) ? " · příští týden" : "");
    $("pvPrev").disabled = perm; $("pvNext").disabled = perm || mon >= addDays(mondayOf(tk), 7);
    document.querySelectorAll("#pvScope button").forEach(b => b.setAttribute("aria-pressed", b.dataset.scope === (perm ? "perm" : "week")));
    $("pvHint").textContent = perm ? "Změny platí pro každý týden. Zapsané váhy zůstávají, kde jsou." : "Změny platí jen pro tento týden (třeba zabraný stroj). Zapsaná váha jde s cvikem.";
    $("pvPlanWeek").hidden = perm;
    box.innerHTML = pvSlots().map(sl => {
      const ids = slotIds(sl), p = sl.p, d = sl.k ? state.days[sl.k] || {} : {}, swapped = sl.k && planKey(sl.k) !== parseKey(sl.k).getDay();
      const head = `<div class="pvhead"><div><b>${sl.k ? dayLabel(sl.k) : DAYS_CS[sl.dn][0].toUpperCase() + DAYS_CS[sl.dn].slice(1)}</b>${sl.k === tk ? ' <span class="pill opt">dnes</span>' : ""}<small>${p.type === "gym" ? "Gym" : "Běh"} · ${esc(p.label)}${swapped ? " · prohozeno" : ""}</small></div>${sl.k ? `<button type="button" class="btn ghost sm" data-pv="swapopen" data-slot="${sl.key}" aria-pressed="${sel.type === "swap" && sel.slot === sl.key}">⇄ Prohodit</button>` : ""}</div>`;
      const swap = sel.type === "swap" && sel.slot === sl.key ? `<div class="pvsheet"><small>Prohodit celý den s… (trénink i běh se vymění)</small>${pvChips("swap", sl)}</div>` : "";
      let run = "";
      if (p.type === "run") {
        const open = sel.type === "run" && sel.slot === sl.key;
        run = sl.k ? `<button type="button" class="pvrun" data-pv="runopen" data-slot="${sl.key}"><span>${runTextOf(sl.k) ? esc(runTextOf(sl.k).split("\n")[0].slice(0, 80)) : "Běh zatím nenaplánovaný"}</span><i>✎</i></button>`
          + (open ? `<div class="pvsheet"><div class="field"><label for="pvRunText">Plán běhu</label><textarea id="pvRunText" rows="4">${esc(runTextOf(sl.k) || "")}</textarea></div><div class="exbtns"><button type="button" class="btn sm" data-pv="runsave" data-slot="${sl.key}">Uložit</button><button type="button" class="btn ghost sm" data-pv="close">Zavřít</button></div><small>Přesunout běh na jiný den (vymění se s tréninkem toho dne):</small>${pvChips("swap", sl)}</div>` : "")
          : `<p class="pvnote">Běhy se plánují po týdnech (přepni na Tento týden).</p>`;
      }
      const exs = ids.map((id, i) => {
        const e = EX[id], open = sel.type === "ex" && sel.slot === sl.key && sel.id === id, lw = sl.k ? ((d.lifts || {})[id] || {}) : {};
        const row = `<button type="button" class="pvex${open ? " on" : ""}" data-pv="exopen" data-slot="${sl.key}" data-id="${id}"><span>${esc(e.name)}</span><small>${lw.w != null ? fmtLift({ w: lw.w, r: lw.r }) + " ✓" : esc(e.sets)}</small><i>⋯</i></button>`;
        if (!open) return row;
        const mode = sel.mode || "menu";
        let body = `<div class="pvacts"><button type="button" class="btn ghost sm" data-pv="mode" data-mode="move" aria-pressed="${mode === "move"}">Přesunout na…</button><button type="button" class="btn ghost sm" data-pv="mode" data-mode="copy" aria-pressed="${mode === "copy"}">Zkopírovat i na…</button>
          <button type="button" class="btn ghost sm" data-pv="up" ${i === 0 ? "disabled" : ""}>↑</button><button type="button" class="btn ghost sm" data-pv="down" ${i === ids.length - 1 ? "disabled" : ""}>↓</button>
          <button type="button" class="btn ghost sm" data-pv="mode" data-mode="edit" aria-pressed="${mode === "edit"}">Upravit</button><button type="button" class="btn ghost sm${mode === "del" ? " armed" : ""}" data-pv="del">${mode === "del" ? "Opravdu odebrat?" : "Odebrat"}</button></div>`;
        if (mode === "move" || mode === "copy") body += `<small>${mode === "move" ? "Kam ho přesunout:" : "Kam ho přidat (zůstane i tady, historie je společná):"}</small>` + pvChips(mode, sl, id);
        if (mode === "edit") body += `<div class="exform"><div class="field"><label for="edName">Název</label><input id="edName" type="text" maxlength="60" value="${esc(e.name)}"></div><div class="field"><label for="edSets">Série</label><input id="edSets" type="text" maxlength="40" value="${esc(e.sets)}"></div><div class="exbtns"><button type="button" class="btn sm" data-pv="editsave">Uložit</button></div><small>Změna platí všude, kde cvik máš. Historie zůstane.</small></div>`;
        return row + `<div class="pvsheet">${body}</div>`;
      }).join("");
      const addOpen = sel.type === "add" && sel.slot === sl.key;
      const opts = Object.keys(EX).filter(id => !ids.includes(id)).map(id => EX[id].name).sort((a, b) => a.localeCompare(b, "cs"));
      const add = addOpen ? `<div class="pvsheet exform"><div class="field"><label for="pvAdName">Cvik</label><input id="pvAdName" type="text" maxlength="60" list="pvAdList" placeholder="Vyber ze seznamu nebo napiš nový" autocomplete="off"><datalist id="pvAdList">${opts.map(n => `<option value="${esc(n)}"></option>`).join("")}</datalist></div><div class="field"><label for="pvAdSets">Série</label><input id="pvAdSets" type="text" maxlength="40" value="${esc(S2)}"></div><div class="exbtns"><button type="button" class="btn sm" data-pv="addsave" data-slot="${sl.key}">Přidat</button><button type="button" class="btn ghost sm" data-pv="close">Zrušit</button></div><small>Cvik ze seznamu má společnou historii.</small></div>`
        : `<button type="button" class="pvadd" data-pv="addopen" data-slot="${sl.key}">+ Přidat cvik</button>`;
      return `<div class="pvday${sl.k === tk ? " today" : ""}${p.type === "run" ? " isrun" : ""}" data-slot="${sl.key}">${head}${swap}${run}${exs}${add}</div>`;
    }).join("");
    const over = perm ? Object.keys(state.settings.planEx || {}).length : pvSlots().some(s => Array.isArray((state.days[s.k] || {}).ex) || planKey(s.k) !== parseKey(s.k).getDay());
    $("pvReset").hidden = !over;
    $("pvReset").textContent = perm ? "Vrátit původní plán (natrvalo)" : "Vrátit tento týden na plán";
  }
  function openPlan(fromView) { $("weekBox").hidden = true; state.pvFrom = fromView || state.view; state.pvSel = null; state.pvMon = mondayOf(state.view === "today" ? state.key : todayKey()); if (state.pvMon > addDays(mondayOf(todayKey()), 7)) state.pvMon = mondayOf(todayKey()); show("plan"); }
  function bindPlan() {
    $("pvBack").onclick = () => show(state.pvFrom && state.pvFrom !== "plan" ? state.pvFrom : "today");
    $("pvPrev").onclick = () => { state.pvMon = addDays(state.pvMon, -7); state.pvSel = null; renderPlan(); };
    $("pvNext").onclick = () => { state.pvMon = addDays(state.pvMon, 7); state.pvSel = null; renderPlan(); };
    $("pvScope").addEventListener("click", e => { const b = e.target.closest("[data-scope]"); if (!b) return; state.pvScope = b.dataset.scope; state.pvSel = null; renderPlan(); });
    $("pvPlanWeek").onclick = () => openWeekBox(state.pvMon);
    $("pvReset").onclick = () => {
      const perm = state.pvScope === "perm", slots = pvSlots(), snap = pvSnap(snapKeys(slots[0].k));
      flushSave();
      if (perm) saveSettingsPatch({ planEx: {} });
      else { slots.forEach(s => { if (Array.isArray((state.days[s.k] || {}).ex)) patchDay({ ex: null }, true, s.k); }); resetWeekPlan(slots[0].k); }
      afterPlanChange(perm ? "Plán vrácen na původní" : "Týden vrácen na plán", snap);
    };
    $("undoBtn").onclick = undoApply;
    $("pvDays").addEventListener("click", e => {
      const b = e.target.closest("[data-pv]"); if (!b || b.disabled) return;
      const a = b.dataset.pv, sel = state.pvSel || {};
      const slot = findSlot(b.dataset.slot || sel.slot), toSlot = b.dataset.to ? findSlot(b.dataset.to) : null;
      const rer = () => renderPlan();
      if (a === "close") { state.pvSel = null; return rer(); }
      if (a === "exopen") { state.pvSel = sel.type === "ex" && sel.slot === b.dataset.slot && sel.id === b.dataset.id ? null : { type: "ex", slot: b.dataset.slot, id: b.dataset.id, mode: "menu" }; return rer(); }
      if (a === "mode") { state.pvSel = { ...sel, mode: sel.mode === b.dataset.mode ? "menu" : b.dataset.mode }; rer(); if (b.dataset.mode === "edit" && $("edName")) $("edName").focus(); return; }
      if (a === "addopen") { state.pvSel = { type: "add", slot: b.dataset.slot }; rer(); $("pvAdName").focus(); return; }
      if (a === "runopen") { state.pvSel = sel.type === "run" && sel.slot === b.dataset.slot ? null : { type: "run", slot: b.dataset.slot }; return rer(); }
      if (a === "swapopen") { state.pvSel = sel.type === "swap" && sel.slot === b.dataset.slot ? null : { type: "swap", slot: b.dataset.slot }; return rer(); }
      if (a === "swap" && slot && toSlot) { const snap = pvSnap(snapKeys(slot.k)); swapPlan(slot.k, toSlot.k); afterPlanChange("Prohozeno: " + dayLabel(slot.k) + " ↔ " + dayLabel(toSlot.k), snap); return; }
      if (a === "runsave" && slot) { const rt = $("pvRunText").value.trim(); patchDay({ run: rt && rt !== sessTxt(sessionFor(slot.k)) ? rt : null }, true, slot.k); state.pvSel = null; state.formKey = null; showSave("Běh uložen ✓"); return rer(); }
      if (a === "move" && slot && toSlot) return exMove(b.dataset.id, slot, toSlot);
      if (a === "copy" && slot && toSlot) return exCopy(b.dataset.id, slot, toSlot);
      if (a === "up" || a === "down") return exShift(sel.id, slot, a === "up" ? -1 : 1);
      if (a === "del") { if (sel.mode !== "del") { state.pvSel = { ...sel, mode: "del" }; return rer(); } return exRemove(sel.id, slot); }
      if (a === "editsave") { const snap = pvSnap(snapKeys()); state.pvSel = null; saveExEdit(sel.id); undoOffer("Cvik upraven", snap); return; }
      if (a === "addsave" && slot) {
        const name = $("pvAdName").value.trim().replace(/\s+/g, " ").slice(0, 60); if (!name) { $("pvAdName").focus(); return; }
        if (slotIds(slot).includes(exByName(name))) { showSave(slotName(slot) + " už tenhle cvik má"); return; }
        const snap = pvSnap(snapKeys(slot.k)), id = ensureEx(name, $("pvAdSets").value.trim().slice(0, 40) || S2, slot.k || todayKey());
        pvEdit([{ sl: slot, fn: l => l.includes(id) ? l : l.concat(id) }]);
        afterPlanChange(EX[id].name + " přidán (" + slotName(slot) + ")", snap);
      }
    });
    $("pvDays").addEventListener("keydown", e => {
      if (e.key !== "Enter") return;
      if (e.target.id === "pvAdName" || e.target.id === "pvAdSets") { e.preventDefault(); e.target.blur(); const b = $("pvDays").querySelector('[data-pv="addsave"]'); if (b) b.click(); }
      if (e.target.id === "edName" || e.target.id === "edSets") { e.preventDefault(); e.target.blur(); const b = $("pvDays").querySelector('[data-pv="editsave"]'); if (b) b.click(); }
    });
  }

  // ---------- pauza: Nastavení + banner a trénink na Dnes ----------
  const VAC_TYPES = [["gym", "Posilovna"], ["doma", "Doma"], ["beh", "Běh"], ["chuze", "Chůze"], ["sport", "Jiný sport"]];
  function vacWeekCount(k) { const mon = mondayOf(k); let n = 0; for (let i = 0; i < 7; i++) { const x = addDays(mon, i); if (isVac(x) && (state.days[x] || {}).training) n++; } return n; }
  function renderPauseBanner(k) {
    const p = pauseOf(k), b = $("pauseBanner"), v = !!p && p.type === "visit";
    $("visitStart").hidden = !!p || k < addDays(todayKey(), -1);
    $("visitBox").hidden = !v; $("visitMore").hidden = !v || !p.to || !!pauseOf(addDays(p.to, 1));
    if (v) { const f = currentDay().visitFood; $("visitBox").querySelectorAll("[data-vf]").forEach(x => x.setAttribute("aria-pressed", x.dataset.vf === f)); }
    if (!p) { b.hidden = true; return; }
    b.hidden = false;
    const n = daysBetween(p.from, k) + 1;
    $("pauseTxt").innerHTML = p.type === "sick" ? `<b>Nemoc · den ${n}</b><small>Žádný trénink, série se nepřeruší. Uzdrav se.</small>`
      : v ? `<b>Návštěva${p.to && p.to > k ? " do " + fmtShort(p.to) : ""}</b><small>Den se nehodnotí a série se nepřeruší. Co stihneš, to zapiš.</small>`
      : `<b>Dovolená${p.to ? " do " + fmtShort(p.to) : ""}</b><small>Trénink cokoli ${vacWeekCount(k)}/${p.perWeek || 3} tento týden · série se nepřeruší</small>`;
    $("pauseEnd").textContent = p.type === "sick" ? "Už jsem zdravý" : v ? (p.from >= k ? "Zrušit" : "Ukončit") : "Ukončit dovolenou";
    $("pauseEnd").hidden = !v && k !== todayKey();
  }
  // návštěva jedním klepnutím: jen tenhle den, „+1 den“ ji prodlouží
  function startVisit(k) { if (!pauseOf(k)) saveSettingsPatch({ pauses: pausesAll().concat({ id: "p" + Date.now().toString(36), type: "visit", from: k, to: k, perWeek: null }) }, "Návštěva zapnutá. V klidu si to užij."); }
  function extendVisit(p) { const to = addDays(p.to, 1); if (!pauseOf(to)) saveSettingsPatch({ pauses: pausesAll().map(x => x.id === p.id ? { ...x, to } : x) }, "Návštěva do " + fmtShort(to)); }
  function endPause(p, tk = todayKey()) {
    const list = pausesAll().slice(), i = list.findIndex(x => x.id === p.id); if (i < 0) return;
    if (p.from >= tk) list.splice(i, 1); else list[i] = { ...p, to: addDays(tk, -1) };
    saveSettingsPatch({ pauses: list }, p.type === "sick" ? "Vítej zpět! Prvních pár dní lehčeji." : p.type === "visit" ? "Návštěva ukončena. Jedeme dál!" : "Dovolená ukončena. Vítej zpět!");
  }
  function renderPauseTrain(k, d) {
    const p = pauseOf(k), box = $("pauseTrain");
    if (!p || p.type === "visit") { box.hidden = true; return false; }
    box.hidden = false;
    if (p.type === "sick") {
      box.innerHTML = `<p class="pt-h">Dnes žádný trénink</p><p class="pt-s">Jaké máš příznaky?</p>
        <div class="pt-ch"><button type="button" class="daychip" data-sick="neck" aria-pressed="${d.sick === "neck"}"><b>Jen nad krkem</b><small>rýma, bolest v krku</small></button><button type="button" class="daychip" data-sick="body" aria-pressed="${d.sick === "body"}"><b>Celé tělo</b><small>horečka, kašel, únava</small></button></div>
        <p class="pt-s">${d.sick === "neck" ? "Lehká procházka 20–30 min je ok. Žádný gym ani běh." : d.sick === "body" ? "Klid. Žádný pohyb, spi a pij." : ""}</p>`;
      return true;
    }
    box.innerHTML = `<p class="pt-h">Dovolená · trénink cokoli</p><p class="pt-s">${vacWeekCount(k)}/${p.perWeek || 3} tento týden. Co jsi dnes dal?</p>
      <div class="pt-ch">${VAC_TYPES.map(([v, t]) => `<button type="button" class="daychip" data-vac="${v}" aria-pressed="${d.training && d.vacTrain === v}"><b>${t}</b></button>`).join("")}</div>
      ${d.training && d.vacTrain === "gym" ? `<p class="pt-s">Váhy můžeš zapsat níž. Do progrese se nepočítají (jiné stroje).</p>` : ""}`;
    return true;
  }
  function renderPauseSettings() {
    const tk = todayKey(), cur = pauseOf(tk), list = pausesAll().slice().sort((a, b) => b.from.localeCompare(a.from));
    $("psNow").innerHTML = cur ? `<b>Teď: ${PAUSE_NAME[cur.type]}</b> od ${fmtShort(cur.from)}${cur.to ? " do " + fmtShort(cur.to) : ""} <button type="button" class="btn sm" data-psend="${cur.id}">${cur.type === "sick" ? "Už jsem zdravý" : "Ukončit"}</button>` : "";
    $("psNow").hidden = !cur;
    const type = state.psType || "sick";
    document.querySelectorAll("#psType button").forEach(b => b.setAttribute("aria-pressed", b.dataset.t === type));
    $("psToWrap").querySelector("label").textContent = type === "sick" ? "Do (nepovinné)" : type === "visit" ? "Do (prázdné = 1 den)" : "Do";
    $("psPerWrap").hidden = type !== "vac";
    if (!$("psFrom").value) $("psFrom").value = tk;
    $("psList").innerHTML = list.length ? list.slice(0, 6).map(p => `<li><span>${PAUSE_NAME[p.type]} · ${fmtShort(p.from)} – ${p.to ? fmtShort(p.to) : "teď"}</span><button type="button" class="linkbtn del${state.psArm === p.id ? " armed" : ""}" data-psdel="${p.id}">${state.psArm === p.id ? "Opravdu smazat?" : "Smazat"}</button></li>`).join("") : `<li class="empty">Zatím žádná pauza.</li>`;
  }
  function bindPause() {
    $("pauseEnd").onclick = () => { const k = state.key, p = pauseOf(k); if (p) endPause(p, p.type === "visit" ? k : todayKey()); };
    $("visitStart").onclick = () => { sheet("modeSheet", false); startVisit(state.key); };
    $("visitMore").onclick = () => { const p = pauseOf(state.key); if (p && p.type === "visit") extendVisit(p); };
    $("visitBox").addEventListener("click", e => { const b = e.target.closest("[data-vf]"); if (!b) return; patchDay({ visitFood: currentDay().visitFood === b.dataset.vf ? null : b.dataset.vf }, true); renderToday(); });
    $("pauseTrain").addEventListener("click", e => {
      const s = e.target.closest("[data-sick]"), v = e.target.closest("[data-vac]"), d = currentDay();
      if (s) { patchDay({ sick: d.sick === s.dataset.sick ? null : s.dataset.sick }, true); renderToday(); }
      if (v) { const off = d.training && d.vacTrain === v.dataset.vac; patchDay({ vacTrain: off ? null : v.dataset.vac, training: !off }, true); renderToday(); }
    });
    $("psType").addEventListener("click", e => { const b = e.target.closest("[data-t]"); if (!b) return; state.psType = b.dataset.t; renderPauseSettings(); });
    $("psSave").onclick = () => {
      const type = state.psType || "sick", from = $("psFrom").value || todayKey(), to = $("psTo").value || (type === "visit" ? from : null);
      if (type === "vac" && !to) { $("psMsg").textContent = "U dovolené vyplň, do kdy."; return; }
      if (to && to < from) { $("psMsg").textContent = "Konec je před začátkem."; return; }
      const clash = pausesAll().find(p => from <= (p.to || "9999") && (to || "9999") >= p.from);
      if (clash) { $("psMsg").textContent = "Překrývá se s pauzou " + PAUSE_NAME[clash.type] + " od " + fmtShort(clash.from) + " Nejdřív ji ukonči nebo smaž."; return; }
      const p = { id: "p" + Date.now().toString(36), type, from, to, perWeek: type === "vac" ? Number($("psPer").value) || 3 : null };
      $("psMsg").textContent = ""; $("psTo").value = "";
      saveSettingsPatch({ pauses: pausesAll().concat(p) }, type === "sick" ? "Režim nemoc zapnutý. Uzdrav se!" : type === "visit" ? "Návštěva nastavená ✓" : "Dovolená nastavená ✓");
    };
    $("pauseCard").addEventListener("click", e => {
      const en = e.target.closest("[data-psend]"); if (en) { const p = pausesAll().find(x => x.id === en.dataset.psend); if (p) endPause(p); return; }
      const dl = e.target.closest("[data-psdel]"); if (!dl) return;
      if (state.psArm !== dl.dataset.psdel) { state.psArm = dl.dataset.psdel; renderPauseSettings(); return; }
      state.psArm = null; saveSettingsPatch({ pauses: pausesAll().filter(p => p.id !== dl.dataset.psdel) }, "Pauza smazána");
    });
  }

  // ---------- Dnes: hotové karty se sbalí do jednoho řádku (rozhodne se při otevření dne, ne během psaní) ----------
  // karty na Dnes se sbalují jen ručně; stav se pamatuje v telefonu (localStorage tvt-folds2)
  const FOLDS = { rano: "ranoCard", train: "trainCard", food: "foodCard", climb: "climbCard", hab: "habitCard" };
  let foldMem = null;
  const folds = () => { if (!foldMem) { try { foldMem = JSON.parse(localStorage.getItem("tvt-folds2") || "{}") || {}; } catch (e) { foldMem = {}; } } return foldMem; };
  function setFold(name, on) { folds()[name] = !!on; try { localStorage.setItem("tvt-folds2", JSON.stringify(foldMem)); } catch (e) {} renderFolds(state.key); }
  function renderFolds(k) {
    const f = folds(), d = state.days[k] || {}, p = planOf(k), s = state.settings;
    const set = (name, txt, ok) => { const c = $(FOLDS[name]), b = c.querySelector(".foldrow"), on = !!f[name]; c.classList.toggle("folded", on); b.hidden = !on; b.setAttribute("aria-expanded", "false"); if (on) b.innerHTML = `<span><b>${txt[0]}${ok ? " ✓" : ""}</b><small>${esc(txt[1] || "nic zapsaného")}</small></span><i>Rozbalit</i>`; const h = c.querySelector(".foldbtn"); if (h) h.setAttribute("aria-expanded", String(!on)); };
    const h = sleepHours(d.bed, d.wake);
    set("rano", ["Ráno", [d.weight != null && nf1.format(d.weight) + " kg", h != null && "spánek " + fmtHM(h), d.energy && "energie " + d.energy + "/5"].filter(Boolean).join(" · ")], d.weight != null && !!d.bed && !!d.wake && !!d.energy);
    let tt = planName(p);
    if (pauseOf(k) && !isVisit(k)) tt = PAUSE_NAME[pauseOf(k).type];
    else if (p.type === "gym") { const ids = exIdsFor(k), n = ids.filter(id => (((d.lifts || {})[id]) || {}).w != null).length; tt += " · " + n + "/" + ids.length + " cviků zapsáno"; }
    else { const l = runOf(k); if (l) tt += " · " + [l.km && nf1.format(l.km) + " km", fmtDur(l.sec)].filter(Boolean).join(" · "); }
    set("train", ["Trénink", tt], !!d.training);
    const pt = proteinTarget();
    set("food", ["Jídlo", (d.kcal != null ? nf0.format(d.kcal) : "0") + " / " + nf0.format(s.kcalTarget) + " kcal" + (pt ? " · bílkoviny " + (d.protein != null ? nf0.format(d.protein) : 0) + "/" + pt + " g" : "") + (mealsOf(d).length ? " · " + mealsOf(d).length + " jídel" : "")], d.kcal != null && d.kcal >= s.kcalTarget);
    const hs = habitsFor(k), hn = hs.filter(x => (d.habits || {})[x.k]).length;
    set("hab", ["Návyky", hn + " z " + hs.length + " splněno" + (mrunOf(k) ? " · ranní běh " + nf1.format(mrunOf(k).km || 0) + " km" : "")], hn === hs.length);
    const m = dayMeters(k);
    set("climb", ["Body dne", (m != null ? m + " ze 100" : PAUSE_NAME[(pauseOf(k) || {}).type] || "") + " · " + (dayStreak().cur ? dniV(dayStreak().cur) : "nová série")], m >= 80);
  }
  function bindFolds() {
    Object.keys(FOLDS).forEach(name => {
      const c = $(FOLDS[name]);
      c.querySelector(".foldrow").addEventListener("click", () => setFold(name, false));
      const b = c.querySelector(".foldbtn"); if (b) b.addEventListener("click", () => setFold(name, true));
    });
  }

  // ---------- záloha: stáhnout / nahrát všechna data (JSON) ----------
  function backupData() {
    return { app: "tyvsty", v: 1, exportedAt: new Date().toISOString(), days: state.days, settings: state.settings, notes: state.notes, coach: state.coach || null };
  }
  function downloadBackup() {
    const blob = new Blob([JSON.stringify(backupData(), null, 1)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "tyvsty-zaloha-" + todayKey() + ".json";
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    $("bkMsg").textContent = "Záloha stažená ✓ (" + Object.keys(state.days).length + " " + dni(Object.keys(state.days).length) + "). Ulož si ji třeba na Disk.";
  }
  async function restoreBackup(file) {
    let b;
    try { b = JSON.parse(await file.text()); } catch (e) { $("bkMsg").textContent = "Soubor nejde přečíst. Je to záloha z appky?"; return; }
    if (!b || b.app !== "tyvsty" || typeof b.days !== "object") { $("bkMsg").textContent = "Tohle není záloha z Ty vs. Ty."; return; }
    state.bkPending = b;
    $("bkMsg").innerHTML = `Záloha z ${esc(String(b.exportedAt || "").slice(0, 10))}: ${Object.keys(b.days).length} ${dni(Object.keys(b.days).length)}, poznámek ${Object.keys(b.notes || {}).length}. Doplní se k tomu, co máš (nic se nesmaže). <button type="button" class="btn sm" id="bkConfirm">Nahrát</button>`;
  }
  async function applyBackup() {
    const b = state.bkPending; if (!b) return; state.bkPending = null;
    $("bkMsg").textContent = "Nahrávám…"; flushSave();
    try {
      const jobs = [];
      Object.entries(b.days).forEach(([k, d]) => { state.days[k] = { ...(state.days[k] || {}), ...d }; jobs.push(store.saveDay(k, state.days[k])); });
      Object.values(b.notes || {}).forEach(n => { if (n && n.id) { state.notes[n.id] = { ...(state.notes[n.id] || {}), ...n }; jobs.push(store.saveNote(n)); } });
      if (b.settings) { state.settings = { ...state.settings, ...b.settings }; jobs.push(store.saveSettings(state.settings)); }
      if (b.coach && !(coachData().msgs.length)) { state.coach = b.coach; jobs.push(store.saveCoach(state.coach)); }
      await trackSave(Promise.all(jobs));
      $("bkMsg").textContent = "Hotovo ✓ Nahráno " + Object.keys(b.days).length + " " + dni(Object.keys(b.days).length) + ".";
      state.formKey = null; exDefsRef = null;
    } catch (e) { $("bkMsg").textContent = "Nahrání se nepovedlo: " + (e.code || e.message); }
  }
  function bindBackup() {
    $("bkDown").onclick = downloadBackup;
    $("bkUp").onclick = () => $("bkFile").click();
    $("bkFile").addEventListener("change", e => { const f = e.target.files[0]; if (f) restoreBackup(f); e.target.value = ""; });
    $("bkMsg").addEventListener("click", e => { if (e.target.closest("#bkConfirm")) applyBackup(); });
  }

  // ---------- příprava na závod: plán km i konkrétní běhy počítá appka z toho, co jsem opravdu odběhl ----------
  // settings.racePrep = {from: pondělí, race, goal (s), at, base: [{mon, km, long, phase}]} – založí se tlačítkem „Postavit plán“ (Trenér)
  const PHASES = {
    comeback: { name: "Rozjezd", goal: "pravidelně a všechno lehce, ať si zvyknou nohy", gym: "normálně", q: 0 },
    build: { name: "Budování", goal: "víc km a jeden rychlý běh týdně", gym: "normálně, objem a síla", q: 1 },
    peak: { name: "Závodní tempo", goal: "nejdelší běhy a tempo závodu", gym: "nohy jen udržovat, bez selhání", q: 2 },
    taper: { name: "Odpočinek", goal: "méně km, na start čerstvý", gym: "skoro nic na nohy", q: 1 }
  };
  const RACE_BUF = 0.98; // trénuju na čas o 2 % rychlejší než cíl = rezerva
  const racePrep = () => { const p = state.settings.racePrep; return p && p.from && p.race === state.settings.hmDate ? p : null; };
  const raceTargetSec = () => Math.round(hmGoalSec() * RACE_BUF / 60) * 60;
  const weeksTo = (mon, race) => Math.round(daysBetween(mon, mondayOf(race)) / 7);
  // další týden podle historie km (včetně prázdných týdnů): po pauze návrat 55 → 75 → 90 % běžného týdne, jinak růst
  function nextWeekKm(hist) {
    const last10 = hist.slice(-10), best2 = a => avg(a.slice().sort((x, y) => y - x).slice(0, 2)) || 0, ref = best2(last10);
    const a = hist[hist.length - 1] || 0, b = hist[hist.length - 2] || 0;
    if (ref < 12) return { km: Math.max(12, a + 2), back: true };
    const f = Math.max(a, b) / ref;
    if (f < 0.4) return { km: ref * 0.55, back: true };
    if (f < 0.7) return { km: ref * 0.75, back: true };
    if (f < 0.85) return { km: ref * 0.9, ret: true };
    if (a < ref * 0.3) return { km: ref * 0.8, ret: true }; // vynechaný týden: nenahánět
    const l3 = hist.slice(-3), top = Math.min(Math.max(...l3), best2(l3) * 1.2);
    return { km: Math.min(Math.max(top * 1.07, top + 2), Math.max(35, Math.min(40, ref))) };
  }
  // rozjezd po pauze: 20 → 22 → 25 → 20 km (při začátku 20 km týdně), první tři týdny jen lehce, čtvrtý první rychlejší běh
  const RAMP = [1, 1.1, 1.25, 1], START_KM = 20;
  const startKm = () => Math.max(12, Math.min(30, state.settings.runStart || START_KM));
  // nejdelší běh smí růst jen o ~10 % (aspoň 1 km) proti nejdelšímu za posledních 30 dní (studie 5 205 běžců)
  const longCap = l => Math.max(l * 1.1, l + 1);
  const prepStart = () => { const tk = todayKey(), wd = parseKey(tk).getDay(); return wd === 0 || wd >= 5 ? addDays(mondayOf(tk), 7) : mondayOf(tk); };
  // plán po týdnech od týdne dne k do závodu
  const TEST_RE = /^Kontrolní běh/;
  function racePlan(k) {
    const race = state.settings.hmDate, tk = todayKey(); if (!race || k > race) return null;
    if (mondayOf(k) > mondayOf(tk)) { const all = racePlan(tk); return all && all.filter(w => w.mon >= mondayOf(k)); }
    const mon = mondayOf(k), n0 = weeksTo(mon, race), first = firstDay(), hist = [], out = [], prep = racePrep(), from = prep ? prep.from : prepStart();
    let ramp = null, h0 = 0, since = 0, fresh = false; // fresh = po rozjezdu: běh naplno až v lehčím týdnu; ramp = stupeň rozjezdu, since = týdnů od posledního lehčího
    const begin = m => { if (!ramp && m >= from && nextWeekKm(hist.slice(h0)).back) { ramp = { st: 0, miss: 0 }; h0 = hist.length; fresh = true; } };
    const close = (m, km) => { // jak týden dopadl: splněný → další stupeň, napůl → zopakovat, 2× prázdný → od začátku
      const top = Math.max(0, ...hist.slice(h0).slice(-3)); hist.push(km);
      if (m >= from) since = km < top * 0.85 ? 0 : since + 1;
      if (!ramp) return; const plan = startKm() * RAMP[ramp.st];
      if (km >= plan * 0.7) { ramp.miss = 0; if (++ramp.st >= RAMP.length) ramp = null; } else if (km < plan * 0.3 && ++ramp.miss >= 2) ramp = { st: 0, miss: 0 };
    };
    for (let i = Math.max(10, Math.min(40, Math.round(daysBetween(from, mon) / 7) + 10)); i >= 1; i--) { const m = addDays(mon, -7 * i); if (first && addDays(m, 6) >= first) { begin(m); close(m, runWeekKm(m, null, false).km); } }
    const past = runsBetween(addDays(mon, -70), addDays(mon, -1)).filter(x => !x.m), maxKm = (a, b) => runsBetween(a, b).filter(x => !x.m).reduce((v, x) => Math.max(v, x.l.km || 0), 0);
    const longs = [4, 3, 2, 1].map(i => maxKm(addDays(mon, -7 * i), addDays(mon, -7 * i + 6))), topLong = () => Math.max(0, ...longs.slice(-4));
    let test = past.filter(x => x.l.max || TEST_RE.test((state.days[x.k] || {}).run || "")).reduce((a, x) => x.k > a ? x.k : a, "");
    for (let n = n0; n >= 0; n--) {
      const w = { mon: addDays(mon, 7 * (n0 - n)), n }; begin(w.mon);
      const top = Math.max(12, ...hist.slice(h0).slice(-3)), nx = nextWeekKm(hist.slice(h0)), long = topLong();
      let km, lg, r = n > 1 ? ramp : null;
      if (n === 0) { w.type = "závod"; w.phase = "taper"; km = 7; lg = 0; }
      else if (n === 1) { w.type = "odpočinek"; w.phase = "taper"; km = top * 0.65; lg = Math.min(12, long * 0.65); }
      else if (r) {
        km = Math.round(startKm() * RAMP[r.st]); w.ramp = r.st; w.phase = r.st < 3 ? "comeback" : "build"; w.type = ["rozjezd", "rozjezd", "přidat", "odlehčení"][r.st];
        lg = r.st === 0 ? km * 0.4 : r.st === 3 ? Math.min(long, km * 0.4) : Math.min(longCap(long), km * 0.46);
      } else {
        w.phase = nx.back ? "comeback" : n <= 4 ? "peak" : "build";
        const cut = !nx.back && !nx.ret && top >= 20 && (n > 4 ? since >= 3 : n === 4 && since >= 2);
        w.type = nx.back ? "rozjezd" : cut ? "odlehčení" : nx.ret ? "návrat" : "přidat";
        km = Math.max(12, cut ? top * 0.8 : nx.km);
        lg = nx.back ? km * 0.42 : cut ? (n > 4 ? Math.min(long * 0.8, km * 0.5) : Math.min(longCap(long), km * 0.55)) : Math.min(17, km * 0.55, Math.max(6, longCap(long)));
      }
      if (n) {
        if (km - lg < 8) lg = Math.max(4, km - 8);
        w.long = Math.round(lg * 2) / 2;
        const rest = Math.max(8, km - w.long); w.q = Math.max(4, Math.min(10, Math.round(rest * (r ? 0.5 : 0.52)))); w.easy = Math.max(4, Math.min(10, Math.round(rest - w.q)));
        const qDay = runKeys(w.mon)[0]; w.test = w.phase !== "comeback" && !r && (!fresh || w.type === "odlehčení" || n === 4) && km >= 18 && n >= 4 && (mon !== mondayOf(tk) || w.mon !== mon || qDay >= tk || !!runOf(qDay)) && (!test || daysBetween(test, w.mon) >= 25); if (w.test) { fresh = false; test = w.mon; w.q = 8; w.easy = Math.max(4, Math.min(w.easy, Math.round(rest - 8))); }
        w.km = Math.round((w.long + w.q + w.easy) * 10) / 10;
      } else { w.long = null; w.q = 4; w.easy = 3; w.km = 7; }
      let real = w.km, lng = w.long || 0;
      if (w.mon === mondayOf(tk)) { // rozjetý týden: hotové běhy + jen to, co se ještě dá stihnout
        const ks = runKeys(w.mon), open = i => ks[i] >= tk && !runOf(ks[i]) && !(state.days[ks[i]] || {}).runSkip, left = [w.q, w.easy, w.long || 0].filter((v, i) => open(i));
        real = runWeekKm(w.mon, null, false).km + left.reduce((a, v) => a + v, 0);
        lng = Math.max(open(2) ? w.long || 0 : 0, maxKm(w.mon, tk));
      }
      longs.push(lng); close(w.mon, real); out.push(w);
    }
    return out;
  }
  // týden plánu, do kterého den patří (budoucí týdny se počítají od dneška, ne z prázdných dnů)
  function planWeek(k) {
    const tk = todayKey(), mon = mondayOf(k), rp = racePlan(mon <= mondayOf(tk) ? mon : tk);
    return rp ? rp.find(w => w.mon === mon) || null : null;
  }
  function racePhase(k) {
    const race = state.settings.hmDate; if (!race) return null;
    const days = daysBetween(k, race);
    if (days < 0) return days >= -14 ? { id: "post", name: "Po závodě", goal: "regenerace, lehce", gym: "postupný návrat", days, race } : null;
    const w = planWeek(k), id = w ? w.phase : "build";
    return { id, ...PHASES[id], days, weeks: Math.ceil(days / 7), race };
  }
  const racePlanTxt = w => w.type === "závod" ? "závod + " + w.km + " km lehce" : nf1.format(w.km) + " km · nejdelší " + nf1.format(w.long) + " km" + (w.test ? " · kontrolní běh" : "");

  // ---------- bolest: čte se z poznámky k běhu (nebo ze zprávy trenérovi) a sama ubere další běhy ----------
  function painText(t) {
    const s = String(t || "").toLowerCase().replace(/(?:nic|vůbec|už|mě|me|nijak|skoro|žádn\S*)?\s*(?:nic\s+)?(?:mě\s+)?ne(?:bol|píchá|píchal|táhl|tahá)\S*/g, " ").replace(/(?:bez|žádn[áé]|nulov[áé])\s+bolest\S*/g, " ");
    const part = "(?:kolen|achil|lýtk|lytk|holen|holeň|kotn|kyč|třís|tris|stehn|hamstr|chodid|nárt|pat[aeuy]\\b|zád|šlach|kyčl)";
    const hit = /(?:^|[^a-zěščřžýáíéúůďťňó])(?:bol(?!t|e[rs])|roz?bol|pobol|zabol)|bolest|zánět|natažen|natrž|natrh|zraněn/.test(s) || new RegExp(part + "\\S*.{0,25}(?:táh|tahá|tahal|píchá|píchal|píchl|ztuh|otek|otéc)|(?:táh|tahá|tahal|píchá|píchal|píchl|ztuh|otek)\\S*.{0,25}" + part).test(s);
    const feel = new RegExp("(?:^|[^a-zěščřžýáíéúůďťňó])cít(?:ím|il|ila)\\s+(?!se[\\s,.])(?:\\S+\\s+){0,3}" + part).test(s);
    if (!hit && !feel) return 0;
    return /ostr|strašn|hrozn|hodně|hodne|silně|silná|nemohl|kulh|musel (?:jsem )?(?:zastav|přest|skonč)|natrž|natrh|zánět|otek/.test(s) ? 2 : 1;
  }
  const painOf = l => l.pain != null ? l.pain : painText(l.note);
  // poslední bolest, po které ještě nebyl běh bez bolesti: {lvl 1 = ubrat, 2 = stop, k}
  function painState(k) {
    const c = coachData(), xs = [];
    for (let i = 14; i >= 0; i--) { const x = addDays(k, -i), l = runOf(x); if (l) xs.push({ k: x, p: painOf(l) }); }
    if (c.pain && c.pain.k <= k && c.pain.k > addDays(k, -14)) { xs.push({ k: c.pain.k, p: c.pain.lvl }); xs.sort((a, b) => a.k.localeCompare(b.k)); }
    let row = 0, last = null;
    xs.forEach(x => { if (c.painOk && x.k <= c.painOk) return; if (x.p) { row++; last = x; } else { row = 0; last = null; } });
    if (!last || daysBetween(last.k, k) > 10) return null;
    const lvl = last.p === 2 || row >= 3 ? 2 : 1;
    return { lvl, k: last.k, row, trial: lvl === 2 && daysBetween(last.k, k) >= 5 };
  }
  const painClear = () => saveCoach({ pain: null, painOk: todayKey() });

  // konkrétní běh na den k: {title, km, text, kind}
  function sessionFor(k) {
    const prep = racePrep(), race = state.settings.hmDate, p = planOf(k);
    if (!prep || k < prep.from || k > race) return null;
    const f0 = runFitness(todayKey()), f = f0 && f0.solid ? f0 : null, pc = f && f.paces, ez = easyPace(todayKey()), target = raceTargetSec();
    const rpS = f && f.src === "test" && f.hm > target * 1.06 ? f.hm / HM_KM : target / HM_KM, rp = fmtPace(rpS);
    if (k === race) return { kind: "race", km: HM_KM, title: "Půlmaraton", text: "První 3 km o 10 s/km pomaleji než " + fmtPace(hmGoalSec() / HM_KM) + ".\nPak drž úsilí, do kopce klidně zpomal.\nOd 15. km přidej, když máš z čeho." };
    if (p.type !== "run" || (pauseOf(k) && !isVisit(k))) return null;
    const w = planWeek(k); if (!w) return null;
    const role = planKey(k), pain = painState(todayKey() < k ? todayKey() : k), back = backFrom(k, "sick", 5);
    const eF = pc && easyFast(todayKey()), slow = eF && eF.fast.includes(eF.last) ? " Minulý lehký běh byl po " + fmtPace(paceOf(eF.last.l)) + ", dnes nespěchej." : "";
    const hrT = easyHrTop(), talk = (pc ? "Tempo " + fmtPace(pc.E[0]) + " až " + fmtPace(pc.E[1]) + ", klidně i pomaleji. Musíš zvládnout mluvit." + slow : ez ? "Volně, kolem " + fmtPace(ez) + " nebo pomaleji. Musíš zvládnout mluvit." : "Volně, musíš zvládnout mluvit.") + (hrT ? " Tep do " + hrT + "." : "");
    const mk = (kind, name, km, body) => ({ kind, km, title: name + " · " + nf1.format(km).replace(/,0$/, "") + " km", text: body });
    const easy = (km, name, more) => mk("easy", name || "Chill run", km, talk + (more ? "\n" + more : ""));
    if (pain && pain.lvl === 2 && !pain.trial) return { kind: "rest", km: 0, title: "Dnes neběž", text: "Kvůli bolesti z " + fmtShort(pain.k) + ". Až budeš 2 dny bez bolesti i při chůzi, zkus 3 km volně.\nKdyž to do týdne nepřejde nebo se to horší, zajdi za fyzioterapeutem." };
    if (pain && pain.lvl === 2) return easy(3, "Zkušební běh", "Jen zjistit, jestli to drží. Když zabolí, hned přestaň.");
    const base = w.n === 0 ? (role === 1 ? 4 : 3) : role === 6 ? w.long : role === 1 ? w.q : w.easy;
    if (pain) return easy(Math.max(3, Math.round(base * 0.7)), role === 6 ? "Kratší long run" : "Lehký běh", "Ubráno kvůli bolesti z " + fmtShort(pain.k) + ". Když to zesílí, zastav.");
    if (back) return easy(Math.max(3, Math.round(base * 0.6)), "Návrat po nemoci", "Jen se rozhýbat.");
    if (w.n === 0) return role === 1 ? easy(4, "Lehký běh", "Na konci 4 rovinky po 20 s, ať nohy nezleniví.") : easy(3, "Rozklusání", "Krátce, v klidu. Zítra ani pozítří nic těžkého.");
    if (role === 4) return easy(w.easy);
    if (role === 6) {
      const hills = /kop|stoup|les|ter[ée]n|trail/i.test(state.settings.hmCourse || "") ? "\nVyber zvlněný terén jako na závodě, nahoru v klidu." : "";
      const fin = w.phase === "peak" && w.type !== "odlehčení" ? "\nPosledních " + (w.n >= 4 ? 3 : w.n === 3 ? 4 : 5) + " km v závodním tempu " + rp + "." : "";
      return mk("long", "Long run", w.long, talk + fin + hills + (w.long >= 12 ? "\nVem si pití a po 30 až 40 min gel, zkoušej to jako na závod." : ""));
    }
    if (w.phase === "comeback") return easy(w.q, "Rozjezd", w.ramp >= 1 ? "Na konci 4 rovinky po 20 s svižně, mezi nimi volná chůze." : "První tři týdny neřeš čas. Dech už zvládne víc, šlachy a klouby ještě ne.");
    if (w.test) return mk("test", "Kontrolní běh", 8, "2 km rozklus, pak 5 km naplno a 1 km výklus.\nZapiš jen těch 5 km s časem a klepni na „Na plno“. Podle toho spočítám tvoje tempa a odhad na závod.");
    const reps = (len, max) => Math.max(3, Math.min(max, Math.round((w.q - 3) / (len + 0.25))));
    const iv = pc ? fmtPace(pc.I) : "úsilí 8 z 10", th = pc ? fmtPace(pc.T * 1.02) : "úsilí 7 z 10", ends = ["2 km rozklus", "1 km výklus"];
    const q = (name, main, more) => mk("quality", name, w.q, ends[0] + "\n" + main + "\n" + ends[1] + (more ? "\n" + more : ""));
    const ctrl = "Kontrolovaně, nech si rezervu. Zítra jsou nohy.";
    if (w.ramp === 3) return q("První rychlejší běh", "4× 3 min v " + th + ", mezi tím 2 min klus", ctrl);
    if (w.type === "odlehčení" || w.type === "návrat") return q("Lehké intervaly", "8× 1 min svižně (" + th + "), mezi tím 1 min klus");
    if (w.phase === "taper") return q("Závodní tempo", "3× 1 km v závodním tempu " + rp + ", pauza 2 min klus");
    if (w.phase === "peak") return w.n % 2 ? q("Závodní tempo", Math.max(3, Math.min(5, Math.round((w.q - 3) / 1.8))) + "× 1,6 km v závodním tempu " + rp + ", pauza 2 min klus", "Pauzy můžeš ke konci zkracovat.") : q("Závodní tempo", "3× 10 min v závodním tempu " + rp + ", pauza 2 min klus");
    return w.n % 2 ? q("Intervaly", reps(0.8, 7) + "× 800 m v " + iv + ", pauza 2 min klus") : q("Tempový běh", reps(1, 6) + "× 1 km v tempu " + th + ", pauza 1 min klus", "Těsně pod prahem = tempo, které bys udržel hodinu. " + ctrl);
  }
  // strop tepu na lehký běh: z přehledu z Gemini (lehký tep, jinak 76 % maxima; jen z věku se nehádá)
  function easyHrTop() { const f = state.settings.runFacts; if (!f) return null; return f.easyHr || (f.hrMax ? Math.round(f.hrMax * 0.76) : null); }
  const easyPace = k => { const ps = runsBetween(addDays(k, -42), k).filter(x => !x.hard && paceOf(x.l)).map(x => paceOf(x.l)); return ps.length ? Math.round(avg(ps) / 5) * 5 : null; };
  const sessTxt = s => s ? s.title + "\n" + s.text : null;
  // co se ten den běží: ručně / trenérem uložený text má přednost, jinak plán k závodu (jen tento týden a dál)
  function runTextOf(k) { const r = (state.days[k] || {}).run; return r || (k >= mondayOf(todayKey()) ? sessTxt(sessionFor(k)) : null); }

  function buildRacePrep(race, goal, course) {
    const tk = todayKey(), from = prepStart();
    const old = Object.keys(state.days).filter(k => k >= from && k > tk && k <= race && (state.days[k] || {}).run && !runOf(k));
    old.forEach(k => patchDay({ run: null }, true, k));
    if (!runOf(tk) && currentDay().run && from <= tk) patchDay({ run: null }, true, tk);
    state.settings = { ...state.settings, hmDate: race, hmGoal: fmtDur(goal), hmCourse: course };
    state.settings.racePrep = null;
    const base = planBase(from);
    const goals = (state.settings.goals || []).map(g => g.type === "hm" && !g.done && g.to >= tk ? { ...g, target: goal, to: race } : g);
    saveSettingsPatch({ hmDate: race, hmGoal: fmtDur(goal), hmCourse: course, goals, racePrep: { v: 2, from, race, goal, at: Date.now(), base } }, "Plán k závodu postaven ✓");
  }
  const planBase = from => racePlan(from > todayKey() ? todayKey() : from).filter(w => w.mon >= from).map(w => ({ mon: w.mon, km: w.km, long: w.long, phase: w.phase }));
  // přepočítá plán od tohoto týdne dál (minulé týdny nechá, jak byly)
  function refreshPrep(patch, msg) {
    const prep = racePrep(); if (!prep) { if (patch) saveSettingsPatch(patch, msg); return; }
    if (patch) state.settings = { ...state.settings, ...patch };
    const cur = mondayOf(todayKey()), a = cur > prep.from ? cur : prep.from;
    saveSettingsPatch({ ...patch, racePrep: { ...prep, v: 2, base: prep.base.filter(b => b.mon < a).concat(planBase(a)) } }, msg);
  }
  // jak na tom jsem proti cíli (počítá se od založení plánu)
  function raceVerdict(k) {
    const prep = racePrep(), f = runFitness(k), goal = hmGoalSec(), tgt = raceTargetSec(), rp = racePlan(k) || [], tw = rp.find(w => w.test && runKeys(w.mon)[0] >= k && !runOf(runKeys(w.mon)[0]));
    const when = tw ? " Přesněji to ukáže kontrolní běh " + fmtShort(runKeys(tw.mon)[0]) : "";
    let done = 0, plan = 0, n = 0, of = 0;
    if (prep) for (let m = prep.from; m < mondayOf(k); m = addDays(m, 7)) { const b = prep.base.find(x => x.mon === m), a = runWeekKm(m, null, false); plan += b ? b.km : 0; done += a.km; n += Math.min(3, a.n); of += 3; }
    const kept = plan ? Math.round(done / plan * 100) : null;
    if (!f) return { c: "none", t: "Čekám na běh", s: "Zapiš běh aspoň 3 km s časem a řeknu, jak na tom jsi." + when, kept, n, of };
    if (!f.solid) return { c: "none", t: "Čekám na test", s: "Zatím mám jen lehké běhy a z nich se čas na závod poctivě odhadnout nedá." + when, kept, n, of };
    if (f.src === "trenink" && f.hm > goal * 1.06) return { c: "none", t: "Čekám na test", s: "Z tréninků vychází " + fmtRace(f.hm) + ", na závodě bývá čas lepší." + when, kept, n, of };
    const old = daysBetween(f.from, k) > 21 ? " Odhad je ze starší formy (běh " + fmtShort(f.from) + ")." : "";
    const d = Math.round((f.hm - goal) / 60);
    const [c, t, s] = f.hm <= tgt ? ["good", "Máš i rezervu", "Teď ji hlavně udržet a dotáhnout dlouhé běhy."]
      : f.hm <= goal ? ["good", "Na cíl máš", "Dotáhneme ještě malou rezervu."]
      : f.hm <= goal * 1.06 ? ["good", "Reálné", "Chybí zhruba " + Math.max(1, d) + " min, na to je příprava."]
      : f.hm <= goal * 1.12 ? ["warn", "Těsné", "Chybí zhruba " + d + " min. Nesmí vypadávat běhy."] : ["bad", "Zatím daleko", "Chybí zhruba " + d + " min. Po kontrolním běhu zvaž mírnější čas."];
    if (kept != null && of >= 6 && kept < 70 && c === "good") return { c: "warn", t: "Chybí km", s: "Forma by stačila, ale zatím máš jen " + kept + " % plánovaných km." + when, kept, n, of };
    return { c, t, s: s + old + when, kept, n, of };
  }
  function renderRaceLine(k) {
    const ph = racePhase(k), el = $("raceLine");
    $("racePill").hidden = el.hidden = !ph; if (!ph) return;
    el.innerHTML = ph.id === "post" ? `<b>Po půlmaratonu</b><small>regenerace</small>` : ph.days === 0 ? `<b>Dnes půlmaraton!</b><small>začni v klidu</small>` : `<b>Půlmaraton</b><small>za ${ph.days} ${dni(ph.days)} · ${esc(ph.name)}</small>`;
  }
  // seznam týdnů: minulé od začátku přípravy (plán vs. skutečnost) + tento a další
  function raceWeeksHtml(k) {
    const prep = racePrep(), mon = mondayOf(k), out = [];
    if (prep) prep.base.filter(b => b.mon < mon).forEach(b => { const a = runWeekKm(b.mon, null, false); out.push(`<li class="${a.km >= b.km * 0.8 ? "done" : "miss"}"><span>${fmtShort(b.mon)} – ${fmtShort(addDays(b.mon, 6))}</span><b>${nf1.format(a.km)} km</b><small>${esc(PHASES[b.phase].name)} · v plánu bylo ${nf1.format(b.km)} km</small></li>`); });
    (racePlan(k) || []).forEach(w => out.push(`<li${w.mon === mon ? ' class="now"' : ""}><span>${fmtShort(w.mon)} – ${fmtShort(addDays(w.mon, 6))}</span><b>${esc(racePlanTxt(w))}</b><small>${esc(PHASES[w.phase].name)}${w.type === "závod" || w.type.toLowerCase() === PHASES[w.phase].name.toLowerCase() ? "" : " · " + esc(w.type)}</small></li>`));
    return out.join("");
  }
  function raceTrackHtml(k) {
    const prep = racePrep(), rp = racePlan(k) || [], mon = mondayOf(k), ws = (prep ? prep.base.filter(b => b.mon < mon) : []).concat(rp), seg = [];
    ws.forEach(w => { const l = seg[seg.length - 1]; if (l && l.id === w.phase) l.n++; else seg.push({ id: w.phase, n: 1, now: false }); if (w.mon === mon) seg[seg.length - 1].now = true; });
    if (!ws.length) return "";
    const pos = Math.max(0, Math.min(1, daysBetween(ws[0].mon, k) / Math.max(1, daysBetween(ws[0].mon, state.settings.hmDate))));
    return seg.map(s => `<div class="rseg${s.now ? " on" : ""}" style="flex:${s.n}"><span>${esc(PHASES[s.id].name)}</span></div>`).join("") + `<i class="rnow" style="left:${(pos * 100).toFixed(1)}%"></i>`;
  }
  function renderRaceCard() {
    const tk = todayKey(), ph = racePhase(tk), box = $("raceCard");
    if (!ph) { box.hidden = true; return; }
    box.hidden = false;
    $("raceTitle").textContent = "Půlmaraton " + fmtDate(ph.race);
    $("raceTrack").innerHTML = raceTrackHtml(tk);
    $("raceNow").innerHTML = ph.id === "post" ? "<b>Po závodě.</b> Dva týdny regenerace, pak nový cíl." : ph.days === 0 ? "<b>Dnes je závod.</b> Užij si to." : `<b>${esc(ph.name)}</b> · zbývá ${ph.days} ${dni(ph.days)} (${ph.weeks} týd.)<br>Běh: ${esc(ph.goal)}.<br>Gym: ${esc(ph.gym)}.`;
    const rp = racePlan(tk), det = $("racePlanDet"); det.hidden = !rp;
    if (rp) { $("raceNow").innerHTML += `<br><b>Tento týden: ${esc(racePlanTxt(rp[0]))}</b> (${esc(rp[0].type)})`; $("racePlanList").innerHTML = raceWeeksHtml(tk); }
  }
  // Trenér → karta závodu
  function renderPrep() {
    const tk = todayKey(), box = $("tcPrep"), prep = racePrep(), race = state.settings.hmDate;
    const runs = goalSort(goalLive(tk).filter(isRun)), hm = runs.find(g => g.type === "hm" && g.to >= tk);
    if (!prep || race < tk) {
      const days = race && race >= tk ? daysBetween(tk, race) : null;
      box.innerHTML = `<p class="q">Cíl běhu</p>` + (days != null
        ? `<p class="hint" style="margin:0 0 12px">Půlmaraton za ${days} ${dni(days)}, cíl ${fmtRace(hmGoalSec())}. ${days >= 14 ? "Plán po týdnech ještě nemáš. Nahradí běhy, které máš naplánované dopředu." : "Do závodu je míň než 2 týdny, plán už nestavím. Běhej lehce a odpočívej."}</p>${days >= 14 ? '<button type="button" class="btn" data-prep="build">Postavit plán</button>' : ""}`
        : runs.length ? `<div class="goalcard">${runs.map(g => goalRow(g, tk)).join("")}</div><p class="hint" style="margin:10px 0 0">Plán po týdnech umím zatím jen na půlmaraton.</p>`
          : `<p class="hint" style="margin:0 0 12px">Zatím žádný. Přidej vzdálenost, čas a den. Na půlmaraton ti rovnou postavím plán po týdnech.</p><button type="button" class="btn" data-prep="add">Přidat cíl běhu</button>`);
      return;
    }
    if (prep.v !== 2 && state.settingsLoaded && state.daysLoaded && !state.prepFix) { state.prepFix = true; setTimeout(() => refreshPrep(), 3000); } // plán ze starší verze přepočítat jednou
    const f = runFitness(tk), v = raceVerdict(tk), days = daysBetween(tk, race), mon = tk < prep.from ? prep.from : mondayOf(tk), tot = weeksTo(prep.from, race) + 1, i = tot - weeksTo(mon, race), w = planWeek(mon), pn = painState(tk);
    const rows = runKeys(mon).map(k => { const l = runOf(k), t = runTextOf(k), st = l ? "done" : k < tk ? "miss" : k === tk ? "now" : ""; return `<li class="${st}"><button type="button" data-prepday="${k}"><span>${DAYS_SHORT[parseKey(k).getDay()]} ${fmtShort(k)}</span><b>${l ? (l.km ? nf1.format(l.km) + " km" : "hotovo") + (paceOf(l) ? " · " + fmtPace(paceOf(l)) : "") + " ✓" : t ? esc(t.split("\n")[0]) : "—"}</b></button></li>`; }).join("");
    box.innerHTML = `<div class="th"><p class="q">Půlmaraton za ${days} ${dni(days)}</p><span class="status ${v.c}">${esc(v.t)}</span></div>
      <div class="fd prepring"><span class="rg">${ringSvg("rgP", f && f.solid ? Math.min(1, hmGoalSec() / f.hm) : 0, ...RCOL[v.c === "warn" ? "warn" : v.c === "bad" ? "bad" : "good"], 15)}<b>${f && f.solid ? fmtRace(f.hm) : "—"}<small>odhad teď</small></b></span><div class="rgoal"><div><span>Cíl</span><b>${fmtRace(hmGoalSec())}</b></div><div><span>Trénujeme na</span><b>${fmtRace(raceTargetSec())}</b></div></div></div>
      <p class="hint" style="margin:0 0 10px">${esc(v.s)}</p><div class="racetrack">${raceTrackHtml(mon)}</div><p class="wsub">Km po týdnech až do závodu</p><div id="tcKm"></div>
      ${pn ? `<div class="planwarn"><b>Bolest z ${fmtShort(pn.k)}</b><p style="margin:4px 0 8px">${pn.lvl === 2 ? "Běh je teď stop, první bude krátký zkušební." : "Další běhy jsem zkrátil a dal lehce."}</p><button type="button" class="btn sm" data-prep="painok">Už nebolí</button></div>` : ""}
      <p class="wsub">Týden ${i} z ${tot} · ${esc(PHASES[w.phase].name)} · ${nf1.format(w.km)} km</p><ul class="rweek">${rows}</ul>
      ${v.kept != null ? `<p class="hint" style="margin:8px 0 0">Od začátku přípravy: ${v.kept} % plánovaných km, ${v.n} z ${v.of} běhů.</p>` : ""}
      <details class="det"><summary>Všechny týdny do závodu</summary><ul class="raceplan">${raceWeeksHtml(mon)}</ul></details>
      ${w.ramp != null || tk < addDays(prep.from, 14) ? `<p class="wsub">Kolik km týdně na začátek</p><div class="chips" id="tcStart">${[12, 16, 20, 25].map(x => `<button type="button" data-start="${x}" aria-pressed="${startKm() === x}">${x} km</button>`).join("")}</div>` : ""}
      <button type="button" class="linkbtn" data-prep="edit" data-id="${hm ? hm.id : ""}">Upravit cíl</button>`;
    const past = prep.base.filter(b => b.mon < mon).map(b => ({ m: b.mon, km: runWeekKm(b.mon, null, false).km })), next = (racePlan(mon) || []).map(x => ({ m: x.mon, km: x.km }));
    weekBars($("tcKm"), past.concat(next).map(x => ({ m: x.m, parts: [{ v: x.km, fill: "var(--good)" }], label: x.km ? nf0.format(x.km) : "" })), { min: 10, cur: past.length, aria: "Km po týdnech až do závodu" });
  }
  function bindPrep() {
    $("tcPrep").addEventListener("click", e => {
      const d = e.target.closest("[data-prepday]"); if (d) { flushSave(); state.key = d.dataset.prepday; state.formKey = null; show("today"); setTimeout(() => $("trainCard").scrollIntoView({ block: "start" }), 50); return; }
      const st = e.target.closest("[data-start]"); if (st) { refreshPrep({ runStart: Number(st.dataset.start) }, "Začínáme na " + st.dataset.start + " km týdně ✓"); return; }
      const b = e.target.closest("[data-prep]"); if (!b) return; const a = b.dataset.prep;
      if (a === "edit") { openGoals(b.dataset.id || null); return; }
      if (a === "add") { openGoals(null, "run"); return; }
      if (a === "painok") { painClear(); showSave("Super, jedeme dál podle plánu ✓"); }
      else buildRacePrep(state.settings.hmDate, hmGoalSec(), state.settings.hmCourse || "");
      renderPrep();
    });
  }

  // ---------- tabulka: běhy a gym přehledně (jen čte zápisy z dnů) ----------
  const tbl = { tab: "run", ex: null };
  function tableRows() {
    if (tbl.tab === "run") return { head: ["Den", "Km", "Čas", "Tempo", "Tep", "Poznámka"], rows: [].concat(...Object.keys(state.days).sort().reverse().map(k => logsOf(k))).map(x => [fmtDate(x.k).slice(0, 3) + fmtShort(x.k), x.l.km ? nf1.format(x.l.km) : "", fmtDur(x.l.sec), fmtPace(paceOf(x.l)).replace("/km", ""), x.l.hr || "", x.l.note || (x.l.max ? "na plno" : "")]) };
    if (tbl.ex) return { head: ["Den", "Kg", "Opak.", "Max na 1", "Změna"], rows: liftHistory(tbl.ex).map((x, i, a) => [fmtShort(x.k) + " " + x.k.slice(0, 4), fmtKg(x.w), x.r || "", nf0.format(x.e), i ? (d => d > 0.05 ? "▲ " + nf1.format(d) : d < -0.05 ? "▼ " + nf1.format(-d) : "=")(x.e - a[i - 1].e) : ""]).reverse() };
    return { head: ["Cvik", "Naposled", "Nejlepší", "Za 4 týdny"], rows: strengthTable().map(x => [x.name, fmtLift(x.last), fmtLift(x.best), x.st[1]]), ids: strengthTable().map(x => x.id), cls: strengthTable().map(x => x.st[0]) };
  }
  // sílím / stojím / slábnu: nejlepší odhad maxima za 4 týdny proti 4–10 týdnům zpět
  function strengthTable() {
    const tk = todayKey();
    return Object.keys(LIFTS).map(id => {
      const h = liftHistory(id); if (!h.length) return null;
      const m = a => a.length ? Math.max(...a.map(x => x.e)) : null, now = m(h.filter(x => x.k > addDays(tk, -28))), was = m(h.filter(x => x.k <= addDays(tk, -28) && x.k > addDays(tk, -70)));
      const ch = now != null && was != null ? (now / was - 1) * 100 : null, pct = ch == null ? "" : " " + (ch >= 0 ? "+" : "−") + nf0.format(Math.abs(ch)) + " %";
      return { id, name: LIFTS[id], last: h[h.length - 1], best: h.reduce((a, x) => x.e > a.e ? x : a), st: now == null ? ["", "necvičíš"] : ch == null ? ["", "sbírám data"] : ch > 1.5 ? ["good", "sílíš" + pct] : ch < -1.5 ? ["bad", "slábneš" + pct] : ["warn", "stojíš"] };
    }).filter(Boolean).sort((a, b) => b.last.k.localeCompare(a.last.k) || a.name.localeCompare(b.name, "cs"));
  }
  function renderTable() {
    const t = tableRows();
    document.querySelectorAll("#tbTabs button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.t === tbl.tab)));
    $("tbTitle").textContent = tbl.tab === "run" ? "Všechny běhy" : tbl.ex ? LIFTS[tbl.ex] : "Všechny cviky"; $("tbAll").hidden = !(tbl.tab === "gym" && tbl.ex);
    $("tbHint").textContent = tbl.tab === "gym" && !tbl.ex ? "Klepni na cvik a uvidíš každý zápis." : "";
    $("tbBox").innerHTML = t.rows.length ? `<table class="tb ${tbl.tab === "run" ? "run" : ""}"><thead><tr>${t.head.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${t.rows.map((r, i) => `<tr${t.ids ? ` data-tbex="${esc(t.ids[i])}"` : ""}>${r.map((c, j) => `<td${t.cls && j === r.length - 1 ? ` class="${t.cls[i]}"` : ""}>${t.ids && !j ? `<button type="button">${esc(c)}</button>` : esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>` : `<p class="empty">Zatím nic zapsaného.</p>`;
  }
  function openTable(tab) { tbl.from = state.view; tbl.tab = tab; tbl.ex = null; $("tbMsg").textContent = ""; show("table"); }
  function bindTable() {
    $("tbTabs").addEventListener("click", e => { const b = e.target.closest("[data-t]"); if (!b) return; tbl.tab = b.dataset.t; tbl.ex = null; renderTable(); });
    $("tbBox").addEventListener("click", e => { const r = e.target.closest("[data-tbex]"); if (!r) return; tbl.ex = r.dataset.tbex; renderTable(); window.scrollTo(0, 0); });
    $("strengthSum").addEventListener("click", e => { const b = e.target.closest("[data-lift]"); if (b) { openTable("gym"); tbl.ex = b.dataset.lift; renderTable(); } });
    $("tbAll").onclick = () => { tbl.ex = null; renderTable(); };
    $("tbBack").onclick = () => show(tbl.from || "overview");
    $("tbCopy").onclick = () => { const t = tableRows(); copyText([t.head].concat(t.rows).map(r => r.map(c => String(c).replace(/\s+/g, " ")).join("\t")).join("\n"), () => { $("tbMsg").textContent = "Zkopírováno ✓ Vlož do Excelu nebo Google Tabulky."; }, () => { $("tbMsg").textContent = "Kopírování nejde, zkus to znovu."; }); };
    $("openTblRun").onclick = () => openTable("run"); $("openTblGym").onclick = () => openTable("gym");
  }

  const trainDone = k => !!(state.days[k] || {}).training || planOf(k).type === "run" && !!runOf(k);
  const firstDay = () => Object.keys(state.days).sort()[0] || null;
  // st: "done" | "open" | "fail" (už nejde splnit); m = celé metry, dohromady přesně 100
  function dayItems(k) {
    const d = state.days[k] || {}, p = planOf(k), s = state.settings, hs = habitsFor(k), tgt = k === todayKey() ? s.kcalTarget : d.kcalT || s.kcalTarget, b = bedMin(d.bed), out = [];
    if (!p.optional) out.push({ id: "training", w: 40, st: trainDone(k) ? "done" : "open", t: planName(p) });
    hs.forEach(h => out.push({ id: "h-" + h.k, w: 30 / hs.length, st: (d.habits || {})[h.k] ? "done" : "open", t: h.s || h.t }));
    out.push({ id: "food", w: 15, st: d.kcal != null && d.kcal >= tgt ? "done" : "open", t: nf0.format(tgt) + " kcal" });
    out.push({ id: "sleep", w: 15, st: b == null ? "open" : sleepSt(k), t: "Usnout do " + fmtMin(sleepLimit(k)) + " a spát " + fmtH0(sleepMinH()) + " h+" });
    const sum = out.reduce((a, x) => a + x.w, 0); let left = 100;
    out.forEach(x => { x.raw = x.w / sum * 100; x.m = Math.floor(x.raw); left -= x.m; });
    out.slice().sort((a, b2) => (b2.raw - b2.m) - (a.raw - a.m)).slice(0, left).forEach(x => { x.m++; });
    return out;
  }
  // metry dne; null = nehodnotí se (pauza, budoucnost, před prvním zápisem)
  function dayMeters(k) { const f = firstDay(); if (!f || k < f || k > todayKey() || pauseOf(k)) return null; return dayItems(k).filter(x => x.st === "done").reduce((a, x) => a + x.m, 0); }
  // dny v řadě aspoň s 80 m; pauza nepřeruší, dnešek se počítá, až je splněný
  function dayStreak() {
    const tk = todayKey(), f = firstDay(); let run = 0, best = 0; if (!f) return { cur: 0, best: 0 };
    for (let k = f; k <= tk; k = addDays(k, 1)) { const m = dayMeters(k); if (m == null || k === tk && m < 80) continue; run = m >= 80 ? run + 1 : 0; best = Math.max(best, run); }
    return { cur: run, best };
  }
  const dniV = n => n + " " + dni(n) + " v řadě";

  // ---------- disciplína: skóre týdne = průměr metrů uzavřených dní, série týdnů, skluz ----------
  // hodnotí uzavřené dny (do včerejška); v pondělí ráno, kdy žádný není, vezme dnešek
  function disciplineWeek(mon) {
    const tk = todayKey(), s = state.settings, all = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(mon, i)), first = firstDay(); if (!first) return null;
    let ks = all.filter(k => k < tk && k >= first && !pauseOf(k));
    if (!ks.length && all.includes(tk) && !pauseOf(tk)) ks = [tk];
    if (!ks.length) return null;
    let trN = 0, trOf = 0, hN = 0, hOf = 0, kN = 0, slN = 0;
    ks.forEach(k => {
      const d = state.days[k] || {};
      if (!planOf(k).optional) { trOf++; if (trainDone(k)) trN++; }
      habitsFor(k).forEach(h => { hOf++; if ((d.habits || {})[h.k]) hN++; });
      if (d.kcal != null && d.kcal >= (d.kcalT || s.kcalTarget)) kN++;
      if (sleepSt(k) === "done") slN++;
    });
    const parts = [["Tréninky", trOf ? trN / trOf : null, 40, trN + "/" + trOf], ["Návyky", hOf ? hN / hOf : null, 30, Math.round(hOf ? hN / hOf * 100 : 0) + " %"], ["Jídlo", kN / ks.length, 15, kN + "/" + ks.length + " dní"], ["Spánek", slN / ks.length, 15, slN + "/" + ks.length + " nocí"]];
    const score = Math.round(ks.reduce((a, k) => a + dayMeters(k), 0) / ks.length);
    return { score, parts, days: ks.length, trN, trOf, done: mon < mondayOf(tk) };
  }
  // týdny v řadě se všemi tréninky (pauza nepřeruší, čistě pauzový týden se přeskočí)
  function weekStreak() {
    const tk = todayKey(); let n = 0, best = 0, run = 0;
    const first = Object.keys(state.days).sort()[0]; if (!first) return { cur: 0, best: 0 };
    const weeks = []; for (let m = mondayOf(first); m < mondayOf(tk); m = addDays(m, 7)) weeks.push(m);
    weeks.forEach(m => { const dw = disciplineWeek(m); if (!dw || !dw.trOf) return; if (dw.trN >= dw.trOf) { run++; best = Math.max(best, run); } else run = 0; });
    n = run;
    const cw = disciplineWeek(mondayOf(tk)), curDone = cw && cw.trOf && [0, 1, 2, 3, 4, 5, 6].every(i => { const k = addDays(mondayOf(tk), i); return pauseOf(k) || planOf(k).optional || trainDone(k); });
    if (curDone) { n++; best = Math.max(best, n); }
    return { cur: n, best };
  }
  const discCls = v => v == null ? "none" : v >= 80 ? "good" : v >= 60 ? "warn" : "bad";
  // co se včera nepovedlo (pro pravidlo „nikdy 2× po sobě“)
  function missedOn(k) {
    if (pauseOf(k) || k >= todayKey()) return null;
    const first = Object.keys(state.days).sort()[0]; if (!first || k < first) return null; // před prvním zápisem nic nehodnotit
    const d = state.days[k] || {}, p = planOf(k), s = state.settings, out = { habits: habitsFor(k).filter(h => !(d.habits || {})[h.k]), training: !p.optional && !trainDone(k), kcal: d.kcal == null || d.kcal < (d.kcalT || s.kcalTarget) };
    out.bad = out.training || out.habits.length > habitsFor(k).length / 2;
    return out;
  }
  function renderDiscCard() {
    const tk = todayKey(), mon = mondayOf(tk), dw = disciplineWeek(mon), ws = weekStreak();
    const weeks = [7, 6, 5, 4, 3, 2, 1, 0].map(i => { const m = addDays(mon, -7 * i), x = disciplineWeek(m); return { m, v: x ? x.score : null }; });
    { const v = dw ? dw.score : null; $("discNow").innerHTML = v != null ? v + "<small>% tento týden</small>" : "—"; $("discStatus").innerHTML = `<span class="status ${discCls(v)}">${v == null ? "Sbírám data" : v >= 80 ? "Drží" : v >= 60 ? "Kolísá" : "Padá"}</span>`; }
    $("discHeat").innerHTML = Array.from({ length: 28 }, (_, i) => addDays(tk, i - 27)).map(x => { const v = dayMeters(x); return `<i${v == null ? ' class="no"' : ` style="background:color-mix(in srgb,var(--good) ${Math.max(8, v)}%,var(--in))"`} title="${fmtShort(x)}${v == null ? "" : ": " + v + " bodů"}"></i>`; }).join("");
    $("discParts").innerHTML = dw ? dw.parts.map(p => `<div class="dpart"><span>${p[0]}</span><i><b style="width:${p[1] == null ? 0 : Math.round(p[1] * 100)}%"></b></i><small>${p[1] == null ? "—" : esc(p[3])}</small></div>`).join("") : "";
    const ds = dayStreak();
    $("discAlt").innerHTML = `${ds.cur} ${dni(ds.cur)} v řadě aspoň 80, rekord ${ds.best}`;
    $("discStreak").innerHTML = `<b>${ws.cur}</b> ${ws.cur === 1 ? "týden" : ws.cur >= 2 && ws.cur <= 4 ? "týdny" : "týdnů"} v řadě všechny tréninky <small>· rekord ${ws.best}</small>`;
    if (weeks.some(w => w.v != null)) { weekBars($("discChart"), weeks.map(w => ({ m: w.m, parts: [{ v: w.v || 0, fill: `var(--${w.v >= 80 ? "good" : w.v >= 60 ? "warn" : "bad"})` }], label: w.v != null ? w.v + " %" : "" })), { min: 100, target: 80, targetLabel: "cíl 80 %", aria: "Disciplína po týdnech" }); return; }
    $("discChart").innerHTML = `<p class="empty">Skóre se počítá z uzavřených dní. Zítra tu bude první číslo.</p>`;
  }

  // ---------- jednotný sloupcový graf po týdnech (běh, zátěž, disciplína) ----------
  // weeks: [{m, parts: [{v, fill}], label?}], aktuální týden plný, starší ztlumené; hodnota nad sloupcem
  function weekBars(el, weeks, o = {}) {
    const W = Math.max(280, el.clientWidth || 320), H = o.h || 150, B = 22, T = 18;
    const tot = w => w.parts.reduce((a, p) => a + (p.v || 0), 0);
    const hi = Math.max(o.min || 1, o.target || 0, ...weeks.map(tot)) * 1.08, bw = W / weeks.length, bwid = Math.min(26, bw * 0.5);
    const y = v => H - B - (H - B - T) * v / hi;
    let g = `<line x1="0" x2="${W}" y1="${H - B}" y2="${H - B}" stroke="var(--line)"/>`;
    if (o.target) g += `<line x1="0" x2="${W}" y1="${y(o.target).toFixed(1)}" y2="${y(o.target).toFixed(1)}" stroke="var(--soft)" stroke-dasharray="3 4" opacity=".6"/><text x="2" y="${(y(o.target) - 4).toFixed(1)}">${esc(o.targetLabel || "")}</text>`;
    weeks.forEach((w, i) => {
      const cur = i === (o.cur ?? weeks.length - 1), x = i * bw + (bw - bwid) / 2, t = tot(w);
      let base = 0, rects = "";
      w.parts.forEach(p => { if (!p.v) return; const y0 = y(base), y1 = y(base + p.v); rects += `<rect x="${x.toFixed(1)}" y="${y1.toFixed(1)}" width="${bwid.toFixed(1)}" height="${Math.max(1.5, y0 - y1).toFixed(1)}" rx="${Math.min(6, bwid / 3).toFixed(1)}" fill="${p.fill}"/>`; base += p.v; });
      g += `<g class="${cur || o.cur != null && i > o.cur ? "" : "past"}">${rects}</g>`;
      if (t && !(weeks.length > 12 && (i - (o.cur || 0)) % 2)) g += `<text class="val${cur ? " cur" : ""}" x="${(x + bwid / 2).toFixed(1)}" y="${(y(t) - 5).toFixed(1)}" text-anchor="middle">${esc(w.label != null ? w.label : nf0.format(t))}</text>`;
      g += `<text class="${cur ? "cur" : ""}" x="${(x + bwid / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${cur ? "teď" : weeks.length > 9 && (i - (o.cur || 0)) % 2 ? "" : fmtShort(w.m)}</text>`;
    });
    el.innerHTML = `<svg class="chart wbars" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.aria || "Graf po týdnech")}">${g}</svg>`;
  }

  // ---------- JÍDLO (foto / text → AI odhad → seznam jídel) ----------
  const food = { pending: null, img: null, text: "", src: "", editId: null, busy: false, dayKey: null, delArm: null };
  const mealsOf = d => Array.isArray(d.meals) ? d.meals : [];
  const sumMeals = ms => ms.reduce((a, m) => ({ kcal: a.kcal + (+m.kcal || 0), protein: a.protein + (+m.protein || 0), carbs: a.carbs + (+m.carbs || 0), fat: a.fat + (+m.fat || 0) }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
  function proteinTarget() {
    const s = state.settings, w = avg7(todayKey()) ?? lastWeight() ?? s.startWeight;
    return w ? Math.round(w * (s.proteinPerKg || 2)) : null;
  }
  function renderMacros(d) {
    const s = state.settings, pt = proteinTarget();
    const kc = d.kcal ?? null, pr = d.protein ?? null;
    const pct = (v, t) => t ? Math.min(100, (v || 0) / t * 100).toFixed(1) : 0;
    $("mKcal").textContent = kc != null ? nf0.format(kc) : "0";
    $("mKcalT").textContent = "z " + nf0.format(s.kcalTarget) + " kcal";
    const T = macroTargets(), fs = $("fRing"), old = fs.querySelector("svg"); if (old) old.remove(); fs.insertAdjacentHTML("afterbegin", ringSvg("rgK", s.kcalTarget ? (kc || 0) / s.kcalTarget : 0, ...RCOL.food, 15));
    [["mCarb", d.carbs, T.carbs], ["mFat", d.fat, T.fat]].forEach(([id, v, t]) => { $(id).textContent = nf0.format(v || 0); $(id + "T").textContent = "/ " + nf0.format(t) + " g"; $(id + "Bar").style.width = pct(v, t) + "%"; });
    $("ydayBtn").hidden = mealsOf(d).length > 0 || !mealsOf(state.days[addDays(state.key, -1)] || {}).length;
    $("mProt").textContent = pr != null ? nf0.format(pr) : "0";
    $("mProtT").textContent = pt ? "/ " + pt + " g" : "zapiš váhu";
    $("mProtBar").style.width = pct(pr, pt) + "%";
    const left = s.kcalTarget - (kc || 0);
    $("kcalHint").textContent = kc == null ? "" : left > 0 ? "Chybí " + nf0.format(left) + " kcal" + (pt && pr != null && pt > pr ? " a " + nf0.format(pt - pr) + " g bílkovin" : "") : "Kalorický cíl splněn ✓";
  }
  function renderMeals() {
    const ms = mealsOf(currentDay());
    $("mealList").innerHTML = ms.length ? ms.map(m => `
      <li class="meal" data-id="${m.id}">
        <button type="button" class="meal-main" data-act="edit"><span class="meal-t">${esc(m.t || "")}</span><span class="meal-n">${esc(m.name || "Jídlo")}</span>
        <span class="meal-v"><b>${nf0.format(m.kcal || 0)}</b> kcal · <b>${nf0.format(m.protein || 0)}</b> g B</span></button>
        <button type="button" class="meal-del${food.delArm === m.id ? " armed" : ""}" data-act="del" aria-label="Smazat jídlo">${food.delArm === m.id ? "Smazat?" : "×"}</button>
      </li>`).join("") : `<li class="empty">Zatím žádné jídlo. Vyfoť talíř nebo ho popiš.</li>`;
  }
  // ---------- oblíbená jídla: jeden řádek, po klepnutí seznam ----------
  const FAV_TOP = 5, PORTIONS = [["½", 0.5, " (½)"], ["1×", 1, ""], ["1½", 1.5, " (1½)"], ["2×", 2, " (2×)"]];
  const POR_RE = / \((½|1½|2×)\)$/, favName = n => String(n || "").trim().replace(POR_RE, ""), favKey = n => favName(n).slice(0, 40).toLowerCase();
  const favsAll = () => state.settings.favorites || [];
  const jidel = n => n === 1 ? "1 jídlo" : n >= 2 && n <= 4 ? n + " jídla" : n + " jídel";
  // jak často se co jí (podle názvu bez porce) + poslední čísla na jednu porci
  function mealStats() {
    const out = {};
    Object.keys(state.days).sort().forEach(k => mealsOf(state.days[k]).forEach(m => {
      const key = favKey(m.name); if (!key || key === "jídlo" || !(m.kcal > 0)) return;
      const por = (PORTIONS.find(p => p[2] && String(m.name).trim().endsWith(p[2])) || PORTIONS[1])[1], one = v => Math.round((+v || 0) / por);
      const x = out[key] || (out[key] = { n: 0, fav: false, ids: {} });
      x.n++; if (m.src === "oblíbené") x.fav = true; if (m.fav) x.ids[m.fav] = (x.ids[m.fav] || 0) + 1;
      Object.assign(x, { key, last: k, name: favName(m.name), kcal: one(m.kcal), protein: one(m.protein), carbs: one(m.carbs), fat: one(m.fat) });
    }));
    return out;
  }
  // pořadí se počítá jen při otevření, ať řádky pod prstem neskáčou
  function favSort() {
    const st = mealStats(), cnt = f => { let n = (st[favKey(f.name)] || { n: 0 }).n; Object.values(st).forEach(x => { if (x.key !== favKey(f.name)) n += x.ids[f.id] || 0; }); return n; };
    food.favOrder = favsAll().map((f, i) => [f.id, cnt(f), i]).sort((a, b) => b[1] - a[1] || b[2] - a[2]).map(x => x[0]);
  }
  const favList = () => { const o = food.favOrder || []; return favsAll().slice().sort((a, b) => o.indexOf(a.id) - o.indexOf(b.id)); };
  // co v oblíbených není, ale dřív se z nich přidávalo nebo se jí často
  function favBack() {
    const have = new Set(favsAll().map(f => favKey(f.name)));
    return Object.values(mealStats()).filter(x => !have.has(x.key) && (x.fav || x.n >= 3)).sort((a, b) => b.fav - a.fav || b.n - a.n).slice(0, 12);
  }
  function favOpen(on) { food.favOpen = on; food.favEdit = food.favAll = false; food.favPor = food.favForm = food.favArm = null; if (on) favSort(); renderFavs(true); }
  function renderFavs(force) {
    if (!force && food.favForm && document.querySelector("#favList .fv-form")) return; // rozepsaná úprava se nesmí přepsat
    const n = favsAll().length, open = !!food.favOpen, ed = !!food.favEdit;
    $("favN").textContent = n ? jidel(n) : "zatím žádné"; $("favTog").setAttribute("aria-expanded", String(open));
    $("favList").hidden = !open; if (!open) { $("favList").innerHTML = ""; return; }
    const back = favBack(), list = favList(), shown = ed || food.favAll ? list : list.slice(0, FAV_TOP), lost = back.filter(x => x.fav).length;
    const nums = f => `<span>${nf0.format(f.kcal || 0)} kcal · ${nf0.format(f.protein || 0)} g bílkovin</span>`;
    const inp = (k, l, v) => `<label class="field">${l}<input data-f="${k}" type="number" inputmode="numeric" min="0" value="${v ?? 0}"></label>`;
    let h = shown.map(f => `<div class="fv-r" data-id="${esc(f.id)}"><button type="button" class="fv-n" data-fv="${ed ? "form" : "por"}" aria-expanded="${(ed ? food.favForm : food.favPor) === f.id}"><b>${esc(f.name)}</b>${nums(f)}</button>${ed
      ? `<button type="button" class="fv-x${food.favArm === f.id ? " armed" : ""}" data-fv="del" aria-label="Odebrat ${esc(f.name)} z oblíbených">${food.favArm === f.id ? "Odebrat?" : "×"}</button>`
      : `<button type="button" class="fv-p" data-fv="add" aria-label="Přidat ${esc(f.name)}">+</button>`}${!ed && food.favPor === f.id
      ? `<div class="fv-q">${PORTIONS.map((p, i) => `<button type="button" data-fv="q" data-i="${i}" aria-label="Přidat ${p[0]} porce">${p[0]}</button>`).join("")}</div>` : ""}${ed && food.favForm === f.id
      ? `<div class="fv-form"><label class="field full">Název<input data-f="name" type="text" maxlength="80" value="${esc(f.name)}"></label>${inp("kcal", "Kalorie", f.kcal)}${inp("protein", "Bílkoviny", f.protein)}${inp("carbs", "Sacharidy", f.carbs)}${inp("fat", "Tuky", f.fat)}<button type="button" class="btn sm" data-fv="save">Uložit</button></div>` : ""}</div>`).join("");
    if (!n) h += `<p class="hint">Klepni na zapsané jídlo a dej „Do oblíbených“. Příště ho přidáš jedním klepnutím.</p>`;
    if ((ed || !n) && back.length) h += `<p class="fv-h">Dřívější a častá jídla</p>` + back.map(x => `<div class="fv-r" data-key="${esc(x.key)}"><div class="fv-n"><b>${esc(x.name)}</b>${nums(x)}</div><button type="button" class="fv-b" data-fv="back" aria-label="Dát ${esc(x.name)} do oblíbených">☆ Přidat</button></div>`).join("");
    const left = ed || n <= FAV_TOP ? (!ed && n && lost ? `<button type="button" class="linkbtn" data-fv="edit">Vrátit dřívější (${lost})</button>` : "<span></span>") : `<button type="button" class="linkbtn" data-fv="all">${food.favAll ? "Ukázat méně" : "Ukázat všech " + n}</button>`;
    if (n) h += `<div class="fv-f">${left}<button type="button" class="linkbtn" data-fv="edit">${ed ? "Hotovo" : "Upravit"}</button></div>`;
    $("favList").innerHTML = h;
  }
  function favAdd(f, p) {
    const k = state.key, id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5), v = x => Math.round((+x || 0) * p[1]);
    const m = { id, t: nowHM(), name: f.name + p[2], kcal: v(f.kcal), protein: v(f.protein), carbs: v(f.carbs), fat: v(f.fat), src: "oblíbené", fav: f.id };
    food.favPor = null; setMeals(mealsOf(currentDay()).concat(m)); renderFavs(true);
    undoOffer("Přidáno: " + m.name + " · " + nf0.format(m.kcal) + " kcal", { fn: () => setMealsOn(k, mealsOf(state.days[k] || {}).filter(x => x.id !== id)) });
  }
  function favClick(e) {
    const b = e.target.closest("[data-fv]"); if (!b) return; const a = b.dataset.fv, row = b.closest(".fv-r"), f = row && favsAll().find(x => x.id === row.dataset.id);
    if (a === "all") food.favAll = !food.favAll;
    else if (a === "edit") { food.favEdit = !food.favEdit; food.favForm = food.favArm = food.favPor = null; }
    else if (a === "back") {
      const x = favBack().find(y => y.key === row.dataset.key); if (!x) return;
      saveFavs(favsAll().concat({ id: "f" + Date.now().toString(36), name: x.name, kcal: x.kcal, protein: x.protein, carbs: x.carbs, fat: x.fat }), "„" + x.name + "“ je v oblíbených ✓");
    }
    else if (!f) return;
    else if (a === "add") return favAdd(f, PORTIONS[1]);
    else if (a === "q") return favAdd(f, PORTIONS[+b.dataset.i]);
    else if (a === "por") food.favPor = food.favPor === f.id ? null : f.id;
    else if (a === "form") food.favForm = food.favForm === f.id ? null : f.id;
    else if (a === "save") {
      const g = k => row.querySelector(`[data-f="${k}"]`).value.trim(), name = g("name"), kcal = num(g("kcal"));
      if (!name || kcal == null) { showSave("Doplň název a kalorie"); return; }
      if (favsAll().some(x => x.id !== f.id && x.name.toLowerCase() === name.toLowerCase())) { showSave("Takové jídlo už v oblíbených máš"); return; }
      const v = k => Math.max(0, Math.round(num(g(k)) || 0)); food.favForm = null;
      saveFavs(favsAll().map(x => x.id === f.id ? { ...x, name, kcal: v("kcal"), protein: v("protein"), carbs: v("carbs"), fat: v("fat") } : x), "Uloženo ✓");
    }
    else if (food.favArm === f.id) { food.favArm = null; saveFavs(favsAll().filter(x => x.id !== f.id), "Odebráno z oblíbených"); }
    else { food.favArm = f.id; setTimeout(() => { if (food.favArm === f.id) { food.favArm = null; renderFavs(); } }, 3000); }
    renderFavs(true);
  }
  function saveFavs(favs, msg) { saveSettingsPatch({ favorites: favs }, msg); }
  // jídla dne, i když už je otevřený jiný den (Zpět)
  function setMealsOn(k, ms) {
    if (state.key === k) { setMeals(ms); return; }
    const x = sumMeals(ms), n = ms.length, v = y => n ? Math.round(y) : null; patchDay({ meals: ms, kcal: v(x.kcal), protein: v(x.protein), carbs: v(x.carbs), fat: v(x.fat) }, true, k);
  }
  function setMeals(ms) {
    const t = sumMeals(ms);
    const kcal = ms.length ? Math.round(t.kcal) : null, protein = ms.length ? Math.round(t.protein) : null;
    patchDay({ meals: ms, kcal, protein, carbs: ms.length ? Math.round(t.carbs) : null, fat: ms.length ? Math.round(t.fat) : null }, true);
    $("f-kcal").value = kcal ?? ""; $("f-prot").value = protein ?? "";
    renderMeals(); renderMacros(currentDay());
  }
  const nowHM = () => { const d = new Date(); return pad(d.getHours()) + ":" + pad(d.getMinutes()); };

  function openPending(src, values) {
    food.dayKey = state.key; food.src = src;
    const v = values || { name: "", kcal: "", protein: "", carbs: "", fat: "", items: [], note: "" };
    food.pending = v;
    $("aiBox").hidden = false;
    $("aiImg").hidden = !food.img; if (food.img) $("aiImg").src = food.img.preview;
    $("p-name").value = v.name ?? ""; $("p-kcal").value = v.kcal ?? ""; $("p-prot").value = v.protein ?? "";
    $("p-carbs").value = v.carbs ?? ""; $("p-fat").value = v.fat ?? "";
    $("aiItems").innerHTML = (v.items || []).map(i => `<span>${esc(i.name)}${i.grams ? " " + i.grams + " g" : ""} · ${i.kcal} kcal</span>`).join("");
    $("aiNote").textContent = (v.note ? (v.confidence ? "Jistota: " + v.confidence + ". " : "") + v.note : "") + (v.model && /lite/.test(v.model) ? " (Hlavní model byl vytížený, odhadl to záložní – radši zkontroluj čísla.)" : "");
    $("aiHintRow").hidden = src === "ručně";
    $("aiAdd").textContent = food.editId ? "Uložit změny" : "Přidat jídlo";
    $("aiBox").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
  function closePending() {
    food.pending = null; food.img = null; food.text = ""; food.editId = null; food.busy = false;
    $("aiBox").hidden = true; $("textBox").hidden = true; $("ai-hint").value = ""; $("aiStatus").textContent = "";
    $("aiImg").removeAttribute("src");
  }
  function aiErrorText(e) {
    const m = String((e && (e.message || e.code)) || e);
    if (/app.?check|attestation|unauthenticated|401/i.test(m)) return "AI zatím blokuje ochrana App Check (nastavení ještě není hotové). Zadej hodnoty ručně.";
    if (/high demand|overloaded|unavailable|try again later|\[50[0-4]/i.test(m)) return "Gemini je teď u Googlu přetížený (všechny modely). Zkus to za pár minut, nebo zadej hodnoty ručně.";
    if (/quota|\[429|resource.?exhausted|rate.?limit/i.test(m)) return "Denní limit AI je vyčerpaný. Zadej hodnoty ručně, zítra to pojede.";
    if (/network|failed to fetch|offline/i.test(m) || !navigator.onLine) return "Chybí internet. Odhad z fotky potřebuje připojení, hodnoty můžeš zadat ručně.";
    if (/JSON|Unexpected token/i.test(m)) return "AI vrátila nečitelnou odpověď. Zkus to znovu.";
    return "Odhad se nepovedl: " + m.slice(0, 140);
  }
  async function runEstimate() {
    if (food.busy) return;
    const ai = DEMO ? demoAI : window.TVT_AI;
    if (!ai) { $("aiStatus").textContent = "AI se ještě načítá – zkus to za pár sekund."; return; }
    food.busy = true; $("aiRedo").disabled = $("aiAdd").disabled = true;
    const t0 = Date.now(), tick = () => { const s = Math.round((Date.now() - t0) / 1000); $("aiStatus").innerHTML = '<span class="spin"></span> Odhaduji… ' + s + ' s' + (s >= 12 ? " · Gemini je teď pomalejší, ještě chvilku" : ""); };
    tick(); const timer = setInterval(tick, 1000);
    try {
      const r = await ai.estimate({ image: food.img ? { data: food.img.data, mime: food.img.mime } : null, text: food.text, hint: $("ai-hint").value.trim() });
      if (!food.pending) return;
      openPending(food.src, r);
      const secs = Math.max(1, Math.round((Date.now() - t0) / 1000));
      $("aiStatus").textContent = (r.items && r.items.length ? "Odhad hotový za " + secs + " s – zkontroluj a případně uprav." : "Jídlo jsem nepoznal – doplň hodnoty ručně.");
    } catch (e) {
      $("aiStatus").textContent = aiErrorText(e);
    } finally {
      clearInterval(timer);
      food.busy = false; $("aiRedo").disabled = $("aiAdd").disabled = false;
    }
  }
  async function compressImage(file, max = 1024) {
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
      const sc = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
      const w = Math.round(img.naturalWidth * sc), h = Math.round(img.naturalHeight * sc);
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      c.getContext("2d").drawImage(img, 0, 0, w, h);
      const dataUrl = c.toDataURL("image/jpeg", 0.82);
      return { data: dataUrl.split(",")[1], mime: "image/jpeg", preview: dataUrl };
    } finally { URL.revokeObjectURL(url); }
  }
  // demo odhad (jen bez Firebase – kvůli zkoušení vzhledu)
  const demoAI = { estimate: () => new Promise(r => setTimeout(() => r({ name: "Kuře s rýží (demo)", items: [{ name: "rýže", grams: 200, kcal: 260, protein: 5, carbs: 57, fat: 1 }, { name: "kuřecí prsa", grams: 150, kcal: 250, protein: 46, carbs: 0, fat: 6 }, { name: "olej", grams: 10, kcal: 90, protein: 0, carbs: 0, fat: 10 }], kcal: 600, protein: 51, carbs: 57, fat: 17, confidence: "střední", note: "Demo odhad – v appce s Firebase odhaduje Gemini." }), 700)),
    runPlan: ctx => new Promise(r => setTimeout(() => r({ intro: "Demo plán: stavíme objem, jeden kvalitní trénink.", tip: "Long run drž v konverzačním tempu.", days: ctx.data.planovany_tyden.bezecke_dny.map((d, i) => ({ key: d.datum, title: ["Intervaly 6× 800 m", "Lehký běh", "Long run"][i], km: [9, 6, 14][i], text: ["15 min rozklus\n6× 800 m v 4:30/km, pauza 2 min klus\n10 min výklus", "6 km lehce, zóna 2", "14 km v 6:00–6:15/km"][i] })) }), 300)),
    runReview: ctx => new Promise(r => setTimeout(() => { const nx = ctx.data.dalsi_naplanovane_behy[0]; r({ verdict: "good", head: "Dobrý běh, tempo sedí", text: "Demo rozbor: tempo i tep odpovídají plánu. Příště můžeš přidat 1 km.", next: nx ? { key: nx.datum, text: "Demo úprava: 7 km lehce, zóna 2" } : null }); }, 300)),
    runAsk: (ctx, q) => new Promise(r => setTimeout(() => r({ answer: "Demo odpověď trenéra na: " + q }), 300)),
    coachChat: (ctx, o) => new Promise(r => setTimeout(() => { const st = ctx.data.stav, b = typeof st.beh === "object" ? st.beh : null; r({ answer: "Demo trenér: " + o.question + "\n" + (b ? "Forma VDOT " + b.forma_vdot + ", půlmaraton teď " + b.odhad_pulmaraton + ", lehce " + b.tempa.lehce + "." : "Zatím nemám běhy s časem.") + " Historie: " + o.history.length + " zpráv.", remember: /lýtk/i.test(o.question) ? ["Po dlouhém běhu ho bolí lýtko"] : [], advice: /zítra|plán/i.test(o.question) ? "Zítra lehce 6 km v zóně 2." : null, summary: o.old && o.old.length ? "Demo shrnutí starších zpráv." : null }); }, 300)),
    coachWeek: () => new Promise(r => setTimeout(() => r({ head: "Solidní týden, spánek pokulhává", good: ["Všechny 3 běhy splněné (24 km)", "Bench +2,5 kg"], bad: ["Spánek Ø 6,4 h, cíl 7 h"], focus: "Do postele do 23:00 aspoň 5 nocí.", next: "Po: tempo 3× 2 km v tempu prahu\nČt: 6 km lehce\nSo: long run 14 km\nGym: nohy jen udržovat" }), 300)),
    profileFacts: () => new Promise(r => setTimeout(() => r({ age: 30, hrMax: 192, hrRest: 52, easyHr: null, easyPace: "6:10", records: [{ km: 10, time: "50:00", date: addDays(todayKey(), -60) }, { km: 5, time: "1:10", date: null }], longest: { km: 18, date: null }, bestWeekKm: 38, usualWeekKm: 25, injuries: ["demo: holeň při rychlém nárůstu km"], works: ["demo: pravidelné lehké běhy"], avoid: [] }), 200)),
    runFromImages: () => new Promise(r => setTimeout(() => r({ isRun: true, km: 10.05, time: "52:40", hr: 148, hrMax: 171, pace: "5:14/km", cadence: 168, elevation: 42, calories: 720, date: null, splits: "5:20, 5:15, 5:12…", other: "Tréninkový efekt aerobní 3,2." }), 300)) };

  function bindFood() {
    const onPhoto = async e => {
      const f = e.target.files && e.target.files[0]; e.target.value = "";
      if (!f) return;
      closePending();
      try { food.img = await compressImage(f, 768); } catch (err) { $("aiStatus").textContent = "Fotku se nepodařilo načíst."; return; }
      openPending("foto"); runEstimate();
    };
    $("f-photo").addEventListener("change", onPhoto);
    $("f-gallery").addEventListener("change", onPhoto);
    // předehřát AI už při klepnutí na foťák / galerii / popis (než vybereš fotku)
    const warmAI = () => { if (!DEMO && window.TVT_AI && window.TVT_AI.warm) window.TVT_AI.warm(); };
    ["f-photo", "f-gallery", "btnText"].forEach(id => $(id).addEventListener("click", warmAI));
    $("btnText").onclick = () => { closePending(); $("textBox").hidden = false; $("f-foodText").focus(); };
    $("btnTextGo").onclick = () => {
      const t = $("f-foodText").value.trim(); if (!t) { $("f-foodText").focus(); return; }
      food.text = t; $("textBox").hidden = true; $("f-foodText").value = ""; openPending("text"); runEstimate();
    };
    $("btnManual").onclick = () => { closePending(); openPending("ručně"); $("p-name").focus(); };
    $("aiRedo").onclick = runEstimate;
    $("aiCancel").onclick = closePending;
    $("aiAdd").onclick = () => {
      const kcal = num($("p-kcal").value);
      if (kcal == null) { $("aiStatus").textContent = "Doplň aspoň kalorie."; $("p-kcal").focus(); return; }
      const meal = { id: food.editId || Date.now().toString(36), t: nowHM(), name: $("p-name").value.trim() || "Jídlo",
        kcal: Math.round(kcal), protein: Math.round(num($("p-prot").value) || 0), carbs: Math.round(num($("p-carbs").value) || 0), fat: Math.round(num($("p-fat").value) || 0), src: food.src };
      let ms = mealsOf(currentDay()).slice();
      if (food.editId) { const old = ms.find(m => m.id === food.editId); if (old) { meal.t = old.t; if (old.fav && old.name === meal.name) { meal.fav = old.fav; meal.src = old.src; } } ms = ms.map(m => m.id === food.editId ? meal : m); }
      else ms.push(meal);
      closePending(); setMeals(ms); showSave("Jídlo uloženo ✓");
    };
    $("aiFav").onclick = () => {
      const name = $("p-name").value.trim(), kcal = num($("p-kcal").value);
      if (!name || kcal == null) { $("aiStatus").textContent = "Pro oblíbené doplň název a kalorie."; return; }
      const v = id => Math.round(num($(id).value) || 0), old = favsAll().find(f => f.name.toLowerCase() === name.slice(0, 80).toLowerCase());
      const fav = { id: old ? old.id : "f" + Date.now().toString(36), name: name.slice(0, 80), kcal: Math.round(kcal), protein: v("p-prot"), carbs: v("p-carbs"), fat: v("p-fat") };
      saveFavs(old ? favsAll().map(f => f.id === old.id ? fav : f) : favsAll().concat(fav), "„" + fav.name + "“ uloženo do oblíbených ✓"); renderFavs();
      $("aiStatus").textContent = "Uloženo do oblíbených. Příště ho přidáš jedním klepnutím.";
    };
    $("favTog").onclick = () => favOpen(!food.favOpen);
    $("favList").addEventListener("click", favClick);
    $("mealList").addEventListener("click", e => {
      const btn = e.target.closest("button[data-act]"); if (!btn) return;
      const id = btn.closest(".meal").dataset.id, ms = mealsOf(currentDay());
      if (btn.dataset.act === "del") {
        if (food.delArm === id) { food.delArm = null; setMeals(ms.filter(m => m.id !== id)); }
        else { food.delArm = id; renderMeals(); setTimeout(() => { if (food.delArm === id) { food.delArm = null; renderMeals(); } }, 3000); }
      } else {
        const m = ms.find(x => x.id === id); if (!m) return;
        closePending(); food.editId = id; openPending(m.src === "ručně" ? "ručně" : "text", { ...m, items: [], note: "" });
        $("aiHintRow").hidden = true;
      }
    });
  }

  // ---------- stats ----------
  function weightsBetween(fromK, toK) {
    const out = [];
    for (let k = fromK; k <= toK; k = addDays(k, 1)) { const w = (state.days[k] || {}).weight; if (w != null) out.push(w); }
    return out;
  }
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  function avg7(endK) { const w = weightsBetween(addDays(endK, -6), endK); return w.length >= 2 ? avg(w) : (w.length ? w[0] : null); }
  function allHabits(d, k) { return d && d.habits && habitsFor(k).every(h => d.habits[h.k]); }
  function streaks(upTo) {
    const tk = upTo || todayKey();
    let k = allHabits(state.days[tk], tk) || pauseOf(tk) ? tk : addDays(tk, -1), cur = 0;
    for (let guard = 0; guard < 4000; guard++) { if (pauseOf(k)) { if (allHabits(state.days[k], k)) cur++; k = addDays(k, -1); continue; } if (!allHabits(state.days[k], k)) break; cur++; k = addDays(k, -1); }
    let best = 0, run = 0;
    const keys = Object.keys(state.days).sort();
    if (keys.length) for (let k2 = keys[0]; k2 <= tk; k2 = addDays(k2, 1)) { if (allHabits(state.days[k2], k2)) { run++; best = Math.max(best, run); } else if (!pauseOf(k2)) run = 0; }
    return { cur, best };
  }
  function rateAt(k) {
    const a = weightsBetween(addDays(k, -6), k), b = weightsBetween(addDays(k, -13), addDays(k, -7));
    return a.length >= 2 && b.length >= 2 ? avg(a) - avg(b) : null;
  }
  function firstWeight() { const ks = Object.keys(state.days).filter(k => state.days[k].weight != null).sort(); return ks.length ? state.days[ks[0]].weight : null; }
  function lastWeight() { const ks = Object.keys(state.days).filter(k => state.days[k].weight != null).sort(); return ks.length ? state.days[ks[ks.length - 1]].weight : null; }

  // ---------- charts ----------
  // ---------- váha: týdny + graf ----------
  // průměr vážení v týdnu Po–Ne (jen do dneška) a změna proti předchozímu týdnu
  function weekWeight(mon, upTo) {
    const end = addDays(mon, 6), to = upTo && upTo < end ? upTo : end;
    const cur = weightsBetween(mon, to), prev = weightsBetween(addDays(mon, -7), addDays(mon, -1));
    const a = avg(cur), b = avg(prev);
    return { mon, end, n: cur.length, avg: a, prevAvg: b, ch: a != null && b != null ? a - b : null };
  }
  // slovně + barva podle tempa objemu (ideál +0,25–0,5 kg/týden)
  function weekChange(ch) {
    if (ch == null) return { t: "—", c: "none", v: "" };
    const r = Math.round(ch * 10) / 10, v = (r > 0 ? "+" : r < 0 ? "−" : "±") + nf1.format(Math.abs(r)) + " kg";
    if (Math.abs(r) < 0.1) return { t: "stejně", c: "warn", v };
    if (r < 0) return { t: "shodil", c: "bad", v };
    return { t: "nabral", c: r < 0.25 ? "warn" : r <= 0.5 ? "good" : "bad", v };
  }
  // jeden graf = jedna čára: "now" všechna vážení, "avg" průměr 7 dní
  function weightChart(pts, mode, W, n, k0) {
    W = Math.max(280, W || 350); const H = W < 500 ? 200 : 260, L = 34, R = 14, T = 14, B = 26, avgM = mode === "avg", col = avgM ? "var(--good)" : "var(--ink)";
    if (pts.length < 2) return `<p class="empty">Graf se ukáže po 2 zápisech váhy.</p>`;
    let lo = Math.min(...pts.map(p => p.y)), hi = Math.max(...pts.map(p => p.y)); const pad = Math.max(0.3, (hi - lo) * 0.12); lo -= pad; hi += pad; n = n || 1;
    const sx = x => (L + x / n * (W - L - R)).toFixed(1), sy = y => (T + (1 - (y - lo) / (hi - lo)) * (H - T - B)).toFixed(1), step = [0.5, 1, 2, 5, 10].find(st => (hi - lo) / st <= 4) || 10, last = pts[pts.length - 1];
    let g = ""; for (let y = Math.ceil(lo / step) * step; y <= hi; y += step) g += `<line x1="${L}" x2="${W - R}" y1="${sy(y)}" y2="${sy(y)}" stroke="var(--line)"/><text x="${L - 8}" y="${Number(sy(y)) + 4}" text-anchor="end">${nf1.format(y).replace(/,0$/, "")}</text>`;
    const line = `<path d="${pts.map((p, i) => (i ? "L" : "M") + sx(p.x) + " " + sy(p.y)).join("")}" fill="none" stroke="${col}" stroke-width="${avgM ? 4 : 2}" stroke-linejoin="round" stroke-linecap="round"/>`;
    const dots = avgM || n > 95 ? "" : pts.map(p => `<circle cx="${sx(p.x)}" cy="${sy(p.y)}" r="3" fill="${col}"><title>${fmtShort(p.k)}: ${nf1.format(p.y)} kg</title></circle>`).join("");
    return `<svg class="chart wchart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${avgM ? "Graf průměrné váhy" : "Graf všech vážení"}">${g}${line}${dots}<circle cx="${sx(last.x)}" cy="${sy(last.y)}" r="6.5" fill="${col}" stroke="var(--card)" stroke-width="3"/><text x="${L}" y="${H - 6}">${fmtShort(k0)}</text><text x="${W - R}" y="${H - 6}" text-anchor="end">dnes</text></svg>`;
  }
  const weightMode = () => { try { return localStorage.getItem("tvt-wmode") === "now" ? "now" : "avg"; } catch (e) { return "avg"; } };
  function renderWeightCard() {
    const tk = todayKey();
    let range = state.wRange;
    if (!range) { try { range = localStorage.getItem("tvt-wrange2"); } catch (e) { range = null; } }
    if (!["28", "90", "all"].includes(range)) range = "28";
    state.wRange = range;
    document.querySelectorAll("#wRange button").forEach(b => b.setAttribute("aria-pressed", b.dataset.r === range ? "true" : "false"));
    const fw = Object.keys(state.days).filter(k => k <= tk && state.days[k].weight != null).sort()[0];
    let from = range === "all" ? (fw || addDays(tk, -27)) : addDays(tk, -(Number(range) - 1));
    if (range === "all" && from > addDays(tk, -13)) from = addDays(tk, -13);
    const pts = [], aPts = [];
    let n = 0;
    for (let i = 0, k = from; k <= tk; i++, k = addDays(k, 1)) {
      n = i;
      const w = (state.days[k] || {}).weight;
      if (w != null) { pts.push({ x: i, y: w, k }); const a = avg7(k); if (a != null) aPts.push({ x: i, y: a }); }
    }
    const mode = weightMode(), avgM = mode === "avg", lwK = Object.keys(state.days).filter(k => k <= tk && state.days[k].weight != null).sort().pop(), now = avgM ? avg7(tk) ?? (lwK ? avg7(lwK) : null) : lwK ? state.days[lwK].weight : null, r = rateAt(tk), rc = weekChange(r), gw = goalWeight(tk), a7 = avg7(tk);
    document.querySelectorAll("#wMode button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.m === mode)));
    $("wChart").innerHTML = weightChart(avgM ? aPts : pts, mode, $("wChart").clientWidth, n, from);
    $("wNow").innerHTML = now != null ? nf1.format(now) + "<small>kg</small>" : "—";
    $("wNowS").innerHTML = now == null ? "Zatím žádné vážení." : avgM ? "posledních 7 dní" + (r != null ? ` · <span class="wchg ${rc.c}">${rc.v} za týden</span>` : "") : "vážení " + (lwK === tk ? "dnes" : lwK === addDays(tk, -1) ? "včera" : fmtShort(lwK));
    const miss = gw && a7 != null ? gw.target - a7 : null; $("wGoal").hidden = miss == null;
    if (miss != null) $("wGoal").innerHTML = `<span>Cíl ${fmtKg(gw.target)} kg</span><b>${Math.abs(miss) < 0.05 || (gw.start != null && (gw.target - gw.start) * miss <= 0) ? "průměr je tam ✓" : "průměru chybí " + (miss < 0 ? "−" : "") + nf1.format(Math.abs(miss)) + " kg"}</b>`;
    // týden po týdnu
    const weeks = [];
    for (let mon = mondayOf(tk), i = 0; weeks.length < 6 && i < 104; mon = addDays(mon, -7), i++) {
      const wk = weekWeight(mon, tk); if (wk.n) weeks.push(wk);
      if (!fw || mon < fw) break;
    }
    const maxAbs = Math.max(0.8, ...weeks.map(w => Math.abs(w.ch || 0)));
    $("wWeeks").innerHTML = weeks.length ? weeks.map(w => {
      const c = weekChange(w.ch), cur = w.mon === mondayOf(tk);
      const pct = w.ch != null ? Math.max(2, Math.min(50, Math.abs(w.ch) / maxAbs * 50)) : 0;
      const bar = w.ch != null ? `<i class="${c.c}" style="${w.ch >= 0 ? "left" : "right"}:50%;width:${pct.toFixed(1)}%"></i>` : "";
      return `<li${cur ? ' class="cur"' : ""}><span class="wk">${fmtShort(w.mon)} – ${fmtShort(w.end)}<small>${cur ? "zatím · " : ""}${w.n}× vážení</small></span>
        <span class="wa">${nf1.format(w.avg)}<small> kg</small></span><span class="wbar" aria-hidden="true">${bar}</span>
        <span class="wchg ${c.c}">${w.ch != null ? c.v + "<small>" + c.t + "</small>" : "—<small>bez srovnání</small>"}</span></li>`;
    }).join("") : `<li class="empty">Zatím žádné vážení.</li>`;
  }

  function barChart(items, target, fmt, unitLabel, W) {
    W = Math.max(280, W || 320); const H = 180, L = 34, R = 6, T = 10, B = 22;
    const vals = items.map(i => i.v).filter(v => v != null);
    if (!vals.length) return `<p class="empty">Zatím žádná data.</p>`;
    const hi = Math.max(target * 1.15, ...vals) || 1;
    const sy = y => T + (1 - y / hi) * (H - T - B);
    const bw = (W - L - R) / items.length;
    let g = "";
    [0, target].forEach(y => { g += `<line x1="${L}" x2="${W - R}" y1="${sy(y)}" y2="${sy(y)}" stroke="${y ? "var(--clay)" : "var(--line)"}" ${y ? 'stroke-dasharray="4 3"' : ""} stroke-width="1"/>`; });
    g += `<text x="${L - 4}" y="${sy(target) + 3}" text-anchor="end">${fmt(target)}</text>`;
    items.forEach((it, i) => {
      const x = L + i * bw + bw * 0.18, w = bw * 0.64;
      if (it.v != null) { const y = sy(it.v); g += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${(sy(0) - y).toFixed(1)}" rx="3" fill="${it.v >= target ? "var(--sage)" : "var(--sage-l)"}" stroke="var(--sage)" stroke-width="${it.v >= target ? 0 : 1}"><title>${fmtShort(it.k)}: ${fmt(it.v)} ${unitLabel}</title></rect>`; }
      else g += `<circle cx="${(x + w / 2).toFixed(1)}" cy="${sy(0) - 3}" r="1.6" fill="var(--line)"/>`;
      if (i % 2 === 0 || items.length <= 7) g += `<text x="${(x + w / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${DAYS_SHORT[parseKey(it.k).getDay()]}</text>`;
    });
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Sloupcový graf">${g}</svg>`;
  }

  // ---------- OVERVIEW ----------
  function renderOverview() {
    const s = state.settings, tk = todayKey();
    const cur = avg7(tk), prev = avg7(addDays(tk, -7));
    const nowW = weightsBetween(addDays(tk, -6), tk), prevW = weightsBetween(addDays(tk, -13), addDays(tk, -7));
    let rate = null;
    if (nowW.length >= 2 && prevW.length >= 2) rate = cur - prev;
    // tempo · za 4 týdny · od startu
    const sgn = v => (v > 0.05 ? "+" : v < -0.05 ? "−" : "±") + nf1.format(Math.abs(v)) + " kg";
    const cls = v => v == null ? "" : v > 0.05 ? "up" : v < -0.05 ? "down" : "";
    const m4 = avg7(addDays(tk, -28)), st0 = s.startWeight ?? firstWeight(), nowA = cur ?? lastWeight();
    const d4 = cur != null && m4 != null ? cur - m4 : null, dS = nowA != null && st0 != null ? nowA - st0 : null;
    const tile = (l, v, c, sub) => `<div class="kpi"><div class="l">${l}</div><div class="v sm ${c}">${v}</div><div class="s">${sub}</div></div>`;
    $("wStats").innerHTML = tile("Tempo", rate != null ? sgn(rate) : "—", cls(rate), rate != null ? "za týden" : "potřeba 2 týdny") +
      tile("Za 4 týdny", d4 != null ? sgn(d4) : "—", cls(d4), "Ø proti Ø") + tile("Od startu", dS != null ? sgn(dS) : "—", cls(dS), st0 != null ? "z " + nf1.format(st0) + " kg" : "");
    let st = '<span class="status none">Sbírám data</span>';
    const gw = goalWeight(tk), gwi = gw ? goalInfo(gw, tk) : null;
    if (rate != null && gwi && gwi.need != null) {
      rate = Math.round(rate * 10) / 10;
      st = rate >= gwi.need - 0.1 ? '<span class="status good">Jedeš na cíl ' + fmtKg(gw.target) + ' kg</span>' : '<span class="status warn">Na cíl potřebuješ ' + (gwi.need >= 0 ? "+" : "−") + nf1.format(Math.abs(gwi.need)) + ' kg/týden</span>';
    } else if (rate != null) {
      rate = Math.round(rate * 10) / 10;
      if (rate < 0.25) st = '<span class="status warn">Pomalé · přidej 200 kcal</span>';
      else if (rate <= 0.5) st = '<span class="status good">Ideální tempo 0,25–0,5 kg</span>';
      else st = '<span class="status bad">Moc rychle · uber 200 kcal</span>';
    }
    $("rateStatus").innerHTML = st;
    renderKcalSuggest();
    renderGoalsOv();
    renderFood();
    renderYearMap();
    renderStrength();
    renderRecords();

    // week
    const mon = mondayOf(tk);
    let done = 0, bonus = 0, hDone = 0, hTotal = 0, req = 0, pauseDays = 0;
    for (let i = 0; i < 7; i++) {
      const k = addDays(mon, i), d = state.days[k] || {}, p = planOf(k);
      if (pauseOf(k)) { if (d.training) bonus++; pauseDays++; }
      else if (d.training) { if (p.optional) bonus++; else done++; }
      if (!pauseOf(k) && !p.optional) req++;
      const hs = habitsFor(k);
      if (k <= tk) { hTotal += hs.length; hDone += hs.filter(h => (d.habits || {})[h.k]).length; }
    }
    $("k-train").innerHTML = done + "<small>/ " + req + "</small>";
    $("k-trainS").textContent = pauseDays ? "pauza " + pauseDays + " " + dni(pauseDays) + (bonus ? " · navíc " + bonus : "") : bonus ? "+ chill run" : "4 gym + 2 běhy";
    const habNow = hTotal ? Math.round(hDone / hTotal * 100) : null;
    let pD = 0, pT = 0; for (let i = 0; i < 7; i++) { const k = addDays(mon, i - 7), d = state.days[k] || {}; habitsFor(k).forEach(h => { pT++; if ((d.habits || {})[h.k]) pD++; }); }
    const habPrev = pT ? Math.round(pD / pT * 100) : null;
    $("k-hab").innerHTML = habNow != null ? habNow + "<small>%</small>" : "—";
    const hd = habNow != null && habPrev != null ? habNow - habPrev : null;
    $("k-habS").innerHTML = hd == null ? "" : hd > 0 ? `<span class="cmp up">▲ +${hd} % proti minulému</span>` : hd < 0 ? `<span class="cmp down">▼ −${-hd} % proti minulému</span>` : `<span class="cmp eq">= stejně jako minule</span>`;
    const per = {}; for (let i = 0; i < 14; i++) { const k = addDays(tk, -i - 1), d = state.days[k] || {}; habitsFor(k).forEach(h => { per[h.k] = per[h.k] || { t: h.t, n: 0, of: 0 }; per[h.k].of++; if ((d.habits || {})[h.k]) per[h.k].n++; }); }
    const weak = Object.values(per).sort((a, b) => a.n / a.of - b.n / b.of)[0];
    $("k-weak").textContent = weak && weak.n < weak.of ? weak.t.split(":")[0] : "—";
    $("k-weakS").textContent = weak && weak.n < weak.of ? weak.n + "/" + weak.of + " za 14 dní" : "všechny drží";
    $("habTable").innerHTML = habitTable(mon);
    const sk = streaks();
    $("k-streak").innerHTML = sk.cur + "<small>" + dni(sk.cur) + "</small>";
    $("k-streakS").textContent = "rekord " + sk.best + " · cíl 30";
    renderSleepCard();
    renderRunCard();
    renderDiscCard();
    renderRaceCard();

    // charts
    renderWeightCard();
    const last14 = []; for (let i = 13; i >= 0; i--) { const k = addDays(tk, -i); last14.push(k); }
    $("kChart").innerHTML = barChart(last14.map(k => ({ k, v: (state.days[k] || {}).kcal ?? null })), s.kcalTarget, v => nf0.format(v), "kcal", $("kChart").clientWidth);
    const pt = proteinTarget() || 160;
    $("pChart").innerHTML = barChart(last14.map(k => ({ k, v: (state.days[k] || {}).protein ?? null })), pt, v => nf0.format(v), "g", $("pChart").clientWidth);
    const k7 = [], p7 = []; for (let i = 0; i < 7; i++) { const d = foodDay(addDays(tk, -i)); if (d.kcal != null) k7.push(d.kcal); if (d.protein != null) p7.push(d.protein); }
    $("kAvg").textContent = k7.length ? "Ø 7 dní: " + nf0.format(avg(k7)) + " kcal (cíl " + nf0.format(s.kcalTarget) + ")" : "";
    $("pAvg").textContent = p7.length ? "Ø 7 dní: " + nf0.format(avg(p7)) + " g (cíl " + pt + " g = " + nf1.format(s.proteinPerKg || 2) + " g/kg)" : "Cíl " + pt + " g = " + nf1.format(s.proteinPerKg || 2) + " g/kg";
    $("sChart").innerHTML = sleepTimeline(tk, $("sChart").clientWidth);

    // goals
    const bar = (v, max) => `<div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, v / max * 100).toFixed(1)}%"></div></div>`;
    $("goalsBox").innerHTML = `
      <div><div class="goalrow"><b>Návyky 30 dní v řadě</b><span>${Math.min(sk.cur, 30)} / 30</span></div>${bar(sk.cur, 30)}</div>
      <div><div class="goalrow"><b>Návyky 90 dní v řadě</b><span>${Math.min(sk.cur, 90)} / 90</span></div>${bar(sk.cur, 90)}</div>`;
  }

  // ---------- KOUČ: připravenost, dnešní plán, hlídač (pevná pravidla, počítá se v telefonu, bez AI) ----------
  const daysBetween = (a, b) => Math.round((parseKey(b) - parseKey(a)) / 864e5);
  const fmtHM = h => Math.floor(h) + ":" + String(Math.round((h % 1) * 60)).padStart(2, "0");
  function readiness(k) {
    const s = state.settings, d = state.days[k] || {}, h = sleepHours(d.bed, d.wake), e = d.energy, b = bedMin(d.bed);
    if (h == null && e == null) return null;
    let load = 0; for (let i = 1; i <= 2; i++) if ((state.days[addDays(k, -i)] || {}).training) load++;
    const target = s.sleepTarget || 7.5;
    const sSleep = h != null ? Math.max(0, Math.min(45, 45 * h / target)) : 25;
    const sReg = b == null ? 8 : b <= SLEEP_WIN[1] ? 15 : Math.max(0, 15 - (b - SLEEP_WIN[1]) / 10);
    const sEn = e != null ? (e - 1) / 4 * 25 : 15;
    const sLoad = [15, 10, 5][load];
    const score = Math.round(Math.min(100, sSleep + sReg + sEn + sLoad));
    const why = [];
    if (h != null && h < target - 0.75) why.push("Spal jsi jen " + fmtHM(h) + ".");
    if (b != null && b > SLEEP_WIN[1] + 30) why.push("Usnul jsi až v " + fmtMin(b) + ".");
    if (e != null && e <= 2) why.push("Energie je nízko.");
    if (load === 2) why.push("Máš za sebou 2 tréninky v řadě.");
    if (!why.length) why.push(h != null && e != null ? "Spánek i energie sedí." : h != null ? "Spánek sedí. Doplň energii." : "Energie sedí. Doplň spánek.");
    const lvl = score >= 70 ? ["Jeď naplno.", "good"] : score >= 50 ? ["Normální den.", "warn"] : ["Dneska ubrat.", "bad"];
    return { score, head: lvl[0], cls: lvl[1], why: why.slice(0, 2).join(" "), facts: [["spánek", h != null ? fmtHM(h) : "—"], ["energie", e != null ? e + "/5" : "—"], ["tréninky za 2 dny", load]] };
  }
  function coachPlan(k) {
    const pz = pauseOf(k);
    if (pz && pz.type === "sick") return sickPlan(k);
    const d = state.days[k] || {}, s = state.settings, p = planOf(k), pt = proteinTarget(), out = [];
    if (pz) return pz.type === "visit" ? visitPlan(k) : vacPlan(k, pz);
    const ym = k === todayKey() ? missedOn(addDays(k, -1)) : null;
    if (ym) {
      ym.habits.slice(0, 2).forEach(h => out.push({ id: "n2", done: !!(d.habits || {})[h.k], t: "Nikdy 2× po sobě: " + (h.s || h.t), s: "včera vynecháno, dnes ho dej jako první" }));
      if (ym.training) out.push({ done: !!d.training || (p.optional ? null : false), t: "Včerejší trénink vypadl", s: p.optional ? "dnes je volitelný běh, ideální ho dát" : "nenaháněj ho, ale dnešní dej určitě" });
    }
    const bs = backFrom(k, "sick", 3), bv = backFrom(k, "vac", 2);
    if (bs) out.push({ done: null, t: "Návrat po nemoci · den " + daysBetween(bs.to, k) + "/3", s: p.type === "gym" ? "Váhy na ~80 %, ať se tělo rozjede." : "Běž jen lehce, v konverzačním tempu." });
    else if (bv) out.push({ done: null, t: "Vítej zpět z dovolené", s: "Váhy navazují na dobu před dovolenou. Jedeme." });
    const wr = rateAt(k);
    out.push({ done: d.weight != null, t: "Zvážit se", s: d.weight != null ? nf1.format(d.weight) + " kg" + (wr != null ? " · průměr " + weekChange(wr).v + " za týden" : "") : "ráno po záchodě, než se najíš" });
    if (p.type === "gym") {
      let tip = ""; for (const id of exIdsFor(k)) { const sg = liftSuggestion(id, k); if (sg) { tip = LIFTS[id] + " zkus " + fmtKg(sg.w) + " kg × " + sg.r; break; } }
      const ph = racePhase(k), legsCare = ph && (ph.id === "peak" || ph.id === "taper") && /noh/i.test(p.label);
      out.push({ id: "training", done: !!d.training, t: "Gym · " + p.label, s: legsCare ? ph.name + ": nohy jen udržovat, o sérii míň a bez selhání" : tip || "zapiš nejtěžší sérii u každého cviku" });
    } else {
      const l = runOf(k), rt = runTextOf(k), q = rt && isQuality(rt), r = readiness(k);
      out.push({ id: p.optional ? null : "training", done: !!d.training || !!l, t: (p.optional ? "Volitelně · " : "Běh · ") + p.label,
        s: l ? [l.km && nf1.format(l.km) + " km", fmtDur(l.sec), fmtPace(paceOf(l))].filter(Boolean).join(" · ") + (l.review ? "" : " · dej rozbor od trenéra")
          : q && r && r.score < 50 ? "Připravenost " + r.score + ": intervaly dnes radši lehce" : rt ? rt.split("\n")[0].slice(0, 70) : p.optional ? "jen když se cítíš dobře" : "nech trenéra naplánovat týden" });
    }
    const y = foodDay(addDays(k, -1)), miss = y.kcal != null ? s.kcalTarget - y.kcal : null;
    out.push({ id: "food", done: d.kcal != null && d.kcal >= s.kcalTarget && (!pt || (d.protein != null && d.protein >= pt)), t: "Sníst " + nf0.format(s.kcalTarget) + " kcal" + (pt ? " a " + pt + " g bílkovin" : ""),
      s: d.kcal != null ? "zatím " + nf0.format(d.kcal) + " kcal" + (d.protein != null ? " · " + nf0.format(d.protein) + " g" : "") : miss > 150 ? "včera chybělo " + nf0.format(miss) + " kcal, přidej jídlo navíc" : "zapisuj jídla během dne" });
    weeklyFor(k).forEach(h => { const n = weeklyCount(h, k); if (n < h.perWeek || (d.habits || {})[h.k]) out.push({ done: !!(d.habits || {})[h.k], t: h.t, s: n + "/" + h.perWeek + " tento týden" }); });
    const lb = bedMin(d.bed), bp = bedPlan(addDays(k, 1));
    if (bp != null) out.push({ done: null, t: "Do postele do " + fmtMin(bp), s: "Budík " + wakeOn(addDays(k, 1)) + " → " + fmtH0(state.settings.sleepTarget || 7) + " h spánku. Mobil pryč v " + fmtMin(bp - 60) + "." + (lb != null && lb > sleepLimit(k) ? " Včera jsi usnul v " + fmtMin(lb) + "." : "") });
    else out.push({ done: null, t: "Do postele do 23:30", s: lb != null && lb > SLEEP_WIN[1] ? "Včera jsi usnul v " + fmtMin(lb) + ". Mobil pryč v 21:00." : "Mobil pryč v 21:00." });
    return out;
  }
  function sickPlan(k) {
    const d = state.days[k] || {}, h = sleepHours(d.bed, d.wake), pt = proteinTarget(), out = [];
    out.push({ done: null, t: "Pít aspoň 3 litry", s: "voda, čaj, vývar" });
    out.push({ done: h != null ? h >= 9 : null, t: "Spát 9 hodin", s: h != null ? "dnes " + fmtHM(h) : "spánek je teď hlavní lék" });
    out.push({ done: d.kcal != null && pt && d.protein != null && d.protein >= pt * 0.7 ? true : false, t: "Jíst, co zvládneš", s: d.kcal != null ? "zatím " + nf0.format(d.kcal) + " kcal" + (d.protein != null ? " · " + nf0.format(d.protein) + " g bílkovin" : "") : "hlavně bílkoviny, ať nepřijdeš o svaly" });
    out.push({ done: null, t: d.sick === "neck" ? "Lehká procházka 20–30 min" : d.sick === "body" ? "Klid, žádný pohyb" : "Žádný trénink", s: d.sick ? (d.sick === "neck" ? "příznaky jen nad krkem" : "horečka nebo kašel") : "v Tréninku vyber, jaké máš příznaky" });
    return out;
  }
  const VISIT_FOOD = { malo: "málo", normal: "normálně", hodne: "hodně" };
  function visitPlan(k) {
    const d = state.days[k] || {}, p = planOf(k), mon = mondayOf(k), rp = racePlan(k), out = [];
    if (rp && rp[0].long) { // příprava na závod: jediné, co i při návštěvě stojí za to dotáhnout
      const best = runsBetween(mon, addDays(mon, 6)).filter(x => !x.m).reduce((a, x) => Math.max(a, x.l.km || 0), 0), ok = best >= rp[0].long * 0.85;
      out.push({ done: ok, t: "Dlouhý běh tento týden · " + nf1.format(rp[0].long) + " km", s: ok ? "máš ho, zbytek je bonus" : "jediné, co se snaž udržet. Kterýkoli den do neděle." });
    }
    out.push({ done: trainDone(k) ? true : null, t: "Když to vyjde: " + planName(p), s: "i 20 minut má smysl, nic nemusíš" });
    out.push({ done: d.kcal != null || !!d.visitFood ? true : null, t: "Jídlo stačí odhadem", s: d.visitFood ? "dnes " + VISIT_FOOD[d.visitFood] : "níž klepni málo / normálně / hodně, fotit nemusíš" });
    return out;
  }
  function vacPlan(k, pz) {
    const d = state.days[k] || {}, s = state.settings, out = [], n = vacWeekCount(k), per = pz.perWeek || 3;
    out.push({ done: !!d.training, t: "Trénink cokoli · " + n + "/" + per + " tento týden", s: d.training ? (VAC_TYPES.find(v => v[0] === d.vacTrain) || [0, "hotovo"])[1] : n >= per ? "týdenní cíl máš, dnes klidně volno" : "posilovna, doma, běh, chůze nebo sport" });
    out.push({ done: d.kcal != null && d.kcal >= s.kcalTarget, t: "Jídlo · " + nf0.format(s.kcalTarget) + " kcal", s: d.kcal != null ? "zatím " + nf0.format(d.kcal) + " kcal" : "na dovolené se jí dobře, jen to zapiš" });
    if (d.weight == null) out.push({ done: null, t: "Zvážit se (když je váha)", s: "nepovinné" });
    return out;
  }
  function coachWatch(k) {
    if (pauseOf(k)) return [];
    const s = state.settings, probs = [], good = [], pt = proteinTarget(), snooze = s.coachSnooze || {};
    const lw = Object.keys(state.days).filter(x => x <= k && state.days[x].weight != null).sort().pop();
    if (lw && daysBetween(lw, k) >= 2) probs.push({ id: "noweigh", lvl: "warn", t: daysBetween(lw, k) + " " + dni(daysBetween(lw, k)) + " bez vážení", s: "Bez vážení nepoznáš, jestli nabíráš. Ráno na váhu." });
    const r = rateAt(k), sg = v => (v >= 0 ? "+" : "−") + nf1.format(Math.abs(v)) + " kg";
    const gw = goalWeight(k);
    goalLive(k).forEach(g => { const gi = goalInfo(g, k); if (gi.st !== "behind" || k > g.to) return; const kc = goalKcal(g, k, gi);
      probs.unshift({ id: "tgoal-" + g.id + "-" + mondayOf(k), lvl: gi.behind > (g.type === "weight" ? 1 : gi.tgt * 0.05) ? "bad" : "warn", t: "Cíl " + goalName(g) + ": pozadu", s: g.type === "weight" ? (kc && kc.delta ? "Jez ~" + nf0.format(kc.to) + " kcal denně, jinak to do " + fmtDay(g.to) + " nedáš." : kc && kc.eats ? "Obvykle jíš ~" + nf0.format(kc.eats) + " z " + nf0.format(s.kcalTarget) + " kcal. Dojídej svůj cíl." : "Do " + fmtDay(g.to) + " potřebuješ " + nf1.format(gi.need) + " kg týdně. Každý den plné kalorie.") : "Do " + fmtDay(g.to) + " zbývá " + gi.left + " " + dni(gi.left) + ". " + (g.type === "custom" ? "Potřebuješ +" + fmtKg(Math.round(gi.need * 10) / 10) + (g.unit ? " " + g.unit : "") + " týdně." : isRun(g) ? "Nevynechávej běhy." : "Každý trénink aspoň +1 opakování.") }); });
    if (gw) { /* tempo hlídá cíl s termínem */ }
    else if (r != null && r < 0.25) probs.push({ id: "rate-slow", lvl: "warn", t: "Nabíráš pomalu: " + sg(r) + " za týden", s: "Přidej zhruba 200 kcal denně." });
    else if (r != null && r > 0.5) probs.push({ id: "rate-fast", lvl: "warn", t: "Nabíráš moc rychle: " + sg(r) + " za týden", s: "Uber zhruba 200 kcal, ať nenabíráš tuk." });
    else if (r != null) good.push({ id: "rate-ok", lvl: "good", t: "Ideální tempo: " + sg(r) + " za týden", s: "Jídlo sedí. Takhle dál." });
    const d1 = foodDay(addDays(k, -1)), d2 = foodDay(addDays(k, -2));
    if (d1.kcal != null && d2.kcal != null && d1.kcal < s.kcalTarget && d2.kcal < s.kcalTarget) probs.push({ id: "kcal", lvl: "bad", t: "2 dny pod cílem kalorií", s: "Bez jídla objem nebude. Dnes dotáhni " + nf0.format(s.kcalTarget) + " kcal." });
    else if (pt && d1.protein != null && d2.protein != null && d1.protein < pt && d2.protein < pt) probs.push({ id: "prot", lvl: "bad", t: "2 dny málo bílkovin", s: "Cíl je " + pt + " g. Přidej tvaroh, maso nebo shake." });
    let late = 0; for (let i = 0; i < 7; i++) { const b = bedMin((state.days[addDays(k, -i)] || {}).bed); if (b != null && b > SLEEP_WIN[1]) late++; }
    const shortN = k2 => { const d2 = state.days[k2] || {}, h2 = sleepHours(d2.bed, d2.wake); return h2 != null && h2 < sleepMinH() - 0.01; };
    if (shortN(k) && shortN(addDays(k, -1))) { const bp2 = bedPlan(addDays(k, 1)); probs.push({ id: "short-" + k, lvl: "warn", t: "2 noci pod " + fmtH0(sleepMinH()) + " h", s: "Dnes do postele do " + (bp2 != null ? fmtMin(bp2) + ", budík máš na " + wakeOn(addDays(k, 1)) : "23:00") + ". Spánek je trénink." }); }
    let goodN = 0; for (let i = 0; i < 30 && sleepSt(addDays(k, -i)) === "done"; i++) goodN++;
    if (goodN >= 5) good.push({ id: "sleepstreak-" + k, lvl: "good", t: goodN + " nocí v řadě dobrý spánek", s: "Večerka drží. Tohle dělá formu." });
    if (late >= 3) probs.push({ id: "late", lvl: "warn", t: late + "× usnul po 23:30 za týden", s: "Svaly rostou ve spánku. Dnes mobil pryč v 21:00." });
    const stuck = Object.keys(LIFTS).filter(id => liftStalled(liftHistory(id, addDays(k, 1))));
    if (stuck.length) probs.push({ id: "stall", lvl: "warn", t: LIFTS[stuck[0]] + " stojí 3 tréninky" + (stuck.length > 1 ? " (a " + (stuck.length - 1) + " další)" : ""), s: "Příště přidej 1 opakování nebo 2,5 kg." });
    const per = {}; for (let i = 1; i <= 14; i++) { const x = addDays(k, -i), d = state.days[x] || {}; habitsFor(x).forEach(h => { per[h.k] = per[h.k] || { h, n: 0, of: 0 }; per[h.k].of++; if ((d.habits || {})[h.k]) per[h.k].n++; }); }
    const weak = Object.values(per).filter(x => x.of >= 5 && x.n / x.of < 0.5).sort((a, b) => a.n / a.of - b.n / b.of)[0];
    if (weak) probs.push({ id: "habit-" + weak.h.k, lvl: "bad", t: (weak.h.s || weak.h.t) + ": " + weak.n + "/" + weak.of + " za 14 dní", s: "Tvoje nejslabší místo. Dnes ho dej jako první." });
    const left = 7 - ((parseKey(k).getDay() + 6) % 7); // zbývající dny týdne včetně dneška
    weeklyFor(k).forEach(h => { const n = weeklyCount(h, k), need = h.perWeek - n; if (need > 0 && need >= left) probs.push({ id: "week-" + h.k, lvl: need > left ? "bad" : "warn", t: h.t + ": " + n + "/" + h.perWeek, s: need > left ? "Tento týden už to nedáš. Příští týden začni hned v pondělí." : "Zbývá " + left + " " + dni(left) + " a potřebuješ " + need + "×. Bez výmluv." }); });
    wgList(mondayOf(k)).forEach((wg, i) => { const w = wgState(wg, mondayOf(k)), gp = w.gp;
      if (gp && w.risk) probs.push({ id: "goal-" + mondayOf(k) + "-" + i, lvl: w.lost ? "bad" : "warn", t: goalText(wg) + ": " + gp.n + "/" + gp.of, s: w.lost ? "Tento týden už to nedáš. V neděli si dej realističtější." : "Už nemáš rezervu. Každý zbývající den se počítá." }); });
    // disciplína: 2 dny po sobě skluz, skóre padá
    const m1 = missedOn(addDays(k, -1)), m2 = missedOn(addDays(k, -2));
    if (m1 && m2 && m1.bad && m2.bad) probs.push({ id: "slip-" + k, lvl: "bad", t: "2 dny po sobě skluz", s: "Dnes jedna věc: " + (planOf(k).optional || pauseOf(k) ? "všechny návyky" : planName(planOf(k))) + ". Nic víc, jen to dotáhni." });
    const dwNow = disciplineWeek(mondayOf(k)), dwPrev = disciplineWeek(addDays(mondayOf(k), -7));
    if (dwNow && dwPrev && dwNow.days >= 3 && dwNow.score != null && dwPrev.score != null && dwNow.score < dwPrev.score - 15) probs.push({ id: "discdrop-" + mondayOf(k), lvl: "warn", t: "Disciplína padá: " + dwNow.score + " % (minule " + dwPrev.score + " %)", s: "Do neděle ještě stihneš otočit. Začni dnešním plánem." });
    // běh
    const mon = mondayOf(k), mInc = morningCounts(mon), wk = runWeekKm(mon, k, mInc), base = runBaseKm(mon, mInc);
    const pwk = planWeek(k); if (base != null && wk.km > Math.max(base, pwk && racePrep() ? pwk.km : 0) * 1.1 + 1) probs.push({ id: "runvol-" + mon, lvl: "warn", t: "Běh: " + nf1.format(wk.km) + " km tento týden (+" + nf0.format((wk.km / base - 1) * 100) + " %)", s: "Ø poslední 3 týdny " + nf1.format(base) + " km. Víc než +10 % zvyšuje riziko zranění, zbytek týdne lehce." });
    // víc běhá, ale váha neroste → běh stojí energii (zhruba 1 kcal na kg a km)
    const k7 = runsBetween(addDays(k, -6), k).reduce((a, x) => a + (x.l.km || 0), 0), k21 = runsBetween(addDays(k, -27), addDays(k, -7)).reduce((a, x) => a + (x.l.km || 0), 0) / 3, dkm = k7 - k21, need = gw ? (goalInfo(gw, k).need ?? 0.25) : 0.25;
    if (dkm >= 5 && r != null && need > 0 && r < need * 0.8) { const kc = Math.round(dkm * (avg7(k) || lastWeight() || 80) / 7 / 10) * 10; probs.push({ id: "fuel-" + mon, lvl: "warn", t: "Víc běháš a váha neroste", s: "Za 7 dní " + nf0.format(k7) + " km, to je asi " + nf0.format(kc) + " kcal denně navíc. Přidej je v jídle, hlavně sacharidy kolem běhu." }); }
    const pn = painState(k);
    if (pn) probs.unshift({ id: "pain-" + pn.k, lvl: pn.lvl === 2 ? "bad" : "warn", t: "Bolest z běhu " + fmtShort(pn.k), s: pn.lvl === 2 ? "Neběhej. Až budeš 2 dny bez bolesti i při chůzi, zkus 3 km volně. Když se to horší, k fyzioterapeutovi." : racePrep() ? "Další běhy jsou kratší a lehké, dokud nezapíšeš běh bez bolesti." : "Další běhy dej kratší a lehce." });
    const dk = state.days[k] || {}, rk = readiness(k), hk = sleepHours(dk.bed, dk.wake);
    if (planOf(k).type === "run" && isQuality(runTextOf(k) || "") && !runOf(k) && ((rk && rk.score < 50) || (hk != null && hk < 6))) probs.push({ id: "runq-" + k, lvl: "bad", t: "Dnes kvalitní běh, ale " + (hk != null && hk < 6 ? "spal jsi jen " + fmtHM(hk) : "připravenost je " + rk.score), s: "Udělej z něj lehký běh, nebo se zeptej trenéra." });
    const miss = []; for (let i = 1; i <= 6; i++) { const x = addDays(k, -i); if (x < mon) break; const p = planOf(x), dx = state.days[x] || {}; if (p.type === "run" && !p.optional && dx.run && !dx.training && !runOf(x) && !dx.runCut) miss.push(x); }
    if (miss.length) probs.push({ id: "runmiss-" + miss[0], lvl: "warn", t: "Vynechaný běh: " + miss.map(x => DAYS_SHORT[parseKey(x).getDay()] + " " + fmtShort(x)).join(", "), s: "Nenahánět. Pokračuj podle plánu, nebo ho odškrtni, když jsi běžel." });
    const yk = addDays(k, -1), yd = state.days[yk] || {};
    if (planOf(yk).type === "run" && yd.training && !runOf(yk)) probs.push({ id: "runlog-" + yk, lvl: "warn", t: "Zapiš včerejší běh", s: "Stačí screenshot z hodinek. Trenér pak udělá rozbor." });
    const ef = easyFast(k); if (ef && ef.fast.includes(ef.last) && ef.last.k >= addDays(k, -2)) probs.push({ id: "easyfast-" + ef.last.k, lvl: "warn", t: "Lehký běh byl moc rychlý: " + fmtPace(paceOf(ef.last.l)), s: "Měl být " + fmtPace(ef.top) + " nebo pomaleji. Dech to zvládne, nohy a šlachy ne." });
    const runsAll = Object.keys(state.days).filter(x => x <= k && runOf(x)).sort();
    if (runsAll.length >= 2) { const lastR = runsAll[runsAll.length - 1], prevMax = Math.max(...runsAll.slice(0, -1).map(x => runOf(x).km || 0)), lk = runOf(lastR).km || 0; const prev30 = Math.max(0, ...runsAll.slice(0, -1).filter(x => x >= addDays(lastR, -30)).map(x => runOf(x).km || 0)), planned = kmOfText((state.days[lastR] || {}).run) || 0;
      if (lastR >= addDays(k, -2) && prev30 >= 4 && lk > longCap(prev30) + 0.3 && lk > planned + 1) probs.push({ id: "runjump-" + lastR, lvl: "warn", t: "Moc dlouhý skok: " + nf1.format(lk) + " km", s: "Nejdelší za 30 dní byl " + nf1.format(prev30) + " km. O víc než 10 % delší běh zvyšuje riziko zranění, příští drž lehký a kratší." });
      else if (lastR >= addDays(k, -2) && lk > prevMax + 0.05) good.unshift({ id: "runlong-" + lastR, lvl: "good", t: "Nejdelší běh: " + nf1.format(lk) + " km", s: "Nový rekord. Teď regenerace a jídlo." }); }
    // pochvaly
    Object.keys(LIFTS).forEach(id => { const h = liftHistory(id, addDays(k, 1)); if (h.length < 2) return; const recent = h.filter(x => x.k > addDays(k, -3)), older = h.filter(x => x.k <= addDays(k, -3)); if (!recent.length || !older.length) return; const best = recent.reduce((a, x) => x.e > a.e ? x : a), prev = Math.max(...older.map(x => x.e)); if (best.e > prev + 0.01) good.unshift({ id: "pr-" + id + "-" + best.k, lvl: "good", t: "Rekord: " + LIFTS[id] + " " + fmtLift(best), s: "Přesně tohle. Drž to." }); });
    const sk = streaks(k); if (sk.cur >= 3) good.unshift({ id: "streak-" + k, lvl: "good", t: sk.cur + " " + dni(sk.cur) + " v řadě všechny návyky", s: "Dnes to nepřeruš." });
    const AFTER_PAUSE = /^(noweigh|rate|kcal|prot|habit-|week-|runvol|runmiss|runlog|runjump|fuel|goal-|tgoal-)/;
    const vis = x => !(snooze[x.id] && snooze[x.id] >= k) && !(recentPause(k, 7) && AFTER_PAUSE.test(x.id));
    const P = probs.filter(vis).sort((a, b) => (a.lvl === "bad" ? 0 : 1) - (b.lvl === "bad" ? 0 : 1)), G = good.filter(vis);
    return P.slice(0, G.length ? 2 : 3).concat(G.slice(0, 1));
  }
  function renderCoach() {
    const k = state.key, card = $("coachCard");
    if (state.settings.coachOff || k !== todayKey()) { card.hidden = true; $("climbCard").hidden = true; return; }
    card.hidden = false; $("climbCard").hidden = false;
    const r = readiness(k), pz = pauseOf(k), plan = coachPlan(k);
    if (pz) {
      const d = state.days[k] || {};
      $("coachReady").innerHTML = `<b class="rhead ${pz.type === "sick" ? "warn" : "good"}">${pz.type === "sick" ? "Odpočívej." : "Užij si to."}</b><p class="rwhy">${pz.type === "sick" ? (d.energy ? "Energie " + d.energy + "/5." : "Zapiš energii, ať vidíš, jak se lepšíš.") : pz.type === "visit" ? "Snaž se, jak to jde. Nic se nepočítá jako vynechané." : "Trénuj, jak to jde. Nic se nepočítá jako vynechané."}</p>`;
    } else $("coachReady").innerHTML = r ? `<div><b class="rhead ${r.cls}">${r.head}</b><p class="rwhy">${esc(r.why)} <span>${r.facts.map(f => f[0] + " " + f[1]).join(" · ")}</span></p></div>` : `<p class="rwhy">Zapiš spánek a energii a kouč řekne, jestli dnes jet naplno.</p>`;
    renderClimb(k, plan, pz);
    const extra = pz ? plan : plan.filter(t => !t.id);
    $("coachPlanT").textContent = "Dnešní plán"; $("coachPlanDet").hidden = !extra.length; if (pz && ringUI.planK !== k) { ringUI.planK = k; $("coachPlanDet").open = true; }
    $("coachPlan").innerHTML = extra.map(t => `<div class="ctask"><i class="${t.done ? "y" : t.done === null ? "o" : ""}" aria-label="${t.done ? "hotovo" : t.done === null ? "večer" : "zbývá"}"></i><div><b>${esc(t.t)}</b><small>${esc(t.s)}</small></div></div>`).join("");
    const w = coachWatch(k);
    $("coachWatchWrap").hidden = !w.length;
    $("coachWatch").innerHTML = w.map(x => `<div class="calert ${x.lvl}"><div><b>${esc(x.t)}</b><small>${esc(x.s)}</small></div><button type="button" class="linkbtn" data-snooze="${esc(x.id)}">Beru</button></div>`).join("");
  }

  // ---------- kruh dne: body 0–100, přes den táhne k dalšímu kroku, hodnotí až večer ----------
  const ringUI = { shown: null, to: 0, raf: 0, pop: 0, last: 0, prev: null };
  const DGROUP = [["training", "Trénink"], ["habits", "Návyky"], ["food", "Jídlo"], ["sleep", "Spánek"]];
  function dayGroups(items) {
    return DGROUP.map(([id, n]) => {
      const it = items.filter(x => id === "habits" ? x.id.startsWith("h-") : x.id === id); if (!it.length) return null;
      return { id, n, t: it[0].t, max: it.reduce((a, x) => a + x.m, 0), got: it.filter(x => x.st === "done").reduce((a, x) => a + x.m, 0), left: it.filter(x => x.st === "open").reduce((a, x) => a + x.m, 0), cnt: it.filter(x => x.st === "done").length + "/" + it.length, fail: it.some(x => x.st === "fail") };
    }).filter(Boolean);
  }
  // barva: oranžová, zelená od 80 (silný den)
  const ringCol = m => m >= 80 ? "var(--good)" : "url(#rgD)";
  function ringText(m, open, h, pz) {
    if (pz) return [pz.type === "sick" ? "Uzdrav se" : PAUSE_NAME[pz.type], pz.type === "sick" ? "Dnes se nic nepočítá a série se nepřeruší." : "Trénuj, jak to jde. Série se nepřeruší."];
    const need = 80 - m, one = open.filter(x => x.left >= need).sort((a, b) => a.left - b.left)[0], big = open[0], nm = x => x.n.toLowerCase();
    if (m >= 100) return ["Den splněný", "Všechno hotové. Takhle vypadá disciplína."];
    if (m >= 80) return ["Silný den je tvůj", "Máš " + m + ". Dotáhneš to na 100? Chybí " + open.map(nm).join(", ") + "."];
    if (h >= 23) return ["Zítra znovu", "Dnes " + m + ". Jdi spát, zítřejší spánek máš v kapse."];
    if (!open.length) return ["Dnes víc nešlo", "Máš " + m + ". Zítra začni brzy."];
    if (h >= 20) return ["Ještě to zachráníš", one ? one.n + " a máš silný den." : "Začni: " + nm(big) + " (+" + big.left + ")."];
    if (one) return [h < 12 && m < 30 ? "Dobré ráno" : "Jedna věc a je to", one.n + " a máš silný den."];
    if (h < 12) return ["Dobré ráno", (m ? "Máš " + m + ". " : "") + "Začni tím největším: " + nm(big) + " (+" + big.left + ")."];
    return ["Rozjeto", "Nejvíc ti teď dá " + nm(big) + " (+" + big.left + ")."];
  }
  function drawRing() {
    const v = Math.max(0, Math.min(100, ringUI.shown || 0)), R = 83.5, C = 2 * Math.PI * R;
    let g = `<defs><linearGradient id="rgD" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#FF9F2E"/><stop offset="1" stop-color="#FFE07A"/></linearGradient></defs><circle cx="100" cy="100" r="${R}" fill="none" stroke="var(--track)" stroke-width="17"/>`;
    if (ringUI.pop > 0.01) g += `<circle cx="100" cy="100" r="${R}" fill="none" stroke="var(--good)" stroke-opacity="${(ringUI.pop * 0.3).toFixed(2)}" stroke-width="${(18 + ringUI.pop * 22).toFixed(1)}"/>`;
    if (v > 0.3) g += `<circle cx="100" cy="100" r="${R}" fill="none" stroke="${ringCol(v)}" stroke-width="17" stroke-linecap="round" stroke-dasharray="${(C * v / 100).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 100 100)"/>`;
    g += `<text x="100" y="117" text-anchor="middle" class="dnum">${ringUI.pz ? "–" : Math.round(v)}</text>`;
    $("dRing").innerHTML = g;
  }
  function ringFrame(now) {
    const dt = Math.min(0.05, (now - ringUI.last) / 1000 || 0.016), still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches, k = still ? 1 : 1 - Math.exp(-dt * 6);
    ringUI.last = now; ringUI.shown += (ringUI.to - ringUI.shown) * k; ringUI.pop *= Math.exp(-dt * 2.2);
    const mv = Math.abs(ringUI.to - ringUI.shown) > 0.2 || ringUI.pop > 0.02; if (!mv) ringUI.shown = ringUI.to;
    drawRing(); ringUI.raf = mv && !still ? requestAnimationFrame(ringFrame) : 0;
  }
  // velké kolečko: každá disciplína má svůj díl podle bodů, vybarvené = hotovo
  const DCOL = { training: "#FF9F45", habits: "#63D471", food: "#8E93FF", sleep: "#58B4FF" };
  function dayRing(groups, m, pz) {
    const R = 86, C = 2 * Math.PI * R, W = 20, gap = 26, seg = (len, off, col) => `<circle cx="100" cy="100" r="${R}" fill="none" stroke="${col}" stroke-width="${W}" stroke-linecap="round" stroke-dasharray="${Math.max(0.1, len).toFixed(1)} ${C.toFixed(1)}" stroke-dashoffset="${(-off).toFixed(1)}"/>`;
    let at = gap / 2, s = "";
    if (pz || !groups.length) s = `<circle cx="100" cy="100" r="${R}" fill="none" stroke="var(--track)" stroke-width="${W}"/>`;
    else groups.forEach(g => { const len = C * g.max / 100 - gap; s += seg(len, at, "var(--track)") + (g.got ? seg(len * g.got / g.max, at, DCOL[g.id]) : ""); at += len + gap; });
    return `<svg viewBox="0 0 200 200" role="img" aria-label="${pz ? "Pauza" : "Máš " + m + " bodů ze 100"}"><g transform="rotate(-90 100 100)">${s}</g></svg><div><b>${pz ? "–" : m}</b><small>${pz ? "pauza" : "ze 100"}</small></div>`;
  }
  function renderClimb(k, plan, pz) {
    const items = pz ? [] : dayItems(k), m = items.filter(x => x.st === "done").reduce((a, x) => a + x.m, 0), h = new Date().getHours();
    const groups = dayGroups(items), open = groups.filter(x => x.left > 0 && !(x.id === "sleep" && x.fail)).sort((a, b) => b.left - a.left);
    const [head, sub] = ringText(m, open, h, pz), need = 80 - m, next = open.filter(x => x.left >= need).sort((a, b) => a.left - b.left)[0] || open[0];
    $("dHead").textContent = head; $("dHead").className = "dh" + (m >= 80 ? " good" : h >= 20 && h < 23 && !pz ? (m >= 50 ? " warn" : " bad") : "");
    $("dSub").textContent = sub;
    $("dBig").innerHTML = dayRing(groups, m, pz);
    $("dNums").hidden = !!pz; $("dNums").innerHTML = pz ? "" : `<div><small>Máš</small><b>${m}</b></div><div><small>Do silného dne</small><b>${m >= 80 ? "splněno" : need}</b></div><div><small>Do 100</small><b>${m >= 100 ? "splněno" : 100 - m}</b></div>`;
    $("dMiss").innerHTML = groups.map(x => { const ok = x.got === x.max, no = !ok && !x.left; return `<button type="button" class="drow${ok ? " ok" : no ? " no" : x === next && m < 100 ? " go" : ""}" data-must="${x.id}"><i style="background:${DCOL[x.id]}"></i><b>${x.n}<small>${esc(x.id === "habits" ? x.cnt.replace("/", " z ") + " hotovo" : x.id === "food" ? nf0.format((state.days[k] || {}).kcal || 0) + " z " + x.t : x.t)}</small></b><em>${ok ? "✓ " + x.max : no ? "dnes už ne" : "chybí " + x.left}</em></button>`; }).join("");
    // týden Po–Ne: zelená = 80+, šedá = méně, čárkovaně = pauza, prázdná = ještě nebyl
    const mon = mondayOf(k), ds = dayStreak();
    $("dWeek").innerHTML = [0, 1, 2, 3, 4, 5, 6].map(i => {
      const x = addDays(mon, i), v = x === k ? (pz ? null : m) : dayMeters(x), cls = pauseOf(x) ? "p" : x > k || v == null ? "e" : v >= 80 ? "g" : x === k ? "" : "s";
      return `<span class="dday${x === k ? " now" : ""}"><i class="${cls}" title="${fmtShort(x)}${v != null ? ": " + v : ""}"></i><small>${DAYS_SHORT[parseKey(x).getDay()]}</small></span>`;
    }).join("");
    $("dWeekT").textContent = pz ? (ds.cur ? dniV(ds.cur) + ". Pauza ji nepřeruší." : "Pauza nic nepřeruší.") : m >= 80 ? (ds.cur > 1 ? dniV(ds.cur) + ". Tohle je ty vs. ty." : "První den série. Zítra druhý.") : ds.cur ? "Máš " + dniV(ds.cur) + ". Dnešek je " + (ds.cur + 1) + ". den." : "Dnes můžeš začít novou sérii.";
    // dotažení kruhu; při překročení 80 a 100 krátká radost
    ringUI.pz = !!pz; const prev = ringUI.prev; ringUI.to = m;
    if (ringUI.shown == null) ringUI.shown = m;
    if (prev != null && prev.k === k && !pz) { if (m >= 100 && prev.m < 100) { ringUI.pop = 1; buzz([30, 60, 30]); } else if (m >= 80 && prev.m < 80) { ringUI.pop = 0.7; buzz([30, 60, 30]); } else if (m > prev.m) buzz(15); }
    ringUI.prev = { k, m };
    if (!ringUI.raf) { ringUI.last = performance.now(); ringUI.raf = requestAnimationFrame(ringFrame); }
    drawRing();
  }
  function buzz(p) { try { if (navigator.vibrate && (!navigator.userActivation || navigator.userActivation.hasBeenActive)) navigator.vibrate(p); } catch (e) {} }
  function bindClimb() {
    // klepnutí na to, co chybí → rozbalit a ukázat kartu, kde se to splní
    $("dMiss").addEventListener("click", e => {
      const b = e.target.closest("[data-must]"); if (!b) return;
      const id = b.dataset.must, fold = { training: "train", habits: "hab", food: "food", sleep: "rano" }[id]; if (folds()[fold]) setFold(fold, false);
      const el = id === "sleep" ? $("f-bed") : $(FOLDS[fold]); el.scrollIntoView({ behavior: "smooth", block: id === "sleep" ? "center" : "start" }); if (id === "sleep") el.focus({ preventScroll: true });
    });
    setInterval(() => { if ((state.view === "today" || state.view === "food") && state.key === todayKey() && !document.hidden) renderCoach(); }, 300000); // texty podle denní doby
  }


  // ================= 3 věci na týden =================
  // 3 věci na týden: settings.weekGoals[pondělí] = [{type: habit|kcal|bed|text, k, n, t, done}] (staré = 1 objekt)
  const wgList = mon => { const g = (state.settings.weekGoals || {})[mon]; return !g ? [] : (Array.isArray(g) ? g : [g]).filter(Boolean).slice(0, 3); };
  function wgState(g, mon) {
    const gp = goalProgress(g, mon);
    return gp ? { done: gp.n >= gp.of, txt: gp.n + "/" + gp.of, lost: gp.of - gp.n > gp.left, risk: gp.n < gp.of && gp.of - gp.n >= gp.left, gp } : { done: !!g.done, txt: g.done ? "hotovo" : "", manual: true };
  }
  function wkHtml(mon, tap) {
    return `<ul class="wk3">` + wgList(mon).map((g, i) => { const w = wgState(g, mon);
      return `<li class="${w.done ? "on" : w.lost ? "lost" : ""}">${w.manual && tap ? `<button type="button" class="wkchk" data-wgdone="${i}" aria-pressed="${w.done}" aria-label="Hotovo">${w.done ? "✓" : ""}</button>` : `<span class="wkchk">${w.done ? "✓" : ""}</span>`}<span class="wkt">${esc(goalText(g))}</span><small>${w.manual && !w.done && tap ? "klepni, až to dáš" : w.txt}</small></li>`; }).join("") + `</ul>`;
  }
  function wgToggle(mon, i) {
    const list = wgList(mon).map((g, j) => j === i ? { ...g, done: !g.done } : g);
    saveSettingsPatch({ weekGoals: { ...(state.settings.weekGoals || {}), [mon]: list } }, list[i] && list[i].done ? "Hotovo ✓" : null);
  }
  // ---------- TÝDENNÍ KONTROLA (dřív Bilance): jak šel týden + trenér + 3 věci na týden ----------
  const reviewWeekDefault = () => { const tk = todayKey(), wd = parseKey(tk).getDay(); return wd === 1 || wd === 2 ? addDays(mondayOf(tk), -7) : mondayOf(tk); };
  function goalText(g) {
    if (!g) return "";
    if (g.type === "habit") { const h = habitDefs().find(x => x.k === g.k); return (h ? h.s || h.t : "Návyk") + " " + g.n + "×"; }
    if (g.type === "kcal") return "Kalorie splnit " + g.n + "× ze 7";
    if (g.type === "bed") return "Usnout do 23:30 aspoň " + g.n + "×";
    return g.t || "";
  }
  function goalProgress(g, mon) {
    if (!g || g.type === "text") return null;
    const tk = todayKey(), s = state.settings; let n = 0, left = 0;
    for (let i = 0; i < 7; i++) {
      const k = addDays(mon, i), d = state.days[k] || {};
      if (k > tk) { left++; continue; }
      const b = bedMin(d.bed);
      const ok = g.type === "habit" ? !!(d.habits || {})[g.k] : g.type === "kcal" ? d.kcal != null && d.kcal >= s.kcalTarget : b != null && b <= SLEEP_WIN[1];
      if (ok) n++; else if (k === tk) left++; // dnešek se ještě dá stihnout
    }
    return { n, of: g.n, left };
  }
  function reviewStats(mon) {
    const tk = todayKey(), s = state.settings, pt = proteinTarget(), ks = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(mon, i)).filter(k => k <= tk);
    const ds = ks.map(k => state.days[k] || {});
    const ww = weekWeight(mon, tk);
    let up = 0, down = 0, same = 0; const prs = [];
    Object.keys(LIFTS).forEach(id => {
      const wk = ks.map(k => ((state.days[k] || {}).lifts || {})[id]).filter(l => l && l.w != null).map(l => ({ ...l, e: e1rm(l) }));
      if (!wk.length) return;
      const best = wk.reduce((a, x) => x.e > a.e ? x : a), before = liftHistory(id, mon);
      if (!before.length) return;
      const last = before[before.length - 1], top = Math.max(...before.map(x => x.e));
      if (best.e > last.e + 0.05) up++; else if (best.e < last.e - 0.05) down++; else same++;
      if (best.e > top + 0.01) prs.push(LIFTS[id]);
    });
    const fds = ks.map(foodDay), kc = fds.filter(d => d.kcal != null), kHit = kc.filter(d => d.kcal >= s.kcalTarget).length;
    const pr = fds.filter(d => d.protein != null), pHit = pt ? pr.filter(d => d.protein >= pt).length : 0;
    const sl = ds.map(d => sleepHours(d.bed, d.wake)).filter(v => v != null), late = ds.filter(d => { const b = bedMin(d.bed); return b != null && b > SLEEP_WIN[1]; }).length;
    let hD = 0, hT = 0; const per = {};
    ks.forEach((k, i) => habitsFor(k).forEach(h => { hT++; const on = !!(ds[i].habits || {})[h.k]; if (on) hD++; per[h.k] = per[h.k] || { h, n: 0, of: 0 }; per[h.k].of++; if (on) per[h.k].n++; }));
    const hs = Object.values(per).sort((a, b) => a.n / a.of - b.n / b.of);
    let tr = 0, req = 0, sick = 0, vac = 0, visit = 0; [0, 1, 2, 3, 4, 5, 6].map(i => addDays(mon, i)).forEach(k => { const pz = pauseOf(k); if (pz) { if (k <= tk) { if (pz.type === "sick") sick++; else if (pz.type === "visit") visit++; else vac++; } return; } if (!planOf(k).optional) req++; });
    ks.forEach((k, i) => { if (ds[i].training && !planOf(k).optional && !pauseOf(k)) tr++; });
    const weekly = weeklyFor(addDays(mon, 6)).map(h => ({ h, n: weeklyCount(h, mon) }));
    return { mon, n: ks.length, ww, up, down, same, prs, kN: kc.length, kHit, pN: pr.length, pHit, pt, sl: avg(sl), slN: sl.length, late, hPct: hT ? Math.round(hD / hT * 100) : null, weak: hs[0], best: hs[hs.length - 1], tr, weekly, req, sick, vac, visit };
  }
  function reviewRows(st) {
    const s = state.settings, rows = [];
    const row = (t, v, c, say) => rows.push(`<div class="rvrow"><div class="rvh"><span class="lbl">${t}</span><span class="status ${c}">${{ good: "Dobře", warn: "Pozor", bad: "Slabé", none: "Málo dat" }[c]}</span></div><b class="rvv">${v}</b><p>${say}</p></div>`);
    const dwr = disciplineWeek(st.mon);
    if (dwr && dwr.score != null) row("Disciplína", dwr.score + " %", discCls(dwr.score), dwr.parts.filter(p => p[1] != null).map(p => p[0] + " " + p[3]).join(" · ") + ".");
    const wc = weekChange(st.ww.ch);
    row("Váha", st.ww.avg != null ? nf1.format(st.ww.avg) + " kg" + (st.ww.ch != null ? " · " + wc.v : "") : "—", st.ww.ch == null ? "none" : wc.c,
      st.ww.ch == null ? "Na srovnání chybí vážení z minulého týdne." : wc.c === "good" ? "Ideální tempo objemu. Jídlo sedí." : st.ww.ch < 0.25 ? "Pod tempem. Přidej zhruba 200 kcal denně." : "Moc rychle. Uber zhruba 200 kcal.");
    const lt = st.up + st.down + st.same;
    row("Síla", lt ? "▲ " + st.up + " · = " + st.same + " · ▼ " + st.down : "—", !lt ? "none" : st.up >= st.down + st.same ? "good" : st.down > st.up ? "bad" : "warn",
      !lt ? "Tento týden žádné srovnatelné série." : (st.prs.length ? "Rekord: " + st.prs.slice(0, 2).join(", ") + ". " : "") + (st.up ? "Silnější v " + st.up + " z " + lt + " cviků." : "Žádný cvik nepovyrostl. Příště přidej opakování."));
    if (st.sick || st.vac || st.visit) row("Pauza", [st.sick && "nemoc " + st.sick + " " + dni(st.sick), st.vac && "dovolená " + st.vac + " " + dni(st.vac), st.visit && "návštěva " + st.visit + " " + dni(st.visit)].filter(Boolean).join(" · "), "none", "Tyhle dny se nepočítají jako vynechané a série se nepřerušila.");
    row("Tréninky", st.tr + " / " + st.req + st.weekly.map(w => " · " + (w.h.s || w.h.t) + " " + w.n + "/" + w.h.perWeek).join(""), !st.req ? "none" : st.tr >= st.req ? "good" : st.tr >= st.req - 1 ? "warn" : "bad",
      !st.req ? "Celý týden pauza." : st.tr >= st.req ? "Všechny tréninky odjeté." : "Chybí " + (st.req - st.tr) + " " + (st.req - st.tr === 1 ? "trénink" : "tréninky") + ".");
    row("Jídlo", st.kN ? "kalorie " + st.kHit + "/" + st.kN + " dní" + (st.pt && st.pN ? " · bílkoviny " + st.pHit + "/" + st.pN : "") : "—", !st.kN ? "none" : st.kHit >= st.kN - 1 ? "good" : st.kHit >= st.kN / 2 ? "warn" : "bad",
      !st.kN ? "Zapisuj jídlo, jinak kouč neví, jestli jíš dost." : st.kHit >= st.kN - 1 ? "Cíl " + nf0.format(s.kcalTarget) + " kcal držíš." : "Málo dní s plným cílem. Objem stojí na jídle.");
    row("Spánek", st.sl != null ? fmtHM(st.sl) + " h na noc · pozdě " + st.late + "×" : "—", st.sl == null ? "none" : st.late <= 1 && st.sl >= (s.sleepTarget || 7) - 0.3 ? "good" : st.late >= 3 ? "bad" : "warn",
      st.sl == null ? "Zapisuj, kdy jdeš spát a vstáváš." : st.late >= 3 ? st.late + "× jsi usnul po 23:30. Tady je nejsnazší zisk." : "Spánek drží.");
    row("Návyky", st.hPct != null ? st.hPct + " %" : "—", st.hPct == null ? "none" : st.hPct >= 80 ? "good" : st.hPct >= 60 ? "warn" : "bad",
      st.weak && st.weak.n < st.weak.of ? "Nejslabší: " + (st.weak.h.s || st.weak.h.t) + " (" + st.weak.n + "/" + st.weak.of + ")." + (st.best && st.best.n === st.best.of ? " Bez chyby: " + (st.best.h.s || st.best.h.t) + "." : "") : "Všechny návyky splněné.");
    return rows.join("");
  }
  function goalSuggestions(st) {
    const out = [], s = state.settings;
    if (st.weak && st.weak.n < st.weak.of) out.push({ type: "habit", k: st.weak.h.k, n: Math.min(7, Math.max(st.weak.n + 2, 5)) });
    if (st.kN && st.kHit < 6) out.push({ type: "kcal", n: Math.min(7, Math.max(st.kHit + 2, 5)) });
    if (st.late >= 2) out.push({ type: "bed", n: 5 });
    st.weekly.forEach(w => { if (w.n < w.h.perWeek) out.push({ type: "habit", k: w.h.k, n: w.h.perWeek }); });
    if (!out.length) out.push({ type: "kcal", n: 7 });
    return out.slice(0, 3).filter(g => goalText(g) && s);
  }
  function renderReview() {
    const mon = state.rvWeek || reviewWeekDefault(), tk = todayKey(), st = reviewStats(mon), next = addDays(mon, 7);
    const cur = mon === mondayOf(tk);
    $("rvTitle").textContent = fmtShort(mon) + " – " + fmtShort(addDays(mon, 6)) + (cur && parseKey(tk).getDay() !== 0 ? " · zatím" : "");
    $("rvNext").disabled = mon >= mondayOf(tk);
    $("rvRows").innerHTML = reviewRows(st);
    // 3 věci tohoto týdne: jak dopadly
    const had = wgList(mon), hn = had.filter(g => wgState(g, mon).done).length;
    $("rvHad").hidden = !had.length;
    $("rvHad").innerHTML = had.length ? `<div class="th"><p class="q">3 věci tohoto týdne</p><span class="status ${hn === had.length ? "good" : cur ? "none" : hn ? "warn" : "bad"}">${hn}/${had.length}</span></div>${wkHtml(mon, cur)}` : "";
    renderCoachWeek(mon);
    // 3 věci na další týden (v týdnu po pondělí na tento)
    const target = cur && parseKey(tk).getDay() !== 0 ? mon : next, tg = wgList(target), sug = goalSuggestions(st).filter(g => !tg.some(x => goalText(x) === goalText(g)));
    $("rvGoalWk").textContent = fmtShort(target) + " – " + fmtShort(addDays(target, 6));
    $("rvGoal").innerHTML = (tg.length ? `<ul class="wk3 set">${tg.map((g, i) => `<li><span class="wkchk">${i + 1}</span><span class="wkt">${esc(goalText(g))}</span><button type="button" class="linkbtn" data-wgdel="${i}">Odebrat</button></li>`).join("")}</ul>` : "") +
      (tg.length < 3 ? `<p class="hint" style="margin:4px 0 6px">${tg.length ? "Můžeš přidat ještě " + (3 - tg.length) + "." : "Vyber nebo napiš max 3 věci. Celý týden je uvidíš nahoře na Dnes."}</p><div class="rvsug">${sug.map((g, i) => `<button type="button" class="btn ghost sm" data-sug="${i}">${esc(goalText(g))}</button>`).join("")}</div>
      <div class="rvown"><label class="sr" for="rvText">Vlastní věc</label><input id="rvText" type="text" maxlength="80" placeholder="Např. Natočit 1 video"><button type="button" class="btn sm" id="rvSave">Přidat</button></div>` : `<p class="hint" style="margin:6px 0 0">Máš 3 věci. Víc ne, ať je to ostré.</p>`);
    state.rvSug = sug; state.rvTarget = target;
  }
  function saveWeekGoal(g, del) {
    const goals = { ...(state.settings.weekGoals || {}) }, cut = addDays(mondayOf(todayKey()), -56);
    Object.keys(goals).forEach(k => { if (k < cut) delete goals[k]; });
    const list = wgList(state.rvTarget).slice();
    if (del != null) list.splice(del, 1); else { if (list.length >= 3 || list.some(x => goalText(x) === goalText(g))) return; list.push(g); }
    goals[state.rvTarget] = list; saveSettingsPatch({ weekGoals: goals }, del != null ? null : "Přidáno do týdne ✓");
  }

  // ---------- jídlo: Ø 7 dní proti cíli ----------
  function renderFood() {
    const s = state.settings, tk = todayKey(), pt = proteinTarget();
    const ks = [], kp = []; let kHit = 0, pHit = 0;
    for (let i = 1; i <= 7; i++) { const d = foodDay(addDays(tk, -i)); if (d.kcal != null) { ks.push(d.kcal); if (d.kcal >= s.kcalTarget) kHit++; } if (d.protein != null) { kp.push(d.protein); if (pt && d.protein >= pt) pHit++; } }
    const ak = avg(ks), ap = avg(kp);
    const meter = (l, v, t, unit, hit, n) => `<div class="meter"><div class="mrow2"><span class="l" style="font-size:13px;color:var(--soft)">${l}</span><b>${v != null ? nf0.format(v) : "—"}<small>/ ${t ? nf0.format(t) : "?"} ${unit}</small></b></div>
      <div class="mtrack"><i style="width:${v != null && t ? Math.min(100, v / t * 100).toFixed(1) : 0}%"></i></div><div class="ms">${n ? "cíl splněn " + hit + " z " + n + " dní" : "zatím bez zápisu"}</div></div>`;
    $("foodSum").innerHTML = `<div class="meters">${meter("Kalorie · Ø 7 dní", ak, s.kcalTarget, "kcal", kHit, ks.length)}${meter("Bílkoviny · Ø 7 dní", ap, pt, "g", pHit, kp.length)}</div>`;
    const pk = ak != null ? ak / s.kcalTarget : null, pp = ap != null && pt ? ap / pt : null;
    const worst = [pk, pp].filter(v => v != null);
    const lo = worst.length ? Math.min(...worst) : null;
    $("foodStatus").innerHTML = lo == null ? '<span class="status none">Sbírám data</span>' : lo >= 0.97 ? '<span class="status good">Plníš cíl</span>' : lo >= 0.85 ? '<span class="status warn">Lehce pod cílem</span>' : '<span class="status bad">Pod cílem</span>';
  }

  // ---------- spánek: průměr + stabilita ----------
  const bedMin = t => { if (!t) return null; const [h, m] = t.split(":").map(Number); const v = h * 60 + m; return v < 12 * 60 ? v + 1440 : v; };
  // ---------- budík a večerka: settings.sleepPlan = {wake, wakeWe, calIds} (budík zvoní v Hodinách, appka počítá večerku a hlídá spánek) ----------
  const SLEEP_FALL = 15; // minut na usnutí
  const sleepPlan = () => { const p = state.settings.sleepPlan; return p && p.wake ? p : null; };
  const weekendKey = k => { const g = parseKey(k).getDay(); return g === 0 || g === 6; };
  const wakeOn = k => { const p = sleepPlan(); if (!p) return null; return weekendKey(k) && p.wakeWe ? p.wakeWe : p.wake; };
  const tMin = t => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
  // večerka pro noc PŘED dnem k (v měřítku bedMin: večer ~1400, po půlnoci > 1440)
  function bedPlan(k) { const w = wakeOn(k); if (!w) return null; return 1440 + tMin(w) - Math.round((state.settings.sleepTarget || 7) * 60) - SLEEP_FALL; }
  const sleepMinH = () => Math.max(5, (state.settings.sleepTarget || 7) - 0.5);
  const sleepLimit = k => { const bp = bedPlan(k); return bp != null ? Math.max(SLEEP_WIN[1], bp + 15) : SLEEP_WIN[1]; };
  // spánek dne k: done = usnul včas a spal aspoň (cíl − 0,5 h); open = chybí čas vstávání; fail = pozdě nebo krátce
  function sleepSt(k) {
    const d = state.days[k] || {}, b = bedMin(d.bed), h = sleepHours(d.bed, d.wake);
    if (b == null) return "open";
    if (b > sleepLimit(k)) return "fail";
    if (h == null) return "open";
    return h >= sleepMinH() - 0.01 ? "done" : "fail";
  }
  const fmtH0 = h => nf1.format(h).replace(/,0$/, "");
  function renderSleepPlan() {
    const p = state.settings.sleepPlan || {};
    $("spWake").value = p.wake || ""; $("spWakeWe").value = p.wakeWe || "";
    const has = !!sleepPlan(), ids = p.calIds || [];
    $("spInfo").innerHTML = has ? sleepPlanText() : "Zadej, kdy vstáváš, a appka spočítá večerku.";
    $("spCal").hidden = !has || !GCAL_ID; $("spCal").textContent = ids.length ? "Aktualizovat v Google Kalendáři" : "Připomínat večerku v Google Kalendáři";
    $("spCalOff").hidden = !ids.length;
    $("spCalState").textContent = ids.length ? (p.calStale ? "Změnil jsi časy, klepni na Aktualizovat." : "Večerka je v Kalendáři, upozornění 30 min předem.") : "";
  }
  function sleepPlanText() {
    const p = sleepPlan(), h = state.settings.sleepTarget || 7, wd = 1440 + tMin(p.wake) - h * 60 - SLEEP_FALL;
    let t = `Večerka <b>${fmtMin(wd)}</b> před pracovním dnem (budík ${p.wake})`;
    if (p.wakeWe && p.wakeWe !== p.wake) t += `, <b>${fmtMin(1440 + tMin(p.wakeWe) - h * 60 - SLEEP_FALL)}</b> před víkendem (budík ${p.wakeWe})`;
    return t + `. Počítám ${fmtH0(h)} h spánku + ${SLEEP_FALL} min na usnutí. Do kruhu se spánek počítá od ${fmtH0(sleepMinH())} h.`;
  }
  // opakované události „Večerka“ v hlavním kalendáři: skupiny podle dne vstávání
  function sleepEvents() {
    const p = sleepPlan(), h = state.settings.sleepTarget || 7, tz = (Intl.DateTimeFormat().resolvedOptions().timeZone) || "Europe/Prague";
    const BY = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"], groups = p.wakeWe && p.wakeWe !== p.wake ? [[p.wake, [1, 2, 3, 4, 5]], [p.wakeWe, [6, 0]]] : [[p.wake, [0, 1, 2, 3, 4, 5, 6]]];
    return groups.map(([w, wdays]) => {
      const bp = 1440 + tMin(w) - h * 60 - SLEEP_FALL, prev = bp < 1440; // večer před dnem vstávání
      const days = wdays.map(g => prev ? (g + 6) % 7 : g);
      const nowM = new Date().getHours() * 60 + new Date().getMinutes(), past = k2 => k2 === todayKey() && bp % 1440 <= nowM;
      let k = todayKey(); for (let i = 0; i < 8 && (!days.includes(parseKey(k).getDay()) || past(k)); i++) k = addDays(k, 1);
      const st = fmtMin(bp), en = fmtMin(bp + 15);
      return { summary: "Večerka 💤 (budík " + w + ")", description: "Do postele, mobil pryč. Budík " + w + " → " + fmtH0(h) + " h spánku.\n\n– z appky Ty vs. Ty",
        start: { dateTime: k + "T" + st + ":00", timeZone: tz }, end: { dateTime: (en < st ? addDays(k, 1) : k) + "T" + en + ":00", timeZone: tz },
        recurrence: ["RRULE:FREQ=WEEKLY;BYDAY=" + days.map(g => BY[g]).join(",")], reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 30 }, { method: "popup", minutes: 0 }] },
        extendedProperties: { private: { tvt: "sleep" } } };
    });
  }
  async function sleepCalPush(on) {
    const tp = gcalToken(true); tp.catch(() => {});
    try {
      await tp;
      for (const id of (state.settings.sleepPlan || {}).calIds || []) await gapi("DELETE", "/" + encodeURIComponent(id));
      const ids = [];
      if (on) for (const ev of sleepEvents()) { const r = await gapi("POST", "", ev); calCacheDel(r.id); ids.push(r.id); }
      saveSettingsPatch({ sleepPlan: { ...state.settings.sleepPlan, calIds: ids, calStale: false } }, on ? "Večerka je v Google Kalendáři ✓" : "Večerka z Kalendáře odebrána");
    } catch (e) { showSave(/popup|access_denied|closed/.test(String(e && e.message)) ? "Přihlášení ke Google zrušené" : "Kalendář teď nešel upravit, zkus to znovu"); }
  }
  function bindSleepPlan() {
    $("spSave").onclick = () => {
      const wake = $("spWake").value || null, wakeWe = $("spWakeWe").value || null, old = state.settings.sleepPlan || {};
      const changed = wake !== (old.wake || null) || wakeWe !== (old.wakeWe || null);
      saveSettingsPatch({ sleepPlan: { ...old, wake, wakeWe, calStale: !!(old.calIds || []).length && (changed || !!old.calStale) } }, wake ? "Budík uložen ✓" : "Budík vypnutý");
      if (changed && (old.calIds || []).length && gcal.tok && gcal.exp > Date.now() + 60000) sleepCalPush(!!wake);
    };
    $("spCal").onclick = () => sleepCalPush(true);
    $("spCalOff").onclick = () => sleepCalPush(false);
  }
  const fmtMin = v => { v = ((Math.round(v) % 1440) + 1440) % 1440; return String(Math.floor(v / 60)).padStart(2, "0") + ":" + String(v % 60).padStart(2, "0"); };
  function sleepStats(endK) {
    const hs = [], beds = [];
    for (let i = 0; i < 7; i++) { const d = state.days[addDays(endK, -i)] || {}; const h = sleepHours(d.bed, d.wake); if (h != null) hs.push(h); const b = bedMin(d.bed); if (b != null) beds.push(b); }
    const a = avg(hs), sd = hs.length >= 3 ? Math.sqrt(avg(hs.map(x => (x - a) ** 2))) : null;
    return { n: hs.length, avg: a, sd, bedLo: beds.length ? Math.min(...beds) : null, bedHi: beds.length ? Math.max(...beds) : null };
  }
  function renderSleepCard() {
    const s = state.settings, tk = todayKey(), cur = sleepStats(tk), prev = sleepStats(addDays(tk, -7));
    $("k-sleep").innerHTML = cur.avg != null ? nf1.format(cur.avg) + "<small>h</small>" : "—";
    const dd = cur.avg != null && prev.avg != null ? cur.avg - prev.avg : null;
    $("k-sleepS").innerHTML = dd == null ? "cíl " + nf1.format(s.sleepTarget) + " h" : Math.abs(dd) < 0.1 ? `<span class="cmp eq">= jako minulý týden</span>` : `<span class="cmp ${dd > 0 ? "up" : "down"}">${dd > 0 ? "▲ +" : "▼ −"}${nf1.format(Math.abs(dd))} h proti minulému</span>`;
    if (cur.sd == null) { $("k-stab").textContent = "—"; $("k-stabS").textContent = "potřeba 3 noci za týden"; return; }
    const spread = cur.bedHi - cur.bedLo;
    const lvl = cur.sd <= 0.5 && spread <= 60 ? ["good", "Stabilní"] : cur.sd <= 1 && spread <= 120 ? ["warn", "Kolísá"] : ["bad", "Nestabilní"];
    $("k-stab").innerHTML = `<span class="wchg ${lvl[0]}">${lvl[1]}</span>`;
    $("k-stabS").textContent = "délka ±" + nf1.format(cur.sd) + " h · usínáš " + fmtMin(cur.bedLo) + "–" + fmtMin(cur.bedHi);
  }

  // ---------- spánek: časová osa nocí (od usnutí do vstávání) ----------
  const SLEEP_WIN = [22 * 60 + 30, 23 * 60 + 30]; // cílové okno usínání 22:30–23:30
  const wakeMin = t => { if (!t) return null; const [h, m] = t.split(":").map(Number); const v = h * 60 + m; return v < 18 * 60 ? v + 1440 : v; };
  function sleepTimeline(endK, W) {
    W = Math.max(300, Math.min(W || 340, 640));
    const nights = [];
    for (let i = 6; i >= 0; i--) {
      const k = addDays(endK, -i), d = state.days[k] || {}, b = bedMin(d.bed), w = wakeMin(d.wake), h = sleepHours(d.bed, d.wake);
      nights.push({ k, b, w: b != null && w != null && w > b ? w : null, h });
    }
    const have = nights.filter(n => n.b != null && n.w != null);
    if (!have.length) return `<p class="empty">Zapiš, kdy jsi šel spát a vstal, a tady uvidíš své noci.</p>`;
    let lo = Math.min(SLEEP_WIN[0], ...have.map(n => n.b)) - 30, hi = Math.max(...have.map(n => n.w)) + 30;
    lo = Math.floor(lo / 120) * 120; hi = Math.ceil(hi / 120) * 120;
    const L = 26, R = 38, T = 4, row = 18, H = T + row * 7 + 30;
    const sx = m => L + (m - lo) / (hi - lo) * (W - L - R);
    let g = `<rect x="${sx(SLEEP_WIN[0]).toFixed(1)}" y="${T - 2}" width="${(sx(SLEEP_WIN[1]) - sx(SLEEP_WIN[0])).toFixed(1)}" height="${row * 7 + 2}" fill="var(--ink)" opacity=".08"/>`;
    for (let m = lo; m <= hi; m += 120) {
      g += `<line x1="${sx(m).toFixed(1)}" x2="${sx(m).toFixed(1)}" y1="${T - 2}" y2="${T + row * 7}" stroke="var(--line)"/><text x="${sx(m).toFixed(1)}" y="${H - 6}" text-anchor="middle">${String(Math.floor(m / 60) % 24).padStart(2, "0")}</text>`;
    }
    g += `<text x="${((sx(SLEEP_WIN[0]) + sx(SLEEP_WIN[1])) / 2).toFixed(1)}" y="${T + row * 7 + 11}" text-anchor="middle" class="hi">CÍL</text>`;
    nights.forEach((n, i) => {
      const y = T + row * i + row / 2, today = n.k === endK;
      g += `<text x="0" y="${y + 3}"${today ? ' class="hi"' : ""}>${DAYS_SHORT[parseKey(n.k).getDay()].toUpperCase()}</text>`;
      if (n.b != null && n.w != null) {
        const late = n.b > SLEEP_WIN[1];
        g += `<line x1="${sx(n.b).toFixed(1)}" x2="${sx(n.w).toFixed(1)}" y1="${y}" y2="${y}" stroke="${late ? "var(--warn)" : "var(--vio)"}" stroke-width="8" stroke-linecap="round"><title>${fmtShort(n.k)}: ${fmtMin(n.b)}–${fmtMin(n.w)}</title></line>`;
        g += `<text x="${W}" y="${y + 3}" text-anchor="end" class="hi">${Math.floor(n.h)}:${String(Math.round((n.h % 1) * 60)).padStart(2, "0")}</text>`;
      } else g += `<text x="${W}" y="${y + 3}" text-anchor="end">—</text>`;
    });
    const lateN = have.filter(n => n.b > SLEEP_WIN[1]).length;
    return `<svg class="chart slp" viewBox="0 0 ${W} ${H}" role="img" aria-label="Spánek po nocích: kdy jsi usnul a vstal">${g}</svg>
      <div class="legend"><span><i class="lg-bar" style="background:var(--vio)"></i>usnul do 23:30</span><span><i class="lg-bar" style="background:var(--warn)"></i>pozdě${lateN ? " (" + lateN + "×)" : ""}</span><span><i class="lg-bar" style="background:var(--ink);opacity:.25"></i>cíl 22:30–23:30</span></div>`;
  }

  // ---------- návyky: tabulka týdne (návyk × den) ----------
  function habitTable(mon) {
    const tk = todayKey(), days = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(mon, i));
    const hs = habitDefs().filter(h => (!h.since || h.since <= days[6]) && (!h.until || h.until >= days[0]));
    const rows = hs.map(h => {
      let n = 0, of = 0;
      if (h.perWeek) {
        const cellsW = days.map(k => { if (h.since && k < h.since) return `<td></td>`; const on = !!((state.days[k] || {}).habits || {})[h.k]; if (on) n++; return `<td>${on ? `<i class="c y" title="${fmtShort(k)}: splněno"></i>` : k > tk ? `<i class="c f"></i>` : ""}</td>`; }).join("");
        return { h, n, of: h.perWeek, cells: cellsW, weekly: true };
      }
      const cells = days.map(k => {
        if (h.since && k < h.since) return `<td></td>`;
        const on = !!((state.days[k] || {}).habits || {})[h.k];
        if (on) { n++; of++; return `<td><i class="c y" title="${fmtShort(k)}: splněno"></i></td>`; }
        if (k < tk) { of++; return `<td><i class="c n" title="${fmtShort(k)}: nesplněno"></i></td>`; }
        return `<td><i class="c f" title="${fmtShort(k)}: ${k === tk ? "dnes ještě ne" : "ještě nebylo"}"></i></td>`;
      }).join("");
      return { h, n, of, cells };
    });
    const weakest = rows.filter(r => !r.weekly && r.of && r.n / r.of < 0.5).sort((a, b) => a.n / a.of - b.n / b.of)[0];
    return `<table class="hab" aria-label="Návyky po dnech tohoto týdne"><thead><tr><th scope="col">Návyk</th>${days.map(k => `<th scope="col"${k === tk ? ' class="now"' : ""}>${DAYS_SHORT[parseKey(k).getDay()]}</th>`).join("")}<th scope="col">Σ</th></tr></thead><tbody>
      ${rows.map(r => `<tr><td title="${esc(r.h.t)}">${esc(r.h.s || r.h.t)}</td>${r.cells}<td${r === weakest ? ' class="bad"' : ""}>${r.of ? r.n + "/" + r.of : "—"}</td></tr>`).join("")}</tbody></table>
      <div class="legend"><span><i class="c y"></i>splněno</span><span><i class="c n"></i>nesplněno</span><span><i class="c f"></i>ještě nebylo</span></div>`;
  }

  // ---------- skóre dne (návyky + trénink) ----------
  function dayScore(k) {
    const d = state.days[k] || {}, p = planOf(k), hs = habitsFor(k);
    const parts = hs.filter(h => (d.habits || {})[h.k]).length + (p.optional ? 0 : (d.training ? 1 : 0));
    return { parts, max: hs.length + (p.optional ? 0 : 1) };
  }

  // ---------- mapa roku ----------
  function renderYearMap() {
    const tk = todayKey(), y = state.mapYear || Number(tk.slice(0, 4));
    const first = Object.keys(state.days).sort()[0] || tk, firstY = Number(first.slice(0, 4)), curY = Number(tk.slice(0, 4));
    $("mapTitle").textContent = "Mapa roku " + y; $("mapPrev").disabled = y <= firstY; $("mapNext").disabled = y >= curY;
    const start = mondayOf(y + "-01-01"), end = addDays(mondayOf(y + "-12-31"), 6);
    let cells = "", months = "", col = 0, lastM = -1, full = 0, partial = 0, run = 0, bestRun = 0;
    const MN = ["led", "úno", "bře", "dub", "kvě", "čvn", "čvc", "srp", "zář", "říj", "lis", "pro"];
    for (let k = start; k <= end; k = addDays(k, 1)) {
      const inYear = k.slice(0, 4) === String(y), dow = (parseKey(k).getDay() + 6) % 7;
      if (dow === 0) {
        for (let j = 0; j < 7; j++) { const dk = addDays(k, j); if (dk.slice(0, 4) === String(y) && dk.slice(8) === "01") { const m = Number(dk.slice(5, 7)) - 1; if (m !== lastM) { months += `<span style="grid-column:${col + 1}">${MN[m]}</span>`; lastM = m; } } }
        col++;
      }
      if (!inYear) { cells += `<i class="out"></i>`; continue; }
      let lv = "f", tip = fmtShort(k);
      if (k <= tk && pauseOf(k)) { const pz = pauseOf(k); cells += `<i class="lp${k === tk ? " today" : ""}" title="${fmtShort(k)}: ${PAUSE_NAME[pz.type]}"></i>`; continue; }
      if (k <= tk && k >= first) {
        const sc = dayScore(k), r = sc.max ? sc.parts / sc.max : 0;
        lv = sc.parts >= sc.max ? 3 : r >= 0.5 ? 2 : r > 0 ? 1 : 0; tip += ": " + sc.parts + "/" + sc.max;
        if (lv === 3) { full++; run++; bestRun = Math.max(bestRun, run); } else { run = 0; if (lv > 0) partial++; }
      } else if (k <= tk) lv = "x";
      cells += `<i class="l${lv}${k === tk ? " today" : ""}" title="${tip}"></i>`;
    }
    $("mapMonths").innerHTML = months; $("mapMonths").style.gridTemplateColumns = `repeat(${col}, var(--cell))`;
    $("mapGrid").innerHTML = cells; $("mapGrid").style.gridTemplateColumns = `repeat(${col}, var(--cell))`;
    $("mapStats").textContent = "Celý den splněný: " + full + "× · částečně: " + partial + "× · nejdelší řada plných dní: " + bestRun;
    const sc = $("mapScroll"); requestAnimationFrame(() => { const t = sc.querySelector(".today"); if (t) sc.scrollLeft = Math.max(0, t.offsetLeft - sc.clientWidth + 60); });
  }

  // ---------- síla: historie hlavních cviků ----------
  function sparkline(h, w) {
    const W = Math.max(220, Math.min(w || 300, 520)), H = 64, P = 6;
    if (h.length < 2) return `<div class="hint">Graf se ukáže od druhého zápisu.</div>`;
    const es = h.map(x => x.e), lo = Math.min(...es), hi = Math.max(...es), rg = hi - lo || 1;
    const pts = h.map((x, i) => [P + (W - 2 * P) * i / (h.length - 1), H - P - (H - 2 * P) * (x.e - lo) / rg]);
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" role="img" aria-label="Vývoj síly"><polyline points="${pts.map(p => p.map(v => v.toFixed(1)).join(",")).join(" ")}" fill="none" stroke="var(--cobalt)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>${pts.map((p, i) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${i === pts.length - 1 ? 4 : 2.5}" fill="${i === pts.length - 1 ? "var(--coral)" : "var(--cobalt)"}"/>`).join("")}</svg>`;
  }
  // hlavní cviky velkým číslem: teď, stav, graf, před měsícem, rekord, změna
  function bigLifts(w) {
    const tk = todayKey(), st = Object.fromEntries(strengthTable().map(x => [x.id, x])), ids = MAIN_LIFTS.filter(id => st[id]);
    strengthTable().forEach(x => { if (ids.length < 5 && !ids.includes(x.id)) ids.push(x.id); });
    return ids.map(id => {
      const h = liftHistory(id), x = st[id], old = h.filter(y => y.k <= addDays(tk, -28)).pop() || h[0], l = x.last, dw = l.w - old.w, dr = (l.r || 0) - (old.r || 0);
      const ch = old === l ? "—" : dw ? (dw > 0 ? "+" : "−") + fmtKg(Math.abs(dw)) + " kg" : dr ? (dr > 0 ? "+" : "−") + Math.abs(dr) + " opak." : "stejně";
      return `<button type="button" class="bigl" data-lift="${esc(id)}"><span class="sp"><span>${esc(x.name)}</span><span class="wchg ${x.st[0] || "none"}">${esc(x.st[1])}</span></span><span class="sp"><b class="bignum">${fmtKg(l.w)}<small>kg${l.r ? " × " + l.r : ""}</small></b>${miniLine(h.slice(-10))}</span><span class="n3"><span><small>${old.k <= addDays(tk, -28) ? "před měsícem" : "poprvé"}</small><b>${fmtKg(old.w)}${old.r ? " × " + old.r : ""}</b></span><span><small>rekord</small><b>${fmtKg(x.best.w)}${x.best.r ? " × " + x.best.r : ""}</b></span><span><small>změna</small><b>${ch}</b></span></span></button>`;
    }).join("");
  }
  function miniLine(h) {
    if (h.length < 2) return ""; const W = 110, H = 38, es = h.map(x => x.e), lo = Math.min(...es), rg = Math.max(...es) - lo || 1, p = h.map((x, i) => [5 + (W - 10) * i / (h.length - 1), H - 6 - (H - 12) * (x.e - lo) / rg]), e = p[p.length - 1];
    return `<svg class="mini" viewBox="0 0 ${W} ${H}" aria-hidden="true"><polyline points="${p.map(v => v.map(n => n.toFixed(1)).join(",")).join(" ")}" fill="none" stroke="var(--good)" stroke-width="2.500" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${e[0].toFixed(1)}" cy="${e[1].toFixed(1)}" r="4" fill="var(--good)"/></svg>`;
  }
  function renderStrength() {
    const box = $("strengthBox"), w = box.clientWidth;
    const seen = new Set();
    const card = id => {
      const h = liftHistory(id); if (!h.length) return "";
      const last = h[h.length - 1], prev = h[h.length - 2], best = h.reduce((a, x) => x.e > a.e ? x : a, h[0]), firstE = h[0].e;
      const ch = firstE ? (last.e - firstE) / firstE * 100 : 0;
      const cmp = prev ? liftCompare(last, prev) : null;
      const dw = prev ? last.w - prev.w : 0, dr = prev && last.r != null && prev.r != null ? last.r - prev.r : 0;
      const amt = dw ? (dw > 0 ? "+" : "−") + fmtKg(Math.abs(dw)) + " kg" : dr ? (dr > 0 ? "+" : "−") + Math.abs(dr) + " opak." : "";
      const tag = !prev ? "nový" : cmp ? (cmp.c === "up" ? "▲ " + amt : cmp.c === "down" ? "▼ " + amt : "= stejně") : "—";
      const sg = liftSuggestion(id, addDays(todayKey(), 1));
      return `<details class="lift-card"><summary><span class="ln">${esc(LIFTS[id])}</span><span class="lv">${fmtLift(last)}</span>
        <span class="lc ${cmp ? cmp.c : ""}">${tag}</span></summary>
        ${sparkline(h, w - 20)}
        <div class="lift-meta">${prev ? "Minule " + fmtLift(prev) + " (" + fmtShort(prev.k) + ") · " : ""}Rekord ${fmtLift(best)} (${fmtShort(best.k)}) · od začátku ${(ch >= 0 ? "+" : "") + nf0.format(ch)} % · ${h.length}× zapsáno${sg ? " · příště " + fmtKg(sg.w) + " kg × " + sg.r : ""}${liftStalled(h) ? ' · <span class="cmp down">3× stejně</span>' : ""}</div>
        <ol class="lift-hist">${h.slice().reverse().map(x => `<li><span>${fmtShort(x.k)}</span><b>${fmtLift(x)}</b><small>≈ ${nf0.format(x.e)} kg max</small></li>`).join("")}</ol></details>`;
    };
    const rows = GYM_DAYS.map(dn => {
      const cards = planExIds(dn).filter(id => id && !seen.has(id) && seen.add(id)).map(card).join("");
      return cards ? `<p class="lift-day">${DAYS_CS[dn][0].toUpperCase() + DAYS_CS[dn].slice(1)} · ${esc(PLAN[dn].label)}</p>${cards}` : "";
    }).join("") + (() => { // cviky mimo trvalý plán (jen tento týden, odebrané, vlastní)
      const cards = Object.keys(LIFTS).filter(id => !seen.has(id) && seen.add(id)).map(card).join("");
      return cards ? `<p class="lift-day">Další cviky</p>${cards}` : "";
    })();
    // shrnutí: za 4 týdny silnější v X z Y cviků + co stojí
    const tk = todayKey(); let up = 0, of = 0; const stuck = [];
    Object.keys(LIFTS).forEach(id => {
      const h = liftHistory(id); if (h.length < 2) return;
      const old = h.filter(x => x.k <= addDays(tk, -28)).pop() || h[0], last = h[h.length - 1];
      if (old === last) return; of++; if (last.e > old.e * 1.005) up++;
      if (liftStalled(h)) stuck.push(LIFTS[id]);
    });
    $("strengthSum").innerHTML = of ? `<div class="verdict ${up / of >= 0.6 ? "good" : up / of >= 0.3 ? "warn" : "bad"}"><b>Silnější v ${up} z ${of} cviků</b> za poslední 4 týdny</div>` +
      (stuck.length ? `<div class="hint" style="margin:6px 0 0">Stojí na místě (3× stejně): <b>${stuck.map(esc).join(", ")}</b> – přidej opakování nebo váhu.</div>` : "") + bigLifts(w) : bigLifts(w) + `<div class="hint" style="margin:0">Srovnání se ukáže po 2 trénincích u cviku.</div>`;
    box.innerHTML = rows || `<p class="empty">Zatím žádné zapsané váhy. U každého cviku zapisuj váhu × opakování nejtěžší série a tady uvidíš, jak síla roste.</p>`;
  }

  // ---------- zeď rekordů ----------
  function renderRecords() {
    const tk = todayKey(), keys = Object.keys(state.days).filter(k => k <= tk).sort(), recent = addDays(tk, -6);
    const tiles = [];
    const tile = (label, val, k, sub) => tiles.push(`<div class="rec${k && k >= recent ? " fresh" : ""}"><div class="rl">${label}${k && k >= recent ? ' <span class="pr">nový</span>' : ""}</div><div class="rv">${val}</div><div class="rs">${sub || (k ? fmtShort(k) : "")}</div></div>`);
    MAIN_LIFTS.forEach(id => { const h = liftHistory(id); if (!h.length) return; const b = h.reduce((a, x) => x.e > a.e ? x : a, h[0]); tile(esc(LIFTS[id]), fmtLift(b), b.k); });
    const maxBy = f => keys.reduce((a, k) => { const v = f(state.days[k]); return v != null && (a == null || v > a.v) ? { k, v } : a; }, null);
    const wm = maxBy(d => d.weight); if (wm) tile("Nejvyšší váha", nf1.format(wm.v) + " kg", wm.k);
    const sk = streaks(); if (sk.best) tile("Nejdelší série návyků", sk.best + " " + dni(sk.best), null, sk.cur === sk.best && sk.cur ? "právě běží" : "aktuálně " + sk.cur);
    if (keys.length) {
      let best = null;
      for (let mon = mondayOf(keys[0]); mon <= mondayOf(tk); mon = addDays(mon, 7)) {
        let sum = 0, n = 0; for (let i = 0; i < 7; i++) { const k = addDays(mon, i); if (k > tk) break; const sc = dayScore(k); sum += sc.parts; n += sc.max; }
        if (n && (!best || sum / n >= best.r)) best = { mon, r: sum / n };
      }
      if (best && best.r > 0) tile("Nejlepší týden", Math.round(best.r * 100) + " %", null, fmtShort(best.mon) + " – " + fmtShort(addDays(best.mon, 6)));
    }
    const km = maxBy(d => d.kcal); if (km) tile("Nejvíc kalorií za den", nf0.format(km.v) + " kcal", km.k);
    const pm = maxBy(d => d.protein); if (pm) tile("Nejvíc bílkovin za den", nf0.format(pm.v) + " g", pm.k);
    $("recordsBox").innerHTML = tiles.length ? tiles.join("") : `<p class="empty">Rekordy se objeví, jak budeš zapisovat.</p>`;
  }

  // ---------- automatická úprava kalorického cíle ----------
  function kcalSuggestion() {
    const s = state.settings, tk = todayKey();
    const r1 = rateAt(tk), r2 = rateAt(addDays(tk, -7));
    if (r1 == null || r2 == null) return null;
    if (s.kcalChangedAt && s.kcalChangedAt > addDays(tk, -14)) return null; // po změně nech 2 týdny působit
    if (s.kcalDismissWeek === mondayOf(tk)) return null;
    if (goalWeight(tk)) return null; // kalorie řídí cíl váhy s termínem
    if (pausesAll().some(p => p.type === "sick" && p.from <= tk && (!p.to || p.to >= addDays(tk, -14)))) return null; // váha při nemoci skáče
    const a = Math.round(r1 * 100) / 100, b = Math.round(r2 * 100) / 100;
    if (a < 0.25 && b < 0.25) return { delta: 200, why: "2 týdny pod 0,25 kg/týden (" + nf1.format(b) + " a " + nf1.format(a) + " kg)" };
    if (a > 0.5 && b > 0.5) return { delta: -200, why: "2 týdny nad 0,5 kg/týden (" + nf1.format(b) + " a " + nf1.format(a) + " kg)" };
    return null;
  }
  function renderKcalSuggest() {
    const sg = kcalSuggestion(), box = $("kcalSuggest");
    if (!sg) { box.hidden = true; return; }
    const nt = state.settings.kcalTarget + sg.delta;
    box.hidden = false;
    $("ksTxt").textContent = (sg.delta > 0 ? "Přibíráš pomalu: " : "Přibíráš moc rychle: ") + sg.why + ".";
    $("ksApply").textContent = (sg.delta > 0 ? "Zvýšit" : "Snížit") + " cíl na " + nf0.format(nt) + " kcal";
    $("ksApply").onclick = () => saveSettingsPatch({ kcalTarget: nt, kcalChangedAt: todayKey() }, "Cíl kalorií změněn na " + nf0.format(nt) + " ✓");
    $("ksLater").onclick = () => saveSettingsPatch({ kcalDismissWeek: mondayOf(todayKey()) });
  }
  function saveSettingsPatch(patch, msg) {
    state.settings = normRace({ ...state.settings, ...patch });
    trackSave(store.saveSettings(state.settings)).then(() => { if (msg) showSave(msg); }).catch(e => showSave("Chyba: " + (e.code || e.message)));
    renderCurrent();
  }

  // ---------- HISTORY ----------
  function renderHistory() {
    const keys = Object.keys(state.days).sort().reverse();
    if (!keys.length) { $("histList").innerHTML = '<p class="empty">Zatím nic. První zápis uděláš v záložce Dnes.</p>'; return; }
    $("histList").innerHTML = keys.map(k => {
      const d = state.days[k], h = sleepHours(d.bed, d.wake), p = planOf(k);
      const vals = [d.weight != null ? "<b>" + nf1.format(d.weight) + "</b> kg" : null, d.kcal != null ? "<b>" + nf0.format(d.kcal) + "</b> kcal" : null, d.protein != null ? "<b>" + nf0.format(d.protein) + "</b> g B" : null, h != null ? "<b>" + nf1.format(h) + "</b> h" : null].filter(Boolean).join(" · ") || "—";
      const runTxt = d.run ? `<br><small style="color:var(--soft)">Běh: ${esc(d.run.split("\n")[0].slice(0, 60))}</small>` : "";
      const dots = `<i class="tr ${d.training ? "on" : ""}" title="${esc(p.label)}"></i>` + habitsFor(k).map(x => `<i class="${(d.habits || {})[x.k] ? "on" : ""}"></i>`).join("") + (d.energy ? `<em class="hen" title="Energie">E${d.energy}</em>` : "");
      return `<button class="hrow" data-k="${k}"><span class="dt"><b>${fmtShort(k)}</b><small>${DAYS_CS[parseKey(k).getDay()]}</small></span><span class="vals">${vals}${runTxt}</span><span class="dots">${dots}</span></button>`;
    }).join("");
  }

  // ---------- běžecký trenér: profil běžce (settings.runProfile, jen ve Firestore) ----------
  const RUN_PROFILE_PROMPT = `Předávám svoje běhání novému trenérovi. Potřebuju od tebe úplně všechno, co o mém běhání víš. Projdi celou naši konverzaci, uložené vzpomínky a všechna data, ke kterým máš přístup (Samsung Health, Google Fit, Strava, nahrané soubory a screenshoty).

Pravidla:
- Piš česky, v bodech a tabulkách, přesná čísla a data.
- Nic si nevymýšlej. Co nevíš, napiš „nevím“. Odhad označ slovem „odhad“.
- Nezkracuj. Když se to nevejde do jedné odpovědi, napiš na konec „POKRAČOVAT“ a já napíšu „dál“.

1. RYCHLÁ FAKTA
Věk, výška, váha, maximální tep, klidový tep, horní tep na lehký běh, tempo na lehký běh, nejvíc km za týden, běžný týden v km, nejdelší běh (km, čas, datum).

2. REKORDY
Tabulka: vzdálenost, čas, tempo, datum, závod nebo trénink, průměrný tep. Dej tam 1 km, 5 km, 10 km, 15 km, půlmaraton a všechno další, co víš. Ke každému napiš, jestli to bylo na plno.

3. VŠECHNY BĚHY
Tabulka každého běhu, který znáš, od nejstaršího: datum, typ (lehký, tempo, intervaly, dlouhý, závod), km, čas, tempo, průměrný tep, max tep, převýšení, jak jsem se cítil.

4. OBJEMY
Tabulka po měsících: km, počet běhů, nejdelší běh. Potom posledních 16 týdnů po týdnech. Napiš můj nejlepší měsíc a nejdelší dobu, kdy jsem běhal pravidelně.

5. CO DOKÁŽU
Kolik km jsem uběhl v kuse a jakým tempem, jak se vyvíjelo tempo při stejném tepu, kdy jsem byl v nejlepší formě a co jsem tehdy trénoval. Odhadni můj čas na 5 km, 10 km a půlmaraton v nejlepší formě a dnes a napiš, z čeho to počítáš.

6. PAUZY A NÁVRATY
Kdy jsem neběhal, jak dlouho a proč. Jak rychle se forma vrátila a co se při návratu povedlo a pokazilo.

7. ZRANĚNÍ A BOLESTI
Co, kdy, při jakém objemu nebo tréninku, jak dlouho to trvalo, co pomohlo a jestli se to vrací.

8. TEPY A TEMPA
Moje zóny, tempa pro lehký, dlouhý, tempový běh a intervaly. Jak spolehlivě hodinky měří tep.

9. CO NA MĚ FUNGUJE A CO NE
Tréninky, po kterých jsem se zlepšil, a tréninky, po kterých jsem byl rozbitý. Vliv spánku, jídla a váhy.

10. POSILOVNA A BĚH
Jak běh ovlivňují těžké nohy, co mi sedlo v rozvržení týdne a co ne.

11. ZÁVODY
Každý závod: datum, vzdálenost, čas, trať, jak probíhal, kde mi došlo a co příště jinak. Co jím a piju před během a během něj.

12. HLAVA A ZVYKY
Co mě drží u běhání, kvůli čemu běhy vynechávám, v kolik hodin běhám nejlíp.

13. TVOJE RADY NOVÉMU TRENÉROVI
5 nejdůležitějších věcí, na co si u mě dát pozor, a jak bys mě teď po pauze připravil na půlmaraton.`;
  const factRows = f => [
    ...["age", "hrMax", "hrRest", "easyHr"].filter(x => f[x]).map(x => [x, { age: "Věk", hrMax: "Max tep", hrRest: "Klidový tep", easyHr: "Tep na lehký běh do" }[x], String(f[x])]),
    ...(f.easyPace ? [["easyPace", "Lehké tempo", f.easyPace + "/km"]] : []),
    ...(f.records || []).map((r, i) => ["records." + i, fmtKg(r.km) + " km", fmtDur(r.sec) + (r.date ? " · " + goalDate(r.date) : " · bez data")]),
    ...(f.longest ? [["longest", "Nejdelší běh", nf1.format(f.longest.km) + " km" + (f.longest.date ? " · " + goalDate(f.longest.date) : "")]] : []),
    ...(f.bestWeekKm ? [["bestWeekKm", "Nejvíc za týden", nf0.format(f.bestWeekKm) + " km"]] : []), ...(f.usualWeekKm ? [["usualWeekKm", "Běžný týden", nf0.format(f.usualWeekKm) + " km"]] : []),
    ...[["injuries", "Zranění"], ["works", "Funguje"], ["avoid", "Nesedí"]].flatMap(([k, n]) => (f[k] || []).map((x, i) => [k + "." + i, n, x]))];
  function renderRunProfile() {
    const s = state.settings, t = $("rpText"), pend = state.rpFacts, f = pend || s.runFacts;
    if (document.activeElement !== t) t.value = s.runProfile || "";
    $("rpInfo").textContent = s.runProfile ? "Uloženo " + (s.runProfileAt ? fmtShort(s.runProfileAt) + " · " : "") + nf0.format(s.runProfile.length) + " znaků" : "Zatím prázdné";
    const rows = f ? factRows(f) : [];
    $("rpFacts").hidden = !s.runProfile;
    $("rpFacts").innerHTML = state.rpBusy ? `<p class="hint">Čtu z přehledu čísla…</p>` : f ? `<p class="wsub">${pend ? "Tohle jsem v přehledu našel. Sedí to?" : "Čísla, se kterými trenér počítá"}</p>${rows.length ? `<ul class="rpf">${rows.map(([id, n, v]) => `<li><span>${esc(n)}</span><b>${esc(v)}</b><button type="button" class="linkbtn" data-rpdel="${id}" aria-label="Smazat ${esc(n)}">✕</button></li>`).join("")}</ul>` : `<p class="hint">Žádná čísla jsem nenašel.</p>`}${pend ? `<p class="hint">Co nesedí, smaž křížkem.</p><button type="button" class="btn" id="rpOk">Sedí, použít</button>` : `<button type="button" class="linkbtn" id="rpRead">Načíst znovu z přehledu</button>`}` : `<button type="button" class="btn ghost" id="rpRead">Vytáhnout z přehledu čísla</button>`;
    if (state.rpErr) $("rpFacts").insertAdjacentHTML("beforeend", `<p class="hint">${esc(state.rpErr)}</p>`);
  }
  async function readFacts() {
    const ai = coachAI(), t = state.settings.runProfile; if (!t || state.rpBusy) return;
    if (!ai || !ai.profileFacts) { state.rpErr = coachErrText(); renderRunProfile(); return; }
    state.rpBusy = true; state.rpErr = ""; renderRunProfile();
    try {
      const f = await ai.profileFacts(t);
      f.records = f.records.map(r => ({ km: r.km, sec: fixDur(parseDur(r.time), r.km), date: r.date && r.date <= todayKey() ? r.date : null })).filter(r => { const v = vdotOf(Math.max(1.5, r.km), r.sec); return r.sec && r.sec / r.km >= 150 && r.sec / r.km <= 720 && (r.km < 1.5 || v && v < 75); });
      state.rpFacts = f;
    } catch (e) { state.rpErr = coachErrText(e); }
    state.rpBusy = false; renderRunProfile();
  }
  function bindRunProfile() {
    $("rpPrompt").onclick = () => copyText(RUN_PROFILE_PROMPT, () => { $("rpMsg").textContent = "Zkopírováno ✓ Vlož do Gemini."; setTimeout(() => { $("rpMsg").textContent = ""; }, 4000); }, () => { $("rpMsg").textContent = "Kopírování nejde, zkus to znovu."; });
    $("rpSave").onclick = () => {
      const t = $("rpText").value.trim(), same = t === (state.settings.runProfile || "");
      saveSettingsPatch({ runProfile: t || null, runProfileAt: t ? todayKey() : null, ...(t ? {} : { runFacts: null }) }, t ? "Profil běžce uložen ✓" : "Profil běžce smazán");
      state.rpFacts = null; state.rpErr = ""; renderRunProfile(); if (t && (!same || !state.settings.runFacts)) readFacts();
    };
    $("rpFacts").addEventListener("click", e => {
      if (e.target.closest("#rpRead")) { readFacts(); return; }
      if (e.target.closest("#rpOk")) { const f = state.rpFacts; state.rpFacts = null; refreshPrep({ runFacts: { ...f, at: todayKey() } }, "Trenér zná tvoji minulost ✓"); renderRunProfile(); return; }
      const d = e.target.closest("[data-rpdel]"); if (!d) return; const [k, i] = d.dataset.rpdel.split("."), src = state.rpFacts || state.settings.runFacts;
      const n = { ...src, [k]: i == null ? null : src[k].filter((x, j) => j !== Number(i)) };
      if (state.rpFacts) state.rpFacts = n; else saveSettingsPatch({ runFacts: n }, "Smazáno ✓");
      renderRunProfile();
    });
  }

  // ---------- SETTINGS / EXPORT ----------
  function renderSettings() {
    const s = state.settings;
    $("coachOff").checked = !s.coachOff;
    const ch = s.customHabits || [];
    $("chList").innerHTML = ch.length ? ch.map(h => `<li><span>${esc(h.t)}</span><small>${h.perWeek ? h.perWeek + "× týdně" : "denně"}</small><button type="button" class="linkbtn del${state.chArm === h.k ? " armed" : ""}" data-chdel="${esc(h.k)}">${state.chArm === h.k ? "Opravdu odebrat?" : "Odebrat"}</button></li>`).join("") : `<li class="empty">Zatím žádné vlastní návyky.</li>`;
    renderRunProfile();
    renderPauseSettings();
    renderGoalSettings();
    renderSleepPlan();
    if ($("histCard").open) renderHistory();
    $("s-startW").value = s.startWeight ?? ""; $("s-startD").value = s.startDate ?? "";
    $("s-kcal").value = s.kcalTarget ?? "";
    $("s-sleep").value = s.sleepTarget ?? ""; $("s-protkg").value = s.proteinPerKg ?? 2;
    renderExport();
  }
  function renderExport() {
    const s = state.settings, n = Number($("exRange").value), tk = todayKey();
    let keys = Object.keys(state.days).sort();
    if (n) keys = keys.filter(k => k > addDays(tk, -n));
    const head = [
      "Ty vs. Ty – export dat (Marek). Rozeber mi trend váhy, kalorie, spánek, tréninky a návyky.",
      `Cíle: start váhy ${s.startWeight ?? "?"} kg, ${s.kcalTarget} kcal/den, bílkoviny ${s.proteinPerKg || 2} g/kg, spánek ${s.sleepTarget} h. Objem: ideálně +0,25–0,5 kg/týden.` + (goalsAll().length ? " Cíle s termínem: " + goalsAll().map(g => goalName(g) + " do " + g.to).join(", ") + "." : ""),
      "Plán: Po tempo/intervaly, Út nohy, St hrudník+biceps+břicho, Čt chill run (volitelně), Pá záda+ramena+triceps, So long run, Ne celý hořejšek.",
      "",
      "datum;den;vaha_kg;kcal;bilkoviny_g;sacharidy_g;tuky_g;spat;vstal;spanek_h;energie_1_5;trenink;splneno;mobil;hygiena;bez_gauce;zapis;budik;kreatin;hlavni_cviky;trenink_detail;jidla;poznamka"
    ];
    const rows = keys.map(k => {
      const d = state.days[k], p = planOf(k), h = sleepHours(d.bed, d.wake), hb = d.habits || {};
      return [k, DAYS_SHORT[parseKey(k).getDay()], d.weight ?? "", d.kcal ?? "", d.protein ?? "", d.carbs ?? "", d.fat ?? "", d.bed ?? "", d.wake ?? "", h != null ? h.toFixed(1) : "", d.energy ?? "", p.label, d.training ? 1 : 0,
        hb.mobil ? 1 : 0, hb.hygiena ? 1 : 0, hb.gauc ? 1 : 0, hb.zapis ? 1 : 0, k >= "2026-11-10" ? (hb.budik ? 1 : 0) : "", k >= "2026-11-13" ? (hb.kreatin ? 1 : 0) : "",
        Object.keys(d.lifts || {}).filter(id => d.lifts[id] && d.lifts[id].w != null).map(id => LIFTS[id] + " " + fmtLift(d.lifts[id])).join(" | "), (d.run || "").replace(/[;\n]/g, " | "), mealsOf(d).map(m => `${m.t} ${m.name} ${m.kcal}kcal/${m.protein}gB`).join(" | ").replace(/;/g, ","), (d.note || "").replace(/[;\n]/g, " ")].join(";");
    });
    $("exText").value = head.concat(rows).join("\n");
  }
  function bindSettings() {
    $("saveSettings").onclick = () => {
      const s = { startWeight: num($("s-startW").value), startDate: $("s-startD").value || null,
        kcalTarget: num($("s-kcal").value) ?? 4000, sleepTarget: num($("s-sleep").value) ?? 7, proteinPerKg: num($("s-protkg").value) ?? 2 };
      state.settings = { ...state.settings, ...s }; const sAll = state.settings;
      trackSave(store.saveSettings(sAll)).then(() => { $("setSaved").textContent = "Uloženo ✓"; setTimeout(() => $("setSaved").textContent = "", 1800); })
        .catch(e => { $("setSaved").textContent = "Chyba: " + (e.code || e.message); });
    };
    $("exRange").onchange = renderExport;
    $("pdfBtn").onclick = makePdf;
    $("pdfShare").onclick = () => sharePdf();
    $("copyEx").onclick = () => {
      const t = $("exText");
      const ok = () => { $("copyMsg").textContent = "Zkopírováno ✓ Vlož to do chatu."; };
      if (navigator.clipboard) navigator.clipboard.writeText(t.value).then(ok).catch(() => { t.select(); document.execCommand("copy"); ok(); });
      else { t.select(); document.execCommand("copy"); ok(); }
    };
    $("logoutBtn").onclick = () => { calCacheClear(); store.signOut(); };
    const names = { dark: "tmavý", light: "světlý" };
    // vzhled Graphite: výchozí tmavý, světlý na přepnutí v Nastavení
    const applyTheme = t => {
      if (t === "dark") document.documentElement.setAttribute("data-theme", "dark"); else document.documentElement.removeAttribute("data-theme");
      $("themeBtn").textContent = "Motiv: " + names[t];
      const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", t === "dark" ? "#0A0B0D" : "#F1F1EF");
    };
    let th = "dark"; try { th = localStorage.getItem("tvt-theme2") === "light" ? "light" : "dark"; } catch (e) {}
    applyTheme(th);
    $("themeBtn").onclick = () => { th = th === "dark" ? "light" : "dark"; try { localStorage.setItem("tvt-theme2", th); } catch (e) {} applyTheme(th); };
  }

  // ---------- POZNÁMKY (složky: Kodex, Myšlenky, Nápady…) ----------
  const DEFAULT_FOLDERS = [{ id: "kodex", name: "Kodex", numbered: true }, { id: "myslenky", name: "Myšlenky" }, { id: "napady", name: "Nápady" }];
  const KODEX = ["Žij svůj život.", "Nikdy nezapomeň, pro koho to děláš.", "Bojuj za to, jaký chceš být, a nikdy to nevzdávej.", "Vydržíš všechno.", "Jsi to jenom ty vs. ty.",
    "Tvoje hlava tě brzdí. Nedovol jí to.", "Vybuduj si sebedůvěru vůči sobě.", "Buď tak dobrý, že tě nemůžou ignorovat.", "Jak by se cítil a choval Marek, který už je tam, kde chceš být?",
    "Lepší rozhodnutí, lepší budoucnost.", "Go one more.", "Každý život stojí na rozhodnutích."];
  const notesUI = { mode: null, folder: null, editId: null, delArm: null, editFolders: false, q: "", open: null };
  const isTasks = f => !!f && (f.tasks ?? /úkol/i.test(f.name || ""));
  const folders = () => (state.settings.noteFolders && state.settings.noteFolders.length ? state.settings.noteFolders : DEFAULT_FOLDERS);
  const notesIn = f => Object.entries(state.notes || {}).map(([id, n]) => ({ id, ...n })).filter(n => n.folder === f.id)
    .sort((a, b) => isTasks(f) ? (!!a.done - !!b.done) || (a.done ? (b.doneAt || 0) - (a.doneAt || 0) : String(a.remindAt || "9999").localeCompare(String(b.remindAt || "9999")) || (b.createdAt || 0) - (a.createdAt || 0))
      : f.numbered ? (a.order || 0) - (b.order || 0) || (a.createdAt || 0) - (b.createdAt || 0) : (b.createdAt || 0) - (a.createdAt || 0));
  // složky v Poznámkách; složky úkolů jsou v Kalendáři
  const noteFolders = () => { const x = folders().filter(f => !isTasks(f)); return x.length ? x : [{ id: "myslenky", name: "Myšlenky" }]; };
  const notesMode = () => notesUI.mode || (notesUI.mode = lsGet("tvt-notemode") === "notes" ? "notes" : "cal");
  function setNotesMode(m) { notesUI.mode = m; try { localStorage.setItem("tvt-notemode", m); } catch (e) {} }
  function curFolder() {
    const fs = noteFolders(); if (!notesUI.folder) { try { notesUI.folder = localStorage.getItem("tvt-notefolder"); } catch (e) {} }
    return fs.find(f => f.id === notesUI.folder) || fs.find(f => f.id === "myslenky") || fs[0];
  }
  // přidání vlastního návyku odkazem …/#navyk=Název(&tydne=3) – text je jen v odkazu, ne v kódu
  function habitFromLink() {
    const m = location.hash.match(/^#navyk=([^&]+)(?:&tydne=([1-6]))?$/);
    if (!m || !state.settingsLoaded) return;
    history.replaceState(null, "", location.pathname + location.search);
    let t = ""; try { t = decodeURIComponent(m[1].replace(/\+/g, " ")).trim().slice(0, 60); } catch (e) { return; }
    if (!t) return;
    const list = state.settings.customHabits || [];
    if (list.some(h => h.t.toLowerCase() === t.toLowerCase())) { showSave("Návyk „" + t + "“ už máš"); return; }
    saveSettingsPatch({ customHabits: list.concat({ k: "c" + Date.now().toString(36), t, perWeek: Number(m[2]) || null, since: todayKey() }) }, "Návyk „" + t + "“ přidán ✓");
  }
  function seedKodex() {
    if (!state.settingsLoaded) return;
    if (state.settings.kodexSeeded || !state.notesLoaded) return;
    const has = Object.values(state.notes).some(n => n.folder === "kodex");
    state.settings.kodexSeeded = true;
    const now = Date.now();
    const jobs = has ? [] : KODEX.map((t, i) => store.saveNote({ id: "kodex-" + String(i + 1).padStart(2, "0"), folder: "kodex", text: t, order: i + 1, createdAt: now + i, updatedAt: now + i }));
    Promise.all(jobs).then(() => saveSettingsPatch({ kodexSeeded: true, noteFolders: folders() })).catch(() => { state.settings.kodexSeeded = false; });
  }
  function fmtNoteDate(ms) { if (!ms) return ""; const d = new Date(ms); return d.getDate() + ". " + (d.getMonth() + 1) + ". " + d.getFullYear(); }
  function renderNotes() {
    const cal = notesMode() === "cal";
    document.querySelectorAll("#nvSeg button").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === notesMode()));
    $("calView").hidden = !cal; $("notesView").hidden = cal;
    if (cal) { renderCal(); return; }
    const all = folders(), fs = noteFolders(), f = curFolder(), q = notesUI.q.trim().toLowerCase();
    $("folderBar").innerHTML = fs.map(x => `<button type="button" class="fchip${x.id === f.id && !q ? " on" : ""}" data-f="${esc(x.id)}">${esc(x.name)} <small>${notesIn(x).length}</small></button>`).join("");
    $("noteLabel").textContent = notesUI.editId ? "Úprava" : "Nová poznámka do: " + f.name;
    $("noteSave").textContent = notesUI.editId ? "Uložit změnu" : "Uložit";
    $("noteCancel").hidden = !notesUI.editId;
    $("folderEditBox").hidden = !notesUI.editFolders;
    $("folderEdit").textContent = notesUI.editFolders ? "Hotovo" : "Upravit složky";
    if (notesUI.editFolders) {
      $("folderRows").innerHTML = all.map(x => { const n = notesIn(x).length; return `<div class="frow" data-f="${esc(x.id)}"><label class="sr" for="fn-${esc(x.id)}">Název složky</label><input id="fn-${esc(x.id)}" value="${esc(x.name)}" maxlength="30"><button type="button" class="btn ghost sm" data-act="rename">Přejmenovat</button><button type="button" class="btn ghost sm${isTasks(x) ? " on" : ""}" data-act="tasks" aria-pressed="${isTasks(x)}">${isTasks(x) ? "✓ Úkoly" : "Úkoly"}</button><button type="button" class="btn ghost sm" data-act="delf" ${n ? "disabled title=\"Nejdřív přesuň nebo smaž poznámky\"" : ""}>Smazat</button></div>`; }).join("");
    }
    const list = q ? Object.entries(state.notes || {}).map(([id, n]) => ({ id, ...n })).filter(n => String(n.text || "").toLowerCase().includes(q)).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)) : notesIn(f);
    $("noteHead").textContent = q ? "Nalezeno: " + list.length : f.name + (f.numbered ? " · tvoje pravidla" : "");
    const opts = id => all.map(x => `<option value="${esc(x.id)}"${x.id === id ? " selected" : ""}>${esc(x.name)}</option>`).join("");
    $("noteList").innerHTML = list.length ? list.map((n, i) => {
      const fo = all.find(x => x.id === n.folder);
      const task = isTasks(fo), overdue = task && !n.done && n.remindAt && new Date(n.remindAt) <= new Date();
      const metaParts = [];
      if (q && fo) metaParts.push(fo.name);
      if (task && n.done) metaParts.push("Splněno " + fmtNoteDate(n.doneAt));
      else if (task && n.day && !n.remindAt) metaParts.push(fmtShort(n.day));
      else if (task && n.remindAt) metaParts.push((overdue ? "⏰ Mělo být " : "⏰ ") + fmtRemind(n.remindAt));
      else if (!(fo && fo.numbered)) metaParts.push(fmtNoteDate(n.createdAt));
      if (task && !n.done && n.calPending) metaParts.push("Kalendář: čeká");
      else if (task && !n.done && n.calEventId) metaParts.push(n.calMode === "cal" ? "Jen v kalendáři" : "V kalendáři");
      const meta = metaParts.join(" · ");
      return `<li class="note${n.id === notesUI.editId ? " editing" : ""}${notesUI.open === n.id ? " open" : ""}${task ? " task" : ""}${n.done ? " done" : ""}${overdue ? " overdue" : ""}" data-id="${esc(n.id)}">
        ${task ? `<button type="button" class="tchk" data-act="toggle" aria-label="${n.done ? "Označit jako nesplněné" : "Označit jako splněné"}" aria-pressed="${!!n.done}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg></button>` : ""}
        ${!q && f.numbered ? `<span class="note-n">${i + 1}</span>` : ""}
        <div class="note-body"><button type="button" class="note-t" data-act="open" aria-expanded="${notesUI.open === n.id}">${esc(n.text || "")}</button>${meta ? `<small>${esc(meta)}</small>` : ""}
          <div class="note-act"${notesUI.open === n.id ? "" : " hidden"}><button type="button" class="linkbtn" data-act="edit">Upravit</button>
          <label class="sr" for="mv-${esc(n.id)}">Přesunout do složky</label><select id="mv-${esc(n.id)}" data-act="move">${opts(n.folder)}</select>
          <button type="button" class="linkbtn del${notesUI.delArm === n.id ? " armed" : ""}" data-act="del">${notesUI.delArm === n.id ? "Opravdu smazat?" : "Smazat"}</button></div></div></li>`;
    }).join("") : `<li class="empty">${q ? "Nic nenalezeno." : "Zatím prázdné. Napiš první poznámku nahoře."}</li>`;
  }
  function bindNotes() {
    $("folderBar").addEventListener("click", e => { const b = e.target.closest("button[data-f]"); if (!b) return; notesUI.folder = b.dataset.f; notesUI.q = ""; notesUI.open = null; $("noteSearch").value = ""; try { localStorage.setItem("tvt-notefolder", b.dataset.f); } catch (err) {} renderNotes(); });
    $("nvSeg").addEventListener("click", e => { const b = e.target.closest("button[data-m]"); if (!b) return; setNotesMode(b.dataset.m); renderNotes(); if (calOpen()) calAuto(); });
    $("noteSave").onclick = () => {
      const t = $("noteText").value.trim(); if (!t) { $("noteText").focus(); return; }
      const now = Date.now(), f = curFolder();
      let n;
      if (notesUI.editId) n = { id: notesUI.editId, text: t, updatedAt: now };
      else { const ord = f.numbered ? notesIn(f).reduce((m, x) => Math.max(m, x.order || 0), 0) + 1 : null; n = { id: "n" + now.toString(36) + Math.random().toString(36).slice(2, 6), folder: f.id, text: t, createdAt: now, updatedAt: now }; if (ord) n.order = ord; }
      state.notes[n.id] = { ...(state.notes[n.id] || {}), ...n };
      trackSave(store.saveNote(n)).then(() => showSave("Poznámka uložena ✓")).catch(e => showSave("Neuloženo: " + (e.code || e.message)));
      notesUI.editId = null; notesUI.open = null; $("noteText").value = ""; renderNotes();
    };
    $("noteCancel").onclick = () => { notesUI.editId = null; $("noteText").value = ""; renderNotes(); };
    $("gcalOff").onclick = () => { gcalDisconnect(); showSave("Google Kalendář odpojen (události v kalendáři zůstaly)"); renderNotes(); };
    $("calRetry").onclick = () => calRetry(true);
    $("notifBtn").onclick = () => { if ("Notification" in window) Notification.requestPermission().then(p => { showSave(p === "granted" ? "Upozornění povolena ✓" : "Upozornění nepovolena – připomínky uvidíš v appce"); renderNotes(); }); };
    $("noteSearch").addEventListener("input", e => { notesUI.q = e.target.value; renderNotes(); });
    $("noteList").addEventListener("click", e => {
      const b = e.target.closest("button[data-act]"); if (!b) return;
      const id = b.closest(".note").dataset.id, n = state.notes[id]; if (!n) return;
      if (b.dataset.act === "open") { notesUI.open = notesUI.open === id ? null : id; notesUI.delArm = null; renderNotes(); return; }
      if (b.dataset.act === "toggle") { setTaskDone(id, !n.done); return; }
      if (b.dataset.act === "edit") { if (taskFolderIds().includes(n.folder)) openTask(id); else startNoteEdit(id); }
      else if (b.dataset.act === "del") {
        if (notesUI.delArm === id) { notesUI.delArm = null; if (n.calEventId) calDeleteEvent(n.calEventId); delete state.notes[id]; trackSave(store.deleteNote(id)).then(() => showSave("Smazáno")); if (notesUI.editId === id) { notesUI.editId = null; $("noteText").value = ""; } renderNotes(); }
        else { notesUI.delArm = id; renderNotes(); setTimeout(() => { if (notesUI.delArm === id) { notesUI.delArm = null; renderNotes(); } }, 3000); }
      }
    });
    $("noteList").addEventListener("change", e => {
      const sel = e.target.closest("select[data-act=move]"); if (!sel) return;
      const id = sel.closest(".note").dataset.id, to = folders().find(x => x.id === sel.value); if (!to) return;
      const upd = { id, folder: to.id, updatedAt: Date.now() }; if (to.numbered) upd.order = notesIn(to).reduce((m, x) => Math.max(m, x.order || 0), 0) + 1;
      notesUI.open = null; state.notes[id] = { ...state.notes[id], ...upd }; trackSave(store.saveNote(upd)).then(() => showSave("Přesunuto do: " + to.name)); calSync(id); renderNotes();
    });
    $("folderEdit").onclick = () => { notesUI.editFolders = !notesUI.editFolders; renderNotes(); };
    $("folderAdd").onclick = () => {
      const name = $("folderNew").value.trim(); if (!name) { $("folderNew").focus(); return; }
      if (folders().some(x => x.name.toLowerCase() === name.toLowerCase())) { showSave("Složka už existuje"); return; }
      const nf = { id: "f" + Date.now().toString(36), name: name.slice(0, 30) };
      if (isTasks(nf)) showSave("Úkoly najdeš v Kalendáři"); else notesUI.folder = nf.id;
      $("folderNew").value = ""; saveSettingsPatch({ noteFolders: folders().concat(nf) }, "Složka „" + nf.name + "“ vytvořena ✓");
    };
    $("folderRows").addEventListener("click", e => {
      const b = e.target.closest("button[data-act]"); if (!b) return;
      const row = b.closest(".frow"), id = row.dataset.f;
      if (b.dataset.act === "tasks") { saveSettingsPatch({ noteFolders: folders().map(x => x.id === id ? { ...x, tasks: !isTasks(x) } : x) }); return; }
      if (b.dataset.act === "rename") { const nm = row.querySelector("input").value.trim(); if (!nm) return; saveSettingsPatch({ noteFolders: folders().map(x => x.id === id ? { ...x, name: nm.slice(0, 30) } : x) }, "Přejmenováno ✓"); }
      else if (b.dataset.act === "delf") { if (notesIn(folders().find(x => x.id === id)).length) return; const rest = folders().filter(x => x.id !== id); if (!rest.length) return; if (notesUI.folder === id) notesUI.folder = rest[0].id; saveSettingsPatch({ noteFolders: rest }, "Složka smazána"); }
    });
  }

  // ---------- úkoly: hotovo, připomínky v appce, kalendář ----------
  const pad2 = n => String(n).padStart(2, "0");
  // úkol má buď přesný čas (remindAt, s připomínkou), nebo jen den (day), nebo nic
  const taskDay = n => n.remindAt ? n.remindAt.slice(0, 10) : n.day || null;
  function fmtRemind(v) { const d = new Date(v); if (isNaN(d)) return ""; const tk = todayKey(), k = toKey(d); const day = k === tk ? "dnes" : k === addDays(tk, 1) ? "zítra" : d.getDate() + ". " + (d.getMonth() + 1) + "."; return day + " " + d.getHours() + ":" + pad2(d.getMinutes()); }
  function setTaskDone(id, done) {
    const upd = { id, done, doneAt: done ? Date.now() : null, updatedAt: Date.now() };
    state.notes[id] = { ...state.notes[id], ...upd };
    trackSave(store.saveNote(upd)).then(() => showSave(done ? "Splněno ✓ Dobrá práce." : "Vráceno mezi nesplněné"));
    calSync(id);
    if (notesUI.open === id) notesUI.open = null;
    if (state.view === "notes") renderNotes(); else if (state.view === "today") renderTaskBanner();
  }
  const icsDate = d => d.getUTCFullYear() + pad2(d.getUTCMonth() + 1) + pad2(d.getUTCDate()) + "T" + pad2(d.getUTCHours()) + pad2(d.getUTCMinutes()) + "00Z";
  // ---------- Google Kalendář: přihlášení přes Google (jen kalendářové události) + synchronizace úkolů ----------
  const GCAL_ID = window.GCAL_CLIENT_ID || "";
  const GCAL_SCOPE = "https://www.googleapis.com/auth/calendar.events";
  const GCAL_API = "https://www.googleapis.com/calendar/v3/calendars/primary/events";
  const gcal = { tok: null, exp: 0, client: null, loading: null, waiters: null, lastAuto: 0 };
  try { const t = JSON.parse(sessionStorage.getItem("tvt-gtok") || "null"); if (t && t.exp > Date.now()) { gcal.tok = t.tok; gcal.exp = t.exp; } } catch (e) {}
  const lsGet = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
  const gcalConnected = () => !!GCAL_ID && lsGet("tvt-gcal") === "1";
  const calOn = n => n.calMode === "both" || n.calMode === "cal";
  function calWanted(n) { const fo = folders().find(f => f.id === n.folder); return !!(isTasks(fo) && !n.done && taskDay(n) && calOn(n)); }
  const calPendingCount = () => Object.values(state.notes || {}).filter(n => n.calPending).length + (state.settings.calTrash || []).length;
  function gisLoad() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    if (gcal.loading) return gcal.loading;
    gcal.loading = new Promise((res, rej) => {
      const s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.async = true;
      s.onload = res; s.onerror = () => { gcal.loading = null; s.remove(); rej(new Error("gis")); };
      document.head.appendChild(s);
    });
    return gcal.loading;
  }
  function gcalSettle(err, tok) { const w = gcal.waiters || []; gcal.waiters = null; w.forEach(([res, rej]) => err ? rej(err) : res(tok)); }
  // interactive = jen po klepnutí (Google otevře okno pro přihlášení); jinak jen použije platný token
  function gcalToken(interactive) {
    if (gcal.tok && gcal.exp > Date.now() + 60000) return Promise.resolve(gcal.tok);
    if (!interactive || !GCAL_ID) return Promise.reject(new Error("notoken"));
    if (gcal.waiters) return new Promise((res, rej) => gcal.waiters.push([res, rej]));
    const p = new Promise((res, rej) => { gcal.waiters = [[res, rej]]; });
    const go = () => {
      if (!gcal.client) gcal.client = google.accounts.oauth2.initTokenClient({
        client_id: GCAL_ID, scope: GCAL_SCOPE, login_hint: state.userEmail || undefined,
        callback: r => {
          if (!r || r.error || !google.accounts.oauth2.hasGrantedAllScopes(r, GCAL_SCOPE)) return gcalSettle(new Error((r && r.error) || "scope"));
          gcal.tok = r.access_token; gcal.exp = Date.now() + (Number(r.expires_in) || 3600) * 1000;
          try { sessionStorage.setItem("tvt-gtok", JSON.stringify({ tok: gcal.tok, exp: gcal.exp })); localStorage.setItem("tvt-gcal", "1"); } catch (e) {}
          gcalSettle(null, gcal.tok);
        },
        error_callback: e => gcalSettle(new Error((e && e.type) || "popup"))
      });
      gcal.client.requestAccessToken({ prompt: gcalConnected() ? "" : "consent" });
    };
    if (window.google && google.accounts && google.accounts.oauth2) go(); else gisLoad().then(go, () => gcalSettle(new Error("gis")));
    return p;
  }
  function gcalDisconnect() {
    try { if (gcal.tok && window.google && google.accounts) google.accounts.oauth2.revoke(gcal.tok, () => {}); } catch (e) {}
    gcal.tok = null; gcal.exp = 0;
    try { sessionStorage.removeItem("tvt-gtok"); localStorage.removeItem("tvt-gcal"); } catch (e) {}
    calCacheClear();
  }
  async function gapi(method, path, body) {
    const tok = await gcalToken(false);
    const r = await fetch(GCAL_API + path, { method, headers: body ? { Authorization: "Bearer " + tok, "Content-Type": "application/json" } : { Authorization: "Bearer " + tok }, body: body ? JSON.stringify(body) : undefined });
    if (r.status === 401) { gcal.tok = null; gcal.exp = 0; try { sessionStorage.removeItem("tvt-gtok"); } catch (e) {} }
    if (method === "DELETE" && (r.ok || r.status === 404 || r.status === 410)) { calCacheDel(decodeURIComponent(path.slice(1))); return null; }
    if (!r.ok) throw Object.assign(new Error("HTTP " + r.status), { status: r.status });
    const out = r.status === 204 ? null : await r.json();
    if (method !== "GET") calCachePut(out);
    return out;
  }
  // upd = úprava existující události (nepoužitá pole času se musí u Googlu vynulovat)
  function calEvent(n, upd) {
    const tz = (Intl.DateTimeFormat().resolvedOptions().timeZone) || "Europe/Prague", loc = d => toKey(d) + "T" + pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":00";
    const base = { summary: n.text.split("\n")[0].slice(0, 100), description: n.text + "\n\n– z appky Ty vs. Ty", status: "confirmed", extendedProperties: { private: { tvt: n.id } } };
    if (!n.remindAt) return { ...base, start: upd ? { date: n.day, dateTime: null, timeZone: null } : { date: n.day }, end: upd ? { date: addDays(n.day, 1), dateTime: null, timeZone: null } : { date: addDays(n.day, 1) }, reminders: { useDefault: false } };
    const st = new Date(n.remindAt), en = new Date(st.getTime() + 30 * 60000), x = upd ? { date: null } : {};
    return { ...base, start: { dateTime: loc(st), timeZone: tz, ...x }, end: { dateTime: loc(en), timeZone: tz, ...x }, reminders: { useDefault: false, overrides: [{ method: "popup", minutes: 0 }] } };
  }
  function notePatch(id, upd) { if (!state.notes[id]) return Promise.resolve(); state.notes[id] = { ...state.notes[id], ...upd }; return store.saveNote({ id, ...upd }); }
  // dorovná událost v kalendáři podle stavu úkolu: vytvořit / upravit / smazat
  async function calDo(id) {
    const n = state.notes[id]; if (!n) return;
    const ev = n.calEventId;
    if (calWanted(n)) {
      let res = null;
      if (ev) { try { res = await gapi("PATCH", "/" + encodeURIComponent(ev), calEvent(n, true)); } catch (e) { if (e.status !== 404 && e.status !== 410) throw e; } }
      if (!res) res = await gapi("POST", "", calEvent(n));
      if (state.notes[id]) await notePatch(id, { calEventId: res.id, calPending: false });
      else await gapi("DELETE", "/" + encodeURIComponent(res.id)); // úkol mezitím smazaný
    } else if (ev) {
      await gapi("DELETE", "/" + encodeURIComponent(ev));
      await notePatch(id, { calEventId: null, calPending: false });
    } else if (n.calPending) await notePatch(id, { calPending: false });
  }
  const calChain = {}, calSyncing = new Set();
  function calFail(id, e) {
    const m = String((e && e.message) || "");
    if (state.notes[id] && !state.notes[id].calPending) notePatch(id, { calPending: true }).catch(() => {});
    showSave(/popup|access_denied|closed/.test(m) ? "Přihlášení ke Google zrušené – úkol je uložený, do kalendáře ho pošleš tlačítkem Synchronizovat"
      : "Kalendář teď nešel upravit – úkol je uložený, zkusím to znovu");
    if (state.view === "notes") renderNotes();
  }
  function calSync(id, interactive = true) {
    const n = state.notes[id]; if (!n || !GCAL_ID) return Promise.resolve();
    if (!n.calEventId && !calWanted(n)) return n.calPending ? notePatch(id, { calPending: false }) : Promise.resolve();
    const tp = gcalToken(interactive); tp.catch(() => {}); // okno Google se musí otevřít hned po klepnutí
    calSyncing.add(id);
    const run = calChain[id] = (calChain[id] || Promise.resolve()).catch(() => {}).then(() => tp).then(() => calDo(id))
      .finally(() => { if (calChain[id] === run || !run) calSyncing.delete(id); })
      .then(() => { if (state.view === "notes") renderNotes(); }, e => { if (interactive) calFail(id, e); });
    return calChain[id];
  }
  function calDeleteEvent(ev) {
    calCacheDel(ev); // z kalendáře v appce zmizí hned
    const tp = gcalToken(true); tp.catch(() => {});
    tp.then(() => gapi("DELETE", "/" + encodeURIComponent(ev))).catch(() => saveSettingsPatch({ calTrash: (state.settings.calTrash || []).concat(ev) }));
  }
  function calRetry(interactive) {
    if (!GCAL_ID || !state.notesLoaded || !state.settingsLoaded) return;
    const ids = Object.keys(state.notes).filter(id => state.notes[id].calPending), trash = (state.settings.calTrash || []).slice();
    if (!ids.length && !trash.length) return;
    if (!interactive && !(gcal.tok && gcal.exp > Date.now() + 60000)) return;
    const tp = gcalToken(interactive); tp.catch(() => {});
    tp.then(async () => {
      let fails = 0;
      for (const id of ids) { try { await calDo(id); } catch (e) { fails++; } }
      const done = [];
      for (const ev of trash) { try { await gapi("DELETE", "/" + encodeURIComponent(ev)); done.push(ev); } catch (e) { fails++; } }
      if (done.length) saveSettingsPatch({ calTrash: (state.settings.calTrash || []).filter(x => !done.includes(x)) });
      if (interactive) showSave(fails ? "Část se nepovedla (" + fails + ") – zkus to za chvíli" : "Kalendář synchronizován ✓");
      if (state.view === "notes") renderNotes();
    }).catch(e => { if (interactive) showSave("Synchronizace se nepovedla: " + ((e && e.message) || "") + " – zkus to za chvíli"); });
  }
  function downloadIcs(n) {
    const st = new Date(n.remindAt), en = new Date(st.getTime() + 30 * 60000), t = s2 => String(s2).replace(/[\;,]/g, m => "\\" + m).replace(/\n/g, "\\n");
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//TyvsTy//CZ", "BEGIN:VEVENT", "UID:" + n.id + "@tyvsty", "DTSTAMP:" + icsDate(new Date()), "DTSTART:" + icsDate(st), "DTEND:" + icsDate(en),
      "SUMMARY:" + t(n.text.split("\n")[0].slice(0, 100)), "DESCRIPTION:" + t(n.text), "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:" + t(n.text.split("\n")[0].slice(0, 100)), "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar" })), a = document.createElement("a");
    a.href = url; a.download = "ukol.ics"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
  const taskFolderIds = () => folders().filter(isTasks).map(f => f.id);
  const openTasks = () => Object.entries(state.notes || {}).map(([id, n]) => ({ id, ...n })).filter(n => taskFolderIds().includes(n.folder) && !n.done);
  let remindQueue = [];
  function checkReminders() {
    if (!state.notesLoaded) return;
    const now = new Date();
    openTasks().filter(n => n.remindAt && !n.reminded && n.calMode !== "cal" && new Date(n.remindAt) <= now).forEach(n => {
      state.notes[n.id] = { ...state.notes[n.id], reminded: true };
      store.saveNote({ id: n.id, reminded: true }).catch(() => {});
      if (!remindQueue.some(x => x.id === n.id)) remindQueue.push(n);
      if ("Notification" in window && Notification.permission === "granted" && navigator.serviceWorker && navigator.serviceWorker.controller) {
        navigator.serviceWorker.ready.then(r => r.showNotification("Připomínka · Ty vs. Ty", { body: n.text.slice(0, 140), icon: "icons/icon-192.png", tag: "tvt-" + n.id })).catch(() => {});
      }
    });
    showRemindToast();
    if (state.view === "today") renderTaskBanner();
  }
  function showRemindToast() {
    const n = remindQueue[0]; $("remindToast").hidden = !n; if (!n) return;
    $("rtTitle").textContent = (new Date() - new Date(n.remindAt) > 15 * 60000 ? "Zmeškaná připomínka · " : "Připomínka · ") + fmtRemind(n.remindAt);
    $("rtText").textContent = n.text;
  }
  function renderTaskBanner() {
    const tk = todayKey(), now = new Date(); calCacheRead();
    const tasks = openTasks().filter(n => taskDay(n) && taskDay(n) <= tk).map(n => ({ s: n.remindAt || taskDay(n), h: `<li data-id="${esc(n.id)}"><button type="button" class="tchk" data-act="toggle" aria-label="Označit jako splněné"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg></button><span>${esc(n.text.split("\n")[0])}</span><small${taskDay(n) < tk || n.remindAt && new Date(n.remindAt) <= now ? ' class="late"' : ""}>${n.remindAt ? fmtRemind(n.remindAt) : taskDay(n) === tk ? "dnes" : fmtShort(taskDay(n))}</small></li>` }));
    const evs = calLoadedDay(tk) ? calEvents(tk).map(e => ({ s: e.all || evFirst(e) < tk ? tk : localDT(new Date(e.s)), h: `<li class="evt${!e.all && new Date(e.e) <= now ? " past" : ""}"><i class="cdot" aria-hidden="true"></i><span>${esc(e.t)}</span><small>${e.all || evFirst(e) < tk && evLast(e) > tk ? "celý den" : evFirst(e) < tk ? "do " + hm(new Date(e.e)) : hm(new Date(e.s)) + (evLast(e) > tk ? "" : "–" + hm(new Date(e.e)))}</small></li>` })) : [];
    const list = tasks.concat(evs).sort((a, b) => a.s.localeCompare(b.s));
    $("taskCard").hidden = !list.length || state.key !== tk;
    $("taskList").innerHTML = list.map(x => x.h).join("");
  }
  function bindTasks() {
    $("rtDone").onclick = () => { const n = remindQueue.shift(); if (n) setTaskDone(n.id, true); showRemindToast(); };
    $("rtLater").onclick = () => { const n = remindQueue.shift(); if (n) { const d = new Date(Date.now() + 10 * 60000), v = toKey(d) + "T" + pad2(d.getHours()) + ":" + pad2(d.getMinutes()); state.notes[n.id] = { ...state.notes[n.id], remindAt: v, reminded: false }; trackSave(store.saveNote({ id: n.id, remindAt: v, reminded: false })).then(() => showSave("Připomenu za 10 minut")); calSync(n.id); } showRemindToast(); };
    $("rtClose").onclick = () => { remindQueue.shift(); showRemindToast(); };
    $("taskList").addEventListener("click", e => { const b = e.target.closest("button[data-act=toggle]"); if (b) { setTaskDone(b.closest("li").dataset.id, true); return; } const li = e.target.closest("li"); if (li) { if (li.dataset.id) openTask(li.dataset.id); else openCal(todayKey()); } });
    $("taskOpen").onclick = () => openCal(todayKey());
    setInterval(checkReminders, 20000);
    document.addEventListener("visibilitychange", () => { if (document.hidden) return; checkReminders(); if (Date.now() - gcal.lastAuto > 60000) { gcal.lastAuto = Date.now(); calRetry(false); calAuto(); } });
  }

  // ---------- KALENDÁŘ v Poznámkách: měsíc z hlavního Google kalendáře + úkoly z appky ----------
  // události jsou jen v telefonu (localStorage tvt-gcalcache), nikdy ve Firestore; uzamčené na přihlášeného uživatele appky
  const CAL_FROM = 7, CAL_TO = 22; // volno přes den se hledá mezi 7:00 a 22:00
  // day = první den seznamu, edit = klíč otevřeného řádku („t:id@kde“ / „e:id@den“)
  const calUI = { view: null, month: null, day: null, edit: null, del: null, busy: false, msg: "", loading: {}, sec: {} };
  const tkUI = { day: undefined, pick: false };
  const calData = { ev: {}, months: {}, at: 0, wr: 0 }; // wr = počet změn zapsaných do Googlu
  const MONTHS_CS = ["leden", "únor", "březen", "duben", "květen", "červen", "červenec", "srpen", "září", "říjen", "listopad", "prosinec"];
  const calOwner = () => state.userEmail || "demo";
  function calCacheRead() {
    if (calData.owner === calOwner()) return;
    calData.owner = calOwner(); calData.ev = {}; calData.months = {}; calData.at = 0;
    try { const c = JSON.parse(localStorage.getItem("tvt-gcalcache") || "null"); if (c && c.owner === calOwner()) { calData.ev = c.ev || {}; calData.months = c.months || {}; calData.at = c.at || 0; } } catch (e) {}
  }
  function calCacheWrite() {
    const lo = addDays(todayKey(), -200), hi = addDays(todayKey(), 400); // starší a hodně vzdálené nedržet
    Object.keys(calData.months).forEach(ym => { if (ym + "-28" < lo || ym + "-01" > hi) delete calData.months[ym]; });
    Object.keys(calData.ev).forEach(id => { const e = calData.ev[id]; if (evLast(e) < lo || evFirst(e) > hi) delete calData.ev[id]; });
    try { localStorage.setItem("tvt-gcalcache", JSON.stringify({ owner: calData.owner, ev: calData.ev, months: calData.months, at: calData.at })); } catch (e) {}
  }
  function calCacheClear() { calData.ev = {}; calData.months = {}; calData.at = 0; try { localStorage.removeItem("tvt-gcalcache"); } catch (e) {} }
  // z odpovědi Googlu jen to, co kalendář potřebuje
  function evSlim(e) {
    const p = (e.extendedProperties || {}).private || {}, me = (e.attendees || []).find(a => a.self);
    return { id: e.id, t: e.summary || "(bez názvu)", l: e.location || "", s: e.start.date || e.start.dateTime, e: (e.end && (e.end.date || e.end.dateTime)) || e.start.date || e.start.dateTime, all: !!e.start.date,
      rec: !!e.recurringEventId, link: /^https:\/\/(www|calendar)\.google\.com\//.test(e.htmlLink || "") ? e.htmlLink : "", tvt: p.tvt || null,
      type: e.eventType || "default", guests: (e.attendees || []).some(a => !a.self), mine: !e.organizer || e.organizer.self !== false, no: !!me && me.responseStatus === "declined" };
  }
  const evFirst = e => e.all ? e.s : toKey(new Date(e.s));
  // poslední den události; konec celodenní je u Googlu „den po“, konec přesně o půlnoci ještě nepatří do dalšího dne
  const evLast = e => { if (e.all) { const x = addDays(e.e, -1); return x < e.s ? e.s : x; } const a = new Date(e.s), b = new Date(e.e); return toKey(b > a ? new Date(b.getTime() - 1) : a); };
  const evOnDay = (e, k) => evFirst(e) <= k && k <= evLast(e);
  const evEditable = e => e.mine && !e.guests && e.type === "default";
  function calCachePut(res) { if (!res || !res.id || !res.start) return; calData.wr++; calCacheRead(); if (res.status === "cancelled") delete calData.ev[res.id]; else calData.ev[res.id] = evSlim(res); calCacheWrite(); }
  function calCacheDel(id) { calData.wr++; calCacheRead(); if (calData.ev[id]) { delete calData.ev[id]; calCacheWrite(); } }
  const hm = d => d.getHours() + ":" + pad2(d.getMinutes());
  const localDT = d => toKey(d) + "T" + pad2(d.getHours()) + ":" + pad2(d.getMinutes());
  const shiftMonth = (ym, n) => { const [y, m] = ym.split("-").map(Number), d = new Date(y, m - 1 + n, 1); return d.getFullYear() + "-" + pad2(d.getMonth() + 1); };
  function monthGrid(ym) {
    const [y, m] = ym.split("-").map(Number), first = ym + "-01", last = toKey(new Date(y, m, 0)), out = [];
    for (let k = mondayOf(first), end = addDays(mondayOf(last), 6); k <= end; k = addDays(k, 1)) out.push(k);
    return out;
  }
  // den je „načtený“, když leží v mřížce měsíce, který už z Googlu přišel – jinak se o volnu nic netvrdí
  const calLoadedDay = k => { const ym = k.slice(0, 7); return [ym, shiftMonth(ym, -1), shiftMonth(ym, 1)].some(m => calData.months[m] && monthGrid(m).includes(k)); };
  const calTasks = k => { const ids = taskFolderIds(); return Object.entries(state.notes || {}).map(([id, n]) => ({ id, ...n })).filter(n => ids.includes(n.folder) && taskDay(n) === k).sort((a, b) => (a.remindAt || "").localeCompare(b.remindAt || "") || (a.createdAt || 0) - (b.createdAt || 0)); };
  // úkol poslaný do Googlu se ukáže jednou (jako úkol); když ho v Googlu někdo posunul, ukáže se i událost
  function linkedTask(e) { if (!e.tvt || !state.notes[e.tvt] || !taskFolderIds().includes(state.notes[e.tvt].folder)) return null; return { id: e.tvt, ...state.notes[e.tvt] }; }
  const sameAsTask = e => { const n = linkedTask(e); return !!n && (n.remindAt ? !e.all && localDT(new Date(e.s)) === n.remindAt.slice(0, 16) : e.all && e.s === n.day && evLast(e) === n.day); };
  const calEvents = k => Object.values(calData.ev).filter(e => !e.no && evOnDay(e, k) && !sameAsTask(e) && !(e.tvt && (calSyncing.has(e.tvt) || (linkedTask(e) || {}).calPending)) && !(state.settings.calTrash || []).includes(e.id)).sort((a, b) => (b.all - a.all) || a.s.localeCompare(b.s) || a.t.localeCompare(b.t, "cs"));
  const evBlocks = e => e.type !== "birthday" && e.type !== "workingLocation"; // narozeniny a místo práce den nezabírají
  // zabrané úseky dne v minutách, sloučené (překryvy se nepočítají dvakrát)
  function busySpans(k) {
    const t0 = parseKey(k).getTime(), t1 = parseKey(addDays(k, 1)).getTime(), out = [];
    calEvents(k).filter(e => !e.all && evBlocks(e)).map(e => [Math.max(t0, +new Date(e.s)), Math.min(t1, +new Date(e.e))]).filter(x => x[1] > x[0]).sort((a, b) => a[0] - b[0])
      .forEach(x => { const l = out[out.length - 1]; if (l && x[0] <= l[1]) l[1] = Math.max(l[1], x[1]); else out.push(x); });
    return out;
  }
  function dayInfo(k) {
    const evs = calEvents(k).filter(evBlocks), tasks = calTasks(k).filter(n => !n.done), min = Math.round(busySpans(k).reduce((a, x) => a + x[1] - x[0], 0) / 60000);
    const n = evs.length + tasks.length, lvl = !n ? 0 : n >= 5 || min >= 360 ? 3 : n >= 3 || min >= 180 ? 2 : 1;
    return { n, evs: evs.length, tasks: tasks.length, min, lvl, known: calLoadedDay(k) };
  }
  // volná okna (≥ 30 min) mezi 7:00 a 22:00; u dneška od teď
  function freeSpans(k) {
    const d = parseKey(k), a = new Date(d), b = new Date(d); a.setHours(CAL_FROM, 0, 0, 0); b.setHours(CAL_TO, 0, 0, 0);
    let t = +a; if (k === todayKey()) t = Math.max(t, Math.ceil(Date.now() / 300000) * 300000);
    const out = [], add = (x, y) => { if (y - x >= 30 * 60000) out.push([x, y]); };
    busySpans(k).forEach(x => { add(t, Math.min(x[0], +b)); t = Math.max(t, x[1]); }); add(t, +b);
    return out;
  }
  const calMin = m => m >= 60 ? Math.floor(m / 60) + " h" + (m % 60 ? " " + m % 60 + " min" : "") : m + " min";
  const veci = n => n + (n === 1 ? " věc" : n >= 2 && n <= 4 ? " věci" : " věcí");
  function calErr(e) {
    const m = String((e && e.message) || "");
    if (!navigator.onLine || /Failed to fetch|NetworkError|gis/i.test(m)) return "Chybí internet. Vidíš naposledy načtené události.";
    if (/popup|access_denied|closed/.test(m)) return "Přihlášení ke Googlu se nedokončilo.";
    if (/scope/.test(m)) return "Google nepovolil přístup ke kalendáři. Při přihlášení nech zaškrtnuté povolení kalendáře.";
    if (e && e.status === 401 || /notoken/.test(m)) return "Přihlášení ke Googlu vypršelo. Klepni na Obnovit.";
    if (e && e.status === 403) return "Tohle Google nepovolil.";
    if (e && (e.status === 404 || e.status === 410)) return "Událost už v Googlu není. Klepni na Obnovit.";
    return "Nepovedlo se: " + m;
  }
  // načte mřížku měsíce; interactive = po klepnutí smí Google otevřít okno
  function calLoad(ym, interactive) {
    if (!GCAL_ID || calUI.loading[ym]) return Promise.resolve();
    const tp = gcalToken(interactive); tp.catch(() => {});
    calUI.loading[ym] = true; if (interactive) calUI.msg = "";
    const grid = monthGrid(ym), from = grid[0], to = addDays(grid[grid.length - 1], 1), got = {}, owner = calOwner(); let again = false;
    return tp.then(async () => {
      let page = ""; const wr = calData.wr;
      do {
        const q = "?singleEvents=true&orderBy=startTime&maxResults=2500&timeMin=" + encodeURIComponent(parseKey(from).toISOString()) + "&timeMax=" + encodeURIComponent(parseKey(to).toISOString()) + (page ? "&pageToken=" + encodeURIComponent(page) : "");
        const r = await gapi("GET", q);
        (r.items || []).forEach(e => { if (e.status !== "cancelled" && e.start && (e.start.date || e.start.dateTime)) got[e.id] = evSlim(e); });
        page = r.nextPageToken || "";
      } while (page);
      if (owner !== calOwner()) return;
      if (wr !== calData.wr || calSyncing.size) { again = true; return; }
      calCacheRead();
      Object.keys(calData.ev).forEach(id => { const e = calData.ev[id]; if (evFirst(e) < to && evLast(e) >= from) delete calData.ev[id]; });
      Object.assign(calData.ev, got); calData.months[ym] = calData.at = Date.now(); calUI.msg = ""; calCacheWrite();
    }).catch(e => { if (interactive || !/notoken/.test(String(e && e.message))) calUI.msg = calErr(e); })
      .then(() => { delete calUI.loading[ym]; if (!again) calUI.tries = 0; else if ((calUI.tries = (calUI.tries || 0) + 1) <= 5) setTimeout(() => { if (calTokOk()) calLoad(ym, false); }, 800); if (state.view === "notes" && calOpen()) renderCal(); else if (state.view === "today") renderTaskBanner(); });
  }
  const calOpen = () => notesMode() === "cal";
  // měsíce potřebné pro to, co je vidět: mřížka + 7 dní seznamu
  const calNeeded = () => { const d = calUI.day || todayKey(), a = [calUI.month || d.slice(0, 7), d.slice(0, 7)]; const end = addDays(mondayOf(d), 13); if (!monthGrid(a[1]).includes(end)) a.push(end.slice(0, 7)); return [...new Set(a)]; };
  const calTokOk = () => !!gcal.tok && gcal.exp > Date.now() + 60000;
  function calAuto() { if (calTokOk()) calNeeded().forEach(ym => { if (Date.now() - (calData.months[ym] || 0) > 120000) calLoad(ym, false); }); }
  function calGo(k) { calUI.day = k; calUI.month = k.slice(0, 7); calUI.edit = calUI.del = null; calUI.msg = ""; if (!$("tkText").value.trim()) { tkUI.day = k >= todayKey() ? k : todayKey(); tkUI.pick = false; } renderCal(true); calAuto(); }
  function openCal(k) { setNotesMode("cal"); calUI.day = k; calUI.month = k.slice(0, 7); calUI.edit = calUI.del = null; if (state.view === "notes") { renderNotes(); calAuto(); } else show("notes"); }
  // otevře úkol k úpravě tam, kde v kalendáři leží
  function openTask(id) {
    const n = state.notes[id]; if (!n) return;
    const tk = todayKey(), d = taskDay(n), at = n.done ? "done" : !d ? "none" : d < tk ? "late" : d;
    openCal(at === d ? d : tk); if (at === "done" || at === "none") calUI.sec[at] = true;
    calUI.edit = "t:" + id + "@" + at; renderCal(true); if ($("evForm")) $("evForm").scrollIntoView({ block: "center" });
  }
  // ---------- nový úkol ----------
  function taskFolder() { const ids = taskFolderIds(); return ids.includes(lsGet("tvt-taskfolder")) ? lsGet("tvt-taskfolder") : ids[0]; }
  function tkOpen(on) { $("tkForm").classList.toggle("open", on); if (on) { if (GCAL_ID) gisLoad().catch(() => {}); } else { $("tkText").value = ""; $("tkTime").value = ""; $("tkMsg").textContent = ""; tkUI.pick = false; } renderTk(); }
  function renderTk() {
    const tk = todayKey(), tm = addDays(tk, 1); if (tkUI.day === undefined) tkUI.day = tk;
    const d = tkUI.day, chip = (v, t, on) => `<button type="button" class="fchip${on ? " on" : ""}" data-tk="${v}" aria-pressed="${on}">${t}</button>`, other = d && d !== tk && d !== tm;
    $("tkDays").innerHTML = chip(tk, "Dnes", d === tk) + chip(tm, "Zítra", d === tm) + (other ? chip(d, DAYS_SHORT[parseKey(d).getDay()] + " " + fmtShort(d), true) : "") + chip("pick", "Vybrat den", false) + chip("none", "Bez termínu", d === null);
    $("tkDate").hidden = !tkUI.pick; $("tkTimeWrap").hidden = d === null; $("tkGWrap").hidden = !GCAL_ID || d === null;
    const ids = taskFolderIds(); $("tkFolder").hidden = ids.length < 2;
    $("tkFolder").innerHTML = ids.map(id => `<option value="${esc(id)}"${id === taskFolder() ? " selected" : ""}>${esc(folders().find(f => f.id === id).name)}</option>`).join("");
    $("tkHint").textContent = d === null ? "Najdeš ho dole v části Bez termínu." : ($("tkTime").value ? "V čas přijde připomínka." : "Bez času nepřijde připomínka, úkol jen uvidíš v ten den.") + (GCAL_ID && $("tkG").checked && !gcalConnected() ? " Poprvé tě Google požádá o přihlášení." : "");
  }
  // uloží nový nebo upravený úkol; vrací text chyby, nebo null
  function saveTask(id, v) {
    const text = v.text.trim(); if (!text) return "Napiš, co máš udělat.";
    if (v.time && !v.day) return "K času vyber den.";
    if (v.g && !v.day) return "Do Googlu jde jen úkol, který má den.";
    const now = Date.now(), old = (id && state.notes[id]) || {}, remindAt = v.day && v.time ? v.day + "T" + v.time : null;
    const n = { id: id || "n" + now.toString(36) + Math.random().toString(36).slice(2, 6), text, folder: v.folder, remindAt, day: v.day && !v.time ? v.day : null, calMode: v.g ? (old.calMode === "cal" ? "cal" : "both") : "app", updatedAt: now };
    if (!id) n.createdAt = now;
    if (remindAt !== (old.remindAt || null)) n.reminded = false;
    state.notes[n.id] = { ...old, ...n };
    trackSave(store.saveNote(n)).then(() => showSave("Úkol uložen ✓")).catch(e => showSave("Neuloženo: " + (e.code || e.message)));
    calSync(n.id); checkReminders();
    return null;
  }
  function addTask() {
    let folder = taskFolder();
    if (!$("tkFolder").hidden && $("tkFolder").value) folder = $("tkFolder").value;
    if (!$("tkText").value.trim()) { $("tkText").focus(); return; }
    if (!folder) { folder = "ukoly"; saveSettingsPatch({ noteFolders: folders().concat({ id: folder, name: "Úkoly", tasks: true }) }); }
    const d = tkUI.day, g = !$("tkGWrap").hidden && $("tkG").checked, err = saveTask(null, { text: $("tkText").value, day: d, time: d ? $("tkTime").value : "", g, folder });
    if (err) { $("tkMsg").textContent = err; return; }
    try { if (!$("tkGWrap").hidden) localStorage.setItem("tvt-calmode", g ? "both" : "app"); localStorage.setItem("tvt-taskfolder", folder); } catch (e) {}
    tkOpen(false); $("tkText").blur();
    if (!d) calUI.sec.none = true; else if (d < calUI.day || d > addDays(calUI.day, 6)) { calUI.day = d; calUI.month = d.slice(0, 7); }
    renderCal(true);
  }
  function taskDelete(id) { const n = state.notes[id]; if (!n) return; if (n.calEventId) calDeleteEvent(n.calEventId); delete state.notes[id]; trackSave(store.deleteNote(id)).then(() => showSave("Smazáno")); }
  // ---------- týden / měsíc ----------
  function renderCal(force) {
    calCacheRead();
    const tk = todayKey();
    if (!calUI.view) { calUI.view = lsGet("tvt-calview") === "month" ? "month" : "week"; $("tkG").checked = lsGet("tvt-calmode") === "both" || lsGet("tvt-calmode") === "cal"; }
    if (!calUI.day || calUI.tk && calUI.tk !== tk && !calUI.edit) { calUI.day = tk; calUI.month = tk.slice(0, 7); tkUI.day = tk; }
    calUI.tk = tk;
    const week = calUI.view === "week", ym = calUI.month, [y, m] = ym.split("-").map(Number), mon = mondayOf(calUI.day), grid = week ? Array.from({ length: 14 }, (x, i) => addDays(mon, i)) : monthGrid(ym);
    const need = calNeeded(), at = Math.min(...need.map(x => calData.months[x] || 0)), ld = need.some(x => calUI.loading[x]);
    $("calTitle").textContent = week ? fmtShort(mon) + " – " + fmtShort(addDays(mon, 13)) : MONTHS_CS[m - 1] + " " + y;
    $("calPrev").setAttribute("aria-label", week ? "Předchozí týden" : "Předchozí měsíc"); $("calNext").setAttribute("aria-label", week ? "Další týden" : "Další měsíc");
    $("calViewBtn").textContent = week ? "Celý měsíc" : "Jen 2 týdny"; $("calToday").hidden = calUI.day === tk && ym === tk.slice(0, 7);
    $("calRefresh").textContent = ld ? "Načítám…" : gcalConnected() || calData.at ? "Obnovit" : "Připojit Google Kalendář";
    $("calRefresh").disabled = ld; $("calRefresh").hidden = !GCAL_ID;
    $("calInfo").textContent = calUI.msg || (!GCAL_ID ? "Google Kalendář tady není nastavený, vidíš jen úkoly." : at ? "Google načtený " + (toKey(new Date(at)) === tk ? "dnes" : fmtShort(toKey(new Date(at)))) + " v " + hm(new Date(at)) : ld ? "" : "Google není načtený, vidíš jen úkoly.");
    $("calInfo").classList.toggle("warn", !!calUI.msg);
    const pend = calPendingCount(); $("calRetry").hidden = !pend; $("calRetry").textContent = "Synchronizovat kalendář (" + pend + ")";
    $("gcalOff").hidden = !gcalConnected(); $("notifBtn").hidden = !("Notification" in window && Notification.permission === "default");
    const ahead = grid.filter(k => (week || k.slice(0, 7) === ym) && k >= tk), inf = {}; grid.forEach(k => { inf[k] = dayInfo(k); });
    const free = ahead.filter(k => inf[k].known && !inf[k].n), full = ahead.filter(k => inf[k].lvl === 3);
    $("calSum").hidden = week || !ahead.length || !ahead.every(k => inf[k].known);
    if (!$("calSum").hidden) $("calSum").innerHTML = `<div class="calsum-h"><b>${free.length ? "Volno máš " + free.length + " " + dni(free.length) : "Žádný úplně volný den"}</b><small>${ym === tk.slice(0, 7) ? "do konce měsíce" : "v měsíci"}${full.length ? " · nabité " + full.length + " " + dni(full.length) : ""}</small></div>`
      + (free.length ? `<div class="calfree">${free.slice(0, 8).map(k => `<button type="button" data-cd="${k}">${DAYS_SHORT[parseKey(k).getDay()]} ${parseKey(k).getDate()}.</button>`).join("")}${free.length > 8 ? `<span>+ ${free.length - 8}</span>` : ""}</div>` : "");
    $("calGrid").innerHTML = ["Po", "Út", "St", "Čt", "Pá", "So", "Ne"].map(d => `<span class="cdow">${d}</span>`).join("") + grid.map(k => {
      const i = inf[k], past = k < tk, txt = i.n ? i.n + "×" + (i.min >= 30 ? " " + Math.max(1, Math.round(i.min / 60)) + "h" : "") : i.known && !past ? "volno" : "";
      const lbl = fmtDate(k) + ": " + (i.n ? veci(i.n) + (i.min ? ", zabráno " + calMin(i.min) : "") : i.known ? "volno" : "nenačteno");
      return `<button type="button" class="cday l${i.lvl}${!week && k.slice(0, 7) !== ym ? " out" : ""}${past ? " past" : ""}${k === tk ? " now" : ""}${k === calUI.day ? " on" : ""}${!i.n && i.known && !past ? " free" : ""}" data-cd="${k}" aria-label="${esc(lbl)}" aria-pressed="${k === calUI.day}"><b>${parseKey(k).getDate()}</b><small>${txt}</small><i aria-hidden="true">${"<u></u>".repeat(i.lvl)}</i></button>`;
    }).join("");
    $("calLeg").hidden = week;
    renderTk();
    if (!force && calUI.edit && $("evForm")) return; // rozepsanou úpravu nepřekreslovat
    renderAgenda();
  }
  // ---------- seznam podle dnů ----------
  const CHK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
  function taskRow(n, at) {
    const key = "t:" + n.id + "@" + at, open = calUI.edit === key, tk = todayKey(), d = taskDay(n), late = !n.done && (d && d < tk || n.remindAt && new Date(n.remindAt) <= new Date());
    const when = at === "late" || at === "done" ? (d ? fmtShort(d) : "") : n.remindAt ? hm(new Date(n.remindAt)) : "";
    const sub = [n.text.includes("\n") && n.text.split("\n").slice(1).join(" ").slice(0, 80), at === "late" && n.remindAt && hm(new Date(n.remindAt)), n.done && "splněno", !n.done && n.calPending ? "Google: čeká" : !n.done && n.calEventId && "i v Googlu"].filter(Boolean).join(" · ");
    return `<li class="cev ctodo${n.done ? " done" : ""}${late ? " late" : ""}" data-key="${esc(key)}"><div class="crow"><span class="cwhen">${when}</span><button type="button" class="tchk" data-cdone="${esc(n.id)}" aria-label="${n.done ? "Označit jako nesplněné" : "Označit jako splněné"}" aria-pressed="${!!n.done}">${CHK}</button><button type="button" class="cwhat" data-ce="open" aria-expanded="${open}"><b>${esc(n.text.split("\n")[0])}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</button></div>${open ? taskForm(n) : ""}</li>`;
  }
  function taskForm(n) {
    const d = taskDay(n), tk = todayKey();
    return `<div class="evform" id="evForm"><div class="field"><label for="tfT">Úkol</label><textarea id="tfT" rows="2">${esc(n.text)}</textarea></div>
      <div class="evtimes two"><div class="field"><label for="tfD">Den</label><input id="tfD" type="date" value="${d || ""}"></div><div class="field"><label for="tfH">Čas</label><input id="tfH" type="time" value="${n.remindAt ? n.remindAt.slice(11, 16) : ""}"></div></div>
      ${GCAL_ID ? `<label class="switch"><input type="checkbox" id="tfG"${calOn(n) ? " checked" : ""}><span>I v Google Kalendáři</span></label>` : ""}
      <div class="field"><label for="tfF">Složka</label><select id="tfF">${folders().map(f => `<option value="${esc(f.id)}"${f.id === n.folder ? " selected" : ""}>${esc(f.name)}${isTasks(f) ? "" : " (poznámka)"}</option>`).join("")}</select></div>
      <div class="exbtns"><button type="button" class="btn sm" data-ce="tsave">Uložit</button>${n.done ? "" : `<button type="button" class="btn ghost sm" data-ce="tnext">${!d || d <= tk ? "Na zítra" : "O den dál"}</button>`}<button type="button" class="btn ghost sm" data-ce="close">Zavřít</button><button type="button" class="btn ghost sm" data-ce="tdel">Smazat</button>${n.remindAt && !n.done && !calOn(n) ? `<button type="button" class="linkbtn" data-ce="ics">Do jiného kalendáře</button>` : ""}</div>
      <p class="hint" id="evMsg" role="status"></p></div>`;
  }
  function eventRow(e, k) {
    const key = "e:" + e.id + "@" + k, open = calUI.edit === key, first = evFirst(e), last = evLast(e), multi = first !== last, lt = linkedTask(e);
    const when = e.all ? "celý den" : multi ? (k === first ? "od " + hm(new Date(e.s)) : k === last ? "do " + hm(new Date(e.e)) : "celý den") : hm(new Date(e.s)) + "<br>" + hm(new Date(e.e));
    const sub = [e.l, multi && fmtShort(first) + " – " + fmtShort(last), e.rec && "opakuje se", lt && "úkol z appky, v Googlu má jiný termín"].filter(Boolean).join(" · ");
    const body = !open ? "" : lt ? `<div class="evform"><p class="hint">V appce je ${lt.remindAt ? fmtRemind(lt.remindAt) : lt.day ? fmtShort(lt.day) : "bez termínu"}, v Googlu ${e.all ? fmtShort(e.s) : fmtRemind(e.s)}.</p><div class="exbtns"><button type="button" class="btn sm" data-ce="take">Převzít termín z Googlu</button><button type="button" class="btn ghost sm" data-ce="totask">Upravit úkol</button><button type="button" class="btn ghost sm" data-ce="close">Zavřít</button></div></div>`
      : evEditable(e) ? evForm(e) : `<div class="evform"><p class="hint">${e.guests ? "Událost s hosty" : !e.mine ? "Událost od někoho jiného" : "Zvláštní událost Googlu"}: uprav ji přímo v Googlu.</p><div class="exbtns">${e.link ? `<a class="btn ghost sm" href="${esc(e.link)}" target="_blank" rel="noopener">Otevřít v Googlu</a>` : ""}<button type="button" class="btn ghost sm" data-ce="close">Zavřít</button></div></div>`;
    return `<li class="cev" data-key="${esc(key)}"><div class="crow"><span class="cwhen">${when}</span><i class="cdot" aria-hidden="true"></i><button type="button" class="cwhat" data-ce="open" aria-expanded="${open}"><b>${esc(e.t)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</button></div>${body}</li>`;
  }
  function renderAgenda() {
    const tk = todayKey(), ids = taskFolderIds(), all = Object.entries(state.notes || {}).map(([id, n]) => ({ id, ...n })).filter(n => ids.includes(n.folder));
    let h = "";
    const late = calUI.day === tk ? all.filter(n => !n.done && taskDay(n) && taskDay(n) < tk).sort((a, b) => taskDay(a).localeCompare(taskDay(b))) : [];
    if (late.length) h += `<section class="card agd late"><div class="agh"><b>Po termínu</b><em class="bad">${veci(late.length)}</em></div><ul class="callist">${late.map(n => taskRow(n, "late")).join("")}</ul></section>`;
    for (let i = 0; i < 7; i++) {
      const k = addDays(calUI.day, i), inf = dayInfo(k), wd = DAYS_CS[parseKey(k).getDay()], nm = k === tk ? "Dnes" : k === addDays(tk, 1) ? "Zítra" : wd[0].toUpperCase() + wd.slice(1);
      const rows = calEvents(k).map(e => ({ o: e.all || evFirst(e) < k ? "0" : "2" + localDT(new Date(e.s)), h: eventRow(e, k) })).concat(calTasks(k).filter(n => !late.includes(n)).map(n => ({ o: n.done ? "9" : n.remindAt ? "2" + n.remindAt : "1", h: taskRow(n, k) }))).sort((a, b) => a.o.localeCompare(b.o));
      const fs = k >= tk && inf.known && inf.min ? freeSpans(k) : null;
      const st = inf.n ? `<em class="${["", "", "warn", "bad"][inf.lvl]}">${veci(inf.n)}${inf.min ? " · " + calMin(inf.min) : ""}</em>` : inf.known ? (k < tk ? `<em>nic</em>` : `<em class="good">volno</em>`) : `<em>bez úkolů</em>`;
      h += `<section class="card agd${rows.length ? "" : " empty"}" data-day="${k}"><div class="agh"><b>${nm}</b><span>${k === tk || nm === "Zítra" ? wd + " " : ""}${fmtShort(k)}</span>${st}</div>${fs ? `<p class="calfw">${fs.length ? "<b>Volná okna</b> " + fs.map(x => hm(new Date(x[0])) + "–" + hm(new Date(x[1]))).join(", ") : "<b>Volná okna</b> do " + CAL_TO + ":00 už žádné"}</p>` : ""}${rows.length ? `<ul class="callist">${rows.map(r => r.h).join("")}</ul>` : ""}</section>`;
    }
    const sec = (id, nm, list) => list.length ? `<section class="card agd"><button type="button" class="agsec" data-sec="${id}" aria-expanded="${!!calUI.sec[id]}"><b>${nm}</b><em>${list.length}</em><i aria-hidden="true">›</i></button>${calUI.sec[id] ? `<ul class="callist">${list.map(n => taskRow(n, id)).join("")}</ul>` : ""}</section>` : "";
    h += sec("none", "Bez termínu", all.filter(n => !n.done && !taskDay(n)).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)));
    h += sec("done", "Hotové", all.filter(n => n.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0)).slice(0, 30));
    $("calAgenda").innerHTML = h;
  }
  function evForm(e) {
    const v = e.all ? [e.s, evLast(e)] : [localDT(new Date(e.s)), localDT(new Date(e.e))];
    return `<div class="evform" id="evForm"><div class="field"><label for="evT">Název</label><input id="evT" type="text" maxlength="200" value="${esc(e.t)}"></div>
      <label class="switch"><input type="checkbox" id="evAll"${e.all ? " checked" : ""}><span>Celý den</span></label>
      <div class="evtimes"><div class="field"><label for="evS">Od</label><input id="evS" type="${e.all ? "date" : "datetime-local"}" value="${v[0]}"></div><div class="field"><label for="evE">Do</label><input id="evE" type="${e.all ? "date" : "datetime-local"}" value="${v[1]}"></div></div>
      <div class="field"><label for="evL">Místo</label><input id="evL" type="text" maxlength="200" value="${esc(e.l)}"></div>
      ${e.rec ? `<p class="hint">Opakovaná událost: změna i smazání platí jen pro tenhle den.</p>` : ""}
      <div class="exbtns"><button type="button" class="btn sm" data-ce="save">Uložit do Googlu</button><button type="button" class="btn ghost sm" data-ce="enext">${evFirst(e) <= todayKey() ? "Na zítra" : "O den dál"}</button><button type="button" class="btn ghost sm" data-ce="close">Zavřít</button><button type="button" class="btn ghost sm" data-ce="del">Smazat</button>${e.link ? `<a class="linkbtn" href="${esc(e.link)}" target="_blank" rel="noopener">Otevřít v Googlu</a>` : ""}</div>
      <p class="hint" id="evMsg" role="status"></p></div>`;
  }
  function startNoteEdit(id) {
    const n = state.notes[id]; if (!n) return;
    notesUI.editId = id; $("noteText").value = n.text || ""; renderNotes(); $("noteText").focus(); window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function calSave(e) {
    const t = $("evT").value.trim(), all = $("evAll").checked, s = $("evS").value, en = $("evE").value, l = $("evL").value.trim(), msg = x => { $("evMsg").textContent = x; };
    if (!t) { $("evT").focus(); return; }
    if (!s || !en) { msg("Vyplň od kdy do kdy."); return; }
    if (all ? en < s : en <= s) { msg("Konec musí být po začátku."); return; }
    // jen to, co se změnilo – zbytek události v Googlu zůstane netknutý
    const body = {}, tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Prague";
    if (t !== e.t) body.summary = t;
    if (l !== e.l) body.location = l;
    const was = e.all ? [e.s, evLast(e)] : [localDT(new Date(e.s)), localDT(new Date(e.e))];
    if (all !== e.all || s !== was[0] || en !== was[1]) {
      body.start = all ? { date: s, dateTime: null, timeZone: null } : { dateTime: s + ":00", timeZone: tz, date: null };
      body.end = all ? { date: addDays(en, 1), dateTime: null, timeZone: null } : { dateTime: en + ":00", timeZone: tz, date: null };
    }
    if (!Object.keys(body).length) { calUI.edit = null; renderCal(true); return; }
    const tp = gcalToken(true); tp.catch(() => {}); msg("Ukládám…"); calUI.busy = true;
    tp.then(() => gapi("PATCH", "/" + encodeURIComponent(e.id), body)).then(() => {
      calUI.busy = false; calUI.edit = null; showSave("Změněno v Google Kalendáři ✓");
      const k = s.slice(0, 10); if (body.start && (k < calUI.day || k > addDays(calUI.day, 6))) { calUI.day = k; calUI.month = k.slice(0, 7); }
      renderCal(true); calAuto();
    }, er => { calUI.busy = false; if ($("evMsg")) msg(calErr(er)); });
  }
  function calDelete(e) {
    const tp = gcalToken(true); tp.catch(() => {}); $("evMsg").textContent = "Mažu…"; calUI.busy = true;
    tp.then(() => gapi("DELETE", "/" + encodeURIComponent(e.id))).then(() => { calUI.busy = false; calUI.edit = calUI.del = null; showSave("Smazáno z Google Kalendáře"); renderCal(true); }, er => { calUI.busy = false; calUI.del = null; if ($("evMsg")) $("evMsg").textContent = calErr(er); });
  }
  function bindCal() {
    const go = n => { const tk = todayKey(); if (calUI.view === "week") return calGo(addDays(mondayOf(calUI.day), 7 * n) === mondayOf(tk) ? tk : addDays(mondayOf(calUI.day), 7 * n)); const ym = shiftMonth(calUI.month, n); calGo(ym === tk.slice(0, 7) ? tk : ym + "-01"); };
    $("calPrev").onclick = () => go(-1); $("calNext").onclick = () => go(1);
    $("calToday").onclick = () => calGo(todayKey());
    $("calViewBtn").onclick = () => { calUI.view = calUI.view === "week" ? "month" : "week"; calUI.month = calUI.day.slice(0, 7); try { localStorage.setItem("tvt-calview", calUI.view); } catch (e) {} renderCal(); calAuto(); };
    $("calRefresh").onclick = () => { calNeeded().forEach(ym => calLoad(ym, true)); renderCal(); };
    $("calCard").addEventListener("click", ev => {
      const c = ev.target.closest("[data-cd]"); if (!c) return;
      calGo(c.dataset.cd);
      const top = $("calAgenda").getBoundingClientRect().top, want = window.innerHeight * 0.5; // seznam nesmí zůstat schovaný pod měsícem
      if (top > want) window.scrollBy({ top: top - want, behavior: "smooth" });
    });
    // nový úkol
    $("tkText").addEventListener("focus", () => { if (!$("tkForm").classList.contains("open")) tkOpen(true); });
    $("tkAdd").onclick = addTask; $("tkCancel").onclick = () => tkOpen(false);
    $("tkDays").addEventListener("click", e => { const b = e.target.closest("[data-tk]"); if (!b) return; const v = b.dataset.tk; if (v === "pick") { tkUI.pick = true; renderTk(); $("tkDate").value = tkUI.day || todayKey(); $("tkDate").focus(); try { $("tkDate").showPicker(); } catch (err) {} return; } tkUI.pick = false; tkUI.day = v === "none" ? null : v; renderTk(); });
    $("tkDate").addEventListener("change", e => { if (e.target.value) { tkUI.day = e.target.value; tkUI.pick = false; renderTk(); } });
    $("tkTime").addEventListener("input", renderTk); $("tkG").addEventListener("change", renderTk);
    $("calAgenda").addEventListener("click", ev => {
      const sc = ev.target.closest("[data-sec]"); if (sc) { calUI.sec[sc.dataset.sec] = !calUI.sec[sc.dataset.sec]; renderAgenda(); return; }
      const dn = ev.target.closest("[data-cdone]");
      if (dn) { const n = state.notes[dn.dataset.cdone]; if (n) { setTaskDone(dn.dataset.cdone, !n.done); if (calUI.edit) { dn.setAttribute("aria-pressed", !n.done); dn.closest(".cev").classList.toggle("done", !n.done); } } return; }
      const b = ev.target.closest("[data-ce]"); if (!b || calUI.busy) return;
      const key = b.closest("[data-key]").dataset.key, isT = key[0] === "t", id = key.slice(2, key.lastIndexOf("@")), a = b.dataset.ce;
      if (a === "open") { calUI.edit = calUI.edit === key ? null : key; calUI.del = null; renderAgenda(); if (calUI.edit && GCAL_ID) gisLoad().catch(() => {}); return; }
      if (a === "close") { calUI.edit = calUI.del = null; renderAgenda(); return; }
      const arm = (txt, fn) => { if (calUI.del !== key) { calUI.del = key; b.textContent = txt; b.classList.add("armed"); } else fn(); };
      if (isT) {
        const n = state.notes[id]; if (!n) { calUI.edit = null; return renderCal(true); }
        if (a === "tdel") return arm("Opravdu smazat?", () => { taskDelete(id); calUI.edit = calUI.del = null; renderCal(true); });
        if (a === "ics") return downloadIcs({ id, ...n });
        if (a === "tsave" || a === "tnext") {
          const tk = todayKey(); let d = $("tfD").value || null; if (a === "tnext") d = !d || d <= tk ? addDays(tk, 1) : addDays(d, 1);
          const err = saveTask(id, { text: $("tfT").value, day: d, time: $("tfH").value, g: $("tfG") ? $("tfG").checked : calOn(n), folder: $("tfF").value });
          if (err) { $("evMsg").textContent = err; return; }
          calUI.edit = null; if (!d) calUI.sec.none = true; else if (d > addDays(calUI.day, 6) || d < calUI.day && d >= tk) { calUI.day = d; calUI.month = d.slice(0, 7); }
          renderCal(true); calAuto();
        }
        return;
      }
      const e = calData.ev[id]; if (!e) { calUI.edit = null; return renderCal(true); }
      const lt = linkedTask(e);
      if (a === "save") calSave(e);
      else if (a === "enext") { const from = $("evS").value.slice(0, 10), tk = todayKey(), by = from <= tk ? daysBetween(from, addDays(tk, 1)) : 1; ["evS", "evE"].forEach(i => { const v = $(i).value; if (v) $(i).value = addDays(v.slice(0, 10), by) + v.slice(10); }); calSave(e); }
      else if (a === "del") arm("Opravdu smazat z Googlu?", () => calDelete(e));
      else if (a === "totask" && lt) openTask(lt.id);
      else if (a === "take" && lt) { const upd = { id: lt.id, remindAt: e.all ? null : localDT(new Date(e.s)), day: e.all ? e.s : null, reminded: false, updatedAt: Date.now() }; state.notes[lt.id] = { ...state.notes[lt.id], ...upd }; calUI.edit = null; trackSave(store.saveNote(upd)).then(() => showSave("Termín úkolu převzatý z Googlu ✓")); renderCal(true); }
    });
    $("calAgenda").addEventListener("change", ev => {
      const id = ev.target.id;
      if (id === "evAll") {
        const on = ev.target.checked, s = $("evS").value, en = $("evE").value, sd = s.slice(0, 10), ed = en.slice(0, 10);
        $("evS").type = $("evE").type = on ? "date" : "datetime-local";
        $("evS").value = on ? sd : sd + "T09:00"; $("evE").value = on ? (ed < sd ? sd : ed) : (ed || sd) + "T10:00"; $("evS").dataset.was = $("evS").value;
      }
      // posun začátku posune i konec, ať délka zůstane
      if (id === "evS") {
        const was = ev.target.dataset.was || ev.target.defaultValue, now = ev.target.value, en = $("evE").value;
        if (was && now && en && was.length === now.length && en.length === now.length) {
          if ($("evAll").checked) $("evE").value = addDays(now, Math.max(0, daysBetween(was, en)));
          else { const len = new Date(en) - new Date(was); if (len > 0) $("evE").value = localDT(new Date(+new Date(now) + len)); }
        }
        ev.target.dataset.was = now;
      }
    });
  }

  // ---------- PDF report ----------
  let lastPdf = null;
  function loadScript(src) {
    return new Promise((res, rej) => { if ([...document.scripts].some(s => s.src.endsWith(src))) return res(); const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error("Nepodařilo se načíst " + src)); document.head.appendChild(s); });
  }
  function reportData() {
    const n = Number($("exRange").value), tk = todayKey();
    let keys = Object.keys(state.days).filter(k => k <= tk).sort();
    if (n) keys = keys.filter(k => k > addDays(tk, -n));
    const from = keys[0] || tk, to = keys[keys.length - 1] || tk;
    const all = []; for (let k = from; k <= to; k = addDays(k, 1)) all.push(k);
    const s = state.settings, pt = proteinTarget();
    const days = all.map(k => {
      const d = state.days[k] || {}, p = planOf(k), hs = habitsFor(k);
      return { k, today: k === tk, short: fmtShort(k), dow: DAYS_SHORT[parseKey(k).getDay()], weight: d.weight ?? null, avg7: avg7(k), kcal: d.kcal ?? null, protein: d.protein ?? null,
        sleep: sleepHours(d.bed, d.wake), energy: d.energy ?? null, plan: p.label, optional: !!p.optional, training: !!d.training,
        habits: hs.filter(h => (d.habits || {})[h.k]).length, habitsOf: hs.length, note: d.note || "", run: d.run || "",
        meals: mealsOf(d).map(m => ({ t: m.t, name: m.name, kcal: m.kcal, protein: m.protein })),
        lifts: Object.keys(d.lifts || {}).filter(id => d.lifts[id] && d.lifts[id].w != null).map(id => LIFTS[id] + " " + fmtLift(d.lifts[id])) };
    });
    const v = f => days.map(f).filter(x => x != null);
    const w = v(d => d.weight);
    const liftRows = Object.keys(LIFTS).map(id => {
      const recs = all.map(k => ({ k, l: ((state.days[k] || {}).lifts || {})[id] })).filter(x => x.l && x.l.w != null);
      if (!recs.length) return null;
      const e = x => x.w * (1 + (x.r || 1) / 30);
      const best = recs.slice().sort((a, b) => e(b.l) - e(a.l))[0];
      return { name: LIFTS[id], first: fmtLift(recs[0].l) + " (" + fmtShort(recs[0].k) + ")", last: fmtLift(recs[recs.length - 1].l) + " (" + fmtShort(recs[recs.length - 1].k) + ")", best: fmtLift(best.l) };
    }).filter(Boolean);
    const planned = days.filter(d => !d.optional).length, trained = days.filter(d => !d.optional && d.training).length;
    const hTot = days.reduce((a, d) => a + d.habitsOf, 0), hDone = days.reduce((a, d) => a + d.habits, 0);
    const sk = streaks();
    return {
      from, to, fromTxt: parseKey(from).toLocaleDateString("cs-CZ"), toTxt: parseKey(to).toLocaleDateString("cs-CZ"), generated: new Date().toLocaleString("cs-CZ"),
      settings: { ...s }, proteinTarget: pt, days, liftRows,
      summary: {
        wStart: w.length ? w[0] : null, wEnd: w.length ? w[w.length - 1] : null, wAvgEnd: avg7(to),
        kcal: avg(v(d => d.kcal)), protein: avg(v(d => d.protein)), sleep: avg(v(d => d.sleep)), energy: avg(v(d => d.energy)),
        trained, planned, chill: days.filter(d => d.optional && d.training).length, habPct: hTot ? Math.round(hDone / hTot * 100) : null,
        streak: sk.cur, best: sk.best, kcalHit: v(d => d.kcal).filter(x => x >= s.kcalTarget).length, kcalN: v(d => d.kcal).length
      }
    };
  }
  async function makePdf() {
    const btn = $("pdfBtn"), msg = $("pdfMsg");
    btn.disabled = true; msg.textContent = "Připravuji PDF…"; $("pdfShare").hidden = true;
    try {
      await loadScript("vendor/jspdf.umd.min.js?v=2.5.1");
      await loadScript("pdf.js?v=21");
      const data = reportData();
      if (!data.days.length) throw new Error("Za zvolené období nejsou žádná data.");
      const blob = await window.TVT_PDF.build(data);
      const name = "ty-vs-ty-report-" + data.from + "_" + data.to + ".pdf";
      lastPdf = new File([blob], name, { type: "application/pdf" });
      const url = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      msg.textContent = "PDF staženo ✓ (" + data.days.length + " " + dni(data.days.length) + ")";
      if (navigator.canShare && navigator.canShare({ files: [lastPdf] })) $("pdfShare").hidden = false;
    } catch (e) {
      msg.textContent = /načíst/.test(e.message) && !navigator.onLine ? "PDF se poprvé musí načíst s internetem." : "PDF se nepovedlo: " + e.message;
    } finally { btn.disabled = false; }
  }
  async function sharePdf() {
    if (!lastPdf) return;
    try { await navigator.share({ files: [lastPdf], title: "Ty vs. Ty – report" }); } catch (e) { /* zrušeno */ }
  }

  // ---------- views ----------
  function show(view) {
    state.view = view;
    placeFood(view === "food"); sheet("addSheet", false); sheet("modeSheet", false);
    ["today", "food", "overview", "coach", "notes", "settings", "review", "plan", "table"].forEach(v => { $("v-" + v).hidden = v !== view; });
    document.querySelectorAll("#tabs button[data-view], #openSet").forEach(b => b.setAttribute("aria-current", b.dataset.view === view || view === "food" && b.dataset.view === "today" ? "true" : "false"));
    renderCurrent();
    if (view === "notes" && calOpen()) calAuto();
    window.scrollTo(0, 0);
  }
  function renderCurrent() {
    syncEx();
    if (state.view === "today" || state.view === "food") renderToday();
    else if (state.view === "overview") renderOverview();
    else if (state.view === "review") renderReview();
    else if (state.view === "plan") renderPlan();
    else if (state.view === "table") renderTable();
    else if (state.view === "notes") renderNotes();
    else if (state.view === "coach") renderCoachView();
    else renderSettings();
  }

  // ---------- auth ----------
  const AUTH_ERR = {
    "auth/invalid-email": "Neplatný e-mail.", "auth/missing-password": "Zadej heslo.", "auth/weak-password": "Heslo musí mít aspoň 6 znaků.",
    "auth/email-already-in-use": "Účet už existuje, přihlas se.", "auth/invalid-credential": "Špatný e-mail nebo heslo.",
    "auth/wrong-password": "Špatné heslo.", "auth/user-not-found": "Účet neexistuje, vytvoř ho.", "auth/network-request-failed": "Chybí internet.",
    "auth/operation-not-allowed": "Ve Firebase zapni přihlášení E-mail/heslo (Authentication → Sign-in method)."
  };
  function bindAuth() {
    const go = fn => { $("authErr").textContent = ""; fn($("authEmail").value.trim(), $("authPass").value).catch(e => { $("authErr").textContent = AUTH_ERR[e.code] || e.message; }); };
    $("btnLogin").onclick = () => go(store.signIn);
    $("btnSignup").onclick = () => go(store.signUp);
    $("authPass").addEventListener("keydown", e => { if (e.key === "Enter") go(store.signIn); });
  }

  // ---------- boot ----------
  function showFatal(msg) {
    $("app").hidden = true; $("authView").hidden = true;
    const box = document.createElement("section"); box.className = "auth"; box.setAttribute("role", "alert");
    box.innerHTML = `<h1 class="logo" aria-label="Ty vs. Ty">vs<i></i></h1><p>${esc(msg)}</p><button type="button" class="btn" id="retryBtn">Zkusit znovu</button><p class="hint">Tvoje data jsou v bezpečí v účtu – nic se neztratilo.</p>`;
    $("authView").after(box); $("retryBtn").onclick = () => location.reload();
    window.addEventListener("online", () => location.reload(), { once: true });
    const m = $("mode"); if (m) { m.textContent = "Nepřipojeno"; m.className = "mode off"; }
  }
  function boot() {
    if (!DEMO && typeof firebase === "undefined") return showFatal("Nepodařilo se načíst připojení k tvému účtu (bez internetu se appka napoprvé neotevře). Zkontroluj připojení a zkus to znovu.");
    try { store = DEMO ? makeDemoStore() : makeFirebaseStore(); }
    catch (e) { return showFatal("Připojení k účtu se nepodařilo spustit: " + (e.code || e.message)); }
    renderSync();
    window.addEventListener("online", renderSync); window.addEventListener("offline", renderSync);
    document.querySelectorAll("#v-overview details.det").forEach(el => el.addEventListener("toggle", () => { if (el.open) renderOverview(); }));
    $("histCard").addEventListener("toggle", () => { if ($("histCard").open) renderHistory(); });
    $("wMode").addEventListener("click", e => { const b = e.target.closest("[data-m]"); if (!b) return; try { localStorage.setItem("tvt-wmode", b.dataset.m); } catch (er) { /* bez úložiště */ } renderWeightCard(); });
    $("wRange").addEventListener("click", e => {
      const b = e.target.closest("button[data-r]"); if (!b) return;
      state.wRange = b.dataset.r; try { localStorage.setItem("tvt-wrange2", b.dataset.r); } catch (er) { /* bez úložiště */ }
      renderWeightCard();
    });
    $("coachWatch").addEventListener("click", e => {
      const b = e.target.closest("[data-snooze]"); if (!b) return;
      const tk = todayKey(), sn = {}; Object.entries(state.settings.coachSnooze || {}).forEach(([id, until]) => { if (until >= tk) sn[id] = until; });
      sn[b.dataset.snooze] = addDays(tk, 2); saveSettingsPatch({ coachSnooze: sn });
    });
    $("coachOff").addEventListener("change", e => saveSettingsPatch({ coachOff: !e.target.checked }, e.target.checked ? "Kouč zapnutý" : "Kouč vypnutý"));
    $("chAdd").onclick = () => {
      const t = $("chName").value.trim(); if (!t) { $("chName").focus(); return; }
      const pw = Number($("chFreq").value) || null;
      const list = (state.settings.customHabits || []).concat({ k: "c" + Date.now().toString(36), t: t.slice(0, 60), perWeek: pw, since: todayKey() });
      $("chName").value = ""; saveSettingsPatch({ customHabits: list }, "Návyk přidán ✓");
    };
    $("chList").addEventListener("click", e => {
      const b = e.target.closest("[data-chdel]"); if (!b) return;
      if (state.chArm !== b.dataset.chdel) { state.chArm = b.dataset.chdel; renderSettings(); return; }
      state.chArm = null; saveSettingsPatch({ customHabits: (state.settings.customHabits || []).filter(h => h.k !== b.dataset.chdel) }, "Návyk odebrán");
    });
    $("openReview").onclick = () => { state.rvWeek = null; show("review"); };
    $("rvBack").onclick = () => show("overview");
    $("rvPrev").onclick = () => { state.rvWeek = addDays(state.rvWeek || reviewWeekDefault(), -7); renderReview(); };
    $("rvNext").onclick = () => { const n = addDays(state.rvWeek || reviewWeekDefault(), 7); if (n <= mondayOf(todayKey())) { state.rvWeek = n; renderReview(); } };
    $("rvGoal").addEventListener("click", e => {
      const b = e.target.closest("[data-sug]"); if (b) { saveWeekGoal(state.rvSug[Number(b.dataset.sug)]); return; }
      const dl = e.target.closest("[data-wgdel]"); if (dl) { saveWeekGoal(null, Number(dl.dataset.wgdel)); return; }
      if (e.target.closest("#rvSave")) { const t = $("rvText").value.trim(); if (!t) { $("rvText").focus(); return; } saveWeekGoal({ type: "text", t: t.slice(0, 80) }); }
    });
    $("rvGoal").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.id === "rvText") { e.preventDefault(); $("rvSave").click(); } });
    $("rvHad").addEventListener("click", e => { const b = e.target.closest("[data-wgdone]"); if (b) wgToggle(state.rvWeek || reviewWeekDefault(), Number(b.dataset.wgdone)); });
    bindToday(); bindLifts(); bindWeekBox(); bindFood(); bindSettings(); bindRunProfile(); bindRunCoach(); bindPrep(); bindTable(); bindMorningRun(); bindPlan(); bindPause(); bindGoals(); bindSleepPlan(); bindFolds(); bindBackup(); bindCoachView(); bindSheets();
    $("openPlan").onclick = () => openPlan("today"); $("openPlan2").onclick = () => openPlan("settings"); bindAuth(); bindNotes(); bindTasks(); bindCal(); bindClimb();
    $("mapPrev").onclick = () => { state.mapYear = (state.mapYear || Number(todayKey().slice(0, 4))) - 1; renderYearMap(); };
    $("mapNext").onclick = () => { state.mapYear = (state.mapYear || Number(todayKey().slice(0, 4))) + 1; renderYearMap(); };
    $("tabs").addEventListener("click", e => { const b = e.target.closest("button[data-view]"); if (b) show(b.dataset.view); });
    $("histList").addEventListener("click", e => { const b = e.target.closest(".hrow"); if (b) { flushSave(); state.key = b.dataset.k; state.formKey = null; show("today"); } });

    store.onAuth(user => {
      $("authView").hidden = !!user; $("app").hidden = !user;
      if (!user) return;
      state.userEmail = user.email && user.email.includes("@") ? user.email : "";
      $("acctTxt").textContent = DEMO ? "Demo režim: data jsou uložená jen v tomto prohlížeči. Po vložení Firebase configu se budou synchronizovat." : "Přihlášen: " + user.email;
      $("logoutBtn").hidden = DEMO;
      store.watchSettings(s => { state.settings = normRace({ ...DEFAULT_SETTINGS, ...cleanGoals(s) }); state.settingsLoaded = true; seedKodex(); habitFromLink(); if (state.view !== "settings" && !(state.view === "notes" && document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName))) renderCurrent(); });
      store.watchCoach(c => { state.coach = c; if (state.view === "coach" && !(document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName) && document.activeElement.closest("#v-coach"))) renderCoachView(); });
      store.watchNotes(ns => { state.notes = ns; state.notesLoaded = true; seedKodex(); checkReminders(); if (state.view === "notes") renderNotes(); else if (state.view === "today") renderTaskBanner(); });
      store.watchDays(days => {
        state.daysLoaded = true;
        const editing = (state.view === "today" || state.view === "food") && document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
        const pendingKey = saveTimer ? state.key : null;
        Object.keys(pend).forEach(k => { days[k] = mergeDay(days[k] || {}, pend[k]); });
        state.days = days; state.daysLoaded = true;
        if (!editing && !pendingKey) state.formKey = null;

        renderCurrent(); reviewOnOpen();
      });
      show(state.view);
    });

    // přepnutí dne o půlnoci / návrat do appky
    let rz; window.addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { if (state.view === "overview") renderOverview(); else if (state.view === "food") renderFoodWeek(); }, 200); });
    let lastToday = todayKey();
    window.addEventListener("pagehide", flushSave);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) { flushSave(); return; }
      if (todayKey() === lastToday) return;
      if (state.key === lastToday) { state.key = todayKey(); state.formKey = null; }
      lastToday = todayKey(); renderCurrent();
    });

    if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(() => {});
  }
  boot();
})();
