#!/usr/bin/env python3
"""Fetches the interfaces of SAP's function modules and the structures they use from sapdatasheet.org: names, types, lengths and short texts, no program code.
Usage: python3 fetch_interfaces.py CACHE_DIR   Writes interfaces.json next to this file, and the tables around the BW extractors to ../dictionary/extractor-tables.json. Cached pages are not fetched again."""
import os,re,sys,time,html,json,urllib.request,urllib.error,concurrent.futures
D=sys.argv[1]
FUNCTIONS="""BAPI_PO_GETDETAIL1 BAPI_PO_GETITEMS BAPI_REQUISITION_GETDETAIL BAPI_MATERIAL_GET_DETAIL BAPI_MATERIAL_GETLIST BAPI_MATERIAL_AVAILABILITY BAPI_GOODSMVT_GETDETAIL BAPI_GOODSMVT_GETITEMS BAPI_INCOMINGINVOICE_GETDETAIL BAPI_INCOMINGINVOICE_GETLIST
BAPI_VENDOR_GETDETAIL BAPI_CREDITOR_GETDETAIL BAPI_CUSTOMER_GETDETAIL2 BAPI_CUSTOMER_GETLIST BAPI_SALESORDER_GETLIST BAPISDORDER_GETDETAILEDLIST BAPI_BILLINGDOC_GETDETAIL BAPI_AP_ACC_GETOPENITEMS BAPI_AR_ACC_GETOPENITEMS BAPI_GL_ACC_GETPERIODBALANCES
BAPI_COSTCENTER_GETDETAIL1 BAPI_COSTCENTER_GETLIST1 BAPI_INTERNALORDER_GETDETAIL BAPI_PRODORD_GET_DETAIL BAPI_FIXEDASSET_GETDETAIL BAPI_FIXEDASSET_GETLIST BAPI_EQUI_GETDETAIL BAPI_ALM_ORDER_GET_DETAIL BAPI_USER_GETLIST BAPI_USER_GET_DETAIL
RFC_READ_TABLE BBP_RFC_READ_TABLE RFC_GET_TABLE_ENTRIES TABLE_ENTRIES_GET_VIA_RFC RFC_GET_STRUCTURE_DEFINITION RFC_GET_NAMETAB RFC_FUNCTION_SEARCH RFC_GROUP_SEARCH
EDI_DOCUMENT_OPEN_FOR_READ EDI_SEGMENTS_GET_ALL EDI_DOCUMENT_CLOSE_READ
RODPS_REPL_CONTEXT_GET_LIST RODPS_REPL_ODP_GET_LIST RODPS_REPL_ODP_GET_DETAIL RODPS_REPL_ODP_OPEN RODPS_REPL_ODP_FETCH RODPS_REPL_ODP_CLOSE RODPS_REPL_ODP_RESET
CHANGEDOCUMENT_READ CHANGEDOCUMENT_READ_HEADERS CHANGEDOCUMENT_READ_POSITIONS CHANGE_POINTERS_READ IDOC_READ_COMPLETELY DDIF_TABL_GET""".split()
# Rows of the ODP functions (their table types are not on the site), extract structures of DataSources, and views that extractors read
STRUCTURES="""BAPIRET1 BAPIRET2 BAPIRETURN BAPIRETURN1 RODPS_REPL_S_NODE RODPS_REPL_S_FIELD RODPS_REPL_S_TEXT RODPS_REPL_S_SEGMENT RODPS_REPL_S_DELTAMODE RODPS_REPL_S_INFO RODPS_REPL_S_SELECTION RODPS_REPL_S_PROJECTION RODPS_REPL_S_XDATA RODPS_S_CONTEXT
MC02M_0HDR MC02M_0ITM MC02M_0SCL MC03BF0 MC03BX0 MC03UM0 MC04P_0MAT MC04P_0ARB MC11VA0HDR MC11VA0ITM MC12VC0HDR MC12VC0ITM MC13VD0HDR MC13VD0ITM DTFIGL_4 DTFIAP_3 DTFIAR_3 ICCTRCSTA1 BIW_MARA_S BIW_MAKT_S BIW_MARC_S BIW_LFA1_S BIW_KNA1_S""".split()
VIEWS='BIW_CSKS BIW_CSKT BIW_LFA1T BIW_KNA1T'.split()
TABLES='ROOSOURCET ROOSFIELD ROOSGENDLM ROOSATTR RODELTAM RODELTAMT BWOM2_TIMEST BWOM_SETTINGS TMCEXACT TMCEXUPD RODSAPPL RODSAPPLT'.split()
path=lambda kind,n: f"{D}/{kind}/{n.lower().replace('/','#')}.html"
def get(kind,names):
    os.makedirs(f'{D}/{kind}',exist_ok=True)
    def one(n):
        p=path(kind,n)
        if os.path.exists(p): return
        for a in range(3):
            try:
                with urllib.request.urlopen(urllib.request.Request(f'https://www.sapdatasheet.org/abap/{kind}/{n.lower()}.html',headers={'User-Agent':'curl/8'}),timeout=40) as r: open(p,'wb').write(r.read()); time.sleep(.4); return
            except urllib.error.HTTPError as e:
                if e.code==404: return
                time.sleep(3)
            except Exception: time.sleep(3)
        print('failed',kind,n)
    with concurrent.futures.ThreadPoolExecutor(3) as ex: list(ex.map(one,names))
bare=lambda s: re.sub(r'<!--.*?-->','',s,flags=re.S)
clean=lambda s: re.sub(r'\s+',' ',html.unescape(re.sub('<[^>]*>','',bare(s)))).strip()
rows=lambda t: [re.findall(r'<td[^>]*>(.*?)</td>',r,re.S) for r in re.findall(r'<tr>(.*?)</tr>',bare(t),re.S)]
page=lambda kind,n: open(path(kind,n),encoding='utf8',errors='replace').read() if os.path.exists(path(kind,n)) else ''
def func(n):
    s=page('func',n); basic={clean(r[0]):[clean(c) for c in r[1:]] for r in rows(re.search(r'Basic Data(.*?)Parameters\s*</h5>',s,re.S)[1]) if len(r)>1}
    i=s.find('Parameters </h5>'); p,x=[],[]
    for r in rows(s[i:s.find('</table>',i)]):
        if len(r)<8 or not clean(r[1]): continue
        c=[clean(v) for v in r]
        if c[0]=='Exception': x.append([c[1],c[7]])
        else: p.append([{'Importing':'I','Exporting':'E','Tables':'T'}.get(c[0],c[0]),c[1],c[3].replace(' ',''),c[4],'X' if 'checked=' in r[5] else '',c[7]])
    m=re.search(r'(<input[^>]*>)\s*(?:<img[^>]*>)?\s*Remote-Enabled Module',s)
    return dict(text=basic['Function Module'][1],group=basic['Function Group'][0],groupText=basic['Function Group'][1],include=basic['INCLUDE Name'][0][-2:],remote=bool(m and 'checked' in m[1]),p=p,x=x)
def fields(n):
    s=page('tabl',n); i=s.find('Components </h5>')
    if i<0: return None
    out=[]
    for r in rows(s[i:s.find('</table>',i)]):
        if len(r)<9: continue
        c=[clean(v) for v in r]
        if not c[1] or c[1].startswith('.'): continue # an include; its fields follow
        out.append(dict(name=c[1],key='checked=' in r[2],elem=c[3],domain=c[4],type=c[5],len=int(c[6] or 0),dec=int(c[7] or 0),text=c[8],check=c[9].strip('* ') if len(c)>9 else ''))
    prop=lambda x: (lambda m: clean(m[1]) if m else '')(re.search(x+r'.*?</td>\s*<td[^>]*>(.*?)</td>',s,re.S))
    return dict(text=prop(r'Short Description\s*'),category=prop('Table Category'),delivery=prop('Delivery Class'),fields=out)
def view(n,T): # a database view: its fields take type and length from the tables behind it
    s=page('view',n); i=s.find('View Fields </h5>'); out=[]
    for r in rows(s[i:s.find('</table>',i)]):
        if len(r)<9: continue
        c=[clean(v) for v in r]; f=next((x for x in T.get(c[2],{'fields':[]})['fields'] if x['name']==c[3]),None)
        if not f: continue # a field that our table lacks
        out.append({**f,'name':c[1],'elem':c[6],'text':c[8]+'|'+c[2]+'-'+c[3]})
    return dict(text=(lambda m: clean(m[1]))(re.search(r'Short Description\s*</td>\s*<td[^>]*>(.*?)</td>',s,re.S)),fields=out)
if __name__=='__main__':
    get('func',FUNCTIONS); F={n:func(n) for n in FUNCTIONS}
    names=sorted({p[2].split('-')[0] for f in F.values() for p in f['p'] if p[2]}|set(STRUCTURES))
    get('tabl',names+TABLES); get('view',VIEWS); S={}
    here=os.path.dirname(os.path.abspath(__file__)); own=json.load(open(here+'/../dictionary/tables.json',encoding='utf8'))
    for n in names+VIEWS:
        t=view(n,own) if n in VIEWS else fields(n)
        if t and t['fields']: S[n]=dict(text=t['text'],f=['|'.join(map(str,(f['name'],f['elem'],f['domain'],f['type'],f['len'],f['dec'],f['text']))) for f in t['fields']])
    line=lambda d: '{\n'+',\n'.join(json.dumps(k)+':'+json.dumps(v,ensure_ascii=False,separators=(',',':')) for k,v in d.items())+'}'
    open(here+'/interfaces.json','w',encoding='utf8').write('{"functions":'+line(F)+',\n"structures":'+line(S)+'}\n')
    open(here+'/../dictionary/extractor-tables.json','w',encoding='utf8').write(line({n:fields(n) for n in TABLES})+'\n')
    print(len(F),'functions,',len(S),'structures,',len(TABLES),'tables. Not remote-enabled:',*[n for n,f in F.items() if not f['remote']])
    print('types without a structure:',*[n for n in names+VIEWS if n not in S])
