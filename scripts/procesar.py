"""Normaliza los Excel del MECON (data/raw) a data/operaciones.json y .csv."""
import openpyxl, glob, json, csv, re, datetime as dt

HOJAS = {'Bonos':('Primaria','Mercado'), 'Letras':('Primaria','Mercado'), 'Letras ISP':('Primaria','Intra sector público'),
         'Canjes- Conversiones':('Conversión','Mercado'), 'Otras Operaciones':('Otra operación','Otras')}
num = lambda v: float(v) if isinstance(v,(int,float)) else None

def clasificar(n, cup, origen, tipo):
    u, c = n.upper(), cup.upper()
    linked = origen=='DLK' or (origen=='USD' and tipo=='MONEDA NACIONAL')
    ajuste = 'CER' if origen=='UCP' else 'Dólar linked' if linked else 'Dólar' if origen=='USD' else 'Sin ajuste'
    if 'DUAL' in u or 'MÁXIMO VALOR' in c: tasa='Dual'
    elif 'TAMAR' in u+c: tasa='TAMAR'
    elif origen=='UCP': tasa='CER'
    elif 'STEP' in u+c: tasa='Step up'
    elif 'VARIABLE' in c or 'PAGADEROS' in c: tasa='Variable'
    elif 'CERO CUP' in c or 'CUPÓN CERO' in c: tasa='Cero cupón'
    else: tasa='Fija'
    p = u.split('/')[0]
    if u.startswith('LETRA/U'): inst='Letras en US$ (BCRA y otros)'
    elif tasa=='Dual': inst='Bono dual'
    elif p.startswith(('LECAP','BONCAP','BONO')) and not p.startswith('BONO R') and tasa=='TAMAR': inst='Letra TAMAR' if p.startswith('LECAP') else 'Bono TAMAR'
    elif p.startswith('BONO R'): inst='Globales / Bonares'
    else: inst=p.split()[0]
    return inst, tasa, ajuste

def fec(v):
    if isinstance(v,dt.datetime): return v
    d,m,a=map(int,re.search(r'(\d{1,2})[-/](\d{1,2})[-/](\d{4})',str(v)).groups()); return dt.datetime(a,d,m) if m>12 else dt.datetime(a,m,d)

ops=[]
for f in sorted(glob.glob('data/raw/*.xlsx')):
    wb=openpyxl.load_workbook(f,data_only=True)
    for hoja,(op,seg) in HOJAS.items():
        for r in wb[hoja].iter_rows(values_only=True):
            if len(r)<11 or not isinstance(r[7],dt.datetime): continue
            n, cup, emi, vto, fecha = r[0].strip(), str(r[3]), fec(r[1]), fec(r[2]), r[7]
            inst,tasa,ajuste = clasificar(n,cup,r[6],r[5])
            prim = op=='Primaria'
            vn, precio = num(r[8]), num(r[10]) if prim else None
            m = re.search(r'capitalizable\s+([\d,]+)\s*%',cup)
            tem = float(m[1].replace(',','.')) if m and tasa=='Fija' else None
            dias=(vto-fecha).days
            tir=None
            if tem and precio and dias>0:   # TEM implícita al precio, base 30/360
                d360=lambda a,b:(b.year-a.year)*360+(b.month-a.month)*30+min(b.day,30)-min(a.day,30)
                pago=1000*(1+tem/100)**(d360(emi,vto)/30)
                tir=round(((pago/precio)**(30/d360(fecha,vto))-1)*100,3) if d360(fecha,vto)>0 else None
            cl=' '.join(cup.split())
            tna=re.search(r'(?:T\.N\.A\.?|Tasa No\w+ anual)\s*([\d,]+)\s*%',cl)
            dual=re.search(r'de ([\d,]+)% \(tasa fija\)',cl) or re.search(r'([\d,]+)% [óo] TAMAR',n)
            ops.append(dict(tna=float(tna[1].replace(',','.')) if tna else None, frecuencia=1 if 'mensual' in cl.lower() else 6,
              tem_dual=float(dual[1].replace(',','.')) if dual else None, fecha=fecha.date().isoformat(), anio=fecha.year, operacion=op, segmento=seg, especie=n,
              instrumento=inst, tasa=tasa, ajuste=ajuste, moneda={'ARP':'Pesos','UCP':'Pesos CER','USD':'US$','DLK':'US$ (DLK)'}[r[6]],
              unidad='US$' if r[6] in ('USD','DLK') else '$', emision=emi.date().isoformat(), vencimiento=vto.date().isoformat(),
              plazo=dias, vn=vn, ve=num(r[9]) if prim else None, precio=precio, tem=tem, tem_implicita=tir,
              baja=str(r[9]).strip() if op=='Conversión' else None, vn_baja=num(r[10]) if op=='Conversión' else None))
ops.sort(key=lambda o:(o['fecha'],o['especie']))
vtos={o['especie']:o['vencimiento'] for o in ops}
for o in ops:
    b=o['baja']; m=re.search(r'(\d{1,2})-(\d{1,2})-(\d{4})',b or '')
    o['vto_baja']=vtos.get(b) or (f'{m[3]}-{int(m[2]):02}-{int(m[1]):02}' if m else None)
json.dump(ops,open('data/operaciones.json','w'),ensure_ascii=False,separators=(',',':'))
w=csv.DictWriter(open('data/operaciones.csv','w',encoding='utf-8-sig',newline=''),fieldnames=ops[0].keys()); w.writeheader(); w.writerows(ops)
for k in sorted({(o['anio'],o['operacion'],o['unidad']) for o in ops}):
    s=[o for o in ops if (o['anio'],o['operacion'],o['unidad'])==k]
    print(k,len(s),round(sum(o['ve'] or o['vn'] for o in s)))
print(sorted({o['instrumento'] for o in ops}), sum(1 for o in ops if o['baja'] and not o['vto_baja']))
