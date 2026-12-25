// Who does the work in a new plant that day: one of its people with this job, some more often than others. Nobody works while absent or after leaving.
let roster; import('../../setup/users.js').then(m => { roster = m.roster; }); // fetched on the side, see areas/sales/late.js: a plain import waits for itself forever
export function staff(h) {
  const { sys, rng, c } = h, hr = sys.master.hr, numbers = new Map(); for (const s of hr?.staff || []) if (s.user) numbers.set(s.user, s.pernr);
  const from = new Map([...roster(c)].map(p => [p.id, p.created])), here = (u, d) => !(from.get(u) > d) && !hr?.gone?.(u, d) && !(numbers.has(u) && hr?.isAway?.(numbers.get(u), d));
  // key: always the same person for the same key, for example the buyer of a supplier
  return (p, job, e, tcode, key) => {
    const all = p.users?.[job] || []; let list = all.filter(u => here(u, e.date)); if (!list.length) list = all.filter(u => !hr?.gone?.(u, e.date)); if (!list.length) list = all; const can = tcode ? list.filter(u => sys.allowed(u, tcode)) : list; if (can.length) list = can;
    return key !== undefined ? list[parseInt(key, 10) % list.length] : h.mostly(list);
  };
}
// Who fetched the goods: the store writes the name on nearly every slip. Without it, one hand that issues and counts looks like a theft (areas/chains/34-stock-loss.js)
export function receiver(sys, p, date, key) {
  const r = sys.rng.fork(`group/receiver/${p.werks}${date}${key}`), l = (sys.group.staff || []).filter(s => s.werks === p.werks && s.job !== 'warehouse' && s.from <= date); return l.length && r.chance(0.98) ? { WEMPF: r.pick(l).last.toUpperCase().slice(0, 12) } : {};
}
// The same units and round quantities as in the normal stores
export let WHOLE, round; import('../../simulation/demand.js').then(m => { ({ WHOLE, round } = m); });
