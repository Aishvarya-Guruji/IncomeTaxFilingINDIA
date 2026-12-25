// A copy of a document's layout that is safe to share: standard form wording is
// kept, every other word becomes x and every digit becomes 9.
const FORM_WORDS = new Set(`a an and any as at be by for from has have hereby if in into is it not of on or per that the thereon this to under up upto was where wherever which with within yes no less add total gross net sum
form part annexure page section sub rule act tax income taxable salary salaries perquisites profits lieu provisions contained value amount amounts paid credited deducted deposited remitted deduction deductions deductible deductor deductee source respect
summary details quarter quarters receipt numbers number original quarterly statements statement tds tcs employer employers employee employees current other certificate certify verification working capacity government central account through challan book adjustment identification
bank branch date status matching oltas serial oltas bsr code voucher transfer ddo assessment financial year period last updated rs inr rupees words head chargeable reported received allowances allowance extent exempt exemption exemptions claimed travel concession assistance
death cum retirement gratuity commuted pension cash equivalent leave encashment house rent special standard entertainment employment loss admissible property sources offered chapter via life insurance premia contribution contributions provident fund funds certain taxpayer scheme notified
health interest loan taken higher education donations charitable institutions deposits savings aggregate payable rebate surcharge cess relief whether opting out taxation annual information category description code count dividend sale purchase securities units mutual listed equity share
refund april may june july august september october november december january february march apr jun jul aug sep oct nov dec jan feb mar sr sl marginal applicable attached specified senior citizen balance refundable till u s`.split(/\s+/));
const KEEP = /(?:\b(?:sections?|sec\.?|u\/s|form\s+no\.?|rule|part)\s*-?\s*\d+[A-Z]{0,4}(?:\s*\(\s*\w{1,4}\s*\))*|\bQ[1-4]\b|\b80[A-Z]{1,4}(?:\s*\(\s*\w{1,2}\s*\))*|\b115BAC\b(?:\s*\(\s*\w{1,2}\s*\))*)/gi;

export function maskedLayout(lines) {
  const mask = (s) => s.replace(/[\p{L}\d]+/gu, (w) => (FORM_WORDS.has(w.toLowerCase()) ? w : w.replace(/\d/g, '9').replace(/\p{L}/gu, 'x')));
  return lines.map((line) => {
    let out = '', at = 0;
    for (const m of line.matchAll(KEEP)) { out += mask(line.slice(at, m.index)) + m[0]; at = m.index + m[0].length; }
    return (out + mask(line.slice(at))).replace(/\t/g, ' | ');
  }).join('\n');
}
