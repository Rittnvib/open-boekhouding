import * as C from '/core.mjs';
import * as T from '/tax.mjs';
const { money, niceDate } = C;
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const opt = (v, l, cur) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`;
let S, year, seen, lastPage = '', rollKey = '', rollNext = false, ui = { inv: null, exp: null, bank: 'open', todo: 'open', limit: {}, month: null, cur: null, after: null };
const dlg = $('#dlg');
const COUNTRIES = { PT: 'Portugal', NL: 'Nederland', FR: 'Frankrijk', DE: 'Duitsland', LU: 'Luxemburg', ES: 'Spanje', IT: 'Italië', IE: 'Ierland', AT: 'Oostenrijk', PL: 'Polen', SE: 'Zweden', DK: 'Denemarken', FI: 'Finland', CZ: 'Tsjechië', GR: 'Griekenland', RO: 'Roemenië', HU: 'Hongarije', BG: 'Bulgarije', HR: 'Kroatië', SI: 'Slovenië', SK: 'Slowakije', EE: 'Estland', LV: 'Letland', LT: 'Litouwen', MT: 'Malta', CY: 'Cyprus' };
const WORLD = { GB: 'Verenigd Koninkrijk', CH: 'Zwitserland', US: 'Verenigde Staten', BR: 'Brazilië', AE: 'Verenigde Arabische Emiraten', CA: 'Canada', NO: 'Noorwegen' };
const LANGS = [['nl', 'Nederlands'], ['en', 'Engels'], ['pt', 'Portugees'], ['fr', 'Frans']];
const MS = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const MF = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
const ICON = {
  eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10.6 5.1A10.6 10.6 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-2.2 3.2M6.6 6.6C3.7 8.4 2 12 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
  right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
};

// ---------- talking to the app ----------
async function api(name, body, raw) {
  let r; try { r = await fetch('/api/' + name, { method: 'POST', headers: { 'x-hmb': '1', ...(raw ? {} : { 'Content-Type': 'application/json' }) }, body: raw || JSON.stringify(body || {}) }); }
  catch { throw new Error('De app draait niet. Start de app opnieuw (zie README).'); }
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Er ging iets mis.'); return j;
}
async function refresh() { const r = await fetch('/api/state').catch(() => null); if (r?.ok) { S = await r.json(); seen = S.rev; } }
const bizName = () => S.settings.company || S.settings.name || 'Mijn zaak';
const initials = () => bizName().split(/\s+/).map((w) => w[0] || '').join('').slice(0, 2).toUpperCase();
const logoTag = (size = 28) => S.has.logo ? `<img src="/brand-logo" alt="" style="width:${size}px;height:${size}px;border-radius:8px;object-fit:contain">` : `<span style="width:${size}px;height:${size}px;border-radius:8px;display:inline-grid;place-items:center;font-size:${Math.round(size * 0.42)}px;font-weight:800;color:#04122e;background:linear-gradient(180deg,#d6e8ff,#5b8cff)">${esc(initials())}</span>`;
async function done(msg, to) { await refresh(); if (dlg.open) dlg.close(); if (to && location.hash !== to) location.hash = to; else render(); if (msg) toast(msg); }
let tt; function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 3200); }
const open = (html) => { dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); };
const fail = (e) => { const box = dlg.open ? $('.err', dlg) : $('.err', $('main') || document); if (box) { box.textContent = e.message; box.scrollIntoView({ block: 'nearest' }); } else { open(`<div class="in"><h2>Dat lukte niet</h2><p style="white-space:pre-line">${esc(e.message)}</p><div class="row"><button class="pri" data-a="close">OK</button></div></div>`); } };
const ask = (title, text, yes, fn, danger) => { open(`<div class="in"><h2>${esc(title)}</h2><p>${text}</p><div class="err"></div><div class="row"><button class="${danger ? 'dangerbtn' : 'pri'}" id="yes">${esc(yes)}</button><button data-a="close">Annuleren</button></div></div>`); $('#yes').onclick = async (ev) => { ev.target.disabled = true; try { await fn(); } catch (e) { ev.target.disabled = false; fail(e); } }; };
const val = (f) => { const o = {}; for (const el of f.elements) { if (!el.name) continue; if (el.type === 'checkbox') o[el.name] = el.checked; else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; } else o[el.name] = el.value; } return o; };

// ---------- shared bits ----------
const client = (i) => S.clients.find((c) => c.id === i);
const inv = (i) => S.invoices.find((x) => x.id === i);
const years = () => { const y = new Set([S.today.slice(0, 4)]); for (const k of ['invoices', 'expenses']) for (const x of S[k]) if (/^\d{4}/.test(x.date || '')) y.add(x.date.slice(0, 4)); return [...y].sort().reverse(); };
const yearPick = () => { const ys = years(); return `<div class="seg-pill" role="tablist" aria-label="Jaar">${ys.map((y) => `<button data-a="year" data-v="${y}" class="${y === year ? 'on' : ''}">${y}</button>`).join('')}</div>`; };
const tabs = (k, list) => `<div class="seg-pill tabs" role="tablist">${list.map(([v, l, n]) => `<button data-a="tab" data-k="${k}" data-v="${v}" class="${ui[k] === v ? 'on' : ''}">${l}${n ? ` <span class="c">${n}</span>` : ''}</button>`).join('')}</div>`;
const missing = () => S.expenses.filter(C.needsInvoice).sort((a, b) => b.date.localeCompare(a.date));
const unpaid = () => S.invoices.filter((i) => ['sent', 'ready'].includes(i.status) && !i.credit).sort((a, b) => (a.due || a.date).localeCompare(b.due || b.date));
const toCheck = () => S.bank.filter((t) => !t.match && t.amount < 0).sort((a, b) => b.date.localeCompare(a.date));
const incoming = () => S.bank.filter((t) => !t.match && t.amount > 0).sort((a, b) => b.date.localeCompare(a.date));
const privs = () => S.bank.filter((t) => t.match?.type === 'ignore' && t.amount < 0).sort((a, b) => b.date.localeCompare(a.date));
const fileOf = (o) => o.file ? o.file.split('/').pop() : '';
const dueText = (i) => { if (i.status === 'ready') return ['Nog niet verstuurd', 'blue']; const n = C.daysBetween(i.due || i.date, S.today); return n < 0 ? [`${-n} dag${n === -1 ? '' : 'en'} te laat`, 'bad'] : n === 0 ? ['Vandaag te betalen', 'warn'] : [`Nog ${n} dag${n === 1 ? '' : 'en'}`, 'blue']; };
const addInvoice = (e, label = 'Bonnetje toevoegen') => `<label class="btn sm" data-stop>${label}<input type="file" hidden accept=".pdf,image/*,.heic" data-c="receipt" data-id="${e.id}"></label>`;
const checks = () => S.invoices.filter((i) => i.status === 'check');
const todosOpen = () => S.todos.filter((t) => !t.done).sort((a, b) => a.when.localeCompare(b.when));
const tag = (i) => { const [t, k] = C.statusOf(i); return `<span class="tag ${k}">${t}</span>`; };
const catOpts = (cur) => opt('', 'Kies een categorie', cur) + C.CATEGORIES.map(([c]) => opt(c, C.catLabel(c), cur)).join('');
const shortDate = (iso) => iso ? new Date(iso + 'T12:00:00').toLocaleDateString('nl-BE', { day: 'numeric', month: 'short' }) : '';
const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Goedemorgen' : h < 18 ? 'Goedemiddag' : 'Goedenavond'; };
const firstName = () => (S.settings.name || '').split(' ')[0] || '';
const dagen = (n) => `${n} dag${n === 1 ? '' : 'en'}`;
const after = (n) => !n ? 'meteen' : `na ${dagen(n)}`;

// ---------- invoices: sent → paid, and how clients pay ----------
const viaStripe = (v) => !!v.outside && /^[A-Z0-9]{8}-\d{4}$/i.test(v.number || ''); // Stripe numbers look like ABCD1234-0001
const sentOn = (v) => v.sent?.at || (v.outside ? v.date : null);
const payDays = (v) => v.paidOn && v.date ? Math.max(0, C.daysBetween(v.paidOn, v.date)) : null;
const bankTx = (v) => v.bankId && S.bank.find((t) => t.id === v.bankId);
function payStats(list) {
  const paid = list.filter((v) => !v.credit && C.counts(v) && v.status === 'paid' && v.paidOn), late = list.filter(C.isLate);
  const d = paid.map(payDays).filter((x) => x !== null); const avg = d.length ? Math.round(d.reduce((a, b) => a + b, 0) / d.length) : null;
  const onTime = paid.filter((v) => !v.due || v.paidOn <= v.due).length; const pct = paid.length ? Math.round(onTime / paid.length * 100) : null;
  const viaBank = paid.filter((v) => v.bankId).length;
  const open = list.filter((v) => ['sent', 'ready'].includes(v.status) && !v.credit).reduce((s, v) => s + C.invoiceTotal(v), 0);
  const label = pct === null ? ['Nog geen betalingen', 'plain'] : late.length ? ['Heeft een late factuur', 'bad'] : pct >= 90 ? ['Betaalt op tijd', 'good'] : pct >= 60 ? ['Meestal op tijd', 'warn'] : ['Betaalt vaak laat', 'bad'];
  return { paid: paid.length, avg, pct, viaBank, open, late: late.length, label };
}
const paidCell = (v) => {
  if (v.credit) return '<span class="faint small">Verrekend</span>';
  if (!C.counts(v)) return '<span class="faint">–</span>';
  if (v.status === 'paid' && v.paidOn) return `<div style="white-space:nowrap">${shortDate(v.paidOn)}</div><div class="small faint">${v.paidOn < v.date ? 'vooraf betaald' : after(payDays(v))}</div>`;
  const [t, k] = dueText(v); return `<span class="tag ${k}">${t}</span>`;
};
const sentCell = (v) => { const s = sentOn(v); if (!s) return '<span class="tag warn">Nog niet</span>'; return `<div style="white-space:nowrap">${shortDate(s)}</div><div class="small faint">${v.sent?.how === 'peppol' ? 'Peppol' : v.sent?.how === 'email' ? 'E-mail' : viaStripe(v) ? 'Stripe' : ''}</div>`; };
function timeline(v) {
  if (v.credit || v.status === 'check' || v.status === 'draft') return '';
  const s = sentOn(v), tx = bankTx(v), late = C.isLate(v);
  const steps = [
    ['Gemaakt', niceDate(v.date), true],
    ['Verstuurd', s ? `${niceDate(s)}${v.sent?.how ? ` · ${v.sent.how === 'peppol' ? 'Peppol' : 'e-mail'}` : ''}` : 'Nog niet', !!s],
    [v.status === 'paid' ? 'Betaald' : late ? 'Te laat' : 'Betalen voor', v.status === 'paid' ? `${niceDate(v.paidOn)} · ${after(payDays(v))}` : niceDate(v.due), v.status === 'paid', late],
    ['Bewezen via bank', tx ? `${niceDate(tx.date)} · ${money(tx.amount)}${tx.amount < C.invoiceTotal(v) - 0.01 ? ' (min Stripe-kosten)' : ''}` : v.status === 'paid' ? 'Geen bankbetaling gekoppeld' : 'Wacht op de betaling', !!tx],
  ];
  return `<div class="card"><h3 style="margin-bottom:14px">Verloop</h3><div class="tl">${steps.map(([a, b, ok, bad]) => `<div class="st ${ok ? 'ok' : ''} ${bad ? 'bad' : ''}"><i></i><div><b>${a}</b><div class="small faint">${b}</div></div></div>`).join('')}</div></div>`;
}

// ---------- is it in order? ----------
const isStripeFee = (e) => /stripe/i.test(e.what || '') && e.category === 'Bank & payment fees';
const expProof = (e) => { const bank = !!e.bankId || isStripeFee(e), bon = !!e.file || !!e.noReceipt; return { bank, bon, ok: bank && bon, risky: C.deductPct(e.category) === 0 && e.category !== 'Social contributions' }; };
const invProof = (i) => { const real = C.counts(i) && !i.credit; const bank = !real || i.status !== 'paid' || !!i.bankId, pdf = !!i.file || i.status === 'draft', nr = !!i.number || !real; return { bank, pdf, nr, ok: i.status !== 'check' && bank && pdf && nr }; };
const chip = (ok, yes, no) => `<span class="tag ${ok ? 'good' : 'bad'}" style="margin:0 4px 4px 0">${ok ? yes : no}</span>`;
const expChips = (e) => { const p = expProof(e); return `${isStripeFee(e) ? '<span class="tag blue" style="margin:0 4px 4px 0" title="Stripe hield dit af van je uitbetaling">via Stripe</span>' : chip(p.bank, 'bank', 'geen bank')}${p.risky ? '<span class="tag warn" title="Waarschijnlijk niet aftrekbaar, vraag het je boekhouder">risico</span>' : ''}`; };
const invChips = (i) => { const p = invProof(i); if (i.credit) return p.pdf ? '<span class="tag">Creditnota</span>' : chip(false, '', 'geen pdf'); if (p.ok && i.status === 'paid') return '<span class="tag good" title="Pdf aanwezig en betaling gevonden op je rekening">In orde</span>'; if (p.ok) return `<span class="tag blue">${i.status === 'ready' ? 'Klaar om te versturen' : 'Wacht op betaling'}</span>`; return [p.pdf ? '' : chip(false, '', 'geen pdf'), p.bank ? '' : chip(false, '', 'niet op bank'), p.nr ? '' : chip(false, '', 'geen nummer'), i.status === 'check' ? chip(false, '', 'nakijken') : ''].join(''); };
const invIssues = () => S.invoices.filter((i) => !invProof(i).ok).sort((a, b) => (b.date || '9').localeCompare(a.date || '9'));
const expIssues = () => S.expenses.filter((e) => !expProof(e).ok).sort((a, b) => b.date.localeCompare(a.date));
const riskyExp = () => S.expenses.filter((e) => expProof(e).risky && e.date.startsWith(year));
// Stripe sends one fee invoice per month. Which months have Stripe payments but no fee invoice yet?
function stripeGaps() {
  const m = {}; for (const i of S.invoices) { const t = bankTx(i); if (!t || !/stripe/i.test(t.name) || !i.date) continue; const k = i.date.slice(0, 7); m[k] = C.round((m[k] || 0) + C.invoiceTotal(i) - t.amount); }
  const now = S.today.slice(0, 7); return Object.entries(m).filter(([k]) => k < now && !S.expenses.some((e) => isStripeFee(e) && e.date.startsWith(k))).map(([k, v]) => ({ month: k, fee: v })).sort((a, b) => a.month.localeCompare(b.month));
}
const monthName = (k) => `${MF[Number(k.slice(5, 7)) - 1]} ${k.slice(0, 4)}`;
const HOW_NL = {}; // Optional translations for to-do explanations.
const LOG_NL = (s) => s.replace(/^(.+) paid (.+) \((.+)\)$/, '$1 betaalde $2 ($3)').replace(/^Invoice found for (.+)$/, 'Factuur gevonden voor $1').replace(/^Invoice linked to (.+)$/, 'Factuur gekoppeld aan $1').replace(/^New expense: (.+)\. It needs an invoice\.$/, 'Nieuwe uitgave: $1. Er hoort nog een bonnetje bij.');

// ---------- frame ----------
const NAV = [['home', 'Overzicht'], ['invoices', 'Inkomsten'], ['expenses', 'Uitgaven'], ['clients', 'Klanten'], ['taxes', 'Belastingen'], ['todo', 'Taken']];
function render() {
  let [page, arg] = (location.hash.slice(1) || 'home').split('/');
  if (!S.settings.company && page !== 'settings') { history.replaceState(null, '', '#settings'); page = 'settings'; } // first start: set up your business
  const soon = C.addDays(S.today, 14); const n = { todo: todosOpen().filter((t) => t.when <= soon).length, invoices: checks().length + S.invoices.filter(C.isLate).length + incoming().length, expenses: toCheck().length };
  const cur = { invoice: 'invoices', make: 'invoices', client: 'clients', bank: 'expenses' }[page] || page;
  const fresh = page !== lastPage; lastPage = page;
  $('#app').innerHTML = `<header class="topbar"><a class="brand" href="#home">${logoTag()}<span>${esc(bizName())}</span></a>
    <nav class="links">${NAV.map(([k, l]) => `<a href="#${k}" class="${k === cur ? 'on' : ''}">${l}${n[k] ? `<span class="n ${k === 'expenses' ? 'blue' : ''}">${n[k]}</span>` : ''}</a>`).join('')}</nav>
    <div class="end"><button class="icon ${C.view.hide ? 'on' : ''}" data-a="hide" title="${C.view.hide ? 'Bedragen tonen' : 'Bedragen verbergen'} (toets H)" aria-label="${C.view.hide ? 'Bedragen tonen' : 'Bedragen verbergen'}" aria-pressed="${C.view.hide}">${C.view.hide ? ICON.eyeOff : ICON.eye}</button><a class="icon ${cur === 'settings' ? 'on' : ''}" href="#settings" title="Instellingen" aria-label="Instellingen">${ICON.gear}</a><a class="btn pri sm" href="#make" style="padding:10px 16px">Nieuwe factuur</a></div></header><main class="${fresh ? 'anim' : ''}"></main>`;
  const m = $('main'); (PAGES[page] || PAGES.home)(m, arg);
  const key = [page, arg, year, ui.month, ui.ty].join('|'); if (key !== rollKey || rollNext) { rollKey = key; rollNext = false; roll(m); }
  document.title = ({ settings: 'Instellingen', bank: 'Bank' }[cur] || NAV.find((x) => x[0] === cur)?.[1] || 'Overzicht') + ' – ' + bizName();
}
const PAGES = {};
// ---------- bedragen verbergen en laten rollen ----------
try { C.view.hide = localStorage.getItem('ob-hide') === '1'; } catch {}
document.body.classList.toggle('hide', C.view.hide);
// Real amounts for things that leave the app (mails), also when they are hidden on screen.
const raw = (f) => { const h = C.view.hide; C.view.hide = false; try { return f(); } finally { C.view.hide = h; } };
const NUM = /^-?(€ ?)?-?\d{1,3}(\.\d{3})*(,\d+)?( ?%)?$/;
// The big amounts roll into place like a counter when you open a page.
function roll(root) {
  if (C.view.hide || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); const hits = []; let t;
  while ((t = w.nextNode()) && hits.length < 14) {
    const el = t.parentElement, txt = t.nodeValue.trim();
    if (!el || el.childNodes.length !== 1 || !NUM.test(txt) || !/\d/.test(txt) || el.closest('svg,option,button,.tip,dialog,input,select,textarea')) continue;
    if (parseFloat(getComputedStyle(el).fontSize) < 19 || !el.getClientRects().length) continue;
    hits.push([el, txt]);
  }
  hits.forEach(([el, txt], k) => {
    const cs = getComputedStyle(el), grad = cs.webkitBackgroundClip === 'text' || cs.backgroundClip === 'text' ? cs.backgroundImage : '';
    let d = 0; const cell = grad ? ` style="background-image:${grad.replace(/"/g, "'")};-webkit-background-clip:text;background-clip:text;color:transparent"` : '';
    el.innerHTML = [...txt].map((ch) => /\d/.test(ch) ? `<span class="od"><span class="odz">${ch}</span><span class="odr" style="--n:${10 + Number(ch)};--t:${k * 70 + d++ * 45}ms">${[...'01234567890123456789'].map((x) => `<span${cell}>${x}</span>`).join('')}</span></span>` : grad ? `<span${cell}>${esc(ch)}</span>` : esc(ch)).join('');
    el.classList.add('rolling'); if (grad) el.classList.add('rollg'); el.setAttribute('aria-label', txt);
    requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('go')));
    setTimeout(() => { if (el.isConnected && el.classList.contains('rolling')) { el.textContent = txt; el.classList.remove('rolling', 'rollg', 'go'); el.removeAttribute('aria-label'); } }, 1300 + k * 70 + d * 45);
  });
}
const head = (eyebrow, title, sub, right = '') => `<div class="top"><div><div class="eyebrow">${eyebrow}</div><h1>${title}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</div><div class="row">${right}</div></div>`;

// ---------- overzicht (dashboard) ----------
const prefix = (mi) => mi === null ? year : `${year}-${String(mi + 1).padStart(2, '0')}`;
const inPeriod = (mi) => { const p = prefix(mi); return { inc: S.invoices.filter((i) => C.counts(i) && i.date?.startsWith(p)), exp: S.expenses.filter((e) => e.date?.startsWith(p)) }; };
const sum = (P) => { const income = C.round(P.inc.reduce((s, i) => s + C.invoiceTotal(i), 0)), expenses = C.round(P.exp.reduce((s, e) => s + e.amount, 0)); return { income, expenses, profit: C.round(income - expenses) }; };
const lastMonth = () => year === S.today.slice(0, 4) ? Number(S.today.slice(5, 7)) - 1 : 11;
function chart(months) {
  const now = lastMonth(); const max = Math.max(1, ...months.flatMap((m) => [m.income, m.expenses]));
  const p10 = 10 ** Math.floor(Math.log10(max)); const top = Math.ceil(max / p10) * p10;
  const pct = (v) => Math.max(0, v) / top * 88;
  const pts = months.map((m, i) => ({ x: (i + 0.5) / 12 * 100, y: 100 - Math.max(0, Math.min(top, m.income - m.expenses)) / top * 88, i })).filter((p) => p.i <= now);
  return `<div class="chart" id="chart">${[0.25, 0.5, 0.75, 1].map((f) => `<div class="gridl" style="bottom:${f * 88}%"><span>${money(top * f).replace(/,00$/, '')}</span></div>`).join('')}
  <div class="cols">${months.map((m, i) => { const fut = i > now; return `<div class="mcol ${ui.month === i ? 'on' : ''} ${fut ? 'future' : ''}" ${fut ? '' : `tabindex="0" data-m="${i}"`} aria-label="${MF[i]}: inkomsten ${money(m.income)}, uitgaven ${money(m.expenses)}"><div class="bar in" style="height:${pct(m.income)}%;animation-delay:${i * 35}ms"></div><div class="bar ex" style="height:${pct(m.expenses)}%;animation-delay:${i * 35 + 60}ms"></div><div class="mlab">${MS[i]}</div></div>`; }).join('')}</div>
  <svg class="pline" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="pl" x1="0" x2="1"><stop offset="0" stop-color="#9cc8ff" stop-opacity=".25"/><stop offset="1" stop-color="#fff" stop-opacity=".9"/></linearGradient></defs>${pts.length > 1 ? `<polyline points="${pts.map((p) => `${p.x},${p.y}`).join(' ')}" fill="none" stroke="url(#pl)" stroke-width="1.6" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-dasharray="4 4"/>` : ''}</svg>
  ${pts.map((p) => `<i style="position:absolute;left:calc(${p.x}% - 4px);top:calc(${p.y}% - 4px);width:8px;height:8px;border-radius:50%;background:#fff;box-shadow:0 0 0 3px rgba(255,255,255,.12),0 0 14px rgba(156,200,255,.8);pointer-events:none"></i>`).join('')}
  <div class="tip" id="tip"></div></div>`;
}
function chartHooks(months) {
  const ch = $('#chart'), tip = $('#tip'); if (!ch) return;
  // Put the box above the highest bar of the month. Too little room above? Then next to the bars.
  const place = (c) => {
    const R = ch.getBoundingClientRect(), r = c.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight, gap = 14;
    const peak = Math.min(...$$('.bar', c).map((b) => b.getBoundingClientRect().top)) - R.top; const cx = r.left - R.left + r.width / 2;
    const bars = $$('.bar', ch).map((b) => { const q = b.getBoundingClientRect(); return { l: q.left - R.left, r: q.right - R.left, t: q.top - R.top }; });
    const topUnder = (x0, x1) => Math.min(R.height, ...bars.filter((b) => b.r > x0 - 6 && b.l < x1 + 6).map((b) => b.t));
    // Try every horizontal spot; keep the one closest to this month where the box fits above all the bars under it.
    let best = null;
    for (let x = 0; x <= R.width - tw; x += 8) { const y = topUnder(x, x + tw) - th - gap; if (y < -105) continue; const d = Math.abs(x + tw / 2 - cx); if (!best || d < best.d - 0.5 || (Math.abs(d - best.d) <= 0.5 && y > best.y)) best = { x, y, d }; }
    if (!best) best = { x: Math.min(Math.max(cx - tw / 2, 0), R.width - tw), y: -105 };
    const { x, y } = best;
    tip.style.left = x + 'px'; tip.style.top = y + 'px';
  };
  $$('.mcol[data-m]', ch).forEach((c) => {
    const i = +c.dataset.m, m = months[i], p = C.round(m.income - m.expenses);
    c.onmouseenter = c.onfocus = () => { tip.innerHTML = `<b>${MF[i][0].toUpperCase() + MF[i].slice(1)} ${year}</b><div class="r"><span><span class="dot"></span> Inkomsten</span><span>${money(m.income)}</span></div><div class="r"><span><span class="dot ex"></span> Uitgaven</span><span>${money(m.expenses)}</span></div><div class="r t"><span>Winst</span><span class="${p < 0 ? 'down' : ''}">${money(p)}</span></div><div class="hint">${ui.month === i ? 'Klik om heel het jaar te zien' : 'Klik voor het dashboard van deze maand'}</div>`; tip.classList.add('on'); place(c); };
    c.onmouseleave = c.onblur = () => tip.classList.remove('on');
    c.onclick = () => { ui.month = ui.month === i ? null : i; render(); };
    c.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); c.click(); } };
  });
}
PAGES.home = (m) => {
  const t = C.totals(S, year), mi = ui.month, P = inPeriod(mi), s = sum(P), label = mi === null ? `heel ${year}` : `${MF[mi]} ${year}`;
  const un = unpaid(), sumUn = un.reduce((a, i) => a + C.invoiceTotal(i), 0), q = toCheck(), inn = incoming(), ms = missing(), ck = S.checked;
  let extra; if (mi === null) { const fm = t.months.findIndex((x) => x.income || x.expenses); const n = lastMonth() + 1 - Math.max(0, fm); extra = ['Gemiddeld per maand', money(s.profit / Math.max(1, n)), `winst over ${n} maand${n > 1 ? 'en' : ''}`]; }
  else { const prev = mi > 0 ? sum(inPeriod(mi - 1)) : null; const d = prev ? C.round(s.profit - prev.profit) : null; extra = ['Tegenover vorige maand', d === null ? '–' : `<span class="${d < 0 ? 'down' : 'up'}">${d >= 0 ? '+' : ''}${money(d)}</span>`, prev ? `${MF[mi - 1]}: ${money(prev.profit)} winst` : 'geen vorige maand']; }
  const cats = {}; for (const e of P.exp) cats[e.category || ''] = C.round((cats[e.category || ''] || 0) + e.amount); const catList = Object.entries(cats).sort((a, b) => b[1] - a[1]); const cmax = Math.max(1, ...catList.map((c) => c[1]));
  const ps = payStats(S.invoices);
  const yi = S.invoices.filter((i) => C.counts(i) && !i.credit && i.date?.startsWith(year)), ye = S.expenses.filter((e) => e.date?.startsWith(year)), yb = S.bank.filter((t) => t.date.startsWith(year));
  const okI = yi.filter((i) => invProof(i).ok).length, okE = ye.filter((e) => expProof(e).ok).length, okB = yb.filter((t) => t.match).length, all = yi.length + ye.length + yb.length, okAll = okI + okE + okB, gaps = stripeGaps();
  const acts = [];
  if (ck?.bank) acts.push(['r', '!', 'Je bank kon niet gelezen worden', ck.bank, '#settings', 'Bekijk']);
  if (ck?.peppol) acts.push(['r', '!', 'Peppol kon niet gelezen worden', ck.peppol, '#settings', 'Bekijk']);
  if (q.length) acts.push(['', q.length, `${q.length} bankbetaling${q.length > 1 ? 'en' : ''} te controleren`, 'Zakelijk of privé? Eén klik per betaling.', '#expenses', 'Start']);
  if (inn.length) acts.push(['g', inn.length, `${inn.length} ontvangen betaling${inn.length > 1 ? 'en' : ''}`, 'Voor welke factuur?', '#invoices/bank', 'Koppel']);
  if (un.length) acts.push([un.some(C.isLate) ? 'r' : 'w', un.length, `${money(sumUn)} staat nog open`, `${un.length} factu${un.length > 1 ? 'ren' : 'ur'}${un.some(C.isLate) ? `, waarvan ${un.filter(C.isLate).length} te laat` : ''}`, '#invoices/open', 'Bekijk']);
  if (gaps.length) acts.push(['w', gaps.length, `Stripe-kostenfactu${gaps.length > 1 ? 'ren' : 'ur'} ontbreken`, gaps.map((g) => `${monthName(g.month)} (± ${money(g.fee)})`).join(', '), '#expenses/issues', 'Bekijk']);
  if (invIssues().filter((i) => i.status !== 'check').length) acts.push(['r', invIssues().filter((i) => i.status !== 'check').length, 'Inkomsten niet in orde', 'Pdf, nummer of bankbewijs ontbreekt.', '#invoices/issues', 'Bekijk']);
  if (ms.length) acts.push(['w', ms.length, `${ms.length} uitgave${ms.length > 1 ? 'n' : ''} zonder bonnetje`, 'Sleep de pdf erop en klaar.', '#expenses/missing', 'Toevoegen']);
  if (checks().length) acts.push(['w', checks().length, `${checks().length} inkomst${checks().length > 1 ? 'en' : ''} na te kijken`, 'Telt pas mee als je bevestigt.', '#invoices/check', 'Nakijken']);
  if (S.bills.length) acts.push(['', S.bills.length, `${S.bills.length} bonnetje${S.bills.length > 1 ? 's' : ''} nog niet gekoppeld`, '', '#expenses/all', 'Bekijk']);
  if (S.settings.peppol?.verified === false) acts.push(['w', '!', 'Recommand moet je bedrijf nog verifiëren', '', '#settings', 'Bekijk']);
  if (!S.settings.iban) acts.push(['w', '!', 'Je rekeningnummer ontbreekt', 'Klanten hebben het nodig op hun factuur.', '#settings', 'Invullen']);
  m.innerHTML = `${head(`Overzicht · ${new Date(S.today + 'T12:00:00').toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long' })}`, `${greet()}${firstName() ? ', ' + esc(firstName()) : ''}.`, q.length ? `Er wachten <b>${q.length}</b> bankbetalingen op je. De rest staat netjes.` : 'Alles is bij. Zo ziet je zaak eruit.', yearPick())}
  <div class="card glow hero"><div class="top2"><div><div class="eyebrow" style="margin:0">Winst · ${label}</div><div class="bignum ${s.profit < 0 ? 'neg' : ''}">${money(s.profit)}</div>
    <div class="period"><button class="arrow" data-a="mprev" aria-label="Vorige maand" ${mi === 0 ? 'disabled' : ''}>${ICON.left}</button><span class="plabel">${mi === null ? `Heel ${year}` : MF[mi][0].toUpperCase() + MF[mi].slice(1)}</span><button class="arrow" data-a="mnext" aria-label="Volgende maand" ${mi !== null && mi >= lastMonth() ? 'disabled' : ''}>${ICON.right}</button>${mi !== null ? '<button class="sm" data-a="myear">Heel jaar</button>' : ''}</div></div>
    <div class="kpis"><div class="kpi"><div class="l"><span class="dot"></span>Inkomsten</div><div class="v">${money(s.income)}</div></div><div class="kpi"><div class="l"><span class="dot ex"></span>Uitgaven</div><div class="v">${money(s.expenses)}</div></div><div class="kpi"><div class="l"><span class="dot op"></span>Staat open</div><div class="v">${money(sumUn)}</div></div></div></div>
    ${chart(t.months)}</div>
  <div class="grid g4 mt">
    <div class="card stat"><div class="l"><span class="dot"></span>Inkomsten</div><div class="v">${money(s.income)}</div><div class="s">${P.inc.length} factu${P.inc.length === 1 ? 'ur' : 'ren'}</div></div>
    <div class="card stat"><div class="l"><span class="dot ex"></span>Uitgaven</div><div class="v">${money(s.expenses)}</div><div class="s">${P.exp.length} uitgave${P.exp.length === 1 ? '' : 'n'}</div></div>
    <div class="card stat"><div class="l"><span class="dot pr"></span>Marge</div><div class="v">${s.income ? Math.round(s.profit / s.income * 100) + '%' : '–'}</div><div class="s">van wat binnenkwam, hield je over</div></div>
    <div class="card stat"><div class="l">${extra[0]}</div><div class="v">${extra[1]}</div><div class="s">${extra[2]}</div></div></div>
  <div class="grid gside mt"><div class="grid" style="align-content:start">
    <section class="card"><div class="head"><h2>Inkomsten · ${label}</h2><a href="#invoices" class="small">Alles</a></div>${P.inc.length ? `<table><thead><tr><th>Datum</th><th>Klant</th><th>Betaald</th><th class="num">Bedrag</th></tr></thead><tbody>${[...P.inc].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 8).map((i) => `<tr class="go" data-h="#invoice/${i.id}"><td style="width:74px" class="faint">${shortDate(i.date)}</td><td><b>${esc(client(i.clientId)?.name || '')}</b><div class="small faint">${esc(C.invoiceWhat(i).slice(0, 60))}</div></td><td>${paidCell(i)}</td><td class="num"><b>${money(C.invoiceTotal(i))}</b></td></tr>`).join('')}</tbody></table>` : `<p class="empty">Geen inkomsten in ${label}.</p>`}</section>
    <section class="card"><div class="head"><h2>Uitgaven · ${label}</h2><a href="#expenses/all" class="small">Alles</a></div>${catList.length ? `<div class="catbar">${catList.map(([c, v]) => `<div class="r"><span>${esc(C.catLabel(c) || 'Nog geen categorie')}</span><b>${money(v)}</b><div class="track"><i style="width:${v / cmax * 100}%"></i></div></div>`).join('')}</div>` : `<p class="empty">Geen uitgaven in ${label}.</p>`}</section></div>
  <div class="grid" style="align-content:start">
    ${taxCard()}
    <section class="card glow"><div class="head"><h2>Boekhouding op orde</h2><b>${all ? Math.round(okAll / all * 100) : 100}%</b></div><div class="meter" style="height:8px;margin-bottom:14px"><i style="width:${all ? okAll / all * 100 : 100}%"></i></div>
      ${[['Inkomsten met pdf én bankbewijs', okI, yi.length, '#invoices/issues'], ['Uitgaven met bonnetje én bankbewijs', okE, ye.length, '#expenses/issues'], ['Bankbetalingen gecontroleerd', okB, yb.length, '#expenses/check']].map(([l, a, b, h]) => `<a class="act" href="${h}" style="color:inherit;padding:9px 2px"><div class="grow small">${l}</div><b class="${a < b ? '' : 'up'}">${a} / ${b}</b></a>`).join('')}</section>
    <section class="card"><div class="head"><h2>Actie nodig</h2>${acts.length ? `<span class="n">${acts.length}</span>` : ''}</div>${acts.length ? acts.map(([k, ic, a, b, h, l]) => `<div class="act"><div class="ic ${k}">${ic}</div><div class="grow"><b>${esc(a)}</b>${b ? `<div class="small faint">${esc(b)}</div>` : ''}</div><a class="btn sm" href="${h}">${l}</a></div>`).join('') : '<p class="empty">Niets te doen. Geniet ervan.</p>'}</section>
    <section class="card"><div class="head"><h2>Hoe je klanten betalen</h2><a href="#clients" class="small">Klanten</a></div><div class="grid g2" style="gap:12px"><div class="kpi"><div class="l">Gemiddeld betaald</div><div class="v">${ps.avg === null ? '–' : after(ps.avg)}</div></div><div class="kpi"><div class="l">Op tijd betaald</div><div class="v">${ps.pct === null ? '–' : ps.pct + '%'}</div></div></div><p class="small faint" style="margin-top:12px">${ps.paid} betaalde facturen, waarvan ${ps.viaBank} bewezen via je bank.${ps.late ? ` <b class="down">${ps.late} te laat.</b>` : ''}</p></section>
    <section class="card"><div class="head"><h2>Binnenkort</h2><a href="#todo" class="small">Alle taken</a></div><div class="list">${todosOpen().slice(0, 4).map(todoRow).join('') || '<p class="empty">Niets gepland.</p>'}</div></section>
    ${S.log.length ? `<section class="card"><div class="head"><h2>Gedaan voor jou</h2></div><div class="list">${S.log.slice(0, 5).map((l) => `<div class="item"><div class="grow">${l.link ? `<a href="${esc(l.link)}" style="color:inherit">${esc(LOG_NL(l.text))}</a>` : esc(LOG_NL(l.text))}<div class="small faint">${niceDate(l.at.slice(0, 10))}</div></div></div>`).join('')}</div></section>` : ''}</div></div>`;
  chartHooks(t.months);
};
function todoRow(t) {
  const a = C.todoAmount(S, t), late = !t.done && t.when < S.today;
  return `<div class="item"><input type="checkbox" ${t.done ? 'checked' : ''} data-c="todo" data-id="${t.id}" aria-label="Klaar: ${esc(C.todoLabel(t.what))}"><div class="grow"><b class="${t.done ? 'done' : ''}">${esc(C.todoLabel(t.what))}</b><div class="small" style="color:${late ? 'var(--bad)' : 'var(--mute)'};${late ? 'font-weight:600' : ''}">${late ? 'Moest klaar zijn op ' : t.type === 'Pay' ? 'Betalen voor ' : t.type === 'Declare' ? 'Indienen voor ' : 'Voor '}${niceDate(t.when)}</div>${t.how ? `<div class="small faint">${esc(HOW_NL[t.how] || t.how)}</div>` : ''}</div>${a ? `<b class="num">${money(a)}</b>` : ''}</div>`;
}

// ---------- inkomsten ----------
PAGES.invoices = (m, arg) => {
  if (['check', 'open', 'bank', 'draft', 'all', 'issues'].includes(arg)) ui.inv = arg; if (!ui.inv || ui.inv === 'start') ui.inv = incoming().length ? 'bank' : 'all'; if (ui.inv === 'check' && !checks().length) ui.inv = 'all'; if (ui.inv === 'bank' && !incoming().length) ui.inv = 'all';
  const f = { all: () => true, open: (i) => ['sent', 'ready'].includes(i.status), draft: (i) => i.status === 'draft', check: (i) => i.status === 'check' };
  const t = C.totals(S, year), un = unpaid(), ps = payStats(S.invoices.filter((i) => i.date?.startsWith(year)));
  f.issues = (i) => !invProof(i).ok;
  const T = [...(incoming().length ? [['bank', 'Nieuw geld, niet gekoppeld', incoming().length]] : []), ['all', 'Alle'], ['open', 'Openstaand', un.length], ['issues', 'Niet in orde', invIssues().length], ['draft', 'Concepten', S.invoices.filter(f.draft).length]];
  let body;
  if (ui.inv === 'bank') body = `<div class="info" style="margin-bottom:16px"><b>Geld dat binnenkwam, maar nog niet bij een factuur hoort.</b><p class="small" style="margin-top:4px">Kies de factuur, of maak er een. Bij Stripe komt er wat minder binnen dan je factureerde: je factureert het volle bedrag, en de Stripe-kosten zijn een aparte uitgave (de maandelijkse kostenfactuur van Stripe).</p></div><section class="card">${incoming().map(txRow).join('')}</section>`;
  else { const list = S.invoices.filter(f[ui.inv]).filter((i) => !i.date || i.date.startsWith(year) || !['all'].includes(ui.inv)).sort((a, b) => (b.date || '9').localeCompare(a.date || '9') || String(b.number).localeCompare(String(a.number)));
    body = `<section class="card">${list.length ? `<table><thead><tr><th>Datum</th><th>Klant</th><th>Nummer</th><th>Verstuurd</th><th>Betaald</th><th>Status</th><th class="num">Bedrag</th></tr></thead><tbody>${list.map((i) => `<tr class="go" data-h="${i.status === 'draft' ? '#make/' : '#invoice/'}${i.id}"><td style="white-space:nowrap" class="faint">${niceDate(i.date) || 'Geen datum'}</td><td><a href="${i.status === 'draft' ? '#make/' : '#invoice/'}${i.id}" style="color:inherit"><b>${esc(client(i.clientId)?.name || 'Onbekend')}</b></a><div class="small faint">${esc(C.invoiceWhat(i).slice(0, 70))}</div>${i.status === 'check' && i.note ? `<div class="small" style="color:var(--warn)">${esc(i.note)}</div>` : ''}</td><td class="faint" style="white-space:nowrap">${esc(i.number || '')}</td><td>${i.status === 'draft' || i.status === 'check' ? tag(i) : sentCell(i)}</td><td>${i.status === 'draft' || i.status === 'check' ? '' : paidCell(i)}</td><td>${i.status === 'draft' ? '' : invChips(i)}</td><td class="num"><b>${money(C.invoiceTotal(i))}</b></td></tr>`).join('')}</tbody></table>` : `<p class="empty">${ui.inv === 'issues' ? 'Al je inkomsten zijn in orde.' : 'Niets hier.'}</p>`}</section>`; }
  m.innerHTML = `${head('Inkomsten', 'Inkomsten', `<b>${money(t.income)}</b> gefactureerd in ${year}${un.length ? ` · <b>${money(un.reduce((a, i) => a + C.invoiceTotal(i), 0))}</b> staat nog open` : ''}`, `${yearPick()}<button data-a="outside">Stripe-factuur toevoegen</button><a class="btn pri" href="#make">Nieuwe factuur</a>`)}
  <div class="grid g4" style="margin-bottom:18px"><div class="card stat"><div class="l"><span class="dot"></span>Gefactureerd</div><div class="v">${money(t.income)}</div><div class="s">in ${year}</div></div><div class="card stat"><div class="l"><span class="dot op"></span>Staat open</div><div class="v">${money(un.reduce((a, i) => a + C.invoiceTotal(i), 0))}</div><div class="s">${un.length} factu${un.length === 1 ? 'ur' : 'ren'}${ps.late ? `, <span class="down">${ps.late} te laat</span>` : ''}</div></div><div class="card stat"><div class="l">Gemiddeld betaald</div><div class="v">${ps.avg === null ? '–' : after(ps.avg)}</div><div class="s">${ps.pct === null ? '' : `${ps.pct}% op tijd`}</div></div><div class="card stat"><div class="l">Bewezen via bank</div><div class="v">${ps.viaBank}<span class="faint" style="font-size:18px"> / ${ps.paid}</span></div><div class="s">betaalde facturen</div></div></div>
  ${tabs('inv', T)}<div class="err"></div>${body}`;
};
const MAIL = { nl: (i, c, s) => [`Factuur ${i.number} – ${s.company}`, `Beste ${c.name}\n\nIn bijlage vindt u factuur ${i.number} voor ${money(C.invoiceTotal(i))}. Graag betalen voor ${niceDate(i.due, 'nl-BE')}.\n\nBedankt voor het vertrouwen.\n\nMet vriendelijke groet\n${s.name}\n${s.company}`],
  pt: (i, c, s) => [`Fatura ${i.number} – ${s.company}`, `Olá ${c.name}\n\nEm anexo envio a fatura ${i.number} no valor de ${money(C.invoiceTotal(i))}. Agradeço o pagamento até ${niceDate(i.due, 'pt-PT')}.\n\nObrigado pela confiança.\n\n${s.name}\n${s.company}`],
  fr: (i, c, s) => [`Facture ${i.number} – ${s.company}`, `Bonjour ${c.name}\n\nVous trouverez en pièce jointe la facture ${i.number} de ${money(C.invoiceTotal(i))}. Merci de la payer avant le ${niceDate(i.due, 'fr-BE')}.\n\nBien à vous\n${s.name}\n${s.company}`],
  en: (i, c, s) => [`Invoice ${i.number} – ${s.company}`, `Hi ${c.name}\n\nPlease find attached invoice ${i.number} for ${money(C.invoiceTotal(i))}. You can pay it before ${niceDate(i.due, 'en-GB')}.\n\nThank you.\n\n${s.name}\n${s.company}`] };
const REMIND = { nl: (i, c, s) => [`Herinnering: factuur ${i.number}`, `Beste ${c.name}\n\nFactuur ${i.number} van ${money(C.invoiceTotal(i))} moest betaald zijn op ${niceDate(i.due, 'nl-BE')}. Ik zie de betaling nog niet. Misschien is ze aan je aandacht ontsnapt? Kan je ze deze week betalen?\n\nIs de betaling al onderweg? Dan mag je deze mail negeren.\n\nMet vriendelijke groet\n${s.name}\n${s.company}`],
  pt: (i, c, s) => [`Lembrete: fatura ${i.number}`, `Olá ${c.name}\n\nA fatura ${i.number}, no valor de ${money(C.invoiceTotal(i))}, venceu a ${niceDate(i.due, 'pt-PT')} e ainda não vejo o pagamento. Talvez tenha passado despercebida. Pode pagá-la esta semana?\n\nSe já pagou, ignore este email.\n\nObrigado\n${s.name}\n${s.company}`],
  fr: (i, c, s) => [`Rappel : facture ${i.number}`, `Bonjour ${c.name}\n\nLa facture ${i.number} de ${money(C.invoiceTotal(i))} devait être payée le ${niceDate(i.due, 'fr-BE')} et je ne vois pas encore le paiement. Elle vous a peut-être échappé. Pouvez-vous la payer cette semaine ?\n\nSi le paiement est déjà en route, ignorez cet e-mail.\n\nBien à vous\n${s.name}\n${s.company}`],
  en: (i, c, s) => [`Reminder: invoice ${i.number}`, `Hi ${c.name}\n\nInvoice ${i.number} for ${money(C.invoiceTotal(i))} was due on ${niceDate(i.due, 'en-GB')}, and I don't see the payment yet. Maybe it slipped through? Could you pay it this week?\n\nIf it is already on its way, please ignore this email.\n\nThank you\n${s.name}\n${s.company}`] };
PAGES.invoice = (m, i) => {
  const v = inv(i); if (!v) return void (location.hash = '#invoices'); const c = client(v.clientId), own = !!v.lines?.length;
  let next = '';
  if (v.status === 'check') next = `<div class="info step"><b>Is dit een echte factuur?</b><p class="small">${esc(v.note || '')}</p><button class="pri" data-a="outside" data-id="${i}">Ja, vul ze aan</button><button data-a="inv-del" data-id="${i}">Nee, verwijder ze</button></div>`;
  else if (v.sending) next = `<div class="info warn step"><b>Niet zeker of dit verstuurd is</b><p class="small">De verbinding viel weg tijdens het versturen. Open Recommand, kijk bij Documenten of ${esc(v.number)} er staat.</p><button data-a="inv-sent" data-id="${i}" data-how="peppol">Ze staat er</button><button data-a="unlock" data-id="${i}">Ze staat er niet, probeer opnieuw</button></div>`;
  else if (v.status === 'ready' || (v.status === 'paid' && own && !v.sent && !v.credit)) {
    const pep = c?.kind === 'be';
    next = `<div class="info step">${v.status === 'paid' ? `<span class="tag good" style="justify-self:start">Al betaald op ${niceDate(v.paidOn)}</span>` : ''}<b>${pep ? 'Verstuur ze via Peppol' : 'Mail ze naar je klant'}</b><p class="small">${pep ? 'Voor een Belgisch bedrijf is dit verplicht. Ze komt meteen in hun boekhouding.' : c?.kind === 'eu' ? 'Peppol is niet nodig voor klanten in het buitenland. Ze komt vanzelf in je intracommunautaire opgave.' : 'Peppol is niet nodig voor deze klant.'}</p>
    ${pep ? (S.has.recommand ? `<button class="pri big" data-a="peppol" data-id="${i}">Verstuur via Peppol</button>` : `<a class="btn pri" href="#settings">Koppel eerst Peppol</a>`) : `<button class="pri big" data-a="mail" data-id="${i}">Mail ze</button>`}
    ${pep ? `<button data-a="mail" data-id="${i}">Mail ook de pdf</button>` : ''}<button class="link" data-a="inv-sent" data-id="${i}">Ik heb ze zelf verstuurd</button></div>`;
  } else if (v.status === 'sent') next = `<div class="info step ${C.isLate(v) ? 'warn' : ''}"><b>${C.isLate(v) ? 'Te laat: ' : 'Wacht op '}${money(C.invoiceTotal(v))}</b>${C.isLate(v) ? `<button class="pri" data-a="remind" data-id="${i}">Stuur een herinnering</button>${v.reminded ? `<p class="small">Herinnering gestuurd op ${niceDate(v.reminded)}.</p>` : ''}` : ''}${S.has.ponto ? '<p class="small">De app volgt je rekening en zet ze zelf op betaald zodra het geld binnen is.</p>' : ''}<label>Betaald op<input type="date" id="paidon" value="${S.today}" max="${S.today}"></label><button class="${C.isLate(v) ? '' : 'pri'}" data-a="paid" data-id="${i}">Zet op betaald</button>${own ? `<button data-a="mail" data-id="${i}">Mail ze opnieuw</button>` : ''}</div>`;
  else if (v.status === 'paid' && !v.credit) next = `<div class="info step"><b>Betaald op ${niceDate(v.paidOn)}</b><div><button class="link" data-a="unpaid" data-id="${i}">Toch niet betaald</button></div></div>`;
  const pdf = v.file && /\.pdf$/i.test(v.file);
  m.innerHTML = `${head(`<a href="#invoices" style="color:inherit">Inkomsten</a> · ${esc(c?.name || 'Onbekende klant')}`, `${v.credit ? 'Creditnota' : 'Factuur'} ${esc(v.number || '')}`, `${esc(C.invoiceWhat(v))} · <b>${money(C.invoiceTotal(v))}</b>`, tag(v))}<div class="err"></div>
  <div class="view"><div>${pdf ? `<iframe src="/file?kind=IN&id=${i}#toolbar=0&view=FitH" title="Factuur"></iframe>` : v.file ? `<a class="btn" href="/file?kind=IN&id=${i}" target="_blank">Open het bestand</a>` : `<label class="dz" data-dz="inv" data-id="${i}" style="padding:60px 30px"><b>Sleep de pdf van deze factuur hier</b>of klik om ze te kiezen<input type="file" accept=".pdf,image/*"></label>`}</div>
  <div class="stack">${next}${timeline(v)}<div class="card"><dl class="kv"><dt>Klant</dt><dd>${c ? `<a href="#client/${c.id}">${esc(c.company || c.name)}</a>` : 'Onbekend'}</dd><dt>Voor</dt><dd>${esc(C.invoiceWhat(v))}</dd><dt>Datum</dt><dd>${niceDate(v.date)}</dd>${v.due && own && !v.credit ? `<dt>Betalen voor</dt><dd>${niceDate(v.due)}</dd>` : ''}${v.refNumber ? `<dt>Bij factuur</dt><dd>${esc(v.refNumber)}</dd>` : ''}${v.file ? `<dt>Bestand</dt><dd class="small">${esc(fileOf(v))}</dd>` : ''}</dl></div>
  <div class="stack" style="justify-items:start;gap:4px">${v.file ? `<button class="link" data-a="reveal" data-kind="IN" data-id="${i}">Toon in map</button>` : ''}${v.outside && v.status !== 'check' ? `<button class="link" data-a="outside" data-id="${i}">Wijzigen</button>` : ''}${own && !v.sent && v.status === 'ready' && !v.credit ? `<a href="#make/${i}" style="font-weight:600">Wijzigen</a>` : ''}${own && v.sent && !v.credit ? `<button class="link" data-a="credit" data-id="${i}">Maak een creditnota</button>` : ''}${!v.sent && v.status !== 'check' ? `<button class="link danger" data-a="inv-del" data-id="${i}">Verwijderen</button>` : ''}</div></div></div>`;
};
PAGES.make = (m, i) => {
  const old = i && inv(i); const pre = !old && i?.startsWith('c-') ? i.slice(2) : '';
  const d = old ? structuredClone(old) : { clientId: pre, date: S.today, due: C.addDays(S.today, S.settings.dueDays ?? 30), lines: [], note: '' }; if (!d.lines?.length) d.lines = [{ desc: '', qty: 1, price: '' }];
  m.innerHTML = `${head('<a href="#invoices" style="color:inherit">Inkomsten</a>', old ? 'Factuur wijzigen' : 'Nieuwe factuur', 'Rechts zie je meteen hoe ze eruitziet.')}<div class="make"><form class="card stack" id="mk" style="gap:22px;padding:28px" autocomplete="off">
    <label>Klant<select name="clientId">${opt('', 'Kies een klant', d.clientId)}${[...S.clients].sort((a, b) => a.name.localeCompare(b.name)).map((c) => opt(c.id, c.company && c.company !== c.name ? `${c.name} (${c.company})` : c.name, d.clientId)).join('')}${opt('+', '+ Nieuwe klant', '')}</select></label><div id="cmsg"></div>
    <div class="stack"><h3>Waarvoor is het?</h3><div class="ln small faint" style="margin-bottom:-6px"><span>Omschrijving</span><span>Aantal</span><span>Prijs</span><span></span></div><div id="lines" class="stack"></div><div><button type="button" class="link" id="more">+ Nog een lijn</button></div></div>
    <div class="form"><label class="s2">Factuurdatum<input type="date" name="date" value="${d.date}"></label><label class="s2">Betalen voor<input type="date" name="due" value="${d.due}"></label><label class="s2">Nummer<input name="number" value="${esc(d.number || S.next)}"></label><label>Datum of periode van de dienst<span class="small faint">Wettelijk verplicht als die anders is dan de factuurdatum. Bijvoorbeeld: 01/12/2026 – 31/12/2026</span><input name="served" value="${esc(d.served || '')}" placeholder="Leeg = zelfde als factuurdatum"></label></div>
    <div id="legal"></div>
    <details ${d.note ? 'open' : ''}><summary>Notitie toevoegen</summary><textarea name="note" style="margin-top:10px" aria-label="Notitie op de factuur">${esc(d.note)}</textarea></details>
    <div class="err"></div><div class="row"><button class="pri big">Factuur maken</button><button type="button" id="draft">Bewaar als concept</button>${old?.status === 'draft' ? `<button type="button" class="link danger" data-a="inv-del" data-id="${old.id}">Verwijderen</button>` : ''}</div></form><div class="paper" id="paper" aria-hidden="true"></div></div>`;
  const f = $('#mk'), L = $('#lines');
  const line = (l = { desc: '', qty: 1, price: '' }) => { const el = document.createElement('div'); el.className = 'ln'; el.innerHTML = `<input class="d" placeholder="Bijvoorbeeld: website" aria-label="Omschrijving" value="${esc(l.desc)}"><input class="q" inputmode="decimal" aria-label="Aantal" value="${esc(l.qty)}"><input class="p" inputmode="decimal" placeholder="€" aria-label="Prijs" value="${l.price === '' ? '' : esc(String(l.price).replace('.', ','))}"><button type="button" class="x" aria-label="Lijn verwijderen">×</button><textarea class="t" placeholder="Extra uitleg (mag leeg blijven)" aria-label="Extra uitleg" rows="1">${esc(l.detail || '')}</textarea>`; $('.x', el).onclick = () => { el.remove(); if (!L.children.length) line(); paint(); }; L.append(el); };
  d.lines.forEach(line); $('#more').onclick = () => { line(); L.lastChild.querySelector('.d').focus(); };
  const read = () => ({ ...val(f), id: old?.id, lines: [...L.children].map((e) => ({ desc: $('.d', e).value, qty: $('.q', e).value, price: $('.p', e).value, detail: $('.t', e).value })) });
  const paint = () => {
    const v = read(), c = client(v.clientId), s = S.settings; const ls = v.lines.map((l) => ({ ...l, qty: C.parseAmount(l.qty) || 0, price: C.parseAmount(l.price) || 0 })); const tot = ls.reduce((a, l) => a + C.lineTotal(l), 0);
    $('#paper').innerHTML = `<div class="row" style="justify-content:space-between"><div class="brand">${logoTag(24)}${esc(bizName())}</div><div style="text-align:right"><h3>Factuur</h3><b style="color:#2563EB">${esc(v.number)}</b></div></div><div class="row" style="justify-content:space-between;align-items:flex-start;flex-wrap:nowrap"><div><b>${esc(c ? c.company || c.name : 'Je klant')}</b><br>${c ? [c.street, [c.zip, c.city].filter(Boolean).join(' '), c.vat].filter(Boolean).map(esc).join('<br>') : ''}</div><div style="text-align:right;white-space:nowrap"><span class="faint">Factuurdatum</span> ${niceDate(v.date)}${v.served ? `<br><span class="faint">Datum dienst</span> ${esc(v.served)}` : ''}<br><span class="faint">Vervaldatum</span> ${niceDate(v.due)}</div></div><div>${ls.map((l) => `<div class="pl"><div><b>${esc(l.desc) || '<span class="faint">Wat je deed</span>'}</b>${l.qty !== 1 ? ` <span class="faint">× ${l.qty}</span>` : ''}${l.detail ? `<div class="faint">${esc(l.detail)}</div>` : ''}</div><span class="num">${money(C.lineTotal(l))}</span></div>`).join('')}</div><div class="sum"><span>Te betalen</span><b>${money(tot)}</b></div><div class="faint">${esc(C.vatNote(c, s))}${v.note ? `<br><br>${esc(v.note)}` : ''}</div>`;
    const miss = c ? C.clientMissing(c) : []; $('#cmsg').innerHTML = miss.length ? `<div class="info row"><span class="grow">Bij ${esc(c.name)} ontbreekt nog: ${miss.join(', ')}.</span><button type="button" class="sm" data-a="client-edit" data-id="${c.id}">Invullen</button></div>` : '';
    const lm = C.legalMissing({ ...v, lines: ls.filter((l) => l.desc || l.price) }, c, s); $('#legal').innerHTML = lm.length ? `<div class="info warn small"><b>Nog niet wettelijk in orde.</b> Ontbreekt: ${lm.map(esc).join(', ')}.</div>` : `<div class="info small"><b style="color:var(--good)">✓ Wettelijk in orde.</b> Nummer, datum, jouw gegevens, klant met adres${c && c.kind !== 'private' ? ' en btw-nummer' : ''}, omschrijving, aantal, prijs en de btw-vermelding (${esc(C.vatNote(c, s))}) staan erop.</div>`;
  };
  f.oninput = () => { $('.err', f).textContent = ''; paint(); }; f.clientId.onchange = () => { if (f.clientId.value === '+') { f.clientId.value = ''; keep = read(); clientForm(null, (nid) => { keep.clientId = nid; }); } paint(); };
  f.date.onchange = () => { f.due.value = C.addDays(f.date.value || S.today, S.settings.dueDays ?? 30); paint(); };
  if (keep) { const k = keep; keep = null; f.clientId.value = k.clientId; f.date.value = k.date; f.due.value = k.due; f.number.value = k.number; f.note.value = k.note; L.innerHTML = ''; k.lines.forEach(line); }
  snapshot = read; paint();
  const go = async (final) => { try { const r = await api('invoice', { ...read(), final }); await done(final ? 'Factuur gemaakt' : 'Concept bewaard', final ? '#invoice/' + r.id : '#invoices'); } catch (e) { fail(e); } };
  f.onsubmit = (e) => { e.preventDefault(); go(true); }; $('#draft').onclick = () => go(false);
};
let keep = null, snapshot = null;

// ---------- klanten ----------
PAGES.clients = (m) => {
  const list = [...S.clients].sort((a, b) => a.name.localeCompare(b.name)); const of = (c) => S.invoices.filter((i) => i.clientId === c.id); const tot = (c) => of(c).filter(C.counts).reduce((s, i) => s + C.invoiceTotal(i), 0);
  m.innerHTML = `${head('Klanten', 'Klanten', `${list.length} klant${list.length === 1 ? '' : 'en'} · samen <b>${money(list.reduce((s, c) => s + tot(c), 0))}</b> gefactureerd`, '<button class="pri" data-a="client-edit">Nieuwe klant</button>')}
  <section class="card">${list.length ? `<table><thead><tr><th>Naam</th><th>Betaalgedrag</th><th>Betaalt na</th><th>Staat open</th><th class="num">Gefactureerd</th></tr></thead><tbody>${list.map((c) => { const st = payStats(of(c)); const miss = C.clientMissing(c); return `<tr class="go" data-h="#client/${c.id}"><td><a href="#client/${c.id}" style="color:inherit"><b>${esc(c.name)}</b></a><div class="small faint">${esc(C.KINDS[c.kind])}${miss.length ? ` · <span class="down">ontbreekt: ${miss.join(', ')}</span>` : ''}</div></td><td><span class="tag ${st.label[1]}">${st.label[0]}</span></td><td class="faint">${st.avg === null ? '–' : st.avg ? `gemiddeld ${dagen(st.avg)}` : 'meteen'}</td><td>${st.open ? `<b>${money(st.open)}</b>` : '<span class="faint">–</span>'}</td><td class="num"><b>${money(tot(c))}</b></td></tr>`; }).join('')}</tbody></table>` : '<p class="empty">Nog geen klanten.</p>'}</section>`;
};
PAGES.client = (m, i) => {
  const c = client(i); if (!c) return void (location.hash = '#clients'); const list = S.invoices.filter((x) => x.clientId === i).sort((a, b) => (b.date || '').localeCompare(a.date || '')); const miss = C.clientMissing(c);
  const row = (k, v) => v ? `<dt>${k}</dt><dd>${esc(v)}</dd>` : ''; const tot = list.filter(C.counts).reduce((s, x) => s + C.invoiceTotal(x), 0); const st = payStats(list);
  m.innerHTML = `${head('<a href="#clients" style="color:inherit">Klanten</a>', esc(c.name), `${C.KINDS[c.kind]} · <b>${money(tot)}</b> gefactureerd`, `<button data-a="client-edit" data-id="${i}">Wijzigen</button><a class="btn pri" href="#make/c-${i}">Nieuwe factuur</a>`)}<div class="err"></div>
  <div class="grid g4" style="margin-bottom:18px"><div class="card stat"><div class="l">Betaalgedrag</div><div class="v" style="font-size:20px;margin-top:12px"><span class="tag ${st.label[1]}" style="font-size:14px">${st.label[0]}</span></div></div><div class="card stat"><div class="l">Betaalt gemiddeld</div><div class="v">${st.avg === null ? '–' : after(st.avg)}</div></div><div class="card stat"><div class="l">Op tijd</div><div class="v">${st.pct === null ? '–' : st.pct + '%'}</div><div class="s">van ${st.paid} betaalde facturen</div></div><div class="card stat"><div class="l"><span class="dot op"></span>Staat open</div><div class="v">${money(st.open)}</div>${st.late ? `<div class="s down">${st.late} te laat</div>` : ''}</div></div>
  <div class="grid" style="grid-template-columns:340px 1fr"><section class="card stack"><h2>Gegevens</h2>${miss.length ? `<div class="info warn">Ontbreekt nog: ${miss.join(', ')}.</div>` : ''}<dl class="kv">${row('Bedrijf', c.company)}${row('Adres', [c.street, [c.zip, c.city].filter(Boolean).join(' ')].filter(Boolean).join(', '))}${row('Btw-nummer', c.vat)}${row('E-mail', c.email)}${row('Telefoon', c.phone)}${row('Factuurtaal', Object.fromEntries(LANGS)[c.lang])}${row('Notities', c.notes)}${c.peppol ? row('Peppol', c.peppol.ok ? 'Ja' : 'Nog niet') : ''}</dl>${c.kind === 'be' && c.vat && S.has.recommand ? `<div><button class="sm" data-a="pepcheck" data-id="${i}">Zit deze klant op Peppol?</button></div>` : ''}${list.length ? '' : `<div><button class="link danger" data-a="client-del" data-id="${i}">Klant verwijderen</button></div>`}</section>
  <section class="card"><div class="head"><h2>Facturen</h2></div>${list.length ? `<table><thead><tr><th>Datum</th><th>Omschrijving</th><th>Verstuurd</th><th>Betaald</th><th class="num">Bedrag</th></tr></thead><tbody>${list.map((v) => `<tr class="go" data-h="#invoice/${v.id}"><td style="white-space:nowrap" class="faint">${niceDate(v.date)}</td><td><a href="#invoice/${v.id}" style="color:inherit">${esc(C.invoiceWhat(v))}</a><div class="small faint">${esc(v.number || '')}</div></td><td>${v.status === 'draft' || v.status === 'check' ? tag(v) : sentCell(v)}</td><td>${v.status === 'draft' || v.status === 'check' ? '' : paidCell(v)}</td><td class="num"><b>${money(C.invoiceTotal(v))}</b></td></tr>`).join('')}</tbody></table>` : '<p class="empty">Nog geen facturen.</p>'}</section></div>`;
};
function clientForm(c, after) {
  c = c || { kind: 'be', lang: 'nl', country: 'BE' }; const isNew = !c.id;
  open(`<form id="cf" autocomplete="off"><h2>${isNew ? 'Nieuwe klant' : esc(c.name) + ' wijzigen'}</h2><div class="seg">${Object.entries(C.KINDS).map(([k, l]) => `<label><input type="radio" name="kind" value="${k}" ${c.kind === k ? 'checked' : ''}>${l}</label>`).join('')}</div>
  <div class="form"><div id="vatrow" class="row" style="align-items:flex-end;flex-wrap:nowrap"><label class="grow">Btw-nummer<input name="vat" value="${esc(c.vat || '')}" placeholder="BE0123456789"></label><button type="button" id="look">Vul de rest aan</button></div>
  <label class="s3">Naam<input name="name" value="${esc(c.name || '')}" placeholder="Hoe je hen noemt"></label><label class="s3">Bedrijfsnaam<input name="company" value="${esc(c.company || '')}" placeholder="Voor op de factuur"></label>
  <label>Straat en nummer<input name="street" value="${esc(c.street || '')}"></label><label class="s2">Postcode<input name="zip" value="${esc(c.zip || '')}"></label><label class="s4">Gemeente<input name="city" value="${esc(c.city || '')}"></label>
  <label class="s3" id="ctry">Land<select name="country"></select></label><label class="s3">Factuurtaal<select name="lang">${LANGS.map(([k, l]) => opt(k, l, c.lang)).join('')}</select></label>
  <label class="s3">E-mail<input name="email" type="email" value="${esc(c.email || '')}"></label><label class="s3">Telefoon<input name="phone" value="${esc(c.phone || '')}"></label><label>Notities<textarea name="notes">${esc(c.notes || '')}</textarea></label></div>
  <div class="err"></div><div class="row"><button class="pri">Klant bewaren</button><button type="button" data-a="close">Annuleren</button></div></form>`);
  const f = $('#cf'); const kind = () => { const k = val(f).kind; $('#vatrow').style.display = k === 'private' ? 'none' : ''; $('#ctry').style.display = k === 'be' ? 'none' : ''; $('#look').style.display = k === 'world' ? 'none' : ''; f.vat.placeholder = k === 'eu' ? 'PT123456789' : 'BE0123456789'; const L = k === 'eu' ? COUNTRIES : k === 'world' ? WORLD : { BE: 'België', ...COUNTRIES, ...WORLD }; const cur = L[f.country.value] ? f.country.value : L[c.country] ? c.country : Object.keys(L)[0]; f.country.innerHTML = Object.entries(L).map(([a, b]) => opt(a, b, cur)).join(''); };
  kind(); $$('[name=kind]', f).forEach((r) => r.onchange = kind);
  $('#look').onclick = async (ev) => { const b = ev.target; b.disabled = true; b.textContent = 'Zoeken…'; $('.err', f).textContent = ''; try { let v = f.vat.value.replace(/[^A-Za-z0-9]/g, ''); if (/^\d/.test(v)) v = (val(f).kind === 'be' ? 'BE' + v.padStart(10, '0') : f.country.value + v); const r = await api('vat', { vat: v }); f.vat.value = v.toUpperCase(); if (r.name) { f.company.value = r.name; if (!f.name.value) f.name.value = r.name; } for (const k of ['street', 'zip', 'city']) if (r[k]) f[k].value = r[k]; if (COUNTRIES[r.country]) f.country.value = r.country; toast('Aangevuld. Kijk na of het klopt.'); } catch (e) { fail(e); } b.disabled = false; b.textContent = 'Vul de rest aan'; };
  f.onsubmit = async (e) => { e.preventDefault(); try { const r = await api('client', { id: c.id, ...val(f) }); if (after) after(r.id); else if (location.hash.startsWith('#make') && snapshot) keep = { ...snapshot(), clientId: r.id }; await done('Klant bewaard', location.hash.startsWith('#make') || !isNew ? null : '#client/' + r.id); } catch (x) { fail(x); } };
}

// ---------- uitgaven ----------
function acctCard() {
  const b = S.settings.bank, when = S.checked?.at || b?.at;
  if (!S.has.ponto) return `<label class="dz" data-dz="csv" style="margin-bottom:18px"><b>Sleep het CSV-bestand van je bank hier</b>Bijvoorbeeld een export uit KBC. Of koppel je bank via Ponto bij Instellingen, dan komen je betalingen er vanzelf in.<input type="file" accept=".csv,.txt,text/csv"></label>`;
  return `<div class="card acct" style="margin-bottom:18px;padding:18px 22px">${(b?.accounts || []).map((a) => `<div><div class="small faint">${esc(C.nice(a.name))} ${a.last4 ? '··· ' + esc(a.last4) : ''}</div><div class="bal">${money(a.balance)}</div></div>`).join('')}<div class="grow small faint">${when ? `Laatst opgehaald ${new Date(when).toLocaleString('nl-BE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}. De app kijkt elk uur.` : ''}${S.checked?.bank ? `<div class="down">${esc(S.checked.bank)}</div>` : ''}</div><a class="btn sm" href="#bank">Alle bankverrichtingen</a><button class="sm" data-a="sync">Nu ophalen</button></div>`;
}
PAGES.expenses = (m, arg) => {
  const q = toCheck(), nm = missing().length, pv = privs();
  if (arg === 'missing') arg = 'issues'; if (['check', 'all', 'issues', 'private'].includes(arg)) ui.exp = arg; if (!ui.exp || ui.exp === 'missing') ui.exp = q.length ? 'check' : 'all';
  const t = C.totals(S, year);
  const T = [['check', 'Te controleren', q.length], ['all', 'Alle uitgaven'], ['issues', 'Niet in orde', expIssues().length + stripeGaps().length], ['private', 'Privé', pv.length]];
  m.innerHTML = `${head('Uitgaven', 'Uitgaven', `<b>${money(t.expenses)}</b> zakelijke uitgaven in ${year}. Een bankbetaling telt pas mee als jij zegt dat ze zakelijk is.`, `${ui.exp === 'check' || ui.exp === 'private' ? '' : yearPick()}<button class="pri" data-a="expense">Uitgave toevoegen</button>`)}
  ${acctCard()}${tabs('exp', T)}<div class="err"></div><div id="ex"></div>`;
  const box = $('#ex');
  if (ui.exp === 'check') return review(box);
  if (ui.exp === 'private') { box.innerHTML = `<section class="card"><p class="faint" style="margin-bottom:8px">Deze betalingen tellen niet mee in je boekhouding. Toch zakelijk? Zet ze terug.</p>${pv.length ? pv.map((t) => `<div class="item"><div class="faint small" style="width:70px">${shortDate(t.date)}</div><div class="grow"><b>${esc(C.txLabel(t))}</b><div class="small faint">${t.match.why === 'own' ? 'Overschrijving naar je eigen rekening' : t.match.why === 'before' ? 'Automatisch: eerder ook privé' : 'Door jou op privé gezet'}</div></div><span class="amtcell">${money(-t.amount)}</span><button class="sm" data-a="tx-back" data-id="${t.id}">Toch zakelijk</button></div>`).join('') : '<p class="empty">Nog niets op privé gezet.</p>'}</section>`; return; }
  const list = ui.exp === 'issues' ? expIssues() : S.expenses.filter((e) => e.date.startsWith(year)).sort((a, b) => b.date.localeCompare(a.date)); const total = list.reduce((s, e) => s + e.amount, 0); const gaps = stripeGaps(), risky = riskyExp();
  box.innerHTML = `<label class="dz" data-dz="new" style="margin-bottom:18px"><b>Sleep je bonnetjes en facturen hier</b>Alles tegelijk mag. De app leest ze en koppelt elk aan de juiste uitgave.<input type="file" accept=".pdf,image/*,.heic" multiple></label>
  ${S.bills.length ? `<section class="card" style="margin-bottom:18px"><div class="head"><h2>Bonnetjes die nog niet gekoppeld zijn</h2></div><p class="faint small" style="margin-bottom:6px">Ze koppelen vanzelf zodra de betaling op je rekening verschijnt.</p><div class="list">${S.bills.map((b) => `<div class="item"><div class="grow"><a href="/file?kind=BILL&id=${b.id}" target="_blank"><b>${esc(b.read?.what || b.name)}</b></a><div class="small faint">${[b.read?.amount ? money(b.read.amount) : '', niceDate(b.read?.date)].filter(Boolean).join(', ') || esc(b.name)}${b.read?.maybe ? `. <b class="down">Misschien heb je deze al: ${esc(b.read.maybe)}</b>` : ''}</div></div><div class="row"><button class="sm" data-a="bill-new" data-id="${b.id}">Als uitgave toevoegen</button>${nm ? `<select class="sm" data-c="billto" data-id="${b.id}" aria-label="Koppel aan een uitgave" style="width:auto;max-width:210px">${opt('', 'Koppel aan…', '')}${missing().map((e) => opt(e.id, `${e.what} ${money(e.amount)}`, '')).join('')}</select>` : ''}<button class="link danger" data-a="bill-del" data-id="${b.id}">Verwijderen</button></div></div>`).join('')}</div></section>` : ''}
  ${ui.exp === 'issues' && gaps.length ? `<section class="card" style="margin-bottom:18px"><div class="head"><h2>Stripe-kostenfacturen die ontbreken</h2></div><p class="faint small" style="margin-bottom:10px">Stripe hield deze kosten af van je uitbetalingen. Download de maandelijkse “Tax invoice” in Stripe (Instellingen › Documenten) en sleep ze hierboven. Het bedrag is een schatting uit je bank.</p>${gaps.map((g) => `<div class="item"><div class="grow"><b>Stripe fees ${monthName(g.month)}</b><div class="small faint">ongeveer ${money(g.fee)}</div></div><span class="tag bad">ontbreekt</span></div>`).join('')}</section>` : ''}
  ${ui.exp === 'issues' && risky.length ? `<section class="card" style="margin-bottom:18px"><div class="head"><h2>Vraag na bij je boekhouder</h2><b>${money(risky.reduce((a, e) => a + e.amount, 0))}</b></div><p class="faint small" style="margin-bottom:6px">Deze uitgaven staan in een categorie die meestal niet aftrekbaar is (sport, gezondheid, privé). Ze tellen nu mee in je uitgaven.</p><div class="list">${risky.map((e) => `<div class="item" data-e="${e.id}" style="cursor:pointer"><div class="grow"><b>${esc(e.what)}</b><div class="small faint">${niceDate(e.date)} · ${esc(C.catLabel(e.category))}</div></div><b>${money(e.amount)}</b></div>`).join('')}</div></section>` : ''}
  <section class="card"><div class="head"><h2>${ui.exp === 'issues' ? 'Bonnetje of bankbewijs ontbreekt' : `Alle uitgaven in ${year}`}</h2><b>${money(total)}</b></div>
  ${list.length ? `<table><thead><tr><th>Datum</th><th>Omschrijving</th><th>Categorie</th><th>Bewijs</th><th>Bonnetje</th><th class="num">Bedrag</th></tr></thead><tbody>${list.map((e) => `<tr class="go" data-e="${e.id}" data-dz="exp" data-id="${e.id}"><td style="white-space:nowrap" class="faint">${niceDate(e.date)}</td><td><b>${esc(e.what)}</b>${e.note ? `<div class="small faint">${esc(e.note)}</div>` : ''}${e.file ? `<div class="fname">${esc(fileOf(e))}</div>` : ''}</td><td>${e.category ? `<span class="faint">${esc(C.catLabel(e.category))}</span>` : `<select class="sm" data-stop data-c="cat" data-id="${e.id}" aria-label="Categorie" style="width:auto">${catOpts('')}</select>`}</td><td>${expChips(e)}</td><td>${e.file ? `<a href="/file?kind=OUT&id=${e.id}" target="_blank" data-stop>Openen</a>` : e.noReceipt ? '<span class="faint">Niet nodig</span>' : `<div class="row" style="gap:8px;flex-wrap:nowrap"><span class="tag bad">Ontbreekt</span>${addInvoice(e, 'Toevoegen')}</div>`}</td><td class="num"><b>${money(e.amount)}</b></td></tr>`).join('')}</tbody></table>` : `<p class="empty">${ui.exp === 'issues' ? 'Al je uitgaven hebben een bonnetje en bankbewijs.' : 'Niets hier.'}</p>`}</section>`;
};
// One bank payment at a time: business or private.
let reviewedToday = 0;
function review(box) {
  const q = toCheck(); const A = ui.after && S.expenses.find((e) => e.id === ui.after.exp);
  if (!A) ui.after = null;
  if (!q.length && !A) { box.innerHTML = `<div class="card glow donebox"><div class="ok">✓</div><h2>Alles gecontroleerd</h2><p class="faint" style="margin:8px 0 22px">Elke bankbetaling is zakelijk of privé. Je boekhouding klopt met je rekening.</p><a class="btn pri" href="#expenses/missing">Ontbrekende bonnetjes bekijken</a></div>`; return; }
  if (!A && !q.find((t) => t.id === ui.cur)) ui.cur = q[0].id;
  const t = A ? null : q.find((x) => x.id === ui.cur), idx = t ? q.indexOf(t) : -1, total = q.length + reviewedToday;
  let card;
  if (A) {
    const bills = S.bills.filter((b) => b.read?.amount && Math.abs(b.read.amount - A.amount) < 0.011);
    card = `<div class="card glow paycard enter" id="pc"><div class="date">Zakelijke uitgave toegevoegd</div><div class="who">${esc(A.what)}</div><div class="raw">${niceDate(A.date)}${A.category ? ' · ' + esc(C.catLabel(A.category)) : ''}</div><div class="amt">${money(A.amount)}</div>
      <div class="after">${A.category ? '' : `<label>Categorie<select data-c="cat" data-id="${A.id}">${catOpts('')}</select></label>`}
      ${A.file ? `<div class="info row"><span class="grow">Bonnetje gekoppeld: <b>${esc(fileOf(A))}</b></span><span class="tag good">bewezen</span></div>` : A.noReceipt ? '<div class="info">Geen bonnetje nodig.</div>' : `${bills.map((b) => `<button class="blue" data-a="bill-link" data-id="${b.id}" data-to="${A.id}">Koppel ${esc(b.read?.what || b.name)} (${money(b.read.amount)})</button>`).join('')}<label class="dz" data-dz="exp" data-id="${A.id}"><b>Sleep het bonnetje of de factuur hier</b>of klik om te kiezen. Zo is het bewezen.<input type="file" accept=".pdf,image/*,.heic"></label>`}
      <div class="row"><button class="pri grow" data-a="next" style="padding:15px">${q.length ? 'Volgende betaling' : 'Klaar'} <kbd>↵</kbd></button>${A.file || A.noReceipt ? '' : `<button data-a="exp-no" data-id="${A.id}">Geen bonnetje nodig</button>`}<button class="link" data-a="tx-undo" data-id="${ui.after.tx}" data-back="1">Ongedaan maken</button></div></div></div>`;
  } else {
    const p = C.plan(S, t), hint = p.hint?.id && S.expenses.find((e) => e.id === p.hint.id), sug = p.do === 'create' ? p : C.guessSupplier(`${t.name} ${t.info}`, S.expenses), name = C.nice(sug.what || C.txLabel(t));
    card = `<div class="card glow paycard enter" id="pc"><div class="date">${new Date(t.date + 'T12:00:00').toLocaleDateString('nl-BE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div><div class="who">${esc(C.txLabel(t))}</div><div class="raw">${esc((t.info || t.name).slice(0, 160))}</div><div class="amt">${money(-t.amount)}</div>
      ${hint ? `<div class="hint">Lijkt op je uitgave: <b style="color:#fff">${esc(hint.what)}</b> ${money(hint.amount)}</div>` : sug.category ? `<div class="hint">Voorstel: ${esc(C.catLabel(sug.category))}</div>` : ''}
      <form id="bizf" class="form" style="margin-top:24px;text-align:left;position:relative" autocomplete="off" ${hint ? 'hidden' : ''}><label class="s3">Omschrijving<input name="what" value="${esc(name)}"></label><label class="s3">Categorie<select name="category">${catOpts(sug.category || '')}</select></label></form>
      <div class="choice"><button data-a="tx-priv" data-id="${t.id}">Privé <kbd>P</kbd></button>${hint ? `<button class="blue" data-a="tx-link" data-id="${t.id}" data-to="${hint.id}">Zakelijk · koppel <kbd>Z</kbd></button>` : `<button class="blue" data-a="tx-biz" data-id="${t.id}">Zakelijk <kbd>Z</kbd></button>`}</div>
      ${hint ? `<div style="margin-top:12px;position:relative"><button class="link small" data-a="tx-newinstead">Nee, het is een andere uitgave</button></div>` : ''}</div>`;
  }
  box.innerHTML = `<div class="review"><div><div class="progress"><span>${t ? `Betaling ${idx + 1} van ${q.length}` : 'Toegevoegd'}</span><div class="meter"><i style="width:${total ? reviewedToday / total * 100 : 0}%"></i></div><span>${q.length} te gaan</span></div>${card}<p class="small faint" style="text-align:center;margin-top:14px">Sneltoetsen: <kbd>Z</kbd> zakelijk · <kbd>P</kbd> privé · <kbd>↑</kbd> <kbd>↓</kbd> vorige of volgende</p></div>
  <aside class="card"><div class="head"><h2>Nog te controleren</h2><span class="n blue">${q.length}</span></div><div class="queue list">${q.map((x) => `<div class="item ${t && x.id === t.id ? 'on' : ''}" data-a="pick" data-id="${x.id}"><div class="grow"><b style="font-weight:600">${esc(C.txLabel(x))}</b><div class="small faint">${shortDate(x.date)}</div></div><span class="amtcell">${money(-x.amount)}</span></div>`).join('')}</div></aside></div>`;
  const f = $('#bizf'); if (f && t) f.onsubmit = (e) => { e.preventDefault(); $('[data-a="tx-biz"]')?.click(); };
}
async function swoop(cls) { const c = $('#pc'); if (!c) return; c.classList.remove('enter'); c.classList.add(cls); await new Promise((r) => setTimeout(r, 260)); }
function expenseForm(e, file, pre = {}, tx, bill) {
  const n = e || { date: pre.date || S.today, what: pre.what || (bill && !pre.amount ? C.cleanName(bill.name.replace(/\.\w+$/, '').replace(/^[\d.:\-_ ]+/, '')) : ''), amount: pre.amount ?? '', category: pre.category || '', rc: pre.rc, years: 1 }; const read = bill && (pre.amount || pre.usd || pre.date);
  const src = bill ? `/file?kind=BILL&id=${bill.id}` : e?.file ? `/file?kind=OUT&id=${e.id}` : ''; const kind = bill?.file || e?.file || ''; const prev = /\.pdf$/i.test(kind) ? `<iframe src="${src}#toolbar=0&view=FitH" title="Bonnetje" style="width:100%;height:220px;border:0;border-radius:14px;background:#fff"></iframe>` : /\.(png|jpe?g|webp|gif)$/i.test(kind) ? `<img src="${src}" alt="Bonnetje" style="max-height:220px;max-width:100%;justify-self:center;border-radius:14px">` : '';
  open(`<form id="ef" autocomplete="off"><h2>${e ? 'Uitgave wijzigen' : 'Nieuwe uitgave'}</h2>${prev}${read ? `<div class="info small">${pre.usd ? `Dit bonnetje is in dollar${pre.usd !== true ? ` ($${pre.usd})` : ''}. Vul de euro’s in die van je rekening gingen.` : 'Gelezen uit je bestand. Kijk na of het klopt.'}</div>` : ''}${pre.maybe ? `<div class="info warn small">Misschien heb je deze al: ${esc(pre.maybe)}.</div>` : ''}
  <div class="form"><label class="s4">Wat kocht je?<input name="what" value="${esc(n.what)}" placeholder="Bijvoorbeeld: Canva" ${n.what ? '' : 'autofocus'}></label><label class="s2">Bedrag (€)<input name="amount" inputmode="decimal" value="${n.amount === '' ? '' : String(n.amount).replace('.', ',')}" ${n.what && n.amount === '' ? 'autofocus' : ''}></label><label class="s2">Datum<input name="date" type="date" value="${n.date}"></label><label class="s4">Categorie<select name="category">${catOpts(n.category)}</select></label>
  <label ${bill ? 'style="display:none"' : ''}>${e?.file ? 'Bonnetje vervangen' : 'Bonnetje'}<span id="fn" class="small faint">${e?.file ? esc(fileOf(e)) : ''}</span><input type="file" id="ff" accept=".pdf,image/*,.heic"></label>
  <label class="check"><input type="checkbox" name="rc" ${n.rc ? 'checked' : ''}><span>Het is een <b>buitenlandse factuur zonder btw</b> (0% of “reverse charge” erop)</span></label>
  <label class="check"><input type="checkbox" name="noReceipt" ${n.noReceipt ? 'checked' : ''}><span>Ik heb hiervoor geen bonnetje nodig</span></label>
  <details ${n.note || n.years > 1 ? 'open' : ''}><summary>Meer</summary><div class="form" style="margin-top:12px"><label>Notitie<input name="note" value="${esc(n.note || '')}"></label><label>Over hoeveel jaar spreid je de kost?<span class="small faint">Alleen voor grote aankopen zoals een laptop (3 jaar).</span><input name="years" type="number" min="1" max="10" value="${n.years || 1}"></label></div></details></div>
  <div class="err"></div><div class="row"><button class="pri">Uitgave bewaren</button><button type="button" data-a="close">${bill ? 'Wacht op de bankbetaling' : 'Annuleren'}</button><span class="grow"></span>${e?.file ? `<button type="button" class="link" data-a="reveal" data-kind="OUT" data-id="${e.id}">Toon in map</button>` : ''}${e ? `<button type="button" class="link danger" data-a="exp-del" data-id="${e.id}">Verwijderen</button>` : ''}</div></form>`);
  let up = null; const f = $('#ef'); $('#ff').onchange = async (ev) => { up = ev.target.files[0]; if (!up || e || tx) return; const t = await pdfText(up); if (!t) return; const r = C.readReceipt(t, S.expenses); if (!f.what.value && r.what) f.what.value = r.what; if (!f.amount.value && r.amount) f.amount.value = String(r.amount).replace('.', ','); if (r.date) f.date.value = r.date; if (!f.category.value && r.category) f.category.value = r.category; if (r.rc) f.rc.checked = true; };
  f.what.onchange = () => { if (!f.category.value) { const g = C.guessSupplier(f.what.value, S.expenses); if (g.category) f.category.value = g.category; } };
  f.onsubmit = async (ev) => { ev.preventDefault(); const b = $('button.pri', f); b.disabled = true; let id = e?.id; try { const r = await api('expense', { id, ...val(f), billId: bill?.id }); id = r.id; if (up) await api(`upload?kind=OUT&id=${id}&name=${encodeURIComponent(up.name)}`, null, up); if (tx) await api('bank-match', { id: tx.id, type: 'expense', to: id }); await done('Uitgave bewaard'); } catch (x) { if (id && !e) e = { id }; b.disabled = false; fail(x); } };
}
async function pdfText(file) {
  if (!/pdf$/i.test(file.name)) return ''; try { const L = await import('/pdf.min.mjs'); L.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs'; const d = await L.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise; let out = ''; for (let p = 1; p <= Math.min(3, d.numPages); p++) { const t = await (await d.getPage(p)).getTextContent(); let y = null; for (const it of t.items) { if (y !== null && Math.abs(it.transform[5] - y) > 3) out += '\n'; else if (out) out += ' '; out += it.str; y = it.transform[5]; } out += '\n'; } return out; } catch { return ''; }
}
const queue = [];
async function newFiles(files) {
  let ok = 0, dbl = 0; const bad = []; toast(files.length > 1 ? `${files.length} bestanden lezen…` : 'Je bonnetje lezen…');
  for (const f of files) try { const r = await api(`intake?name=${encodeURIComponent(f.name)}`, null, f); if (r.result === 'waiting') queue.push(r.id); else if (r.result === 'double') dbl++; else { ok++; if (files.length === 1) toast(`Gekoppeld aan ${r.what}`); } } catch (e) { bad.push(`${f.name}: ${e.message}`); }
  await refresh(); render(); if (files.length > 1 || dbl) toast([ok ? `${ok} gekoppeld` : '', queue.length ? `${queue.length} na te kijken` : '', dbl ? `${dbl} had je al` : ''].filter(Boolean).join(', '));
  if (bad.length) fail(new Error(bad.join('\n'))); else if (files.length === 1 && queue.length) nextFile(); else queue.length = 0;
}
function nextFile() { const b = S.bills.find((x) => x.id === queue.shift()); if (b) expenseForm(null, null, b.read || {}, null, b); }

// ---------- bank (alle verrichtingen) ----------
function txDo(t) {
  if (t.match) {
    const M = t.match; const os = M.type === 'invoice' ? (M.ids || [M.id]).map(inv).filter(Boolean) : []; const e = M.type === 'expense' && S.expenses.find((x) => x.id === M.id);
    return `<span class="faint">${M.type === 'ignore' ? (M.why === 'own' ? 'Je eigen geld, telt niet mee' : 'Privé, telt niet mee') : M.type === 'invoice' ? 'Betaald: ' + os.map((o) => `<a href="#invoice/${o.id}">${esc(client(o.clientId)?.name || '')} ${esc(o.number || '')}</a>`).join(', ') : `Uitgave: ${esc(e?.what || '')}`}</span>${e && C.needsInvoice(e) ? ` ${addInvoice(e)}` : ''} <button class="link" data-a="tx-undo" data-id="${t.id}">Ongedaan maken</button>`;
  }
  const p = C.plan(S, t), h = p.hint;
  if (t.amount > 0) { const o = h?.ids && inv(h.ids[0]); const list = unpaid(); return `<div class="row">${o ? `<button class="pri sm" data-a="tx" data-id="${t.id}" data-type="invoice" data-to="${o.id}">${h.fee ? 'Via Stripe: ' : 'Betaald: '}${esc(client(o.clientId)?.name || '')} ${esc(o.number || '')}</button>` : ''}${list.length ? `<select class="sm" data-c="txinv" data-id="${t.id}" style="width:auto" aria-label="Kies factuur">${opt('', o ? 'Andere factuur' : 'Voor welke factuur?', '')}${list.map((i) => opt(i.id, `${client(i.clientId)?.name || ''} ${i.number || ''} ${money(C.invoiceTotal(i))}`, '')).join('')}</select>` : ''}<button class="sm blue" data-a="tx-inv" data-id="${t.id}">${/stripe/i.test(t.name) ? 'Stripe-factuur toevoegen' : 'Factuur toevoegen'}</button><button class="sm" data-a="tx" data-id="${t.id}" data-type="ignore">Geen inkomen (privé, terugbetaling)</button></div>`; }
  return `<div class="row"><button class="sm blue" data-a="pick" data-id="${t.id}">Controleren</button></div>`;
}
const txRow = (t) => `<div class="tx"><span class="faint">${niceDate(t.date)}</span><div><b>${esc(C.txLabel(t))}</b>${t.info && t.info !== t.name ? `<div class="small faint">${esc(t.info.slice(0, 120))}</div>` : ''}</div><span class="amt ${t.amount > 0 ? 'in' : ''}">${t.amount > 0 ? '+' : ''}${money(t.amount)}</span><div class="do">${txDo(t)}</div></div>`;
PAGES.bank = (m) => {
  const list = S.bank.filter((t) => ui.bank === 'open' ? !t.match : ui.bank === 'done' ? t.match : true).sort((a, b) => b.date.localeCompare(a.date)); const lim = ui.limit.bank || 40;
  m.innerHTML = `${head('<a href="#expenses" style="color:inherit">Uitgaven</a> · Bank', 'Bankverrichtingen', 'Alles wat op je rekening gebeurde, in en uit.')}${acctCard()}<div class="err"></div>
  ${S.bank.length ? `${tabs('bank', [['open', 'Open', S.bank.filter((t) => !t.match).length], ['done', 'Verwerkt'], ['all', 'Alles']])}<section class="card">${list.slice(0, lim).map(txRow).join('') || '<p class="empty">Alles is verwerkt.</p>'}${list.length > lim ? '<p style="margin-top:14px"><button data-a="more">Meer tonen</button></p>' : ''}</section>` : ''}`;
};

// ---------- taken ----------
PAGES.todo = (m) => {
  const list = ui.todo === 'open' ? todosOpen() : S.todos.filter((t) => t.done).sort((a, b) => b.when.localeCompare(a.when));
  m.innerHTML = `${head('Taken', 'Taken', 'Aangiftes, betalingen en wat je niet mag vergeten.', '<button class="pri" data-a="todo-new">Taak toevoegen</button>')}${tabs('todo', [['open', 'Te doen', todosOpen().length], ['done', 'Klaar']])}<section class="card" style="max-width:820px"><div class="list">${list.map(todoRow).join('') || '<p class="empty">Niets hier.</p>'}</div></section>`;
};

// ---------- belastingen ----------
const e0 = (n) => money(n).replace(/,00$/, '');
const tPlan = () => T.plan(S);
const TY = () => { const ys = T.years(S); return ys.includes(ui.ty) ? ui.ty : ys[0]; };
let savePlanT;
async function savePlan(p, now) { S.settings.plan = { ...tPlan(), ...p }; clearTimeout(savePlanT); const go = async () => { try { await api('settings', { plan: S.settings.plan }); } catch (e) { fail(e); } }; if (now) await go(); else savePlanT = setTimeout(go, 500); }
const fundMail = (c) => raw(() => { const s = S.settings; return `mailto:?subject=${encodeURIComponent(`Hoger inkomen ${c.y}${s.vat ? ` – ${s.vat}` : ''}`)}&body=${encodeURIComponent(`Beste\n\nMijn netto beroepsinkomen voor ${c.y} wordt hoger dan waarop mijn voorlopige bijdragen nu gebaseerd zijn. Ik schat het nu op ongeveer ${money(c.N)}${c.L.ann !== c.N ? `, omgerekend naar een heel jaar ${money(c.L.ann)}` : ''}.\n\nKunnen jullie mijn voorlopige bijdragen voor ${c.y} herberekenen? En hoeveel moet ik vóór 31 december bijbetalen om verhogingen te vermijden?\n\nAlvast bedankt.\n\nMet vriendelijke groet\n${s.name || ''}${s.company ? `\n${s.company}` : ''}${s.vat ? `, ondernemingsnummer ${s.vat}` : ''}`)}`; });

function roomTile(label, value, sub, used, total, after, bad) {
  const pct = total > 0 ? Math.max(0, Math.min(100, used / total * 100)) : 100;
  return `<div class="tz-tile"><div class="l">${label}</div><div class="tz-v ${bad ? 'down' : ''}">${e0(Math.floor(value))}</div><div class="s">${sub}</div><div class="meter" style="margin:14px 0 8px"><i class="${bad ? 'bad' : ''}" style="width:${pct}%"></i></div><div class="small faint">${after}</div></div>`;
}
function taxRooms(P) {
  const { now, rooms, marg, r, cur, books, vat } = P, used = now.R;
  const socAfter = rooms.soc > 0 ? `Daarna kost elke € 100 extra je ± ${e0(P.at(rooms.soc + 100).L.total - P.at(rooms.soc).L.total)} aan bijdragen.` : `Elke € 100 extra kost je nu ± ${e0(marg.soc)} aan bijdragen.`;
  const taxAfter = `Daarna ${Math.round(r.tax.br[0][1] * 100)}% belasting, plus ${Math.round(P.p.muni * 100)}% gemeentebelasting.`;
  const vatUsed = cur ? books.vat : Math.max(books.vat, P.plan.rNext);
  return `<div class="grid g3">
    ${roomTile('Sociale bijdragen', rooms.soc, rooms.soc > 0 ? 'nog te factureren zonder extra bijdragen' : 'je betaalt al bijdragen op elke extra euro', used, used + rooms.soc, socAfter, rooms.soc === 0 && marg.soc > 0)}
    ${roomTile('Personenbelasting', rooms.tax, 'nog te factureren zonder personenbelasting', used, used + rooms.tax, rooms.tax > 0 ? taxAfter : `Elke € 100 extra kost je ± ${e0(marg.tax)} belasting.`, rooms.tax === 0)}
    ${roomTile('Btw', Math.max(0, rooms.vat), 'nog te factureren aan Belgische klanten', vatUsed, vat.limit, `Grens ${e0(vat.limit)}: ${vat.how}. Klanten in een ander land tellen niet mee.`, rooms.vat < 0)}</div>
    ${P.p.status === 'student' ? `<p class="small faint" style="margin-top:16px">Fiscaal ten laste van je ouders: netto ± ${e0(now.netRes)} van max. ${e0(r.dep)}${now.netRes <= r.dep ? `. Nog ${e0(rooms.dep)} omzet ruimte.` : '. <b class="down">Je gaat erover.</b>'}</p>` : ''}`;
}
function yearRows(P) {
  const { now, cur, books, y } = P; const row = (l, v, cls = '', note = '') => `<tr class="${cls}"><td>${l}${note ? `<div class="small faint">${note}</div>` : ''}</td><td class="num">${v}</td></tr>`;
  const keep = now.R - (cur ? books.cash : Math.max(books.cash, P.plan.kNext)) - now.L.total - now.tax.total;
  const nq = now.L.quarters.length;
  return `<table class="tz-wf"><tbody>
    ${row(cur ? 'Omzet' : 'Omzet (verwacht)', money(now.R))}
    ${row(`Sociale bijdragen betaald in ${y}`, '− ' + money(now.P), '', 'Bijdragen trek je af in het jaar dat je ze betaalt')}
    ${row(now.useFlat ? 'Forfaitaire kosten (30%)' : 'Echte kosten', '− ' + money(now.costs), '', `Je echte aftrekbare kosten: ${money(now.K)}. Het forfait: ${money(now.flat)}. De app neemt het hoogste.`)}
    ${row('Netto belastbaar inkomen', money(now.N), 'tot')}
    ${nq && nq < 4 ? row(`Voor je fonds × 4/${nq}`, money(now.L.ann), '', `Je was ${nq} kwarta${nq > 1 ? 'len' : 'al'} zelfstandige. Je fonds rekent dat om naar een heel jaar.`) : ''}
    ${now.ent ? row('Ondernemersaftrek (10%, max. € 620)', '− ' + money(now.ent)) : ''}
    ${now.wageNet ? row('Ander loon', '+ ' + money(now.wageNet), '', `${money(now.W)} min 30% forfait`) : ''}
    ${row('Belastbaar voor de personenbelasting', money(now.base), 'tot')}
    ${row(`Personenbelasting (met ${Math.round(P.p.muni * 100)}% gemeente)`, money(now.tax.total), now.tax.total ? 'down' : '')}
    ${row(`Sociale bijdragen voor ${y}`, money(now.L.total), '', cur ? (P.charged ? `Je fonds rekende ${money(P.charged)} aan.` : 'Op je echte inkomen') : 'Bij een correcte aanvraag in januari')}
    ${row('Wat je overhoudt', money(keep), 'tot big', 'Omzet min al je kosten, bijdragen en belasting')}
  </tbody></table>`;
}
function socCard(P) {
  const { now, y, cur } = P;
  const qrow = (q, k) => `<tr><td>${y} · kwartaal ${4 - now.L.quarters.length + k + 1}</td><td>${T.Q_LABEL[q.kind]}</td><td class="num"><b>${money(q.amount)}</b></td></tr>`;
  if (!now.L.quarters.length) return '<p class="faint">Je was dit jaar nog geen zelfstandige. Vul je startdatum in bij Instellingen.</p>';
  if (cur) {
    const d = now.diff, ot = T.openTiming(S, P.plan), better = ot.dec < ot.later - 0.5 ? 'dec' : ot.later < ot.dec - 0.5 ? 'later' : null;
    const status = d > 0.5 ? `<div class="info warn"><b>Je gaat boven wat je fonds nu aanrekent.</b><p class="small" style="margin-top:6px">Je moet ± <b>${money(d)}</b> bijbetalen. Mail je fonds en betaal het vóór <b>31 december</b>. Daarna komt er een verhoging van 7% bij, plus 3% per kwartaal.</p><div class="mt"><a class="btn pri sm" href="${fundMail(now)}">Mail je fonds</a></div></div>`
      : `<div class="info"><span class="tag good">Niets te melden</span><p class="small" style="margin-top:8px">${P.charged ? `Je fonds rekent voor ${y} <b>${money(P.charged)}</b> aan.` : `Je fonds rekent minstens het minimum aan: <b>${money(now.charged)}</b>. Vul bij Instellingen in wat je fonds echt aanrekent, dan is dit precies.`} Zolang je nog maximaal <b>${e0(P.rooms.soc)}</b> factureert in ${y}, verandert er niets.${d < -0.5 ? ` Je krijgt later ± ${money(-d)} terug.` : ''}</p></div>`;
    return `${status}
    <table class="mt"><thead><tr><th>Kwartaal</th><th>Als</th><th class="num">Op je echte inkomen</th></tr></thead><tbody>${now.L.quarters.map(qrow).join('')}<tr><td colspan="2"><b>Totaal</b></td><td class="num"><b>${money(now.L.total)}</b></td></tr></tbody></table>
    <h3 class="mt">Nog open bij je fonds</h3><p class="small faint" style="margin:6px 0 10px">Bijdragen van ${y} die je nog moet betalen. Betaal je ze nog in december, dan trek je ze af van ${y}, anders van ${T.nextYear(S)}.${P.open && better ? ` <b>Met je verwachting voor volgend jaar is ${better === 'dec' ? 'december' : 'januari of later'} ${e0(Math.abs(ot.dec - ot.later))} goedkoper.</b>` : ''}</p>
    <div class="row" style="align-items:flex-end;gap:16px"><label style="max-width:200px">Nog open (€)<input id="tzOpen" inputmode="decimal" value="${P.open || ''}" placeholder="0"></label><label class="check"><input type="checkbox" id="payopen" ${P.plan.payOpen ? 'checked' : ''}><span>Ik betaal het nog in december</span></label></div>
    <details class="mt"><summary>Moet ik mijn fonds elk kwartaal mailen?</summary><p class="small" style="margin-top:8px">Nee. Je fonds rekent per jaar. Je hoeft alleen iets te laten weten als je jaarinkomen hoger wordt dan waarop je bijdragen nu gebaseerd zijn. Dan betaal je het verschil vóór 31 december, en zo vermijd je verhogingen. Wat je te veel of te weinig betaalde, wordt afgerekend als de fiscus je echte inkomen doorgeeft, meestal 1 à 2 jaar later.</p></details>`;
  }
  const q = T.requestNext(S, P.plan);
  return `<div class="info"><b>In januari: geef je fonds een schatting</b><p class="small" style="margin-top:6px">Vul bij geschat netto beroepsinkomen ${y} in: <b>${e0(q.est)}</b>. Dan betaal je ± ${e0(q.total)} voor heel ${y}.</p></div>
  <table class="mt"><thead><tr><th>Kwartaal</th><th>Als</th><th class="num">Met je schatting</th></tr></thead><tbody>${q.quarters.map(qrow).join('')}<tr><td colspan="2"><b>Totaal</b></td><td class="num"><b>${money(q.total)}</b></td></tr></tbody></table>
  <p class="small faint mt">Verdien je meer dan je schatting? Pas ze aan bij je fonds en betaal het verschil vóór 31 december ${y}.</p>`;
}
function ladder(P) {
  const { now, steps, r } = P; const b = now.base;
  const bands = [{ from: 0, to: r.tax.free, rate: 0, room: P.rooms.tax }, ...steps.map((s) => ({ from: s.from, to: s.to, rate: s.rate, room: s.room })), { from: r.tax.br.at(-2)[0], to: Infinity, rate: r.tax.br.at(-1)[1] }];
  return `<div class="tz-ladder">${bands.map((x) => { const inBand = b >= x.from && b < x.to, done = b >= x.to; const fill = done ? 100 : inBand && isFinite(x.to) ? (b - x.from) / (x.to - x.from) * 100 : 0;
    return `<div class="tz-step ${inBand ? 'on' : ''}"><div class="rate">${Math.round(x.rate * 100)}%</div><div class="grow"><div class="row" style="justify-content:space-between"><span>${isFinite(x.to) ? `${x.from ? e0(x.from) : '€ 0'} tot ${e0(x.to)}` : `boven ${e0(x.from)}`}</span><span class="small ${inBand ? '' : 'faint'}">${inBand ? `Jij: ${e0(b)}${isFinite(x.to) ? ` · nog ${e0(x.room)} omzet` : ''}` : done ? 'gevuld' : ''}</span></div><div class="meter" style="height:6px;margin-top:7px"><i style="width:${fill}%"></i></div></div></div>`; }).join('')}</div>
  <p class="small faint mt">Belastbaar = je netto inkomen${now.wageNet ? ' plus je ander loon' : ''}${now.ent ? ' min de ondernemersaftrek' : ''}. De eerste ${e0(r.tax.free)} is vrij. Bovenop de belasting komt nog ${Math.round(P.p.muni * 100)}% gemeentebelasting.</p>`;
}
function sweet() {
  const A = Math.max(0, C.parseAmount(ui.tzA ?? 2000) || 0), sp = T.split(S, A, tPlan()), W = 640, H = 170, pad = 30, y1 = T.thisYear(S), y2 = T.nextYear(S);
  const max = Math.max(1, ...sp.pts.map((p) => p.cost)), min = Math.min(0, ...sp.pts.map((p) => p.cost));
  const X = (v) => pad + (A ? v / A : 0) * (W - 2 * pad), Y = (v) => 18 + (1 - (v - min) / (max - min || 1)) * (H - 52);
  const b = sp.best, bx = X(b.inThis), tile = (l, c, sub, on) => `<div class="kpi ${on ? 'tz-best' : ''}"><div class="l">${l}</div><div class="v">${e0(c)}</div><div class="small faint">${sub}</div></div>`;
  return `<div class="row" style="align-items:flex-end;gap:16px"><label style="max-width:220px">Bedrag dat je wil factureren (€)<input id="tzA" inputmode="decimal" value="${esc(String(ui.tzA ?? 2000))}"></label><label style="max-width:240px">Wat verwacht je in ${y2} te factureren? (€)<input id="tzRn" inputmode="decimal" value="${tPlan().rNext}"></label></div>
  <div class="grid g3 mt">${tile(`Alles in ${y1}`, sp.allThis.cost, 'extra bijdragen en belasting')}${tile(`Alles in ${y2}`, sp.allNext.cost, 'extra bijdragen en belasting')}${tile('Slimste verdeling', b.cost, `${e0(b.inThis)} in ${y1} en ${e0(A - b.inThis)} in ${y2}`, true)}</div>
  <svg class="tz-curve mt" viewBox="0 0 ${W} ${H}" role="img" aria-label="Wat het kost per verdeling"><line x1="${pad}" x2="${W - pad}" y1="${H - 34}" y2="${H - 34}" stroke="rgba(255,255,255,.14)"/>
    <polyline points="${sp.pts.map((p) => `${X(p.inThis)},${Y(p.cost)}`).join(' ')}" fill="none" stroke="#9cc8ff" stroke-width="2.2" stroke-linejoin="round"/>
    <circle cx="${bx}" cy="${Y(b.cost)}" r="6" fill="#fff"/><text x="${bx}" y="${Math.max(12, Y(b.cost) - 12)}" text-anchor="middle">${e0(b.cost)}</text>
    ${bx - pad > 110 ? `<text x="${pad}" y="${H - 12}">Alles in ${y2}</text>` : ''}${W - pad - bx > 110 ? `<text x="${W - pad}" y="${H - 12}" text-anchor="end">Alles in ${y1}</text>` : ''}<text x="${Math.min(W - pad, Math.max(pad, bx))}" y="${H - 12}" text-anchor="${bx > W - pad - 60 ? 'end' : bx < pad + 60 ? 'start' : 'middle'}" font-weight="700" fill="#fff">Beste: ${e0(b.inThis)} in ${y1}</text></svg>
  <p class="small faint">De lijn toont wat het je in totaal extra kost, voor elke verdeling over ${y1} en ${y2}. <b>Let op:</b> voor de belastingen telt wanneer het werk klaar is, niet de datum op je factuur. Werk dat in ${y1} klaar is, hoort bij ${y1}. Schuif dus alleen werk door dat ook echt volgend jaar klaar is.</p>`;
}
PAGES.taxes = (m) => {
  const ys = T.years(S); const thisQ = C.quarterOf(S.today); const qs = []; for (let yy = 2026; yy <= Number(S.today.slice(0, 4)); yy++) for (let k = 1; k <= 4; k++) { const q = `${yy} Q${k}`; if (q <= thisQ) qs.push(q); } ui.q = qs.includes(ui.q) ? ui.q : thisQ;
  const lists = `<section class="card sec mt"><div class="head"><h2>Aangiftes per kwartaal</h2><select id="qsel" style="width:auto" aria-label="Kwartaal">${qs.map((q) => opt(q, q.replace(' Q', ' · kwartaal '), ui.q)).join('')}</select></div><div id="qout"></div></section>`;
  const exp = (y) => `<section class="card sec"><h2>Voor je boekhouder</h2><p class="faint">Maakt twee lijsten, inkomsten en uitgaven van ${y}, die openen in Excel.</p><button data-a="export">Maak de lijsten</button></section>`;
  if (!ys.length) {
    m.innerHTML = `${head('Belastingen', 'Belastingen', '')}<div class="info warn">De belastingbedragen voor ${T.thisYear(S)} staan nog niet in de app. Voeg ze toe in App/public/tax.mjs (RULES).</div>${lists}<div class="mt">${exp(year)}</div>`;
  } else {
    const y = TY(); ui.ty = y; const P = T.picture(S, y, tPlan());
    const pill = ys.length > 1 ? `<div class="seg-pill" role="tablist" aria-label="Jaar">${ys.map((v) => `<button data-a="ty" data-v="${v}" class="${v === y ? 'on' : ''}">${v}</button>`).join('')}</div>` : '';
    m.innerHTML = `${head('Belastingen', 'Belastingen', P.cur ? 'Hoeveel je nog kan verdienen voor je meer betaalt, en wat je moet doen. Een schatting.' : `Je plan voor ${y}, op basis van wat je verwacht te verdienen.`, pill)}
    ${P.r.sure ? '' : `<div class="info warn" style="margin-bottom:18px">De bedragen voor ${y} zijn nog niet allemaal bekend. De app gebruikt deels die van vorig jaar.</div>`}
    ${S.settings.startDate ? '' : '<div class="info" style="margin-bottom:18px">Vul bij <a href="#settings">Instellingen</a> je statuut, je startdatum en je gemeentebelasting in. Dan kloppen deze cijfers beter.</div>'}
    <section class="card glow"><div class="head"><h2>Ruimte in ${y}</h2><span class="small faint">${P.cur ? `Omzet tot nu: ${e0(P.now.R)}` : `Verwacht: ${e0(P.now.R)}`}</span></div>${taxRooms(P)}</section>
    <div class="grid g2 mt" style="align-items:start">
      <section class="card"><div class="head"><h2>Je ${y} in cijfers</h2></div>${P.cur ? '' : `<div class="form" style="margin-bottom:16px"><label class="s3">Verwachte omzet ${y} (€)<input id="pR" inputmode="decimal" value="${P.plan.rNext}"></label><label class="s3">Verwachte kosten ${y} (€)<input id="pK" inputmode="decimal" value="${P.plan.kNext}"></label></div>`}${yearRows(P)}</section>
      <section class="card"><div class="head"><h2>Sociale bijdragen</h2><span class="tag ${P.cur && P.now.diff > 0.5 ? 'bad' : 'good'}">${P.cur ? (P.now.diff > 0.5 ? 'Actie nodig' : 'In orde') : 'Plan'}</span></div>${socCard(P)}</section></div>
    <div class="grid g2 mt" style="align-items:start">
      <section class="card"><div class="head"><h2>Personenbelasting</h2><b>${money(P.now.tax.total)}</b></div>${ladder(P)}</section>
      ${T.RULES[T.nextYear(S)] && T.RULES[T.thisYear(S)] ? `<section class="card"><div class="head"><h2>Dit jaar of volgend jaar factureren?</h2></div><div id="sweet">${sweet()}</div></section>` : ''}</div>
    ${lists}
    <div class="grid g2 mt" style="align-items:start">${exp(y)}
    <section class="card sec"><details><summary><b>Waar komen deze cijfers vandaan?</b></summary><ul class="tz-src">${T.SOURCES.map(([t, src, url, ok]) => `<li><span class="tag ${ok ? 'good' : 'warn'}">${ok ? 'Nagekeken' : 'Schatting'}</span> ${esc(t)}. <span class="faint">${url ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(src)}</a>` : esc(src)}</span></li>`).join('')}<li><span class="tag warn">Na te vragen</span> Is je inkomen “winst” of “baten”? De app rekent met winst. Bij baten is het forfait iets lager en telt het jaar van betaling.</li></ul></details></section></div>`;
  }
  const quarter = () => {
    ui.q = $('#qsel').value; const eu = C.euQuarter(S, ui.q), fr = C.foreignQuarter(S, ui.q), tot = eu.reduce((s, r) => s + r.amount, 0); const td = (w) => S.todos.find((x) => x.what === `${w} ${ui.q}`); const a = td('EU declaration'), b = td('Special VAT return'); const running = ui.q === thisQ;
    const state = (x) => x ? (x.done ? '<span class="tag good">Klaar</span>' : `<button class="sm" data-a="todo-tick" data-id="${x.id}">Zet op klaar</button>`) : '';
    $('#qout').innerHTML = `<div class="grid g2"><section class="stack"><div class="row" style="justify-content:space-between"><h3>Intracommunautaire opgave</h3>${state(a)}</div><p class="small faint">Je klanten in het buitenland. Typ dit in Intervat, code S.${running ? ' Dit kwartaal loopt nog.' : ''}</p>${eu.length ? `<table><tbody>${eu.map((r) => `<tr><td><b>${esc(r.client.name)}</b><div class="small">${r.client.vat ? esc(r.client.vat) : '<span class="tag bad">Btw-nummer ontbreekt</span>'}</div></td><td class="num"><b>${money(r.amount)}</b></td></tr>`).join('')}<tr><td>Totaal</td><td class="num"><b>${money(tot)}</b></td></tr></tbody></table>` : '<p class="faint">Niets aan te geven.</p>'}</section>
    <section class="stack"><div class="row" style="justify-content:space-between"><h3>Btw op buitenlandse facturen</h3>${fr.length ? state(b) : ''}</div><p class="small faint">Buitenlandse facturen zonder btw. Je betaalt er zelf 21% op, via de bijzondere btw-aangifte in Intervat.</p>${fr.length ? `<table><tbody>${fr.map((e) => `<tr class="go" data-e="${e.id}"><td>${esc(e.what)}<div class="small faint">${niceDate(e.date)}</div></td><td class="num">${money(e.amount)}</td></tr>`).join('')}<tr><td><b>21% te betalen</b></td><td class="num"><b>${money(C.foreignVat(S, ui.q))}</b></td></tr></tbody></table>` : '<p class="faint">Niets te betalen.</p>'}</section></div>`;
  };
  $('#qsel').onchange = quarter; quarter();
  if (!ys.length) return;
  const keepY = () => { const sy = scrollY; render(); scrollTo(0, sy); };
  const num = (el) => Math.max(0, Math.round(C.parseAmount(el.value) || 0));
  const hookSweet = () => {
    if (!$('#tzA')) return;
    $('#tzA').oninput = () => { ui.tzA = $('#tzA').value; const f = document.activeElement.id; $('#sweet').innerHTML = sweet(); hookSweet(); const el = $('#' + f); if (el) { el.focus(); el.setSelectionRange?.(el.value.length, el.value.length); } };
    $('#tzRn').onchange = () => { savePlan({ rNext: num($('#tzRn')) }); keepY(); };
  };
  hookSweet();
  if ($('#pR')) { $('#pR').onchange = () => { savePlan({ rNext: num($('#pR')) }); keepY(); }; $('#pK').onchange = () => { savePlan({ kNext: num($('#pK')) }); keepY(); }; }
  if ($('#tzOpen')) $('#tzOpen').onchange = () => { savePlan({ open: Math.max(0, C.round(C.parseAmount($('#tzOpen').value) || 0)) }); keepY(); };
  if ($('#payopen')) $('#payopen').onchange = (e) => { savePlan({ payOpen: e.target.checked }, true); keepY(); };
};
function taxCard() {
  const y = T.thisYear(S); if (!T.RULES[y] || year !== y) return ''; const P = T.picture(S, y, tPlan()), r = P.rooms;
  const line = (l, v, used, total, bad) => `<a class="act" href="#taxes" style="color:inherit;display:block;padding:10px 2px"><div class="row" style="justify-content:space-between"><span class="small">${l}</span><b class="${bad ? 'down' : ''}">${e0(Math.max(0, Math.floor(v)))}</b></div><div class="meter" style="height:6px;margin-top:8px"><i class="${bad ? 'bad' : ''}" style="width:${total > 0 ? Math.max(0, Math.min(100, used / total * 100)) : 100}%"></i></div></a>`;
  const warn = P.now.diff > 0.5 ? `<div class="info warn small" style="margin-bottom:10px">Betaal ± ${money(P.now.diff)} extra aan je fonds vóór 31 december.</div>` : '';
  return `<section class="card glow"><div class="head"><h2>Nog te verdienen in ${y}</h2><a href="#taxes" class="small">Belastingen</a></div>${warn}
    ${line('Zonder extra sociale bijdragen', r.soc, P.now.R, P.now.R + r.soc, r.soc === 0 && P.marg.soc > 0)}
    ${line('Zonder personenbelasting', r.tax, P.now.R, P.now.R + r.tax, r.tax === 0)}
    ${line('Voor je btw moet aanrekenen', r.vat, P.books.vat, P.vat.limit, r.vat < 0)}
    <p class="small faint" style="margin-top:10px">Omzet tot nu: ${e0(P.now.R)}. Een schatting.</p></section>`;
}

// ---------- instellingen ----------
PAGES.settings = (m) => {
  const s = S.settings; const fld = (k, l, c = 's3', extra = '') => `<label class="${c}">${l}<input name="${k}" value="${esc(s[k] ?? '')}" ${extra}></label>`;
  m.innerHTML = `${head('Instellingen', 'Instellingen', 'Je gegevens, Peppol en je bank.')}<div class="err"></div>${!s.company ? '<div class="info step" style="margin-bottom:18px"><b>Welkom!</b><p class="small">Vul eerst je bedrijfsnaam en gegevens in. Die komen op je facturen. Je eigen logo? Zet een bestand <b>logo.png</b> of <b>logo.svg</b> in de map Data.</p></div>' : ''}
  <div class="grid g2" style="align-items:start"><section class="card sec"><h2>Mijn zaak</h2><p class="faint">Dit komt op je facturen.</p><form id="sf" class="form" autocomplete="off">${fld('iban', 'Mijn rekeningnummer (IBAN)', 's3', 'placeholder="BE.. .... .... ...."')}${fld('dueDays', 'Dagen om te betalen', 's3', 'type="number" min="0" max="90"')}${fld('company', 'Bedrijf')}${fld('name', 'Naam')}${fld('street', 'Straat en nummer', '')}${fld('zip', 'Postcode', 's2')}${fld('city', 'Gemeente', 's4')}${fld('vat', 'Btw-nummer')}${fld('email', 'E-mail')}${fld('phone', 'Telefoon')}${fld('web', 'Website')}${fld('vatNote', 'Zin over btw op Belgische facturen', '')}<label class="s3">Statuut<select name="taxStatus">${[['primo', 'Starter (primostarter)'], ['normal', 'Zelfstandige in hoofdberoep'], ['student', 'Student-zelfstandige']].map(([v, l]) => opt(v, l, s.taxStatus || 'primo')).join('')}</select></label>${fld('startDate', 'Zelfstandige sinds', 's3', 'type="date"')}${fld('otherWage', 'Ander loon per jaar (€)', 's3', 'inputmode="decimal" placeholder="0"')}${fld('muni', 'Gemeentebelasting (%)', 's3', 'inputmode="decimal" placeholder="7"')}<label class="s3">Sociale bijdragen ${S.today.slice(0, 4)} volgens je fonds (€)<input name="socCharged" inputmode="decimal" placeholder="leeg = het minimum" value="${esc(s.socCharged?.[S.today.slice(0, 4)] ?? '')}"></label>${fld('vatLimit', 'Btw-grens (€)', 's3', 'inputmode="decimal" placeholder="leeg = berekend"')}<label class="s3">Volgend factuurnummer<input name="nextNumber" value="${esc(S.next)}"></label><div><button class="pri">Bewaren</button></div></form></section>
  <div class="grid" style="align-content:start">
  <section class="card sec" id="peppol"><div class="head"><h2>Peppol (Recommand)</h2>${S.has.recommand ? '<span class="tag good">Gekoppeld</span>' : ''}</div>${S.has.recommand ? `<p class="faint">Gekoppeld${s.peppol?.name ? ` als ${esc(s.peppol.name)}` : ''}.${s.peppol?.verified === false ? ' <b>Recommand moet je bedrijf nog verifiëren.</b>' : ''}</p><div class="mt"><button class="sm" data-a="pep-off">Ontkoppelen</button></div>` : `<p class="faint">Nodig om facturen naar Belgische bedrijven te sturen.</p><div class="info"><ol><li>Maak een account op <a href="https://app.recommand.eu/signup" target="_blank" rel="noopener">recommand.eu</a>.</li><li>Voeg je bedrijf toe en volg de link om te bewijzen dat het van jou is.</li><li>Klik op <b>API-sleutels</b> en maak een sleutel. Je krijgt een sleutel en een secret.</li><li>Plak ze allebei hier.</li></ol></div><form id="pf" class="form mt" autocomplete="off"><label class="s3">Sleutel<input name="key" autocomplete="off"></label><label class="s3">Secret<input name="secret" type="password" autocomplete="new-password"></label><div><button class="pri">Koppel Peppol</button></div></form>`}</section>
  <section class="card sec" id="bank"><div class="head"><h2>Bank (Ponto)</h2>${S.has.ponto ? '<span class="tag good">Gekoppeld</span>' : ''}</div>${S.has.ponto ? `<p class="faint">Gekoppeld, alleen om te lezen. De app kijkt elk uur en kan niets betalen.</p><div class="mt"><button class="sm" data-a="ponto-off">Ontkoppelen</button></div>` : `<p class="faint">Toont je bankbetalingen vanzelf in de app. Ongeveer € 4 per maand. Je kan ook gratis een CSV-bestand van je bank slepen op de pagina Uitgaven.</p><div class="info"><ol><li>Maak een account op <a href="https://dashboard.myponto.com/sign-up" target="_blank" rel="noopener">myponto.com</a>.</li><li>Klik op <b>Accounts</b>, dan <b>Add account</b>, en kies je bank.</li><li>Klik op <b>Integrations</b> en voeg een <b>custom integration</b> toe. Kies <b>account information only</b> (AI, zonder PI) en vink je rekening aan.</li><li>Plak de client ID en het secret hier.</li></ol></div><form id="bf" class="form mt" autocomplete="off"><label class="s3">Client ID<input name="clientId" autocomplete="off"></label><label class="s3">Client secret<input name="secret" type="password" autocomplete="new-password"></label><div><button class="pri">Koppel bank</button></div></form>`}</section>
  <section class="card sec"><h2>Bestanden</h2><p class="faint">Al je facturen staan in de map van de app, onder Invoices. Elk bestand begint met zijn datum, zo staan ze op volgorde. Zet een nieuw bonnetje in de map “Drop invoices here” en de app zet het op zijn plaats. Elke dag wordt er een kopie van je gegevens bewaard.</p><div class="row"><button class="sm" data-a="reveal">Open de map</button><button class="sm" data-a="quit">Stop de app</button></div></section></div></div>`;
  const hook = (sel, name, msg) => { const f = $(sel); if (f) f.onsubmit = async (e) => { e.preventDefault(); const b = $('button.pri', f); b.disabled = true; try { await api(name, val(f)); await done(msg); } catch (x) { b.disabled = false; fail(x); } }; };
  hook('#sf', 'settings', 'Bewaard'); hook('#pf', 'peppol-connect', 'Peppol is gekoppeld'); hook('#bf', 'ponto-connect', 'Je bank is gekoppeld');
  if (s.dueDays === undefined) $('#sf').dueDays.value = 30;
};

// ---------- klikken ----------
function outsideForm(v, tx) {
  open(`<form id="of" autocomplete="off"><h2>${v ? 'Factuur wijzigen' : 'Stripe-factuur toevoegen'}</h2>${v ? '' : tx ? `<div class="info small">Voor <b>${money(tx.amount)}</b> op ${niceDate(tx.date)} van ${esc(C.txLabel(tx))}. Vul het <b>volle bedrag</b> van de factuur in${/stripe/i.test(tx.name) ? ', vóór de Stripe-kosten' : ''}. Ze wordt meteen aan deze betaling gekoppeld.</div>` : '<p class="faint">Voor een factuur die je ergens anders maakte.</p>'}<div class="form"><label>Klant<select name="clientId">${opt('', 'Kies', v?.clientId)}${S.clients.map((c) => opt(c.id, c.name, v?.clientId)).join('')}</select></label><label>Waarvoor is het?<input name="what" value="${esc(v ? C.invoiceWhat(v) : '')}"></label><label class="s2">Bedrag (€)<input name="total" inputmode="decimal" value="${v ? String(v.total).replace('.', ',') : ''}"></label><label class="s2">Factuurdatum<input type="date" name="date" value="${v?.date || tx?.date || S.today}"></label><label class="s2">Nummer<input name="number" value="${esc(v?.number || '')}"></label><label class="check s3"><input type="checkbox" name="paid" ${!v || v.status === 'paid' ? 'checked' : ''}><span>Ze is betaald</span></label><label class="s3">Betaald op<input type="date" name="paidOn" value="${v?.paidOn || tx?.date || ''}"></label><label>Pdf<input type="file" id="of-f" accept=".pdf,image/*"></label></div><div class="err"></div><div class="row"><button class="pri">Factuur bewaren</button><button type="button" data-a="close">Annuleren</button></div></form>`);
  $('#of').onsubmit = async (e) => { e.preventDefault(); const file = $('#of-f').files[0]; let id = v?.id; try { const r = await api('invoice-outside', { id, ...val(e.target) }); id = r.id; if (file) await api(`upload?kind=IN&id=${id}&name=${encodeURIComponent(file.name)}`, null, file); if (tx) await api('bank-match', { id: tx.id, type: 'invoice', to: id }); await done(tx ? 'Factuur bewaard en gekoppeld aan je betaling' : 'Factuur bewaard', '#invoice/' + id); } catch (x) { if (id && !v) v = { id }; fail(x); } };
}
const toReview = () => { ui.exp = 'check'; if (!location.hash.startsWith('#expenses')) location.hash = '#expenses'; else { history.replaceState(null, '', '#expenses'); render(); } };
const ACT = {
  ty: (d) => { ui.ty = d.v; render(); },
  hide: () => { C.view.hide = !C.view.hide; try { localStorage.setItem('ob-hide', C.view.hide ? '1' : '0'); } catch {} document.body.classList.toggle('hide', C.view.hide); rollNext = !C.view.hide; const y = scrollY; render(); scrollTo(0, y); toast(C.view.hide ? 'Bedragen verborgen' : 'Bedragen zichtbaar'); },
  close: () => dlg.close(), expense: () => expenseForm(), tab: (d) => { ui[d.k] = d.v; if (location.hash.includes('/')) history.replaceState(null, '', location.hash.split('/')[0]); render(); }, more: () => { ui.limit.bank = (ui.limit.bank || 40) + 60; render(); },
  year: (d) => { year = d.v; ui.month = null; render(); },
  mprev: () => { ui.month = ui.month === null ? lastMonth() : Math.max(0, ui.month - 1); render(); }, mnext: () => { if (ui.month === null) ui.month = 0; else ui.month = Math.min(lastMonth(), ui.month + 1); render(); }, myear: () => { ui.month = null; render(); },
  'client-edit': (d) => clientForm(d.id && client(d.id)), 'client-del': (d) => ask('Deze klant verwijderen?', 'Dit kan je niet ongedaan maken.', 'Verwijderen', async () => { await api('client-delete', d); await done('Klant verwijderd', '#clients'); }, true),
  outside: (d) => outsideForm(d.id && inv(d.id)), 'tx-inv': (d) => outsideForm(null, S.bank.find((t) => t.id === d.id)),
  'inv-del': (d) => ask('Verwijderen?', 'Ze wordt uit je boekhouding gehaald. Een pdf, als die er is, gaat naar de map “_Removed”.', 'Verwijderen', async () => { await api('invoice-delete', { id: d.id }); await done('Verwijderd', '#invoices'); }, true),
  'inv-sent': async (d) => { await api('invoice-unlock', { id: d.id }); await api('invoice-sent', { id: d.id, how: d.how }); await done('Op verstuurd gezet'); }, unlock: async (d) => { await api('invoice-unlock', d); await done(); },
  paid: async (d) => { await api('invoice-paid', { id: d.id, on: $('#paidon').value }); await done('Op betaald gezet'); }, unpaid: async (d) => { await api('invoice-paid', { id: d.id, on: null }); await done(); },
  credit: (d) => ask('Een creditnota maken?', `Dit schrapt de volledige factuur ${esc(inv(d.id).number)} voor je klant.`, 'Creditnota maken', async () => { const r = await api('invoice-credit', d); await done('Creditnota gemaakt', '#invoice/' + r.id); }),
  mail: async (d) => { const v = inv(d.id), c = client(v.clientId); const [s, b] = raw(() => (MAIL[v.lang || c.lang] || MAIL.nl)(v, c, S.settings)); await api('reveal', { kind: 'IN', id: v.id }); location.href = `mailto:${encodeURIComponent(c.email || '')}?subject=${encodeURIComponent(s)}&body=${encodeURIComponent(b)}`; if (v.status === 'ready') ask('Sleep de pdf in je mail', 'Je mail staat open, en de map met de pdf ook. Sleep de pdf in de mail en verstuur ze.', 'Verstuurd', async () => { await api('invoice-sent', { id: v.id, how: 'email' }); await done('Op verstuurd gezet'); }); },
  remind: async (d) => { const v = inv(d.id), c = client(v.clientId); const [s, b] = raw(() => (REMIND[v.lang || c.lang] || REMIND.nl)(v, c, S.settings)); if (v.file) await api('reveal', { kind: 'IN', id: v.id }); location.href = `mailto:${encodeURIComponent(c.email || '')}?subject=${encodeURIComponent(s)}&body=${encodeURIComponent(b)}`; ask('Heb je de herinnering verstuurd?', 'Ze staat klaar in je mail.', 'Verstuurd', async () => { await api('invoice-reminded', { id: v.id }); await done('Herinnering genoteerd'); }); },
  // bank check
  pick: (d) => { ui.after = null; ui.cur = d.id; toReview(); },
  'tx-biz': async (d) => { const f = $('#bizf'); const v = f ? val(f) : {}; await swoop('biz'); const r = await api('bank-new', { id: d.id, ...v }); ui.after = { tx: d.id, exp: r.id }; reviewedToday++; await done('Zakelijk. Voeg nu het bonnetje toe.'); },
  'tx-link': async (d) => { await swoop('biz'); await api('bank-match', { id: d.id, type: 'expense', to: d.to }); ui.after = { tx: d.id, exp: d.to }; reviewedToday++; await done('Gekoppeld aan je uitgave'); },
  'tx-newinstead': () => { const f = $('#bizf'); f.hidden = false; const b = $('[data-a="tx-link"]'); b.dataset.a = 'tx-biz'; b.innerHTML = 'Zakelijk, nieuwe uitgave <kbd>Z</kbd>'; f.what.focus(); },
  'tx-priv': async (d) => { await swoop('priv'); await api('bank-match', { id: d.id, type: 'ignore' }); reviewedToday++; await done('Privé. Telt niet mee.'); },
  'tx-back': async (d) => { await api('bank-undo', { id: d.id }); ui.cur = d.id; ui.after = null; ui.exp = 'check'; await done('Terug bij te controleren'); },
  next: async () => { await swoop('biz'); ui.after = null; render(); },
  'exp-no': async (d) => { await api('expense-no', { id: d.id }); await done('Geen bonnetje nodig'); },
  'bill-link': async (d) => { await api('bill-link', { id: d.id, to: d.to }); await done('Bonnetje gekoppeld'); },
  'bill-new': (d) => { const b = S.bills.find((x) => x.id === d.id); expenseForm(null, null, b.read || {}, null, b); },
  'bill-del': (d) => ask('Dit bonnetje verwijderen?', 'Het bestand gaat naar de map “_Removed”.', 'Verwijderen', async () => { await api('bill-delete', { id: d.id }); await done('Verwijderd'); }, true),
  peppol: (d) => { const v = inv(d.id), c = client(v.clientId); ask(`${v.number} naar ${c.company || c.name} sturen?`, `${money(Math.abs(C.invoiceTotal(v)))}, via Peppol. Daarna kan je ze niet meer terugnemen.`, 'Verstuur', async () => { try { await api('peppol-send', { id: v.id, sure: true }); } catch (e) { await refresh(); throw e; } await done('Verstuurd via Peppol'); }); },
  pepcheck: async (d) => { const r = await api('peppol-check', d); await done(r.ok ? 'Ja, deze klant zit op Peppol' : 'Nee, nog niet op Peppol'); },
  inbox: async () => { const r = await api('peppol-inbox'); await done(r.n ? `${r.n} nieuwe factu${r.n > 1 ? 'ren' : 'ur'}` : 'Geen nieuwe facturen'); },
  reveal: (d) => api('reveal', d), export: async () => { await api('export', { year }); toast('Lijsten gemaakt, in de map “Voor de boekhouder”'); },
  'exp-del': (d) => ask('Deze uitgave verwijderen?', 'Het bonnetje, als het er is, gaat naar de map “_Removed”.', 'Verwijderen', async () => { await api('expense-delete', { id: d.id }); await done('Uitgave verwijderd'); }, true),
  sync: async (d, b) => { b.disabled = true; b.textContent = 'Betalingen ophalen…'; try { const r = await api('ponto-sync'); await done(r.added ? `${r.added} nieuwe betaling${r.added > 1 ? 'en' : ''}` : 'Geen nieuwe betalingen'); } catch (e) { b.disabled = false; b.textContent = 'Nu ophalen'; throw e; } },
  tx: async (d) => { await api('bank-match', { id: d.id, type: d.type, to: d.to }); await done(d.type === 'invoice' ? 'Factuur staat op betaald, bewezen via bank' : null); },
  'tx-undo': async (d) => { await api('bank-undo', { id: d.id }); if (d.back) { ui.after = null; ui.cur = d.id; reviewedToday = Math.max(0, reviewedToday - 1); } await done('Ongedaan gemaakt'); },
  'todo-tick': async (d) => { await api('todo', { id: d.id, toggle: true }); await done('Klaar'); },
  'todo-new': () => { open(`<form id="tf"><h2>Taak toevoegen</h2><div class="form"><label>Wat?<input name="what" autofocus></label><label class="s3">Voor<input type="date" name="when" value="${S.today}"></label><label class="s3">Bedrag (€), als er een is<input name="amount" inputmode="decimal"></label></div><div class="err"></div><div class="row"><button class="pri">Toevoegen</button><button type="button" data-a="close">Annuleren</button></div></form>`); $('#tf').onsubmit = async (e) => { e.preventDefault(); try { const v = val(e.target); await api('todo', { ...v, type: v.amount ? 'Pay' : 'Do' }); await done('Toegevoegd'); } catch (x) { fail(x); } }; },
  'pep-off': () => ask('Peppol ontkoppelen?', 'Je sleutel wordt van deze computer gehaald.', 'Ontkoppelen', async () => { await api('peppol-off'); await done(); }), 'ponto-off': () => ask('Je bank ontkoppelen?', 'De betalingen die je al hebt, blijven. Wil je niet meer betalen? Zeg Ponto dan ook op.', 'Ontkoppelen', async () => { await api('ponto-off'); await done(); }),
  quit: () => ask('De app stoppen?', 'Er gaat niets verloren. Open “Start Boekhouding” om ze weer te gebruiken.', 'Stoppen', async () => { await api('quit'); document.body.innerHTML = '<p style="padding:60px;text-align:center;color:#fff">De app is gestopt. Je mag dit tabblad sluiten.</p>'; }),
};
let busy = false;
document.addEventListener('click', async (ev) => {
  const a = ev.target.closest('[data-a]'); if (a) { if (a.tagName === 'LABEL' || a.closest('label.dz')) return; ev.preventDefault(); if (busy) return; busy = true; try { await ACT[a.dataset.a]({ ...a.dataset }, a); } catch (e) { render(); fail(e); } finally { busy = false; } return; }
  if (ev.target.closest('[data-stop]')) return; const e = ev.target.closest('[data-e]'); if (e) return expenseForm(S.expenses.find((x) => x.id === e.dataset.e)); const h = ev.target.closest('[data-h]'); if (h && !ev.target.closest('a')) location.hash = h.dataset.h;
});
document.addEventListener('keydown', (ev) => {
  if (dlg.open || ev.metaKey || ev.ctrlKey || ev.altKey) return; const typing = ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName);
  const page = (location.hash.slice(1) || 'home').split('/')[0];
  if (!typing && ev.key.toLowerCase() === 'h' && !ev.shiftKey) { ev.preventDefault(); return ACT.hide(); }
  if (page === 'expenses' && ui.exp === 'check') {
    const k = ev.key.toLowerCase(); const btn = (sel) => { const b = $(sel); if (b) { ev.preventDefault(); b.click(); } };
    if (ev.key === 'Enter' && ui.after && !typing) return btn('[data-a="next"]');
    if (typing) { if (ev.key === 'Enter' && document.activeElement.closest('#bizf')) btn('[data-a="tx-biz"]'); return; }
    if (k === 'z') return btn('[data-a="tx-biz"],[data-a="tx-link"]'); if (k === 'p') return btn('[data-a="tx-priv"]');
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { const q = toCheck(); const i = q.findIndex((t) => t.id === ui.cur); const n = q[Math.min(q.length - 1, Math.max(0, i + (ev.key === 'ArrowDown' ? 1 : -1)))]; if (n) { ev.preventDefault(); ui.after = null; ui.cur = n.id; render(); } }
  }
  if (page === 'home' && !typing && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') && !document.activeElement?.closest('.mcol')) { ev.preventDefault(); ACT[ev.key === 'ArrowLeft' ? 'mprev' : 'mnext'](); }
});
document.addEventListener('change', async (ev) => {
  const t = ev.target, c = t.dataset.c; try {
    if (c === 'todo') { await api('todo', { id: t.dataset.id, toggle: true }); await done(); } else if (c === 'txinv' && t.value) { await api('bank-match', { id: t.dataset.id, type: 'invoice', to: t.value }); await done('Factuur staat op betaald, bewezen via bank'); }
    else if (c === 'billto' && t.value) { await api('bill-link', { id: t.dataset.id, to: t.value }); await done('Gekoppeld'); } else if (c === 'cat' && t.value) { await api('expense-cat', { id: t.dataset.id, category: t.value }); await done('Bewaard'); }
    else if (c === 'receipt') await put('exp', t.dataset.id, [...t.files]); else if (t.type === 'file' && t.closest('[data-dz]')) { const z = t.closest('[data-dz]'); await put(z.dataset.dz, z.dataset.id, [...t.files]); t.value = ''; }
  } catch (e) { fail(e); }
});
async function put(kind, id, files) {
  if (!files.length) return; if (kind === 'new') return newFiles(files);
  if (kind === 'csv') { const r = await api('bank-csv', null, files[0]); ui.exp = 'check'; return done(r.added ? `${r.added} betaling${r.added > 1 ? 'en' : ''} toegevoegd` : 'Die had je allemaal al'); }
  await api(`upload?kind=${kind === 'inv' ? 'IN' : 'OUT'}&id=${id}&name=${encodeURIComponent(files[0].name)}`, null, files[0]); await done('Gekoppeld en in de juiste map bewaard');
}
for (const n of ['dragover', 'dragleave', 'drop']) document.addEventListener(n, async (ev) => {
  ev.preventDefault(); const z = ev.target.closest?.('[data-dz]'); $$('.over,.drop').forEach((x) => x.classList.remove('over', 'drop')); if (!z) { if (n === 'drop' && ev.dataTransfer.files.length && /^(#expenses|#home|)($|\/)/.test(location.hash) && !(location.hash.startsWith('#expenses') && ui.exp === 'check')) newFiles([...ev.dataTransfer.files]); return; }
  if (n === 'dragover') z.classList.add(z.tagName === 'TR' ? 'drop' : 'over'); if (n === 'drop') try { await put(z.dataset.dz, z.dataset.id, [...ev.dataTransfer.files]); } catch (e) { fail(e); }
});
dlg.addEventListener('close', () => { dlg.innerHTML = ''; });
addEventListener('hashchange', () => { ui.limit = {}; if (dlg.open) dlg.close(); refresh().then(() => { render(); scrollTo(0, 0); }); });
setInterval(async () => { if (document.hidden || dlg.open || busy || /^#(make|settings|taxes)/.test(location.hash) || ['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return; try { const p = await (await fetch('/api/ping')).json(); if (S && p.rev !== seen) { await refresh(); const y = scrollY; render(); scrollTo(0, y); } } catch {} }, 5000);
await refresh();
if (!S) document.body.innerHTML = '<p style="padding:60px;text-align:center;color:#fff">De app draait niet. Open “Start Boekhouding” opnieuw.</p>'; else { year = S.today.slice(0, 4); render(); }
