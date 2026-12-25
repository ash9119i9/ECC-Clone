// The active exits and the data must agree: what an exit refuses is not in the tables. The limits come from the source of the exits.
import { build } from '../../landscape/abap/catalogue.js';
export function obeyed(sys, c, assert) {
  const { db } = sys, cat = build(sys.seed), of = (id, re) => re.exec(cat.byId[id].text)[1], none = (what, q, ...p) => assert.equal(db.query(`SELECT COUNT(*) n FROM ${q}`, ...p)[0].n, 0, `${what}: the data breaks the rule of an active exit`);
  none('purchase order without quotation number', `EKKO WHERE BSTYP='F' AND BSART='NB' AND ZZQREF='' AND EKGRP<>? AND EBELN IN (SELECT EBELN FROM EKPO WHERE LOEKZ='' GROUP BY EBELN HAVING SUM(NETWR)>?)`, of('ZXM06U43', /ekgrp = '(\d+)'/), +of('ZXM06U43', /l_sum > (\d+)/));
  const jd = f => `julianday(substr(${f},1,4)||'-'||substr(${f},5,2)||'-'||substr(${f},7,2))`; none('goods movement posted too far back', `MKPF WHERE USNAM<>? AND ${jd('CPUDT')}-${jd('BUDAT')}>?`, of('ZXMBCU02', /sy-uname <> '(\w+)'/), +of('ZXMBCU02', /l_days > (\d+)/));
  none('issue from the consumables store without a receiver', `MSEG WHERE BWART='201' AND LGORT='0003' AND WEMPF=''`);
  none('freight cost without site', `BSEG WHERE HKONT='0000474000' AND ZZSITE=''`);
  if (db.count('ZSD_DEALER')) none('order of a dealer of class X', `VBAK v JOIN ZSD_DEALER z ON z.KUNNR=v.KUNNR WHERE z.CLASS='X'`);
  none('goods issue without a lorry number', `LIKP WHERE VSTEL LIKE '10%' AND WADAT_IST>'0' AND ZZVEHNO=''`);
  none('bill of company code 2000 outside its own numbers', `VBRK v WHERE v.BUKRS='2000' AND NOT EXISTS (SELECT 1 FROM NRIV n WHERE n.OBJECT='RV_BELEG' AND n.NRRANGENR='Z7' AND v.VBELN BETWEEN n.FROMNUMBER AND n.TONUMBER)`);
  none('order by EDI without a plant', `VBAP p JOIN VBAK k ON k.VBELN=p.VBELN WHERE k.BSARK='EDI' AND p.WERKS=''`);
  if (db.count('ZSD_LR_DETAILS')) none('lorry receipt with another freight than the shipment costs', `ZSD_LR_DETAILS z JOIN (SELECT VBELN, SUM(NETWR) s FROM VFSI GROUP BY VBELN) f ON f.VBELN=z.VBELN WHERE ABS(z.FREIGHT-f.s)>1`);
  if (db.count('ZMM_APPR_MATRIX') && db.count('EKPO') > 5000) assert.ok(db.count('ZMM_PRICE_LOG') > 0, 'the price log is empty, though its BAdI is active');
  if (db.count('ZFI_USER_LIMIT')) none('posting above the limit of the user', `BSEG b JOIN BKPF k ON k.BUKRS=b.BUKRS AND k.BELNR=b.BELNR AND k.GJAHR=b.GJAHR JOIN ZFI_USER_LIMIT u ON u.BNAME=k.USNAM AND u.BUKRS=k.BUKRS WHERE b.HKONT=? AND b.DMBTR>u."LIMIT"`, of('ZRGGBR00', /'(0000\d+)'/));
}
// The technical records must agree too: message numbers with time, dumps with sources, objects with transports, calls with documents.
export function agreed(sys, c, assert) {
  const { db } = sys, cat = build(sys.seed), n = (q, ...p) => db.query(`SELECT COUNT(*) n FROM ${q}`, ...p)[0].n, calls = new Map(); for (const [k, x] of sys.usage) { const name = k.split('|')[1]; calls.set(name, (calls.get(name) ?? 0) + x); }
  assert.equal(db.query('SELECT CREDAT||CRETIM t FROM EDIDC ORDER BY DOCNUM').filter((x, i, l) => i && l[i - 1].t > x.t).length, 0, 'message numbers do not follow the time');
  for (const x of db.query('SELECT FLIST f FROM SNAP')) { const [, prog, line] = /AP\d{3}(\S+?)AI\d{3}\S+?AL\d{3}(\d+)$/.exec(x.f), src = sys.sources.get(prog); assert.ok(!src || +line <= src.split('\n').length, `a dump of ${prog} names line ${line}`); }
  assert.equal(n("TADIR t WHERE DEVCLASS<>'$TMP' AND SRCSYSTEM='DEV' AND NOT EXISTS (SELECT 1 FROM E071 e WHERE trim(substr(e.OBJ_NAME,1,40))=t.OBJ_NAME)"), 0, 'own objects without a transport');
  assert.equal(n("TBTCP p WHERE VARIANT<>'' AND NOT EXISTS (SELECT 1 FROM VARID v WHERE v.REPORT=p.PROGNAME AND v.VARIANT=p.VARIANT)"), 0, 'job steps with a variant that does not exist');
  assert.equal(n("TRDIR WHERE (NAME GLOB '[ZY]*' OR NAME GLOB 'SAPLZ*' OR NAME GLOB 'LZ*')", ) - db.query("SELECT NAME n FROM TRDIR WHERE NAME GLOB '[ZY]*' OR NAME GLOB 'SAPLZ*' OR NAME GLOB 'LZ*'").filter(x => sys.sources.has(x.n)).length, 0, 'own programs without a source');
  // A second print (VL71) may come later, the first one may not
  assert.equal(n("(SELECT a.OBJKY o, MIN(a.DATVR) d FROM NAST a WHERE a.KAPPL='V2' AND a.DATVR>'00000000' GROUP BY 1) x WHERE x.d>(SELECT l.WADAT_IST FROM LIKP l WHERE l.MANDT='800' AND l.VBELN=x.o AND l.WADAT_IST>'00000000')"), 0, 'delivery notes printed after the goods left');
  for (const [called, by] of [['Z_SD_LIMIT_CHECK', 'MV45AFZZ'], ['Z_SD_DISCOUNT_GET', 'MV45AFZZ'], ['Z_PP_SCRAP_PCT', 'ZXCOFU15']]) { const o = cat.objects.find(x => x.name === by); assert.ok((calls.get(called) ?? 0) >= (calls.get(o.exit) ?? 0), `${called} ran ${calls.get(called)} times, ${o.exit} ${calls.get(o.exit)} times`); }
  for (const t of db.query("SELECT t.PGNAM p, COUNT(*) n FROM TNAPR t JOIN NAST a ON a.KAPPL=t.KAPPL AND a.KSCHL=t.KSCHL AND a.NACHA=t.NACHA AND a.VSTAT='1' AND a.DATVR>=? GROUP BY 1", c.start)) assert.ok((calls.get(t.p) ?? 0) >= t.n * .98, `${t.p} printed ${t.n} documents and ran ${calls.get(t.p)} times`);
}
