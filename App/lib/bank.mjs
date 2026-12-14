// Bank: KBC (or other) CSV files, and live payments through Ponto.
// READ ONLY. This file can only look. It has no code to pay, and it refuses a key that is allowed to pay.
import crypto from 'node:crypto';
import { parseAmount, isDate, round } from '../public/core.mjs';

export function decode(buf) { const u = new TextDecoder('utf-8').decode(buf); return (u.includes('�') ? new TextDecoder('windows-1252').decode(buf) : u).replace(/^﻿/, ''); }
function rows(txt, d) {
  const out = []; let row = [], f = '', q = false;
  for (let i = 0; i < txt.length; i++) { const c = txt[i];
    if (q) { if (c === '"') { if (txt[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"' && f.trim() === '') { q = true; f = ''; } else if (c === d) { row.push(f.trim()); f = ''; }
    else if (c === '\n') { row.push(f.trim()); out.push(row); row = []; f = ''; } else if (c !== '\r') f += c; }
  if (f || row.length) { row.push(f.trim()); out.push(row); }
  return out.filter((r) => r.some(Boolean));
}
const toIso = (s) => { s = String(s).trim(); let m; if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s))) return `${m[1]}-${m[2]}-${m[3]}`; if ((m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/.exec(s))) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; return ''; };
const norm = (h) => h.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();

export function parseCsv(buf) {
  const txt = decode(buf); const first = txt.slice(0, 3000);
  const d = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const all = rows(txt, d); let hi = -1, H;
  for (let i = 0; i < Math.min(all.length, 25); i++) { const h = all[i].map(norm); if (h.some((x) => /^(bedrag|amount|montant)/.test(x)) && h.some((x) => /dat[eu]/.test(x))) { hi = i; H = h; break; } }
  if (hi < 0) throw new Error('Dit bestand heeft geen kolommen “datum” en “bedrag”. Exporteer je betalingen uit je bank als CSV-bestand en probeer opnieuw.');
  const col = (...res) => { for (const re of res) { const k = H.findIndex((h) => re.test(h)); if (k >= 0) return k; } return -1; };
  const cd = col(/^datum$/, /^date$/, /^boekingsdatum|^uitvoeringsdatum|^booking|^date completed|^completed date|^transaction date|^date (de|d')/, /dat[eu]/), ca = col(/^bedrag$/, /^amount$/, /^montant$/, /^(bedrag|amount|montant)/);
  const cn = col(/^naam tegenpartij/, /tegenpartij.*naam|naam.*tegenpartij/, /counterpart.*name|^nom.*contrepartie|contrepartie.*nom/, /^payee|^merchant|^target name|^payer/);
  const ci = H.map((h, k) => [h, k]).filter(([h]) => /^(omschrijving|description|libelle|gestructureerde mededeling|vrije mededeling|mededeling|communication|reference|details)/.test(h)).map((x) => x[1]);
  const cc = col(/^munt$|^currency$|^devise$/), cst = col(/^state$|^status$/);
  const out = [];
  for (const r of all.slice(hi + 1)) {
    const date = toIso(r[cd] || ''), amount = parseAmount(r[ca]); if (!isDate(date) || isNaN(amount) || amount === 0) continue;
    if (cc >= 0 && r[cc] && !/eur|€/i.test(r[cc])) continue; if (cst >= 0 && /fail|declin|revert/i.test(r[cst] || '')) continue;
    const info = [...new Set(ci.map((k) => r[k]).filter(Boolean))].join(' ').replace(/\s+/g, ' ').trim();
    out.push({ date, amount: round(amount), name: (cn >= 0 && r[cn]) || cardName(info) || '', info: info.slice(0, 300), src: 'csv' });
  }
  if (!out.length) throw new Error('Er staan geen betalingen in dit bestand.');
  const seen = {}; for (const t of out) { const k = [t.date, t.amount, t.name, t.info].join('|'); seen[k] = (seen[k] || 0) + 1; t.id = 'c' + crypto.createHash('sha1').update(k + seen[k]).digest('hex').slice(0, 16); }
  return out;
}
function cardName(info) { // "BETALING VIA DEBETKAART 30-11 OM 14.05 UUR COOLBLUE KORTRIJK" -> "COOLBLUE KORTRIJK"
  const w = info.split(' '); const skip = /^(betaling|betalingen|aankoop|aankopen|paiement|achat|via|met|door|om|uur|op|van|naar|internet|debetkaart|kredietkaart|bancontact|maestro|mastercard|visa|kbc[\w-]*|europese|instant|overschrijving|domiciliering|mobiele|contactloos|apple|google|pay|te|[\d.:\/-]+)$/i;
  while (w.length && skip.test(w[0].replace(/[,;]$/, ''))) w.shift(); return (w.join(' ') || info).slice(0, 40);
}
export function merge(bank, incoming) {
  const ids = new Set(bank.map((t) => t.id)); const other = {}; let added = 0;
  for (const t of bank) { const k = `${t.src}|${t.date}|${t.amount}`; other[k] = (other[k] || 0) + 1; }
  for (const t of incoming) {
    if (ids.has(t.id)) continue; const k = `${t.src === 'csv' ? 'ponto' : 'csv'}|${t.date}|${t.amount}`;
    if (other[k] > 0) { other[k]--; continue; } // same payment, already there from the other source
    bank.push(t); ids.add(t.id); added++;
  }
  bank.sort((a, b) => b.date.localeCompare(a.date)); return added;
}

const PONTO = process.env.HMB_PONTO || 'https://api.myponto.com'; let tok = null;
async function token(sec) {
  if (tok && tok.id === sec.id && tok.until > Date.now()) return tok.t;
  const r = await fetch(PONTO + '/oauth2/token', { method: 'POST', signal: AbortSignal.timeout(30000), headers: { Authorization: 'Basic ' + Buffer.from(`${sec.id}:${sec.secret}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body: 'grant_type=client_credentials' }).catch(() => { throw new Error('Ponto is niet bereikbaar. Kijk je internet na.'); });
  if (!r.ok) throw new Error(r.status === 400 || r.status === 401 ? 'Ponto aanvaardt deze client ID en dit secret niet.' : `Ponto antwoordde met fout ${r.status}.`);
  const j = await r.json();
  if (/\bpi\b/.test([].concat(j.scope || []).join(' '))) throw new Error('Deze Ponto-sleutel kan ook betalingen doen, dus de app weigert hem. Maak in Ponto een nieuwe integratie met alleen rekeninginformatie (AI, geen PI) en plak die sleutel hier.');
  tok = { id: sec.id, t: j.access_token, until: Date.now() + (j.expires_in - 60) * 1000 }; return tok.t;
}
async function get(sec, url, opt = {}) {
  const u = new URL(url, PONTO); if (u.origin !== new URL(PONTO).origin) throw new Error('Onverwacht antwoord van Ponto.');
  const look = /^\/accounts(\/[\w-]+\/transactions)?$/.test(u.pathname) && !opt.method, fresh = u.pathname === '/synchronizations' && opt.method === 'POST';
  if (!look && !fresh) throw new Error('Niet toegestaan: de app kan je rekening alleen lezen.');
  const r = await fetch(u, { ...opt, signal: AbortSignal.timeout(30000), headers: { Authorization: 'Bearer ' + await token(sec), Accept: 'application/vnd.api+json', ...(opt.body ? { 'Content-Type': 'application/vnd.api+json' } : {}) } });
  if (!r.ok) throw new Error(r.status === 401 || r.status === 403 ? 'Ponto weigerde dit. Vernieuw de koppeling met je bank in Ponto.' : `Ponto antwoordde met fout ${r.status}.`); return r.json();
}
export async function pontoSync(sec, known = new Set(), since = new Date(Date.now() - 400 * 864e5).toISOString().slice(0, 10)) {
  const acc = (await get(sec, '/accounts')).data || []; if (!acc.length) throw new Error('Ponto heeft nog geen rekening voor deze integratie. Vink je bankrekening aan in de integratie.');
  const out = [], accounts = [];
  for (const a of acc) {
    await get(sec, '/synchronizations', { method: 'POST', body: JSON.stringify({ data: { type: 'synchronization', attributes: { resourceType: 'account', resourceId: a.id, subtype: 'accountTransactions' } } }) }).catch(() => {});
    accounts.push({ name: a.attributes.description || a.attributes.product || 'Rekening', last4: String(a.attributes.reference || '').slice(-4), balance: a.attributes.currentBalance, at: a.meta?.synchronizedAt });
    let url = `/accounts/${a.id}/transactions?page[limit]=100`;
    for (let k = 0; url && k < 30; k++) {
      const j = await get(sec, url); let old = 0;
      for (const t of j.data || []) { const x = t.attributes; const date = String(x.executionDate || x.valueDate || '').slice(0, 10); if (date < since || known.has('p' + t.id)) { old++; continue; }
        if (x.currency && x.currency !== 'EUR') continue;
        out.push({ id: 'p' + t.id, date, amount: round(x.amount), name: x.counterpartName || x.remittanceInformation || x.description || '', info: [x.remittanceInformation, x.description].filter(Boolean).join(' ').slice(0, 300), src: 'ponto' }); }
      if (old === (j.data || []).length) break; url = j.links?.next;
    }
  }
  return { txs: out, accounts };
}
