# IncomeTaxFilingINDIA

**File your income tax for free in India. Work it out here, then file it free on incometax.gov.in.**

Powered by Finspire Edulabs

### [Open the tool](https://aishvarya-guruji.github.io/IncomeTaxFilingINDIA/)

It works on any phone or computer. There is nothing to sign up for.

This tool prepares an Indian income tax return for **assessment year 2026-27** (income earned from April 2025 to March 2026). You add your Form 16, AIS and broker statements, or type the figures in. It works out your tax, tells you which form you need, points out mistakes, and gives you a sheet to copy into the government portal.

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
- [Known limits](#known-limits)
- [How it was tested](#how-it-was-tested)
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

**It does not cover these yet. Please see a chartered accountant:**

- Non-residents
- Freelance or business income
- F&O or intraday trading
- Sale of land, a flat or a house
- Total income above ₹2 crore
- Updated returns (ITR-U)

## How to use it

1. [Open the tool](https://aishvarya-guruji.github.io/IncomeTaxFilingINDIA/). It starts with a made-up example. Press **Start with my own details**.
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

Add it to your home screen and it opens like an app, even without internet.

| Device | How |
| --- | --- |
| Android | Open the [tool](https://aishvarya-guruji.github.io/IncomeTaxFilingINDIA/), open the browser menu, then choose **Install app** or **Add to Home screen** |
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
- There is no account, database or tracking.
- The page is hosted on GitHub Pages. Like any website host, GitHub can see that someone opened it, but not what they enter.
- Entries stay in the browser tab and go when you close it. **Clear everything** removes them at once.
- PDF passwords are used once to open the file and never stored. This matters because the AIS password contains your PAN.
- Apart from that password, the tool never needs your PAN, Aadhaar or bank details. Do not enter them.
- The page loads nothing from other websites. Even the font is part of this project.
- An installed copy keeps the page itself on the device so it works offline. It does not keep your entries.

## Common questions

**My refund looks wrong.** Open the Tax step and look at "Compared with your Form 16". It lists why the two differ. The usual reasons are a Form 16 for another year, a missing previous employer, or a different regime.

**A figure was not read from my document.** Type it in on the document card. Form 16 layouts differ between employers. "Copy the layout only" copies the structure with figures turned into 9s and names into x's, so it can be shared to get the reader fixed. Look through it before you share it.

**It says "Do not rely on this figure yet".** Something important is missing or does not fit. The Checks step says what.

**Why can I not choose the old regime?** It is only open to returns filed by the due date. A late return must use the new regime.

**I already got a refund from my first return.** For a corrected return, the figure shown is for the whole year. You receive only the difference.

## Known limits

- Interest for late or short advance tax (sections 234A, 234B and 234C) is mentioned but not worked out. The portal adds it.
- Relief for salary arrears (section 89) and agricultural income are not included.
- SBI exchange rates have to be typed in.
- Scanned or photographed documents cannot be read. Type the figures in.
- Old `.xls` files have to be saved as `.xlsx` or `.csv` first.
- Broker reports are recognised by column names, so an unusual report may need to be entered by hand.

## How it was tested

Tax, rebate, surcharge and cess were compared with the Income Tax Department's ITR-2 utility on 400 incomes, and all agree within ₹2. The document readers were tested mostly on invented files: so far only one real Form 16 has been tried, and no real AIS or broker report. More detail is in [DEVELOPERS.md](DEVELOPERS.md).

**Points a chartered accountant should confirm**

- **The ₹12 lakh rebate limit.** The official utility tests it on income without capital gains. The department's help page says "total income". This tool follows the utility and shows a warning when it matters.
- **Foreign tax credit.** This is an estimate: the lower of the foreign tax and the average Indian tax on that income.
- **Exchange rates for foreign shares.** Sales use the rate at the end of the previous month, and cost uses the rate on the day of purchase or vesting.
- **Order of setting off earlier losses.** The tool picks the order that gives the lowest tax.

## Credits, licence and disclaimer

**Credits.** Tax rules, form wording and the Schedule 112A layout come from material published by the Income Tax Department, Government of India, for AY 2026-27. PDFs are read with [PDF.js](https://mozilla.github.io/pdf.js/) by Mozilla, under the Apache 2.0 licence (`vendor/pdfjs-LICENSE.txt`). The font is [Anek Latin](https://github.com/EkType/Anek) by Ek Type, under the SIL Open Font License (`vendor/fonts/OFL.txt`).

**Licence.** No licence has been chosen for this project yet. Until then, the code can be viewed here but not reused without permission.

**Disclaimer.** This is an independent tool by Finspire Edulabs. It has no link to the Income Tax Department. It is not tax advice, and it may contain mistakes. You are responsible for the return you file, and the department's own calculation is final.
