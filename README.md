# IncomeTaxFilingINDIA

**File your income tax for free in India. Work it out here, then file it free on incometax.gov.in.**

Powered by Finspire Edulabs

This is a web page that prepares an Indian income tax return for **assessment year 2026-27** (income earned from April 2025 to March 2026). You add your Form 16, AIS and broker statements, or type the figures in. It works out your tax, tells you which form you need, points out mistakes, and gives you a sheet to copy into the government portal.

It does not file the return for you. You submit it yourself, free, on incometax.gov.in.

![The home page, showing a made-up example](docs/home.png)

> **Early version.** The tax calculation has been tested against the Income Tax Department's own ITR-2 utility, but a chartered accountant has not reviewed this tool yet. Always compare the portal's total with this one before you submit.

## Contents

- [What it does](#what-it-does)
- [Who can use it](#who-can-use-it)
- [How to use it](#how-to-use-it)
- [Install it like an app](#install-it-like-an-app)
- [Other ways to use it](#other-ways-to-use-it)
- [Which year is this for?](#which-year-is-this-for)
- [Your privacy](#your-privacy)
- [Common questions](#common-questions)
- [Run it on your computer](#run-it-on-your-computer)
- [Put it online](#put-it-online)
- [How the code is organised](#how-the-code-is-organised)
- [Tax rules it uses](#tax-rules-it-uses)
- [How it was tested](#how-it-was-tested)
- [Known limits](#known-limits)
- [Updating it for the next year](#updating-it-for-the-next-year)
- [Credits, licence and disclaimer](#credits-licence-and-disclaimer)

## What it does

| Step | What happens |
| --- | --- |
| **You** | A few questions decide whether you need ITR-1 or ITR-2, and which rules apply |
| **Documents** | Reads Form 16 (PDF), AIS (PDF) and broker reports (XLSX or CSV). You see every figure before it is added |
| **Income** | Salary, house property, interest, dividends and foreign income |
| **Investments** | Sorts each sale into short-term or long-term, applies losses, and handles RSUs, exchange rates and Schedule FA |
| **Deductions** | Applies the limit for each section, in each regime |
| **Tax** | Compares the old and new regimes line by line, and sets the result beside your employer's own calculation |
| **Checks** | Compares your return with the AIS, and flags missing income, wrong years, deadlines and missing foreign assets |
| **Filing sheet** | Your figures in the portal's own order, with copy buttons, and the Schedule 112A file ready to upload |

![Part of the filing sheet, with copy buttons](docs/filing-sheet.png)

## Who can use it

It suits people with a salary or pension who may also have shares, mutual funds, crypto, bank interest, a house, or shares of a foreign employer.

**It does not cover these. Please see a chartered accountant:**

- Non-residents
- Freelance or business income
- F&O or intraday trading
- Sale of land, a flat or a house
- Total income above ₹2 crore
- Updated returns (ITR-U)

## How to use it

1. Open the page. It starts with a made-up example. Press **Start with my own details**.
2. On **You**, choose whether this is your first return or a correction.
3. On **Documents**, add these files:

   | Document | Where to get it |
   | --- | --- |
   | Form 16, Parts A and B | Your employer |
   | Annual Information Statement (AIS) | On the portal, under Services. Download the PDF |
   | Tax P&L or capital gains report | Your broker or mutual fund app, for April 2025 to March 2026 |
   | Foreign gains report | Your US broker, if you sold RSUs or other foreign shares |

   The AIS password is normally your PAN in small letters followed by your date of birth as DDMMYYYY.
4. Compare each figure with the document, then press **Add to my return**.
5. Fill in anything missing on the other steps. For foreign shares, type in the State Bank of India TT buying rates it asks for.
6. Open **Checks** and clear everything marked "Fix".
7. Open **Filing sheet**, log in to incometax.gov.in in another window, and copy the figures across.
8. Compare the portal's total income and tax with the sheet. If they differ, find out why before going on.
9. Submit, then verify the return within 30 days. A return that is not verified does not count.

## Install it like an app

Once the page is [online](#put-it-online), people can add it to their home screen. It then opens like an app, even without internet.

| Device | How |
| --- | --- |
| Android | Open the browser menu, then choose **Install app** or **Add to Home screen** |
| iPhone or iPad | Open the page in Safari, press **Share**, then **Add to Home Screen** |
| Computer | In Chrome or Edge, press the install button in the address bar |

- With internet, it always uses the newest version, so tax rules do not go out of date.
- Without internet, everything works, including reading documents. You need internet only to file on the portal.
- Closing the app clears your entries, just like closing the browser tab. Copy the filing sheet before you close it.

## Other ways to use it

| Use | How |
| --- | --- |
| **Teach a class or workshop** | The page opens with a made-up example, so nobody has to show their own salary. The invented documents in `tests/fixtures` can be used to practise adding files. The password for the sample AIS is `test-only-password` |
| **Check a Form 16** | Add it, then open the Tax step. It shows whether the employer's tax agrees with this year's rates |
| **Work out capital gains only** | Add a broker report, then take the Schedule 112A file from the Filing sheet and do the rest on the portal yourself |
| **Check an AIS before filing** | Add the AIS and see which interest, dividends or sales are missing from your figures |
| **Get ready for your accountant** | Press **Copy the whole sheet** on the Filing sheet and send it to them |
| **Make a first draft in an accountant's office** | It handles one person at a time. Press **Clear everything** between clients |

## Which year is this for?

India uses two names for the same income, which causes many mistakes:

| Term | Meaning | This tool |
| --- | --- | --- |
| Financial year (FY) | The year you **earned** the income | 2025-26 |
| Assessment year (AY) | The year after it, in which you **file** | 2026-27 |

Check that your Form 16 says **assessment year 2026-27**. The tool warns you about any other year, because the tax rates are different.

**Dates for AY 2026-27**

| Return | Last date |
| --- | --- |
| First return, on time | 31 July 2026 |
| First return, late (new regime only, with a late fee) | 31 December 2026 |
| Correcting a filed return (a fee applies after 31 December 2026) | 31 March 2027 |

**Coming next:** income earned from April 2026 to March 2027 will be live after March 2027, once the government releases the new return forms. Under the Income-tax Act 2025 that year is called tax year 2026-27.

## Your privacy

- Files are read inside the page, in your browser. They are not uploaded.
- There is no server, account, database or tracking.
- Entries stay in the browser tab and go when you close it. **Clear everything** removes them at once.
- PDF passwords are used once to open the file and never stored.
- The tool never asks for your PAN, Aadhaar or bank details. Do not enter them.
- The page loads nothing from other websites. Even the font is part of this project.
- An installed copy keeps the page itself on the device so it works offline. It does not keep your entries.

## Common questions

**My refund looks wrong.** Open the Tax step and look at "Compared with your Form 16". It lists why the two differ. The usual reasons are a Form 16 for another year, a missing previous employer, or a different regime.

**A figure was not read from my document.** Type it in on the document card. Form 16 layouts differ between employers. "Copy the layout only" copies the structure with figures turned into 9s and names into x's, so it can be shared to get the reader fixed. Look through it before you share it.

**It says "Do not rely on this figure yet".** Something important is missing or does not fit. The Checks step says what.

**Why can I not choose the old regime?** It is only open to returns filed by the due date. A late return must use the new regime.

**I already got a refund from my first return.** For a corrected return, the figure shown is for the whole year. You receive only the difference.

## Run it on your computer

You need [Python 3](https://www.python.org/) or any other simple web server. There is nothing to install or build.

```bash
git clone https://github.com/Aishvarya-Guruji/IncomeTaxFilingINDIA.git
```

```bash
cd IncomeTaxFilingINDIA
```

```bash
python3 -m http.server 8080
```

Then open <http://localhost:8080>. Opening `index.html` directly from a folder does not work, because browsers block the page's scripts there.

## Put it online

The whole project is plain files, so any static host works. With GitHub Pages:

1. Open **Settings**, then **Pages** in this repository.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Pick the **main** branch and the **/ (root)** folder, then save.

**Use your own web address.** On the same Pages screen, enter it under **Custom domain**, such as `tax.example.com`, and follow GitHub's steps. Installing the page like an app needs a secure address (https), which GitHub Pages provides.

**Show it inside another website.** Add this where it should appear, with your own address:

```html
<iframe src="https://YOUR-ADDRESS/" title="Tax return prep" allow="clipboard-write" style="width:100%;height:900px;border:0"></iframe>
```

**Keep it inside an office.** Put the files on any web server on the office network. Nothing else is needed. The app cannot be installed from there unless the server uses https.

Before sharing it widely, have a chartered accountant review the results and test it with real documents from several employers and brokers.

## How the code is organised

Plain JavaScript modules, with no framework and no build step.

```text
index.html            The page shell: heading, notes and footer
manifest.json         Name, colours and icons of the installed app
sw.js                 Keeps a copy of the page so it opens without internet
icons/                Icons of the installed app
css/app.css           Colours, layout, phone and dark mode
js/
  ui.js               The eight steps and everything you can press
  install.js          Help for installing the page like an app
  apply.js            Puts figures from a document into the return
  sample.js           The made-up example
  rules/
    fy2025-26.js      Every rate, limit and date for the year
  engine/             Calculations only. No page code, so it is easy to test
    tax.js            Slabs, rebate, surcharge, marginal relief, cess
    return.js         Income heads, losses, deductions, both regimes, form choice
    capital-gains.js  Type and holding period of each sale, Schedule 112A and its CSV
    foreign.js        Exchange rates and Schedule FA values
    checks.js         Comparison with AIS and Form 16, and all warnings
    filing-sheet.js   The return in the portal's order
    util.js           Rounding, dates and rupee formatting
  readers/
    index.js          Decides what kind of file it is
    pdf.js            PDF to lines of text, including sideways pages and form fields
    form16.js         Form 16
    ais.js            Annual Information Statement
    broker.js         Broker reports, found by their column names
    tables.js         XLSX and CSV reading, without a library
    layout.js         Makes a document's layout safe to share
tests/                Automated tests and invented documents
tools/                Scripts for making test files and asking the official utility
vendor/               PDF.js, the only library used, and the font
docs/                 Pictures for this page
```

## Tax rules it uses

All rates and limits are in [`js/rules/fy2025-26.js`](js/rules/fy2025-26.js). The main ones:

**New regime**

| Income | Rate |
| --- | --- |
| Up to ₹4 lakh | Nil |
| ₹4 to 8 lakh | 5% |
| ₹8 to 12 lakh | 10% |
| ₹12 to 16 lakh | 15% |
| ₹16 to 20 lakh | 20% |
| ₹20 to 24 lakh | 25% |
| Above ₹24 lakh | 30% |

**Old regime, below age 60**

| Income | Rate |
| --- | --- |
| Up to ₹2.5 lakh | Nil |
| ₹2.5 to 5 lakh | 5% |
| ₹5 to 10 lakh | 20% |
| Above ₹10 lakh | 30% |

The nil band is ₹3 lakh from age 60 and ₹5 lakh from age 80.

**Other rules**

| Rule | New regime | Old regime |
| --- | --- | --- |
| Standard deduction | ₹75,000 | ₹50,000 |
| Rebate, section 87A | Up to ₹60,000, for income up to ₹12 lakh | Up to ₹12,500, for income up to ₹5 lakh |
| Surcharge | 10% above ₹50 lakh, 15% above ₹1 crore | The same |
| Health and education cess | 4% | 4% |

| Gains | Rate |
| --- | --- |
| Listed shares and equity funds, held 12 months or less | 20% |
| Listed shares and equity funds, held longer | 12.5% above ₹1.25 lakh |
| Other long-term gains, including foreign shares held over 24 months | 12.5% |
| Other short-term gains | Your slab rate |
| Crypto | 30%, with no set-off of losses |

**Points a chartered accountant should confirm**

- **The ₹12 lakh rebate limit.** The official utility tests it on income without capital gains. The department's help page says "total income". This tool follows the utility and shows a warning when it matters.
- **Foreign tax credit.** This is an estimate: the lower of the foreign tax and the average Indian tax on that income.
- **Exchange rates for foreign shares.** Sales use the rate at the end of the previous month, and cost uses the rate on the day of purchase or vesting.
- **Order of setting off earlier losses.** The tool picks the order that gives the lowest tax.

## How it was tested

- **Against the official utility.** Tax, rebate, surcharge and cess were compared with the department's ITR-2 Excel utility (V1.5) on 400 incomes. All agree within ₹2. Its answers are kept in `tests/fixtures/official-utility-cases.json`.
- **Zero-refund test.** Complete Form 16s are built where the employer deducted exactly the right tax. The refund must then be nil, or the tool must say what is missing.
- **Document layouts.** Form 16 reading is tested on 21 different layouts, plus sideways, form-field and picture PDFs.
- **Schedule 112A.** The file header matches the official template exactly.
- **In a real browser.** The whole flow is run at desktop, tablet and phone sizes, in light and dark mode.
- **Without internet.** The page is opened and reads a Form 16 with the network switched off. Installing it has not been tried on a real phone yet.

Every document in `tests/fixtures` is invented. So far only one real Form 16 has been tried, and no real AIS or broker report.

**Run the tests** (needs [Node.js](https://nodejs.org/) 22 or later):

```bash
npm test
```

**Run the browser test.** It needs Playwright:

```bash
npm install --no-save playwright
```

```bash
npx playwright install chromium
```

Serve the site on port 8123 in one terminal:

```bash
python3 -m http.server 8123
```

Then run this in another:

```bash
node tests/browser-check.cjs
```

**Scripts in `tools/`** are only needed when rules or test files change:

| Script | What it does | Needs |
| --- | --- | --- |
| `make_fixtures.py` | Makes the invented test documents | `pip install reportlab openpyxl pillow` |
| `ask_utility.py` | Runs incomes through the official Excel utility and records its answers | LibreOffice, and the ITR-2 utility downloaded from the portal |

## Known limits

- Interest for late or short advance tax (sections 234A, 234B and 234C) is mentioned but not worked out. The portal adds it.
- Relief for salary arrears (section 89) and agricultural income are not included.
- SBI exchange rates have to be typed in.
- Scanned or photographed documents cannot be read. Type the figures in.
- Old `.xls` files have to be saved as `.xlsx` or `.csv` first.
- Broker reports are recognised by column names, so an unusual report may need to be entered by hand.

## Updating it for the next year

1. Copy `js/rules/fy2025-26.js` to a new file and change every rate, limit and date.
2. Point `js/ui.js` and the tests to the new file, and add it to the list in `sw.js`.
3. Search the project for `2025`, `2026` and `2027`. The page text, warnings and help notes name the year directly.
4. Compare the new return forms with `js/engine/filing-sheet.js`, and update the schedule names and row numbers.
5. Check the new Schedule 112A template against the header in `js/engine/capital-gains.js`.
6. Run new cases through the new official utility with `tools/ask_utility.py`. The cell names inside the workbook may have changed.
7. Update the example in `js/sample.js`, and this file.

The Income-tax Act 2025 replaces the 1961 Act from 1 April 2026, so expect new section numbers and the term "tax year".

## Credits, licence and disclaimer

**Credits.** Tax rules, form wording and the Schedule 112A layout come from material published by the Income Tax Department, Government of India, for AY 2026-27. PDFs are read with [PDF.js](https://mozilla.github.io/pdf.js/) by Mozilla, under the Apache 2.0 licence (`vendor/pdfjs-LICENSE.txt`). The font is [Anek Latin](https://github.com/EkType/Anek) by Ek Type, under the SIL Open Font License (`vendor/fonts/OFL.txt`).

**Licence.** No licence has been chosen for this project yet. Until then, the code can be viewed here but not reused without permission.

**Disclaimer.** This is an independent tool by Finspire Edulabs. It has no link to the Income Tax Department. It is not tax advice, and it may contain mistakes. You are responsible for the return you file, and the department's own calculation is final.
