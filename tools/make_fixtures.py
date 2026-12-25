"""Makes the invented documents used by the tests. No real person's data is in them."""
import csv, datetime as dt, os
from openpyxl import Workbook
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib import pdfencrypt
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import SimpleDocTemplate, Table, Paragraph, Spacer
D = os.path.join(os.path.dirname(__file__), '..', 'tests', 'fixtures')
S = getSampleStyleSheet(); P = lambda t: Paragraph(t, S['BodyText'])
d = dt.date.fromisoformat

# Zerodha-style tax P&L: several sheets, sections inside one sheet
wb = Workbook(); wb.active.title = 'Equity and Non Equity'
wb.active.append(['', 'Client ID', 'ZZ0000'])
ws = wb.create_sheet('Tradewise Exits from 2025-04-01')
ws.append([]); ws.append(['', 'Client ID', 'ZZ0000']); ws.append(['', 'Tradewise Exits from 2025-04-01 to 2026-03-31']); ws.append([])
H = ['', 'Symbol', 'ISIN', 'Entry Date', 'Exit Date', 'Quantity', 'Buy Value', 'Sell Value', 'Profit', 'Period of Holding', 'Fair Market Value', 'Taxable Profit', 'Turnover', 'Brokerage', 'Exchange Transaction Charges', 'IPFT', 'SEBI Charges', 'CGST', 'SGST', 'IGST', 'Stamp Duty', 'STT']
def z(sym, isin, a, b, q, bv, sv, fmv=0, brk=0): return ['', sym, isin, a, b, q, bv, sv, sv - bv, 0, fmv, sv - bv, sv, brk, 1.5, 0, .5, 0, 0, 1, 2, 10]
for title, rows in (('Equity - Intraday', [z('DAYCO', 'INE000A01001', '2025-07-01', '2025-07-01', 10, 1000, 1100)]),
                    ('Equity - Short Term', [z('NEWCO & SONS', 'INE000B01002', '2025-05-05', '2025-11-20', 50, 50000, 62000.5)]),
                    ('Equity - Long Term', [z('OLDCO', 'INE000C01003', '2017-03-10', '2025-08-14', 100, 20000, 90000, 350), z('MIDCO', 'INE000D01004', '2022-01-10', '2026-02-02', 40, 40000, 95000)]),
                    ('Non Equity', [z('GOLDETF', 'INF000E01005', '2024-01-10', '2025-06-02', 200, 10000, 14000)])):
    ws.append(['', title]); ws.append(H)
    for r in rows: ws.append(r)
    ws.append([])
ws = wb.create_sheet('F&O'); ws.append(['', 'F&O']); ws.append(H); ws.append(z('NIFTY25AUGFUT', '', '2025-08-01', '2025-08-05', 75, 100000, 99000))
wb.save(f'{D}/zerodha-style.xlsx')

# Groww-style mutual fund report with real date cells
wb = Workbook(); ws = wb.active; ws.title = 'Capital Gains'
ws.append(['Mutual Fund Capital Gains Report']); ws.append(['Scheme Name', 'Scheme Code', 'Category', 'Folio Number', 'Matched Quantity', 'Purchase Date', 'Purchase Price', 'Grandfathered NAV', 'Redeem Date', 'Redeem Price', 'Short Term-Capital Gain'])
ws.append(['Example Flexi Cap Fund', '1', 'Equity', '123', 1000, d('2023-06-15'), 20, None, d('2025-10-10'), 32.5, None])
ws.append(['Example Liquid Fund', '2', 'Debt', '123', 100, d('2024-02-01'), 1000, None, d('2025-12-20'), 1100, None])
wb.save(f'{D}/groww-style.xlsx')

# US broker, month first
with open(f'{D}/us-broker-style.csv', 'w', newline='') as f:
    w = csv.writer(f)
    w.writerow(['Record Type', 'Symbol', 'Plan Type', 'Quantity', 'Date Acquired', 'Acquisition Cost', 'Adjusted Cost Basis', 'Date Sold', 'Total Proceeds', 'Proceeds Per Share'])
    w.writerow(['Summary', 'EXMP', 'RS', '30', '', '$0.00', '$3,000.00', '', '$4,500.00', ''])
    w.writerow(['Sell', 'EXMP', 'RS', '10', '03/15/2023', '$0.00', '$1,000.00', '08/20/2025', '$1,500.00', '$150.00'])
    w.writerow(['Sell', 'EXMP', 'RS', '20', '11/15/2024', '$0.00', '$2,000.00', '08/20/2025', '$3,000.00', '$150.00'])

# Form 16, parts A and B, with the wording of the TRACES form
doc = SimpleDocTemplate(f'{D}/form16-style.pdf', pagesize=A4, leftMargin=36, rightMargin=36)
def table(rows, w): return Table([[P(str(c)) if isinstance(c, str) and len(c) > 14 else c for c in r] for r in rows], colWidths=w)
b = [('1. Gross Salary', '', ''), ('(a) Salary as per provisions contained in section 17(1)', '3200000.00', ''), ('(b) Value of perquisites under section 17(2) (as per Form No. 12BA, wherever applicable)', '850000.00', ''),
 ('(c) Profits in lieu of salary under section 17(3) (as per Form No. 12BA, wherever applicable)', '0.00', ''), ('(d) Total', '', '4050000.00'), ('(e) Reported total amount of salary received from other employer(s)', '', '0.00'),
 ('2. Less: Allowances to the extent exempt under section 10', '', ''), ('(a) Travel concession or assistance under section 10(5)', '40000.00', ''), ('(b) Death-cum-retirement gratuity under section 10(10)', '0.00', ''),
 ('(c) Commuted value of pension under section 10(10A)', '0.00', ''), ('(d) Cash equivalent of leave salary encashment under section 10(10AA)', '0.00', ''), ('(e) House rent allowance under section 10(13A)', '360000.00', ''),
 ('(f) Other special allowances under section 10(14)', '0.00', ''), ('(g) Amount of any other exemption under section 10', '', ''), ('(h) Total amount of any other exemption under section 10', '0.00', ''),
 ('(i) Total amount of exemption claimed under section 10 [2(a)+2(b)+2(c)+2(d)+2(e)+2(f)+2(h)]', '', '400000.00'), ('3. Total amount of salary received from current employer [1(d)-2(i)]', '', '3650000.00'),
 ('4. Less: Deductions under section 16', '', ''), ('(a) Standard deduction under section 16(ia)', '50000.00', ''), ('(b) Entertainment allowance under section 16(ii)', '0.00', ''), ('(c) Tax on employment under section 16(iii)', '2400.00', ''),
 ('5. Total amount of deductions under section 16 [4(a)+4(b)+4(c)]', '', '52400.00'), ('6. Income chargeable under the head "Salaries" [(3+1(e)-5]', '', '3597600.00'), ('7. Add: Any other income reported by the employee under as per section 192 (2B)', '', ''),
 ('(a) Income (or admissible loss) from house property reported by employee offered for TDS', '-200000.00', ''), ('(b) Income under the head Other Sources offered for TDS', '0.00', ''), ('9. Gross total income (6+8)', '', '3397600.00'),
 ('10. Deductions under Chapter VI-A', 'Gross Amount', 'Deductible'), ('(a) Deduction in respect of life insurance premia, contributions to provident fund etc. under section 80C', '182000.00', '150000.00'), ('(b) Deduction in respect of contribution to certain pension funds under section 80CCC', '0.00', '0.00'),
 ('(c) Deduction in respect of contribution by taxpayer to pension scheme under section 80CCD (1)', '0.00', '0.00'), ('(d) Total deduction under section 80C, 80CCC and 80CCD(1)', '182000.00', '150000.00'), ('(e) Deductions in respect of amount paid/deposited to notified pension scheme under section 80CCD (1B)', '50000.00', '50000.00'),
 ('(f) Deduction in respect of contribution by Employer to pension scheme under section 80CCD (2)', '120000.00', '120000.00'), ('(g) Deduction in respect of health insurance premia under section 80D', '22000.00', '22000.00'), ('(h) Deduction in respect of interest on loan taken for higher education under section 80E', '0.00', '0.00'),
 ('11. Aggregate of deductible amount under Chapter VI-A', '', '342000.00'), ('12. Total taxable income (9-11)', '', '3055600.00'), ('21. Net tax payable', '', '757000.00')]
doc.build([P('FORM NO. 16'), P('PART A'), P('Certificate under section 203 of the Income-tax Act, 1961 for tax deducted at source on salary'), P('Assessment Year 2026-27'), P('Summary of amount paid/credited and tax deducted at source thereon in respect of the employee'),
  table([['Quarter(s)', 'Receipt No.', 'Amount paid', 'Deducted', 'Deposited'], ['Q1', 'QVAAAAAA', '1012500.00', '189250.00', '189250.00'], ['Q2', 'QVBBBBBB', '1012500.00', '189250.00', '189250.00'], ['Q3', 'QVCCCCCC', '1012500.00', '189250.00', '189250.00'], ['Q4', 'QVDDDDDD', '1012500.00', '189250.00', '189250.00'], ['Total (Rs.)', '', '4050000.00', '757000.00', '757000.00']], [80, 100, 100, 100, 100]),
  Spacer(1, 20), P('PART B'), P('Whether opting out of taxation u/s 115BAC(1A)? Yes'), table(b, [330, 90, 90])])

# AIS, locked with a password
rows = [('TDS/TCS Information', [('1', 'TDS-192', 'Salary received (Section 192)', 'EXAMPLE SOFTWARE PRIVATE LIMITED (BLRE00000A)', '12', '40,50,000'), ('2', 'TDS-194A', "Interest other than 'Interest on securities' received (Section 194A)", 'EXAMPLE BANK LIMITED (MUME00000B)', '4', '82,000')]),
        ('SFT Information', [('1', 'SFT-015', 'Dividend income (SFT-015)', 'EXAMPLE INDUSTRIES LIMITED (AAAAA0000A.AZ000)', '3', '18,400'), ('2', 'SFT-016(SB)', 'Interest income (SFT-016) - Savings', 'EXAMPLE BANK LIMITED (AAAAA0000B.AZ000)', '1', '14,250'),
          ('3', 'SFT-016(TD)', 'Interest income (SFT-016) - Term Deposit', 'EXAMPLE BANK LIMITED (AAAAA0000B.AZ000)', '2', '82,000'), ('4', 'SFT-017(LES)', 'Sale of listed equity share (Depository)', 'EXAMPLE DEPOSITORY LIMITED (AAAAA0000C.AZ000)', '9', '2,61,000'),
          ('5', 'SFT-018(PUR)', 'Purchase of mutual funds', 'EXAMPLE REGISTRAR (AAAAA0000D.AZ000)', '12', '1,20,000')]),
        ('Other Information', [('1', 'EXC-REF', 'Interest on income tax refund', 'CPC', '1', '1,150')])]
el = [P('Annual Information Statement (AIS)'), P('Financial Year 2025-26  Assessment Year 2026-27')]
for t, rr in rows:
    el += [Spacer(1, 10), P(t), table([['SR. NO.', 'INFORMATION CODE', 'INFORMATION DESCRIPTION', 'INFORMATION SOURCE', 'COUNT', 'AMOUNT']] + [list(r) for r in rr], [45, 90, 230, 230, 50, 90])]
    el.append(table([['SR. NO.', 'QUARTER', 'DATE OF PAYMENT/CREDIT', 'AMOUNT', 'STATUS'], ['1', 'Q1(Apr-Jun)', '30/06/2025', '1,000', 'Active']], [45, 90, 150, 90, 90]))
SimpleDocTemplate(f'{D}/ais-style.pdf', pagesize=landscape(A4), encrypt=pdfencrypt.StandardEncryption('test-only-password', ownerPassword='x', strength=128)).build(el)
# Part A in awkward shapes: sideways, filled in as form fields, or only a picture
from io import BytesIO
from PIL import Image, ImageDraw
from reportlab.pdfgen import canvas
from reportlab.lib.utils import ImageReader
PARTB = ['PART B', '(a) Salary as per provisions contained in section 17(1)|2500000.00', '(b) Value of perquisites under section 17(2)|0.00']
PARTA = ['FORM NO. 16', 'PART A', 'Summary of amount paid/credited and tax deducted at source thereon in respect of the employee', 'Q1|QVAAAAAA|625000.00|45000.00|45000.00', 'Q2|QVBBBBBB|1875000.00|135000.00|135000.00', 'Total (Rs.)||2500000.00|180000.00|180000.00']
X = [40, 130, 250, 350, 450]
def put(c, rows, draw=None):
    for i, r in enumerate(rows):
        cells = r.split('|')
        for x, t in zip(X if len(cells) > 2 else [40, 420], cells):
            if draw and t[:1].isdigit(): draw(x, 760 - 24 * i, t)
            elif t: c.drawString(x, 760 - 24 * i, t)
def make(name, part_a):
    c = canvas.Canvas(f'{D}/{name}', pagesize=A4); c.setFont('Helvetica', 10); part_a(c); c.showPage(); c.setFont('Helvetica', 10); put(c, PARTB); c.save()
def sideways(c):
    c.setPageSize((A4[1], A4[0])); c.setPageRotation(90); c.translate(A4[1], 0); c.rotate(90); put(c, PARTA)
def fields(c):
    n = iter(range(99)); put(c, PARTA, lambda x, y, t: c.acroForm.textfield(name=f'f{next(n)}', x=x, y=y - 4, width=80, height=16, value=t, fontSize=9))
def picture(c):
    im = Image.new('RGB', (600, 800), 'white'); g = ImageDraw.Draw(im)
    for i, r in enumerate(PARTA): g.text((30, 40 + 24 * i), r.replace('|', '   '), fill='black')
    b = BytesIO(); im.save(b, 'PNG'); b.seek(0); c.drawImage(ImageReader(b), 0, 0, *A4)
make('form16-sideways.pdf', sideways); make('form16-fields.pdf', fields); make('form16-picture.pdf', picture)
print('ok')
