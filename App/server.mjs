// Boekhouding: bookkeeping for Belgian freelancers. Runs only on your own computer.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import * as core from './public/core.mjs';
import { invoicePdf } from './lib/invoice-pdf.mjs';
import * as peppol from './lib/peppol.mjs';
import * as bank from './lib/bank.mjs';
import * as auto from './lib/auto.mjs';
import { pdfText } from './lib/read.mjs';

const APP = import.meta.dirname;
const ROOT = process.env.HMB_ROOT || path.dirname(APP);
const PORT = Number(process.env.HMB_PORT || 4817);
const DATA = path.join(ROOT, 'Data', 'data.json'), BACKUP = path.join(ROOT, 'Data', 'Backups'), INV = path.join(ROOT, 'Invoices'), DROP = path.join(ROOT, 'Drop invoices here');
// Keys live outside Documents, so they never end up in iCloud or a shared folder.
const SECRETS = process.env.HMB_SECRETS || (process.platform === 'darwin' ? path.join(os.homedir(), 'Library', 'Application Support', 'Boekhouding', 'keys.json') : path.join(ROOT, 'Data', 'keys.json'));
for (const d of [path.dirname(DATA), BACKUP, INV, DROP]) fs.mkdirSync(d, { recursive: true });

// ---------- storage ----------
let data;
function load() {
  if (!fs.existsSync(DATA)) { // gone? take the newest copy
    const b = fs.readdirSync(BACKUP).filter((f) => f.endsWith('.json')).sort().pop();
    if (b) fs.copyFileSync(path.join(BACKUP, b), DATA); else fs.writeFileSync(DATA, '{"version":1}');
  }
  data = JSON.parse(fs.readFileSync(DATA, 'utf8'));
  for (const k of ['clients', 'invoices', 'expenses', 'bank', 'todos', 'bills', 'log']) data[k] ||= []; data.settings ||= {};
  // Repair: an older version marked card payments as "your own money" (Ponto puts your name at the end of a card payment). Put them back in the queue.
  for (const t of data.bank) if (t.match?.type === 'ignore' && t.match.why === 'own' && !core.isOwn(data, t)) { delete t.match; delete t.manual; }
  for (const o of [...data.invoices, ...data.expenses]) if (o.file && !o.hash && fs.existsSync(abs(o.file))) o.hash = sha(fs.readFileSync(abs(o.file)));
}
let rev = Date.now();
function save() {
  rev++;
  const s = JSON.stringify(data, null, 1), tmp = DATA + '.tmp';
  fs.writeFileSync(tmp, s); fs.renameSync(tmp, DATA);
  fs.writeFileSync(path.join(BACKUP, `data ${core.isoToday()}.json`), s);
  const old = fs.readdirSync(BACKUP).filter((f) => /^data \d{4}-\d{2}-\d{2}\.json$/.test(f)).sort(); while (old.length > 60) fs.rmSync(path.join(BACKUP, old.shift()), { force: true });
}
const secrets = () => { try { return JSON.parse(fs.readFileSync(SECRETS, 'utf8')); } catch { return {}; } };
function setSecret(k, v) { const s = secrets(); if (v) s[k] = v; else delete s[k]; fs.mkdirSync(path.dirname(SECRETS), { recursive: true }); fs.writeFileSync(SECRETS, JSON.stringify(s), { mode: 0o600 }); fs.chmodSync(SECRETS, 0o600); }
const sha = (b) => crypto.createHash('sha1').update(b).digest('hex');
const id = () => crypto.randomBytes(6).toString('hex');
const bad = (m) => { const e = new Error(m); e.user = true; throw e; };
const find = (col, i) => data[col].find((x) => x.id === i) || bad('Dit bestaat niet meer. Herlaad de pagina.');
const clientOf = (inv) => data.clients.find((c) => c.id === inv.clientId);

// ---------- files ----------
const EXT = { '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.heic': 'image/heic', '.webp': 'image/webp', '.gif': 'image/gif' };
const abs = (rel) => { const p = path.resolve(INV, rel); if (!p.startsWith(INV + path.sep)) bad('Verkeerd bestand.'); return p; };
function wantPath(kind, o, ext) {
  const y = /^\d{4}/.exec(o.date || '')?.[0] || 'Geen datum'; const q = core.isDate(o.date) ? core.QUARTER_DIR[Math.ceil(Number(o.date.slice(5, 7)) / 3) - 1] : '';
  const n = core.fileName(kind, kind === 'IN' ? { ...o, clientName: clientOf(o)?.name || '' } : o);
  return [path.join(y, kind === 'IN' ? 'Inkomsten' : 'Uitgaven', q), n, ext];
}
function place(kind, o, buf, ext) { // writes a new file, or moves the one that is there, to the right name
  const [dir, n, e] = wantPath(kind, o, ext || path.extname(o.file || '').toLowerCase());
  fs.mkdirSync(path.join(INV, dir), { recursive: true });
  let rel = path.join(dir, n + e), k = 2;
  while (rel !== o.file && fs.existsSync(abs(rel))) rel = path.join(dir, `${n} (${k++})${e}`.replace(/ \((\d+)\)/, '_$1'));
  if (buf) { const old = o.file; fs.writeFileSync(abs(rel), buf); if (old && old !== rel) trash(old); }
  else if (o.file && o.file !== rel) { if (!fs.existsSync(abs(o.file))) return; fs.renameSync(abs(o.file), abs(rel)); }
  o.file = rel;
}
function trash(rel) { const p = abs(rel); if (!fs.existsSync(p)) return; const d = path.join(INV, '_Removed'); fs.mkdirSync(d, { recursive: true }); fs.renameSync(p, path.join(d, `${Date.now()} ${path.basename(rel)}`)); }
const refile = (kind, o) => { if (o.file) place(kind, o); };
function upload(kind, o, name, buf) {
  const ext = path.extname(name || '').toLowerCase(); if (!EXT[ext]) bad('Gebruik een pdf of een foto (JPG, PNG of HEIC).'); if (!buf.length) bad('Dit bestand is leeg.');
  place(kind, o, buf, ext); o.hash = sha(buf);
}
const mover = { move: (b, e) => { e.file = b.file; place('OUT', e); } };
const pilot = () => { try { return auto.run(data, { id, place: mover }); } catch (e) { console.error(new Date().toISOString(), 'autopilot', e.message); return []; } };
const doubleOf = (hash) => { const e = data.expenses.find((x) => x.hash === hash); if (e) return e.what; const i = data.invoices.find((x) => x.hash === hash); if (i) return `${clientOf(i)?.name || ''} ${i.number || ''}`.trim(); return data.bills.find((x) => x.hash === hash)?.name; };
// A file comes in: find out what it is and put it where it belongs.
async function intake(name, buf) {
  const ext = path.extname(name || '').toLowerCase(); if (!EXT[ext]) bad('Gebruik een pdf of een foto (JPG, PNG of HEIC).'); if (!buf.length) bad('Dit bestand is leeg.');
  const hash = sha(buf), dbl = doubleOf(hash); if (dbl) return { result: 'double', what: dbl };
  const text = ext === '.pdf' ? await pdfText(buf) : ''; const read = text ? core.readReceipt(text, data.expenses) : {};
  const own = text && core.ownInvoice(data, text, read);
  if (own?.double) return { result: 'double', what: 'deze factuur' };
  if (own) {
    let v = own.id && data.invoices.find((x) => x.id === own.id);
    if (!v) { const d = read.date || core.isoToday(); v = { id: id(), outside: true, status: 'sent', date: d, due: d, what: 'Website', ...own.add }; data.invoices.push(v); }
    place('IN', v, buf, ext); v.hash = hash; return { result: 'income', id: v.id, what: `${clientOf(v)?.name || ''} ${v.number || ''}`.trim() };
  }
  const same = read.amount && data.expenses.find((e) => e.file && Math.abs(e.amount - read.amount) < 0.011 && read.date && Math.abs(core.daysBetween(e.date, read.date)) <= 3); if (same) read.maybe = `${same.what}, ${core.niceDate(same.date)}`;
  const b = { id: id(), name: str(path.basename(name), 120), hash, read, text: text.slice(0, 5000), at: core.isoToday() };
  b.file = path.join('_Waiting', `${core.cleanName(path.basename(name, path.extname(name))) || 'invoice'}_${b.id.slice(0, 4)}${ext}`); fs.mkdirSync(path.join(INV, '_Waiting'), { recursive: true }); fs.writeFileSync(abs(b.file), buf); data.bills.push(b);
  const e = auto.matchBill(data, b, { id, place: mover }); if (e) { (data.log ||= []).unshift({ at: new Date().toISOString(), text: `Factuur gekoppeld aan ${e.what} (${core.money(e.amount)})`, link: '#expenses' }); return { result: 'matched', what: e.what, id: e.id }; }
  return { result: 'waiting', id: b.id };
}

// ---------- rules on saving ----------
const str = (v, n = 300) => String(v ?? '').trim().slice(0, n);
const date = (v, what = 'datum') => { v = str(v, 10); if (!core.isDate(v)) bad(`Vul een juiste ${what} in.`); return v; };
const amt = (v) => { const n = core.round(core.parseAmount(v)); if (!isFinite(n)) bad('Vul een juist bedrag in.'); return n; };
function saveClient(b) {
  const c = b.id ? find('clients', b.id) : { id: id(), since: core.isoToday() };
  const name = str(b.name || b.company, 120); if (!name) bad('Vul een naam in.');
  const kind = core.KINDS[b.kind] ? b.kind : bad('Kies wat voor klant dit is.');
  let vat = str(b.vat, 30).replace(/[^A-Za-z0-9]/g, '').toUpperCase(); let country = str(b.country, 2).toUpperCase() || (kind === 'be' ? 'BE' : '');
  if (kind === 'be') { country = 'BE'; if (vat && /^\d/.test(vat)) vat = 'BE' + vat.padStart(10, '0'); if (vat && !core.validBE(vat)) bad('Dit Belgische btw-nummer klopt niet. Kijk de cijfers na.'); }
  if (kind === 'eu' && country === 'BE') bad('Kies het land van deze klant (niet België).');
  if (kind !== 'private' && !country) bad('Kies een land.');
  Object.assign(c, { name, company: str(b.company, 120), kind, vat, country: country || 'BE', street: str(b.street), zip: str(b.zip, 20), city: str(b.city, 80), email: str(b.email, 120), phone: str(b.phone, 40), lang: ['nl', 'en', 'pt', 'fr'].includes(b.lang) ? b.lang : 'nl', notes: str(b.notes, 2000) });
  if (!b.id) data.clients.push(c);
  for (const i of data.invoices) if (i.clientId === c.id) refile('IN', i);
  return c;
}
async function saveInvoice(b) {
  const inv = b.id ? find('invoices', b.id) : { id: id(), status: 'draft' };
  if (b.id && (inv.sent || inv.outside)) bad('Deze factuur is al verstuurd en blijft zoals ze is. Maak een creditnota als er iets fout is.');
  const c = data.clients.find((x) => x.id === b.clientId) || bad('Kies een klant.');
  const lines = (b.lines || []).map((l) => ({ desc: str(l.desc, 200), detail: str(l.detail, 1000), qty: core.parseAmount(l.qty), price: core.round(core.parseAmount(l.price)) })).filter((l) => l.desc || l.price);
  const final = b.final === true;
  const n = { clientId: c.id, date: date(b.date, 'factuurdatum'), due: date(b.due, 'vervaldatum'), served: str(b.served, 60), lines, lang: c.lang, note: str(b.note, 1500) };
  if (n.due < n.date) bad('De vervaldatum ligt voor de factuurdatum.');
  if (final) {
    if (!lines.length) bad('Voeg minstens één lijn toe: wat je deed, en de prijs.');
    for (const l of lines) { if (!l.desc) bad('Schrijf waarvoor de factuur is.'); if (!isFinite(l.qty) || !isFinite(l.price) || l.qty <= 0) bad('Vul bij elke lijn het aantal en de prijs in.'); }
    if (core.invoiceTotal({ lines }) <= 0) bad('Het totaal moet meer dan nul zijn.');
    if (!core.validIban(data.settings.iban)) bad('Vul eerst je eigen rekeningnummer in bij Instellingen, zodat klanten weten waar ze moeten betalen.');
    const miss = core.legalMissing({ ...n, lines }, c, data.settings); if (miss.length) bad(`Deze factuur is nog niet wettelijk in orde. Vul eerst in: ${miss.join(', ')}.`);
    n.number = str(b.number, 30) || inv.number || core.nextNumber(data, n.date);
    if (data.invoices.some((x) => x.id !== inv.id && x.number === n.number)) bad(`Factuurnummer ${n.number} is al gebruikt.`);
  }
  Object.assign(inv, n);
  if (final) { inv.status = 'ready'; const pdf = await invoicePdf(inv, c, data.settings); place('IN', inv, pdf, '.pdf'); }
  if (!b.id) data.invoices.push(inv);
  return inv;
}
function saveExpense(b) {
  const e = b.id ? find('expenses', b.id) : { id: id() };
  const what = str(b.what, 120); if (!what) bad('Schrijf wat je kocht.');
  const n = { date: date(b.date), what, amount: amt(b.amount), category: core.CATEGORIES.some((c) => c[0] === b.category) ? b.category : bad('Kies een categorie.'), rc: !!b.rc, noReceipt: !!b.noReceipt, years: Math.max(1, Math.min(10, parseInt(b.years) || 1)), note: str(b.note, 1000) };
  if (n.amount === 0) bad('Vul het bedrag in.');
  Object.assign(e, n); if (!b.id) data.expenses.push(e); refile('OUT', e);
  if (b.billId) { const x = data.bills.find((q) => q.id === b.billId); if (x) { const rc = e.rc; auto.give(data, x, e, mover); e.rc = rc; } }
  return e;
}
const free = (iid) => { for (const t of data.bank) if (t.match && (t.match.id === iid || t.match.ids?.includes(iid))) auto.undo(data, t); };

// ---------- actions ----------
const A = {
  client: (b) => ({ id: saveClient(b).id }),
  async vat({ vat }) {
    const m = /^([A-Z]{2})([A-Z0-9]{2,14})$/.exec(str(vat, 20).replace(/[^A-Za-z0-9]/g, '').toUpperCase()); if (!m) bad('Begin met de landcode, zoals BE of PT.');
    let r; try { r = await (await fetch(`${process.env.HMB_VIES || 'https://ec.europa.eu/taxation_customs/vies/rest-api'}/ms/${m[1]}/vat/${m[2]}`, { signal: AbortSignal.timeout(15000) })).json(); } catch { bad('De Europese btw-controle antwoordt niet. Vul het zelf in.'); }
    if (r.userError && !['VALID', 'INVALID'].includes(r.userError)) bad('De Europese btw-controle is druk. Probeer opnieuw, of vul het zelf in.');
    if (!r.isValid) bad('Europa kent dit btw-nummer niet. Kijk het na.');
    const ok = (x) => x && x !== '---' ? x : ''; const lines = ok(r.address).split('\n').map((x) => x.trim()).filter(Boolean); const last = lines.length > 1 ? lines[lines.length - 1] : ''; const z = /^([\d -]{4,9})\s+(.+)$/.exec(last);
    return { name: ok(r.name), street: (z ? lines.slice(0, -1) : lines).join(', '), zip: z ? z[1].trim() : '', city: z ? z[2] : '', country: m[1] };
  },
  'client-delete': ({ id: i }) => { if (data.invoices.some((x) => x.clientId === i)) bad('Deze klant heeft facturen, dus hij blijft.'); data.clients = data.clients.filter((c) => c.id !== i); },
  invoice: async (b) => ({ id: (await saveInvoice(b)).id }),
  'invoice-outside': (b) => { // made somewhere else, for example by Stripe
    const inv = b.id ? find('invoices', b.id) : { id: id(), outside: true };
    const c = data.clients.find((x) => x.id === b.clientId) || bad('Kies een klant.');
    const number = str(b.number, 40); 
    Object.assign(inv, { outside: true, clientId: c.id, date: date(b.date, 'factuurdatum'), what: str(b.what, 150) || bad('Schrijf waarvoor de factuur is.'), total: amt(b.total), number, status: b.paid ? 'paid' : 'sent', paidOn: b.paid ? (b.paidOn ? date(b.paidOn, 'betaaldatum') : date(b.date)) : undefined, note: str(b.note, 1000) });
    inv.due ||= inv.date; if (!b.id) data.invoices.push(inv); refile('IN', inv); return { id: inv.id };
  },
  'invoice-delete': ({ id: i }) => { const v = find('invoices', i); if (v.sent) bad('Deze factuur is al verstuurd. Maak liever een creditnota.'); free(i); if (v.file) trash(v.file); data.invoices = data.invoices.filter((x) => x.id !== i); },
  'invoice-sent': ({ id: i, how }) => { const v = find('invoices', i); if (v.status === 'draft') bad('Maak eerst de factuur.'); v.sent = { how: str(how, 20) || 'email', at: core.isoToday() }; if (v.status === 'ready') v.status = v.credit ? 'paid' : 'sent'; },
  'invoice-paid': ({ id: i, on }) => { const v = find('invoices', i); if (on === null) { v.status = v.sent || v.outside ? 'sent' : 'ready'; delete v.paidOn; free(i); v.status = v.sent || v.outside ? 'sent' : 'ready'; delete v.paidOn; } else { v.status = 'paid'; v.paidOn = date(on, 'betaaldatum'); } },
  'invoice-credit': async ({ id: i }) => {
    const v = find('invoices', i); if (v.credit || !v.lines?.length) bad('Een creditnota kan alleen voor een factuur die je in deze app maakte.'); if (data.invoices.some((x) => x.credit && x.refNumber === v.number)) bad('Er is al een creditnota voor deze factuur.');
    const today = core.isoToday(); const n = { id: id(), credit: true, refNumber: v.number, refDate: v.date, clientId: v.clientId, date: today, due: today, lines: structuredClone(v.lines), lang: v.lang, note: '', number: core.nextNumber(data, today), status: 'ready' };
    place('IN', n, await invoicePdf(n, clientOf(v), data.settings), '.pdf'); data.invoices.push(n); return { id: n.id };
  },
  expense: (b) => ({ id: saveExpense(b).id }),
  'expense-delete': ({ id: i }) => { const v = find('expenses', i); free(i); if (v.file) trash(v.file); data.expenses = data.expenses.filter((x) => x.id !== i); },
  todo: (b) => { const t = b.id ? find('todos', b.id) : { id: id() }; if (b.toggle) t.done = !t.done; else { Object.assign(t, { what: str(b.what, 200) || bad('Schrijf wat je moet doen.'), when: date(b.when), type: ['Pay', 'Declare', 'Do'].includes(b.type) ? b.type : 'Do', how: str(b.how, 500), amount: b.amount ? amt(b.amount) : undefined }); if (!b.id) data.todos.push(t); } },
  'todo-delete': ({ id: i }) => { data.todos = data.todos.filter((t) => t.id !== i); },
  settings: (b) => {
    const s = data.settings; if (b.iban !== undefined) { const v = str(b.iban, 50).replace(/\s/g, '').toUpperCase(); if (v && !core.validIban(v)) bad('Dit rekeningnummer (IBAN) klopt niet. Kijk de cijfers na.'); s.iban = v; }
    for (const k of ['company', 'name', 'street', 'zip', 'city', 'vat', 'email', 'phone', 'web', 'vatNote']) if (b[k] !== undefined) s[k] = str(b[k], 200);
    if (b.taxStatus !== undefined) s.taxStatus = ['primo', 'normal', 'student'].includes(b.taxStatus) ? b.taxStatus : 'primo';
    for (const k of ['otherWage', 'vatLimit']) if (b[k] !== undefined) s[k] = Math.max(0, core.round(core.parseAmount(b[k]) || 0));
    if (b.startDate !== undefined) { const d = str(b.startDate); if (d && !core.isDate(d)) bad('Kies een geldige startdatum.'); if (d) s.startDate = d; else delete s.startDate; }
    if (b.muni !== undefined) { const m = str(String(b.muni)); if (m === '') delete s.muni; else { const n = core.parseAmount(m); if (!(n >= 0 && n <= 15)) bad('De gemeentebelasting ligt tussen 0 en 15%.'); s.muni = n; } }
    if (b.socCharged !== undefined) { const y = core.isoToday().slice(0, 4), n = core.round(core.parseAmount(b.socCharged) || 0); s.socCharged = { ...(s.socCharged || {}) }; if (n > 0) s.socCharged[y] = n; else delete s.socCharged[y]; }
    if (b.plan && typeof b.plan === 'object') { const n = (x) => Math.max(0, Math.min(1e7, core.round(Number(x) || 0))); s.plan = { year: /^\d{4}$/.test(String(b.plan.year)) ? String(b.plan.year) : core.isoToday().slice(0, 4), rNext: n(b.plan.rNext), kNext: n(b.plan.kNext), open: n(b.plan.open), payOpen: !!b.plan.payOpen }; }
    if (b.dueDays !== undefined) s.dueDays = Math.max(0, Math.min(90, parseInt(b.dueDays) || 0));
    if (b.nextNumber !== undefined && str(b.nextNumber)) { const m = /^(\d{4})-(\d{1,5})$/.exec(str(b.nextNumber)); if (!m) bad('Schrijf het factuurnummer zoals 2026-005.'); (s.numberStart ||= {})[m[1]] = Number(m[2]); }
  },
  // Peppol
  async 'peppol-connect'({ key, secret }) { key = str(key); secret = str(secret); if (!key || !secret) bad('Vul zowel de sleutel als het secret in.'); const r = await peppol.connect({ key, secret }); setSecret('recommand', { key, secret, companyId: r.companyId }); data.settings.peppol = { name: r.companyName, verified: r.verified }; return r; },
  'peppol-off': () => { setSecret('recommand', null); delete data.settings.peppol; },
  async 'peppol-check'({ id: i }) { const s = secrets().recommand; if (!s) bad('Koppel eerst Recommand, bij Instellingen.'); const c = find('clients', i); if (!core.peppolId(c)) bad('Vul eerst het btw-nummer van deze klant in.'); const ok = await peppol.check(s, c); c.peppol = { ok, at: core.isoToday() }; return { ok }; },
  async 'peppol-send'({ id: i, sure }) {
    const sec = secrets().recommand; if (!sec) bad('Koppel eerst Recommand, bij Instellingen.');
    const v = find('invoices', i), c = clientOf(v); if (sure !== true) bad('Bevestig eerst.'); if (!v.lines?.length) bad('Alleen facturen die je in deze app maakte kunnen via Peppol.'); if (v.status === 'draft') bad('Maak eerst de factuur.'); if (v.sent?.how === 'peppol') bad('Deze factuur is al via Peppol verstuurd.');
    if (!core.peppolId(c)) bad('Peppol vraagt een Belgische klant met een btw-nummer.'); if (v.sending) bad('Een vorige poging raakte niet af. Kijk in Recommand bij Documenten of ze verstuurd is. Zo ja, klik op “Ik heb ze zelf verstuurd”.');
    if (!await peppol.check(sec, c)) bad(`${c.name} zit nog niet op Peppol. Mail de pdf voorlopig, en vraag hen Peppol te activeren.`);
    v.sending = true; save();
    try {
      const pdf = v.file && fs.existsSync(abs(v.file)) ? fs.readFileSync(abs(v.file)) : null; const r = await peppol.send(sec, v, c, data.settings, pdf, v.file ? path.basename(v.file) : '');
      v.sent = { how: 'peppol', at: core.isoToday(), docId: r.id, delivery: r.deliveryStatus }; if (v.status === 'ready') v.status = v.credit ? 'paid' : 'sent'; delete v.sending;
    } catch (e) { if (!e.unknown) delete v.sending; throw e; }
  },
  'invoice-unlock': ({ id: i }) => { delete find('invoices', i).sending; },
  async 'peppol-inbox'() { return { n: await takeInbox() }; },
  // Bank
  async 'ponto-connect'({ clientId, secret }) { clientId = str(clientId); secret = str(secret); if (!clientId || !secret) bad('Vul zowel de client ID als het client secret in.'); const r = await bank.pontoSync({ id: clientId, secret }, new Set(data.bank.map((t) => t.id))); setSecret('ponto', { id: clientId, secret }); data.settings.bank = { accounts: r.accounts, at: new Date().toISOString() }; return { added: bank.merge(data.bank, r.txs) }; },
  async 'ponto-sync'() { const s = secrets().ponto; if (!s) bad('Koppel eerst je bank.'); const r = await bank.pontoSync(s, new Set(data.bank.map((t) => t.id))); data.settings.bank = { accounts: r.accounts, at: new Date().toISOString() }; return { added: bank.merge(data.bank, r.txs) }; },
  'ponto-off': () => { setSecret('ponto', null); delete data.settings.bank; },
  'bank-match': ({ id: i, type, to }) => { const t = find('bank', i); if (t.match) auto.undo(data, t); if (type === 'ignore') t.match = { type: 'ignore', byUser: true }; else if (type === 'invoice') { const ids = [...new Set([].concat(to).filter(Boolean))]; if (!ids.length) bad('Kies een factuur.'); ids.forEach((x) => find('invoices', x)); auto.linkInvoices(data, t, ids, true); } else { find('expenses', to); auto.linkExpense(data, t, to, true); } },
  'bank-new': ({ id: i, what, category, noReceipt }) => { const t = find('bank', i); if (t.match || t.amount >= 0) bad('Deze betaling is al verwerkt.'); const g = core.guessSupplier(`${t.name} ${t.info}`, data.expenses); const cat = core.CATEGORIES.some((c) => c[0] === category) ? category : g.category || ''; return { id: auto.newExpense(data, t, { what: str(what, 120) || core.nice(g.what || core.txLabel(t)), category: cat, noReceipt: !!noReceipt, byUser: true }, id).id }; },
  'bank-undo': ({ id: i }) => { auto.undo(data, find('bank', i)); },
  'expense-cat': ({ id: i, category }) => { if (!core.CATEGORIES.some((c) => c[0] === category)) bad('Kies een categorie.'); find('expenses', i).category = category; },
  'expense-no': ({ id: i }) => { find('expenses', i).noReceipt = true; },
  // Bills that wait for their payment
  'bill-link': ({ id: i, to }) => { const e = find('expenses', to); if (e.file) bad('Deze uitgave heeft al een factuur.'); auto.give(data, find('bills', i), e, mover); },
  'bill-delete': ({ id: i }) => { trash(find('bills', i).file); data.bills = data.bills.filter((x) => x.id !== i); },
  'invoice-reminded': ({ id: i }) => { find('invoices', i).reminded = core.isoToday(); },
  // The rest
  reveal: ({ kind, id: i }) => { const p = kind ? find(kind === 'IN' ? 'invoices' : 'expenses', i).file : ''; openPath(p ? abs(p) : INV, !!p); return { path: p || 'Invoices' }; },
  export: ({ year }) => {
    const y = String(parseInt(year)); const q = (v) => { v = String(v ?? ''); if (/^[=+\-@\t]/.test(v) && !/^-?\d+(,\d+)?$/.test(v)) v = "'" + v; return `"${v.replace(/"/g, '""')}"`; }; const num = (n) => core.round(n).toFixed(2).replace('.', ','); const dir = path.join(ROOT, 'Voor de boekhouder'); fs.mkdirSync(dir, { recursive: true });
    const w = (f, rows) => fs.writeFileSync(path.join(dir, f), '﻿' + rows.map((r) => r.map(q).join(';')).join('\r\n'));
    const by = (a, b) => (a.date || '').localeCompare(b.date || '');
    const proof = (id) => { const t = id && data.bank.find((x) => x.id === id); return t ? `${t.date} ${num(t.amount)}` : ''; };
    w(`${y} inkomsten.csv`, [['Datum', 'Nummer', 'Klant', 'Btw-nummer', 'Omschrijving', 'Bedrag', 'Status', 'Betaald op', 'Op de bank', 'Bestand'], ...data.invoices.filter((i) => core.counts(i) && i.date?.startsWith(y)).sort(by).map((i) => [i.date, i.number, clientOf(i)?.company || clientOf(i)?.name, clientOf(i)?.vat, core.invoiceWhat(i), num(core.invoiceTotal(i)), core.statusOf(i)[0], i.paidOn, proof(i.bankId), i.file ? path.basename(i.file) : 'ONTBREEKT'])]);
    w(`${y} uitgaven.csv`, [['Datum', 'Omschrijving', 'Categorie', 'Bedrag', 'Aftrekbaar %', 'Buitenlandse factuur zonder btw', 'Van de bank', 'Bestand', 'Notitie'], ...data.expenses.filter((e) => e.date?.startsWith(y)).sort(by).map((e) => [e.date, e.what, core.catLabel(e.category), num(e.amount), core.deductPct(e.category) * 100, e.rc ? 'Ja' : '', proof(e.bankId) || (/stripe/i.test(e.what) && e.category === 'Bank & payment fees' ? 'Afgehouden door Stripe' : ''), e.file ? path.basename(e.file) : 'ONTBREEKT', e.note])]);
    openPath(dir); return { folder: 'Voor de boekhouder' };
  },
  quit: () => { setTimeout(() => process.exit(0), 200); },
};
async function takeInbox() {
  const sec = secrets().recommand; if (!sec) bad('Koppel eerst Recommand, bij Instellingen.'); let n = 0;
  for (const d of await peppol.inbox(sec)) {
    if (!data.expenses.some((e) => e.peppolId === d.id)) {
      const g = core.guessSupplier(d.supplier, data.expenses), dt = core.isDate(d.date) ? d.date : core.isoToday(), amount = core.round(d.amount);
      const read = { what: g.what || d.supplier, amount, date: dt, category: g.category, rc: d.rc }; let e = null;
      if (d.pdf) { const b = { id: id(), name: `${d.supplier}.pdf`, hash: sha(d.pdf), read, text: d.supplier, at: core.isoToday(), file: path.join('_Waiting', `peppol_${id()}.pdf`) }; fs.mkdirSync(path.join(INV, '_Waiting'), { recursive: true }); fs.writeFileSync(abs(b.file), d.pdf); data.bills.push(b); e = auto.matchBill(data, b, { id, place: mover }); if (!e) { e = { id: id(), date: dt, what: cleanWhat(`${d.supplier} ${d.number}`), amount, category: g.category || '', rc: d.rc, years: 1, note: 'Binnengekomen via Peppol' }; data.expenses.push(e); auto.give(data, b, e, mover); } }
      else { e = { id: id(), date: dt, what: cleanWhat(`${d.supplier} ${d.number}`), amount, category: g.category || '', rc: d.rc, years: 1, note: 'Binnengekomen via Peppol' }; data.expenses.push(e); }
      e.peppolId = d.id; n++; save();
    }
    await peppol.markRead(sec, d.id).catch(() => {});
  }
  return n;
}
const cleanWhat = (s) => str(s.replace(/\s+/g, ' '), 100);
// Open a file or folder in Finder / Explorer / the Linux file manager.
function openPath(p, select = false) { const f = () => {}; if (process.platform === 'darwin') execFile('open', select ? ['-R', p] : [p], f); else if (process.platform === 'win32') execFile('explorer', select ? ['/select,', p] : [p], f); else execFile('xdg-open', [select ? path.dirname(p) : p], f); }
const MUTE = new Set(['vat', 'reveal', 'export', 'quit']);

// ---------- web ----------
const TYPES = { '.html': 'text/html; charset=utf-8', '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' };
const HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`]);
const logoFile = () => ['logo.svg', 'logo.png'].map((f) => path.join(ROOT, 'Data', f)).find((f) => fs.existsSync(f));
const view = () => { const s = secrets(); return { ...data, rev, bills: data.bills.map(({ text, ...b }) => b), today: core.isoToday(), has: { recommand: !!s.recommand, ponto: !!s.ponto, logo: !!logoFile() }, next: core.nextNumber(data), folder: ROOT }; };
const body = (req, max = 40e6) => new Promise((ok, no) => { const a = []; let n = 0; req.on('data', (d) => { n += d.length; if (n > max) { no(Object.assign(new Error('This file is too big (max 40 MB).'), { user: true })); req.destroy(); } else a.push(d); }); req.on('end', () => ok(Buffer.concat(a))); req.on('error', no); });
let chain = Promise.resolve(); // one change at a time

const server = http.createServer(async (req, res) => {
  const send = (code, obj, type = 'application/json') => { const b = Buffer.isBuffer(obj) ? obj : Buffer.from(type === 'application/json' ? JSON.stringify(obj) : obj); res.writeHead(code, { 'Content-Type': type, 'Content-Length': b.length, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Cross-Origin-Resource-Policy': 'same-origin', 'X-Frame-Options': 'SAMEORIGIN' }); res.end(b); };
  try {
    if (!HOSTS.has(req.headers.host)) return send(403, { error: 'Not allowed' });
    const u = new URL(req.url, 'http://localhost'); const o = req.headers.origin;
    if (o && !HOSTS.has(o.replace(/^http:\/\//, ''))) return send(403, { error: 'Not allowed' });
    if (req.method === 'GET') {
      if (u.pathname === '/api/state') return send(200, view());
      if (u.pathname === '/api/ping') return send(200, { app: 'hmb', rev });
      if (u.pathname === '/brand-logo') { const f = logoFile(); return f ? send(200, fs.readFileSync(f), f.endsWith('.svg') ? 'image/svg+xml' : 'image/png') : send(404, 'Geen logo', 'text/plain'); }
      if (u.pathname === '/file') { const x = find({ IN: 'invoices', BILL: 'bills' }[u.searchParams.get('kind')] || 'expenses', u.searchParams.get('id')); if (!x.file || !fs.existsSync(abs(x.file))) return send(404, 'Het bestand staat niet meer in de map.', 'text/plain'); return send(200, fs.readFileSync(abs(x.file)), EXT[path.extname(x.file).toLowerCase()] || 'application/octet-stream'); }
      const rel = u.pathname === '/' ? 'index.html' : u.pathname.slice(1); const p = path.resolve(APP, 'public', rel);
      if (!p.startsWith(path.join(APP, 'public') + path.sep) || !fs.existsSync(p) || !fs.statSync(p).isFile()) return send(404, 'Not found', 'text/plain');
      return send(200, fs.readFileSync(p), TYPES[path.extname(p)] || 'application/octet-stream');
    }
    if (req.method !== 'POST' || req.headers['x-hmb'] !== '1') return send(403, { error: 'Not allowed' });
    const raw = await body(req);
    const run = async () => {
      if (u.pathname === '/api/upload') { const k = u.searchParams.get('kind') === 'IN' ? 'IN' : 'OUT'; const x = find(k === 'IN' ? 'invoices' : 'expenses', u.searchParams.get('id')); if (k === 'IN' && x.lines?.length) bad('Deze factuur heeft al haar pdf.'); upload(k, x, u.searchParams.get('name'), raw); if (k === 'OUT') { delete x.noReceipt; const t = await pdfText(raw); if (t) { const q = core.readReceipt(t); if (q.rc) x.rc = true; if (!x.category && q.category) x.category = q.category; } } save(); return { rc: !!x.rc }; }
      if (u.pathname === '/api/intake') { const q = await intake(u.searchParams.get('name'), raw); pilot(); save(); return q; }
      if (u.pathname === '/api/bank-csv') { const r = { added: bank.merge(data.bank, bank.parseCsv(raw)) }; pilot(); save(); return r; }
      const name = u.pathname.replace('/api/', ''); if (!Object.hasOwn(A, name)) bad('Onbekende actie.');
      const before = JSON.stringify(data);
      try { const r = await A[name](raw.length ? JSON.parse(raw) : {}); if (!MUTE.has(name)) { if (name !== 'settings') pilot(); save(); } return r || {}; }
      catch (e) { const sending = name === 'peppol-send'; if (!sending && !MUTE.has(name) && name !== 'peppol-inbox') data = JSON.parse(before); else save(); throw e; }
    };
    const job = chain.then(run); chain = job.catch(() => {});
    send(200, await job);
  } catch (e) { if (!e.user && !e.failure && !e.status) console.error(new Date().toISOString(), e.message); if (!res.headersSent) send(400, { error: e.message || 'Something went wrong.' }); }
});

// ---------- by itself ----------
const later = (fn) => { const job = chain.then(fn); chain = job.catch((e) => console.error(new Date().toISOString(), e.message)); return job; };
async function lookAround() {
  const s = secrets(), st = { at: new Date().toISOString() };
  if (s.ponto) try { const r = await bank.pontoSync(s.ponto, new Set(data.bank.map((t) => t.id))); await later(() => { bank.merge(data.bank, r.txs); data.settings.bank = { accounts: r.accounts, at: st.at }; }); } catch (e) { st.bank = e.message; }
  if (s.recommand) try { await later(takeInbox); } catch (e) { st.peppol = e.message; }
  if (s.ponto || s.recommand) await later(() => { data.checked = st; pilot(); save(); });
}
const sizes = new Map();
function watchDrop() {
  let list = []; try { list = fs.readdirSync(DROP); } catch { return; }
  for (const f of list) {
    const p = path.join(DROP, f); if (f.startsWith('.') || !EXT[path.extname(f).toLowerCase()]) continue;
    let st; try { st = fs.statSync(p); } catch { continue; } if (!st.isFile() || !st.size || st.size > 40e6) continue;
    const key = `${st.size}|${st.mtimeMs}`; if (sizes.get(f) !== key) { sizes.set(f, key); continue; } sizes.set(f, 'busy');
    later(async () => { if (!fs.existsSync(p)) return; const r = await intake(f, fs.readFileSync(p)); if (r.result === 'double') { fs.mkdirSync(path.join(INV, '_Removed'), { recursive: true }); fs.renameSync(p, path.join(INV, '_Removed', `${Date.now()} ${f}`)); } else fs.rmSync(p); pilot(); save(); sizes.delete(f); });
  }
}

load();
// Put every file in the current folder structure: Invoices/<year>/<Inkomsten|Uitgaven>/<quarter>/<date>_..._<amount>EUR
try {
  let moved = 0; for (const [k, col] of [['IN', 'invoices'], ['OUT', 'expenses']]) for (const o of data[col]) { const before = o.file; if (before) { refile(k, o); if (o.file !== before) moved++; } }
  for (const y of fs.existsSync(INV) ? fs.readdirSync(INV) : []) for (const old of ['Income', 'Expenses']) { const d = path.join(INV, y, old); try { if (fs.existsSync(d) && !fs.readdirSync(d).filter((f) => !f.startsWith('.')).length) fs.rmSync(d, { recursive: true }); } catch {} }
  if (moved) { console.log(`${moved} files put in the new folders`); save(); }
} catch (e) { console.error('refile', e.message); }
server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? 'Already running.' : e.message); process.exit(e.code === 'EADDRINUSE' ? 0 : 1); });
server.listen(PORT, '127.0.0.1', () => { console.log(`Ready: http://localhost:${PORT}`); pilot(); save(); setTimeout(lookAround, 2500); setInterval(lookAround, 60 * 60 * 1000); setInterval(watchDrop, Number(process.env.HMB_TICK || 3000)); });
