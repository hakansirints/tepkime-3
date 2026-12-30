/**
 * Tepkime Arenası — anlık stokiyometri motoru (stoichiometry.js)
 *
 * The single source for every amount-driven effect in the laboratory scene:
 * gas bubbles, precipitate, solution colour, dissolving or remaining solid,
 * and the time-compression label. Visual modules only read its snapshots.
 *
 * Model: beaker 1 holds all of slot 1; slot 2 enters with experiment.transfer.
 * Entering solution mixes with a short lag, soluble solids dissolve once liquid
 * is present, and reactions run on the mixed amounts every frame. Because the
 * state is integrated in time, the pouring order matters (e.g. Na₂CO₃ into
 * acid fizzes; acid onto Na₂CO₃ mostly stops at HCO₃⁻).
 *
 * Amounts are mmol, volumes mL, times seconds. Quantity and equilibrium rules
 * are expected to be revised: change them HERE (PROFILES / constants) and the
 * effects, together with scripts/verify-stoichiometry.cjs, follow.
 *
 * Presence of gas / precipitate / colour follows the reaction card (rx.obs) so
 * the scene never contradicts the observation answer key. Where the real
 * 1:1 chemistry disagrees with a card, the profile carries a `note` and the
 * effect shows the weakest observable version; `discrepancies()` lists them
 * for the planned amount/equilibrium review.
 */
(function (root) {
  'use strict';

  var TAU_MIX = 0.7;          // s, entering solution → mixed
  var TAU_DISSOLVE = 1.1;     // s, soluble solid grains in liquid
  var TAU_VENT = { 'mixing-zone': 0.8, 'solid-surface': 1.6, volume: 2.4, wall: 3.5 };
  var GAS_SOLUBILITY = { CO2: 30, O2: 1.3, Cl2: 60 };   // mmol/L before bubbles appear (22 °C, 1 atm)
  // Share of gas that escapes at once from locally supersaturated spots (grain
  // surfaces, the meeting zone) instead of first dissolving in the bulk.
  var LOCAL_ESCAPE = { 'mixing-zone': .5, 'solid-surface': .65, volume: 0, wall: 0 };
  var SETTLE = {               // real settling time constant (s) and on-screen compression
    curdy: { tau: 60, scale: 8 }, flake: { tau: 120, scale: 12 }, needle: { tau: 90, scale: 10 },
    gel: { tau: 240, scale: 16 }, milky: { tau: 300, scale: 20 }, dark: { tau: 90, scale: 10 },
    redox: { tau: 120, scale: 12 }, coating: { tau: 30, scale: 4 }
  };
  // Relative bed volume per mmol (loose gels occupy far more volume than curdy AgCl).
  var BED_VOLUME = { curdy: 1, flake: 0.9, needle: 1.1, gel: 2.6, milky: 0.8, dark: 0.7, redox: 1, coating: 0.4 };
  var BLUE = '#57a9dd';        // [Cu(H₂O)₆]²⁺ at 0,10 M (matches chemistry-visuals.js)
  var REF_CONC = 0.1;          // mol/L for reference colours
  var TRANSIENT_PEAK = 0.35;   // peak strength of a fading intermediate colour (soluk, geçici)

  function P(spec) { return spec; }
  // nu: mmol of each reactant consumed per unit extent. gas/ppt coef: per unit extent.
  var PROFILES = {
    'NaHCO3|Pb(NO3)2': P({ nu: { 'Pb(NO3)2': 1, NaHCO3: 2 }, gas: { species: 'CO2', coef: 1, source: 'solid-surface' },
      ppt: { species: 'PbCO₃', coef: 1, type: 'milky' }, note: 'Gazın büyük kısmı çözeltide kalır; seyrek kabarcık.' }),
    'HCl|NaHCO3': P({ nu: { HCl: 1, NaHCO3: 1 }, gas: { species: 'CO2', coef: 1, source: 'solid-surface' } }),
    'CaCl2|NaHCO3': P({ nu: { CaCl2: 1, NaHCO3: 2 }, gas: { species: 'CO2', coef: 1, source: 'wall' },
      ppt: { species: 'CaCO₃', coef: 1, type: 'milky' }, kinetics: { halfLife: 300, timeScale: 20 },
      note: 'Yavaş denge: bulanıklık ve kabarcık zamanla gelişir.' }),
    'NaHCO3|NaOH': P({ nu: { NaHCO3: 1, NaOH: 1 } }),
    'AgNO3|NaHCO3': P({ nu: { AgNO3: 2, NaHCO3: 2 }, gas: { species: 'CO2', coef: 1, source: 'solid-surface' },
      ppt: { species: 'Ag₂CO₃', coef: 1, type: 'milky' } }),
    'Cu(NO3)2|NaHCO3': P({ nu: { 'Cu(NO3)2': 2, NaHCO3: 4 }, gas: { species: 'CO2', coef: 3, source: 'solid-surface' },
      ppt: { species: 'Cu₂CO₃(OH)₂', coef: 1, type: 'gel' } }),
    'H2O2|KI': P({ nu: { H2O2: 1 }, catalyst: 'KI', gas: { species: 'O2', coef: 0.5, source: 'volume' },
      colorProduct: true, kinetics: { halfLife: 1200, timeScale: 60 },
      note: '0,05 M I⁻ ile yarılanma ≈ 20 dk (temsili). Isı yavaş açığa çıktığı için belirgin ısınma olmaz.' }),
    // The card is "no visible change" (typeCategory none), so this profile stays inactive:
    // no gas, no heat. Kept only to document the possible conversion and its rate.
    'H2O2|HCl': P({ nu: { H2O2: 1, HCl: 2 }, kinetics: { halfLife: 36000, timeScale: 60 },
      note: '0,10 M HCl ile Cl₂ oluşumu pratikte gözlenmez; kart belirgin değişim yok der.' }),
    // H₂O₂ is a very weak acid: H₂O₂ + OH⁻ ⇌ HO₂⁻ + H₂O reaches equilibrium (K = Ka/Kw ≈ 250 gives
    // ≈ %75 at 0,05 M each). The share is a representative, qualitative value: the cards show no
    // exact conversion amounts for this pair (finalAmounts marks it `qualitative`).
    'H2O2|NaOH': P({ nu: { H2O2: 1, NaOH: 1 }, equilibrium: { fraction: 0.75, qualitative: true },
      note: 'Denge tepkimesi: tam dönüşüm yok; çözeltide H₂O₂ ve HO₂⁻ birlikte bulunur. Nicel denge gösterilmez.' }),
    'AgNO3|H2O2': P({ nu: { H2O2: 1, AgNO3: 2 }, gas: { species: 'O2', coef: 1, source: 'wall' },
      ppt: { species: 'Ag', coef: 2, type: 'dark' }, kinetics: { halfLife: 3600, timeScale: 60 },
      note: 'Nötr ortamda çok yavaş.' }),
    'Cu(NO3)2|H2O2': P({ nu: { H2O2: 1 }, catalyst: 'Cu(NO3)2', gas: { species: 'O2', coef: 0.5, source: 'wall' },
      kinetics: { halfLife: 14400, timeScale: 60 }, note: 'Cu²⁺ katalizi bu derişimde çok yavaş.' }),
    'KI|Pb(NO3)2': P({ nu: { 'Pb(NO3)2': 1, KI: 2 }, ppt: { species: 'PbI₂', coef: 1, type: 'flake',
      ksp: { value: 9.8e-9, cation: 'Pb(NO3)2', anion: 'KI', anionPer: 1, m: 1, a: 2 } } }),
    'AgNO3|KI': P({ nu: { AgNO3: 1, KI: 1 }, ppt: { species: 'AgI', coef: 1, type: 'curdy' } }),
    'Cu(NO3)2|KI': P({ nu: { 'Cu(NO3)2': 2, KI: 4 }, ppt: { species: 'CuI', coef: 2, type: 'redox' }, colorProduct: true }),
    'HCl|Pb(NO3)2': P({ nu: { 'Pb(NO3)2': 1, HCl: 2 }, ppt: { species: 'PbCl₂', coef: 1, type: 'needle', delay: 1.5,
      ksp: { value: 1.7e-5, cation: 'Pb(NO3)2', anion: 'HCl', anionPer: 1, m: 1, a: 2 } } }),
    'CaCl2|Pb(NO3)2': P({ nu: { 'Pb(NO3)2': 1, CaCl2: 1 }, ppt: { species: 'PbCl₂', coef: 1, type: 'needle', delay: 1,
      ksp: { value: 1.7e-5, cation: 'Pb(NO3)2', anion: 'CaCl2', anionPer: 2, m: 1, a: 2 } } }),
    'NaOH|Pb(NO3)2': P({ nu: { 'Pb(NO3)2': 1, NaOH: 2 }, ppt: { species: 'Pb(OH)₂', coef: 1, type: 'gel' } }),
    'NH3|Pb(NO3)2': P({ nu: { 'Pb(NO3)2': 1, NH3: 2 }, ppt: { species: 'Pb(OH)₂', coef: 1, type: 'gel' } }),
    'Na2CO3|Pb(NO3)2': P({ nu: { 'Pb(NO3)2': 1, Na2CO3: 1 }, ppt: { species: 'PbCO₃', coef: 1, type: 'milky' } }),
    'CaCO3|HCl': P({ nu: { CaCO3: 1, HCl: 2 }, gas: { species: 'CO2', coef: 1, source: 'solid-surface' },
      kinetics: { halfLife: 20, timeScale: 2 }, surface: 'CaCO3' }),
    'AgNO3|CaCO3': P({ nu: { AgNO3: 2, CaCO3: 1 }, ppt: { species: 'Ag₂CO₃', coef: 1, type: 'coating' },
      kinetics: { halfLife: 600, timeScale: 20 }, surface: 'CaCO3' }),
    'CaCO3|Cu(NO3)2': P({ nu: { 'Cu(NO3)2': 2, CaCO3: 2 }, gas: { species: 'CO2', coef: 1, source: 'solid-surface' },
      ppt: { species: 'Cu₂CO₃(OH)₂', coef: 1, type: 'coating' }, kinetics: { halfLife: 600, timeScale: 20 }, surface: 'CaCO3' }),
    'HCl|NaOH': P({ nu: { HCl: 1, NaOH: 1 } }),
    'HCl|NH3': P({ nu: { HCl: 1, NH3: 1 } }),
    'AgNO3|HCl': P({ nu: { AgNO3: 1, HCl: 1 }, ppt: { species: 'AgCl', coef: 1, type: 'curdy' } }),
    'Cu(NO3)2|HCl': P({ nu: { 'Cu(NO3)2': 1, HCl: 4 }, colorProduct: true, special: 'chlorido',
      conditions: [
        { id: 'dilute', short: '0,10 M HCl', label: 'Seyreltik HCl · 50 mL × 0,10 M', molarity: {} },
        // Derişik HCl: karışımda [Cl⁻] ≈ 3 M; dengede Cu²⁺'nin yaklaşık %60'ı klorokompleks (öğretim modeli).
        { id: 'concentrated', short: 'Derişik HCl', label: 'Derişik HCl · 50 mL × 6,0 M (sanal)', molarity: { HCl: 6 }, complexFraction: 0.6 }] }),
    'HCl|Na2CO3': P({ nu: { HCl: 2, Na2CO3: 1 }, gas: { species: 'CO2', coef: 1, source: 'mixing-zone' }, special: 'carbonate',
      note: 'Na₂CO₃ fazla olduğunda H₃O⁺ önce HCO₃⁻ oluşturur; aktarım sırası gaz miktarını değiştirir.' }),
    'CaCl2|NaOH': P({ nu: { CaCl2: 1, NaOH: 2 }, ppt: { species: 'Ca(OH)₂', coef: 1, type: 'milky',
      ksp: { value: 5.5e-6, cation: 'CaCl2', anion: 'NaOH', anionPer: 1, m: 1, a: 2 } } }),
    'AgNO3|CaCl2': P({ nu: { AgNO3: 2, CaCl2: 1 }, ppt: { species: 'AgCl', coef: 2, type: 'curdy' } }),
    'CaCl2|Na2CO3': P({ nu: { CaCl2: 1, Na2CO3: 1 }, ppt: { species: 'CaCO₃', coef: 1, type: 'milky' } }),
    'AgNO3|NaOH': P({ nu: { AgNO3: 2, NaOH: 2 }, ppt: { species: 'Ag₂O', coef: 1, type: 'dark' } }),
    'Cu(NO3)2|NaOH': P({ nu: { 'Cu(NO3)2': 1, NaOH: 2 }, ppt: { species: 'Cu(OH)₂', coef: 1, type: 'gel' } }),
    // Ag⁺ : NH₃ kompleks için 1 : 2 gerekir (5 mmol Ag⁺ → en az 10 mmol NH₃).
    // Ammine pairs split precipitate/complex by sharp mole-ratio thresholds: a teaching model,
    // not a measured equilibrium, so the cards show no exact amounts (`qualitative`).
    'AgNO3|NH3': P({ nu: { AgNO3: 1, NH3: 2 }, special: 'ammineAg', qualitative: true, ppt: { species: 'Ag₂O', coef: 1, type: 'dark' },
      conditions: [
        { id: 'limited', short: 'Sınırlı NH₃', label: 'Sınırlı NH₃ · 50 mL × 0,10 M', molarity: {} },
        { id: 'excess', short: 'Fazla NH₃', label: 'Fazla NH₃ · 50 mL × 0,50 M (sanal)', molarity: { NH3: 0.5 } }] }),
    // Cu²⁺ : NH₃ kompleks için 1 : 4 gerekir (5 mmol Cu²⁺ → en az 20 mmol NH₃).
    'Cu(NO3)2|NH3': P({ nu: { 'Cu(NO3)2': 1, NH3: 4 }, colorProduct: true, special: 'ammineCu', qualitative: true, ppt: { species: 'Cu(OH)₂', coef: 1, type: 'gel' },
      conditions: [
        { id: 'limited', short: 'Sınırlı NH₃', label: 'Sınırlı NH₃ · 50 mL × 0,10 M', molarity: {} },
        { id: 'excess', short: 'Fazla NH₃', label: 'Fazla NH₃ · 50 mL × 0,50 M (sanal)', molarity: { NH3: 0.5 } }] }),
    'AgNO3|Na2CO3': P({ nu: { AgNO3: 2, Na2CO3: 1 }, ppt: { species: 'Ag₂CO₃', coef: 1, type: 'milky' } }),
    'Cu(NO3)2|Na2CO3': P({ nu: { 'Cu(NO3)2': 2, Na2CO3: 2 }, gas: { species: 'CO2', coef: 1, source: 'solid-surface' },
      ppt: { species: 'Cu₂CO₃(OH)₂', coef: 1, type: 'gel' }, note: '1:1 oranda CO₂ büyük ölçüde çözeltide kalır.' })
  };
  /* ---------- Isı modeli: tüm çiftler için tek model ----------
   * q = Σ ξ·ΔrH  +  n(çözünen katı)·ΔçözH  +  n(çözeltide kalan gaz)·ΔçözH(gaz)      (mmol × kJ/mol = J)
   * ΔT = −q / (m · c), m ≈ V · 1 g/mL, c = 4,18 J g⁻¹ °C⁻¹ (suyun özgül ısısı; m·c çözeltinin ısı kapasitesi). Kabın ısı kapasitesi ihmal edilir; çevreye ısı kaybı
   * yalnızca yavaş (kinetik) tepkimelerde Newton soğumasıyla (τ) hesaba katılır; bunlarda termometre
   * ulaşılan en uç değeri, hızlı süreçlerde ise tamamlanmış son değeri gösterir. ξ, gaz ve çözünen katı miktarları yukarıdaki
   * izleyiciden (createTracker) gelir; miktar/denge kuralları değişince sıcaklık da kendiliğinden değişir.
   * ΔrH: 25 °C standart oluşum entalpilerinden (NBS/CRC tabloları, sonsuz seyreltik sulu çözelti),
   * gaz ürünler gaz hâlinde; çözeltide kalan gaz için GAS_DISSOLVED_H düzeltmesi eklenir. */
  var HEAT = { cp: 4.18, // özgül ısı, J/(g·°C)
 lossTau: 900, observeSeconds: 90, pourSteps: 20, dt: 0.05 };
  var DISSOLUTION_H = { NaHCO3: 18.7, Na2CO3: -26.6 };           // kJ/mol, katı → suda (CaCO₃ çözünmez)
  var GAS_DISSOLVED_H = { CO2: -20.3, O2: -12.1, Cl2: -23.4 };   // kJ/mol, gaz → suda
  // kJ/mol per unit extent ξ of the profile (same stoichiometry as `nu`).
  var REACTION_H = {
    'NaHCO3|Pb(NO3)2': 7.3,       // Pb²⁺ + 2HCO₃⁻ → PbCO₃ + CO₂(g) + H₂O
    'HCl|NaHCO3': 12.7,           // H⁺ + HCO₃⁻ → CO₂(g) + H₂O
    'CaCl2|NaHCO3': 39.9,         // Ca²⁺ + 2HCO₃⁻ → CaCO₃ + CO₂(g) + H₂O
    'NaHCO3|NaOH': -40.9,         // HCO₃⁻ + OH⁻ → CO₃²⁻ + H₂O
    'AgNO3|NaHCO3': -12.3,        // 2Ag⁺ + 2HCO₃⁻ → Ag₂CO₃ + CO₂(g) + H₂O
    'Cu(NO3)2|NaHCO3': 120.7,     // 2Cu²⁺ + 4HCO₃⁻ → Cu₂CO₃(OH)₂ + 3CO₂(g) + H₂O
    'H2O2|KI': -94.6,             // H₂O₂ → H₂O + ½O₂(g)  (I⁻ katalizör)
    'H2O2|HCl': -46.0,            // H₂O₂ + 2H⁺ + 2Cl⁻ → Cl₂(g) + 2H₂O
    'H2O2|NaOH': -24.9,           // H₂O₂ + OH⁻ ⇌ HO₂⁻ + H₂O (applied to the equilibrium extent only)
    'AgNO3|H2O2': -20.0,          // 2Ag⁺ + H₂O₂ → 2Ag + O₂(g) + 2H⁺
    'Cu(NO3)2|H2O2': -94.6,       // H₂O₂ → H₂O + ½O₂(g)  (Cu²⁺ katalizör)
    'KI|Pb(NO3)2': -63.4,         // Pb²⁺ + 2I⁻ → PbI₂
    'AgNO3|KI': -112.2,           // Ag⁺ + I⁻ → AgI
    'Cu(NO3)2|KI': -21.8,         // 2Cu²⁺ + 4I⁻ → 2CuI + I₂
    'HCl|Pb(NO3)2': -23.3,        // Pb²⁺ + 2Cl⁻ → PbCl₂
    'CaCl2|Pb(NO3)2': -23.3,
    'NaOH|Pb(NO3)2': -54.2,       // Pb²⁺ + 2OH⁻ → Pb(OH)₂
    'NH3|Pb(NO3)2': -47.0,        // Pb²⁺ + 2NH₃ + 2H₂O → Pb(OH)₂ + 2NH₄⁺
    'Na2CO3|Pb(NO3)2': -20.3,     // Pb²⁺ + CO₃²⁻ → PbCO₃
    'CaCO3|HCl': -14.5,           // CaCO₃(k) + 2H⁺ → Ca²⁺ + CO₂(g) + H₂O
    'AgNO3|CaCO3': -52.2,         // 2Ag⁺ + CaCO₃(k) → Ag₂CO₃ + Ca²⁺
    'CaCO3|Cu(NO3)2': 40.9,       // 2Cu²⁺ + 2CaCO₃(k) + H₂O → Cu₂CO₃(OH)₂ + 2Ca²⁺ + CO₂(g)
    'HCl|NaOH': -55.8,            // H⁺ + OH⁻ → H₂O
    'HCl|NH3': -52.2,             // H⁺ + NH₃ → NH₄⁺
    'AgNO3|HCl': -65.4,           // Ag⁺ + Cl⁻ → AgCl
    'Cu(NO3)2|HCl': { complex: 0, ppt: 0 },   // [CuCl₄]²⁻ için güvenilir sulu veri yok: ihmal
    'HCl|Na2CO3': { toHCO3: -14.9, toCO2: 12.7 },
    'CaCl2|NaOH': 17.6,           // Ca²⁺ + 2OH⁻ → Ca(OH)₂ (ters çözünürlük: endotermik)
    'AgNO3|CaCl2': -130.8,        // 2Ag⁺ + 2Cl⁻ → 2AgCl
    'CaCl2|Na2CO3': 12.3,         // Ca²⁺ + CO₃²⁻ → CaCO₃
    'AgNO3|NaOH': -68.1,          // 2Ag⁺ + 2OH⁻ → Ag₂O + H₂O
    'Cu(NO3)2|NaOH': -54.6,       // Cu²⁺ + 2OH⁻ → Cu(OH)₂
    'AgNO3|NH3': { complex: -56.3, ppt: -60.9 },     // Ag⁺ + 2NH₃ → [Ag(NH₃)₂]⁺ ; 2Ag⁺ + 2NH₃ + H₂O → Ag₂O + 2NH₄⁺
    'Cu(NO3)2|NH3': { complex: -92.1, ppt: -47.4 },  // Cu²⁺ + 4NH₃ → [Cu(NH₃)₄]²⁺ ; Cu²⁺ + 2NH₃ + 2H₂O → Cu(OH)₂ + 2NH₄⁺
    'AgNO3|Na2CO3': -39.9,        // 2Ag⁺ + CO₃²⁻ → Ag₂CO₃
    'Cu(NO3)2|Na2CO3': 65.5       // 2Cu²⁺ + 2CO₃²⁻ + H₂O → Cu₂CO₃(OH)₂ + CO₂(g)
  };
  var PPT_DEFAULT_COLOR = { curdy: '#f8fafc', flake: '#f5c318', needle: '#ffffff', gel: '#e2e8f0', milky: '#ffffff',
    dark: '#3f2a1a', redox: '#ede6d6', coating: '#fef08a' };
  var STOICH_COLORS = { 'Cu(OH)2': '#4fa9e3', Ag2O: '#5b3a1e' };

  function data() { return root.MebiData; }
  function keyOf(a, b) { var p = [a, b].sort(); return p[0] + '|' + p[1]; }
  function reagent(id) { return data() && data().getReagent(id); }

  /* ---------- Tepkime koşulları (sanal) ----------
   * Only the pairs whose outcome depends on the amount ratio carry `conditions`. The FIRST
   * entry is the default and always equals the real starting amounts (50 mL × 0,10 M).
   * Other entries change one solution's concentration (volumes stay 50 mL, so the beakers
   * and the scene do not change). The card texts of each condition live in data.js
   * (REACTION_VARIANTS); the student picks the condition in the Deney step before pouring. */
  function conditionList(key) { var b = PROFILES[key]; return b && b.conditions || null; }
  function defaultCondition(key) { var list = conditionList(key); return list ? list[0].id : null; }
  function conditionSpec(key, id) {
    var list = conditionList(key); if (!list) return null;
    return list.filter(function (c) { return c.id === id; })[0] || list[0];
  }
  // Starting amount (mmol) of a reagent under a condition spec.
  function startMmol(r, spec) {
    var a = data().initialAmount(r);
    var M = !r.solid && spec && spec.molarity && spec.molarity[r.id];
    return M ? a.solutionMl * M : a.moles * 1000;
  }

  // Effective profile for a pair, merged with the reaction card of the same condition so
  // that presence always follows rx.obs and colours follow the card.
  // `raw` (teacher review): the physical model alone, NOT gated by the card's answer key (rx.obs).
  // Used by scripts/verify-animation-consistency.cjs to check the animation against the key.
  function profile(r1, r2, condition, raw) {
    var id1 = r1 && r1.id || r1, id2 = r2 && r2.id || r2;
    if (!id1 || !id2) return null;
    var key = keyOf(id1, id2), base = PROFILES[key] || { nu: {} };
    var spec = base.conditions ? conditionSpec(key, condition || (data() && data().reactionCondition ? data().reactionCondition(id1, id2) : null)) : null;
    var cond = spec ? spec.id : null;
    var rx = data() ? data().getReaction(id1, id2, cond) : null;
    var obs = raw ? ['gas', 'precipitate', 'color'] : rx && rx.typeCategory !== 'none' && rx.obs || [];
    var p = { key: key, rx: rx, nu: base.nu, catalyst: base.catalyst || null, special: base.special || null,
      surface: base.surface || null, kinetics: base.kinetics || null, equilibrium: base.equilibrium || null,
      qualitative: !!(base.qualitative || (base.equilibrium && base.equilibrium.qualitative)), note: base.note || '',
      conditions: base.conditions || null, condition: cond, conditionSpec: spec, active: raw ? !!PROFILES[key] : !!(rx && rx.typeCategory !== 'none') };
    p.gas = base.gas && obs.indexOf('gas') > -1 ? base.gas : null;
    if (base.ppt && obs.indexOf('precipitate') > -1) {
      p.ppt = Object.assign({}, base.ppt, { color: rx.precipColor || STOICH_COLORS[base.ppt.species.replace(/[₂]/g, '2')] || PPT_DEFAULT_COLOR[base.ppt.type] });
    }
    p.colorProduct = !!(base.colorProduct && obs.indexOf('color') > -1 && (rx.toColor || raw)) ? (rx.toColor || '#9a7b4f') : null;
    p.colorTransient = !!(p.colorProduct && rx.colorTransient);
    if (!p.active) { p.gas = null; p.ppt = null; p.colorProduct = null; }
    p.timeScale = Math.max(p.kinetics ? p.kinetics.timeScale : 1, p.ppt ? SETTLE[p.ppt.type].scale : 1);
    return p;
  }

  function conditions(r1, r2) {
    var id1 = r1 && r1.id || r1, id2 = r2 && r2.id || r2;
    return id1 && id2 ? conditionList(keyOf(id1, id2)) : null;
  }

  // Ksp: amount of M_m A_a that precipitates from the given ion amounts.
  function kspExtent(ksp, cationMmol, anionMmol, volumeMl) {
    var V = volumeMl / 1000; if (!(V > 0)) return 0;
    var cM = cationMmol / 1000 / V, cA = anionMmol / 1000 / V;
    var hi = Math.min(cM / ksp.m, cA / ksp.a), lo = 0;
    if (!(hi > 0)) return 0;
    var q = function (s) { return Math.pow(Math.max(0, cM - ksp.m * s), ksp.m) * Math.pow(Math.max(0, cA - ksp.a * s), ksp.a); };
    if (q(0) <= ksp.value) return 0;
    for (var i = 0; i < 60; i++) { var mid = (lo + hi) / 2; if (q(mid) > ksp.value) lo = mid; else hi = mid; }
    return lo * V * 1000;
  }

  function hexToRgb(hex) { var n = parseInt(String(hex).slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; }
  function rgbToHex(c) { return '#' + c.map(function (v) { var x = Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16); return x.length < 2 ? '0' + x : x; }).join(''); }
  // Beer–Lambert-like mixing: each species filters white light by colour^exponent.
  function mixColors(parts) {
    var c = [1, 1, 1];
    parts.forEach(function (p) { if (!(p.exp > 0)) return; var s = hexToRgb(p.color); for (var i = 0; i < 3; i++) c[i] *= Math.pow(Math.max(.02, s[i]), p.exp); });
    return { color: rgbToHex(c), strength: 1 - Math.min(c[0], c[1], c[2]) };
  }

  function createTracker(options) {
    var r1 = reagent(options.r1 && options.r1.id || options.r1), r2 = reagent(options.r2 && options.r2.id || options.r2);
    var p = profile(r1, r2, options.condition, options.raw);
    var D = data();
    var spec = p && p.conditionSpec;
    var n1 = r1 ? startMmol(r1, spec) : 0, n2 = r2 ? startMmol(r2, spec) : 0;
    var s = { time: 0, transfer: 0, added2: 0, unmixed: 0, free: {}, solid: {}, extent: 0, consumed: {},
      gasProduced: 0, gasDissolved: 0, gasPending: 0, gasVented: 0, ventRate: 0,
      pptFormed: 0, pptVisible: 0, pptSettled: 0, complex: 0, localPlume: 0, history: [] };
    function addTo(map, id, v) { map[id] = (map[id] || 0) + v; }
    if (r1) { if (r1.solid) addTo(s.solid, r1.id, n1); else addTo(s.free, r1.id, n1); }
    var liquidMl = function () { return (r1 && !r1.solid ? 50 : 0) + (r2 && !r2.solid ? 50 * s.transfer : 0) + (s.waterMl || 0); };
    function soluble(id) { return id !== 'CaCO3'; }
    function avail(id) { return (s.free[id] || 0) + (p && p.surface === id ? (s.solid[id] || 0) : 0); }
    function take(id, v) {
      var f = Math.min(s.free[id] || 0, v); s.free[id] = (s.free[id] || 0) - f; v -= f;
      if (v > 0) s.solid[id] = Math.max(0, (s.solid[id] || 0) - v);
      addTo(s.consumed, id, f + Math.max(0, v));
    }
    function reactants() { return Object.keys(p.nu).filter(function (id) { return id !== p.catalyst; }); }

    function react(dt, local) {
      if (!p || !p.active || !(liquidMl() > 0)) return 0;
      var ids = reactants(), dxi = 0;
      if (p.special === 'carbonate') return carbonate(local);
      if (p.special === 'ammineCu' || p.special === 'ammineAg' || p.special === 'chlorido') return complexation();
      if (p.catalyst && !(avail(p.catalyst) > 0)) return 0;
      // Ksp is two-way: when the ion product falls below Ksp (dilution, fewer ions) part of the
      // precipitate dissolves back into its ions (negative extent), keeping atoms balanced.
      if (p.ppt && p.ppt.ksp && s.extent > 1e-9) {
        var kk = p.ppt.ksp, tot = function (id) { return avail(id) + (s.consumed[id] || 0); };
        var back = s.extent - kspExtent(kk, tot(kk.cation), tot(kk.anion) * kk.anionPer, liquidMl());
        if (back > 1e-9) {
          ids.forEach(function (id) { s.free[id] = (s.free[id] || 0) + p.nu[id] * back; s.consumed[id] -= p.nu[id] * back; });
          s.extent -= back;
          return -back;
        }
      }
      if (!ids.every(function (id) { return avail(id) > 0; })) return 0;
      var xiMax = Math.min.apply(null, ids.map(function (id) { return avail(id) / p.nu[id]; }));
      if (p.ppt && p.ppt.ksp) {
        var k = p.ppt.ksp, total = function (id) { return avail(id) + (s.consumed[id] || 0); };
        var target = kspExtent(k, total(k.cation), total(k.anion) * k.anionPer, liquidMl());
        xiMax = Math.min(xiMax, Math.max(0, target - s.extent));
      }
      // Equilibrium: only a share of the mixed limiting amount converts (both sides stay in solution).
      if (p.equilibrium) {
        var mixed = Math.min.apply(null, ids.map(function (id) { return (avail(id) + (s.consumed[id] || 0)) / p.nu[id]; }));
        xiMax = Math.min(xiMax, Math.max(0, p.equilibrium.fraction * mixed - s.extent));
      }
      if (!(xiMax > 1e-9)) return 0;
      dxi = p.kinetics ? xiMax * (1 - Math.exp(-Math.LN2 / p.kinetics.halfLife * dt * p.kinetics.timeScale)) : xiMax;
      ids.forEach(function (id) { take(id, p.nu[id] * dxi); });
      s.extent += dxi;
      return dxi;
    }
    // H⁺ + CO₃²⁻ → HCO₃⁻ first, then H⁺ + HCO₃⁻ → CO₂. A share of acid poured
    // onto carbonate reacts fully at the impact point before mixing (local excess).
    function carbonate(local) {
      var acid = 'HCl', carb = 'Na2CO3', co2 = 0;
      s.hco3 = s.hco3 || 0;
      if (local > 0 && (avail(carb) > 0 || s.hco3 > 0)) {
        var l = Math.min(local * 0.35 / 2, (s.free[carb] || 0) + (s.solid[carb] || 0) * 0.5);
        // Locally supersaturated: this CO₂ escapes at once instead of dissolving.
        if (l > 0 && (s.free[acid] || 0) >= 2 * l) { take(acid, 2 * l); take(carb, l); co2 += l; s.localGas = (s.localGas || 0) + l; }
      }
      var h = s.free[acid] || 0, c = s.free[carb] || 0;
      var x = Math.min(h, c); if (x > 0) { take(acid, x); take(carb, x); s.hco3 += x; h -= x; }
      var y = Math.min(h, s.hco3); if (y > 0) { take(acid, y); s.hco3 -= y; co2 += y; }
      s.extent += co2;
      return co2;
    }
    // Reversible amine / chlorido complexes, recomputed from the mixed totals each frame
    // (mass balance on the real amounts of the chosen condition). While the ligand is still
    // short the hydroxide/oxide precipitates first; further ligand dissolves it again.
    function complexation() {
      var metal = p.special === 'ammineAg' ? 'AgNO3' : 'Cu(NO3)2', lig = p.special === 'chlorido' ? 'HCl' : 'NH3';
      var M = (s.free[metal] || 0) + (s.consumed[metal] || 0), L = (s.free[lig] || 0) + (s.consumed[lig] || 0);
      var Mtot = metal === (r1 && r1.id) ? n1 : n2;
      var complex = 0, ppt = 0, usedL;
      if (p.special === 'ammineCu') {          // Cu²⁺ + 2NH₃ + 2H₂O → Cu(OH)₂ + 2NH₄⁺ ; Cu²⁺ + 4NH₃ ⇌ [Cu(NH₃)₄]²⁺
        if (L >= 4 * M) complex = M; else if (L >= 2 * M) { complex = (L - 2 * M) / 2; ppt = M - complex; } else ppt = L / 2;
        usedL = complex * 4 + ppt * 2;
      } else if (p.special === 'ammineAg') {   // 2Ag⁺ + 2NH₃ + H₂O → Ag₂O + 2NH₄⁺ ; Ag⁺ + 2NH₃ ⇌ [Ag(NH₃)₂]⁺
        if (L >= 2 * M) complex = M; else if (L >= M) { complex = L - M; ppt = (2 * M - L) / 2; } else ppt = L / 2;
        usedL = complex * 2 + ppt * 2;
      } else {                                 // Cu²⁺ + 4Cl⁻ ⇌ [CuCl₄]²⁻ only at high chloride
        var f = p.conditionSpec && p.conditionSpec.complexFraction || 0;
        complex = Math.min(M * f, L / 4); usedL = complex * 4;
      }
      var usedM = complex + ppt * (p.special === 'ammineAg' ? 2 : 1);
      s.metalTotal = Mtot;
      s.free[metal] = Math.max(0, M - usedM); s.consumed[metal] = M - s.free[metal];
      s.free[lig] = Math.max(0, L - usedL); s.consumed[lig] = L - s.free[lig];
      s.complex = complex; s.extent = complex;
      var d = Math.max(0, ppt - s.pptFormed);
      s.pptFormed = ppt;
      return d;
    }

    function step(dt, transfer) {
      if (!(dt > 0)) dt = 0;
      transfer = Math.max(s.transfer, Math.min(1, transfer || 0));
      var dn = n2 * transfer - s.added2; s.added2 += Math.max(0, dn); s.transfer = transfer;
      if (dn > 0 && r2) { if (r2.solid) addTo(s.solid, r2.id, dn); else s.unmixed += dn; }
      var V = liquidMl(), local = 0;
      if (dt > 0) {
        var m = s.unmixed * (1 - Math.exp(-dt / TAU_MIX)); s.unmixed -= m; if (r2) addTo(s.free, r2.id, m); local = m;
        if (V > 0) Object.keys(s.solid).forEach(function (id) {
          if (!soluble(id)) return;
          var d = s.solid[id] * (1 - Math.exp(-dt / TAU_DISSOLVE)); s.solid[id] -= d; addTo(s.free, id, d);
        });
      }
      s.localPlume = Math.max(s.localPlume * Math.exp(-dt / 1.6), dn > 0 ? Math.min(1, s.unmixed / Math.max(1e-6, n2 * 0.08)) : 0);
      var before = s.extent, dPpt = react(dt, local);
      var dxi = p && p.special === 'ammineCu' || p && p.special === 'ammineAg' ? 0 : s.extent - before;
      if (p && p.gas && dxi > 0) {
        var produced = p.gas.coef * dxi, cap = GAS_SOLUBILITY[p.gas.species] * V / 1000;
        var escaping = Math.min(produced, Math.max(s.localGas || 0, produced * LOCAL_ESCAPE[p.gas.source])); s.localGas = 0;
        var dissolve = Math.max(0, Math.min(produced - escaping, cap - s.gasDissolved));
        s.gasProduced += produced; s.gasDissolved += dissolve; s.gasPending += produced - dissolve;
      }
      if (p && p.gas && dt > 0) {
        var vent = s.gasPending * (1 - Math.exp(-dt / TAU_VENT[p.gas.source])); s.gasPending -= vent; s.gasVented += vent;
        var inst = vent / dt; s.ventRate += (inst - s.ventRate) * (1 - Math.exp(-dt / .25));
      }
      if (p && p.ppt) {
        if (!(p.special === 'ammineCu' || p.special === 'ammineAg')) s.pptFormed += p.ppt.coef * dxi;
        var delay = p.ppt.delay || 0.15;
        if (dt > 0) s.pptVisible += (s.pptFormed - s.pptVisible) * (1 - Math.exp(-dt / delay));
        if (s.pptVisible > s.pptFormed) s.pptVisible = s.pptFormed;
        var st = SETTLE[p.ppt.type], suspended = Math.max(0, s.pptVisible - s.pptSettled);
        if (dt > 0) s.pptSettled += suspended * (1 - Math.exp(-dt * st.scale / st.tau));
        s.pptSettled = Math.min(s.pptSettled, s.pptVisible);
      }
      s.time += dt;
      return snapshot();
    }

    // Fast-forward (reduced motion, reload into an observed step, tests).
    function settle(seconds, transfer) {
      var t = 0; while (t < seconds) { step(.05, transfer == null ? 1 : transfer); t += .05; }
      return snapshot();
    }

    function snapshot() {
      var V = liquidMl(), solidId = r1 && r1.solid ? r1.id : (r2 && r2.solid ? r2.id : null);
      var colorParts = [], conc = function (id) { return V > 0 ? (s.free[id] || 0) / V : 0; };
      if ((r1 && r1.id === 'Cu(NO3)2') || (r2 && r2.id === 'Cu(NO3)2')) colorParts.push({ color: BLUE, exp: conc('Cu(NO3)2') / REF_CONC });
      if (p && p.colorProduct) {
        var ref = s.metalTotal || finalExtent(), f = ref > 0 ? Math.min(1, s.extent / ref) : 0;
        // A transient colour (intermediate species, e.g. I⁻-catalysed H₂O₂) rises and
        // fades again as the reaction runs out; it is never a lasting product colour.
        colorParts.push({ color: p.colorProduct, exp: p.colorTransient ? 4 * f * (1 - f) * TRANSIENT_PEAK : f });
      }
      var col = mixColors(colorParts);
      var solidInitial = solidId ? (solidId === (r1 && r1.id) ? n1 : n2) : 0;
      var solidLeft = solidId ? (s.solid[solidId] || 0) + (solidId === (r2 && r2.id) ? n2 * (1 - s.transfer) : 0) : 0;
      var gasActive = !!(p && p.gas) && !!(s.gasPending > 1e-4 || s.ventRate > 1e-3 || (p.kinetics && s.extent < finalExtent() * .995 && s.transfer > 0));
      return {
        key: p && p.key, condition: p && p.condition, active: !!(p && p.active), timeScale: p ? p.timeScale : 1,
        time: s.time, transfer: s.transfer, liquidMl: V,
        free: Object.assign({}, s.free), extent: s.extent, extentFinal: finalExtent(),
        limiting: limiting(), unmixed: s.unmixed, plume: s.localPlume,
        gas: p && p.gas ? { species: p.gas.species, source: p.gas.source, produced: s.gasProduced, dissolved: s.gasDissolved,
          pending: s.gasPending, vented: s.gasVented, rate: s.ventRate, active: gasActive, slow: !!p.kinetics } : null,
        ppt: p && p.ppt ? { species: p.ppt.species, type: p.ppt.type, color: p.ppt.color, formed: s.pptFormed, visible: s.pptVisible,
          settled: s.pptSettled, suspended: Math.max(0, s.pptVisible - s.pptSettled), bedVolume: BED_VOLUME[p.ppt.type],
          concentration: V > 0 ? Math.max(0, s.pptVisible - s.pptSettled) / V : 0 } : null,
        color: col.color, colorStrength: col.strength, complex: s.complex,
        solid: solidId ? { id: solidId, soluble: soluble(solidId), initial: solidInitial, inBeaker: s.solid[solidId] || 0,
          fraction: solidInitial ? (s.solid[solidId] || 0) / solidInitial : 0, totalFraction: solidInitial ? solidLeft / solidInitial : 0,
          reacting: !!(p && p.surface === solidId && (s.free.HCl || s.free['Cu(NO3)2'] || s.free.AgNO3)) } : null
      };
    }
    function limiting() {
      if (!p || !p.active) return null;
      var ids = reactants(); if (ids.length < 2) return null;
      var a = ids[0], b = ids[1];
      var ta = (s.free[a] || 0) + (s.solid[a] || 0), tb = (s.free[b] || 0) + (s.solid[b] || 0);
      if (ta < 1e-6 && tb > 1e-6) return a; if (tb < 1e-6 && ta > 1e-6) return b; return null;
    }
    var finalCache = null;
    function finalExtent() {
      if (finalCache != null) return finalCache;
      finalCache = 0;
      if (!p || !p.active) return 0;
      if (options._final) return 0;
      var t = createTracker({ r1: r1, r2: r2, condition: p.condition, raw: options.raw, _final: true });
      for (var i = 0; i < 240; i++) t.step(.05, Math.min(1, i / 20));
      // Kinetic profiles: extent reachable when the reaction is complete.
      var snap = t.state();
      finalCache = p.kinetics ? kineticCeiling(snap) : snap.extent;
      return finalCache;
    }
    function kineticCeiling(st) {
      var ids = reactants();
      return st.extent + Math.min.apply(null, ids.map(function (id) { return ((st.free[id] || 0) + (p.surface === id ? (st.solid[id] || 0) : 0)) / p.nu[id]; }));
    }
    // Dilution with pure water (mL): the Ksp equilibrium follows on the next step.
    function addWater(ml) { s.waterMl = (s.waterMl || 0) + Math.max(0, ml || 0); }
    return { step: step, settle: settle, snapshot: snapshot, addWater: addWater, profile: p, state: function () { return s; },
      reagents: [r1 && r1.id, r2 && r2.id] };
  }

  /* Teacher review: what the animation shows from the physical model alone (raw profile),
   * over the pour and the representative observation time. Compared with rx.obs by
   * scripts/verify-animation-consistency.cjs; it never drives the scene. */
  var VISIBLE = { gas: 0.02, ppt: 0.02, color: 0.04 };
  function independentOutcomes(id1, id2, condition) {
    var t = createTracker({ r1: id1, r2: id2, condition: condition, raw: true }), p = t.profile;
    var maxPpt = 0, maxColor = 0, vented = 0, firstBubble = null;
    var steps = HEAT.pourSteps + Math.round(HEAT.observeSeconds / HEAT.dt);
    for (var i = 0; i < steps; i++) {
      var snap = t.step(HEAT.dt, Math.min(1, i / HEAT.pourSteps));
      if (snap.gas) { vented = snap.gas.vented; if (firstBubble == null && vented > VISIBLE.gas) firstBubble = snap.time * snap.timeScale; }
      if (snap.ppt) maxPpt = Math.max(maxPpt, snap.ppt.visible);
      // Product colour only (a Cu²⁺ blue poured in is not a new colour): its share of the final extent.
      if (p && p.colorProduct) { var f = snap.extentFinal > 0 ? Math.min(1, snap.extent / snap.extentFinal) : 0; maxColor = Math.max(maxColor, p.colorTransient ? 4 * f * (1 - f) * TRANSIENT_PEAK : f); }
    }
    return { bubbles: vented > VISIBLE.gas, precipitate: maxPpt > VISIBLE.ppt, colorProduct: !!(p && p.colorProduct) && maxColor > VISIBLE.color,
      vented: vented, maxPpt: maxPpt, firstBubble: firstBubble, timeScale: p ? p.timeScale : 1, profiled: !!PROFILES[keyOf(id1, id2)] };
  }

  function discrepancies() {
    return Object.keys(PROFILES).filter(function (k) { return PROFILES[k].note; })
      .map(function (k) { return { key: k, note: PROFILES[k].note }; });
  }

  // Heat released so far (J, positive = absorbed) from a tracker state.
  function heatTerms(s, p, a, b) {
    var D = data(), h = REACTION_H[p.key], terms = [];
    function add(label, mmol, dH) { if (mmol > 1e-9 && dH) terms.push({ label: label, mmol: mmol, dH: dH, q: mmol * dH }); }
    if (p.active && h != null) {
      if (p.special === 'carbonate') { add('CO₃²⁻ + H₃O⁺ → HCO₃⁻ + H₂O', (s.hco3 || 0) + s.extent, h.toHCO3); add('HCO₃⁻ + H₃O⁺ → CO₂ + 2H₂O', s.extent, h.toCO2); }
      else if (typeof h === 'object') { add('kompleks oluşumu', s.complex, h.complex); add('çökelme', s.pptFormed, h.ppt); }
      else add('tepkime', s.extent, h);
      if (p.gas) add(p.gas.species + ' çözeltide kalır', s.gasDissolved, GAS_DISSOLVED_H[p.gas.species]);
    }
    [a, b].forEach(function (r, i) {
      if (!r || !r.solid || !DISSOLUTION_H[r.id]) return;
      var added = i === 0 ? D.initialAmount(r).moles * 1000 : s.added2;
      add(r.f + ' çözünmesi', added - (s.solid[r.id] || 0), DISSOLUTION_H[r.id]);
    });
    return terms;
  }
  function sum(terms) { return terms.reduce(function (t, x) { return t + x.q; }, 0); }

  /* Temperature for pouring r2 into r1 under `condition`:
   * { initial, final, delta, extreme, terms, lossIncluded, slow }. Pairs without a
   * reaction profile only dissolve (a soluble solid in liquid) or do nothing. */
  var thermalCache = {};
  function thermal(r1, r2, condition) {
    var D = data(), id1 = r1 && r1.id || r1, id2 = r2 && r2.id || r2;
    if (id1 && id2 && conditionList(keyOf(id1, id2))) condition = conditionSpec(keyOf(id1, id2), condition).id;
    var cacheKey = id1 + '>' + id2 + '|' + (condition || '');
    if (thermalCache[cacheKey]) return thermalCache[cacheKey];
    var a = reagent(id1), b = reagent(id2), T0 = D.temperature.initial;
    var V = (a ? D.initialAmount(a).solutionMl : 0) + (b ? D.initialAmount(b).solutionMl : 0);
    var res = { initial: T0, final: T0, delta: 0, terms: [], lossIncluded: false, slow: false, endDelta: 0, concentrated: false };
    // Teacher review: a concentrated condition (≥ 1 M) gets no definite warming/cooling verdict.
    var spec = id1 && id2 && conditionList(keyOf(id1, id2)) ? conditionSpec(keyOf(id1, id2), condition) : null;
    res.concentrated = !!(spec && spec.molarity && Object.keys(spec.molarity).some(function (k) { return spec.molarity[k] >= 1; }));
    if (a && b && V > 0) {
      var C = V * HEAT.cp, base = PROFILES[keyOf(id1, id2)];
      if (!base) {
        var solid = a.solid ? a : (b.solid ? b : null);
        if (solid && DISSOLUTION_H[solid.id]) res.terms = [{ label: solid.f + ' çözünmesi', mmol: D.initialAmount(solid).moles * 1000,
          dH: DISSOLUTION_H[solid.id], q: D.initialAmount(solid).moles * 1000 * DISSOLUTION_H[solid.id] }];
        res.delta = -sum(res.terms) / C;
      } else {
        var t = createTracker({ r1: a, r2: b, condition: condition }), p = t.profile;
        var scale = p.kinetics ? p.kinetics.timeScale : 1, excess = 0, extreme = 0, last = 0;
        var steps = HEAT.pourSteps + Math.round(HEAT.observeSeconds / HEAT.dt);
        for (var i = 0; i < steps; i++) {
          t.step(HEAT.dt, Math.min(1, i / HEAT.pourSteps));
          var q = sum(heatTerms(t.state(), p, a, b));
          excess = (excess - (q - last) / C) * Math.exp(-HEAT.dt * scale / HEAT.lossTau); last = q;
          if (Math.abs(excess) > Math.abs(extreme)) extreme = excess;
        }
        res.terms = heatTerms(t.state(), p, a, b);
        res.slow = !!p.kinetics;
        // Fast processes finish within seconds: the thermometer settles at the ideal final value
        // (no transient overshoot between reaction and dissolution). Slow ones release heat over
        // minutes, so the loss to the room limits how far the reading gets.
        res.delta = res.slow ? extreme : -sum(res.terms) / C;
        res.lossIncluded = res.slow && Math.abs(-sum(res.terms) / C - extreme) >= 0.05;
        // Teacher review: slow processes report the extreme and the reading at the end of the observation apart.
        res.endDelta = res.slow ? excess : res.delta;
      }
    }
    res.delta = Math.round(res.delta * 10) / 10;
    if (!res.slow) res.endDelta = res.delta;
    res.end = Math.round((T0 + res.endDelta) * 10) / 10;
    res.final = Math.round((T0 + res.delta) * 10) / 10;
    thermalCache[cacheKey] = res;
    return res;
  }

  /* Final amounts (mmol) after pouring r2 into r1 under `condition`, used for the numbers in
   * the card texts: starting amounts, free (dissolved) amounts, consumed amounts, formed
   * precipitate / complex / gas, and the solid left in the beaker. */
  var MOLAR_MASS = { CaCO3: 100.09, NaHCO3: 84.01, Na2CO3: 105.99 };
  var amountCache = {};
  function finalAmounts(r1, r2, condition) {
    var id1 = r1 && r1.id || r1, id2 = r2 && r2.id || r2, key = keyOf(id1, id2);
    if (conditionList(key)) condition = conditionSpec(key, condition).id;
    var cacheKey = id1 + '>' + id2 + '|' + (condition || '');
    if (amountCache[cacheKey]) return amountCache[cacheKey];
    var a = reagent(id1), b = reagent(id2); if (!a || !b) return null;
    var t = createTracker({ r1: a, r2: b, condition: condition }), spec = t.profile && t.profile.conditionSpec;
    for (var i = 0; i < HEAT.pourSteps; i++) t.step(HEAT.dt, (i + 1) / HEAT.pourSteps);
    t.settle(240, 1);
    var s = t.state(), snap = t.snapshot(), start = {};
    start[a.id] = startMmol(a, spec); start[b.id] = startMmol(b, spec);
    var left = snap.solid ? snap.solid.inBeaker : 0;
    return (amountCache[cacheKey] = { start: start, free: Object.assign({}, s.free), consumed: Object.assign({}, s.consumed),
      ppt: s.pptFormed, complex: s.complex, gas: s.gasProduced, hco3: s.hco3 || 0, solidLeft: left,
      qualitative: !!(t.profile && t.profile.qualitative),
      solidLeftG: snap.solid && MOLAR_MASS[snap.solid.id] ? left * MOLAR_MASS[snap.solid.id] / 1000 : 0 });
  }

  root.MebiStoichiometry = { PROFILES: PROFILES, SETTLE: SETTLE, HEAT: HEAT, REACTION_H: REACTION_H, DISSOLUTION_H: DISSOLUTION_H,
    profile: profile, conditions: conditions, defaultCondition: defaultCondition, conditionSpec: conditionSpec,
    startMmol: startMmol, createTracker: createTracker, kspExtent: kspExtent, mixColors: mixColors,
    discrepancies: discrepancies, thermal: thermal, finalAmounts: finalAmounts, independentOutcomes: independentOutcomes };
  // Every reaction card takes its amount figures and every pair its temperatures from this model.
  if (data() && data().setAmountModel) data().setAmountModel(finalAmounts);
  if (data() && data().setTemperatureModel) data().setTemperatureModel(thermal);
})(typeof window !== 'undefined' ? window : globalThis);
