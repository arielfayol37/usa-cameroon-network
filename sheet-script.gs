/**
 * Saves answers from the network page into the Google Sheet, in the same tab as the Google Form's answers.
 * Photos go in the "Photos" tab, and a photo only shows on the page once its box is ticked there.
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

const PHOTOS = "Photos";
const PHOTO_HEAD = ["Show on the page", "Photo", "Name", "Sent", "Id", "Data"];

// ?photos=1 lists the ticked photos. The ones the browser already has (?have=id,id) come without their picture.
function doGet(e) {
  const p = (e && e.parameter) || {};
  try { return reply(p.photos ? { ok: true, photos: ticked(String(p.have || "").split(",")) } : { ok: true }); }
  catch (err) { console.error(err); return reply({ ok: false, why: "error" }); }
}

function ticked(have) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(PHOTOS), n = sheet ? sheet.getLastRow() - 1 : 0;
  if (n < 1) return [];
  const show = sheet.getRange(2, 1, n, 1).getValues(), rest = sheet.getRange(2, 3, n, 4).getValues(), last = new Map();
  rest.forEach(([name, , id, data], i) => {
    if (show[i][0] !== true || !name || !id) return;
    const key = String(name).toLowerCase();
    last.delete(key); last.set(key, { name: String(name), id: String(id), data: have.includes(String(id)) ? undefined : String(data) });
  });
  return [...last.values()];
}

// A small square JPEG, or "none" to take the photo off. Taking one off doesn't wait for a tick.
function goodPhoto(d) { return d === "none" || (d.length <= 45000 && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+\/]+={0,2}$/.test(d)); }

function keepPhoto(book, name, data, at) {
  let sheet = book.getSheetByName(PHOTOS);
  if (!sheet) {
    sheet = book.insertSheet(PHOTOS, book.getNumSheets());
    sheet.getRange(1, 1, 1, PHOTO_HEAD.length).setValues([PHOTO_HEAD]).setFontWeight("bold");
    sheet.setFrozenRows(1); sheet.setColumnWidth(1, 130); sheet.setColumnWidth(2, 110); sheet.setColumnWidth(3, 220); sheet.setColumnWidth(4, 150);
    sheet.hideColumns(5, 2);
  }
  const r = sheet.getLastRow() + 1, id = Utilities.getUuid().slice(0, 8), gone = data === "none";
  if (r > sheet.getMaxRows()) sheet.insertRowAfter(r - 1);
  sheet.getRange(r, 3, 1, 4).setNumberFormats([["@", "m/d/yyyy h:mm:ss", "@", "@"]]).setValues([[name, at, id, data]]);
  sheet.getRange(r, 1).insertCheckboxes().setValue(gone);
  if (gone) sheet.getRange(r, 2).setValue("Photo removed");
  else {
    sheet.setRowHeight(r, 104);
    sheet.getRange(r, 2).setValue(SpreadsheetApp.newCellImage().setSourceUrl(data).setAltTextTitle("Photo of " + name).build());
  }
  return id;
}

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
  const photo = String(sent.photo || "");
  const why = wrong(a) || (photo && !goodPhoto(photo) ? "photo" : "");
  if (why) return { ok: false, why };

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const cache = CacheService.getScriptCache(), n = +cache.get("count") || 0;
    if (n >= PER_HOUR) return { ok: false, why: "busy" };
    cache.put("count", String(n + 1), 3600);

    const book = SpreadsheetApp.getActiveSpreadsheet(), at = new Date();
    // Someone who only changes their photo doesn't get an empty row among the answers.
    if (!(a.fix && a.fix === a.name && Object.keys(FIELDS).every(k => k === "name" || k === "fix" || !a[k]))) addAnswer(book, a, at);
    const id = photo ? keepPhoto(book, a.name, photo, at) : "";
    SpreadsheetApp.flush();
    return { ok: true, at: Utilities.formatDate(at, book.getSpreadsheetTimeZone(), "M/d/yyyy H:mm:ss"), photo: id };
  } finally { lock.releaseLock(); }
}

function addAnswer(book, a, at) {
  const sheet = book.getSheetByName(TAB);
  const head = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(h => String(h).trim().toLowerCase());
  if (!head.includes(FIXING.toLowerCase())) { sheet.getRange(1, head.length + 1).setValue(FIXING); head.push(FIXING.toLowerCase()); }

  const row = head.map(() => "");
  row[0] = at;
  for (const k in FIELDS) {
    const i = head.findIndex(h => h.startsWith(FIELDS[k][0]));
    if (i < 1) throw new Error("No column for " + k);
    row[i] = a[k];
  }
  const r = sheet.getLastRow() + 1;
  if (r > sheet.getMaxRows()) sheet.insertRowAfter(r - 1);
  sheet.getRange(r, 1, 1, row.length).setNumberFormats([row.map((_, i) => i ? "@" : "m/d/yyyy h:mm:ss")]).setValues([row]);
}
