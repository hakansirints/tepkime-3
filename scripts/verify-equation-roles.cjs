// Scientific accuracy of equations and roles (chemistry teacher review, 2026-11-29):
//  1. A free ion is never labelled solid; a soluble solid salt dissolves into (suda) ions.
//  2. Neutralisation: H₃O⁺ + OH⁻ → 2H₂O, Na⁺/Cl⁻ spectators, H⁺ explained as shorthand.
//  3. Catalysts (I⁻, Cu²⁺) are conserved species, not products; iodine colour is transient.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..'), context = { console };
context.window = context; vm.createContext(context);
for (const file of ['data.js', 'stoichiometry.js']) vm.runInContext(fs.readFileSync(path.join(root, 'js', file), 'utf8'), context, { filename: file });
const D = context.MebiData, S = context.MebiStoichiometry;

(async () => {
  const PM = await import(pathToFileURL(path.join(root, 'js', 'particle-models.js')).href);
  const ids = D.REAGENTS.map(r => r.id);
  let checked = 0;

  // 1. No ion with a solid label anywhere in reaction texts.
  const ionSolid = /[⁺⁻]\s*\(k\)/;
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const rx = D.getReaction(ids[i], ids[j]);
    if (!rx) continue;
    for (const field of ['eq', 'netIonic', 'products', 'mainProductSymbol', 'spectators']) {
      if (rx[field]) assert(!ionSolid.test(rx[field]), `${ids[i]}|${ids[j]} ${field}: ion labelled solid → ${rx[field]}`);
    }
    checked++;
  }

  // 1b. Particle model: every charged species is aqueous after a soluble solid dissolves.
  const amounts = [{ moles: 0.005 }, { moles: 0.0119 }];
  for (const pair of [['HCl', 'NaHCO3'], ['NaHCO3', 'NaOH'], ['HCl', 'Na2CO3'], ['NaHCO3', 'Pb(NO3)2'], ['CaCl2', 'Na2CO3']]) {
    const m = PM.buildModel(pair[0], pair[1], amounts, null);
    for (const p of [...m.dissolved, ...m.products]) {
      if (PM.CHARGES[p.kind]) assert.equal(p.phase, 'aqueous', `${pair.join('+')}: ${p.kind} must be (suda)`);
    }
    const dissolving = m.dissolved.filter(p => p.dissolving);
    assert(dissolving.length > 0, `${pair.join('+')}: soluble salt must show a dissolution step`);
    for (const p of dissolving) assert.equal(m.initial[p.parent].phase, 'solid', `${pair.join('+')}: dissolution starts from the solid salt`);
  }

  // 1c. HCl + Na₂CO₃: the particle model follows the pouring order (two protonation steps).
  const carb = [{ moles: 0.005 }, { moles: 1 / 105.99 }];
  const count = (m, kind) => m.products.filter(p => p.kind === kind).length;
  const withEngine = fn => { globalThis.MebiStoichiometry = S; try { return fn(); } finally { delete globalThis.MebiStoichiometry; } };
  for (const engine of [false, true]) {
    const build = (a, b) => engine ? withEngine(() => PM.buildModel(a, b, a === 'HCl' ? carb : [carb[1], carb[0]], null)) : PM.buildModel(a, b, a === 'HCl' ? carb : [carb[1], carb[0]], null);
    const into = build('HCl', 'Na2CO3'), onto = build('Na2CO3', 'HCl'), tag = engine ? 'stoichiometry' : 'fallback';
    assert.equal(into.recipe.step, 'net', tag + ': powder into acid → CO₂');
    assert(count(into, 'CO2') > 0 && count(into, 'HCO3') === 0, tag + ': powder into acid shows CO₂, no HCO₃⁻');
    assert.equal(onto.recipe.step, 'toHCO3', tag + ': acid onto powder → HCO₃⁻');
    assert(count(onto, 'HCO3') > count(onto, 'CO2') && count(onto, 'CO2') > 0, tag + ': acid onto powder shows mostly HCO₃⁻ and a little CO₂');
    assert.match(PM.ionicEquation(onto).equation, /HCO₃⁻\(suda\)/);
    assert.match(PM.ionicEquation(onto).stepNote, /CO₂\(g\)/);
    assert.match(PM.ionicEquation(into).stepNote, /HCO₃⁻\(suda\)/);
  }

  // 2. Neutralisation.
  const n = D.getReaction('HCl', 'NaOH');
  assert.equal(n.netIonic, 'H₃O⁺(suda) + OH⁻(suda) → 2H₂O(s)');
  assert(!/su ve tuz oluştur/.test(n.pedagogicalNote), 'net ionic does not form a salt');
  assert(/seyirci/.test(n.pedagogicalNote) && /Na⁺/.test(n.pedagogicalNote) && /Cl⁻/.test(n.pedagogicalNote), 'Na⁺/Cl⁻ named as spectators');
  assert(/H⁺\(suda\).*kısa gösterim/.test(n.pedagogicalNote), 'H⁺ shorthand explained once');
  // 1c'. Sparingly soluble precipitates: the particle model takes the precipitated share from the lab's Ksp result.
  for (const [a, b, solid, limitingPer] of [['Pb(NO3)2', 'HCl', 'PbCl2', ['HCl', 2]], ['Pb(NO3)2', 'CaCl2', 'PbCl2', ['CaCl2', 1]], ['CaCl2', 'NaOH', 'Ca(OH)2', ['NaOH', 2]]]) {
    for (const [r1, r2] of [[a, b], [b, a]]) {
      const f = S.finalAmounts(r1, r2), mols = [f.start[r1] / 1000, f.start[r2] / 1000];
      const m = withEngine(() => PM.buildModel(r1, r2, mols.map(moles => ({ moles })), null));
      const units = m.units[r1 === limitingPer[0] ? 0 : 1], max = Math.min(Math.floor(units / limitingPer[1]), m.units[r1 === limitingPer[0] ? 1 : 0]);
      const share = f.ppt / Math.min(...Object.keys(f.start).map(id => f.start[id] / (id === limitingPer[0] ? limitingPer[1] : 1)));
      const n = count(m, solid);
      assert(Math.abs(n - share * max) <= 0.5 + 1e-9, `${r1}+${r2}: ${n} ${solid} particles vs Ksp share ${share.toFixed(3)} × ${max}`);
    }
  }
  // 1d. Excess NH₃ poured into Cu²⁺/Ag⁺: the hydroxide/oxide forms first and dissolves; never in the final state.
  for (const [metal, solid, complex] of [['Cu(NO3)2', 'Cu(OH)2', 'CuNH3'], ['AgNO3', 'Ag2O', 'AgNH3']]) {
    const m = PM.buildModel(metal, 'NH3', [{ moles: .005 }, { moles: .025 }], 'excess');
    const kinds = list => [...new Set(list.map(p => p.kind))].sort().join(',');
    assert.equal(kinds(m.intermediates), [solid, 'NH4'].sort().join(','), `${metal}: intermediates ${kinds(m.intermediates)}`);
    assert(m.products.every(p => p.kind === complex || p.kind === 'H2O') && m.products.some(p => p.kind === complex), `${metal}: final products ${kinds(m.products)}`);
    assert(!m.spectators.some(p => p.kind === 'Cu' || p.kind === 'Ag'), `${metal}: no free metal ion left`);
    const note = PM.ionicEquation(m);
    assert(/^Başlangıçta .* bir çökelti oluşabilir\. Amonyak yeterince fazla olduğunda çökelti çözünür/.test(note.stepNote), `${metal}: teacher's explanation`);
    assert(note.steps.length === 2 && note.steps[0].includes('→ ' + PM.symbol(solid) + '(k)') && note.steps[1].startsWith(PM.symbol(solid) + '(k)'), `${metal}: two steps through the precipitate`);
    assert.deepEqual(PM.transientStepsOf(PM.symbol(complex)).steps, note.steps, `${metal}: the log shows the same steps`);
    // Each step on its own, then their sum against the net equation: atoms and charge.
    const net = {}, side = list => { const r = { charge: 0 }; for (const [kind, n] of list) { r.charge += n * (PM.CHARGES[kind] || 0); for (const x of PM.template(kind).atoms) r[x.element] = (r[x.element] || 0) + n; } return r; };
    m.recipe.transient.forEach((s, i) => {
      assert.deepEqual(side(Object.entries(s.consume)), side(s.produce), `${metal}: step ${i + 1} conserves atoms and charge`);
      for (const [k, n] of Object.entries(s.consume)) net[k] = (net[k] || 0) - n;
      for (const [k, n] of s.produce) net[k] = (net[k] || 0) + n;
    });
    const want = {}; for (const [k, n] of Object.entries(m.recipe.consume)) want[k] = -n; for (const [k, n] of m.recipe.produce) want[k] = n;
    const times = net[complex] / want[complex], left = Object.keys(net).filter(k => net[k]);
    assert(left.length === Object.keys(want).length && left.every(k => net[k] === times * want[k]), `${metal}: the steps add up to the net equation ${JSON.stringify(net)}`);
    const reverse = PM.buildModel('NH3', metal, [{ moles: .025 }, { moles: .005 }], 'excess');
    assert.equal(PM.ionicEquation(reverse).steps.length, 0, `${metal}: no steps when poured into NH₃`);
    assert.equal(reverse.intermediates.length, 0, `${metal}: metal poured into NH₃ has no transient precipitate`);
    assert.equal(PM.buildModel(metal, 'NH3', [{ moles: .005 }, { moles: .005 }], 'limited').intermediates.length, 0, `${metal}: limited NH₃ keeps its own precipitate`);
  }
  // 1e. Equilibrium arrow: the 3D net ionic equation uses ⇌ exactly where the reaction card does.
  for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
    const rx = D.getReaction(ids[i], ids[j]); if (!rx || !rx.netIonic) continue;
    const condition = D.reactionCondition ? D.reactionCondition(ids[i], ids[j]) : null;   // same condition as the card
    let m; try { m = PM.buildModel(ids[i], ids[j], amounts, condition); } catch { continue; }
    const eq = PM.ionicEquation(m); if (!eq) continue;
    assert.equal(eq.equation.includes('⇌'), rx.netIonic.includes('⇌'), `${ids[i]}+${ids[j]}: 3D arrow ${eq.equation} vs card ${rx.netIonic}`);
  }
  {
    const cu = PM.ionicEquation(PM.buildModel('Cu(NO3)2', 'NH3', [{ moles: .005 }, { moles: .025 }], 'excess'));
    assert(cu.equation.includes('⇌') && /Cu\(OH\)₂\(k\) \+ 2NH₄⁺\(suda\)/.test(cu.steps[0]), 'excess NH₃: net ⇌');
    assert(/→ Cu\(OH\)₂\(k\)/.test(cu.steps[0]) && /⇌ \[Cu/.test(cu.steps[1]), 'precipitation step →, dissolution step ⇌');
    assert(cu.steps[1].endsWith('[Cu(NH₃)₄]²⁺(suda) + 2H₂O(s)'), 'dissolution step gives the two waters back: ' + cu.steps[1]);
    assert(!PM.ionicEquation(PM.buildModel('Cu(NO3)2', 'NH3', [{ moles: .005 }, { moles: .005 }], 'limited')).equation.includes('⇌'), 'limited NH₃ precipitate keeps →');
  }
  // H₃O⁺ notation everywhere the particle model uses hydronium.
  for (const pair of [['HCl', 'NaHCO3'], ['HCl', 'NH3'], ['CaCO3', 'HCl'], ['H2O2', 'HCl'], ['AgNO3', 'H2O2'], ['HCl', 'Na2CO3']]) {
    const rx = D.getReaction(pair[0], pair[1]);
    assert(!/H⁺\(suda\)/.test(rx.netIonic), `${pair.join('+')} netIonic should use H₃O⁺: ${rx.netIonic}`);
  }
  const acidModel = PM.buildModel('HCl', 'NaOH', amounts, null);
  assert(acidModel.notes.some(t => /H₃O⁺.*H⁺\(suda\)/.test(t)), 'model notes explain H₃O⁺ ↔ H⁺');

  // 3. Catalysts and iodine.
  const ki = D.getReaction('H2O2', 'KI');
  assert(!/I₂/.test(ki.products) && !/I₂/.test(ki.mainProductSymbol), 'I₂ is not a final product');
  assert(/geçici/.test(ki.macroProductsText) && /geçici/.test(ki.pedagogicalNote), 'iodine colour presented as transient');
  assert(ki.colorTransient === true);
  const cu = D.getReaction('Cu(NO3)2', 'H2O2');
  assert(!/Cu\(NO₃\)₂|Cu²⁺/.test(cu.products), 'Cu²⁺ catalyst is not a product');
  for (const [a, b, kind] of [['H2O2', 'KI', 'I'], ['H2O2', 'Cu(NO3)2', 'Cu']]) {
    const m = PM.buildModel(a, b, amounts, null);
    assert.equal(m.recipe.catalyst, kind);
    assert(!m.products.some(p => p.kind === kind || p.kind === 'I2'), `${a}+${b}: catalyst/iodine not among model products`);
    assert(m.spectators.some(p => p.kind === kind), `${a}+${b}: catalyst conserved in solution`);
  }
  // Transient colour rises, then fades as H₂O₂ runs out.
  const t = S.createTracker({ r1: 'H2O2', r2: 'KI' });
  for (let i = 0; i <= 80; i++) t.step(.05, i / 80);
  let peak = 0;
  for (let k = 0; k < 400; k++) { const s = t.settle(10, 1); peak = Math.max(peak, s.colorStrength); }
  const end = t.snapshot();
  assert(peak > 0.05, `iodine colour should be visible at some point (peak ${peak})`);
  assert(end.colorStrength < peak * 0.25, `iodine colour must fade (end ${end.colorStrength}, peak ${peak})`);

  console.log(`verify-equation-roles: OK (${checked} reaction cards, colour peak ${peak.toFixed(3)} → ${end.colorStrength.toFixed(3)})`);
})().catch(err => { console.error(err); process.exit(1); });
