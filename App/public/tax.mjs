// Taxes, social contributions and VAT for a Belgian sole trader (eenmanszaak) under the small business VAT exemption.
// ESTIMATES ONLY. Every amount below has a source in SOURCES. Amounts marked "Schatting" are not published yet.
// Update RULES every January: add the new year and set sure: true once the amounts are official.
//
// Your own situation comes from Instellingen (settings):
//   taxStatus  'primo' (starter, first 4 quarters), 'normal' (main occupation) or 'student' (student-zelfstandige)
//   startDate  first day as self-employed (ISO date). Used for the quarters you were active and the VAT limit in your first year.
//   otherWage  other wage income per year (job, student job), gross taxable
//   muni       municipal surcharge in % (gemeentebelasting, default 7)
//   socCharged { year: amount }: what your social insurance fund charges you for that year (optional, from your fund's letter)
//   vatLimit   your own VAT limit, if you know it (empty = calculated)
//   plan       { year, rNext, kNext, open, payOpen }: what you expect next year, set on the Belastingen page
import { round, totals, counts, invoiceTotal } from './core.mjs';

const SOC = { rate: 0.205, rate2: 0.1416, cap1: 75024.54, cap2: 110562.42, studentFree: 8687.03, primoMin: 8972.07, normMin: 17374.08, fee: 0.0395, starter: 118.52 };
const BRACKETS = [[16720, 0.25], [29510, 0.40], [51070, 0.45], [Infinity, 0.50]];
export const RULES = {
  2026: { sure: true, soc: SOC, tax: { free: 11550, br: BRACKETS, flat: 0.30, flatMax: 6070, entPct: 0, entMax: 0 }, vat: 25000, dep: 12300, depStudent: 7010 },
  2027: { sure: false, soc: SOC, tax: { free: 11655, br: BRACKETS, flat: 0.30, flatMax: 6070, entPct: 0.10, entMax: 620 }, vat: 26000, dep: 12300, depStudent: 7010 },
};
export const Q_LABEL = { student: 'Student-zelfstandige', primo: 'Primostarter', normal: 'Hoofdberoep' };

// ---------- your profile ----------
export function profile(s = {}) {
  const start = /^\d{4}-\d{2}-\d{2}$/.test(s.startDate || '') ? s.startDate : null;
  const muni = s.muni === undefined || s.muni === '' || s.muni === null ? 7 : Math.max(0, Math.min(15, Number(s.muni) || 0));
  return { status: ['primo', 'normal', 'student'].includes(s.taxStatus) ? s.taxStatus : 'primo', start, wage: Number(s.otherWage) || 0, muni: muni / 100, charged: s.socCharged && typeof s.socCharged === 'object' ? s.socCharged : {}, vatLimit: Number(s.vatLimit) || 0 };
}
const qIndex = (iso) => Number(iso.slice(0, 4)) * 4 + Math.ceil(Number(iso.slice(5, 7)) / 3) - 1;
// Kind of each quarter you were active in year y.
export function quarterKinds(y, p) {
  const first = p.start ? qIndex(p.start) : null, out = [];
  for (let q = 0; q < 4; q++) {
    const qi = Number(y) * 4 + q; if (first !== null && qi < first) continue;
    out.push(p.status === 'student' ? 'student' : p.status === 'normal' ? 'normal' : first === null || qi - first < 4 ? 'primo' : 'normal');
  }
  return out;
}
export const startsIn = (y, p) => !!p.start && p.start.startsWith(String(y));
export function vatLimit(y, p) {
  if (p.vatLimit) return { limit: p.vatLimit, how: 'je eigen grens uit Instellingen' };
  const full = RULES[y].vat; if (!startsIn(y, p)) return { limit: full, how: `${fmt(full)} per jaar` };
  const days = Math.round((Date.UTC(Number(y), 11, 31) - Date.UTC(Number(y), Number(p.start.slice(5, 7)) - 1, Number(p.start.slice(8, 10)))) / 864e5) + 1;
  return { limit: round(full * days / 365), how: `${fmt(full)} × ${days}/365: je startte dit jaar` };
}
const fmt = (n) => '€ ' + Math.round(n).toLocaleString('nl-BE');

// ---------- social contributions ----------
const onBase = (s, b) => Math.min(b, s.cap1) * s.rate + Math.max(0, Math.min(b, s.cap2) - s.cap1) * s.rate2;
// N = net taxable professional income of the year. The fund converts it to a full year.
export function social(y, N, p) {
  const s = RULES[y].soc, kinds = quarterKinds(y, p); if (!kinds.length) return { ann: 0, quarters: [], total: 0 };
  const ann = round(Math.max(0, N) * 4 / kinds.length); let starter = startsIn(y, p) ? s.starter : 0;
  const quarters = kinds.map((k) => {
    let b;
    if (k === 'student') b = ann < s.studentFree ? 0 : ann >= s.normMin ? ann : ann - s.studentFree;
    else b = Math.max(ann, k === 'primo' ? s.primoMin : s.normMin);
    let q = onBase(s, b) / 4; if (k === 'primo' && starter) { q = Math.max(0, q - starter); starter = 0; }
    q = round(q); return { kind: k, amount: round(q + round(q * s.fee)) };
  });
  return { ann, quarters, total: round(quarters.reduce((a, q) => a + q.amount, 0)) };
}

// ---------- personal income tax ----------
const onBr = (br, b) => { let t = 0, from = 0; for (const [to, r] of br) { if (b > from) t += (Math.min(b, to) - from) * r; from = to; } return t; };
export function incomeTax(y, base, p) {
  const t = RULES[y].tax; const fed = Math.max(0, onBr(t.br, base) - onBr(t.br, t.free));
  return { fed: round(fed), muni: round(fed * p.muni), total: round(fed * (1 + p.muni)) };
}

// ---------- one year ----------
// R revenue, K real deductible costs (without social contributions), W other wage.
// paid: contributions already paid in this year. sameYear: this year's contributions are also paid in this year.
// charged: what the fund charges for this year (null = its minimum).
export function calc(y, { R, K = 0, W = 0, paid = 0, sameYear = false, charged = null, studentShare = 0 }, p) {
  const r = RULES[y]; const min = social(y, 0, p).total; const ch = charged ?? min;
  let P = paid, N = 0, best = null, L;
  for (let k = 0; k < 80; k++) {
    const gross = Math.max(0, R - P), flat = Math.min(r.tax.flatMax, r.tax.flat * gross);
    const useFlat = flat >= K; N = Math.max(0, gross - (useFlat ? flat : K));
    L = social(y, N, p);
    const nextP = paid + (sameYear ? L.total : Math.max(0, L.total - ch)); best = { useFlat, flat: round(flat), costs: round(useFlat ? flat : K) };
    if (Math.abs(nextP - P) < 0.005) { P = nextP; break; } P = nextP;
  }
  const ent = round(Math.min(r.tax.entMax, N * r.tax.entPct)), wageNet = round(W * 0.7);
  const base = round(Math.max(0, N - ent) + wageNet), tax = incomeTax(y, base, p);
  const netRes = round(Math.max(0, N + wageNet - Math.min(r.depStudent, W + studentShare * N)));
  return { y, R: round(R), K: round(K), W, P: round(P), ...best, N: round(N), L, ent, wageNet, base, tax, netRes, charged: ch, diff: round(L.total - ch), cost: round(L.total + tax.total) };
}

// Biggest extra revenue x for which ok(fn(x)) still holds.
function room(fn, ok, max = 200000) { if (!ok(fn(0))) return 0; if (ok(fn(max))) return max; let lo = 0, hi = max; for (let k = 0; k < 50; k++) { const m = (lo + hi) / 2; if (ok(fn(m))) lo = m; else hi = m; } return Math.floor(lo); }

// ---------- from the books ----------
const kindOf = (data, i) => data.clients.find((c) => c.id === i.clientId)?.kind;
export function fromBooks(data, y) {
  const t = totals(data, y); const inc = data.invoices.filter((i) => counts(i) && i.date?.startsWith(y));
  const vat = round(inc.filter((i) => !['eu', 'world'].includes(kindOf(data, i))).reduce((a, i) => a + invoiceTotal(i), 0));
  return { R: t.income, K: t.deductible, paid: t.socialPaid, cash: round(t.expenses - t.socialPaid), vat };
}
export const thisYear = (data) => (data.today || new Date().toISOString()).slice(0, 4);
export const nextYear = (data) => String(Number(thisYear(data)) + 1);
export const years = (data) => [thisYear(data), nextYear(data)].filter((y) => RULES[y]);
// Default guess for next year: the last 3 months × 4, and this year's costs per month × 12.
export function plan(data) {
  const s = data.settings || {}, p = profile(s), y = thisYear(data), today = data.today || `${y}-12-31`, m = Number(today.slice(5, 7)); let sum = 0;
  for (let k = 1; k <= 3; k++) { const d = new Date(Number(y), m - 1 - k, 1); const pre = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; sum += data.invoices.filter((i) => counts(i) && i.date?.startsWith(pre)).reduce((a, i) => a + invoiceTotal(i), 0); }
  const from = startsIn(y, p) ? Number(p.start.slice(5, 7)) : 1, months = Math.max(1, m - from + 1);
  const def = { year: y, rNext: Math.round(sum / 3 * 12 / 100) * 100, kNext: Math.round(fromBooks(data, y).K / months * 12 / 100) * 100, open: 0, payOpen: false };
  return s.plan?.year === y ? { ...def, ...s.plan } : def;
}

// The whole picture for one year: where you stand, the room left, and what an extra € 100 costs.
export function picture(data, y, pl = plan(data)) {
  const p = profile(data.settings), r = RULES[y], b = fromBooks(data, y), cur = y === thisYear(data), open = pl.open || 0;
  const base = cur
    ? { R: b.R, K: b.K, W: p.wage, paid: b.paid + (pl.payOpen ? open : 0), sameYear: false, charged: Number(p.charged[y]) || null, studentShare: p.status === 'student' ? 1 : 0 }
    : { R: Math.max(b.R, pl.rNext), K: Math.max(b.K, pl.kNext), W: p.wage, paid: pl.payOpen ? 0 : open, sameYear: true, charged: null, studentShare: p.status === 'student' ? 1 : 0 };
  const at = (x, k = 0) => calc(y, { ...base, R: base.R + x, K: base.K + k }, p);
  const now = at(0); const v = vatLimit(y, p);
  const socLimit = cur ? Math.max(now.charged, now.L.total) : now.L.total;
  const rooms = {
    soc: ((x) => x < 25 ? 0 : x)(room(at, (c) => c.L.total <= socLimit + 0.5)),
    tax: room(at, (c) => c.tax.total <= 0.5),
    vat: round(v.limit - (cur ? b.vat : Math.max(b.vat, pl.rNext))),
    dep: room(at, (c) => c.netRes <= r.dep),
  };
  const steps = r.tax.br.slice(0, -1).map(([to, rate], k) => ({ from: k ? r.tax.br[k - 1][0] : r.tax.free, to, rate, room: room(at, (c) => c.base <= to) }));
  const p100 = at(100); const marg = { soc: round(p100.L.total - now.L.total), tax: round(p100.tax.total - now.tax.total) };
  return { y, cur, r, p, charged: cur ? Number(p.charged[y]) || null : null, now, base, rooms, steps, marg, plan: pl, open, books: b, vat: v, at };
}

// Spread an amount over this year and next year: the extra cost of every split.
export function split(data, amount, pl = plan(data)) {
  const a = picture(data, thisYear(data), pl), b = picture(data, nextYear(data), pl);
  const c0 = a.now.cost + b.now.cost; const pts = []; const step = Math.max(10, Math.round(amount / 120 / 10) * 10);
  for (let x = 0; x <= amount + 0.001; x += step) { const s = Math.min(x, amount); pts.push({ inThis: s, cost: round(a.at(s).cost + b.at(amount - s).cost - c0) }); if (s === amount) break; }
  if (pts.at(-1).inThis !== amount) pts.push({ inThis: amount, cost: round(a.at(amount).cost + b.at(0).cost - c0) });
  const best = pts.reduce((m, q) => q.cost < m.cost - 0.5 || (Math.abs(q.cost - m.cost) <= 0.5 && q.inThis > m.inThis) ? q : m, pts[0]);
  return { pts, best, allThis: pts.at(-1), allNext: pts[0] };
}
// Contributions of this year that are still open: cheaper to pay them in December, or next year?
export function openTiming(data, pl = plan(data)) {
  const one = (payOpen) => { const q = { ...pl, payOpen }; return picture(data, thisYear(data), q).now.cost + picture(data, nextYear(data), q).now.cost; };
  return { dec: round(one(true)), later: round(one(false)) };
}
// What to ask your fund for next year.
export function requestNext(data, pl = plan(data)) {
  const y = nextYear(data), pic = picture(data, y, pl); const est = Math.ceil(pic.now.N / 500) * 500; const L = social(y, est, pic.p);
  return { y, est, quarters: L.quarters, total: L.total };
}

export const SOURCES = [
  ['Sociale bijdragen 2026: 20,5% (14,16% boven € 75.024,54), minimum hoofdberoep € 925,59 per kwartaal tot € 17.374,08, primostarter € 477,98 tot € 8.972,07, student vrij tot € 8.687,03, beheerskosten 3,95%', 'Liantis, bijdragetabel 2026', 'https://www.liantis.be/sites/default/files/uploads/bijdragetabel_2026_1225_NL_digitaal.pdf', true],
  ['Een onvolledig jaar rekent je fonds om naar een heel jaar: inkomen × 4 / aantal kwartalen dat je zelfstandige was', 'Sociale verzekeringsfondsen', '', true],
  ['Te weinig betaald na een vermindering: verhoging van 7% plus 3% per kwartaal. Vermijden door het tekort bij te betalen vóór 31 december van hetzelfde jaar', 'VLAIO en Securex', 'https://www.vlaio.be/nl/nieuws/afschaffing-van-verminderingsdrempels', true],
  ['Personenbelasting inkomsten 2026: 25% tot € 16.720, 40% tot € 29.510, 45% tot € 51.070, daarboven 50%. Forfaitaire kosten 30%, max. € 6.070', 'FOD Financiën en Wolters Kluwer', 'https://fin.belgium.be/nl/particulieren/belastingaangifte/inkomsten/beroepsinkomen', true],
  ['Belastingvrije som inkomsten 2026: € 11.550', 'Hervormingswet personenbelasting van 15 juli 2026', 'https://www.wolterskluwer.com/nl-be/expert-insights/personal-income-tax-reform', true],
  ['Gemeentebelasting: verschilt per gemeente (meestal 6 tot 9%). Vul die van jouw gemeente in bij Instellingen', 'FOD Financiën, aanslagvoeten gemeentebelasting', 'https://financien.belgium.be/sites/default/files/downloads/111-tarieven-gemeentebelasting-2024.pdf', true],
  ['Btw-vrijstelling: € 25.000 per jaar, pro rata in je startjaar. Diensten aan bedrijven in een ander EU-land tellen niet mee. Tot 10% erover: vrijstelling tot eind van het jaar', 'Accountable', 'https://www.accountable.eu/nl-be/help-center/alles-wat-je-moet-weten-over-de-status-van-btw-vrijstelling-voor-kleine-ondernemingen/', true],
  ['Btw-grens 2027: € 26.000 (daarna elk jaar € 1.000 meer, tot € 30.000)', 'Wet van 23 september 2026, Belgisch Staatsblad 7 oktober 2026', 'https://www.fiscal-requirements.com/news/6083', true],
  ['Ondernemersaftrek vanaf inkomsten 2027: 10% van je nettowinst, max. € 620', 'VLAIO', 'https://www.vlaio.be/nl/subsidies-financiering/subsidiedatabank/maatregelen/ondernemersaftrek', true],
  ['Fiscaal ten laste van je ouders: netto max. € 12.300 (inkomsten 2026), eerste € 7.010 van inkomsten als student telt niet mee', 'Securex en VLAIO', 'https://www.securex.be/nl/lex4you/werkgever/nieuws/blijven-jobstudenten-fiscaal-ten-laste-20e548f7740823415ab285060d566f5d-330c56f1eb921414eb31ff4bd828', true],
  ['2027: sociale bijdragen, belastingschijven en forfait gebruiken de bedragen van 2026. Ze worden in januari 2027 geïndexeerd (meestal ± 2% hoger)', 'Schatting', '', false],
  ['2027: belastingvrije som ± € 11.655 (basis € 4.990 uit de hervormingswet, geïndexeerd zoals in 2026)', 'Schatting', '', false],
];
