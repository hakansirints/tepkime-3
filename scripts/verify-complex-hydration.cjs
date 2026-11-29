// Hydration and complex-ion geometry in the particle templates (permanent regression check):
//  - a hydration water turns its O end to a cation and an H end to an anion, without overlap;
//  - every NH₃ in a complex points its N at the metal, every axial water its O;
//  - [Ag(NH₃)₂]⁺ is linear; [Cu(NH₃)₄(H₂O)₂]²⁺ has 4 planar NH₃ at 90° and 2 axial waters;
//  - metal–N and metal–O coordination bonds are tagged so they can be drawn differently;
//  - the student is told that [Cu(NH₃)₄]²⁺ is the high-school abbreviation.
// The live scene repeats the hydration/donor checks frame by frame (verify-complex-hydration-browser.cjs).
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
(async () => {
  const root = path.resolve(__dirname, '..');
  const api = await import('data:text/javascript;base64,' + Buffer.from(fs.readFileSync(path.join(root, 'js/particle-models.js'), 'utf8')).toString('base64'));
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const unit = v => { const l = Math.hypot(...v); return v.map(n => n / l); }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const pos = (t, i) => t.atoms[i].position;
  const donorFaces = (t, metal, donor, hs, label) => hs.forEach(h => assert(dist(pos(t, h), pos(t, metal)) > dist(pos(t, donor), pos(t, metal)), label + ': H points at the metal'));

  // [Ag(NH₃)₂]⁺
  const ag = api.template('AgNH3'), agBonds = ag.bonds.filter(b => b[3]);
  assert.deepEqual(agBonds.map(b => b[3]), ['N', 'N'], 'Ag–N bonds not tagged');
  agBonds.forEach(([m, n]) => { assert.equal(ag.atoms[n].element, 'N'); donorFaces(ag, m, n, [n + 1, n + 2, n + 3], 'Ag–NH₃'); });
  const agAngle = dot(unit(pos(ag, agBonds[0][1])), unit(pos(ag, agBonds[1][1])));
  assert(agAngle < -0.999, 'Ag complex is not linear');

  // [Cu(NH₃)₄(H₂O)₂]²⁺
  const cu = api.template('CuNH3'), cuN = cu.bonds.filter(b => b[3] === 'N'), cuO = cu.bonds.filter(b => b[3] === 'O');
  assert.equal(cuN.length, 4, 'Cu–N bonds'); assert.equal(cuO.length, 2, 'Cu–O bonds');
  cuN.forEach(([m, n]) => { assert.equal(cu.atoms[n].element, 'N'); assert(Math.abs(pos(cu, n)[1]) < 1e-9, 'NH₃ out of the equatorial plane'); donorFaces(cu, m, n, [n + 1, n + 2, n + 3], 'Cu–NH₃'); });
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { const c = dot(unit(pos(cu, cuN[i][1])), unit(pos(cu, cuN[j][1]))); assert(Math.abs(c) < 1e-6 || c < -0.999, 'equatorial NH₃ not at 90°/180°'); }
  cuO.forEach(([m, o]) => { assert.equal(cu.atoms[o].element, 'O'); const u = unit(pos(cu, o)); assert(Math.abs(Math.abs(u[1]) - 1) < 1e-6, 'water not axial'); donorFaces(cu, m, o, [o + 1, o + 2], 'Cu–OH₂'); });
  assert.equal(api.symbol('CuNH3'), '[Cu(NH₃)₄]²⁺');
  const info = api.complexInfo('CuNH3');
  assert(info.full.includes('(H₂O)₂') && /kısaltma/i.test(info.abbreviation), 'abbreviation note missing');
  assert(/doğrusal/.test(api.complexInfo('AgNH3').geometry) && /eksenel/.test(info.geometry), 'geometry names missing');

  // Hydration waters.
  const dirs = [[.94, .34, 0], [-.94, .34, 0], [0, -.34, .94], [0, -.34, -.94], [0, 1, 0]];
  const ions = Object.keys(api.CHARGES).filter(k => api.CHARGES[k] && !['CuCl4', 'AgNH3', 'CuNH3'].includes(k));
  let checked = 0;
  for (const kind of ions) for (const d of dirs) {
    const w = api.hydrationWater(kind, d), ion = api.template(kind), [o, h1, h2] = w.map(p => Math.hypot(...p));
    if (api.CHARGES[kind] > 0) assert(o < Math.min(h1, h2), kind + ': water O does not face the cation');
    else assert(Math.min(h1, h2) < o, kind + ': water H does not face the anion');
    const water = api.template('H2O');
    w.forEach((p, i) => ion.atoms.forEach(a => assert(dist(p, a.position) >= (a.radius + water.atoms[i].radius) * .8, kind + ': hydration water overlaps the ion')));
    checked++;
  }
  // Template water geometry is untouched by the rotation.
  const w0 = api.hydrationWater('Na', [1, 0, 0]), t = api.template('H2O');
  assert(Math.abs(dist(w0[0], w0[1]) - dist(t.atoms[0].position, t.atoms[1].position)) < 1e-9);
  console.log(JSON.stringify({ passed: true, hydrationCases: checked, complexes: ['AgNH3', 'CuNH3'] }));
})().catch(e => { console.error(e); process.exitCode = 1; });
