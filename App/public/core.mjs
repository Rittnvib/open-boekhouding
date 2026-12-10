// Shared rules: money, file names, totals, taxes, matching. Used by the server and by the screen.

export const CATEGORIES = [
  ['Software & hosting', 1], ['Advertising', 1], ['Materials & equipment', 1], ['Books & courses', 1],
  ['Office & postage', 1], ['Bank & payment fees', 1], ['Start-up & admin', 1], ['Transport', 1],
  ['Social contributions', 1], ['Restaurant & coffee', 0.69], ['Sport & health (risky)', 0], ['Private', 0],
];
export const deductPct = (cat) => (CATEGORIES.find((c) => c[0] === cat) || [0, 1])[1];
// Dutch names for the screen. The English names stay inside the data, so nothing old breaks.
export const CAT_NL = { 'Software & hosting': 'Software & hosting', Advertising: 'Reclame', 'Materials & equipment': 'Materiaal & toestellen', 'Books & courses': 'Boeken & cursussen', 'Office & postage': 'Kantoor & post', 'Bank & payment fees': 'Bank- & betaalkosten', 'Start-up & admin': 'Opstart & administratie', Transport: 'Vervoer', 'Social contributions': 'Sociale bijdragen', 'Restaurant & coffee': 'Restaurant & koffie', 'Sport & health (risky)': 'Sport & gezondheid (risicovol)', Private: 'Privé' };
export const catLabel = (c) => CAT_NL[c] || c || '';

export const round = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
export const money = (n) => { n = round(n || 0); return (n < 0 ? '-' : '') + new Intl.NumberFormat('nl-BE', { style: 'currency', currency: 'EUR' }).format(Math.abs(n)).replace(/\u00a0|\u202f/g, ' '); };
export const isoToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const addDays = (iso, n) => { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const niceDate = (iso, lang = 'nl-BE') => iso ? new Date(iso + 'T12:00:00').toLocaleDateString(lang, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
export const quarterOf = (iso) => `${iso.slice(0, 4)} Q${Math.ceil(Number(iso.slice(5, 7)) / 3)}`;
export const parseAmount = (v) => {
  if (typeof v === 'number') return v;
  let s = String(v ?? '').replace(/[^\d,.\-]/g, '');
  if (!s) return NaN;
  const c = s.lastIndexOf(','), p = s.lastIndexOf('.');
  if (c > p) s = s.replace(/\./g, '').replace(',', '.');
  else if (p > c && c >= 0) s = s.replace(/,/g, '');
  else if (p >= 0 && (s.match(/\./g).length > 1 || /^-?\d{1,3}\.\d{3}$/.test(s))) s = s.replace(/\./g, '');
  return Number(s);
};
export const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') && !isNaN(new Date(s + 'T12:00:00')) && addDays(s, 0) === s;

// ---------- invoices ----------
export const lineTotal = (l) => round((Number(l.qty) || 0) * (Number(l.price) || 0));
export const invoiceTotal = (inv) => inv.lines?.length ? round(inv.lines.reduce((s, l) => s + lineTotal(l), 0)) * (inv.credit ? -1 : 1) : round(inv.total || 0);
export const invoiceWhat = (inv) => inv.lines?.length ? inv.lines.map((l) => l.desc).filter(Boolean).join(' + ') : (inv.what || '');
// An invoice counts as income when it is real: not a draft and not waiting for a check.
export const counts = (inv) => inv.status !== 'draft' && inv.status !== 'check';
export const isLate = (inv) => inv.status === 'sent' && inv.due && inv.due < isoToday();
export function statusOf(inv) {
  if (inv.status === 'check') return ['Nakijken', 'bad'];
  if (inv.status === 'draft') return ['Concept', 'plain'];
  if (inv.status === 'paid') return ['Betaald', 'good'];
  if (inv.credit) return ['Creditnota', 'plain'];
  if (inv.status === 'ready') return ['Nog niet verstuurd', 'blue'];
  if (isLate(inv)) return ['Te laat', 'bad'];
  return ['Wacht op betaling', 'blue'];
}
export function nextNumber(data, date) {
  const y = (date || isoToday()).slice(0, 4);
  let max = data.settings.numberStart?.[y] ? data.settings.numberStart[y] - 1 : 0;
  for (const i of data.invoices) { const m = new RegExp(`^${y}-(\\d+)$`).exec(i.number || ''); if (m) max = Math.max(max, Number(m[1])); }
  return `${y}-${String(max + 1).padStart(3, '0')}`;
}

// ---------- files ----------
export const cleanName = (s) => String(s || '').normalize('NFC').replace(/[^\p{L}\p{N} .]+/gu, '-').replace(/-+/g, '-').replace(/\s+/g, ' ').replace(/(^[-. ]+|[-. ]+$)/g, '').slice(0, 80).replace(/[-. ]+$/, '');
// 2026-10-02_IN_2026-002_Klant_Website_1800.00EUR  /  2026-11-27_UIT_Software abonnement_21.78EUR
export function fileName(kind, o) {
  const amt = Math.abs(kind === 'IN' ? invoiceTotal(o) : o.amount).toFixed(2);
  const parts = kind === 'IN' ? [o.number, o.clientName, invoiceWhat(o)] : [o.what];
  const mid = parts.map(cleanName).filter(Boolean).join('_').slice(0, 120);
  return `${o.date || 'GEEN DATUM'}_${kind === 'IN' ? 'IN' : 'UIT'}_${mid || 'zonder naam'}_${amt}EUR`;
}
export const QUARTER_DIR = ['Q1 jan-mrt', 'Q2 apr-jun', 'Q3 jul-sep', 'Q4 okt-dec'];

// ---------- totals ----------
export function totals(data, year) {
  const y = String(year);
  const inc = data.invoices.filter((i) => counts(i) && i.date?.startsWith(y));
  const exp = data.expenses.filter((e) => e.date?.startsWith(y));
  const income = round(inc.reduce((s, i) => s + invoiceTotal(i), 0));
  const expenses = round(exp.reduce((s, e) => s + e.amount, 0));
  const months = Array.from({ length: 12 }, (_, m) => {
    const p = `${y}-${String(m + 1).padStart(2, '0')}`;
    return { income: round(inc.filter((i) => i.date.startsWith(p)).reduce((s, i) => s + invoiceTotal(i), 0)), expenses: round(exp.filter((e) => e.date.startsWith(p)).reduce((s, e) => s + e.amount, 0)) };
  });
  const open = round(inc.filter((i) => i.status === 'sent' || i.status === 'ready').reduce((s, i) => s + invoiceTotal(i), 0));
  const deductible = round(exp.filter((e) => e.category !== 'Social contributions').reduce((s, e) => s + round(e.amount * deductPct(e.category) / (e.years > 1 ? e.years : 1)), 0));
  const socialPaid = round(exp.filter((e) => e.category === 'Social contributions').reduce((s, e) => s + e.amount, 0));
  return { income, expenses, profit: round(income - expenses), open, months, deductible, socialPaid };
}

// ---------- taxes (Belgian self-employed, main occupation) ----------
// ESTIMATES ONLY. Check the amounts every year (FOD Financiën, your social insurance fund) and update TAX.
const BR = [[16720, 0.25], [29510, 0.40], [51070, 0.45], [Infinity, 0.50]];
const BASE = { rate: 0.205, fee: 0.0395, studentFree: 8687.04, primoMin: 8972.07, normMin: 17374.08, flatMax: 6070, vat: 25000 };
export const TAX = {
  2026: { ...BASE, taxFree: 11550, dedPct: 0, dedMax: 0 },
  2027: { ...BASE, taxFree: 11650, dedPct: 0.10, dedMax: 620 },
};
// Your own situation, from Settings: status ('primo' = first 4 years, 'normal', 'student'), other wage income, VAT limit (lower if you start mid-year).
const taxFor = (y) => TAX[y] || TAX[Math.max(...Object.keys(TAX).map(Number))]; // unknown year → latest known amounts
let P = { status: 'primo', wage: 0, vatLimit: 0 };
export const setProfile = (s = {}) => { P = { status: ['primo', 'normal', 'student'].includes(s.taxStatus) ? s.taxStatus : 'primo', wage: Number(s.otherWage) || 0, vatLimit: Number(s.vatLimit) || 0 }; };
export function contributions(year, N) {
  const t = taxFor(year); const ann = Math.max(0, N); let s = 0;
  for (let q = 0; q < 4; q++) {
    let b;
    if (P.status === 'student') b = ann < t.studentFree ? 0 : ann >= t.normMin ? ann : ann - t.studentFree;
    else b = Math.max(ann, P.status === 'primo' ? t.primoMin : t.normMin);
    s += b * t.rate / 4;
  }
  return round(s * (1 + t.fee));
}
export function incomeTax(year, N) {
  const t = taxFor(year); const base = Math.max(0, N - Math.min(t.dedMax, N * t.dedPct)) + P.wage * 0.7;
  let tax = 0, from = 0; for (const [to, r] of BR) { if (base > from) tax += (Math.min(base, to) - from) * r; from = to; }
  return round(Math.max(0, tax - t.taxFree * 0.25) * 1.08);
}
// What a year costs, given all income and the deductible costs without social contributions.
export function forecast(year, revenue, realCosts) {
  const t = taxFor(year); if (!t) return null;
  let best = null;
  for (const method of ['flat', 'real']) {
    let L = 0, N = 0;
    for (let k = 0; k < 80; k++) {
      N = Math.max(0, revenue - L - (method === 'flat' ? Math.min(t.flatMax, 0.3 * Math.max(0, revenue - L)) : realCosts));
      L = contributions(year, N);
    }
    const r = { method, N: round(N), social: L, tax: incomeTax(year, N) };
    if (!best || r.social + r.tax < best.social + best.tax) best = r;
  }
  const limit = P.vatLimit || t.vat; best.vatRoom = round(limit - revenue); best.vatLimit = limit; return best;
}
// How much extra can be invoiced before social contributions go up.
export function freeRoom(year, revenue, realCosts) {
  const base = forecast(year, revenue, realCosts); if (!base) return 0;
  if (base.social > forecast(year, 0, 0).social + 0.01) return 0;
  let lo = 0, hi = 100000;
  for (let k = 0; k < 60; k++) { const m = (lo + hi) / 2; if (forecast(year, revenue + m, realCosts).social <= base.social + 0.01) lo = m; else hi = m; }
  return Math.floor(lo);
}
export function euQuarter(data, q) {
  const rows = {};
  for (const i of data.invoices) {
    const c = data.clients.find((x) => x.id === i.clientId);
    if (!counts(i) || !i.date || quarterOf(i.date) !== q || c?.kind !== 'eu') continue;
    (rows[c.id] ||= { client: c, amount: 0 }).amount = round((rows[c.id]?.amount || 0) + invoiceTotal(i));
  }
  return Object.values(rows);
}
export const foreignQuarter = (data, q) => data.expenses.filter((e) => e.rc && e.date && quarterOf(e.date) === q);
export const foreignVat = (data, q) => round(foreignQuarter(data, q).reduce((s, e) => s + e.amount, 0) * 0.21);
export function todoAmount(data, t) { const m = /^Special VAT return (\d{4} Q\d)$/.exec(t.what); return m ? foreignVat(data, m[1]) : t.amount; }

// ---------- suppliers ----------
const SUPPLIERS = [ // [pattern on bank text or receipt, nice name, category]. Add your own suppliers here.
  [/anthropic|claude(\.ai)?\b/i, 'Claude', 'Software & hosting'], [/openai|chatgpt/i, 'ChatGPT', 'Software & hosting'], [/hostinger/i, 'Hostinger', 'Software & hosting'],
  [/supabase|vercel|github|cloudflare|canva|adobe|figma|notion|google (one|workspace|cloud)|microsoft|apple\.com|dropbox|shopify/i, null, 'Software & hosting'],
  [/meta platforms|facebook|facebk|meta ?ads/i, 'Meta ads', 'Advertising'], [/google ads/i, 'Google ads', 'Advertising'], [/linkedin/i, 'LinkedIn', 'Advertising'],
  [/stripe/i, 'Stripe fees', 'Bank & payment fees'], [/mollie/i, 'Mollie fees', 'Bank & payment fees'], [/recommand/i, 'Recommand', 'Software & hosting'], [/ponto|isabel group/i, 'Ponto', 'Bank & payment fees'],
  [/amazon/i, 'Amazon', 'Materials & equipment'], [/bol\.com/i, 'bol.com', 'Materials & equipment'],
  [/ondernemingsloket/i, 'Ondernemingsloket', 'Start-up & admin'], [/liantis|xerius|acerta|securex|partena|group s\b|ucm|avixi|zenito/i, 'Sociale bijdragen', 'Social contributions'], [/bpost/i, 'Bpost', 'Office & postage'], [/basic.?fit|fitness|gym\b/i, null, 'Sport & health (risky)'],
  [/nmbs|sncb|de lijn|parking|q8|shell|totalenergies|esso|lukoil/i, null, 'Transport'], [/coolblue|mediamarkt|aliexpress|vanden ?borre|krefel/i, null, 'Materials & equipment'],
  [/starbucks|koffie|coffee|restaurant|brasserie/i, null, 'Restaurant & coffee'],
];
export function guessSupplier(text, expenses = []) {
  for (const [re, name, cat] of SUPPLIERS) { const m = re.exec(text); if (m) return { what: name || m[0], category: cat }; }
  const low = text.toLowerCase();
  const prev = [...expenses].reverse().find((e) => { const w = (e.what || '').toLowerCase().split(/[\s,0-9]+/)[0]; return w.length > 4 && low.includes(w); });
  return prev ? { what: prev.what, category: prev.category } : {};
}

// ---------- reading a receipt ----------
const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const MNL = { januari: 1, februari: 2, maart: 3, april: 4, mei: 5, juni: 6, juli: 7, augustus: 8, september: 9, oktober: 10, november: 11, december: 12, january: 1, february: 2, march: 3, may: 5, june: 6, july: 7, august: 8, october: 10 };
const monthNo = (w) => MNL[w.toLowerCase()] || (MONTHS.indexOf(w.slice(0, 3).toLowerCase()) + 1) || ({ mrt: 3, mei: 5, okt: 10 })[w.slice(0, 3).toLowerCase()] || 0;
export function findDate(text) {
  const out = []; const push = (y, m, d, i) => { const s = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; if (isDate(s) && s >= '2024-01-01' && s <= addDays(isoToday(), 31)) out.push([s, i]); };
  let m; const a = /\b(\d{1,2})[\s.\/-]+(\d{1,2}|[A-Za-z]{3,9})\.?[\s.\/,-]+(20\d{2})\b/g;
  while ((m = a.exec(text))) push(+m[3], /\d/.test(m[2]) ? +m[2] : monthNo(m[2]), +m[1], m.index);
  const b = /\b([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(20\d{2})\b/g; while ((m = b.exec(text))) push(+m[3], monthNo(m[1]), +m[2], m.index);
  const c = /\b(20\d{2})-(\d{2})-(\d{2})\b/g; while ((m = c.exec(text))) push(+m[1], +m[2], +m[3], m.index);
  if (!out.length) return '';
  out.sort((x, y) => x[1] - y[1]);
  const lab = out.filter(([, i]) => /(factuurdatum|invoice date|date of issue|besteldatum|orderdatum|payment date|data de emiss)([^\n]*|\s*)$/i.test(text.slice(Math.max(0, i - 40), i)) && !/(verval|due|next billing|lever)/i.test(text.slice(Math.max(0, i - 22), i)));
  return (lab.length ? lab : out).map((x) => x[0]).sort()[0];
}
export function readReceipt(text, expenses = []) {
  const r = { ...guessSupplier(text, expenses) };
  const d = findDate(text); if (d) r.date = d;
  const usd = /\$\s?\d|\bUSD\b/.test(text) && !/€\s?\d|\d\s?€|EUR\s?\d/.test(text);
  const num = '(?:€|EUR)?\\s*(\\d{1,3}(?:[. ]\\d{3})*(?:[.,]\\d{2})|\\d+[.,]\\d{2})\\s*(?:€|EUR)?';
  const found = [];
  for (const [re, w] of [['(?:te betalen(?: bedrag)?|totaal te betalen|amount due|amount paid|montante devido|te betalen bedrag|totaalbedrag|totaalprijs|totaal factuur|totaal incl[^\\d€]{0,12}|bedrag incl[^\\d€]{0,12}|grand total|invoice amount)', 3], ['(?:\\btotal\\b|\\btotaal\\b)', 2]]) {
    const g = new RegExp(re + '[^\\d]{0,25}' + num, 'gi'); let m; while ((m = g.exec(text))) { const v = parseAmount(m[1]); if (v > 0 && !(w === 3 ? /excl|sub/i : /excl|sub|vat|btw/i).test(text.slice(Math.max(0, m.index - 4), m.index + m[0].length - m[1].length))) found.push([w, v]); }
  }
  if (found.length) { const top = Math.max(...found.map((f) => f[0])); r.amount = Math.max(...found.filter((f) => f[0] === top).map((f) => f[1])); }
  else { const g = new RegExp('€\\s*(\\d+(?:[.,]\\d{3})*[.,]\\d{2})', 'g'); let m, v = 0; while ((m = g.exec(text))) v = Math.max(v, parseAmount(m[1])); if (v) r.amount = v; }
  if (usd) { r.usd = r.amount || true; delete r.amount; }
  r.rc = /reverse[- ]charge|article 196|btw verlegd|verlegd naar|tax to be paid on reverse|autoliquida/i.test(text);
  return r;
}

// ---------- bank: what is this payment? ----------
export const norm = (v) => String(v || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const days = (a, b) => Math.round((new Date(a + 'T12:00:00') - new Date(b + 'T12:00:00')) / 864e5);
export const daysBetween = days;
const squash = (v) => norm(v).replace(/[^a-z0-9]/g, '');
const WEAK = new Set('betaling payment website instituto studio salon hair concept media kapper factuur invoice maandelijks abonnement boek stripe'.split(' '));
const words = (v) => norm(v).split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !WEAK.has(w) && !/^\d+$/.test(w));
export const txText = (tx) => norm(`${tx.name} ${tx.info}`);
const clientHit = (data, i, text) => { const c = data.clients.find((x) => x.id === i.clientId); if (!c) return false; const w = words(`${c.name} ${c.company}`); return (c.bankNames || []).some((n) => n && text.includes(n)) || w.some((x) => new RegExp(`\\b${x}\\b`).test(text)); };
const numberHit = (i, text) => { const n = squash(i.number); return n.length >= 6 && squash(text).includes(n); };
// Money to or from your own account. Only the first words count: card payments end with your own name as card holder.
export const isOwn = (data, tx) => { const w = words(data.settings.name); const first = norm(tx.name).split(/[^a-z]+/).filter(Boolean).slice(0, w.length); return w.length > 1 && w.every((x) => first.includes(x)); };
// A short, readable name for a bank payment: "ANTHROPIC* CLAUDE SUB IED04 … Betaling met …" -> "Anthropic Claude Sub"
export const txLabel = (tx) => { if (tx.amount > 0 && /stripe/i.test(tx.name || '')) return 'Stripe-uitbetaling'; const g = guessSupplier(String(tx.name || '')); if (g.what && /[a-z]/.test(g.what)) return g.what; let s = String(tx.name || '').split(/\s+(betaling|instantoverschrijving|overschrijving|europese|domiciliering|bancontact)\b/i)[0]; s = s.replace(/[*]/g, ' ').replace(/\b(IED\d+|[A-Z]{2}\d{4,}\w*|\d{4,}\w*|NV|BV|B\.V\.|INC\.?|LTD)\b.*$/i, '').replace(/\s+/g, ' ').trim(); return nice(s || tx.name || 'Betaling').slice(0, 42); };
const eq = (a, b) => Math.abs(a - b) < 0.011;
function* subsets(list, max = 3) { const n = Math.min(list.length, 12); for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { yield [list[a], list[b]]; if (max > 2) for (let c = b + 1; c < n; c++) yield [list[a], list[b], list[c]]; } }

// Money in: which invoice is it?
export function invoiceFor(data, tx) {
  const text = txText(tx);
  const pool = data.invoices.filter((i) => !i.credit && !i.bankId && i.date && ((['sent', 'ready'].includes(i.status) && i.date <= addDays(tx.date, 3)) || (i.status === 'paid' && i.paidOn && Math.abs(days(i.paidOn, tx.date)) <= 8)))
    .map((i) => ({ i, s: (numberHit(i, text) ? 3 : 0) + (clientHit(data, i, text) ? 2 : 0) })).sort((a, b) => b.s - a.s || a.i.date.localeCompare(b.i.date));
  const exact = pool.filter((x) => eq(invoiceTotal(x.i), tx.amount));
  if (exact.length && exact[0].s > 0) return { ids: [exact[0].i.id], sure: true };
  const named = pool.filter((x) => x.s > 0);
  for (const set of subsets(named)) if (set.every((x) => x.i.clientId === set[0].i.clientId) && eq(set.reduce((t, x) => t + invoiceTotal(x.i), 0), tx.amount)) return { ids: set.map((x) => x.i.id), sure: true };
  if (/stripe/.test(text)) { // Stripe keeps its fee, so a little less arrives
    const st = pool.filter((x) => x.i.outside && days(tx.date, x.i.date) >= -1 && days(tx.date, x.i.paidOn || x.i.date) <= 21).map((x) => ({ ...x, d: invoiceTotal(x.i) - tx.amount })).filter((x) => x.d > -0.01 && x.d <= invoiceTotal(x.i) * 0.045 + 0.6);
    const far = (x) => Math.abs(days(tx.date, x.i.paidOn || x.i.date)); st.sort((a, b) => far(a) - far(b));
    if (st.length) return { ids: [st[0].i.id], sure: far(st[0]) <= 8 && (st.length === 1 || far(st[1]) > 8), fee: true };
  }
  if (exact.length === 1) return { ids: [exact[0].i.id], sure: false };
  return named.length === 1 && !exact.length ? null : exact.length ? { ids: [exact[0].i.id], sure: false } : null;
}
// Money out: did we already add this expense?
export function expenseFor(data, tx) {
  const amount = -tx.amount, text = txText(tx); const g = guessSupplier(text);
  const hit = (e) => words(e.what).some((w) => text.includes(w)) || (g.what && guessSupplier(e.what).what === g.what) || (e.bankName && e.bankName === norm(tx.name));
  const pool = data.expenses.filter((e) => !e.bankId && Math.abs(days(e.date, tx.date)) <= 12).map((e) => ({ e, h: hit(e), d: Math.abs(days(e.date, tx.date)) })).sort((a, b) => b.h - a.h || a.d - b.d);
  const exact = pool.filter((x) => eq(x.e.amount, amount));
  if (exact.length) return { id: exact[0].e.id, sure: exact[0].h || (exact.length === 1 && exact[0].d <= 5) };
  const near = pool.find((x) => x.h && Math.abs(x.e.amount - amount) <= Math.max(1, amount * 0.1)); return near ? { id: near.e.id, sure: false } : null;
}
// The plan for one payment: { do: 'invoice' | 'expense' | 'create' | 'ignore' | 'ask' }
export function plan(data, tx) {
  if (isOwn(data, tx)) return { do: 'ignore', why: 'own' };
  if (tx.amount > 0) { const f = invoiceFor(data, tx); return f ? (f.sure ? { do: 'invoice', ...f } : { do: 'ask', hint: f }) : { do: 'ask' }; }
  const f = expenseFor(data, tx); if (f) return f.sure ? { do: 'expense', id: f.id } : { do: 'ask', hint: f };
  const n = norm(tx.name); const before = n && [...data.bank].find((t) => t.id !== tx.id && norm(t.name) === n && t.match?.type === 'ignore' && t.match.byUser);
  const used = n && [...data.expenses].reverse().find((e) => e.bankName === n);
  if (before && !used) return { do: 'ignore', why: 'before' };
  if (/geldopname|cash withdrawal|bancontact atm/.test(txText(tx))) return { do: 'ask' };
  if (used) return { do: 'create', what: used.what.replace(/\s+\d+$/, ''), category: used.category, noReceipt: !!used.noReceipt && used.category === 'Bank & payment fees' };
  if (/\b(kbc)\b.*(bijdrage|kost|tarief|kaart)|beheerskost|rekeningkost/.test(txText(tx)) && Math.abs(tx.amount) < 80) return { do: 'create', what: 'KBC kosten', category: 'Bank & payment fees', noReceipt: true };
  const g = guessSupplier(`${tx.name} ${tx.info}`); return g.category ? { do: 'create', what: nice(g.what), category: g.category } : { do: 'ask' };
}
export const nice = (s) => { s = String(s || '').trim(); return s === s.toUpperCase() ? s.toLowerCase().replace(/(^|\s)\p{L}/gu, (m) => m.toUpperCase()) : s; };
// A bill (PDF): which expense does it belong to?
export function billFor(data, r, text) {
  const t = norm(text); const pool = data.expenses.filter((e) => !e.file && !e.credit).map((e) => ({ e, d: r.date ? Math.abs(days(e.date, r.date)) : 99, h: (r.what && guessSupplier(e.what).what === r.what) || words(e.what).some((w) => t.includes(w)) }));
  const exact = pool.filter((x) => r.amount && eq(x.e.amount, r.amount) && x.d <= 20).sort((a, b) => b.h - a.h || a.d - b.d);
  if (exact.length && (exact[0].h || exact[0].d <= 6)) return exact[0].e.id;
  if (typeof r.usd === 'number') { const u = pool.filter((x) => x.h && x.d <= 8 && x.e.amount >= r.usd * 0.75 && x.e.amount <= r.usd * 1.12).sort((a, b) => a.d - b.d); if (u.length) return u[0].e.id; }
  return null;
}
// Is this PDF one of your own invoices to a client? (It mentions your business name.)
export function ownInvoice(data, text, r) {
  const t = norm(text); const me = norm(data.settings.company || ''); if (me.length < 3 || !t.includes(me)) return null;
  const c = data.clients.find((x) => (x.vat && squash(text).includes(squash(x.vat).slice(2)) && squash(x.vat).length > 8) || (x.email && t.includes(norm(x.email)))) || data.clients.find((x) => words(`${x.name} ${x.company}`).filter((w) => new RegExp(`\\b${w}\\b`).test(t)).length >= 2);
  const same = data.invoices.filter((i) => i.number && numberHit(i, text) && (!c || i.clientId === c.id));
  if (same.length) { const free = same.find((i) => !i.file); return free ? { id: free.id } : { double: true }; }
  if (!c) return null;
  const open = data.invoices.find((i) => !i.file && i.clientId === c.id && !i.number && ['paid', 'sent'].includes(i.status) && r.amount && eq(invoiceTotal(i), r.amount)); if (open) return { id: open.id };
  const num = /(?:factuurnummer|numero da fatura|invoice number|factuur|fatura)[^\w]{0,6}([A-Z0-9]{2,10}-\d{3,5})/i.exec(text.normalize('NFD').replace(/[̀-ͯ]/g, ''))?.[1] || '';
  return /^[a-z0-9]{8}-/i.test(num) && r.amount ? { add: { clientId: c.id, number: num, total: r.amount } } : null;
}
export const needsInvoice = (e) => !e.file && !e.noReceipt;

// ---------- clients ----------
export const KINDS = { be: 'Bedrijf in België', eu: 'Bedrijf in een ander EU-land', private: 'Particulier', world: 'Bedrijf buiten de EU' };
export const clientMissing = (c) => {
  const m = []; if (!c.company && !c.name) m.push('naam'); if (!c.street) m.push('straat'); if (!c.zip && c.kind !== 'world') m.push('postcode'); if (!c.city) m.push('gemeente');
  if ((c.kind === 'be' || c.kind === 'eu') && !c.vat) m.push('btw-nummer'); return m;
};
export const peppolId = (c) => { const d = String(c.vat || '').replace(/\D/g, ''); return c.kind === 'be' && d.length >= 9 ? '0208:' + d.padStart(10, '0') : ''; };
export const validBE = (vat) => { const d = String(vat || '').replace(/\D/g, '').padStart(10, '0'); return d.length === 10 && 97 - (Number(d.slice(0, 8)) % 97) === Number(d.slice(8)); };
export function validIban(s) {
  s = String(s || '').replace(/\s/g, '').toUpperCase(); if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false;
  let r = 0; for (const ch of s.slice(4) + s.slice(0, 4)) { const v = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55); for (const x of v) r = (r * 10 + +x) % 97; } return r === 1;
}
export const LEGAL_EXEMPT = 'Bijzondere vrijstellingsregeling kleine ondernemingen';
export const vatNote = (client, settings) => client?.kind === 'eu' ? 'Btw verlegd – artikel 196 Btw-richtlijn 2006/112/EG' : client?.kind === 'world' ? 'Niet onderworpen aan Belgische btw: plaats van de dienst buiten de EU' : (settings.vatNote || LEGAL_EXEMPT);
// Everything Belgian law asks on an invoice. Returns what is still missing, in plain Dutch.
export function legalMissing(inv, client, s) {
  const m = [];
  for (const [k, l] of [['company', 'je bedrijfsnaam'], ['street', 'je straat'], ['zip', 'je postcode'], ['city', 'je gemeente'], ['vat', 'je btw-nummer']]) if (!s[k]) m.push(l + ' (Instellingen)');
  if (!client) m.push('een klant'); else for (const x of clientMissing(client)) m.push(`${x} van ${client.name}`);
  if (!inv.date) m.push('de factuurdatum');
  const ls = (inv.lines || []).filter((l) => l.desc || l.price);
  if (!ls.length) m.push('minstens één lijn'); else if (ls.some((l) => !l.desc || !(Number(l.qty) > 0) || !isFinite(Number(l.price)))) m.push('omschrijving, aantal en prijs op elke lijn');
  return m;
}

// ---------- Dutch names for to-dos (the English name stays in the data) ----------
const TODO_NL = [[/^EU declaration (.+)$/, 'Intracommunautaire opgave $1'], [/^Special VAT return (.+)$/, 'Bijzondere btw-aangifte $1'], [/^Social contributions (\d{4} Q\d)$/, 'Sociale bijdragen $1'], [/^Yearly client listing (\d{4})$/, 'Jaarlijkse klantenlisting $1'], [/^Tax return (\d{4})$/, 'Belastingaangifte $1']];
export const todoLabel = (w) => { for (const [re, nl] of TODO_NL) if (re.test(w)) return w.replace(re, nl); return w; };
