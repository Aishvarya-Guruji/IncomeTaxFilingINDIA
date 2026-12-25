// Every number that changes from year to year lives in this file.
// Source: Income Tax Department, AY 2026-27 help pages, ITR-1/ITR-2 validation
// rules (26 May 2026) and the ITR-2 Excel utility V1.5.
export default {
  fy: '2025-26',
  ay: '2026-27',
  start: '2025-04-01',
  end: '2026-03-31',
  calendarYear: { start: '2025-01-01', end: '2025-12-31' },
  dueDate: '2026-07-31',
  belatedLastDate: '2026-12-31',
  revisedLastDate: '2027-03-31',

  // [upper limit of the band, rate]
  slabs: {
    new: [[400000, 0], [800000, 0.05], [1200000, 0.1], [1600000, 0.15], [2000000, 0.2], [2400000, 0.25], [Infinity, 0.3]],
    old: {
      below60: [[250000, 0], [500000, 0.05], [1000000, 0.2], [Infinity, 0.3]],
      '60to79': [[300000, 0], [500000, 0.05], [1000000, 0.2], [Infinity, 0.3]],
      '80plus': [[500000, 0], [1000000, 0.2], [Infinity, 0.3]],
    },
  },
  standardDeduction: { new: 75000, old: 50000 },
  professionalTaxMax: 5000,
  rebate: { new: { limit: 1200000, max: 60000 }, old: { limit: 500000, max: 12500 } },
  surcharge: [[5000000, 0.1], [10000000, 0.15]],
  highestSupportedIncome: 20000000,
  cess: 0.04,

  gains: {
    stcg111A: 0.2,
    ltcg: 0.125,
    ltcg112AExempt: 125000,
    vda: 0.3,
    grandfatherDate: '2018-01-31',
    debtFundCutoff: '2023-04-01',
  },
  house: { selfInterestMax: 200000, lossSetOffMax: 200000, standardRate: 0.3 },
  deductions: {
    c80: 150000, nps1b: 50000,
    d80: 25000, d80Senior: 50000,
    tta: 10000, ttb: 50000,
    employerNps: { new: 0.14, old: 0.1, oldGovt: 0.14 },
  },
  lateFee: { incomeUpTo: 500000, low: 1000, high: 5000 },
  itr1: { incomeMax: 5000000, houses: 2 },
  scheduleALAbove: 10000000,

  // Periods used in Schedule CG (table F) and Schedule OS
  periods: [
    { label: 'Up to 15/6', end: '2025-06-15' },
    { label: '16/6 to 15/9', end: '2025-09-15' },
    { label: '16/9 to 15/12', end: '2025-12-15' },
    { label: '16/12 to 15/3', end: '2026-03-15' },
    { label: '16/3 to 31/3', end: '2026-03-31' },
  ],
};
