# Open Boekhouding

**Simple, local bookkeeping for Belgian freelancers and small businesses, built to be run together with an AI agent.**

Make legal invoices, send them over Peppol, pull in your bank payments, and link every euro to an invoice or a receipt. Everything runs on your own computer. Your data never leaves it, except when *you* send an invoice or connect your bank.

The interface is in Dutch (Flemish). This README and the code comments are in English, so any AI agent can work with it.

> **Not tax advice.** Tax and social-contribution numbers are rough estimates. Check them with the FOD Financiën, your social insurance fund, or an accountant.

---

## Install in one sentence (with an AI agent)

Give this to Claude Code, Claude with computer access, Codex, Cursor or any other coding agent:

> Install https://github.com/Rittnvib/open-boekhouding on my computer, start it, and help me set it up. Read AGENTS.md first.

The agent clones the repo, checks that Node.js is installed, starts the app and opens it in your browser. On the first start you land on **Instellingen** (Settings), where you fill in your own business name and details.

## Install by hand

1. Install **Node.js 21 or newer** from https://nodejs.org. Nothing else is needed: no `npm install`, no database.
2. Download this repo: click **Code → Download ZIP** and unzip it, or run
   `git clone https://github.com/Rittnvib/open-boekhouding.git`
3. Start it:
   - **macOS:** double-click `Start Boekhouding.command`. The first time, right-click → Open.
     If macOS says it has no permission, run once in Terminal, inside the folder: `chmod +x "Start Boekhouding.command" start.sh`
   - **Windows:** double-click `start.bat`
   - **Linux / terminal:** `./start.sh` or `node App/server.mjs`
4. Open **http://localhost:4817**

The app creates these folders next to `App/`:

| Folder | What's in it |
|---|---|
| `Data/` | `data.json` (all your bookkeeping), daily backups in `Data/Backups/`, and your logo |
| `Invoices/<year>/Inkomsten/` and `Invoices/<year>/Uitgaven/` | Every invoice and receipt as a PDF/photo, sorted by quarter. The file names start with the date. |
| `Drop invoices here/` | Drop a receipt here and the app files it |

These folders are in `.gitignore`, so your own data is never pushed to GitHub.

## First setup

1. **Your business.** Go to Instellingen and fill in your company name, name, address, VAT number (KBO), e-mail and IBAN. These details go on your invoices.
2. **Your logo (optional).** Put `logo.png` in the `Data/` folder. It shows in the app and on your PDF invoices. A `logo.svg` works in the app only. Without a logo, your initials are used.
3. **Your tax profile.** Pick your statute (starter / main occupation / student), the date you started as self-employed, any other wage income and your municipal tax rate (gemeentebelasting, default 7%). If your social insurance fund told you what it charges you this year, fill that in too. The VAT limit is calculated from your start date, unless you fill in your own. The Belastingen page uses all of this for its estimates.
4. **Peppol and bank.** Optional, see below.

It's built for businesses under the **small business VAT exemption** (*bijzondere vrijstellingsregeling kleine ondernemingen*). Invoices carry no VAT, with the legal sentence. EU business clients get the reverse-charge note (art. 196 VAT Directive).

## What it does

- **Overzicht (dashboard):** profit, income and costs per month in an interactive chart, plus what still needs your attention.
- **Inkomsten (income):**
  - Make invoices that are checked against Belgian legal requirements before they're final. Missing client address? It won't let you finalize.
  - PDF invoices with a payment QR code.
  - A timeline per invoice: made → sent → paid → **proven by the bank**.
  - Credit notes, and how fast each client pays.
- **Uitgaven (expenses):** every bank payment out lands in *Te controleren* (to check). You mark it **Z** (business) or **P** (private) and attach the receipt.
- **Klanten (clients):** Belgian, EU, private and non-EU clients. VAT numbers are checked against VIES.
- **Belastingen (taxes):**
  - How much you can still invoice this year before your social contributions go up, before you pay income tax, and before you hit the VAT limit. The same three numbers are on the dashboard.
  - Your year line by line: revenue, costs (fixed 30% or your real costs, whichever is higher), net income, tax brackets, contributions and what you keep.
  - Social contributions per quarter, a warning with a ready-made e-mail to your fund when you go above what it charges, and what to ask for next year.
  - A "this year or next year?" calculator that shows the cheapest way to split an amount over two years.
  - Quarterly EU listings, CSV exports for an accountant, and the source of every number.
- **Hide amounts:** the eye button at the top (or the H key) shows every amount as `€ ****`, for when someone is looking at your screen.
- **Taken (to-dos):** deadlines for VAT listings and returns.

### The golden rule: the bank is the source of truth

Every line on your business account must be explained:

- **Money in** → linked to one or more invoices
- **Money out** → a business expense *with a receipt*, or marked private
- **Transfers to yourself** → marked as own money

When the "not linked" and "to check" lists are empty, every euro is accounted for. Use a separate business account or card. It makes this much easier.

## Tools and costs

| Tool | What for | Cost |
|---|---|---|
| **Node.js** | Runs the app | Free |
| **Ponto** (myponto.com, by Isabel Group) | Reads your bank payments automatically. Read-only: it can't move money. | **About €4 per month** per linked bank account (account information only). Optional. |
| **Bank CSV export** | Alternative to Ponto. Export your payments from your bank's website as CSV and drop the file on the Uitgaven page. | Free |
| **Recommand** (recommand.eu) | Sends and receives Peppol e-invoices | Free plan includes 25 documents/month, then €0.30 per document (paid plans exist). Check their site for current prices. |
| **An AI agent** (optional) | Does the boring parts with you, see below | Depends on the agent |

**Peppol is mandatory.** Since 1 January 2026, invoices between Belgian VAT-registered businesses must be sent as structured e-invoices over Peppol. That includes small businesses under the VAT exemption. Invoices to private persons and foreign clients can still be PDFs by e-mail.

### Connecting Ponto (bank)
1. Make an account on myponto.com and add your bank account.
2. Under **Integrations**, add a custom integration with **account information only** and select your account.
3. Paste the client ID and secret in Instellingen → Bank.

### Connecting Recommand (Peppol)
1. Make an account on recommand.eu, add your company and complete the verification.
2. Create an API key. You get a key and a secret.
3. Paste both in Instellingen → Peppol.

Keys are stored outside the project folder. On macOS that's `~/Library/Application Support/Boekhouding/keys.json`. Elsewhere it's `Data/keys.json`, which is git-ignored. Never paste keys into a chat with an AI. Type them into the app yourself.

## Working with an AI agent

The app is fully usable by hand. It's designed so an agent can do the tedious work with you, through the same local API the interface uses. You talk, the agent does the bookkeeping, and you approve anything that matters.

Things you can ask:

- *"Here are this month's receipts (photos/PDFs). File them and link them to my bank payments."*
- *"Make an invoice for Klant NV: 10 hours of design at €60, due in 30 days. Show me before you finalize it."*
- *"Go through my bank payments to check and tell me which ones look private."*
- *"Is every income payment linked to an invoice? What's still open?"*
- *"Which VAT listings are due this quarter, and what do I enter in Intervat?"*
- *"Export everything for 2026 for my accountant."*

Good habits:

- The agent **asks before** it sends a Peppol invoice, deletes anything, or marks something as paid without a bank proof.
- Invoices that were sent are never edited. Mistakes are fixed with a credit note.
- Keep your own original documents somewhere the agent doesn't change. The app works on its own copies in `Invoices/`.

Agents: read **[AGENTS.md](AGENTS.md)** for the API, the data model and the safety rules.

## Privacy and security

- The server listens on `127.0.0.1` only, so nobody on your network can reach it.
- All writes need the header `x-hmb: 1`, which blocks other websites from posting to it.
- No tracking, no accounts, no cloud. Outgoing calls go only to Ponto, Recommand and VIES (EU VAT check), and only when you use them.
- A backup of `data.json` is kept every day in `Data/Backups/`.

## Updating

Replace the `App/` folder with the new version, or `git pull`. Your `Data/` and `Invoices/` folders are untouched.

## License

MIT, see [LICENSE](LICENSE). Bundled third-party code and fonts: see [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).
