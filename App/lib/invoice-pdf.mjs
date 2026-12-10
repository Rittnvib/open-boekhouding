import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument, rgb, fontkit, qrcode } from '../vendor/pdf.mjs';
import { lineTotal, invoiceTotal, vatNote } from '../public/core.mjs';

const DIR = import.meta.dirname;
const hex = (h) => rgb(...[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255));
const INK = hex('#0A0F1C'), BLUE = hex('#2563EB'), BODY = hex('#283345'), FAINT = hex('#5B6477'), LINE = hex('#DCE3EE'), TINT = hex('#F4F8FF');

const T = {
  nl: { invoice: 'Factuur', credit: 'Creditnota', from: 'Van', to: 'Aan', date: 'Factuurdatum', due: 'Vervaldatum', desc: 'Omschrijving', qty: 'Aantal', price: 'Prijs', total: 'Totaal', pay: 'Te betalen', back: 'Gecrediteerd bedrag', how: 'Zo betaalt u', iban: 'Rekening', ref: 'Mededeling', before: 'Uiterlijk op', scan: 'Scan met uw bankapp', vat: 'Btw', ref2: 'Bij factuur', loc: 'nl-BE', rc: 'Btw verlegd – artikel 196 Btw-richtlijn 2006/112/EG', served: 'Datum dienst' },
  en: { invoice: 'Invoice', credit: 'Credit note', from: 'From', to: 'To', date: 'Invoice date', due: 'Due date', desc: 'Description', qty: 'Quantity', price: 'Price', total: 'Total', pay: 'Amount due', back: 'Amount credited', how: 'How to pay', iban: 'Account (IBAN)', ref: 'Reference', before: 'Pay by', scan: 'Scan with your banking app', vat: 'VAT', ref2: 'For invoice', loc: 'en-GB', rc: 'Reverse charge – Article 196 VAT Directive 2006/112/EC', served: 'Date of service' },
  pt: { invoice: 'Fatura', credit: 'Nota de crédito', from: 'De', to: 'Para', date: 'Data da fatura', due: 'Data de vencimento', desc: 'Descrição', qty: 'Qtd.', price: 'Preço', total: 'Total', pay: 'Total a pagar', back: 'Total creditado', how: 'Como pagar', iban: 'Conta (IBAN)', ref: 'Referência', before: 'Pagar até', scan: 'Leia com a app do seu banco', vat: 'IVA', ref2: 'Relativa à fatura', loc: 'pt-PT', rc: 'Autoliquidação – artigo 196.º Diretiva IVA 2006/112/CE', served: 'Data do serviço' },
  fr: { invoice: 'Facture', credit: 'Note de crédit', from: 'De', to: 'À', date: 'Date de facture', due: 'Échéance', desc: 'Description', qty: 'Qté', price: 'Prix', total: 'Total', pay: 'À payer', back: 'Montant crédité', how: 'Comment payer', iban: 'Compte (IBAN)', ref: 'Communication', before: 'Avant le', scan: 'Scannez avec votre app bancaire', vat: 'TVA', ref2: 'Pour la facture', loc: 'fr-BE', rc: 'Autoliquidation – article 196 Directive TVA 2006/112/CE', served: 'Date du service' },
};
const COUNTRY = { BE: 'België', PT: 'Portugal', NL: 'Nederland', FR: 'France', DE: 'Deutschland', LU: 'Luxembourg', ES: 'España', IT: 'Italia', GB: 'United Kingdom' };

export async function invoicePdf(inv, client, s) {
  const t = T[inv.lang || client?.lang] || T.nl;
  const doc = await PDFDocument.create(); doc.registerFontkit(fontkit);
  const reg = await doc.embedFont(fs.readFileSync(path.join(DIR, 'PJS-400.ttf')), { subset: true });
  const bold = await doc.embedFont(fs.readFileSync(path.join(DIR, 'PJS-800.ttf')), { subset: true });
  // Your logo: put logo.png in the Data folder. Without one, the invoice shows your initials.
  const lp = path.join(process.env.HMB_ROOT || path.join(DIR, '..', '..'), 'Data', 'logo.png'); const logo = fs.existsSync(lp) ? await doc.embedPng(fs.readFileSync(lp)) : null;
  const W = 595.28, H = 841.89, M = 52; let page, y;
  const eur = (n) => new Intl.NumberFormat(t.loc, { style: 'currency', currency: 'EUR' }).format(n).replace(/[   ]/g, ' ');
  const day = (iso) => iso ? new Date(iso + 'T12:00:00').toLocaleDateString(t.loc, { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  const safe = (x) => String(x ?? '').replace(/[   ]/g, ' ').replace(/[\u0000-\u001f]/g, ' ');
  const text = (x, px, py, o = {}) => { const f = o.bold ? bold : reg, size = o.size || 9.5; x = safe(x); const w = f.widthOfTextAtSize(x, size); page.drawText(x, { x: o.right ? px - w : px, y: py, size, font: f, color: o.color || BODY }); return w; };
  const wrap = (x, max, size = 9.5, f = reg) => {
    const out = []; for (const para of String(x ?? '').split('\n')) {
      let cur = ''; for (let w of safe(para).split(' ')) {
        while (f.widthOfTextAtSize(w, size) > max) { let k = w.length; while (k > 1 && f.widthOfTextAtSize(w.slice(0, k), size) > max) k--; if (cur) { out.push(cur); cur = ''; } out.push(w.slice(0, k)); w = w.slice(k); }
        const n = cur ? cur + ' ' + w : w; if (f.widthOfTextAtSize(n, size) > max) { out.push(cur); cur = w; } else cur = n;
      } out.push(cur);
    } return out;
  };
  const rule = (py, c = LINE, th = 0.8) => page.drawLine({ start: { x: M, y: py }, end: { x: W - M, y: py }, thickness: th, color: c });
  const footer = () => { const f = [s.company, s.name, `${s.street}, ${s.zip} ${s.city}`, `${t.vat} ${s.vat}`].join('   '); text(f, M, 34, { size: 7.5, color: FAINT }); text(s.web, W - M, 34, { size: 7.5, color: FAINT, right: true }); };
  const add = () => { page = doc.addPage([W, H]); footer(); y = H - M; };
  add();

  const brand = s.company || s.name || '';
  if (logo) page.drawImage(logo, { x: M, y: y - 34, width: 34, height: 34 });
  else { page.drawRectangle({ x: M, y: y - 34, width: 34, height: 34, color: INK }); const ini = brand.split(/\s+/).map((w) => w[0] || '').join('').slice(0, 2).toUpperCase(); const iw = bold.widthOfTextAtSize(ini, 13); page.drawText(ini, { x: M + 17 - iw / 2, y: y - 22, size: 13, font: bold, color: rgb(1, 1, 1) }); }
  text(brand, M + 44, y - 23, { bold: true, size: 15, color: INK });
  const title = inv.credit ? t.credit : t.invoice;
  text(title, W - M, y - 18, { bold: true, size: 24, color: INK, right: true });
  text(inv.number || '', W - M, y - 36, { bold: true, size: 11, color: BLUE, right: true });
  y -= 92;

  // who
  const col = [M, 236, W - M];
  const block = (px, head, lines) => { text(head, px, y, { size: 8.5, color: FAINT }); let yy = y - 16; lines.filter(Boolean).forEach((l, i) => { for (const ln of wrap(l, 168, 9.5, i ? reg : bold)) { text(ln, px, yy, { bold: i === 0, color: i === 0 ? INK : BODY }); yy -= 14; } }); return yy; };
  const a = block(col[0], t.from, [s.company, s.name, s.street, `${s.zip} ${s.city}`, 'België', `${t.vat} ${s.vat}`, s.email, s.phone]);
  const c = client || {};
  const b = block(col[1], t.to, [c.company || c.name, c.street, [c.zip, c.city].filter(Boolean).join(' '), COUNTRY[c.country] || c.country, c.vat ? `${t.vat} ${c.vat}` : '', c.email]);
  let ym = y; for (const [k, v] of [[t.date, day(inv.date)], ...(inv.served ? [[t.served, inv.served]] : []), inv.credit ? [t.ref2, inv.refNumber] : [t.due, day(inv.due)]]) { text(k, col[2], ym, { size: 8.5, color: FAINT, right: true }); text(v, col[2], ym - 15, { right: true, color: INK, bold: true }); ym -= 38; }
  y = Math.min(a, b, ym) - 26;

  // lines
  const X = { qty: 372, price: 456, tot: W - M }, descW = 290;
  const head = () => { text(t.desc, M, y, { size: 8.5, color: FAINT }); text(t.qty, X.qty, y, { size: 8.5, color: FAINT, right: true }); text(t.price, X.price, y, { size: 8.5, color: FAINT, right: true }); text(t.total, X.tot, y, { size: 8.5, color: FAINT, right: true }); y -= 9; rule(y, INK, 1); y -= 20; };
  head();
  for (const l of inv.lines) {
    const d = wrap(l.desc, descW, 10, bold), e = l.detail ? wrap(l.detail, descW, 8.8) : [];
    const h = d.length * 14 + e.length * 12.5 + 14;
    if (y - Math.min(h, 300) < 90) { add(); y -= 10; head(); }
    const y0 = y;
    text(new Intl.NumberFormat(t.loc, { maximumFractionDigits: 2 }).format(l.qty), X.qty, y0, { right: true }); text(eur(l.price), X.price, y0, { right: true }); text(eur(lineTotal(l)), X.tot, y0, { right: true, bold: true, color: INK });
    for (const ln of d) { text(ln, M, y, { bold: true, size: 10, color: INK }); y -= 14; }
    for (const ln of e) { if (y < 80) { add(); } text(ln, M, y, { size: 8.8, color: FAINT }); y -= 12.5; }
    y -= 3; rule(y); y -= 19;
  }
  if (y < 300) { add(); y -= 10; }

  const tot = Math.abs(invoiceTotal(inv));
  y -= 6; const tw = text(eur(tot), X.tot, y - 1.5, { right: true, bold: true, size: 17, color: INK }); text(inv.credit ? t.back : t.pay, X.tot - tw - 18, y, { right: true, size: 10.5, color: INK }); y -= 30;
  const vn = vatNote(client, s); text(client?.kind === 'eu' ? t.rc : vn, W - M, y, { right: true, size: 8.8, color: FAINT });
  y -= 34;

  if (inv.note) { for (const ln of wrap(inv.note, W - 2 * M, 9.5)) { text(ln, M, y); y -= 14; } y -= 12; }

  if (!inv.credit && s.iban && !inv.paidNote) {
    const bh = 104; if (y - bh < 60) { add(); y -= 10; }
    page.drawRectangle({ x: M, y: y - bh, width: W - 2 * M, height: bh, color: TINT });
    text(t.how, M + 18, y - 24, { bold: true, size: 10.5, color: INK });
    const rows = [[t.iban, s.iban.replace(/\s/g, '').replace(/(.{4})/g, '$1 ').trim()], [t.ref, inv.number], [t.before, day(inv.due)]];
    rows.forEach(([k, v], i) => { text(k, M + 18, y - 46 - i * 17, { size: 9, color: FAINT }); text(v, M + 112, y - 46 - i * 17, { size: 9.5, bold: true, color: INK }); });
    const qr = qrcode(0, 'M'); qr.addData(['BCD', '002', '1', 'SCT', '', s.name.slice(0, 70), s.iban.replace(/\s/g, ''), `EUR${tot.toFixed(2)}`, '', '', inv.number].join('\n'), 'Byte'); qr.make();
    const n = qr.getModuleCount(), size = 76, u = size / n, qx = W - M - 18 - size, qy = y - 14;
    page.drawRectangle({ x: qx - 5, y: qy - size - 5, width: size + 10, height: size + 10, color: rgb(1, 1, 1) });
    for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (qr.isDark(r, k)) page.drawRectangle({ x: qx + k * u, y: qy - (r + 1) * u, width: u + 0.15, height: u + 0.15, color: INK });
    text(t.scan, qx - 16, y - 24, { size: 8.5, color: FAINT, right: true });
  }
  doc.setTitle(`${title} ${inv.number}`); doc.setAuthor(s.company); doc.setCreator('Boekhouding');
  return Buffer.from(await doc.save());
}
