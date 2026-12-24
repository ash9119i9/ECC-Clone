#!/usr/bin/env python3
"""Finds the fields that tables.json and its sisters lack, by comparing the main tables with a second public source, leanx.eu.
Usage: python3 -I fetch_fields.py CACHE_DIR   Writes fifth-fields.json next to this file. Cached pages are not fetched again. Fields a company added itself (Z, Y) are left out."""
import os,re,sys,time,html,json,urllib.request,concurrent.futures
D=sys.argv[1]
T="""BKPF BSEG BSET EKKO EKPO EKBE EKKN MKPF MSEG RBKP RSEG VBAK VBAP VBEP VBUK VBUP VBFA LIKP LIPS VBRK VBRP KONV MARA MARC MARD MBEW LFA1 LFB1 KNA1 KNB1 KNVV AUFK AFKO AFPO RESB COEP COBK ANLA ANEP JEST
EBAN EKET EINA EINE EKES EORD LFM1 LFBK KNVP KNBK KNVK KNKK MVKE MARM MCH1 MCHA MCHB MSKA MSLB ADRC ADRP T001 T001W T001L T001K T024 T024E TVKO SKA1 SKB1 CSKS CSKB CEPC BSIK BSAK BSID BSAD BSIS BSAS REGUH REGUP PAYR FEBKO FEBEP ANLB ANLC ANLZ ANEK AFVC AFVV AFRU PLKO PLPO STKO STPO MAST CRHD QALS QAVE QMEL EQUI ILOA AFIH MPLA PROJ PRPS PLAF VBKD VBPA KNMT VTTK VTTP LTAK LTAP LQUA EDIDC EDIDS CDHDR CDPOS USR02 TBTCO TBTCP PA0000 PA0001 PA0002 PA0008 T052 T156 T161 TVAK TVAP TVFK COSP COSS CSLA FAGLFLEXA FAGLFLEXT""".split()
def get(t):
    p=f'{D}/{t.lower()}.html'
    if os.path.exists(p) and os.path.getsize(p)>5000: return
    for a in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(f'https://leanx.eu/en/sap/table/{t.lower()}.html',headers={'User-Agent':'curl/8'}),timeout=30) as r: open(p,'wb').write(r.read()); time.sleep(.5); return
        except Exception as e: err=e; time.sleep(3)
    print('failed',t,err)
with concurrent.futures.ThreadPoolExecutor(3) as ex: list(ex.map(get,T))
strip=lambda s: re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]*>','',s))).strip()
out={}
for t in T:
    p=f'{D}/{t.lower()}.html'
    if not os.path.exists(p): continue
    h=open(p,encoding='utf8',errors='replace').read(); fs=[]
    for r in re.findall(r'<tr class="hover:bg-gray-50">(.*?)</tr>',h,re.S):
        c=re.findall(r'<td[^>]*>(.*?)</td>',r,re.S)
        if len(c)<6: continue
        dv=[strip(x) for x in re.findall(r'<div[^>]*>(.*?)</div>',c[0],re.S)]; ty=[strip(x) for x in re.findall(r'<div[^>]*>(.*?)</div>',c[3],re.S)]
        n=dv[0] if dv else strip(c[0])
        if not re.match(r'^[A-Z/][A-Z0-9_/]*$',n): continue
        fs.append(dict(name=n,text=dv[1] if len(dv)>1 else '',elem=strip(c[1]),check=strip(c[2]),type=ty[0] if ty else '',len=strip(c[4]),dec=strip(c[5])))
    out[t]=fs
here=os.path.dirname(os.path.abspath(__file__)); load=lambda n: json.load(open(os.path.join(here,n+'.json'),encoding='utf8'))
raw={}
for n in ('fourth-tables','technical','third-tables','generated','more-tables','tables'): raw.update(load(n))
for t,fs in load('supplement')['fields'].items(): raw[t]['fields']+=[f for f in fs if f['name'] not in {x['name'] for x in raw[t]['fields']}]
domain={f['elem']:f['domain'] for t in raw.values() for f in t['fields'] if f.get('elem') and f.get('domain')}
own=re.compile(r'^(ZZ|YY|[ZY][A-Z0-9]{2,}_|CI_)|DUMMY'); add,wrong={},[]
for t,fs in out.items():
    if t not in raw: continue
    have={f['name']:f for f in raw[t]['fields']}; after=''
    for f in fs:
        if not f['type']: continue # the list of foreign keys further down the page
        n=f['name']; o=have.get(n)
        if o:
            after=n
            if (o['type'],int(o['len']),int(o['dec']))!=(f['type'],int(f['len']),int(f['dec'] or 0)): wrong.append(f'{t}-{n}')
        elif not own.search(n):
            add.setdefault(t,[]).append(dict(after=after,name=n,key=False,elem=f['elem'],domain=domain.get(f['elem'],''),type=f['type'],len=int(f['len']),dec=int(f['dec'] or 0),text=f['text'],check=(f['check'] or ' ').split(' ')[0])); have[n]=add[t][-1]; after=n
open(os.path.join(here,'fifth-fields.json'),'w',encoding='utf8').write(json.dumps(add,ensure_ascii=False).replace('}, {','},\n{'))
print(sum(map(len,add.values())),'fields in',len(add),'tables. Another type or length than ours:',wrong or 'none')
