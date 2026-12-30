/**
 * Saves answers from the network page into the Google Sheet, in the same tab as the Google Form's answers.
 * It lives inside the Sheet (Extensions > Apps Script) and can only touch that one Sheet.
 * After changing it: Deploy > Manage deployments > Edit > New version, so the page keeps the same address.
 *
 * @OnlyCurrentDoc
 */
const TAB = "Form Responses 1";
const FIXING = "Entry being fixed";
const NOW = ["Working", "Undergrad", "Master's or PhD", "Graduated, looking for work"];
// What the page sends: the start of its column's title, then the longest answer accepted.
const FIELDS = {
  name: ["your name", 80], now: ["what are you doing now", 40], field: ["what do you study", 160], school: ["school", 100],
  grad: ["graduation year", 4], company: ["company", 100], past: ["past internships", 500], city: ["city", 80],
  help: ["what can you help", 300], want: ["what are you looking for", 300], linkedin: ["linkedin", 200], whatsapp: ["whatsapp", 20],
  fix: [FIXING.toLowerCase(), 80]
};
const PER_HOUR = 120;

function doGet() { return reply({ ok: true }); }

function doPost(e) {
  try { return reply(save(JSON.parse(e.postData.contents))); }
  catch (err) { console.error(err); return reply({ ok: false, why: "error" }); }
}

function reply(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// One line of plain text that the Sheet can't take for a formula.
function clean(v, max) {
  return String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f\s]+/g, " ").trim().replace(/^[=@]+\s*/, "").slice(0, max).trim();
}

function wrong(a) {
  const has = (k, re) => !a[k] || a[k] === "none" || re.test(a[k]);
  if (!/\p{L}/u.test(a.name) || a.name.toLowerCase() === "none") return "name";
  if (a.now ? !NOW.includes(a.now) : !a.fix) return "now";
  if (a.field === "none" || (!a.field && !a.fix)) return "field";
  if (!has("grad", /^20\d\d$/)) return "grad";
  if (!has("linkedin", /^https:\/\/www\.linkedin\.com\/in\/[^\/\s]+\/$/)) return "linkedin";
  if (!has("whatsapp", /^\+\d{10,15}$/)) return "whatsapp";
  return "";
}

function save(sent) {
  const a = {};
  for (const k in FIELDS) a[k] = clean(sent[k], FIELDS[k][1]);
  const why = wrong(a);
  if (why) return { ok: false, why };

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const cache = CacheService.getScriptCache(), n = +cache.get("count") || 0;
    if (n >= PER_HOUR) return { ok: false, why: "busy" };
    cache.put("count", String(n + 1), 3600);

    const book = SpreadsheetApp.getActiveSpreadsheet(), sheet = book.getSheetByName(TAB);
    const head = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(h => String(h).trim().toLowerCase());
    if (!head.includes(FIXING.toLowerCase())) { sheet.getRange(1, head.length + 1).setValue(FIXING); head.push(FIXING.toLowerCase()); }

    const at = new Date(), row = head.map(() => "");
    row[0] = at;
    for (const k in FIELDS) {
      const i = head.findIndex(h => h.startsWith(FIELDS[k][0]));
      if (i < 1) throw new Error("No column for " + k);
      row[i] = a[k];
    }
    const r = sheet.getLastRow() + 1;
    if (r > sheet.getMaxRows()) sheet.insertRowAfter(r - 1);
    sheet.getRange(r, 1, 1, row.length).setNumberFormats([row.map((_, i) => i ? "@" : "m/d/yyyy h:mm:ss")]).setValues([row]);
    SpreadsheetApp.flush();
    return { ok: true, at: Utilities.formatDate(at, book.getSpreadsheetTimeZone(), "M/d/yyyy H:mm:ss") };
  } finally { lock.releaseLock(); }
}
