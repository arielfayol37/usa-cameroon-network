(() => {
  const C = window.NETWORK, $ = id => document.getElementById(id);
  const COL = {
    name: "Your name", now: "What are you doing now?", school: "School", grad: "Graduation year",
    field: "What do you study or do?", company: "Company", past: "Past internships or jobs", city: "City",
    help: "What can you help people with?", want: "What are you looking for?",
    linkedin: "LinkedIn link", whatsapp: "WhatsApp number"
  };
  // Photos this phone or computer already has, and the ones just sent from it that nobody else sees yet.
  const PHOTOS = "network-photos-1", MY_PHOTOS = "network-my-photos-1";
  const stored = k => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } };
  let people = [], photos = stored(PHOTOS), minePhotos = stored(MY_PHOTOS), group = "", cameFrom = null, texts = null;
  const GROUPS = ["Working", "Upper years and graduates", "Newer students", "Year not known"];

  const plain = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const words = s => plain(s).match(/[a-z0-9]+/g) || [];
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

  const schoolYearEnd = (d = new Date()) => d.getFullYear() + (d.getMonth() >= 7 ? 1 : 0);
  // People also answer "Sophomore" or "class of 29". That becomes a year, counted from the day they answered.
  // An answer with no year in it is dropped, so it can't erase a year we already have.
  function gradYear(p, answered) {
    const s = plain(p.grad), full = s.match(/20\d\d/), short = s.match(/^\D*([1-4]\d)$/);
    if (full) return full[0];
    if (short) return "20" + short[1];
    if (s === "none") return s;
    const left = [/senior|4th|fourth|final/, /junior|3rd|third/, /sophomore|2nd|second/, /fresh|1st|first/].findIndex(w => w.test(s));
    return left < 0 || !plain(p.now).startsWith("undergrad") || isNaN(answered) ? "" : String(schoolYearEnd(answered) + left);
  }

  function parseCSV(text) {
    const rows = []; let row = [], cell = "", quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
      else if (c === '"') quoted = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
      else if (c !== "\r") cell += c;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    const head = (rows.shift() || []).map(h => plain(h.trim()));
    return rows.map(r => {
      const p = {};
      for (const k in COL) { const i = head.findIndex(h => h.startsWith(plain(COL[k]))); p[k] = i < 0 ? "" : (r[i] || "").trim(); }
      const at = r[head.indexOf("timestamp")] || "";
      p.grad = gradYear(p, new Date(at || Date.now()));
      p.at = +new Date(at) || 0; p.fix = (r[head.indexOf("entry being fixed")] || "").trim();
      return p;
    }).filter(p => p.name);
  }

  // Only real LinkedIn profile addresses become links.
  function linkedin(s) {
    if (!s) return "";
    try {
      const u = new URL(/^https?:\/\//i.test(s) ? s : "https://" + s);
      const ok = /(^|\.)linkedin\.com$/i.test(u.hostname) && u.pathname.match(/^\/in\/([^/]+)/);
      return ok ? "https://www.linkedin.com/in/" + ok[1] + "/" : "";
    } catch { return ""; }
  }
  // A number written the local way still works: 10 digits is US, 9 digits starting with 6 is Cameroon.
  function whatsapp(s) {
    let d = s.replace(/\D/g, "").replace(/^00/, "");
    if (!s.trim().startsWith("+")) { if (d.length === 10) d = "1" + d; else if (/^6\d{8}$/.test(d)) d = "237" + d; }
    if (d.startsWith("1") ? d.length !== 11 : d.startsWith("237") && d.length !== 12) return "";
    return d.length >= 10 && d.length <= 15 ? d : "";
  }

  function samePerson(a, b) {
    const la = linkedin(a.linkedin), lb = linkedin(b.linkedin);
    if (la && lb) return decodeURI(la).toLowerCase() === decodeURI(lb).toLowerCase();
    let x = words(a.name), y = words(b.name);
    if (x.length > y.length) [x, y] = [y, x];
    return x.length === 1 ? x[0] === y[0] : x.every(w => y.includes(w));
  }
  // A newer answer updates the older entry. Blank keeps what was there, "none" removes it.
  // "Fix my info" says which entry it's for, so a changed name or LinkedIn link stays with the same person.
  function merge(rows) {
    const out = [];
    for (const r of [...rows].sort((a, b) => a.at - b.at)) {
      const old = (r.fix && out.find(p => p.names.includes(plain(r.fix)))) || out.find(p => samePerson(p, r));
      if (!old) { out.push({ ...r, names: [plain(r.name)] }); continue; }
      old.names.push(plain(r.name));
      for (const k in COL) if (r[k]) old[k] = r[k];
    }
    for (const p of out) for (const k in COL) if (/^(none|n\/a|-)$/i.test(p[k])) p[k] = "";
    return out;
  }

  function describe(p) {
    const y = +(p.grad.match(/20\d\d/) || [0])[0], left = y - schoolYearEnd(), now = plain(p.now);
    p.working = now.startsWith("working");
    const graduated = now.startsWith("graduated") || (y && left < 0), master = /master|phd/.test(now);
    p.year = p.working ? "" : !y ? (master ? "master's or PhD" : "") : graduated || master ? "class of " + y : ["senior", "junior", "sophomore", "freshman"][left] || "class of " + y;
    p.group = p.working ? GROUPS[0] : graduated || master ? GROUPS[1] : !y ? GROUPS[3] : left <= 1 ? GROUPS[1] : GROUPS[2];
    p.what = p.working && p.company ? `${p.field}, ${p.company}` : p.field;
    p.place = [p.school, p.year].filter(Boolean).join(", ") || p.city;
    p.li = linkedin(p.linkedin); p.wa = whatsapp(p.whatsapp);
    p.id = words(p.name).join("-");
    p.hay = plain([p.name, p.now, p.school, p.year, p.grad, p.field, p.company, p.past, p.city, p.help, p.want].join(" "));
    return p;
  }

  // ---- Faces: a person's photo, or their initials on the cloth.
  const svg = (tag, a, ...kids) => { const e = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in a) e.setAttribute(k, a[k]); e.append(...kids); return e; };
  function initials(name) {
    const w = name.replace(/\(.*?\)/g, "").match(/[\p{L}\p{M}][\p{L}\p{M}'’.-]*/gu) || [];
    return [w[0], w.length > 1 ? w[w.length - 1] : ""].map(s => [...(s || "")][0] || "").join("").toUpperCase();
  }
  const myPhoto = p => { const m = [...minePhotos].reverse().find(m => p.names.includes(plain(m.name))); return m && m.data; };
  function photoOf(p) {
    const d = myPhoto(p) || [...photos].reverse().find(f => p.names.includes(plain(f.name)))?.data;
    return d && d !== "none" ? d : "";
  }
  function picture(src, name) {
    if (src) { const i = el("img", "face"); i.src = src; i.alt = ""; i.width = i.height = 240; i.decoding = "async"; return i; }
    const dots = [[12, 12], [60, 12], [12, 60], [60, 60]].map(([cx, cy]) => svg("circle", { cx, cy, r: 2 }));
    return svg("svg", { class: "face", viewBox: "0 0 72 72", "aria-hidden": "true" }, svg("path", { class: "f-bg", d: "M0 0h72v72H0z" }), svg("path", { class: "f-line", d: "M36 4 68 36 36 68 4 36Z" }), svg("g", { class: "f-dot" }, ...dots), svg("text", { x: 36, y: 43.5, "text-anchor": "middle" }, initials(name)));
  }
  const face = p => { const f = picture(photoOf(p), p.name); f.dataset.face = p.id; return f; };
  function repaint() {
    for (const f of document.querySelectorAll("[data-face]")) { const p = people.find(p => p.id === f.dataset.face); if (p) f.replaceWith(face(p)); }
  }

  function drawWhere() {
    const by = new Map();
    for (const p of people) {
      const name = p.company.replace(/\s*\(.*$/, "").trim(), k = plain(name);
      if (k) by.has(k) ? by.get(k).who.push(p) : by.set(k, { name, who: [p] });
    }
    const box = $("where"); box.replaceChildren();
    for (const { name, who } of [...by.values()].sort((a, b) => a.name.localeCompare(b.name))) {
      const d = el("div"), dd = el("dd"); d.append(el("dt", "", name), dd);
      for (const p of who) { const b = el("button", ""); b.append(face(p), el("span", "", p.name.split(" ")[0] + (p.working ? "" : " (joining)"))); b.type = "button"; b.setAttribute("aria-label", `${p.name}, ${name}`); b.onclick = () => open(p); dd.append(b); }
      box.append(d);
    }
    box.parentElement.hidden = !by.size;
  }

  function drawChips() {
    const used = GROUPS.filter(g => people.some(p => p.group === g));
    $("chips").replaceChildren(...["", ...used].map(g => {
      const b = el("button", "", g.replace(" and graduates", "") || "Everyone"); b.type = "button"; b.setAttribute("aria-pressed", g === group);
      b.onclick = () => { group = g; for (const c of $("chips").children) c.setAttribute("aria-pressed", c === b); drawList(); };
      return b;
    }));
  }

  function drawList() {
    const q = words($("q").value), found = people.filter(p => (!group || p.group === group) && q.every(w => p.hay.includes(w)));
    const filtered = group || q.length;
    $("count").textContent = !filtered ? "" : found.length === 1 ? "1 person" : found.length ? found.length + " people" : "";
    if (!found.length) {
      const s = el("div", "state"), b = el("button", "link", "Show everyone"); b.type = "button";
      b.onclick = () => { $("q").value = ""; group = ""; drawChips(); drawList(); };
      s.append(el("p", "", q.length ? `Nobody matches “${$("q").value.trim()}”.` : "Nobody here yet."), b);
      return $("list").replaceChildren(s);
    }
    $("list").replaceChildren(...GROUPS.filter(g => found.some(p => p.group === g)).map(g => {
      const s = el("section", "group"), ul = el("ul"); s.append(el("h2", "", g), ul);
      for (const p of found.filter(p => p.group === g)) {
        const li = el("li"), b = el("button", "row"); b.type = "button"; b.setAttribute("aria-haspopup", "dialog");
        b.append(face(p), el("span", "n", p.name), el("span", "w", p.what), el("span", "p", p.place)); b.onclick = () => open(p);
        li.append(b); ul.append(li);
      }
      return s;
    }));
  }

  const ICON = {
    li: "M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9.75h4V21H3V9.75Zm6.5 0h3.8v1.54h.06c.53-.95 1.83-1.95 3.76-1.95 4.02 0 4.76 2.5 4.76 5.76V21h-4v-5.24c0-1.25-.02-2.86-1.8-2.86-1.8 0-2.08 1.36-2.08 2.77V21h-4V9.75Z",
    wa: "M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.15l-.3-.18-3 .78.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.25-.13-1.46-.72-1.68-.8-.23-.08-.4-.12-.56.13-.16.24-.64.8-.78.96-.15.17-.29.19-.53.06a6.7 6.7 0 0 1-3.35-2.93c-.25-.43.25-.4.72-1.34.08-.16.04-.3-.02-.42-.06-.13-.56-1.35-.77-1.84-.2-.49-.4-.42-.56-.43h-.47a.9.9 0 0 0-.66.31c-.23.25-.87.85-.87 2.07s.9 2.4 1.02 2.57c.12.16 1.76 2.68 4.26 3.76 1.58.68 2.2.74 3 .62.48-.07 1.46-.6 1.67-1.17.2-.58.2-1.07.14-1.18-.06-.1-.22-.16-.47-.28Z"
  };
  function reach(kind, label, href, who) {
    const a = el("a", kind, ""); a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer"; a.setAttribute("aria-label", `${label}: ${who}`);
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), d = document.createElementNS("http://www.w3.org/2000/svg", "path");
    s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); d.setAttribute("d", ICON[kind]); s.append(d);
    a.append(s, label); return a;
  }

  function open(p, saved) {
    cameFrom = document.activeElement;
    $("card-name").textContent = p.name; $("card-what").textContent = p.what;
    const facts = [["School", p.place === p.city ? "" : p.place], ["City", p.city], ["Joining", p.working ? "" : p.company], ["Experience", p.past], ["Can help with", p.help], ["Looking for", p.want]];
    $("card-facts").replaceChildren(...facts.filter(f => f[1]).map(([k, v]) => { const d = el("div"); d.append(el("dt", "", k), el("dd", "", v)); return d; }));
    const r = [];
    if (p.li) r.push(reach("li", "LinkedIn", p.li, p.name));
    if (p.wa) r.push(reach("wa", "WhatsApp", "https://wa.me/" + p.wa, p.name));
    if (!r.length) r.push(el("p", "", "No LinkedIn or WhatsApp here yet. You can reach them in the group."));
    $("card-reach").replaceChildren(...r);
    $("card-fix").hidden = !C.form; $("card-fix").onclick = () => { $("card").close(); form(p); };
    history.replaceState(null, "", "#" + p.id);
    $("card-face").replaceChildren(face(p));
    $("card-saved").hidden = !saved;
    $("card").showModal(); $("card").scrollTop = 0; $("card-name").focus();
    if (saved) $("card-saved").textContent = saved;
  }

  // The Google Form, filled in. Only used if saving from the page doesn't work.
  function googleForm(v) {
    const u = new URL(C.form); u.searchParams.set("usp", "pp_url");
    for (const k in C.fields) if (v[k]) u.searchParams.set("entry." + C.fields[k], v[k]);
    return u.href;
  }

  // ---- Add yourself / Fix my info
  const F = $("edit-form"), box = k => F.elements[k];
  let fixing = null, began = null, openFor = null, busy = false;

  const answers = () => Object.fromEntries(Object.keys(COL).map(k => [k, (box(k).value || "").replace(/\s+/g, " ").trim()]));
  const changed = () => { const v = answers(); return !!shot || Object.keys(COL).some(k => v[k] !== began[k]); };

  // ---- The photo in the form: pick one, move it, zoom it. It's cut to a small square before it's sent.
  let shot = null; // null: leave it as it is; "none": take it off; otherwise { img, x, y, z }
  const stage = $("stage"), S = 480;
  function drawShot(cv, size) {
    const g = cv.getContext("2d"), { img, z } = shot, k = z * S / Math.min(img.width, img.height), w = img.width * k, h = img.height * k;
    shot.x = Math.min(0, Math.max(S - w, shot.x)); shot.y = Math.min(0, Math.max(S - h, shot.y));
    const r = size / S; g.fillStyle = "#fff"; g.fillRect(0, 0, size, size); g.imageSmoothingQuality = "high";
    g.drawImage(img, shot.x * r, shot.y * r, w * r, h * r);
  }
  function shotData() {
    if (!shot || shot === "none") return shot || "";
    const cv = document.createElement("canvas"); cv.width = cv.height = 240; drawShot(cv, 240);
    let q = .86, d; do { d = cv.toDataURL("image/jpeg", q); q -= .12; } while (d.length > 40000 && q > .2);
    return d;
  }
  function photoPart() {
    const has = shot ? shot !== "none" : fixing && photoOf(fixing), crop = !!shot && shot !== "none";
    $("crop").hidden = !crop; $("photo-now").hidden = crop;
    if (crop) drawShot(stage, S); else $("photo-now").replaceChildren(picture(shot ? "" : fixing ? photoOf(fixing) : "", box("name").value));
    $("photo-pick").textContent = has ? "Change photo" : "Add a photo"; $("photo-off").hidden = !has;
  }
  async function pick(file) {
    complain("photo", "");
    const url = URL.createObjectURL(file), img = new Image();
    try {
      img.src = url; await img.decode();
      if (!img.width || !img.height) throw 0;
      // Big phone photos are shrunk once here, so moving them stays smooth.
      const k = Math.min(1, 1600 / Math.min(img.width, img.height)), cv = document.createElement("canvas");
      cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k); cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
      const f = S / Math.min(cv.width, cv.height);
      shot = { img: cv, z: 1, x: (S - cv.width * f) / 2, y: (S - cv.height * f) * .3 }; $("zoom").value = 1; photoPart();
    } catch { complain("photo", "That photo couldn’t be opened. Try another one, or a screenshot of it."); }
    finally { URL.revokeObjectURL(url); }
  }
  $("photo-pick").onclick = () => $("photo-file").click();
  $("photo-file").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f) pick(f); };
  $("photo-off").onclick = () => { shot = fixing && photoOf(fixing) ? "none" : null; complain("photo", ""); photoPart(); $("photo-pick").focus(); };
  // Zooms around a point of the circle, so what's under the fingers stays there.
  function zoomTo(z, cx = S / 2, cy = S / 2) {
    z = Math.min(4, Math.max(1, z)); const k = z / shot.z;
    shot.x = cx - (cx - shot.x) * k; shot.y = cy - (cy - shot.y) * k; shot.z = z; $("zoom").value = z; drawShot(stage, S);
  }
  const onStage = (x, y) => { const b = stage.getBoundingClientRect(), r = S / b.width; return [(x - b.left) * r, (y - b.top) * r]; };
  $("zoom").oninput = e => zoomTo(+e.target.value);
  const held = new Map(); // fingers on the photo: one moves it, two zoom it
  stage.onpointerdown = e => { stage.setPointerCapture(e.pointerId); held.set(e.pointerId, onStage(e.clientX, e.clientY)); };
  stage.onpointermove = e => {
    if (!held.has(e.pointerId)) return;
    const two = () => { const [a, b = a] = held.values(); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1]) || 1]; };
    const [x, y, far] = two(); held.set(e.pointerId, onStage(e.clientX, e.clientY)); const [x2, y2, far2] = two();
    shot.x += x2 - x; shot.y += y2 - y; zoomTo(shot.z * far2 / far, x2, y2);
  };
  stage.onpointerup = stage.onpointercancel = e => { held.delete(e.pointerId); };
  // A trackpad pinch would zoom the whole page and push Save off the screen. Chrome and Firefox send it as a wheel with ctrl, Safari as a gesture.
  $("crop").addEventListener("wheel", e => {
    if (!e.ctrlKey) return;
    e.preventDefault(); zoomTo(shot.z * Math.exp(-Math.max(-25, Math.min(25, e.deltaY)) / 100), ...onStage(e.clientX, e.clientY));
  }, { passive: false });
  let pinched = 1;
  $("crop").addEventListener("gesturestart", e => { e.preventDefault(); pinched = shot.z; });
  $("crop").addEventListener("gesturechange", e => { e.preventDefault(); if (!held.size) zoomTo(pinched * e.scale, ...onStage(e.clientX, e.clientY)); });
  stage.onkeydown = e => {
    const d = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key];
    if (d) { e.preventDefault(); shot.x += d[0]; shot.y += d[1]; drawShot(stage, S); }
  };

  function wording() {
    const now = box("now").value;
    $("l-field").textContent = now === "Working" ? "What do you do?" : now.startsWith("Graduated") ? "What did you study?" : now ? "What do you study?" : "What do you study or do?";
    $("l-company").textContent = !now || now === "Working" ? "Company" : "Company you’re joining, if any";
  }
  function years(have) {
    const last = new Date().getFullYear() + 7, list = Array.from({ length: 30 }, (_, i) => String(last - i));
    if (have && !list.includes(have)) list.push(have);
    box("grad").replaceChildren(new Option("Not set", ""), ...list.map(y => new Option(y, y)));
  }
  function complain(k, text) {
    $("e-" + k).textContent = text; $("e-" + k).hidden = !text;
    for (const b of k === "now" ? F.querySelectorAll("[name=now]") : k in COL ? [box(k)] : []) b.toggleAttribute("aria-invalid", !!text), text && b.setAttribute("aria-invalid", "true");
  }
  function alreadyHere() {
    const name = box("name").value, p = !fixing && words(name).length > 1 && people.find(p => samePerson({ name, linkedin: "" }, p));
    $("already").hidden = !p;
    if (!p) return;
    const b = el("button", "link", "Fix that entry"); b.type = "button"; b.onclick = () => form(p);
    $("already").replaceChildren(p.name + " is already on the list. ", b);
  }

  function form(p) {
    if (!C.save) return void window.open(p ? googleForm(p) : C.form, "_blank", "noopener");
    const key = p ? p.id : "new";
    // Closing the form by accident keeps what was typed.
    if (openFor !== key) {
      openFor = key; fixing = p || null; F.reset(); years(p?.grad);
      if (p) for (const k in COL) box(k).value = k === "grad" ? (p.grad.match(/20\d\d/) || [""])[0] : p[k];
      for (const k of [...Object.keys(COL), "save"]) complain(k, "");
      $("edit-h").textContent = p ? "Fix " + p.name.split(" ")[0] + "’s info" : "Add yourself";
      shot = null; complain("photo", ""); photoPart(); wording(); alreadyHere(); began = answers();
    }
    if (!$("edit").open) $("edit").showModal();
    F.querySelector(".edit-body").scrollTop = 0; $("edit-h").focus();
  }

  // What was typed, ready for the Sheet, or the first thing to correct.
  function check() {
    const v = answers(), bad = {}, was = began;
    if (!fixing && words(v.name).length < 2) bad.name = "Write your first and last name.";
    else if (!words(v.name).length) bad.name = "Write a name.";
    if (!v.now && !(fixing && !was.now)) bad.now = "Pick one.";
    if (!v.field && !(fixing && !was.field)) bad.field = "Write this in a few words.";
    if (v.linkedin && v.linkedin !== was.linkedin) {
      const l = linkedin(v.linkedin);
      l ? v.linkedin = l : bad.linkedin = "That isn’t a profile link. It looks like linkedin.com/in/your-name.";
    }
    if (v.whatsapp && v.whatsapp !== was.whatsapp) {
      const n = whatsapp(v.whatsapp);
      n ? v.whatsapp = "+" + n : bad.whatsapp = "Check the number. It looks like +1 555 123 4567 or +237 6 12 34 56 78.";
    }
    // For an existing entry only the changes are sent, and an emptied box becomes "none" so it's removed.
    if (fixing) for (const k in COL) if (k !== "name") v[k] = v[k] === was[k] ? "" : v[k] || "none";
    return { v, bad };
  }

  // Google takes a few minutes to publish an answer. Until then, this phone or computer keeps its own copy.
  const MINE = "network-mine-1";
  let mine = stored(MINE).filter(m => Date.now() - m.kept < 36e5);
  const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };

  F.addEventListener("submit", async e => {
    e.preventDefault();
    if (busy) return;
    const { v, bad } = check();
    for (const k of Object.keys(COL)) complain(k, bad[k] || "");
    complain("save", "");
    const first = [...F.querySelectorAll("[aria-invalid]")][0];
    if (first) { first.focus(); first.closest(".f").scrollIntoView({ block: "center" }); return; }
    if (fixing && !changed()) { const p = fixing; openFor = null; $("edit").close(); return open(p); }

    busy = true; $("save").textContent = "Saving…"; $("save").setAttribute("aria-disabled", "true");
    let done; const photo = shotData();
    try {
      const r = await fetch(C.save, { method: "POST", credentials: "omit", body: JSON.stringify({ ...v, fix: fixing?.name || "", photo }), signal: AbortSignal.timeout?.(30000) });
      done = await r.json();
    } catch {}
    busy = false; $("save").textContent = "Save"; $("save").removeAttribute("aria-disabled");
    if (!done?.ok) {
      complain("save", "That didn’t save. Check your connection and try again");
      const a = el("a", "link", "use the Google Form"); a.href = googleForm(answers()); a.target = "_blank"; a.rel = "noopener noreferrer";
      return $("e-save").append(", or ", a, ".");
    }
    mine.push({ ...v, fix: fixing?.name || "", at: +new Date(done.at) || Date.now(), kept: Date.now() });
    keep(MINE, mine);
    if (photo) { minePhotos.push({ name: v.name, data: photo, id: done.photo, kept: Date.now() }); keep(MY_PHOTOS, minePhotos); }
    openFor = null; $("edit").close();
    texts ? show() : await load();
    const p = people.find(p => p.names.includes(plain(v.name)));
    if (p && !$("card").open) open(p, "Saved. The page will update in a few minutes.");
  });
  F.addEventListener("input", e => {
    const k = e.target.name; if (k in COL) complain(k, "");
    if (k === "now") wording();
    if (k === "name") { $("already").hidden = true; if (!shot || shot === "none") photoPart(); }
  });
  box("name").addEventListener("change", alreadyHere);
  document.querySelector("[data-close-edit]").onclick = () => $("edit").close();
  $("edit").addEventListener("click", e => { if (e.target === $("edit") && !busy && !changed()) $("edit").close(); });

  $("q").addEventListener("input", drawList);
  document.querySelectorAll("[data-add]").forEach(b => { b.onclick = () => form(); });
  document.querySelector("[data-close]").onclick = () => $("card").close();
  $("card").addEventListener("click", e => { if (e.target === $("card")) $("card").close(); });
  $("card").addEventListener("close", () => { history.replaceState(null, "", location.pathname + location.search); cameFrom?.focus?.({ preventScroll: true }); });

  // Photos come from the script, ticked ones only. This phone or computer keeps them, so only new ones are fetched.
  async function loadPhotos() {
    if (!C.save) return;
    try {
      const r = await fetch(C.save + "?photos=1&have=" + photos.map(f => f.id).join(","), { credentials: "omit" }), j = await r.json();
      if (!j.ok) return;
      const had = new Map(photos.map(f => [f.id, f.data]));
      photos = j.photos.map(f => ({ name: f.name, id: f.id, data: f.data || had.get(f.id) || "" }));
      minePhotos = minePhotos.filter(m => !photos.some(f => f.id === m.id) && Date.now() - m.kept < 14 * 864e5);
      keep(PHOTOS, photos); keep(MY_PHOTOS, minePhotos); repaint();
    } catch {}
  }

  function show() {
    people = merge([...texts.flatMap(parseCSV), ...mine]).map(describe);
    drawWhere(); drawChips(); drawList();
  }
  async function load() {
    const KEY = "network-list-1"; let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY)); } catch {}
    if (saved) { texts = saved; show(); }
    try {
      const fresh = await Promise.all(C.sources.map(async s => { const r = await fetch(s, { credentials: "omit" }); if (!r.ok) throw new Error(r.status); return r.text(); }));
      const news = JSON.stringify(fresh) !== JSON.stringify(saved);
      texts = fresh;
      if (news && !$("card").open && !$("edit").open) show();
      try { localStorage.setItem(KEY, JSON.stringify(fresh)); } catch {}
    } catch {
      if (!saved) {
        const s = el("div", "state"), b = el("button", "link", "Try again"); b.type = "button"; b.onclick = load;
        s.append(el("p", "", "The list didn't load. Check your connection."), b); $("list").replaceChildren(s);
      }
    }
    // The page's address with #add on the end opens the form straight away.
    if (location.hash === "#add" && !$("edit").open && !$("card").open) { history.replaceState(null, "", location.pathname + location.search); return form(); }
    const p = location.hash && people.find(p => p.id === decodeURIComponent(location.hash.slice(1)));
    if (p && !$("card").open) open(p);
  }
  load(); loadPhotos();
})();
