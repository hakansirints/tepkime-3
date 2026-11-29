// Ionic solids are drawn as a representative lattice section, not as separate molecules.
// Permanent regression check (run with the other verify-*.cjs scripts after every change):
//  - each formula unit keeps its ions and the formula ratio;
//  - neighbouring ions touch, ions do not overlap, every ion touches an oppositely charged ion;
//  - the whole section is one connected piece and fits on the beaker floor;
//  - polyatomic ions (CO₃²⁻, OH⁻, HCO₃⁻) stay intact;
//  - the strip equation comes from the same particle model; conservation is unchanged.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
(async () => {
  const root = path.resolve(__dirname, '..');
  const api = await import('data:text/javascript;base64,' + Buffer.from(fs.readFileSync(path.join(root, 'js/particle-models.js'), 'utf8')).toString('base64'));
  const context = { window: {} }; vm.createContext(context);
  for (const file of ['data.js', 'stoichiometry.js', 'experiment.js']) vm.runInContext(fs.readFileSync(path.join(root, 'js', file), 'utf8'), context);
  const data = context.window.MebiData, exp = context.window.MebiExperiment;
  const build = (a, b) => api.buildModel(a, b, [exp.initialAmount(a, b), exp.initialAmount(b, a)], data.reactionCondition(a, b));
  const radius = name => Math.max(...api.template(name).atoms.map(a => Math.hypot(...a.position) + a.radius));
  const charge = name => name === 'O' ? -2 : api.CHARGES[name] || 0;
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const INNER_RADIUS = 2.47 * 1.1 / 6.68, PRODUCT_SCALE = 1.4;
  const kinds = ['NaHCO3', 'Na2CO3', 'CaCO3', 'AgCl', 'AgI', 'PbI2', 'PbCl2', 'PbCO3', 'Pb(OH)2', 'Ca(OH)2', 'Cu(OH)2', 'Ag2O', 'Ag2CO3', 'CuI', 'malachite'];
  const checked = [];
  for (const kind of kinds) {
    assert(api.isLattice(kind), kind + ' should be drawn as a lattice');
    const slices = api.ionSlices(kind), names = slices.map(s => s.name);
    for (const [maxHalf, scale] of [[.21, PRODUCT_SCALE], [.28, 1]]) for (let count = 1; count <= 24; count++) {
      const layout = api.lattice(kind, count, { maxHalf }), ions = [];
      assert.equal(layout.units.length, count, kind + ' unit count');
      layout.units.forEach((u, unit) => { assert.equal(u.ions.length, names.length, kind + ' ions per unit'); u.ions.forEach((site, j) => ions.push({ site, name: names[j], unit, r: radius(names[j]) })); });
      // Overlap and contact.
      const touching = ions.map(() => []);
      for (let i = 0; i < ions.length; i++) for (let j = i + 1; j < ions.length; j++) {
        const d = dist(ions[i].site, ions[j].site), sum = ions[i].r + ions[j].r;
        assert(d >= sum * .88, `${kind}×${count}: ${ions[i].name} and ${ions[j].name} overlap (${(d / sum).toFixed(2)})`);
        if (d <= sum * 1.1) { touching[i].push(j); touching[j].push(i); }
      }
      ions.forEach((ion, i) => assert(touching[i].some(j => Math.sign(charge(ions[j].name)) !== Math.sign(charge(ion.name))), `${kind}×${count}: ${ion.name} touches no counter-ion`));
      // One connected section, not floating formula units.
      const seen = new Set([0]), queue = [0];
      while (queue.length) for (const j of touching[queue.shift()]) if (!seen.has(j)) { seen.add(j); queue.push(j); }
      assert.equal(seen.size, ions.length, `${kind}×${count}: lattice falls apart into separate pieces`);
      // A formula unit's own ions are neighbours (so it can travel while the beaker pours).
      layout.units.forEach((u, unit) => { const own = ions.map((x, i) => i).filter(i => ions[i].unit === unit); const s = new Set([own[0]]), q = [own[0]]; while (q.length) for (const j of touching[q.shift()]) if (ions[j].unit === unit && !s.has(j)) { s.add(j); q.push(j); } assert.equal(s.size, own.length, `${kind}×${count}: formula unit ${unit} is split`); });
      // Rests on the floor and fits inside the beaker.
      assert(Math.abs(Math.min(...ions.map(x => x.site[1] - x.r))) < 1e-9, kind + ' does not rest on y=0');
      assert(layout.halfWidth * scale < INNER_RADIUS - .02, `${kind}×${count}: lattice wider than the beaker (${(layout.halfWidth * scale).toFixed(3)})`);
      // Polyatomic ions keep their internal geometry.
      const atoms = api.latticeAtoms(kind, layout, 0);
      slices.forEach((slice, j) => { const t = api.template(slice.name).atoms; for (let a = 0; a < t.length; a++) for (let b = a + 1; b < t.length; b++) assert(Math.abs(dist(atoms[slice.start + a], atoms[slice.start + b]) - dist(t[a].position, t[b].position)) < 1e-9, kind + ' breaks ' + slice.name); });
    }
    checked.push(kind);
  }
  // Formula ratios are what the student counts.
  assert.equal(api.formulaRatio('AgI'), 'Ag⁺ : I⁻ = 1 : 1');
  assert.equal(api.formulaRatio('PbI2'), 'Pb²⁺ : I⁻ = 1 : 2');
  assert.equal(api.formulaRatio('Ag2O'), 'Ag⁺ : O²⁻ = 2 : 1');
  assert.equal(api.formulaRatio('malachite'), 'Cu²⁺ : CO₃²⁻ : OH⁻ = 2 : 1 : 2');
  // The front section of the legend/model card shows whole formula units in the same ratio.
  for (const kind of kinds) {
    const section = api.latticeSection(kind), byIon = {};
    for (const p of section.points) byIon[p.ion] = (byIon[p.ion] || 0) + 1;
    const perUnit = {}; api.ionSlices(kind).forEach(s => { perUnit[s.name] = (perUnit[s.name] || 0) + s.length; });
    const units = Object.keys(perUnit).map(n => byIon[n] / perUnit[n]);
    assert(units.every(u => u === units[0] && Number.isInteger(u)), kind + ' section breaks a formula unit');
  }
  const agi = api.latticeSection('AgI').points; assert.equal(agi.length, 4); assert.equal(agi.filter(p => p.element === 'Ag').length, 2);
  // Real reaction models: solids stay balanced and the strip equation comes from the model.
  const ids = data.REAGENTS.map(r => r.id); let solids = 0;
  for (const a of ids) for (const b of ids) { if (a === b) continue; const m = build(a, b); assert(m.balanced); for (const p of m.products) if (p.phase === 'solid' && api.isLattice(p.kind)) solids++; }
  const precipitate = api.ionicEquation(build('KI', 'AgNO3'));
  assert.equal(precipitate.equation, 'Ag⁺(suda) + I⁻(suda) → AgI(katı)');
  assert.equal(precipitate.remain, 'K⁺ ve NO₃⁻ çözeltide kalır');
  assert.equal(api.ionicEquation(build('KI', 'Pb(NO3)2')).equation, 'Pb²⁺(suda) + 2I⁻(suda) → PbI₂(katı)');
  const catalysis = api.ionicEquation(build('H2O2', 'KI'));
  assert.equal(catalysis.catalyst, 'I⁻ katalizör olarak korunur'); assert(!catalysis.remain.includes('I⁻'), 'catalyst listed as a spectator');
  assert.equal(api.ionicEquation(build('HCl', 'KI')), null);
  assert(build('KI', 'AgNO3').notes.some(n => n.includes('ölçekli değildir')), 'not-to-scale note missing');
  console.log(JSON.stringify({ passed: true, kinds: checked.length, counts: '1-24', solidProductsChecked: solids }));
})().catch(e => { console.error(e); process.exitCode = 1; });
