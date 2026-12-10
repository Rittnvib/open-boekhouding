// The autopilot: connects bank payments, invoices and bills by itself when it is sure. When it is not sure, it asks.
import { plan, billFor, ownInvoice, invoiceTotal, round, norm, needsInvoice, isDate, isoToday, money } from '../public/core.mjs';

export function run(data, { id, place }) {
  const log = []; const say = (text, link) => log.push({ at: new Date().toISOString(), text, link });
  const inv = (i) => data.invoices.find((x) => x.id === i), cl = (i) => data.clients.find((c) => c.id === i?.clientId)?.name || '';
  for (const tx of [...data.bank].sort((a, b) => a.date.localeCompare(b.date))) {
    if (tx.match || tx.manual) continue;
    const p = plan(data, tx);
    if (p.do === 'ignore') tx.match = { type: 'ignore', why: p.why };
    if (p.do === 'invoice') { const open = p.ids.map(inv).filter((i) => i.status !== 'paid'); linkInvoices(data, tx, p.ids); for (const i of open) say(`${cl(i)} betaalde ${i.number || 'een factuur'} (${money(invoiceTotal(i))})`, '#invoice/' + i.id); }
    if (p.do === 'expense') linkExpense(data, tx, p.id);
    // 'create' is only a suggestion now: you confirm every new business expense yourself, on the Uitgaven page.
  }
  for (const b of [...data.bills]) { // bills that were still waiting
    if (b.keep) continue; const r = matchBill(data, b, { id, place }); if (r) { say(`Factuur gevonden voor ${r.what} (${money(r.amount)})`, '#expenses'); }
  }
  if (log.length) data.log = [...log.reverse(), ...(data.log || [])].slice(0, 40);
  return log;
}
export function linkInvoices(data, tx, ids, byUser) {
  tx.match = { type: 'invoice', id: ids[0], ids, was: {}, byUser: !!byUser };
  for (const i of ids) { const v = data.invoices.find((x) => x.id === i); tx.match.was[i] = { status: v.status, paidOn: v.paidOn }; v.bankId = tx.id; if (v.status !== 'paid') { v.status = 'paid'; v.paidOn = tx.date; } }
  if (byUser && tx.name && !/stripe/i.test(tx.name)) { const c = data.clients.find((x) => x.id === data.invoices.find((v) => v.id === ids[0])?.clientId); const n = norm(tx.name); if (c && n.length > 4 && !(c.bankNames ||= []).includes(n)) c.bankNames.push(n); }
}
export function linkExpense(data, tx, eid, byUser) { const e = data.expenses.find((x) => x.id === eid); tx.match = { type: 'expense', id: eid, byUser: !!byUser }; e.bankId = tx.id; if (tx.name) e.bankName = norm(tx.name); }
export function newExpense(data, tx, o, id) {
  const e = { id: id(), date: tx.date, what: o.what || tx.name || 'Betaling', amount: round(-tx.amount), category: o.category || '', rc: false, noReceipt: !!o.noReceipt, years: 1, note: '', auto: true }; data.expenses.push(e); linkExpense(data, tx, e.id, o.byUser); tx.match.made = true; return e;
}
export function undo(data, tx, trashFile) {
  const m = tx.match; if (!m) return; delete tx.match; tx.manual = true;
  if (m.type === 'invoice') for (const i of m.ids || [m.id]) { const v = data.invoices.find((x) => x.id === i); if (!v) continue; delete v.bankId; const w = m.was?.[i]; if (w) { v.status = w.status; if (w.paidOn) v.paidOn = w.paidOn; else delete v.paidOn; } }
  if (m.type === 'expense') { const e = data.expenses.find((x) => x.id === m.id); if (!e) return; delete e.bankId; if (m.made && !e.file) data.expenses = data.expenses.filter((x) => x !== e); }
}
// A bill that came in: give it to the right expense, or make the expense when the bank payment is there.
export function matchBill(data, b, { id, place }) {
  const r = b.read || {}; let eid = billFor(data, r, b.text || '');
  if (!eid && r.amount) { // a payment we were not sure about, with exactly this amount
    const t = data.bank.filter((x) => !x.match && x.amount < 0 && Math.abs(x.amount + r.amount) < 0.011 && r.date && Math.abs((new Date(x.date) - new Date(r.date)) / 864e5) <= 6);
    if (t.length === 1) { const e = newExpense(data, t[0], { what: r.what || t[0].name, category: r.category || '' }, id); eid = e.id; }
  }
  if (!eid) return null;
  const e = data.expenses.find((x) => x.id === eid); give(data, b, e, place); return e;
}
export function give(data, b, e, place) {
  place.move(b, e); e.hash = b.hash; if (b.read?.rc) e.rc = true; if (!e.category && b.read?.category) e.category = b.read.category; delete e.noReceipt;
  data.bills = data.bills.filter((x) => x !== b);
}
