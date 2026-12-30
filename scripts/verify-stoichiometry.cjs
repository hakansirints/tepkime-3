// Instantaneous stoichiometry engine: amounts, order dependence, equilibria.
// When amount/equilibrium rules change, update js/stoichiometry.js and these numbers together.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'), context = { console };
context.window = context; vm.createContext(context);
for (const file of ['data.js', 'stoichiometry.js']) vm.runInContext(fs.readFileSync(path.join(root, 'js', file), 'utf8'), context, { filename: file });
const S = context.MebiStoichiometry, D = context.MebiData;
const near = (a, b, tol, msg) => assert(Math.abs(a - b) <= tol, `${msg}: ${a} ≠ ${b} ± ${tol}`);

// Pour slot 2 over 4 s, then let everything mix, react and settle.
function run(r1, r2, condition, seconds = 40) {
  const t = S.createTracker({ r1, r2, condition });
  for (let i = 0; i <= 80; i++) t.step(.05, i / 80);
  t.settle(seconds, 1);
  return t;
}

// Every ordered pair: no negative amounts, no more consumed than supplied, finite output.
let pairs = 0;
for (const a of D.REAGENTS) for (const b of D.REAGENTS) {
  if (a === b) continue;
  const t = S.createTracker({ r1: a.id, r2: b.id });
  for (let i = 0; i <= 60; i++) {
    const snap = t.step(.05, i / 40);
    for (const [id, v] of Object.entries(snap.free)) assert(v >= -1e-9 && Number.isFinite(v), `${a.id}/${b.id} ${id} ${v}`);
    assert(Number.isFinite(snap.extent) && snap.extent >= -1e-9);
    if (snap.gas) assert(snap.gas.vented <= snap.gas.produced + 1e-9);
    if (snap.ppt) assert(snap.ppt.settled <= snap.ppt.visible + 1e-9 && snap.ppt.visible <= snap.ppt.formed + 1e-9);
  }
  const st = t.state();
  for (const [id, used] of Object.entries(st.consumed)) {
    const supplied = (id === a.id || id === b.id) ? D.initialAmount(id).moles * 1000 : 0;
    assert(used <= supplied + 1e-6, `${a.id}/${b.id}: ${id} used ${used} > ${supplied}`);
  }
  // Presence follows the reaction card.
  const rx = D.getReaction(a.id, b.id), snap = t.snapshot();
  if (!rx || rx.typeCategory === 'none' || rx.obs.indexOf('gas') < 0) assert.equal(snap.gas, null, `${a.id}/${b.id} gas`);
  if (!rx || rx.typeCategory === 'none' || rx.obs.indexOf('precipitate') < 0) assert(!snap.ppt, `${a.id}/${b.id} ppt`);
  pairs++;
}

// HCl + NaHCO₃: HCl limits; 5 mmol CO₂; the 6.9 mmol excess dissolves silently; gas stops.
{
  const t = run('HCl', 'NaHCO3'), s = t.snapshot();
  near(s.gas.produced, 5, .02, 'HCl+NaHCO3 CO2');
  near(s.solid.inBeaker, 0, .01, 'excess NaHCO3 dissolves');
  near(s.free.NaHCO3, 11.903 - 5, .02, 'excess NaHCO3 stays in solution');
  assert.equal(s.limiting, 'HCl'); assert.equal(s.gas.active, false, 'gas ends when acid is used up');
}
// CaCO₃ + HCl: 2.5 mmol CO₂, 0.75 g CaCO₃ left on the floor.
{
  const s = run('CaCO3', 'HCl', null, 120).snapshot();
  near(s.gas.produced, 2.5, .02, 'CaCO3+HCl CO2');
  near(s.solid.inBeaker * 100.09 / 1000, .75, .01, 'CaCO3 left (g)');
}
// Order matters for Na₂CO₃: into acid → most H⁺ makes CO₂; acid onto it → mostly HCO₃⁻.
{
  const intoAcid = run('HCl', 'Na2CO3').snapshot().gas.produced;
  const ontoSolid = run('Na2CO3', 'HCl').snapshot().gas.produced;
  assert(intoAcid > 2, 'Na2CO3 into HCl releases CO2: ' + intoAcid);
  assert(ontoSolid < 1 && ontoSolid > 0, 'HCl onto Na2CO3 gives only a local, short fizz: ' + ontoSolid);
}
// Cu²⁺ + NaOH: OH⁻ limits → 2.5 mmol Cu(OH)₂, 2.5 mmol Cu²⁺ keeps the liquid blue.
{
  const s = run('Cu(NO3)2', 'NaOH').snapshot();
  near(s.ppt.formed, 2.5, .01, 'Cu(OH)2'); near(s.free['Cu(NO3)2'], 2.5, .01, 'Cu2+ left');
  assert(s.colorStrength > .15, 'blue supernatant'); assert(s.ppt.settled > s.ppt.formed * .5, 'precipitate settles');
}
// PbCl₂ is partly soluble (Ksp): some, not all, precipitates; CaCl₂ (2 Cl⁻) gives more.
{
  const hcl = run('Pb(NO3)2', 'HCl').snapshot().ppt.formed, cacl2 = run('Pb(NO3)2', 'CaCl2').snapshot().ppt.formed;
  assert(hcl > .3 && hcl < 2.5, 'PbCl2 from HCl partial: ' + hcl);
  assert(cacl2 > hcl && cacl2 < 5, 'PbCl2 from CaCl2 larger: ' + cacl2);
  near(S.kspExtent({ value: 1.7e-5, m: 1, a: 2 }, 5, 5, 100), hcl, .02, 'Ksp solver agrees');
}
// Ca(OH)₂ only partly precipitates; AgCl essentially completely.
{
  const ca = run('CaCl2', 'NaOH').snapshot().ppt.formed;
  assert(ca > 0 && ca < 2.5, 'Ca(OH)2 partial: ' + ca);
  near(run('AgNO3', 'HCl').snapshot().ppt.formed, 5, .01, 'AgCl complete');
}
// Virtual conditions: the default is always the real 50 mL × 0,10 M amounts; the other
// condition changes one solution's concentration (volumes stay 50 mL).
{
  for (const [a, b, def, alt] of [['Cu(NO3)2', 'NH3', 'limited', 'excess'], ['AgNO3', 'NH3', 'limited', 'excess'], ['Cu(NO3)2', 'HCl', 'dilute', 'concentrated']]) {
    const list = S.conditions(a, b);
    assert.deepEqual([...list.map(c => c.id)], [def, alt], a + '/' + b + ' conditions');
    assert.deepEqual([...Object.keys(list[0].molarity)], [], a + '/' + b + ' default uses 0,10 M');
    assert.equal(D.reactionCondition(a, b), def, a + '/' + b + ' default condition');
    assert.equal(D.getReaction(a, b).condition, def); assert.equal(D.REACTION_PAIRS[[a, b].sort().join('|')].condition, def);
    // Mass balance on the condition's own amounts, both pouring orders.
    for (const [x, y] of [[a, b], [b, a]]) for (const c of list) {
      const st = run(x, y, c.id).state();
      for (const [id, used] of Object.entries(st.consumed)) {
        const supplied = S.startMmol(D.getReagent(id), c);
        assert(used <= supplied + 1e-6, `${x}/${y} ${c.id}: ${id} used ${used} > ${supplied}`);
      }
    }
  }
  // Amounts follow the chosen condition; other pairs keep 0,10 M.
  assert(D.setReactionCondition('Cu(NO3)2', 'NH3', 'excess'));
  near(D.initialAmount('NH3', 'Cu(NO3)2').moles * 1000, 25, 1e-9, 'excess NH3 25 mmol');
  near(D.initialAmount('NH3', 'HCl').moles * 1000, 5, 1e-9, 'other pairs unchanged');
  near(D.initialAmount('NH3').moles * 1000, 5, 1e-9, 'no partner → default');
  assert.equal(D.getReaction('NH3', 'Cu(NO3)2').condition, 'excess');
  assert(D.setReactionCondition('Cu(NO3)2', 'NH3', null)); assert.equal(D.reactionCondition('Cu(NO3)2', 'NH3'), 'limited');
  assert.equal(D.setReactionCondition('Cu(NO3)2', 'NH3', 'card'), false, 'unknown condition rejected');
}
// Cu²⁺ + NH₃. Limited (1 : 1): Cu(OH)₂ only, Cu²⁺ left, no deep blue. Excess (0,50 M NH₃):
// the precipitate appears first while NH₃ is short and dissolves into [Cu(NH₃)₄]²⁺.
{
  const lim = run('Cu(NO3)2', 'NH3', 'limited').snapshot();
  near(lim.ppt.formed, 2.5, .01, 'Cu(OH)2 at 1:1'); near(lim.complex, 0, 1e-9, 'no complex at 1:1'); near(lim.free['Cu(NO3)2'], 2.5, .01, 'Cu2+ left');
  assert.deepEqual([...D.getReaction('Cu(NO3)2', 'NH3', 'limited').obs], ['precipitate', 'color'], 'the light-blue solid counts as a colour change, as with NaOH');
  const t = S.createTracker({ r1: 'Cu(NO3)2', r2: 'NH3', condition: 'excess' });
  let peak = 0;
  for (let i = 0; i <= 80; i++) peak = Math.max(peak, t.step(.05, i / 80).ppt.formed);
  const ex = t.settle(40, 1);
  assert(peak > 1, 'excess NH3: Cu(OH)2 forms first: ' + peak);
  near(ex.ppt.formed, 0, 1e-6, 'excess NH3: precipitate dissolves'); near(ex.complex, 5, .01, 'all Cu complexed');
  near(ex.free.NH3, 5, .01, '5 mmol NH3 left over'); assert(ex.colorStrength > .5, 'deep blue');
  assert.deepEqual([...D.getReaction('Cu(NO3)2', 'NH3', 'excess').obs].filter(k => k !== 'temp'), ['precipitate', 'color']);
  // Cu²⁺ poured into NH₃: early drops meet excess NH₃ → transient complex.
  const r = S.createTracker({ r1: 'NH3', r2: 'Cu(NO3)2', condition: 'limited' });
  for (let i = 0; i < 20; i++) r.step(.05, i * .002);
  r.settle(3, .04);
  assert(r.snapshot().complex > 0, 'first Cu drops into NH3 form the complex');
}
// The same solid has one colour in every experiment.
assert.equal(new Set([['NaOH'], ['NH3', 'limited'], ['NH3', 'excess']].map(([b, c]) => D.getReaction('Cu(NO3)2', b, c).precipColor)).size, 1, 'Cu(OH)2 has one colour');
// Ag⁺ + NH₃. Limited: all Ag⁺ as brown Ag₂O. Excess: Ag₂O first, then clear [Ag(NH₃)₂]⁺.
{
  const lim = run('AgNO3', 'NH3', 'limited').snapshot();
  near(lim.ppt.formed, 2.5, .01, 'Ag2O at 1:1');
  const t = S.createTracker({ r1: 'AgNO3', r2: 'NH3', condition: 'excess' });
  let peak = 0;
  for (let i = 0; i <= 80; i++) peak = Math.max(peak, t.step(.05, i / 80).ppt.formed);
  const ex = t.settle(40, 1);
  assert(peak > .5, 'excess NH3: Ag2O forms first: ' + peak);
  near(ex.ppt.formed, 0, 1e-6, 'Ag2O dissolves'); near(ex.complex, 5, .01, 'all Ag complexed'); near(ex.free.NH3, 15, .01, 'NH3 left');
  assert.deepEqual([...D.getReaction('AgNO3', 'NH3', 'limited').obs], ['precipitate', 'color']);
  assert.deepEqual([...D.getReaction('AgNO3', 'NH3', 'excess').obs], ['precipitate', 'color'], 'the brown solid that forms and dissolves counts as a colour change');
  assert.deepEqual([...D.colorWhere(D.getReaction('AgNO3', 'NH3', 'excess'))], ['precipitate']);
  assert.deepEqual([...D.colorWhere(D.getReaction('NH3', 'AgNO3', 'excess'))], [], 'no brown solid in the other order');
}
// Excess NH₃ answer key follows the pouring order: metal salt poured into the excess NH₃
// never meets a shortage of NH₃, so no transient precipitate forms.
{
  for (const [metal, want, cx] of [['Cu(NO3)2', ['color'], 5], ['AgNO3', ['none'], 5]]) {
    const t = S.createTracker({ r1: 'NH3', r2: metal, condition: 'excess' });
    let peak = 0;
    for (let i = 0; i <= 80; i++) { const sn = t.step(.05, i / 80); peak = Math.max(peak, sn.ppt ? sn.ppt.formed : 0); }
    const ex = t.settle(40, 1);
    near(peak, 0, 1e-9, metal + ' into excess NH3: no precipitate'); near(ex.complex, cx, .01, metal + ' fully complexed');
    const rx = D.getReaction('NH3', metal, 'excess');
    assert.deepEqual([...rx.obs].filter(k => k !== 'temp'), want, metal + ' reversed obs');
    assert.equal(rx.canonical, 'D — Kompleksleşme tepkimesi'); assert.deepEqual([...rx.typeCategories], ['complex']);
    assert.equal(rx.pourFirst, 'NH3');
    assert(/oluşmaz/.test(rx.pedagogicalNote) && !/\{/.test(rx.pedagogicalNote));
    const fwd = D.getReaction(metal, 'NH3', 'excess');
    assert(fwd.obs.includes('precipitate'), metal + ' forward keeps the transient precipitate');
    assert.deepEqual([...D.getReaction('NH3', metal, 'limited').obs].filter(k => k !== 'temp'), [...D.getReaction(metal, 'NH3', 'limited').obs].filter(k => k !== 'temp'), 'limited same in both orders');
  }
}
// Cu²⁺ + HCl. 0,10 M: no chlorido complex, no observation, no particle recipe. Concentrated: green shift.
{
  const dil = run('Cu(NO3)2', 'HCl', 'dilute').snapshot(), con = run('Cu(NO3)2', 'HCl', 'concentrated').snapshot();
  near(dil.complex, 0, 1e-9, 'no CuCl4 at 0,10 M'); near(con.complex, 3, .01, 'CuCl4 at 6 M HCl');
  assert(dil.colorStrength < con.colorStrength);
  const rxDil = D.getReaction('Cu(NO3)2', 'HCl', 'dilute');
  assert.equal(rxDil.typeCategory, 'none'); assert.deepEqual([...rxDil.obs], ['none']);
  assert.deepEqual([...D.getReaction('Cu(NO3)2', 'HCl', 'concentrated').obs], ['color']);
}
// Card texts take their amounts from the engine (no hand-written numbers).
{
  const ca = D.getReaction('CaCO3', 'HCl');
  assert(/7,5 mmol \(≈ 0,75 g\)/.test(ca.pedagogicalNote), 'CaCO3 left in text: ' + ca.pedagogicalNote);
  assert(/2,5 mmol CaCO₃/.test(ca.pedagogicalNote));
  // Ammine texts keep only the given starting amounts (teaching model, no exact split).
  assert(/5,0 mmol NH₃ vardır/.test(D.getReaction('Cu(NO3)2', 'NH3', 'limited').pedagogicalNote));
  assert(/25,0 mmol NH₃/.test(D.getReaction('Cu(NO3)2', 'NH3', 'excess').pedagogicalNote));
  for (const key of Object.keys(D.REACTION_PAIRS)) {
    const rx = D.REACTION_PAIRS[key];
    for (const f of ['pedagogicalNote', 'macroProductsText', 'scenarioNote']) assert(!/\{[a-zA-Z]+(:[^}]*)?\}/.test(rx[f] || ''), key + ' ' + f + ' placeholder left');
  }
}
// Slow reactions are time-compressed and labelled.
{
  const t = S.createTracker({ r1: 'H2O2', r2: 'KI' });
  for (let i = 0; i <= 80; i++) t.step(.05, i / 80);
  const s = t.snapshot();
  assert.equal(s.timeScale, 60); assert(s.extent < 1, 'H2O2 decomposition is slow: ' + s.extent);
  assert(s.gas.active, 'O2 keeps forming slowly');
  assert.equal(S.profile('AgNO3', 'HCl').timeScale, 8, 'settling compression is reported');
  assert.equal(S.profile('HCl', 'NaOH').timeScale, 1);
}
// H₂O₂ + OH⁻ ⇌ HO₂⁻ + H₂O: equilibrium, never full consumption; marked qualitative.
{
  const a = S.finalAmounts('H2O2', 'NaOH');
  assert.equal(a.qualitative, true, 'H2O2/NaOH is a qualitative equilibrium');
  assert(a.free.H2O2 > 0.5 && a.free.NaOH > 0.5, 'both reactants stay in solution: ' + JSON.stringify(a.free));
  near(a.consumed.H2O2, 3.75, 0.05, 'representative equilibrium share');
  const th = S.thermal('H2O2', 'NaOH');
  assert(Math.abs(th.delta) < 1, 'no noticeable temperature change: ' + th.delta);
  assert.equal(JSON.stringify(D.getReaction('H2O2', 'NaOH').obs), '["none"]');
  assert(/dengeye ulaşır/.test(D.getReaction('H2O2', 'NaOH').pedagogicalNote));
  assert.equal(S.finalAmounts('HCl', 'NaOH').qualitative, false);
}
// Ag⁺ + H₂O₂: metal formation is redox, not precipitation; slow and condition-dependent wording.
{
  const rx = D.getReaction('AgNO3', 'H2O2');
  assert.equal(JSON.stringify(rx.typeCategories), '["redox"]');
  assert(!/Çökelme/.test(rx.canonical), rx.canonical);
  assert(/indirgenebilir/.test(rx.pedagogicalNote) && !/çöktürür/.test(rx.pedagogicalNote));
  assert(!/↓/.test(rx.netIonic) && !/çökelti/.test(rx.products));
  assert(/Koşullara bağlı/.test(rx.macroProductsText) && /yavaş/.test(rx.macroProductsText));
  assert.equal(rx.solidLabel, 'Yeni katı oluşumu');
  assert(S.profile('AgNO3', 'H2O2').kinetics, 'slow, time-compressed');
}
// HCl–Na₂CO₃: one card per pouring order (products, order line, teacher's note).
{
  const intoAcid = D.getReaction('HCl', 'Na2CO3'), ontoSolid = D.getReaction('Na2CO3', 'HCl');
  assert(/bir kısmı çözeltide kalır/.test(intoAcid.products) && /CO₃²⁻/.test(intoAcid.products), intoAcid.products);
  assert(/^HCO₃⁻/.test(ontoSolid.products) && /az CO₂/.test(ontoSolid.products), ontoSolid.products);
  assert(/asidin içine/.test(intoAcid.orderText) && /üzerine/.test(ontoSolid.orderText));
  assert.equal(ontoSolid.pourFirst, 'Na2CO3'); assert(!intoAcid.pourFirst);
  assert(/hidrojen karbonat iyonuna dönüşür/.test(ontoSolid.orderNote) && /aktarım koşullarına bağlıdır/.test(intoAcid.pedagogicalNote));
  assert(/az CO₂/.test(ontoSolid.macroProductsText) && !/Toz asitle temas/.test(ontoSolid.macroProductsText));
  assert.equal(D.getReaction('Na2CO3', 'HCl'), ontoSolid, 'order card is cached');
}
// Ammine complexes: teaching model, no exact precipitate/complex amounts in the texts.
for (const [m, c] of [['Cu(NO3)2', 'limited'], ['Cu(NO3)2', 'excess'], ['AgNO3', 'limited'], ['AgNO3', 'excess']]) {
  for (const first of [m, 'NH3']) {
    const rx = D.getReaction(first, first === m ? 'NH3' : m, c);
    assert(/öğretim modeline aittir/.test(rx.pedagogicalNote), m + ' ' + c + ' ' + first);
    assert(!/\d mmol (kompleks|Ag₂O|Cu²⁺ çözeltide|NH₃ artar)/.test(rx.pedagogicalNote), 'exact amount left: ' + rx.pedagogicalNote);
  }
  assert.equal(S.finalAmounts(m, 'NH3', c).qualitative, true);
}
// Teacher report (29.12.2026): one notation on every screen, the short [Cu(NH₃)₄]²⁺.
for (const [a, b] of [['Cu(NO3)2', 'NH3'], ['NH3', 'Cu(NO3)2']]) assert(!/\(H₂O\)₂/.test(JSON.stringify(D.getReaction(a, b, 'excess'))), 'hydrated complex formula: ' + a + ' + ' + b);
// Ksp is two-way: dilution dissolves part of the precipitate; atoms stay balanced throughout.
for (const [a, b] of [['HCl', 'Pb(NO3)2'], ['CaCl2', 'NaOH'], ['Pb(NO3)2', 'KI']]) {
  const t = S.createTracker({ r1: a, r2: b }), p = t.profile, k = p.ppt.ksp;
  const balanced = () => {
    const s = t.state();
    for (const id of Object.keys(p.nu)) {
      near((s.free[id] || 0) + (s.consumed[id] || 0), id === a ? S.startMmol(D.getReagent(a)) : s.added2 - s.unmixed, 1e-6, a + '/' + b + ' ' + id + ' atoms');
      near(s.consumed[id] || 0, p.nu[id] * s.extent, 1e-6, a + '/' + b + ' ' + id + ' consumed');
    }
    near(s.pptFormed, p.ppt.coef * s.extent, 1e-6, a + '/' + b + ' precipitate');
  };
  for (let i = 0; i < 20; i++) { t.step(.05, (i + 1) / 20); balanced(); }
  t.settle(30, 1); balanced();
  const before = t.state().pptFormed;
  t.addWater(400); t.settle(30, 1); balanced();
  const after = t.state().pptFormed;
  assert(after < before - 1e-3, a + '/' + b + ' dilution dissolves precipitate: ' + before + ' → ' + after);
  const s = t.state(), V = 500, tot = id => (s.free[id] || 0) + (s.consumed[id] || 0);
  near(s.extent, S.kspExtent(k, tot(k.cation), tot(k.anion) * k.anionPer, V), 1e-6, a + '/' + b + ' Ksp equilibrium after dilution');
}
// No liquid → no reaction (dry solid on dry solid).
assert.equal(run('NaHCO3', 'Na2CO3').snapshot().extent, 0);

console.log(JSON.stringify({ passed: true, pairs, discrepancies: S.discrepancies().length }));
