// Twelve years of leftovers: own tables, people who left, the old system, links that stand still, a closed plant.
import { custom } from '../../core/dictionary.js';
import { people, peopleWork } from './people.js';
import { oldPlant, oldPlantStock, leftovers } from './plant.js';
import { oldVendors, oldOpenItems, restOfMaster, misuse } from './masterdata.js';
import { landscape, after as queues } from './interfaces.js';
import { fill } from './tables.js';
import { workflow, workflowSettings } from './workflow.js';
import { texts } from './texts.js';
import { attachments, attachmentSettings } from './attachments.js';
import { operation, operationSettings } from './operation.js';
import { repository } from '../../landscape/repository.js';
import { everybody } from '../../simulation/usage.js';
import { derive, reconcile, verify } from './answers.js';

// SAP's tables this area fills or adds, next to the company's own.
const SAP = `USH02 USREFUS USGRP USGRPT USGRP_USER AGR_AGRS AGR_FLAGS SE16N_CD_KEY SE16N_CD_DATA EDIPORT EDIPOD EDPAR ARFCSSTATE TRFCQOUT APQI APQD TSP01 SNAP E070C E070CREATE E071K TLOCK VRSD PAT03 UVERS CWBNTCUST CWBNTHEAD CWBNTSTXT DD01L DD01T DD04L DD30L DD30T DD31S DD32S TVDIR TDDAT D020S D020T
  MODSAP MODATTR MODTEXT SXS_ATTR SXC_EXIT SXC_CLASS SXC_ATTR SXC_ATTRT SEOCLASS SEOCLASSDF SEOCLASSTX SEOCOMPO SEOMETAREL STXFADM STXFADMT T80D T100A T100U SWDSHEADER SWETYPECOU ENHHEADER ENHOBJ
  HRS1000 HRS1201 HRS1203 HRS1205 HRS1206 SWDSSTEPS SWDSTEXT TOJTB TOJTT T16FW HRUS_D2 SWWWIHEAD SWWLOGHIST SWW_CONTOB SWW_CONT SWW_WI2OBJ SWP_HEADER SWPSTEPLOG SWWORGTASK SWWUSERWI SWWWIDEADL SWWWIRET SWEINSTCOU SWELOG ADMI_RUN ADMI_FILES
  STXH STXL TTXOB TTXOT TTXID TTXIT TOA01 TOAAR TOADD TOADV TOASP TOAVE TOAOM CREP SRGBTBREL SRRELROLES IDOCREL SOOD SOFM SOC3 SOFFLOIO SOFFPHIO SOFFPHF DRAW DRAT DRAD DRAP DMS_DOC2LOIO DMS_PH_CD1 TDWA TDWAT TDWS TDWST TDWO TDWOT TDWP TDWD
  TOBC TOBCT TOBJT TACT TACTT TACTZ TBRG TBRGT USOBT USOBX USOBX_C USR40 PRGN_CUST SSM_CUST USORG USVAR USVART AGR_1250 AGR_PROF AGR_HIER AGR_HIERT USR10 USR11 UST10S UST10C UST12 TSTCA TSTCP
  BALHDR BALDAT BALOBJ BALOBJT BALSUB BALSUBT BDCP2 TBDA1 TBDA2 TBDME TBD62 TMSCDOM TMSCSYS TCESYST TCETRAL TCERELE TCEDELI TCEVERS TPALOG TCDOB TCDOBT ARCH_OBJ
  DF14L DF14T TDEVCT TLIBG TLIBT TMDIR`.trim().split(/\s+/);
// Whoever is locked out by the end of validity does nothing any more. The reports of the months after that belong to somebody who runs them too.
function nobodyAfterwards(sys, c) {
  const until = new Map(sys.db.query("SELECT BNAME b, GLTGB d FROM USR02 WHERE GLTGB>'00000000' AND GLTGB<?", c.end).map(x => [x.b, x.d.slice(0, 6)])), late = [...sys.usage].filter(([k]) => { const [, , u, m] = k.split('|'); return m > (until.get(u) ?? '999999'); });
  for (const [k, n] of late) { const [kind, name, , m, caller] = k.split('|'), other = [...sys.usage.keys()].map(x => x.split('|')).find(x => x[0] === kind && x[1] === name && m <= (until.get(x[2]) ?? '999999')); sys.usage.delete(k); if (other) sys.use(kind, name, other[2], m + '01', n, caller); }
}

export default {
  master(sys, c) { sys.legacy = { truth: [] }; const old = new Set(sys.db.query('SELECT AGR_NAME a FROM AGR_DEFINE').map(x => x.a)); people(sys, c); sys.legacy.roles = new Set(sys.db.query('SELECT AGR_NAME a FROM AGR_DEFINE').map(x => x.a).filter(a => !old.has(a))); oldPlant(sys, c); oldVendors(sys, c); },
  opening(sys, c) { oldPlantStock(sys, c); oldOpenItems(sys, c); },
  landscape(sys, c) { landscape(sys, c); workflowSettings(sys, c); attachmentSettings(sys, c); operationSettings(sys, c); },
  after(sys, c) { restOfMaster(sys, c); leftovers(sys, c); misuse(sys); peopleWork(sys, c); fill(sys, c); queues(sys, c); workflow(sys, c); texts(sys, c); attachments(sys, c); operation(sys, c); everybody(sys, c); nobodyAfterwards(sys, c); repository(sys, c); },
  // A quick test without the custom code has no answers from this area.
  derive(sys, c) { if (sys.legacy.rows) derive(sys, c); },
  reconcile, verify, tables: [...SAP, ...Object.keys(custom.tables)],
};
