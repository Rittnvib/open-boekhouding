# AGENTS.md: guide for AI agents

You are helping a person run their bookkeeping with **Open Boekhouding**, a small local Node app for Belgian freelancers and small businesses. Read this file before you change anything.

## Ground rules (follow these always)

1. **Ask before anything that can't be undone or that leaves the computer:**
   - sending an invoice over Peppol (`peppol-send`)
   - finalizing an invoice (`invoice` with `final: true`)
   - deleting anything (`*-delete`)
   - marking something paid without a bank payment as proof
   Show the person what will happen, then wait for a clear yes.
2. **Never type or store secrets.** The person pastes their Ponto and Recommand keys into the app themselves (Instellingen). Don't ask for them in chat.
3. **Sent invoices are immutable.** If something is wrong, make a credit note (`invoice-credit`) and a new invoice. Don't edit or delete sent invoices.
4. **Don't touch the person's own documents.** Copy files into the app through the API (`upload`, `intake`, or the `Drop invoices here/` folder). Never move or rename their originals.
5. **When the server is running, change data only through the API.** Edit `Data/data.json` by hand only when the server is stopped (`GET /api/ping` fails), and make a copy first.
6. **If you're not sure, don't do it. Ask.** Bookkeeping mistakes are expensive. "I don't know which invoice this payment belongs to" is a good answer.
7. Tax figures in the app are estimates. Say so when you quote them. The amounts per year live in `RULES` in `App/public/tax.mjs`, with their sources in `SOURCES`.

## Running it

```sh
node App/server.mjs                         # needs Node 21+, no npm install
# open http://localhost:4817
```

Environment variables (all optional):

| Variable | Default | Use |
|---|---|---|
| `HMB_PORT` | `4817` | Port |
| `HMB_ROOT` | the folder above `App/` | Where `Data/`, `Invoices/` and `Drop invoices here/` live. Point it to an empty temp folder for tests. |
| `HMB_SECRETS` | macOS: `~/Library/Application Support/Boekhouding/keys.json`, else `Data/keys.json` | Secrets file |
| `HMB_PONTO`, `HMB_PEPPOL` | real APIs | Set them to `http://127.0.0.1:1` in tests so nothing goes out |

**Safe test run:** `HMB_PORT=4900 HMB_ROOT=/tmp/hmb-test HMB_PONTO=http://127.0.0.1:1 HMB_PEPPOL=http://127.0.0.1:1 node App/server.mjs`

## Layout

```
App/server.mjs          HTTP server + all actions (the API)
App/public/core.mjs     Pure logic shared by server and browser: totals, quarters, legal checks, categories
App/public/tax.mjs      Tax, social contribution and VAT estimates. Amounts per year in RULES: update them every January
App/public/app.mjs      The whole UI (Dutch)
App/lib/auto.mjs        Auto-matching bank payments to invoices/expenses
App/lib/bank.mjs        Bank CSV parser + Ponto client
App/lib/peppol.mjs      Recommand (Peppol) client
App/lib/invoice-pdf.mjs Invoice PDF (pdf-lib), with payment QR code
App/lib/read.mjs        Reads text from PDFs (pdf.js) for receipt recognition
Data/data.json          All data (git-ignored)
Data/Backups/           One backup per day
Data/logo.png           Optional logo (app + PDF); logo.svg works in the app only
Invoices/<year>/<Inkomsten|Uitgaven>/<Q1 jan-mrt|…>/   Files, named date_IN_number_client_what_amountEUR / date_UIT_what_amountEUR
```

## API

Everything is on `http://127.0.0.1:4817`.

**Reading:**
- `GET /api/state` returns the whole state: `settings`, `clients`, `invoices`, `expenses`, `bank`, `bills`, `todos`, `log`, `has` (which integrations are connected), `next` (next invoice number) and `today`.
- `GET /api/ping` returns `{ app: "hmb", rev }`.
- `GET /file?kind=IN|OUT|BILL&id=…` returns the PDF or image of an invoice, expense or unfiled bill.

**Writing:** `POST /api/<action>` with the header `x-hmb: 1` and a JSON body. The answer is `{ error }` on failure (Dutch message) or the action result.

| Action | Body | What it does |
|---|---|---|
| `settings` | company, name, street, zip, city, vat, email, phone, web, iban, dueDays, vatNote, nextNumber, taxStatus (`primo`/`normal`/`student`), startDate, otherWage, muni (%), socCharged (this year), vatLimit, plan `{year, rNext, kNext, open, payOpen}` | Business details and tax profile |
| `client` | kind (`be`/`eu`/`private`/`world`), name, street, zip, city, country, vat, email, … (+ `id` to edit) | Create or edit a client |
| `client-delete` | id | |
| `invoice` | clientId, date, due, served?, lines `[{desc, detail?, qty, price}]`, note?, final (bool), id? | Draft (`final:false`) or final invoice. Final checks the legal requirements first. |
| `invoice-outside` | | Register an invoice made elsewhere (e.g. Stripe) with its PDF |
| `invoice-sent` | id, how (`email`/`peppol`/`manual`/…) | Mark as sent |
| `invoice-paid` | id, on (date) or `on:null` to undo | Prefer linking a bank payment instead |
| `invoice-credit` | id | Credit note for a sent invoice |
| `invoice-reminded`, `invoice-unlock`, `invoice-delete` | id | |
| `expense` | date, what, amount, category, rc?, noReceipt?, years?, note?, id? | Business expense. Categories: see `CATEGORIES` in core.mjs |
| `expense-cat`, `expense-no`, `expense-delete` | id (…) | Change category / "no receipt available" / delete |
| `bank-match` | id (bank tx), type `invoice` + to (id or array of ids) / `expense` + to / `ignore` | Link a bank payment. `ignore` = private or own money |
| `bank-new` | id, what?, category? | Turn an outgoing bank payment into a new expense |
| `bank-undo` | id | Remove a link |
| `bill-link`, `bill-delete` | | Attach an uploaded receipt (`bills`) to an expense |
| `todo`, `todo-delete` | | To-dos |
| `peppol-connect`, `peppol-check`, `peppol-send`, `peppol-inbox`, `peppol-off` | | Peppol via Recommand. **`peppol-send` sends a legal invoice: always ask first.** |
| `ponto-connect`, `ponto-sync`, `ponto-off` | | Bank via Ponto (read-only) |
| `export` | year | CSV lists for an accountant |
| `reveal` | kind?, id? | Open the folder/file on the person's computer |
| `quit` | | Stop the server |

**Uploads** (raw file body, header `x-hmb: 1`):
- `POST /api/upload?kind=IN|OUT&id=…&name=…` attaches a file to an invoice or expense.
- `POST /api/intake?name=…` adds a new receipt; the app reads it and tries to match it.
- `POST /api/bank-csv` imports a bank CSV export (needs columns for date and amount).

Read `server.mjs` when in doubt. The actions object is small and readable.

## Data model (short)

- **invoice**: `id, number, clientId, date, due, served, lines[], status (draft|ready|sent|paid), sent {how, at}, paidOn, credit, outside, file, peppol{…}`
- **expense**: `id, date, what, amount, category, rc (foreign invoice without VAT → reverse charge), noReceipt, years (depreciation), file, bankId`
- **bank** transaction: `id, date, amount (+ in, − out), name, info, src (ponto|csv), match {type: invoice|expense|ignore, id|ids}`
- **bill**: an uploaded receipt that isn't linked to an expense yet

## Typical workflows

**Monthly bookkeeping**
1. `ponto-sync`, or ask the person for a bank CSV and import it.
2. For each incoming payment without `match`: find the open invoice(s) by amount, client name and number in `info`. Link with `bank-match`. Unsure? Ask.
3. For each outgoing payment without `match`: ask business or private. Business → `bank-new`, then attach the receipt. Private → `bank-match` with `type: "ignore"`.
4. Process receipts in `Drop invoices here/` or `bills`. Link them to the right expense.
5. Report what's still open: unlinked income, expenses without receipt, overdue invoices, upcoming to-dos.

**New invoice**
1. Make sure the client exists with a full address (and VAT number for businesses).
2. Create it with `final: false` and show the person the lines and total.
3. After a yes: `final: true`.
4. Belgian business client → offer `peppol-send` (mandatory since 2026, ask first). Anyone else → the person sends the PDF by e-mail, then `invoice-sent`.

**End of quarter**
1. Check that every bank line in the quarter is matched.
2. Check that every expense has a receipt (or `noReceipt` with a reason).
3. Open Belastingen for the EU client listing and the special VAT return for foreign services.
4. Remind the person of the deadlines in Taken.

## Belgian rules the app assumes

- Small business VAT exemption: invoices without VAT carrying the sentence *"Bijzondere vrijstellingsregeling kleine ondernemingen"*. EU business clients get *"Btw verlegd – artikel 196 Btw-richtlijn 2006/112/EG"*.
- Peppol is mandatory for B2B between Belgian VAT-registered businesses since 1 January 2026.
- Required on an invoice: date, unique sequential number, seller and buyer name and address, seller VAT number (and buyer's for businesses), description, quantity, price, total, VAT sentence. `legalMissing()` in core.mjs checks this.

Rules change. If the person asks about current law, look it up instead of trusting this file.
