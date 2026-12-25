// A worked example with invented figures: a salaried engineer with Indian shares,
// mutual funds and shares of a US employer.
export default {
  v: 1, sample: true,
  profile: { age: 'below60', residency: 'ROR', filing: 'revised', originalRegime: 'new', regime: 'auto', foreignAssets: true },
  employers: [{ name: 'Example Software Pvt Ltd', salary: 3200000, perquisites: 850000, profits: 0, exemptOld: 400000, exemptAlways: 0, profTax: 2400, tds: 905000 }],
  houses: [],
  other: { savings: 14250, deposits: 82000, refundInterest: 0, dividends: 18400, foreignDividends: 21500, foreignTax: 5375, foreignTaxGains: 0, foreignInterest: 0, misc: 0, dividendPeriods: [6200, 9300, 11400, 8100, 4900] },
  trades: [
    { type: 'equity', name: 'Example Industries', isin: 'INE000A01001', qty: 120, bought: '2016-11-04', sold: '2025-08-14', cost: 66000, sale: 171600, expenses: 210, fmv2018: 890, currency: 'INR' },
    { type: 'equity', name: 'Example Flexi Cap Fund', isin: 'INF000B01002', qty: 5400, bought: '2021-07-12', sold: '2025-10-09', cost: 198000, sale: 391500, expenses: 0, fmv2018: '', currency: 'INR' },
    { type: 'equity', name: 'Example Motors', isin: 'INE000C01003', qty: 80, bought: '2025-04-22', sold: '2025-12-02', cost: 104000, sale: 87200, expenses: 95, fmv2018: '', currency: 'INR' },
    { type: 'foreign', name: 'Example Corp (US)', isin: '', qty: 30, bought: '2023-02-15', sold: '2025-08-20', cost: 3150, sale: 5460, expenses: 0, fmv2018: '', currency: 'USD' },
    { type: 'foreign', name: 'Example Corp (US)', isin: '', qty: 20, bought: '2024-08-15', sold: '2025-11-18', cost: 2840, sale: 3720, expenses: 0, fmv2018: '', currency: 'USD' },
  ],
  losses: { shortTerm: 0, longTerm: 0, house: 0 },
  rates: { 'USD|2023-02-15': 82.4, 'USD|2025-07-31': 87.1, 'USD|2024-08-15': 83.5, 'USD|2025-10-31': 88.3, 'USD|2025-05-15': 85.2, 'USD|2025-10-29': 88, 'USD|2025-12-31': 89.5 },
  foreign: {
    holdings: [{ currency: 'USD', name: 'Example Corp', country: 'United States of America', address: '100 Example Way, San Jose, CA', zip: '95110', nature: 'Listed company', acquired: '2025-05-15', qty: 45, buyPrice: 158, peakPrice: 196, peakDate: '2025-10-29', qtyEnd: 45, endPrice: 188, dividends: 21500, proceeds: 0 }],
    accounts: [],
  },
  deductions: { basicSalary: 1600000, npsEmployer: 160000, c80: 182000, nps1b: 50000, healthSelf: 22000, healthParents: 0, parentsSenior: false, educationLoan: 0, donations: 0, otherOld: 0 },
  taxes: { tdsOther: 8200, tcs: 0, advance: 0, selfAssessment: 0 },
  exempt: { interest: 0, other: 0 },
  ais: { year: '2025-26', rows: [], totals: { salary: 4050000, savings: 14250, deposits: 82000, dividends: 23900, sales: 650300 } },
  files: [], ticks: {},
};
