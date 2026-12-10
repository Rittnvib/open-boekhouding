// Peppol through Recommand (https://docs.recommand.eu)
import { invoiceTotal, peppolId } from '../public/core.mjs';
const BASE = process.env.HMB_PEPPOL || 'https://app.recommand.eu';

async function call(sec, method, p, body, headers = {}) {
  let r;
  try {
    r = await fetch(BASE + p, { method, signal: AbortSignal.timeout(45000), headers: { Authorization: 'Basic ' + Buffer.from(`${sec.key}:${sec.secret}`).toString('base64'), ...(body ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  } catch (e) { const x = new Error(e.name === 'TimeoutError' ? 'Recommand antwoordde niet op tijd.' : 'Recommand is niet bereikbaar. Kijk je internet na.'); x.unknown = true; throw x; }
  if (r.headers.get('content-type')?.includes('application/pdf')) return Buffer.from(await r.arrayBuffer());
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) throw new Error('Recommand aanvaardt deze sleutel en dit secret niet.');
  if (!r.ok || j.success === false) {
    const list = j.errors ? Object.entries(j.errors).map(([k, v]) => `${k}: ${[].concat(v).map((x) => typeof x === 'string' ? x : JSON.stringify(x)).join(', ')}`).join('\n') : (j.message || `Recommand antwoordde met fout ${r.status}.`);
    const x = new Error(list); x.status = r.status; x.unknown = !!j.outcomeUnknown || r.status >= 500; x.failure = j.deliveryFailure; throw x;
  }
  return j;
}
export async function connect(sec) {
  await call(sec, 'GET', '/api/core/auth/verify');
  const j = await call(sec, 'GET', '/api/v1/companies');
  const c = (j.companies || [])[0];
  if (!c) throw new Error('Je sleutel werkt, maar er staat nog geen bedrijf in Recommand. Voeg je bedrijf daar eerst toe.');
  return { companyId: c.id, companyName: c.name, verified: c.isVerified !== false };
}
export const check = async (sec, client) => (await call(sec, 'POST', '/api/v1/verify', { peppolAddress: peppolId(client) })).isValid === true;

export function build(inv, client, s, pdf, name) {
  const doc = {
    issueDate: inv.date, currency: 'EUR',
    buyer: { vatNumber: client.vat.replace(/[^A-Z0-9]/gi, '').toUpperCase(), enterpriseNumberScheme: '0208', enterpriseNumber: peppolId(client).slice(5), name: client.company || client.name, street: client.street, city: client.city, postalZone: client.zip, country: client.country || 'BE', ...(client.email ? { email: client.email } : {}) },
    lines: inv.lines.map((l, i) => ({ id: String(i + 1), name: l.desc, ...(l.detail ? { description: l.detail } : {}), quantity: String(l.qty), unitCode: 'C62', netPriceAmount: Number(l.price).toFixed(2), vat: { category: 'E', percentage: '0.00' } })),
    vat: { exemptionReason: s.vatNote }, note: [s.vatNote, inv.note].filter(Boolean).join('\n'),
    paymentMeans: [{ paymentMethod: 'credit_transfer', reference: inv.number, iban: s.iban.replace(/\s/g, '') }],
    attachments: pdf ? [{ id: inv.number, filename: name, mimeCode: 'application/pdf', embeddedDocument: pdf.toString('base64') }] : undefined,
  };
  if (inv.credit) { doc.creditNoteNumber = inv.number; doc.invoiceReferences = [{ id: inv.refNumber, issueDate: inv.refDate }]; }
  else { doc.invoiceNumber = inv.number; doc.dueDate = inv.due; doc.buyerReference = inv.number; }
  return { recipient: peppolId(client), documentType: inv.credit ? 'creditNote' : 'invoice', document: doc };
}
export async function send(sec, inv, client, s, pdf, name) {
  const body = build(inv, client, s, pdf, name);
  await call(sec, 'POST', `/api/v1/${sec.companyId}/generate`, body); // checks it first, nothing is sent
  return call(sec, 'POST', `/api/v1/${sec.companyId}/send`, body, { 'Idempotency-Key': `${inv.id}-${inv.number}` });
}
export async function inbox(sec) {
  const list = (await call(sec, 'GET', `/api/v1/inbox?companyId=${encodeURIComponent(sec.companyId)}`)).documents || [];
  const out = [];
  for (const d of list) {
    const full = (await call(sec, 'GET', `/api/v1/documents/${d.id}`)).document || d; const p = full.parsed || {};
    if (!/invoice|creditNote/i.test(full.type || d.type || '')) continue;
    const att = (p.attachments || []).find((a) => a.embeddedDocument && /pdf/i.test(a.mimeCode || ''));
    let pdf = att ? Buffer.from(att.embeddedDocument, 'base64') : null;
    if (!pdf) pdf = await call(sec, 'GET', `/api/v1/documents/${d.id}/render/pdf`).catch(() => null);
    const credit = /credit/i.test(full.type || '');
    const amount = Number(p.totals?.taxInclusiveAmount ?? p.totals?.payableAmount ?? 0);
    out.push({ id: d.id, supplier: p.seller?.name || d.senderId || 'Leverancier', number: p.invoiceNumber || p.creditNoteNumber || '', date: p.issueDate || String(d.createdAt || '').slice(0, 10), amount: credit ? -amount : amount, rc: (p.vat?.subtotals || []).some((x) => x.category === 'AE'), pdf });
  }
  return out;
}
export const markRead = (sec, id) => call(sec, 'POST', `/api/v1/documents/${id}/mark-as-read`, { read: true });
