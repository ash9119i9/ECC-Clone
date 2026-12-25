// The quick test (thin) runs only the work of a few areas (simulation/history.js, build.js) and leaves this folder out. Here the new plants get their work and their answers all the same.
// Call it once with the list of areas before build(), and the function it returns after it. When the lists there name this area one day, nothing happens twice.
export function thinToo(AREAS) {
  const g = AREAS.find(a => a.name === 'group'), f = AREAS.find(a => a.name === 'finance'), done = {}; for (const k of ['history', 'derive']) { const own = g[k]; g[k] = (...a) => { if (done[k]) return; done[k] = true; return own(...a); }; }
  // Late areas go after finance, in the order of the list. Everything is only put into the queue here
  const own = f.history; f.history = h => { own(h); g.history({ ...h, rng: h.sys.rng.fork('area/group') }); };
  return (sys, c) => { if (!done.derive) sys.batch(() => g.derive(sys, c)); };
}
