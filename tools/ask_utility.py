"""Runs test cases through the official ITR-2 Excel utility in LibreOffice (macros off)
and records its answers, so the engine can be compared with them.

python3 tools/ask_utility.py UTILITY.xlsm cases.json answers.json 2351
"""
import uno, subprocess, time, sys, json, os, tempfile
from com.sun.star.beans import PropertyValue
book, casef, outf, port = sys.argv[1:5]
prof='file://'+tempfile.mkdtemp()
p=subprocess.Popen(['soffice','--headless','--norestore','--nologo','-env:UserInstallation='+prof,'--accept=socket,host=127.0.0.1,port=%s;urp;'%port],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
ctx=uno.getComponentContext(); r=ctx.ServiceManager.createInstanceWithContext('com.sun.star.bridge.UnoUrlResolver',ctx)
for i in range(60):
    try: c=r.resolve('uno:socket,host=127.0.0.1,port=%s;urp;StarOffice.ComponentContext'%port); break
    except Exception: time.sleep(1)
d=c.ServiceManager.createInstanceWithContext('com.sun.star.frame.Desktop',c)
def P(n,v): q=PropertyValue(); q.Name=n; q.Value=v; return q
t=time.time()
doc=d.loadComponentFromURL('file://'+os.path.abspath(book),'_blank',0,(P('Hidden',True),P('MacroExecutionMode',0)))
print('loaded',round(time.time()-t,1),flush=True)
doc.enableAutomaticCalculation(False)
S=doc.Sheets
for i in range(S.Count):
    try: S.getByIndex(i).unprotect('')
    except Exception: pass
names=doc.NamedRanges
def nm(n):
    # "$'Sheet'.$A$1"
    s=names.getByName(n).Content
    sh,a=s.rsplit('.',1); return S.getByName(sh.replace('$','',1).strip("'")).getCellRangeByName(a.replace('$','')).getCellByPosition(0,0)
def cell(s,a): return S.getByName(s).getCellRangeByName(a)
print('protected',cell('Part B - TI TTI','J58').Spreadsheet.isProtected(), cell('Tax Calculated','B30').Spreadsheet.isProtected())
T='Tax Calculated'
def band(x,lo,hi): return 'MAX(0;MIN(%s;%d)-%d)'%(x,hi,lo)
INF=10**12
AGE=nm('age'); 
def udf(x,k):
    new={1:(400000,800000),10:(800000,1200000),15:(1200000,1600000),2:(1600000,2000000),25:(2000000,2400000),3:(2400000,INF)}[k]
    # Old regime: the utility's own cells hold the age group in B26 (1 senior, 2 super senior, 3 other)
    old={1:'IF($B$26=1;%s;IF($B$26=2;0;%s))'%(band(x,300000,500000),band(x,250000,500000)),2:band(x,500000,1000000),3:band(x,1000000,INF)}.get(k,'0')
    return '=IF(bacValue=1;%s;%s)'%(band(x,*new),old)
for g,h0,b in ((247,'G','B250'),(296,'G','B299'),(319,'G','B322'),(341,'G','B344')):
    for i,(a,bb) in enumerate(((1,10),(2,15),(3,25))):
        cell(T,'G%d'%(g+i)).Formula=udf(b,a); cell(T,'H%d'%(g+i)).Formula=udf(b,bb)
for a in ('B251','B300','B324','B345'):
    ce=cell(T,a); print(a,ce.Formula[:90])
    try:
        cur=ce.Spreadsheet.createCursorByRange(ce); cur.collapseToCurrentArray(); cur.setArrayFormula('')
    except Exception as e: print('arr',e)
    ce.Formula='=taxAggrIncm'
# What the workbook's "Compute tax" button copies across
nm('Sheet9.TaxAtNormalRatesOnAggrInc').Formula='=taxAggrIncm'
nm('sheet9.TaxAtSpecialRates').Formula='=SI.TotSplRateIncTax'
nm('sheet9.RebateOnAgriInc').Value=0
nm('Sheet9.Surcharge_i').Formula='=Surcharge_i'
nm('Sheet9.Surcharge_ii').Formula='=Surcharge_ii'
nm('Sheet9.EducationCess').Formula='=ROUND((Sheet9.BalTaxPayable+Sheet9.SurchargeOnTaxPayable)*0.04;0)'
nm('sheet1.Status').String='I-Individual'; nm('sheet1.ResidentialStatus1').String='RES - Resident'; nm('sheet1.PAN').String='ABCPX1234X'
cases=json.load(open(casef)); out=[]; t=time.time()
for k in cases:
    nm('bacValue').Value=1 if k['regime']=='new' else 2
    AGE.Value={'below60':40,'60to79':65,'80plus':82}[k['age']]
    s=k['special']
    nm('STCG20_111A').Value=s['st20']; nm('LTCG125_112').Value=s['lt112']; nm('LTCG125_112A').Value=s['lt112A']
    sp=s['st20']+s['lt112']+s['lt112A']
    nm('Sheet8b.TotalIncome').Value=k['totalIncome']; nm('Sheet8b.IncChargeableTaxSplRates').Value=sp; nm('Sheet8b.AggregateIncome').Value=max(0,k['totalIncome']-sp)
    nm('Sheet8b.GrossTotalIncome').Value=k['totalIncome']; nm('Sheet8b.DeductionsUnderScheduleVIA').Value=0
    doc.calculateAll() if len(out)==0 else doc.calculate()
    o={n:nm(c).Value for n,c in dict(normalTax='Sheet9.TaxAtNormalRatesOnAggrInc',specialTax='sheet9.TaxAtSpecialRates',rebate='Sheet9.RebateUs88E',surcharge='Sheet9.SurchargeOnTaxPayable',cess='Sheet9.EducationCess',total='Sheet9.GrossTaxLiability').items()}
    o['err']=[n for n in ('Sheet9.SurchargeOnTaxPayable','Sheet9.GrossTaxLiability','Sheet9.RebateUs88E','sheet9.TaxAtSpecialRates') if nm(n).Error]
    out.append(o)
    if len(out) in (1,2,5): print(len(out),round(time.time()-t,1),o,flush=True)
    if time.time()-t>45: break
json.dump(out,open(outf,'w')); print('cases',len(out),round(time.time()-t,1))
doc.close(True)
try: d.terminate()
except Exception: pass
