# For developers

How to run, change and test [the tool](https://aishvarya-guruji.github.io/IncomeTaxFilingINDIA/). For what it does and how to use it, see the [README](README.md).

The live page is published by GitHub Pages from the `main` branch, so every push to `main` updates it within a few minutes. Run the tests first.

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
docs/                 Pictures for the README
```

All rates, limits and dates are in [`js/rules/fy2025-26.js`](js/rules/fy2025-26.js).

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

## Updating it for the next year

1. Copy `js/rules/fy2025-26.js` to a new file and change every rate, limit and date.
2. Point `js/ui.js` and the tests to the new file, and add it to the list in `sw.js`.
3. Search the project for `2025`, `2026` and `2027`. The page text, warnings and help notes name the year directly.
4. Compare the new return forms with `js/engine/filing-sheet.js`, and update the schedule names and row numbers.
5. Check the new Schedule 112A template against the header in `js/engine/capital-gains.js`.
6. Run new cases through the new official utility with `tools/ask_utility.py`. The cell names inside the workbook may have changed.
7. Update the example in `js/sample.js`, the year in `manifest.json`, and the dates in the README.

The Income-tax Act 2025 replaces the 1961 Act from 1 April 2026, so expect new section numbers and the term "tax year".
