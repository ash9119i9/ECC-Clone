// The files in setup/ import areas/index.js, and that one waits for this folder. A plain import would wait for itself forever,
// so these are fetched on the side. They are there long before a build starts.
export let creator, REGION, gstCheck, has;
import('../../setup/users.js').then(m => { creator = m.creator; }); import('../../setup/customizing.js').then(m => { REGION = m.REGION; }); import('../../setup/master.js').then(m => { gstCheck = m.gstCheck; }); import('../index.js').then(m => { has = m.has; });
