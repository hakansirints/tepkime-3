/**
 * Tepkime Arenası - Madde ve Tepkime Veritabanı (data.js)
 * MEB Kimya Müfredatı ve yonerge.docx standartlarına uygun 12 madde ve 66 tepkime matrisi.
 */

(function(window) {
  'use strict';

  // Educational sample sizes, not a universal practical-laboratory recipe.
  // Each solid starts at 1 g so its bed remains visible in the laboratory.
  var EXPERIMENT_DEFAULTS = Object.freeze({ solutionMl:50, molarity:0.10,
    solidGrams:Object.freeze({ NaHCO3:1, CaCO3:1, Na2CO3:1 }) });
  var SOLID_MOLAR_MASS = Object.freeze({ NaHCO3:84.01, CaCO3:100.09, Na2CO3:105.99 });
  // Starting sample of a reagent. With `partner` (the other reagent of the pair) the
  // concentration of the pair's chosen virtual condition applies (stoichiometry.js
  // conditions); without it the default 0,10 M sample is returned.
  function initialAmount(id, partner) {
    var reagent = typeof id === 'string' ? getReagent(id) : id;
    if (!reagent) return { solutionMl:0, solidGrams:0, molarity:0, moles:0 };
    var grams = reagent.solid ? EXPERIMENT_DEFAULTS.solidGrams[reagent.id] : 0;
    if (reagent.solid && !(grams > 0)) throw new Error('Missing solid sample size: ' + reagent.id);
    var molarity = reagent.solid ? 0 : EXPERIMENT_DEFAULTS.molarity;
    var spec = !reagent.solid && partner ? conditionSpec(reagent.id, partner) : null;
    if (spec && spec.molarity && spec.molarity[reagent.id]) molarity = spec.molarity[reagent.id];
    return { solutionMl:reagent.solid ? 0 : EXPERIMENT_DEFAULTS.solutionMl, solidGrams:grams, molarity:molarity,
      moles:reagent.solid ? grams / SOLID_MOLAR_MASS[reagent.id] : EXPERIMENT_DEFAULTS.solutionMl / 1000 * molarity };
  }

  /* Virtual reaction conditions. Their amounts live in stoichiometry.js (PROFILES[key].conditions,
     first entry = default); the card text of each condition lives in REACTION_VARIANTS below.
     The chosen condition is kept per pair and locked once pouring starts (app.js). */
  var activeConditions = {};
  function idOf(x) { return x && typeof x === 'object' ? x.id : x; }
  function pairKey(a, b) { return [idOf(a), idOf(b)].sort().join('|'); }
  function stoich() { return window.MebiStoichiometry || null; }
  function reactionConditions(a, b) { var S = stoich(); return S && a && b ? S.conditions(idOf(a), idOf(b)) : null; }
  function reactionCondition(a, b) {
    var list = reactionConditions(a, b); if (!list) return null;
    var id = activeConditions[pairKey(a, b)];
    return list.some(function(c) { return c.id === id; }) ? id : list[0].id;
  }
  function setReactionCondition(a, b, id) {
    var list = reactionConditions(a, b), key = pairKey(a, b);
    if (!list) return false;
    if (id == null || id === list[0].id) { delete activeConditions[key]; return true; }
    if (!list.some(function(c) { return c.id === id; })) return false;
    activeConditions[key] = id; return true;
  }
  // Teacher review: the setup (reagents, beaker order, condition, amounts) is fixed in the Seç
  // step and saved with the prediction, so the prediction and the experiment share one condition.
  function trNumber(value, digits) { return Number(value).toFixed(digits).replace('.', ','); }
  function experimentSetup(a, b) {
    a = idOf(a); b = idOf(b);
    if (!a || !b || !getReagent(a) || !getReagent(b)) return null;
    var list = reactionConditions(a, b), condition = list ? reactionCondition(a, b) : null;
    var spec = condition ? conditionSpec(a, b, condition) : null;
    function part(id, partner, slot) {
      var r = getReagent(id), q = initialAmount(id, partner);
      return { slot:slot, id:id, f:r.f, amount:r.solid ? trNumber(q.solidGrams, 2) + ' g katı' : q.solutionMl + ' mL × ' + trNumber(q.molarity, q.molarity >= 1 ? 1 : 2) + ' M' };
    }
    var items = [part(a, b, 1), part(b, a, 2)];
    return { version:1, first:a, poured:b, condition:condition, conditionLabel:spec ? spec.short : '', items:items,
      text:'1. beher: ' + items[0].f + ' ' + items[0].amount + ' · 2. beher: ' + items[1].f + ' ' + items[1].amount + ' → 1. behere aktarılır' + (spec ? ' · Koşul: ' + spec.short : '') };
  }
  // Teacher review: one main type per experiment (the lasting change); a solid that forms on the way and
  // dissolves again is the "ara olay", any other second process "eşlik eden süreç".
  var TYPE_NAMES = { ppt:'çökelme', acidbase:'asit–baz', redox:'yükseltgenme–indirgenme', complex:'kompleksleşme' };
  function sideTypeText(rx) {
    var side = (rx && rx.typeCategories || []).filter(function(k) { return k !== rx.typeCategory && TYPE_NAMES[k]; }).map(function(k) { return TYPE_NAMES[k]; });
    return side.length ? (rx.solidTransient ? 'ara olay: ' : 'eşlik eden süreç: ') + side.join(', ') : '';
  }
  function typeText(rx) {
    if (!rx) return '';
    var name = TYPE_NAMES[rx.typeCategory], side = sideTypeText(rx);
    if (!name) return String(rx.canonical || '').replace(/(^|\s)[A-E]\s*[—–]\s*/g, '$1');
    return name.charAt(0).toLocaleUpperCase('tr-TR') + name.slice(1) + ' tepkimesi' + (side ? ' · ' + side : '');
  }
  function conditionSpec(a, b, id) {
    var S = stoich(); if (!S || !S.conditionSpec) return null;
    return S.conditionSpec(pairKey(a, b), id || reactionCondition(a, b));
  }

  // Measurement settings of the virtual thermometer. A temperature change counts as an
  // observation ("Sıcaklık değişimi") only when |ΔT| ≥ noticeable; smaller differences lie
  // within the measurement uncertainty and are reported as below the model's noticeable-change threshold (never as zero).
  // The temperatures themselves come from the heat model in stoichiometry.js.
  // readingTolerance (job 4): how far a student's reading may be from the display (one digit = 0,1 °C).
  var TEMPERATURE = Object.freeze({ initial:22.0, resolution:0.1, uncertainty:0.5, noticeable:1.0, readingTolerance:0.1 });

  /* ----------------- 1. MADDE HAVUZU (12 MADDE) -----------------
     Gerçek Görünüm Standardı:
     - Sulu çözeltilerin neredeyse tamamı renksiz ve şeffaftır.
     - Sadece Cu(NO₃)₂ karakteristik mavi çözeltidir.
     - NaHCO₃, CaCO₃ ve Na₂CO₃ katı beyaz tozdur.
  ---------------------------------------------------------------------- */
  var REAGENTS = [
    {
      id: 'NaHCO3',
      f: 'NaHCO₃',
      name: 'Sodyum hidrojen karbonat',
      state: '(k) · toz',
      look: 'beyaz toz',
      category: 'salt',
      solid: true,
      beakerColor: '#ffffff',
      desc: 'Yemek sodası tozu; katı beyaz kristal, asitlerle köpürerek CO₂ gazı açığa çıkarır.'
    },
    {
      id: 'H2O2',
      f: 'H₂O₂',
      name: 'Hidrojen peroksit',
      state: '(suda)',
      look: 'renksiz çözelti',
      category: 'acid',
      solid: false,
      beakerColor: 'rgba(232, 244, 253, 0.45)',
      desc: 'Oksijenli su çözeltisi; renksiz berrak sıvı, katalizör varlığında hızla O₂ gazı ve ısı üretir.',
      hazard: 'Yükseltgen'
    },
    {
      id: 'KI',
      f: 'KI',
      name: 'Potasyum iyodür',
      state: '(suda)',
      look: 'renksiz çözelti',
      category: 'salt',
      solid: false,
      beakerColor: 'rgba(232, 244, 253, 0.45)',
      desc: 'Berrak ve renksiz iyodür tuzu çözeltisi; kurşun iyonlarıyla sarı çökelti oluşturur.'
    },
    {
      id: 'Pb(NO3)2',
      f: 'Pb(NO₃)₂',
      name: 'Kurşun(II) nitrat',
      state: '(suda)',
      look: 'renksiz çözelti',
      category: 'salt',
      solid: false,
      beakerColor: 'rgba(232, 244, 253, 0.45)',
      desc: 'Berrak ve renksiz kurşun tuzu çözeltisi; ağır metal çökelme tepkimelerinde kullanılır.',
      hazard: 'Toksik'
    },
    {
      id: 'CaCO3',
      f: 'CaCO₃',
      name: 'Kalsiyum karbonat',
      state: '(k) · toz',
      look: 'beyaz toz',
      category: 'salt',
      solid: true,
      beakerColor: '#ffffff',
      desc: 'Doğal kireç taşı tozu; suda çok az çözünen beyaz toz, asitlerle köpürerek CO₂ gazı açığa çıkarır.'
    },
    {
      id: 'HCl',
      f: 'HCl',
      name: 'Hidroklorik asit',
      state: '(suda)',
      look: 'renksiz çözelti',
      category: 'acid',
      solid: false,
      beakerColor: 'rgba(232, 244, 253, 0.45)',
      desc: 'Kuvvetli mineral asit; renksiz ve şeffaf sıvı, bazlarla ekzotermik nötrleşir, karbonatlarla gaz açığa çıkarır.',
      hazard: 'Aşındırıcı'
    },
    {
      id: 'CaCl2',
      f: 'CaCl₂',
      name: 'Kalsiyum klorür',
      state: '(suda)',
      look: 'renksiz çözelti',
      category: 'salt',
      solid: false,
      beakerColor: 'rgba(232, 244, 253, 0.45)',
      desc: 'Kalsiyum tuzu çözeltisi; renksiz ve berrak sıvı, karbonat iyonlarıyla beyaz CaCO₃ çökeltisi oluşturur.'
    },
    {
      id: 'NaOH',
      f: 'NaOH',
      name: 'Sodyum hidroksit',
      state: '(suda)',
      look: 'renksiz çözelti',
      category: 'base',
      solid: false,
      beakerColor: 'rgba(232, 244, 253, 0.45)',
      desc: 'Kuvvetli baz (kostik); renksiz ve şeffaf sıvı, ısı açığa çıkaran nötrleşmeler ve metal hidroksit çökelmeleri yapar.',
      hazard: 'Aşındırıcı'
    },
    {
      id: 'NH3',
      f: 'NH₃',
      name: 'Amonyak çözeltisi',
      state: '(suda)',
      look: 'renksiz çözelti',
      category: 'base',
      solid: false,
      beakerColor: 'rgba(232, 244, 253, 0.45)',
      desc: 'Zayıf baz çözeltisi; renksiz berrak sıvı, bakır iyonlarıyla koyu mavi tetraamin kompleksi oluşturur.',
      hazard: 'Tahriş edici'
    },
    {
      id: 'AgNO3',
      f: 'AgNO₃',
      name: 'Gümüş nitrat',
      state: '(suda)',
      look: 'renksiz çözelti',
      category: 'salt',
      solid: false,
      beakerColor: 'rgba(232, 244, 253, 0.45)',
      desc: 'Gümüş tuzu çözeltisi; renksiz şeffaf sıvı, klorür iyonuyla beyaz AgCl çökeltisi oluşturur.',
      hazard: 'Aşındırıcı'
    },
    {
      id: 'Cu(NO3)2',
      f: 'Cu(NO₃)₂',
      name: 'Bakır(II) nitrat',
      state: '(suda)',
      look: 'mavi çözelti',
      category: 'salt',
      solid: false,
      beakerColor: '#0284c7',
      desc: 'Açık mavi bakır çözeltisi; bazla açık mavi çökelti, fazla amonyakla koyu mavi çözelti oluşturur.',
      hazard: 'Zararlı'
    },
    {
      id: 'Na2CO3',
      f: 'Na₂CO₃',
      name: 'Sodyum karbonat',
      state: '(k) · toz',
      look: 'beyaz toz',
      category: 'salt',
      solid: true,
      beakerColor: '#ffffff',
      desc: 'Çamaşır sodası tozu; beyaz kristal katı, asitlerle tepkimesinde CO₂ gazı açığa çıkar.'
    }
  ];

  /* ----------------- 2. GÖZLEM VE KANIT LİSTESİ -----------------
     Yönerge uyarınca: "Enerji / Isı değişimi" yerine "Sıcaklık değişimi" kullanılmıştır.
  ----------------------------------------------------------------- */
  var OBS = [
    { key: 'gas', label: 'Gaz çıkışı' },
    { key: 'precipitate', label: 'Çökelti oluşumu' },
    { key: 'color', label: 'Renk değişimi' },
    { key: 'temp', label: 'Sıcaklık değişimi' },
    { key: 'none', label: 'Belirgin değişim yok' }
  ];

  /* ----------------- 3. PEDAGOJİK DEĞERLENDİRME SEÇENEKLERİ -----------------
     Yönergedeki resmi şık formatı:
     A — Çökelme tepkimesi
     B — Asit–baz tepkimesi
     C — Yükseltgenme–indirgenme tepkimesi
     D — Kompleksleşme tepkimesi
     E — Bu koşullarda belirgin bir tepkime gözlenmez
  ---------------------------------------------------------------------------- */

  /* ----------------- 4. REAKSİYON MATRİSİ (66 REAKSİYON ÇİFTİ) ----------------- */
  var REACTION_PAIRS = {
    // 1. NaHCO3 + Pb(NO3)2
    'NaHCO3|Pb(NO3)2': {
      title: 'Kurşun(II) karbonat çökelmesi ve gaz çıkışı',
      canonical: 'A — Çökelme tepkimesi ve B — Asit–baz tepkimesi',
      typeCategories: ["ppt","acidbase"],
      pedagogicalNote: "Pb²⁺ iyonları suda çok az çözünen katı PbCO₃ oluşturarak çökelir (Çökelme); hidrojen karbonat iyonunun proton aktarımıyla CO₂ gazı ve su açığa çıkar (Asit–Baz).",
      typeCategory: 'ppt',
      eq: 'Pb(NO₃)₂(suda) + 2NaHCO₃(k) → PbCO₃(k)↓ · beyaz + 2NaNO₃(suda) + CO₂(g)↑ + H₂O(s)',
      netIonic: 'Pb²⁺(suda) + 2HCO₃⁻(suda) → PbCO₃(k)↓ + CO₂(g)↑ + H₂O(s)',
      spectators: 'Na⁺(suda) ve NO₃⁻(suda)',
      products: 'PbCO₃(k) · beyaz çökelti + CO₂(g) + 2NaNO₃(suda) + H₂O(s)',
      mainProductSymbol: 'PbCO₃(k)',
      obs: ['precipitate', 'gas'],
      precipColor: '#ffffff',
      macroReactantsText: 'Renksiz kurşun(II) nitrat çözeltisi ile beyaz sodyum hidrojen karbonat tozu hazırlanmıştır.',
      macroProductsText: 'Maddeler karıştığında beherde beyaz PbCO₃ çökeltisi oluşur ve hafif CO₂ gaz kabarcıkları gözlenir.',
    },

    // 2. HCl + NaHCO3
    'HCl|NaHCO3': {
      title: 'Asit - hidrojen karbonat gaz çıkışı ve nötrleşme',
      canonical: 'B — Asit–baz tepkimesi',
      typeCategories: ["acidbase"],
      pedagogicalNote: "Hidroklorik asit ile katı sodyum hidrojen karbonat tepkimeye girdiğinde CO₂ gazı, su ve çözünmüş sodyum klorür oluşur. Katı tuz önce çözünür (NaHCO₃(k) → Na⁺(suda) + HCO₃⁻(suda)); net tepkime HCO₃⁻(suda) + H₃O⁺(suda) → CO₂(g) + 2H₂O(s) şeklindedir. Na⁺ ve Cl⁻ seyirci iyon olarak çözeltide kalır. Bu koşullarda süreç endotermiktir ve ısı alır. HCl sınırlayıcı tepkendir: 5 mmol HCl tükendiğinde yaklaşık 6,9 mmol NaHCO₃ artar ve çözeltide çözünür; bu çözünme de ısı alır.",
      typeCategory: 'acidbase',
      eq: 'HCl(suda) + NaHCO₃(k) → NaCl(suda) + H₂O(s) + CO₂(g)↑',
      netIonic: 'HCO₃⁻(suda) + H₃O⁺(suda) → CO₂(g)↑ + 2H₂O(s)',
      spectators: 'Na⁺(suda) ve Cl⁻(suda)',
      products: 'NaCl(suda) + H₂O(s) + CO₂(g)',
      mainProductSymbol: 'NaCl + H₂O + CO₂',
      obs: ['gas'],
      macroReactantsText: 'Renksiz berrak hidroklorik asit ile beyaz katı sodyum hidrojen karbonat tozu tepkime için hazır bekler.',
      macroProductsText: 'CO₂ gazı kabarcıkları gözlenir. Asit tükenince gaz çıkışı durur; artan NaHCO₃ çözeltide çözünmüş hâlde kalır.',
    },

    // 3. CaCl2 + NaHCO3
    'CaCl2|NaHCO3': {
      title: 'Kalsiyum klorür - hidrojen karbonat çökelmesi ve gaz çıkışı',
      canonical: 'A — Çökelme tepkimesi ve B — Asit–baz tepkimesi',
      typeCategories: ["ppt","acidbase"],
      pedagogicalNote: "Ca²⁺ iyonları kalsiyum karbonat (CaCO₃) katısı halinde çöker (Çökelme); hidrojen karbonat iyonunun asit-baz tepkimesiyle CO₂ gazı açığa çıkar (Asit–Baz).",
      typeCategory: 'ppt',
      eq: 'CaCl₂(suda) + 2NaHCO₃(k) → CaCO₃(k)↓ · beyaz + 2NaCl(suda) + CO₂(g)↑ + H₂O(s)',
      netIonic: 'Ca²⁺(suda) + 2HCO₃⁻(suda) → CaCO₃(k)↓ + CO₂(g)↑ + H₂O(s)',
      spectators: 'Na⁺(suda) ve Cl⁻(suda)',
      products: 'CaCO₃(k) · beyaz çökelti + CO₂(g) + 2NaCl(suda) + H₂O(s)',
      mainProductSymbol: 'CaCO₃(k)',
      obs: ['precipitate', 'gas'],
      precipColor: '#ffffff',
      macroReactantsText: 'Renksiz kalsiyum klorür çözeltisi ile beyaz katı sodyum hidrojen karbonat tozu hazır bekler.',
      macroProductsText: 'Karışım gerçekleştikten sonra beyaz CaCO₃ çökeltisi oluşur ve çözeltiden hafif CO₂ gazı çıkar.',
    },

    // 4. NaHCO3 + NaOH
    'NaHCO3|NaOH': {
      title: 'Sodyum hidrojen karbonat - baz nötrleşmesi',
      canonical: 'B — Asit–baz tepkimesi',
      typeCategories: ["acidbase"],
      pedagogicalNote: "Kuvvetli baz (OH⁻), amfoter hidrojen karbonat iyonunun asidik protonunu alarak su ve çözünmüş karbonat tuzuna dönüştürür.",
      typeCategory: 'acidbase',
      eq: 'NaHCO₃(k) + NaOH(suda) → Na₂CO₃(suda) + H₂O(s)',
      netIonic: 'HCO₃⁻(suda) + OH⁻(suda) → CO₃²⁻(suda) + H₂O(s)',
      spectators: 'Na⁺(suda)',
      products: 'Na₂CO₃(suda) + H₂O(s)',
      mainProductSymbol: 'Na₂CO₃ + H₂O',
      obs: [],
      macroReactantsText: 'Renksiz sodyum hidroksit çözeltisi ile katı beyaz sodyum hidrojen karbonat tozu hazırlanmıştır.',
      macroProductsText: 'Katı toz çözünür; belirgin bir renk değişimi, gaz çıkışı veya çökelti oluşmaz.',
    },

    // 5. AgNO3 + NaHCO3
    'AgNO3|NaHCO3': {
      title: 'Gümüş karbonat çökelmesi ve gaz çıkışı',
      canonical: 'A — Çökelme tepkimesi ve B — Asit–baz tepkimesi',
      typeCategories: ["ppt","acidbase"],
      pedagogicalNote: "Ag⁺ iyonları sarı-beyaz Ag₂CO₃ katısını çöktürür (Çökelme); hidrojen karbonat iyonunun tepkimesinden CO₂ gazı ve su açığa çıkar (Asit–Baz).",
      typeCategory: 'ppt',
      eq: '2AgNO₃(suda) + 2NaHCO₃(k) → Ag₂CO₃(k)↓ · sarı-beyaz + 2NaNO₃(suda) + CO₂(g)↑ + H₂O(s)',
      netIonic: '2Ag⁺(suda) + 2HCO₃⁻(suda) → Ag₂CO₃(k)↓ + CO₂(g)↑ + H₂O(s)',
      spectators: 'Na⁺(suda) ve NO₃⁻(suda)',
      products: 'Ag₂CO₃(k) · soluk sarı-beyaz çökelti + CO₂(g) + 2NaNO₃(suda) + H₂O(s)',
      mainProductSymbol: 'Ag₂CO₃(k)',
      colorEnd: 'soluk sarı-beyaz çökelti', obs: ['precipitate', 'color', 'gas'],
      precipColor: '#fef08a',
      toColor: '#fef9c3',
      macroReactantsText: 'Berrak renksiz gümüş nitrat çözeltisi ile beyaz katı sodyum hidrojen karbonat tozu birleştirilmek üzere bekler.',
      macroProductsText: 'Maddeler karıştırıldığında soluk sarı-beyaz renkli Ag₂CO₃ çökeltisi ve hafif gaz kabarcıkları gözlenir.',
    },

    // 6. Cu(NO3)2 + NaHCO3
    'Cu(NO3)2|NaHCO3': {
      title: 'Bazik bakır(II) karbonat çökelmesi ve gaz çıkışı',
      canonical: 'A — Çökelme tepkimesi ve B — Asit–baz tepkimesi',
      typeCategories: ["ppt","acidbase"],
      pedagogicalNote: "Cu²⁺ iyonları mavi-yeşil bazik bakır karbonat katısını çöktürür (Çökelme); eşzamanlı olarak CO₂ gazı açığa çıkar (Asit–Baz).",
      typeCategory: 'ppt',
      eq: '2Cu(NO₃)₂(suda) + 4NaHCO₃(k) → Cu₂CO₃(OH)₂(k)↓ · mavi-yeşil + 4NaNO₃(suda) + 3CO₂(g)↑ + H₂O(s)',
      netIonic: '2Cu²⁺(suda) + 4HCO₃⁻(suda) → Cu₂CO₃(OH)₂(k)↓ + 3CO₂(g)↑ + H₂O(s)',
      spectators: 'Na⁺(suda) ve NO₃⁻(suda)',
      products: 'Cu₂CO₃(OH)₂(k) · mavi-yeşil malahit çökeltisi + 3CO₂(g) + 4NaNO₃(suda) + H₂O(s)',
      mainProductSymbol: 'Cu₂CO₃(OH)₂(k)',
      colorEnd: 'dipte mavi-yeşil katı', obs: ['precipitate', 'gas', 'color'],
      precipColor: '#0d9488',
      toColor: '#0f766e',
      macroReactantsText: 'Berrak mavi bakır(II) nitrat çözeltisi ile beyaz sodyum hidrojen karbonat tozu masadadır.',
      macroProductsText: 'Karışımda köpürme ve gaz kabarcıkları gözlenir; beherin dibinde mavi-yeşil renkli katı birikir.',
    },

    // 7. H2O2 + KI
    'H2O2|KI': {
      title: 'Katalitik bozunma ve oksijen gazı',
      canonical: 'C — Yükseltgenme–indirgenme tepkimesi',
      typeCategories: ["redox"],
      pedagogicalNote: "İyodür iyonlarının katalizörlüğünde hidrojen peroksit elektron aktarımıyla O₂ gazı ve suya bozunur. Net dönüşüm 2H₂O₂(suda) → 2H₂O(s) + O₂(g) şeklindedir. I⁻ katalizördür; tükenmez ve ürün değildir. Görülebilen sarımsı renk, koşullara bağlı olarak oluşan ara türlerden kaynaklanan geçici bir gözlemdir; iyot bu senaryoda son ürün değildir.",
      typeCategory: 'redox',
      eq: '2H₂O₂(suda) —[I⁻]→ 2H₂O(s) + O₂(g)↑',
      netIonic: '2H₂O₂(suda) → 2H₂O(s) + O₂(g)↑ (I⁻ katalizör; tükenmez, korunan tür)',
      spectators: 'K⁺(suda)',
      catalyst: 'I⁻(suda) — katalizör, korunan tür (ürün değil)',
      products: '2H₂O(s) + O₂(g) · gaz kabarcıkları',
      mainProductSymbol: 'O₂ + H₂O',
      colorEnd: 'geçici, soluk sarımsı çözelti (kalıcı değil)', obs: ['gas', 'color'],
      toColor: '#d9a441',
      colorTransient: true,
      macroReactantsText: 'İki adet tamamen renksiz ve berrak sulu çözelti (peroksit ve iyodür) hazır bekler.',
      macroProductsText: 'O₂ gaz kabarcıkları çıkar. Koşullara bağlı olarak çözeltide geçici, soluk sarımsı bir renk görülebilir; bu renk ara türlerden kaynaklanır ve kalıcı bir ürünü göstermez.',
    },

    // 8. H2O2 + HCl: one scenario (0,10 M). The balanced equation is only a possible
    // conversion; at this dilution no gas is seen, so key, beaker and model all say "no change".
    'H2O2|HCl': {
      title: 'Hidrojen peroksit ve seyreltik HCl: belirgin tepkime gözlenmez',
      canonical: 'E — Bu koşullarda belirgin bir tepkime gözlenmez',
      typeCategories: ['none'], typeCategory: 'none',
      pedagogicalNote: 'Seyreltik çözeltilerde (0,10 M) H₂O₂ ile Cl⁻ arasındaki yükseltgenme–indirgenme çok yavaştır; bu yüzden kabarcık, renk ya da sıcaklık değişimi görülmez. Dengelenmiş denklem dönüşümün olabileceğini gösterir, görünür gaz çıkışının kanıtı değildir. Derişik HCl ile koşullara bağlı olarak zehirli klor gazı oluşabilir; bu karışım gerçek ortamda denenmez.',
      eq: 'H₂O₂ ve HCl karıştırıldı; bu koşulda belirgin bir değişim gözlenmez (denklem yazılmaz).',
      possibleEq: 'H₂O₂(suda) + 2H₃O⁺(suda) + 2Cl⁻(suda) → Cl₂(g) + 4H₂O(s)',
      conditionNote: 'Aşağıdaki olası dönüşüm bu seyreltik koşulda saatler sürecek kadar yavaştır ve gözlenmez; denklem tek başına görünür gaz çıkışının kanıtı değildir. Derişik HCl ile koşullara bağlı olarak zehirli klor gazı oluşabilir; bu karışım gerçek ortamda denenmez.',
      netIonic: 'Bu koşulda net iyon denklemi yazılmaz; H₂O₂(suda), H₃O⁺(suda) ve Cl⁻(suda) ayrı ayrı kalır.',
      spectators: 'Bu koşulda belirgin bir değişim gözlenmez; tanecikler karışımda ayrı ayrı bulunur.',
      products: 'H₂O₂(suda), H₃O⁺(suda) ve Cl⁻(suda) taneciklerinin karışımı (belirgin yeni ürün gözlenmez)',
      mainProductSymbol: 'Belirgin değişim yok',
      obs: ['none'], toColor: null,
      macroReactantsText: 'Her iki beherde de tamamen renksiz, şeffaf ve berrak asidik çözeltiler yer alır.',
      macroProductsText: 'Çözeltiler karışır; karışım renksiz ve berrak kalır. Kabarcık, renk ya da çökelti gözlenmez.',
      scenarioExtra: 'Seyreltik koşul: iki çözelti de 50 mL × 0,10 M. Bu derişimde Cl₂ oluşumu gözlenemeyecek kadar yavaştır; derişik HCl koşulu güvenlik nedeniyle gösterilmez.'
    },

    // 9. H2O2 + NaOH
    'H2O2|NaOH': {
      title: 'Hidrojen peroksit - baz etkileşimi',
      canonical: 'B — Asit–baz tepkimesi',
      typeCategories: ["acidbase"],
      pedagogicalNote: "Çok zayıf bir asit gibi davranan H₂O₂, kuvvetli baz NaOH ile proton alışverişi yaparak hidroperoksit iyonu (HO₂⁻) ve su oluşturur. Tepkime dengeye ulaşır; çözeltide her iki peroksit türü de (H₂O₂ ve HO₂⁻) bulunabilir. Denge nicel olarak hesaplanmaz: modeldeki dönüşen tanecik sayısı temsilidir, ölçülmüş bir denge sonucu değildir.",
      // Teacher review: the student-level explanation, word for word; Na⁺ is a spectator, HO₂⁻ is shown on its own.
      scienceExplanation: 'Hidrojen peroksit, hidroksit iyonuna proton verebilir. Hidroperoksit iyonu ve su oluşur; çözeltide dönüşmemiş hidrojen peroksit de bulunabilir.',
      particleNote: 'Denge: çözeltide dönüşmemiş H₂O₂ de bulunabilir.',
      typeCategory: 'acidbase',
      eq: 'H₂O₂(suda) + Na⁺(suda) + OH⁻(suda) ⇌ Na⁺(suda) + HO₂⁻(suda) + H₂O(s)',
      netIonic: 'H₂O₂(suda) + OH⁻(suda) ⇌ HO₂⁻(suda) + H₂O(s)',
      spectators: 'Na⁺(suda)',
      products: 'HO₂⁻(suda) + H₂O(s) · dengede; çözeltide H₂O₂ de bulunur',
      mainProductSymbol: 'HO₂⁻ + H₂O (Na⁺ seyirci)',
      obs: [],
      macroReactantsText: 'İki renksiz, berrak sıvı deney masasında ayrı beherlerde bulunur.',
      macroProductsText: 'Görünür bir renk değişimi, gaz çıkışı veya çökelti oluşmaz.',
    },

    // 10. AgNO3 + H2O2
    'AgNO3|H2O2': {
      title: 'Gümüş(I) indirgenmesi ve oksijen gazı çıkışı',
      canonical: 'C — Yükseltgenme–indirgenme tepkimesi',
      typeCategories: ["redox"],
      // Metal formation is electron transfer, not the precipitation of a sparingly soluble ionic
      // compound: type is redox only. The observation key stays `precipitate` (a new solid forms);
      // solidLabel / solidNote name it as a new solid for this pair in the observation cards.
      pedagogicalNote: "Ag⁺ iyonları elektron alarak Ag katısına indirgenebilir; H₂O₂ yükseltgenir ve O₂ gazı oluşur. Metalik katı oluşumu gözlenebilir. Bu bir çökelme tepkimesi değil, yükseltgenme–indirgenme tepkimesidir. Hız koşullara bağlıdır: nötr ortamda tepkime yavaştır.",
      typeCategory: 'redox',
      eq: 'H₂O₂(suda) + 2AgNO₃(suda) → 2Ag(k) · gri-siyah + 2HNO₃(suda) + O₂(g)↑',
      netIonic: 'H₂O₂(suda) + 2Ag⁺(suda) + 2H₂O(s) → 2Ag(k) + 2H₃O⁺(suda) + O₂(g)↑',
      spectators: 'NO₃⁻(suda)',
      products: '2Ag(k) · gri-siyah metalik gümüş + O₂(g) + 2HNO₃(suda)',
      mainProductSymbol: '2Ag(k) + O₂',
      colorEnd: 'gri-siyah, ince taneli katı', obs: ['precipitate', 'color', 'gas'],
      solidLabel: 'Yeni katı oluşumu',
      solidNote: 'Oluşan katı bir çökelti değil, metalik gümüştür: Ag⁺ iyonları elektron alarak Ag katısına indirgenir.',
      gasNote: 'O₂ oluşur, ancak ilk kısmı çözeltide çözünür; kabarcıklar geç ve seyrek görünür. Kısa sürede kabarcık görmemek, gaz oluşmadığı anlamına gelmez.',
      precipColor: '#475569',
      toColor: '#334155',
      macroReactantsText: 'İki tamamen berrak, renksiz tuz ve peroksit çözeltisi masadadır.',
      macroProductsText: 'Koşullara bağlı olarak zamanla az miktarda O₂ kabarcığı ve ince taneli gri-siyah metalik gümüş katısı oluşabilir; nötr ortamda tepkime yavaştır.',
    },

    // 11. Cu(NO3)2 + H2O2
    'Cu(NO3)2|H2O2': {
      title: 'Bakır(II) katalizli peroksit bozunması',
      gasNote: 'O₂ oluşur, ancak ilk kısmı çözeltide çözünür; kabarcıklar geç ve seyrek görünür. Kısa sürede kabarcık görmemek, gaz oluşmadığı anlamına gelmez.',
      canonical: 'C — Yükseltgenme–indirgenme tepkimesi',
      typeCategories: ["redox"],
      pedagogicalNote: "Cu²⁺ iyonları katalizörlüğünde hidrojen peroksit yükseltgenme–indirgenme basamaklarıyla oksijen gazı ve suya ayrışır. Cu²⁺ katalizördür; tepkime sonunda çözeltide korunur ve ürün olarak sayılmaz.",
      typeCategory: 'redox',
      eq: '2H₂O₂(suda) —[Cu²⁺]→ 2H₂O(s) + O₂(g)↑',
      netIonic: '2H₂O₂(suda) → 2H₂O(s) + O₂(g)↑ (Cu²⁺ katalizör; tükenmez, korunan tür)',
      spectators: 'NO₃⁻(suda)',
      catalyst: 'Cu²⁺(suda) — katalizör, korunan tür (ürün değil)',
      products: '2H₂O(s) + O₂(g) · gaz kabarcıkları',
      mainProductSymbol: 'O₂ + 2H₂O',
      obs: ['gas'],
      macroReactantsText: 'Mavi bakır çözeltisi ile renksiz peroksit çözeltisi hazırlanmıştır.',
      macroProductsText: 'Maddeler birleştiğinde mavi renk korunur; çözelti içerisinden O₂ gaz kabarcıkları yükselir.',
    },

    // 12. KI + Pb(NO3)2
    'KI|Pb(NO3)2': {
      title: '"Altın yağmuru" kurşun(II) iyodür çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Pb²⁺ ve I⁻ iyonları birleşerek sarı kurşun(II) iyodür (PbI₂) katısını çöktürür. PbI₂ suda az çözünür: çökeltinin bir bölümü çözünmüş iyonlar hâlinde çözeltide bulunur.",
      typeCategory: 'ppt',
      eq: 'Pb(NO₃)₂(suda) + 2KI(suda) → PbI₂(k)↓ · sarı + 2KNO₃(suda)',
      netIonic: 'Pb²⁺(suda) + 2I⁻(suda) → PbI₂(k)↓ · sarı',
      spectators: 'K⁺(suda) ve NO₃⁻(suda)',
      products: 'PbI₂(k) · sarı çökelti + 2KNO₃(suda)',
      mainProductSymbol: 'PbI₂(k)',
      colorEnd: 'sarı çökelti; üstteki çözelti renksiz', obs: ['precipitate', 'color'],
      precipColor: '#f5c318',
      toColor: '#fef08a',
      macroReactantsText: 'İki beherde de tamamen şeffaf, berrak ve renksiz iki tuz çözeltisi yer alır.',
      macroProductsText: 'İki berrak sıvı karıştırıldığında sarı renkli katı çökelti oluşur.',
    },

    // 13. AgNO3 + KI
    'AgNO3|KI': {
      title: 'Gümüş iyodür sarı çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Ag⁺ ve I⁻ iyonları bir araya geldiğinde suda çok az çözünen açık sarı AgI katısı çökelir.",
      typeCategory: 'ppt',
      eq: 'AgNO₃(suda) + KI(suda) → AgI(k)↓ · soluk sarı + KNO₃(suda)',
      netIonic: 'Ag⁺(suda) + I⁻(suda) → AgI(k)↓ · sarı',
      spectators: 'K⁺(suda) ve NO₃⁻(suda)',
      products: 'AgI(k) · soluk sarı çökelti + KNO₃(suda)',
      mainProductSymbol: 'AgI(k)',
      colorEnd: 'soluk sarı çökelti; üstteki çözelti renksiz', obs: ['precipitate', 'color'],
      precipColor: '#fde047',
      toColor: '#fef9c3',
      macroReactantsText: 'İki renksiz, berrak ve şeffaf çözelti deney için hazırlanmıştır.',
      macroProductsText: 'Sıvılar karıştığında açık sarı renkli katı AgI çökeltisi oluşur.',
    },

    // 14. Cu(NO3)2 + KI
    'Cu(NO3)2|KI': {
      title: 'Bakır(II) - iyodür yükseltgenme–indirgenme ve çökelme tepkimesi',
      canonical: 'C — Yükseltgenme–indirgenme tepkimesi ve A — Çökelme tepkimesi',
      typeCategories: ["redox","ppt"],
      pedagogicalNote: "Cu²⁺ iyonları Cu⁺ katyonuna indirgenirken I⁻ iyonları I₂ molekülüne yükseltgenir (Yükseltgenme–indirgenme); oluşan Cu⁺ ise iyodürle beyaz-krem CuI katısı olarak çöker (Çökelme).",
      typeCategory: 'redox',
      eq: '2Cu(NO₃)₂(suda) + 4KI(suda) → 2CuI(k)↓ · beyaz + I₂(suda) · kahverengi + 4KNO₃(suda)',
      netIonic: '2Cu²⁺(suda) + 4I⁻(suda) → 2CuI(k)↓ + I₂(suda)',
      spectators: 'K⁺(suda) ve NO₃⁻(suda)',
      products: '2CuI(k) · çökelti + I₂(suda) · kahverengi çözelti + 4KNO₃(suda)',
      mainProductSymbol: 'CuI(k) + I₂',
      colorEnd: 'koyu kahverengi çözelti ve dipte katı', obs: ['precipitate', 'color'],
      colorWhere: ['solution'],   // the colour is the I₂ in the solution; CuI is white-cream
      precipColor: '#e2e8f0',
      toColor: '#92400e',
      macroReactantsText: 'Açık mavi bakır çözeltisi ile renksiz iyodür çözeltisi masada bekler.',
      macroProductsText: 'Maddeler karıştığında çözeltinin rengi koyu kahverengiye döner ve dipte katı CuI çökeltisi birikir.',
    },

    // 15. HCl + Pb(NO3)2
    'HCl|Pb(NO3)2': {
      title: 'Kurşun(II) klorür beyaz çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Klorür (Cl⁻) ve kurşun (Pb²⁺) iyonları suda az çözünen beyaz PbCl₂ katısını çöktürür. PbCl₂ soğuk suda az, sıcak suda belirgin biçimde çözünür; çökelti ancak Pb²⁺ ve Cl⁻ derişimleri yeterince yüksekse oluşur. Çökeltinin bir bölümü çözünmüş iyonlar hâlinde çözeltide bulunur; iyon derişimi değişince (örneğin seyreltilince) çökelti miktarı artabilir veya azalabilir.",
      typeCategory: 'ppt',
      eq: 'Pb(NO₃)₂(suda) + 2HCl(suda) → PbCl₂(k)↓ · beyaz + 2HNO₃(suda)',
      netIonic: 'Pb²⁺(suda) + 2Cl⁻(suda) → PbCl₂(k)↓ · beyaz',
      spectators: 'H₃O⁺(suda) ve NO₃⁻(suda)',
      products: 'PbCl₂(k) · beyaz çökelti + 2HNO₃(suda)',
      mainProductSymbol: 'PbCl₂(k)',
      obs: ['precipitate'],
      precipColor: '#ffffff',
      macroReactantsText: 'İki berrak ve renksiz çözelti masada beklemektedir.',
      macroProductsText: 'Çözeltiler birleştiği anda beyaz bir PbCl₂ çökeltisi oluşur.',
    },

    // 16. CaCl2 + Pb(NO3)2
    'CaCl2|Pb(NO3)2': {
      title: 'Kalsiyum klorür ile kurşun(II) klorür çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Pb²⁺ ve Cl⁻ iyonları bir araya gelerek beyaz PbCl₂ kristallerini çöktürür. PbCl₂ suda az çözünür ve çözünürlüğü sıcaklıkla artar; çökelme için iyon derişimlerinin yeterince yüksek olması gerekir. Çökeltinin bir bölümü çözünmüş iyonlar hâlinde çözeltide bulunur.",
      typeCategory: 'ppt',
      eq: 'Pb(NO₃)₂(suda) + CaCl₂(suda) → PbCl₂(k)↓ · beyaz + Ca(NO₃)₂(suda)',
      netIonic: 'Pb²⁺(suda) + 2Cl⁻(suda) → PbCl₂(k)↓ · beyaz',
      spectators: 'Ca²⁺(suda) ve NO₃⁻(suda)',
      products: 'PbCl₂(k) · beyaz çökelti + Ca(NO₃)₂(suda)',
      mainProductSymbol: 'PbCl₂(k)',
      obs: ['precipitate'],
      precipColor: '#ffffff',
      macroReactantsText: 'İki berrak tuz çözeltisi deney masasında yer alır.',
      macroProductsText: 'Maddeler karıştığında beyaz bir PbCl₂ çökeltisi meydana gelir.',
    },

    // 17. NaOH + Pb(NO3)2
    'NaOH|Pb(NO3)2': {
      title: 'Kurşun(II) hidroksit beyaz çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Pb²⁺ iyonları NaOH çözeltisindeki hidroksit (OH⁻) iyonlarıyla birleşerek suda çok az çözünen beyaz Pb(OH)₂ katısını çöktürür (Çökelme). Bu adımda proton (H⁺) aktarımı olmadığı için tepkime asit–baz tepkimesi olarak sınıflandırılmaz.",
      typeCategory: 'ppt',
      eq: 'Pb(NO₃)₂(suda) + 2NaOH(suda) → Pb(OH)₂(k)↓ · beyaz + 2NaNO₃(suda)',
      netIonic: 'Pb²⁺(suda) + 2OH⁻(suda) → Pb(OH)₂(k)↓ · beyaz',
      spectators: 'Na⁺(suda) ve NO₃⁻(suda)',
      products: 'Pb(OH)₂(k) · beyaz çökelti + 2NaNO₃(suda)',
      mainProductSymbol: 'Pb(OH)₂(k)',
      obs: ['precipitate'],
      precipColor: '#ffffff',
      macroReactantsText: 'İki adet renksiz ve şeffaf çözelti deney için hazırdır.',
      macroProductsText: 'Maddeler birleştiğinde beyaz bir Pb(OH)₂ katısı çöker.',
    },

    // 18. NH3 + Pb(NO3)2
    'NH3|Pb(NO3)2': {
      title: 'Amonyak ile kurşun(II) hidroksit çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Süreç iki basamakta düşünülebilir. 1. basamak (asit–baz, proton aktarımı): NH₃(suda) + H₂O(s) ⇌ NH₄⁺(suda) + OH⁻(suda); zayıf baz amonyak sudan proton alarak az miktarda OH⁻ oluşturur. 2. basamak (çökelme): Pb²⁺(suda) + 2OH⁻(suda) → Pb(OH)₂(k); suda çok az çözünen beyaz katı çöker. Gözlenen ana değişim çökelme olduğu için deney çökelme tepkimesi olarak sınıflandırılır.",
      typeCategory: 'ppt',
      eq: 'Pb(NO₃)₂(suda) + 2NH₃(suda) + 2H₂O(s) → Pb(OH)₂(k)↓ · beyaz + 2NH₄NO₃(suda)',
      netIonic: 'Pb²⁺(suda) + 2NH₃(suda) + 2H₂O(s) → Pb(OH)₂(k)↓ · beyaz + 2NH₄⁺(suda)',
      spectators: 'NO₃⁻(suda)',
      products: 'Pb(OH)₂(k) · beyaz çökelti + 2NH₄NO₃(suda)',
      mainProductSymbol: 'Pb(OH)₂(k)',
      obs: ['precipitate'],
      precipColor: '#ffffff',
      macroReactantsText: 'Renksiz kurşun(II) nitrat çözeltisi ile renksiz amonyak çözeltisi bulunur.',
      macroProductsText: 'Karışım gerçekleştiğinde beyaz Pb(OH)₂ çökeltisi oluşur.',
    },

    // 19. Na2CO3 + Pb(NO3)2
    'Na2CO3|Pb(NO3)2': {
      title: 'Kurşun(II) karbonat beyaz çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Kurşun iyonları (Pb²⁺) karbonatla birleşerek suda çok az çözünen beyaz PbCO₃ katısını oluşturur.",
      typeCategory: 'ppt',
      eq: 'Pb(NO₃)₂(suda) + Na₂CO₃(k) → PbCO₃(k)↓ · beyaz + 2NaNO₃(suda)',
      netIonic: 'Pb²⁺(suda) + CO₃²⁻(suda) → PbCO₃(k)↓ · beyaz',
      spectators: 'Na⁺(suda) ve NO₃⁻(suda)',
      products: 'PbCO₃(k) · beyaz çökelti + 2NaNO₃(suda)',
      mainProductSymbol: 'PbCO₃(k)',
      obs: ['precipitate'],
      precipColor: '#ffffff',
      macroReactantsText: 'Renksiz kurşun nitrat çözeltisi ile beyaz katı çamaşır sodası tozu hazırlanmıştır.',
      macroProductsText: 'Maddeler birleştiğinde beyaz PbCO₃ çökeltisi oluşur.',
    },

    // 20. CaCO3 + HCl
    'CaCO3|HCl': {
      title: 'Kireç taşının asitle tepkimeye girerek çözünmesi',
      canonical: 'B — Asit–baz tepkimesi',
      typeCategories: ["acidbase"],
      pedagogicalNote: "Katı kalsiyum karbonat, hidroklorik asidin protonlarıyla tepkimeye girerek CO₂ gazı, su ve çözünmüş Ca²⁺ verir. HCl sınırlayıcıdır: {start:HCl} mmol H₃O⁺ yalnızca {reacted:CaCO3} mmol CaCO₃ ile tepkimeye girer. Asit bitince gaz çıkışı durur ve yaklaşık {solidLeft} mmol (≈ {solidLeftG} g) CaCO₃ beherde katı olarak kalır.",
      typeCategory: 'acidbase',
      eq: 'CaCO₃(k) + 2HCl(suda) → CaCl₂(suda) + CO₂(g)↑ + H₂O(s)',
      netIonic: 'CaCO₃(k) + 2H₃O⁺(suda) → Ca²⁺(suda) + CO₂(g)↑ + 3H₂O(s)',
      spectators: 'Cl⁻(suda)',
      products: 'CaCl₂(suda) + CO₂(g) + H₂O(s)',
      mainProductSymbol: 'CaCl₂ + CO₂ + H₂O',
      obs: ['gas'],
      macroReactantsText: 'Beyaz katı kireç taşı tozu ile berrak renksiz asit çözeltisi hazırlanmıştır.',
      macroProductsText: 'Asit kireç taşı tozuyla temas edince köpürme ve CO₂ kabarcıkları görülür. Asit tükenince gaz çıkışı durur; tozun büyük kısmı (≈ {solidLeftG} g) beherin dibinde çözünmeden kalır.',
    },

    // 21. AgNO3 + CaCO3
    'AgNO3|CaCO3': {
      title: 'Kireç taşı üzerinde gümüş karbonat çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Çözeltideki Ag⁺ katyonları katı yüzeyindeki karbonatla etkileşerek suda çok az çözünen Ag₂CO₃ katısını oluşturur.",
      typeCategory: 'ppt',
      eq: '2AgNO₃(suda) + CaCO₃(k) → Ag₂CO₃(k)↓ · soluk sarı + Ca(NO₃)₂(suda)',
      netIonic: '2Ag⁺(suda) + CaCO₃(k) → Ag₂CO₃(k)↓ + Ca²⁺(suda)',
      spectators: 'NO₃⁻(suda)',
      products: 'Ag₂CO₃(k) · soluk sarı yüzey çökeltisi + Ca(NO₃)₂(suda)',
      mainProductSymbol: 'Ag₂CO₃(k)',
      colorEnd: 'katı yüzeyinde soluk sarı-beyaz tabaka', obs: ['precipitate', 'color'],
      precipColor: '#fef08a',
      toColor: '#fef9c3',
      macroReactantsText: 'Berrak gümüş çözeltisi ile katı beyaz kireç taşı tozu birleştirilir.',
      macroProductsText: 'Katı taneciklerin yüzeyi soluk sarı-beyaz renkli Ag₂CO₃ tabakasıyla kaplanır.',
    },

    // 22. CaCO3 + Cu(NO3)2
    'CaCO3|Cu(NO3)2': {
      title: 'Kireç taşı - bakır yüzey tepkimesi',
      canonical: 'A — Çökelme tepkimesi ve B — Asit–baz tepkimesi',
      typeCategories: ["ppt","acidbase"],
      pedagogicalNote: "Cu²⁺ katyonları karbonat yüzeyinde suda çok az çözünen bazik bakır karbonat çökeleği oluşturur (Çökelme) ve hidroliz sonucu hafif CO₂ gazı çıkar (Asit–Baz).",
      typeCategory: 'ppt',
      eq: '2Cu(NO₃)₂(suda) + 2CaCO₃(k) + H₂O(s) → Cu₂CO₃(OH)₂(k)↓ · mavi-yeşil + 2Ca(NO₃)₂(suda) + CO₂(g)↑',
      netIonic: '2Cu²⁺(suda) + 2CaCO₃(k) + H₂O(s) → Cu₂CO₃(OH)₂(k)↓ + 2Ca²⁺(suda) + CO₂(g)↑',
      spectators: 'NO₃⁻(suda)',
      products: 'Cu₂CO₃(OH)₂(k) · mavi-yeşil tortu + CO₂(g) + 2Ca(NO₃)₂(suda)',
      mainProductSymbol: 'Cu₂CO₃(OH)₂(k)',
      colorEnd: 'katı yüzeyinde mavi-yeşil tabaka', obs: ['precipitate', 'color', 'gas'],
      precipColor: '#0d9488',
      toColor: '#0f766e',
      macroReactantsText: 'Mavi bakır çözeltisi ile beyaz katı kireç taşı tozu bulunur.',
      macroProductsText: 'Zamanla katı yüzeyinde mavi-yeşil bazik bakır karbonat tabakası oluşur ve hafif kabarcıklar görülür.',
    },

    // 23. HCl + NaOH
    'HCl|NaOH': {
      title: 'Kuvvetli asit - kuvvetli baz nötrleşmesi',
      canonical: 'B — Asit–baz tepkimesi',
      typeCategories: ["acidbase"],
      pedagogicalNote: "Kuvvetli asit ile kuvvetli bazın ekzotermik nötrleşme tepkimesidir. Net iyon tepkimesinde H₃O⁺ ve OH⁻ iyonları birleşerek yalnızca su oluşturur: H₃O⁺(suda) + OH⁻(suda) → 2H₂O(s). Na⁺ ve Cl⁻ seyirci iyonlardır; tepkimeye girmez, çözeltide ayrı ayrı kalır. Metinlerde geçen H⁺(suda), sulu çözeltideki H₃O⁺ iyonunun kısa gösterimidir.",
      typeCategory: 'acidbase',
      eq: 'HCl(suda) + NaOH(suda) → NaCl(suda) + H₂O(s)',
      netIonic: 'H₃O⁺(suda) + OH⁻(suda) → 2H₂O(s)',
      spectators: 'Na⁺(suda) ve Cl⁻(suda)',
      products: 'NaCl(suda) · ayrı Na⁺ ve Cl⁻ iyonları + H₂O(s)',
      mainProductSymbol: 'NaCl + H₂O',
      obs: [],
      macroReactantsText: 'Renksiz, şeffaf asit ve baz çözeltileri karıştırılmadan önce ayrı beherlerde oda sıcaklığında bulunur.',
      macroProductsText: 'Maddeler birleştiğinde renk değişimi, gaz çıkışı veya çökelti oluşmaz.',
    },

    // 24. HCl + NH3
    'HCl|NH3': {
      title: 'Asit - baz amonyum klorür nötrleşmesi',
      canonical: 'B — Asit–baz tepkimesi',
      typeCategories: ["acidbase"],
      pedagogicalNote: "Kuvvetli asit HCl, zayıf baz NH₃ molekülüne proton aktararak amonyum klorür (NH₄Cl) tuzu oluşturur.",
      typeCategory: 'acidbase',
      eq: 'HCl(suda) + NH₃(suda) → NH₄Cl(suda)',
      netIonic: 'H₃O⁺(suda) + NH₃(suda) → NH₄⁺(suda) + H₂O(s)',
      spectators: 'Cl⁻(suda)',
      products: 'NH₄Cl(suda)',
      mainProductSymbol: 'NH₄Cl',
      obs: [],
      macroReactantsText: 'İki berrak ve renksiz çözelti tepkime için hazır bekler.',
      macroProductsText: 'Görünür renk değişimi, gaz çıkışı veya çökelti oluşmaz.',
    },

    // 25. AgNO3 + HCl
    'AgNO3|HCl': {
      title: 'Gümüş klorür çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Ag⁺ ve Cl⁻ iyonları birleşerek suda çok az çözünen beyaz AgCl katısını çöktürür. AgCl tamamen çözünmez değildir; çökelti, iyon derişimleri çözünürlük sınırını aştığında oluşur ve çok az miktarı çözeltide kalır.",
      typeCategory: 'ppt',
      eq: 'AgNO₃(suda) + HCl(suda) → AgCl(k)↓ · beyaz + HNO₃(suda)',
      netIonic: 'Ag⁺(suda) + Cl⁻(suda) → AgCl(k)↓ · beyaz',
      spectators: 'H₃O⁺(suda) ve NO₃⁻(suda)',
      products: 'AgCl(k) · beyaz çökelti + HNO₃(suda)',
      mainProductSymbol: 'AgCl(k)',
      obs: ['precipitate'],
      precipColor: '#ffffff',
      macroReactantsText: 'Berrak renksiz gümüş nitrat ile berrak hidroklorik asit çözeltisi masada hazırdır.',
      macroProductsText: 'Sıvılar karıştığında beyaz, bulanık bir AgCl çökeltisi oluşur.',
    },

    // 26. Cu(NO3)2 + HCl
    'Cu(NO3)2|HCl': {
      title: 'Klorokompleks denge oluşumu ve renk değişimi',
      canonical: 'D — Kompleksleşme tepkimesi',
      typeCategories: ["complex"],
      pedagogicalNote: "Bakır(II) katyonları klorür ligandlarıyla sarı-yeşil renkli tetraklorokuprat(II) [CuCl₄]²⁻ koordinasyon kompleksini kurar.",
      typeCategory: 'complex',
      eq: '[Cu(H₂O)₆]²⁺(suda) · mavi + 4HCl(suda) ⇌ [CuCl₄]²⁻(suda) · yeşil/sarı + 4H₃O⁺(suda) + 2H₂O(s)',
      netIonic: 'Cu²⁺(suda) + 4Cl⁻(suda) ⇌ [CuCl₄]²⁻(suda)',
      spectators: 'NO₃⁻(suda) ve H₃O⁺(suda)',
      products: '[CuCl₄]²⁻(suda) · yeşil klorokompleks çözelti',
      mainProductSymbol: '[CuCl₄]²⁻',
      obs: ['color'],
      toColor: '#15803d',
      macroReactantsText: 'Açık mavi bakır çözeltisi ile renksiz asit çözeltisi masadadır.',
      macroProductsText: 'Çözeltiler birleştiğinde klorür iyonlarının ligand etkisiyle renk maviden yeşilimsi tona kayar; çökelti oluşmaz.',
    },

    // 27. HCl + Na2CO3
    'HCl|Na2CO3': {
      title: 'Asit - karbonat gaz çıkışı ve nötrleşme',
      canonical: 'B — Asit–baz tepkimesi',
      typeCategories: ["acidbase"],
      pedagogicalNote: "Karbonat, asitten proton alarak hidrojen karbonat iyonuna dönüşür. Yeterli asit bulunan bölgelerde CO₂ oluşabilir. Son karışımda kalan CO₃²⁻ ve oluşan HCO₃⁻ miktarları aktarım koşullarına bağlıdır. Bu sırada Na₂CO₃ tozu asidin içine döküldü: her tutam karbonat önce asit fazlası içine düşer ve iki basamak da yürür (CO₃²⁻(suda) + H₃O⁺(suda) → HCO₃⁻(suda) + H₂O(s), ardından HCO₃⁻(suda) + H₃O⁺(suda) → CO₂(g) + 2H₂O(s)). Oluşan CO₂'nin bir kısmı gaz olarak çıkar, bir kısmı çözeltide kalabilir. Asit bitince gaz çıkışı durur; artan karbonat çözünür ve CO₃²⁻ olarak çözeltide kalır.",
      // Pouring order changes the products: the other order has its own card (ORDER_CARDS).
      orderText: 'Na₂CO₃ tozu asidin içine döküldü · asit fazla olan bölgelerde CO₂ oluşur',
      orderNote: 'Karbonat, asitten proton alarak hidrojen karbonat iyonuna dönüşür. Yeterli asit bulunan bölgelerde CO₂ oluşabilir. Son karışımda kalan CO₃²⁻ ve oluşan HCO₃⁻ miktarları aktarım koşullarına bağlıdır.',
      typeCategory: 'acidbase',
      eq: 'Na₂CO₃(k) + HCl(suda) → NaHCO₃(suda) + NaCl(suda);  NaHCO₃(suda) + HCl(suda) → NaCl(suda) + H₂O(s) + CO₂(g)↑',
      netIonic: 'CO₃²⁻(suda) + H₃O⁺(suda) → HCO₃⁻(suda) + H₂O(s);  HCO₃⁻(suda) + H₃O⁺(suda) → CO₂(g)↑ + 2H₂O(s)',
      spectators: 'Na⁺(suda) ve Cl⁻(suda)',
      products: 'CO₂(g) · bir kısmı çözeltide kalır + NaCl(suda) + H₂O(s); artan CO₃²⁻(suda)',
      mainProductSymbol: 'NaCl + CO₂ + H₂O',
      obs: ['gas'],
      macroReactantsText: 'Renksiz berrak hidroklorik asit ile beyaz kristal toz formundaki sodyum karbonat hazır bekler.',
      macroProductsText: 'Toz asitle temas ettiği anda canlı kabarcıklar çıkar ve toz döküldükçe sürer. Oluşan CO₂’nin bir kısmı çözeltide kalabilir. Asit tükenince gaz çıkışı durur; fazla karbonat çözünür ve toz tamamen kaybolur.',
    },

    // 28. CaCl2 + NaOH
    'CaCl2|NaOH': {
      title: 'Kalsiyum hidroksit çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Ca²⁺ iyonları hidroksit (OH⁻) iyonlarıyla birleşerek beyaz Ca(OH)₂ katısını çöktürür (Çökelme); proton aktarımı olmadığı için asit–baz tepkimesi sayılmaz. Ca(OH)₂ suda az çözünür: çökelti ancak Ca²⁺ ve OH⁻ derişimleri yeterince yüksekse oluşur. Çökeltinin bir bölümü çözünmüş iyonlar hâlinde çözeltide bulunur; iyon derişimi değişince çökelti miktarı artabilir veya azalabilir. Çok seyreltik çözeltilerde bulanıklık görülmeyebilir.",
      typeCategory: 'ppt',
      eq: 'CaCl₂(suda) + 2NaOH(suda) → Ca(OH)₂(k)↓ · beyaz + 2NaCl(suda)',
      netIonic: 'Ca²⁺(suda) + 2OH⁻(suda) → Ca(OH)₂(k)↓ · beyaz',
      spectators: 'Na⁺(suda) ve Cl⁻(suda)',
      products: 'Ca(OH)₂(k) · beyaz çökelti + 2NaCl(suda)',
      mainProductSymbol: 'Ca(OH)₂(k)',
      obs: ['precipitate'],
      precipColor: '#ffffff',
      macroReactantsText: 'İki renksiz ve berrak çözelti masada beklemektedir.',
      macroProductsText: 'Karışım gerçekleştikten sonra çözeltide beyaz renkli Ca(OH)₂ çökeltisi belirir.',
    },

    // 29. AgNO3 + CaCl2
    'AgNO3|CaCl2': {
      title: 'Kalsiyum klorür ile gümüş klorür çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Gümüş ve klorür iyonları birleşince suda çok az çözünen beyaz AgCl katısı çökelir; çökelme, iyon derişimleri çözünürlük sınırını aştığında gerçekleşir.",
      typeCategory: 'ppt',
      eq: '2AgNO₃(suda) + CaCl₂(suda) → 2AgCl(k)↓ · beyaz + Ca(NO₃)₂(suda)',
      netIonic: 'Ag⁺(suda) + Cl⁻(suda) → AgCl(k)↓ · beyaz',
      spectators: 'Ca²⁺(suda) ve NO₃⁻(suda)',
      products: 'AgCl(k) · beyaz çökelti + Ca(NO₃)₂(suda)',
      mainProductSymbol: 'AgCl(k)',
      obs: ['precipitate'],
      precipColor: '#ffffff',
      macroReactantsText: 'İki renksiz, şeffaf tuz çözeltisi deney için hazırlanmıştır.',
      macroProductsText: 'Çözeltiler birleştiğinde beyaz AgCl çökeltisi oluşur.',
    },

    // 30. CaCl2 + Na2CO3
    'CaCl2|Na2CO3': {
      title: 'Kalsiyum karbonat çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Ca²⁺ ve CO₃²⁻ iyonları birleşerek beyaz CaCO₃ katısı halinde çöker.",
      typeCategory: 'ppt',
      eq: 'CaCl₂(suda) + Na₂CO₃(k) → CaCO₃(k)↓ · beyaz + 2NaCl(suda)',
      netIonic: 'Ca²⁺(suda) + CO₃²⁻(suda) → CaCO₃(k)↓ · beyaz',
      spectators: 'Na⁺(suda) ve Cl⁻(suda)',
      products: 'CaCO₃(k) · beyaz çökelti + 2NaCl(suda)',
      mainProductSymbol: 'CaCO₃(k)',
      obs: ['precipitate'],
      precipColor: '#ffffff',
      macroReactantsText: 'Berrak kalsiyum klorür çözeltisi ile beyaz sodyum karbonat tozu hazır bekler.',
      macroProductsText: 'Maddeler birleştiğinde beyaz CaCO₃ çökeltisi oluşur ve dipte birikir.',
    },

    // 31. AgNO3 + NaOH
    'AgNO3|NaOH': {
      title: 'Gümüş(I) oksit kahverengi-siyah çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Ag⁺ iyonları hidroksit (OH⁻) iyonlarıyla birleşir ve suda çok az çözünen kahverengi Ag₂O katısı hâlinde çöker (Çökelme). Proton aktarımı olmadığı için asit–baz tepkimesi olarak sınıflandırılmaz.",
      typeCategory: 'ppt',
      eq: '2AgNO₃(suda) + 2NaOH(suda) → Ag₂O(k)↓ · kahverengi-siyah + 2NaNO₃(suda) + H₂O(s)',
      netIonic: '2Ag⁺(suda) + 2OH⁻(suda) → Ag₂O(k)↓ + H₂O(s)',
      spectators: 'Na⁺(suda) ve NO₃⁻(suda)',
      products: 'Ag₂O(k) · kahverengi-siyah çökelti + 2NaNO₃(suda) + H₂O(s)',
      mainProductSymbol: 'Ag₂O(k)',
      colorEnd: 'kahverengi-siyah çökelti', obs: ['precipitate', 'color'],
      precipColor: '#451a03',
      toColor: '#78350f',
      macroReactantsText: 'İki renksiz, berrak sıvı deney için hazırlanmıştır.',
      macroProductsText: 'Maddeler karıştırıldığında koyu kahverengi/siyah renkli Ag₂O çökeltisi oluşur.',
    },

    // 32. Cu(NO3)2 + NaOH
    'Cu(NO3)2|NaOH': {
      title: 'Bakır(II) hidroksit çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Cu²⁺ iyonları NaOH çözeltisindeki OH⁻ iyonlarıyla birleşerek suda çok az çözünen açık mavi Cu(OH)₂ katısını çöktürür (Çökelme). Proton aktarımı olmadığı için asit–baz tepkimesi olarak sınıflandırılmaz.",
      typeCategory: 'ppt',
      eq: 'Cu(NO₃)₂(suda) + 2NaOH(suda) → Cu(OH)₂(k)↓ · açık mavi + 2NaNO₃(suda)',
      netIonic: 'Cu²⁺(suda) + 2OH⁻(suda) → Cu(OH)₂(k)↓ · açık mavi',
      spectators: 'Na⁺(suda) ve NO₃⁻(suda)',
      products: 'Cu(OH)₂(k) · açık mavi çökelti + 2NaNO₃(suda)',
      mainProductSymbol: 'Cu(OH)₂(k)',
      colorEnd: 'açık mavi çökelti', obs: ['precipitate', 'color'],
      precipColor: '#4fa9e3',
      toColor: '#1e40af',
      macroReactantsText: 'Açık mavi renkli bakır(II) nitrat çözeltisi ile renksiz sodyum hidroksit çözeltisi bulunur.',
      macroProductsText: 'Maddeler birleştiğinde berrak mavi çözeltide açık mavi bir çökelti oluşur.',
    },

    // 33. AgNO3 + NH3
    'AgNO3|NH3': {
      title: '[Ag(NH₃)₂]⁺ kompleks iyonu oluşumu',
      canonical: 'D — Kompleksleşme tepkimesi ve A — Çökelme tepkimesi',
      typeCategories: ["complex","ppt"],
      pedagogicalNote: "İlk damlalarda Ag₂O çökeltisi oluşur (Çökelme); amonyak fazlasında bu çökelti çözünerek berrak [Ag(NH₃)₂]⁺ koordinasyon kompleksine dönüşür (Kompleksleşme).",
      typeCategory: 'complex',
      eq: 'AgNO₃(suda) + 2NH₃(suda) ⇌ [Ag(NH₃)₂]NO₃(suda)',
      netIonic: 'Ag⁺(suda) + 2NH₃(suda) ⇌ [Ag(NH₃)₂]⁺(suda)',
      spectators: 'NO₃⁻(suda)',
      products: '[Ag(NH₃)₂]⁺(suda) · berrak kompleks çözelti',
      mainProductSymbol: '[Ag(NH₃)₂]⁺',
      colorEnd: 'bulanık, kahverengi karışım', obs: ['none'],
      macroReactantsText: 'İki berrak ve renksiz çözelti deney masasında hazırdır.',
      macroProductsText: 'Maddeler karıştırıldığında çözelti tamamen berrak ve renksiz kalır; kompleks iyon çözünür durumdadır.',
    },

    // 34. Cu(NO3)2 + NH3
    'Cu(NO3)2|NH3': {
      title: 'Tetraaminbakır(II) kompleks iyon oluşumu',
      canonical: 'D — Kompleksleşme tepkimesi ve A — Çökelme tepkimesi',
      typeCategories: ["complex","ppt"],
      pedagogicalNote: "Amonyak eklendiğinde önce açık mavi Cu(OH)₂ katısı çöker (Çökelme); amonyak ilavesiyle çökelti çözünerek koyu mavi [Cu(NH₃)₄]²⁺ kompleksine dönüşür (Kompleksleşme).",
      typeCategory: 'complex',
      eq: 'Cu(NO₃)₂(suda) + 4NH₃(suda) → [Cu(NH₃)₄](NO₃)₂(suda) · koyu mavi',
      netIonic: 'Cu²⁺(suda) + 4NH₃(suda) → [Cu(NH₃)₄]²⁺(suda) · koyu mavi',
      spectators: 'NO₃⁻(suda)',
      products: '[Cu(NH₃)₄]²⁺ (koyu mavi çözelti)',
      mainProductSymbol: '[Cu(NH₃)₄]²⁺',
      obs: ['color'],
      toColor: '#0a1d63',
      macroReactantsText: 'Açık mavi bakır(II) nitrat çözeltisi ile renksiz amonyak çözeltisi masada bekler.',
      macroProductsText: 'Amonyak eklendiğinde çözeltinin rengi koyu maviye döner; çökelti oluşmaz.',
    },

    // 35. AgNO3 + Na2CO3
    'AgNO3|Na2CO3': {
      title: 'Gümüş karbonat soluk sarı çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Ag⁺ katyonları karbonat ile birleşerek suda çok az çözünen sarımsı-beyaz Ag₂CO₃ katısını çöktürür.",
      typeCategory: 'ppt',
      eq: '2AgNO₃(suda) + Na₂CO₃(k) → Ag₂CO₃(k)↓ · soluk sarı + 2NaNO₃(suda)',
      netIonic: '2Ag⁺(suda) + CO₃²⁻(suda) → Ag₂CO₃(k)↓ · soluk sarı',
      spectators: 'Na⁺(suda) ve NO₃⁻(suda)',
      products: 'Ag₂CO₃(k) · soluk sarı çökelti + 2NaNO₃(suda)',
      mainProductSymbol: 'Ag₂CO₃(k)',
      colorEnd: 'soluk sarı-krem çökelti', obs: ['precipitate', 'color'],
      precipColor: '#fef08a',
      toColor: '#fef9c3',
      macroReactantsText: 'Renksiz gümüş nitrat çözeltisi ile katı beyaz sodyum karbonat tozu hazırlanmıştır.',
      macroProductsText: 'Maddeler birleştiğinde soluk sarı-krem renkli bir Ag₂CO₃ çökeltisi oluşur.',
    },

    // 36. Cu(NO3)2 + Na2CO3
    'Cu(NO3)2|Na2CO3': {
      title: 'Bazik bakır(II) karbonat çökelmesi ve gaz çıkışı',
      canonical: 'A — Çökelme tepkimesi ve B — Asit–baz tepkimesi',
      typeCategories: ["ppt","acidbase"],
      pedagogicalNote: "Bakır(II) iyonları yeşil renkli bazik bakır karbonat [Cu₂CO₃(OH)₂] katısını çöktürür (Çökelme); sulu ortamdaki hidroliz dengesi sonucu CO₂ gazı açığa çıkar (Asit–Baz).",
      typeCategory: 'ppt',
      eq: '2Cu(NO₃)₂(suda) + 2Na₂CO₃(k) + H₂O(s) → Cu₂CO₃(OH)₂(k)↓ · mavi-yeşil + 4NaNO₃(suda) + CO₂(g)↑',
      netIonic: '2Cu²⁺(suda) + 2CO₃²⁻(suda) + H₂O(s) → Cu₂CO₃(OH)₂(k)↓ + CO₂(g)↑',
      spectators: 'Na⁺(suda) ve NO₃⁻(suda)',
      products: 'Cu₂CO₃(OH)₂(k) · mavi-yeşil çökelti + CO₂(g) + 4NaNO₃(suda)',
      mainProductSymbol: 'Cu₂CO₃(OH)₂(k)',
      colorEnd: 'mavi-yeşil çökelti', obs: ['precipitate', 'gas', 'color'],
      precipColor: '#0d9488',
      toColor: '#0f766e',
      macroReactantsText: 'Berrak mavi bakır(II) nitrat çözeltisi ile beyaz sodyum karbonat tozu masadadır.',
      macroProductsText: 'Karışımda mavi-yeşil renkli katı çökelti oluşur ve az miktarda gaz kabarcığı gözlenir.',
    }
  };

  /* ----------------- 5. KOŞULA BAĞLI KART METİNLERİ -----------------
     For pairs whose outcome depends on the amount ratio, each virtual condition has its own
     card fields (answer key `obs`, equation, texts). The first condition is the default and
     uses the real 50 mL × 0,10 M amounts; its object also becomes REACTION_PAIRS[key].
     Amounts in the texts are placeholders filled from the stoichiometry engine:
     {start:ID} {free:ID} {reacted:ID} mmol, {ppt} {complex} {gas} mmol, {solidLeft} mmol, {solidLeftG} g.
  ---------------------------------------------------------------------- */
  var REACTION_VARIANTS = {
    'Cu(NO3)2|NH3': {
      limited: {
        title: 'Bakır(II) hidroksit çökelmesi (sınırlı amonyak)',
        canonical: 'A — Çökelme tepkimesi',
        typeCategories: ['ppt'], typeCategory: 'ppt',
        pedagogicalNote: 'Amonyak zayıf bir bazdır (NH₃(suda) + H₂O(s) ⇌ NH₄⁺(suda) + OH⁻(suda)). Kompleks için Cu²⁺ : NH₃ = 1 : 4 gerekir; beherde ise {start:Cu(NO3)2} mmol Cu²⁺ ve yalnızca {start:NH3} mmol NH₃ vardır, yani NH₃ sınırlayıcıdır. Oluşan OH⁻ iyonları Cu²⁺ ile açık mavi Cu(OH)₂ çökeltisi verir; Cu²⁺ iyonlarının bir kısmı çözeltide kalır. Amonyak miktarı arttıkça çökelti kısmen veya büyük ölçüde çözünerek koyu mavi kompleks iyon oluşturabilir (Fazla NH₃ koşulu). Gerçek dağılım çökelme, asit–baz ve kompleksleşme dengelerine bağlıdır; gösterilen miktarlar öğretim modeline aittir.',
        eq: 'Cu(NO₃)₂(suda) + 2NH₃(suda) + 2H₂O(s) → Cu(OH)₂(k)↓ · açık mavi + 2NH₄NO₃(suda)',
        netIonic: 'Cu²⁺(suda) + 2NH₃(suda) + 2H₂O(s) → Cu(OH)₂(k)↓ + 2NH₄⁺(suda)',
        spectators: 'NO₃⁻(suda)',
        products: 'Cu(OH)₂(k) · açık mavi + NH₄⁺(suda); artan Cu²⁺(suda)',
        mainProductSymbol: 'Cu(OH)₂',
        colorEnd: 'açık mavi çökelti, üstte soluk mavi çözelti', obs: ['precipitate', 'color'], colorWhere: ['precipitate'], precipColor: '#4fa9e3', toColor: null,
        macroProductsText: 'Amonyak eklendikçe açık mavi Cu(OH)₂ çökeltisi oluşur. NH₃ yetersiz olduğu için çökelti çözünmez ve koyu mavi renk oluşmaz; üstteki çözelti artan Cu²⁺ nedeniyle soluk mavi kalır.',
        scenarioExtra: 'Sınırlı NH₃ koşulu: iki çözelti de 50 mL × 0,10 M (Cu²⁺ : NH₃ = 1 : 1).'
      },
      excess: {
        title: '[Cu(NH₃)₄]²⁺ kompleks iyonu oluşumu (fazla amonyak)',
        canonical: 'D — Kompleksleşme tepkimesi ve A — Çökelme tepkimesi',
        typeCategories: ['complex', 'ppt'], typeCategory: 'complex',
        pedagogicalNote: 'Bu sanal koşulda amonyak 0,50 M’dir: {start:NH3} mmol NH₃, {start:Cu(NO3)2} mmol Cu²⁺ için gereken 20 mmol’ü aşar. İlk eklenen NH₃ önce açık mavi Cu(OH)₂ çöktürür (çökelme). Amonyak miktarı arttıkça çökelti kısmen veya büyük ölçüde çözünerek koyu mavi kompleks iyon oluşturabilir (kompleksleşme); artan NH₃ çözeltide kalır. Kompleksleşme bir dengedir; seyreltme ya da asit eklenmesi dengeyi geri kaydırır. Gösterilen miktarlar öğretim modeline aittir; ölçülmüş denge değeri değildir.',
        eq: 'Cu(NO₃)₂(suda) + 4NH₃(suda) ⇌ [Cu(NH₃)₄](NO₃)₂(suda) · koyu mavi',
        netIonic: 'Cu²⁺(suda) + 4NH₃(suda) ⇌ [Cu(NH₃)₄]²⁺(suda)',
        spectators: 'NO₃⁻(suda)',
        products: '[Cu(NH₃)₄]²⁺(suda) · koyu mavi; artan NH₃(suda)',
        mainProductSymbol: '[Cu(NH₃)₄]²⁺',
        colorEnd: 'berrak koyu mavi çözelti', solidDuring: 'açık mavi çökelti', obs: ['precipitate', 'color'], colorWhere: ['solution', 'precipitate'], precipColor: '#4fa9e3', toColor: '#0a1d63',
        macroProductsText: 'İlk amonyak damlalarıyla açık mavi Cu(OH)₂ çökeltisi görülür. Amonyak eklenmeye devam ettikçe çökelti çözünür ve çözelti koyu mavi renge döner.',
        scenarioExtra: 'Fazla NH₃ sanal koşulu: NH₃ 50 mL × 0,50 M, Cu(NO₃)₂ 50 mL × 0,10 M.',
        // The teacher's own feedback words for this experiment (explanation-feedback.js).
        evidenceWords: { color: 'Koyu mavi renk oluşumunu', link: 'bakır(II) iyonlarının amonyakla farklı bir kompleks iyonu oluşturmasıyla' },
        // Cu(NO₃)₂ poured into the excess NH₃: every drop meets NH₃ in excess, no Cu(OH)₂ forms.
        whenFirst: { NH3: {
          canonical: 'D — Kompleksleşme tepkimesi',
          typeCategories: ['complex'], typeCategory: 'complex',
          pedagogicalNote: 'Bu sanal koşulda amonyak 0,50 M’dir: {start:NH3} mmol NH₃, {start:Cu(NO3)2} mmol Cu²⁺ için gereken 20 mmol’ü aşar. Cu(NO₃)₂ çözeltisi fazla amonyağın içine döküldüğü için her damla NH₃ fazlasıyla karşılaşır; belirgin Cu(OH)₂ çökeltisi oluşmaz ve Cu²⁺ büyük ölçüde koyu mavi kompleks iyona dönüşür; artan NH₃ çözeltide kalır. Aktarım sırası ters olsaydı (NH₃ Cu²⁺ üzerine) önce geçici bir çökelti görülürdü. Kompleksleşme bir dengedir; seyreltme ya da asit eklenmesi dengeyi geri kaydırır. Gösterilen miktarlar öğretim modeline aittir.',
          netIonic: 'Cu²⁺(suda) + 4NH₃(suda) ⇌ [Cu(NH₃)₄]²⁺(suda)',
          colorEnd: 'berrak koyu mavi çözelti', obs: ['color'], precipColor: null,
          macroProductsText: 'Cu(NO₃)₂ çözeltisi amonyağın içine damladıkça her damla hemen koyu maviye döner. NH₃ fazlası olduğu için çökelti görülmez; çözelti berrak ve koyu mavidir.'
        } }
      }
    },
    'AgNO3|NH3': {
      limited: {
        title: 'Gümüş(I) oksit çökelmesi (sınırlı amonyak)',
        canonical: 'A — Çökelme tepkimesi',
        typeCategories: ['ppt'], typeCategory: 'ppt',
        pedagogicalNote: 'Amonyak çözeltisindeki OH⁻ iyonları Ag⁺ ile kahverengi Ag₂O çökeltisi verir. Berrak [Ag(NH₃)₂]⁺ kompleksi için Ag⁺ : NH₃ = 1 : 2 gerekir; beherde ise {start:AgNO3} mmol Ag⁺ ve {start:NH3} mmol NH₃ vardır (1 : 1). NH₃ yetmediği için Ag₂O çökeltisi kalır ve çözelti berraklaşmaz. Amonyak miktarı arttıkça çökelti kısmen veya büyük ölçüde çözünerek kompleks iyon oluşturabilir (Fazla NH₃ koşulu). Gösterilen miktarlar öğretim modeline aittir.',
        eq: '2AgNO₃(suda) + 2NH₃(suda) + H₂O(s) → Ag₂O(k)↓ · kahverengi + 2NH₄NO₃(suda)',
        netIonic: '2Ag⁺(suda) + 2NH₃(suda) + H₂O(s) → Ag₂O(k)↓ + 2NH₄⁺(suda)',
        spectators: 'NO₃⁻(suda)',
        products: 'Ag₂O(k) · kahverengi + NH₄⁺(suda)',
        mainProductSymbol: 'Ag₂O',
        colorEnd: 'bulanık, kahverengi karışım', obs: ['precipitate', 'color'], precipColor: '#451a03', toColor: '#78350f',
        macroProductsText: 'Amonyak eklendiğinde berrak çözeltide kahverengi Ag₂O çökeltisi oluşur. NH₃ yetersiz olduğu için çökelti çözünmez; karışım bulanık ve kahverengi kalır.',
        scenarioExtra: 'Sınırlı NH₃ koşulu: iki çözelti de 50 mL × 0,10 M (Ag⁺ : NH₃ = 1 : 1).'
      },
      excess: {
        title: '[Ag(NH₃)₂]⁺ kompleks iyonu oluşumu (fazla amonyak)',
        canonical: 'D — Kompleksleşme tepkimesi ve A — Çökelme tepkimesi',
        typeCategories: ['complex', 'ppt'], typeCategory: 'complex',
        pedagogicalNote: 'Bu sanal koşulda amonyak 0,50 M’dir: {start:NH3} mmol NH₃, {start:AgNO3} mmol Ag⁺ için gereken 10 mmol’ü aşar. İlk damlalarda kahverengi Ag₂O çöker (çökelme). Amonyak miktarı arttıkça çökelti kısmen veya büyük ölçüde çözünerek berrak ve renksiz [Ag(NH₃)₂]⁺ kompleks iyonunu oluşturabilir (kompleksleşme); artan NH₃ çözeltide kalır. Gösterilen miktarlar öğretim modeline aittir; ölçülmüş denge değeri değildir.',
        eq: 'AgNO₃(suda) + 2NH₃(suda) ⇌ [Ag(NH₃)₂]NO₃(suda)',
        netIonic: 'Ag⁺(suda) + 2NH₃(suda) ⇌ [Ag(NH₃)₂]⁺(suda)',
        spectators: 'NO₃⁻(suda)',
        products: '[Ag(NH₃)₂]⁺(suda) · berrak kompleks çözelti; artan NH₃(suda)',
        mainProductSymbol: '[Ag(NH₃)₂]⁺',
        colorEnd: 'berrak, renksiz çözelti', solidDuring: 'kahverengi çökelti', obs: ['precipitate', 'color'], colorWhere: ['precipitate'], precipColor: '#451a03', toColor: null,
        macroProductsText: 'İlk amonyak damlalarıyla kahverengi Ag₂O bulanıklığı görülür. Amonyak eklenmeye devam ettikçe çökelti çözünür; son çözelti berrak ve renksizdir.',
        scenarioExtra: 'Fazla NH₃ sanal koşulu: NH₃ 50 mL × 0,50 M, AgNO₃ 50 mL × 0,10 M.',
        // AgNO₃ poured into the excess NH₃: Ag⁺ meets NH₃ in excess, no Ag₂O forms.
        whenFirst: { NH3: {
          canonical: 'D — Kompleksleşme tepkimesi',
          typeCategories: ['complex'], typeCategory: 'complex',
          pedagogicalNote: 'Bu sanal koşulda amonyak 0,50 M’dir: {start:NH3} mmol NH₃, {start:AgNO3} mmol Ag⁺ için gereken 10 mmol’ü aşar. AgNO₃ çözeltisi fazla amonyağın içine döküldüğü için her damla NH₃ fazlasıyla karşılaşır; belirgin Ag₂O çökeltisi oluşmaz ve Ag⁺ büyük ölçüde berrak, renksiz [Ag(NH₃)₂]⁺ kompleks iyonuna dönüşür; artan NH₃ çözeltide kalır. Gösterilen miktarlar öğretim modeline aittir. Gözle görülen bir değişim olmaması tepkime olmadığı anlamına gelmez. Aktarım sırası ters olsaydı (NH₃ Ag⁺ üzerine) önce geçici kahverengi bir çökelti görülürdü.',
          netIonic: 'Ag⁺(suda) + 2NH₃(suda) ⇌ [Ag(NH₃)₂]⁺(suda)',
          obs: ['none'], precipColor: null,
          macroProductsText: 'AgNO₃ çözeltisi amonyağın içine damladığında bulanıklık veya renk oluşmaz; karışım berrak ve renksiz kalır. Değişim gözle görülmese de Ag⁺ iyonları kompleks iyona dönüşür.'
        } }
      }
    },
    'Cu(NO3)2|HCl': {
      dilute: {
        title: 'Bakır(II) nitrat ve seyreltik HCl: belirgin tepkime yok',
        canonical: 'E — Bu koşullarda belirgin bir tepkime gözlenmez',
        typeCategories: ['none'], typeCategory: 'none',
        pedagogicalNote: 'Karışımda Cl⁻ derişimi yalnızca 0,05 M’dir. [CuCl₄]²⁻ klorokompleksi ancak çok yüksek klorür derişiminde (birkaç mol/L) belirgin miktarda oluşur. Bu koşulda Cu²⁺(suda) ve Cl⁻(suda) iyonları ayrı ayrı kalır ve mavi renk korunur. Kompleksleşmenin derişime bağlı bir denge olduğunu görmek için Derişik HCl koşulunu dene.',
        eq: 'Cu(NO₃)₂ ve HCl karıştırıldı; bu koşulda belirgin bir değişim gözlenmez, iyonlar ayrı kalır (denklem yazılmaz).',
        conditionNote: 'Cu²⁺ ile Cl⁻ arasındaki klorokompleks dengesi derişime bağlıdır; bu seyreltik koşulda denge büyük ölçüde Cu²⁺(suda) tarafındadır. Derişik HCl koşulunda renk yeşile kayar.',
        netIonic: 'Bu koşulda net iyon denklemi yazılmaz; Cu²⁺(suda), NO₃⁻(suda), H₃O⁺(suda) ve Cl⁻(suda) serbest kalır.',
        spectators: 'Tüm iyonlar: Cu²⁺, NO₃⁻, H₃O⁺ ve Cl⁻ (suda)',
        products: 'Cu²⁺(suda), NO₃⁻(suda), H₃O⁺(suda) ve Cl⁻(suda) iyonlarının karışımı',
        mainProductSymbol: 'Belirgin değişim yok',
        obs: ['none'], toColor: null,
        macroProductsText: 'Çözeltiler karışır; renk mavi kalır (seyrelme nedeniyle biraz açılır). Gaz, çökelti veya yeşil renk gözlenmez.',
        scenarioExtra: 'Seyreltik koşul: iki çözelti de 50 mL × 0,10 M; karışımda [Cl⁻] = 0,05 M.'
      },
      concentrated: {
        title: 'Klorokompleks denge oluşumu ve renk değişimi (derişik HCl)',
        canonical: 'D — Kompleksleşme tepkimesi',
        typeCategories: ['complex'], typeCategory: 'complex',
        pedagogicalNote: 'Bu sanal koşulda HCl 6,0 M’dir; karışımda Cl⁻ derişimi yaklaşık 3 M olur. Bu yüksek klorür derişiminde Cu²⁺ iyonlarının bir kısmı sarı-yeşil [CuCl₄]²⁻ klorokompleksine dönüşür (yaklaşık {complex} mmol). Kalan {free:Cu(NO3)2} mmol mavi Cu²⁺ ile karışınca renk yeşile kayar. Bu dönüşüm oranı öğretim modelinin bir varsayımıdır; ölçülmüş bir denge değeri ya da verim değildir. Denge tersinirdir: çözelti suyla seyreltilirse renk yeniden maviye döner.',
        eq: '[Cu(H₂O)₆]²⁺(suda) · mavi + 4Cl⁻(suda) ⇌ [CuCl₄]²⁻(suda) · sarı-yeşil + 6H₂O(s)',
        netIonic: 'Cu²⁺(suda) + 4Cl⁻(suda) ⇌ [CuCl₄]²⁻(suda)',
        spectators: 'NO₃⁻(suda) ve H₃O⁺(suda)',
        products: '[CuCl₄]²⁻(suda) · sarı-yeşil ve kalan Cu²⁺(suda)',
        mainProductSymbol: '[CuCl₄]²⁻',
        colorEnd: 'sarı-yeşil çözelti', obs: ['color'], toColor: '#15803d',
        macroProductsText: 'Derişik asit eklendiğinde mavi renk yeşile kayar; çökelti oluşmaz. Karışım suyla seyreltilirse renk yeniden maviye döner.',
        scenarioExtra: 'Derişik HCl sanal koşulu: HCl 50 mL × 6,0 M (karışımda Cl⁻ ≈ 3 M); seyrelme ısısı ihmal edilir. Derişik HCl aşındırıcıdır ve çeker ocakta kullanılır.'
      }
    }
  };
  /* Pairs without virtual conditions whose products depend on the pouring order. Keyed by the
     reagent in beaker 1 when it is NOT the default first one; fields override the pair's card. */
  var ORDER_CARDS = {
    'HCl|Na2CO3': {
      // HCl poured onto the solid carbonate: carbonate stays in excess, mostly HCO₃⁻ forms.
      Na2CO3: {
        pedagogicalNote: 'Karbonat, asitten proton alarak hidrojen karbonat iyonuna dönüşür. Yeterli asit bulunan bölgelerde CO₂ oluşabilir. Son karışımda kalan CO₃²⁻ ve oluşan HCO₃⁻ miktarları aktarım koşullarına bağlıdır. Bu sırada HCl karbonatın üzerine döküldü: karbonat fazlada kaldığı için H₃O⁺ iyonlarının çoğu yalnızca birinci basamağı yürütür (CO₃²⁻(suda) + H₃O⁺(suda) → HCO₃⁻(suda) + H₂O(s)) ve oluşan HCO₃⁻ çözeltide kalır. Yalnızca asidin döküldüğü noktada, asit kısa süre fazla olduğu için az miktarda CO₂ çıkar.',
        orderText: 'HCl karbonatın üzerine döküldü · karbonat fazla, çoğunlukla HCO₃⁻ oluşur',
        eq: 'Na₂CO₃(k) + HCl(suda) → NaHCO₃(suda) + NaCl(suda);  asidin döküldüğü yerde az miktarda: NaHCO₃(suda) + HCl(suda) → NaCl(suda) + H₂O(s) + CO₂(g)↑',
        products: 'HCO₃⁻(suda) + NaCl(suda); az CO₂(g); artan CO₃²⁻(suda)',
        mainProductSymbol: 'NaHCO₃ + NaCl',
        macroProductsText: 'Asit tozun üzerine döküldüğünde yalnızca kısa ve zayıf bir kabarma görülür; toz çözünür. Karbonat fazla olduğu için oluşan HCO₃⁻ çözeltide kalır ve çok az CO₂ çıkar.'
      }
    }
  };
  var orderCache = {};
  function orderCard(key, first) {
    var spec = ORDER_CARDS[key], order = defaultOrder(key);
    if (!spec || !first || first === order[0] || !spec[first]) return null;
    var cacheKey = key + '|' + first;
    if (!orderCache[cacheKey]) {
      var rest = order[0], rx = Object.assign({}, REACTION_PAIRS[key], spec[first], { pourFirst: first });
      delete rx._tpl; delete rx.macroProductsBase;   // re-template from this order's own texts
      orderCache[cacheKey] = rx;   // cached first: the temperature pass reads the card back
      applyTemperature(rx, first, rest);
    }
    return orderCache[cacheKey];
  }
  var PRISTINE_PAIRS = {};
  Object.keys(REACTION_VARIANTS).forEach(function(key) { PRISTINE_PAIRS[key] = REACTION_PAIRS[key]; });
  var variantCache = {};
  function variantIds(key) { return REACTION_VARIANTS[key] ? Object.keys(REACTION_VARIANTS[key]) : null; }
  // `first` = the reagent in beaker 1 (the other is poured into it). A variant may override
  // its answer key for one pouring order (whenFirst), e.g. metal salt poured into excess NH₃.
  function buildVariant(key, id, first) {
    var ids = variantIds(key); if (ids.indexOf(id) < 0) id = ids[0];
    var spec = REACTION_VARIANTS[key][id], order = defaultOrder(key);
    var override = spec.whenFirst && first && spec.whenFirst[first] && first !== order[0] ? spec.whenFirst[first] : null;
    if (override) order = [order[1], order[0]];
    var cacheKey = key + '|' + id + (override ? '|' + first + '-first' : '');
    if (!variantCache[cacheKey]) {
      var base = Object.assign({}, spec); delete base.whenFirst;
      var rx = Object.assign({}, PRISTINE_PAIRS[key], base, override || {}, { condition: id, pourFirst: order[0] });
      // Cached before the temperature/amount pass: that pass runs the stoichiometry engine,
      // which reads this card's obs and colours back through getReaction.
      variantCache[cacheKey] = rx;
      applyTemperature(rx, order[0], order[1], id);
    }
    return variantCache[cacheKey];
  }

  /* ----------------- YARDIMCI FONKSİYONLAR ----------------- */
  function getReagent(id) {
    if (!id) return null;
    for (var i = 0; i < REAGENTS.length; i++) {
      if (REAGENTS[i].id === id) return REAGENTS[i];
    }
    return null;
  }

  /* Pairs with no defined reaction card. A missing visible sign is not proof that nothing
     changes: each pair was checked for acid–base equilibria, solubility and slow processes,
     and the ones that depend on conditions carry a short note for the learner. */
  var NO_VISIBLE_CHANGE_GENERAL = 'Görünür bir belirti olmaması, hiçbir kimyasal değişim olmadığını kanıtlamaz; küçük denge kaymaları veya çok yavaş süreçler gözle fark edilmeyebilir.';
  // Teacher review: the standard result sentence for every pair without a visible sign.
  var NO_VISIBLE_CHANGE_RESULT = 'Bu koşullarda ve gözlem süresinde belirgin kimyasal değişim göstergesi saptanmadı. Bu sonuç tepkimenin hiç gerçekleşmediğini kanıtlamaz.';
  // Teacher review: kept for the teacher only, never shown to the student.
  var NO_VISIBLE_CHANGE_TEACHER_NOTES = {
    'CaCO3|Pb(NO3)2': 'Katı yüzeyinde olası dönüşüm: PbCO₃, CaCO₃’ten çok daha az çözündüğü için Pb²⁺ iyonları yavaşça PbCO₃’e dönüşebilir (Pb²⁺(suda) + CaCO₃(k) ⇌ PbCO₃(k) + Ca²⁺(suda)). İki katı da beyaz olduğundan bu değişim gözle ayırt edilemez.'
  };
  var NO_VISIBLE_CHANGE_NOTES = {
    'NH3|NaHCO3': 'NH₃ ile HCO₃⁻ arasında koşula bağlı bir proton aktarımı dengesi vardır: NH₃(suda) + HCO₃⁻(suda) ⇌ NH₄⁺(suda) + CO₃²⁻(suda). Denge tamamlanmaz ve konumu derişime bağlıdır; tepkenlerin yalnızca bir kısmı dönüşür. Bu değişim gaz, çökelti veya renk oluşturmadığı için gözle fark edilmez.',
    'CaCl2|NH3': 'Amonyak suda az miktarda OH⁻ oluşturur (NH₃(suda) + H₂O(s) ⇌ NH₄⁺(suda) + OH⁻(suda)). Bu derişimde OH⁻ miktarı Ca(OH)₂ çökmesine yetmez; çökelme için iyon derişimlerinin yeterince yüksek olması gerekir. Çok derişik çözeltilerde hafif bulanıklık görülebilir.',
    'NH3|NaOH': 'NaOH’ten gelen OH⁻ iyonları NH₃(suda) + H₂O(s) ⇌ NH₄⁺(suda) + OH⁻(suda) dengesini sola kaydırır. Gözle görülür bir belirti oluşmaz; çözeltide daha fazla NH₃ molekülü hâlinde kalır.',
    'HCl|KI': 'Asidik iyodür çözeltisi havadaki O₂ ile çok yavaş yükseltgenebilir ve saatler içinde hafifçe sararabilir. Deney süresinde belirgin bir değişim gözlenmez.',
    'H2O2|NH3': 'Bazik ortam H₂O₂’nin O₂ ve suya bozunmasını yavaşça hızlandırabilir. Bu senaryonun süresinde belirgin kabarcık oluşmaz.',
    'H2O2|Na2CO3': 'Bazik karbonat çözeltisi H₂O₂’nin O₂ ve suya bozunmasını yavaşça hızlandırabilir. Bu senaryonun süresinde belirgin kabarcık oluşmaz.',
    'H2O2|NaHCO3': 'Hafif bazik sodyum hidrojen karbonat çözeltisinde H₂O₂ çok yavaş bozunabilir. Bu senaryonun süresinde belirgin kabarcık oluşmaz.',
    'NH3|Na2CO3': 'İki madde de bazdır; aralarında belirgin proton aktarımı olmaz. CO₃²⁻ ve NH₃’ün suyla kurduğu dengeler birbirini bir miktar bastırır, ancak gözle görülür bir belirti oluşmaz.',
    'CaCO3|CaCl2': 'Çözeltideki Ca²⁺ iyonları (ortak iyon) CaCO₃’ün zaten çok düşük olan çözünürlüğünü daha da azaltır; katı karışımda kalır.'
  };

  // Pair-specific safety notice shown at selection and on the safety card.
  // The chlorine pair is for virtual observation only; any lead salt needs the toxicity and waste warning.
  var SAFETY_NOTICES = {
    chlorine: { kind: 'chlorine', title: 'Yalnızca sanal gözlem: klor gazı',
      text: 'Bu maddeler bir araya geldiğinde koşullara bağlı olarak zehirli klor gazı oluşabilir. Bu karışım öğrenci tarafından gerçek ortamda denenmez; burada yalnızca sanal olarak, seyreltik çözeltilerle gösterilir. Güvenlik ve atık konusunda kurumun kuralları geçerlidir.',
      // Selection card (app.js): short lead and one line per rule, each with an icon.
      eyebrow: 'Yalnızca sanal deney', heading: 'Klor gazı oluşabilir',
      lead: 'Bu maddeler bir araya geldiğinde koşullara bağlı olarak zehirli klor gazı oluşabilir. Bu karışım öğrenci tarafından gerçek ortamda denenmez; burada yalnızca sanal olarak gösterilir.',
      rules: [['screen', 'Yalnızca sanal gösterim; öğrenci deneyi değil'], ['gas', 'Gaz solunmaz'], ['bin', 'Atık ve güvenlik: kurumun kuralları'], ['home', 'Evde asla denenmez']] },
    lead: { kind: 'lead', title: 'Kurşun bileşiği: toksik',
      // Teacher review: no impression that a student does this at home or in a real lab.
      text: 'Kurşun bileşikleri zehirlidir. Bu deney öğrenci tarafından gerçek ortamda yapılmaz; burada yalnızca sanal olarak gösterilir. Kurşunlu atık lavaboya dökülmez; kurumun tehlikeli atık kurallarına göre toplanır. Evde asla denenmez.',
      eyebrow: 'Yalnızca sanal deney', heading: 'Kurşun bileşiği: toksik',
      lead: 'Kurşun bileşikleri zehirlidir. Bu deney öğrenci tarafından gerçek ortamda yapılmaz; burada yalnızca sanal olarak gösterilir.',
      rules: [['screen', 'Yalnızca sanal gösterim; öğrenci deneyi değil'], ['bin', 'Kurşunlu atık tehlikeli atık kabına'], ['teacher', 'Atık ve güvenlik: kurumun kuralları geçerli'], ['home', 'Evde asla denenmez']] }
  };
  function safetyNotice(r1Id, r2Id) {
    if (!r1Id || !r2Id) return null;
    var key = [r1Id, r2Id].sort().join('|');
    if (key === 'H2O2|HCl') return SAFETY_NOTICES.chlorine;
    if (r1Id === 'Pb(NO3)2' || r2Id === 'Pb(NO3)2') return SAFETY_NOTICES.lead;
    return cautionNotice(key);
  }
  /* Teacher review: every hazardous substance gets its warning, not only lead and chlorine.
     Each one adds a sentence and at most one short rule; a pair with two of them gets one
     combined card (still a single fifth reminder), at most four rules, "never at home" last. */
  var HAZARD_PARTS = {
    'HCl': { name: 'Hidroklorik asit', text: 'Hidroklorik asit aşındırıcıdır; cilde veya göze sıçrarsa yakar.' },
    'NaOH': { name: 'Sodyum hidroksit', text: 'Sodyum hidroksit aşındırıcıdır; cilde veya göze sıçrarsa yakar.' },
    'NH3': { name: 'Amonyak çözeltisi', text: 'Amonyak çözeltisinin buharı göz ve solunum yolunu tahriş eder.', rule: ['gas', 'Çeker ocakta çalışılır; buhar koklanmaz'] },
    'AgNO3': { name: 'Gümüş nitrat', text: 'Gümüş nitrat cildi ve gözü yakar, cildi koyu renkte lekeler; çevreye zararlıdır.', rule: ['bin', 'Gümüşlü atık lavaboya değil, atık kabına'], metal: true },
    'Cu(NO3)2': { name: 'Bakır(II) nitrat', text: 'Bakır(II) nitrat yutulursa zararlıdır ve sudaki canlılar için zehirlidir.', rule: ['bin', 'Bakırlı atık lavaboya değil, atık kabına'], metal: true },
    'H2O2': { name: 'Hidrojen peroksit', text: 'Hidrojen peroksit yükseltgendir; göz ve cildi tahriş eder.' }
  };
  var cautionCache = {};
  function cautionNotice(key) {
    if (key in cautionCache) return cautionCache[key];
    var parts = key.split('|').map(function(id) { return HAZARD_PARTS[id]; }).filter(Boolean);
    if (!parts.length) return (cautionCache[key] = null);
    var heading = parts.map(function(p, i) { return i ? p.name.charAt(0).toLocaleLowerCase('tr') + p.name.slice(1) : p.name; }).join(' ve ');
    var text = parts.map(function(p) { return p.text; }).join(' ');
    if (key === 'AgNO3|NH3') text += ' Bu karışım bekletilmez; bekledikçe patlayıcı gümüş bileşikleri oluşabilir.';
    if (key === 'Cu(NO3)2|HCl') text += ' Derişik asidin buharı solunum yolunu tahriş eder.';
    var rules = [['glove', 'Gözlük ve eldivenle çalışılır']];
    var metals = parts.filter(function(p) { return p.metal; });
    parts.forEach(function(p) { if (p.rule && !p.metal) rules.push(p.rule); });
    if (key === 'Cu(NO3)2|HCl') rules.push(['gas', 'Derişik asitle öğretmen gözetiminde, çeker ocakta çalışılır']);
    if (metals.length) rules.push(metals.length > 1 ? ['bin', 'Metal atığı lavaboya değil, atık kabına'] : metals[0].rule);
    if (rules.length < 3) rules.unshift(['teacher', 'Yalnızca öğretmen gözetiminde çalışılır']);
    rules.push(['home', 'Evde asla denenmez']);
    return (cautionCache[key] = { kind: 'caution', title: heading, heading: heading, eyebrow: 'Yalnızca sanal deney',
      text: text + ' Bu sanal gösterim gerçek deney yönergesi değildir. Gerçek laboratuvarda yalnızca öğretmenin yönettiği koşullarda çalışılır; atıklar kurumun kurallarına göre toplanır. Evde denenmez.',
      lead: text + ' Bu sanal gösterim gerçek deney yönergesi değildir; gerçek laboratuvarda:',
      rules: rules });
  }

  // Where a colour change is seen: 'solution' (the liquid itself) and/or 'precipitate' (a coloured solid).
  // A card may list it (colorWhere); otherwise a coloured reaction with a precipitate shows it in the solid,
  // one without a precipitate in the solution. 'precipitate' only counts while the card has a precipitate.
  function colorWhere(rx) {
    var obs = (rx && rx.obs) || [];
    if (obs.indexOf('color') < 0) return [];
    var ppt = obs.indexOf('precipitate') > -1;
    var list = (Array.isArray(rx.colorWhere) ? rx.colorWhere : [ppt ? 'precipitate' : 'solution']).filter(function(w) { return w === 'solution' || (w === 'precipitate' && ppt); });
    return list.length ? list : ['solution'];
  }
  // `condition` (optional) picks a virtual condition; otherwise the pair's chosen one applies.
  function getReaction(r1Id, r2Id, condition) {
    if (!r1Id || !r2Id) return null;
    var id1 = (typeof r1Id === 'object' && r1Id.id) ? r1Id.id : r1Id;
    var id2 = (typeof r2Id === 'object' && r2Id.id) ? r2Id.id : r2Id;
    var pair = [id1, id2].sort();
    var key = pair[0] + '|' + pair[1];

    if (REACTION_VARIANTS[key]) {
      var ids = variantIds(key);
      return buildVariant(key, ids.indexOf(condition) > -1 ? condition : (reactionCondition(id1, id2) || ids[0]), id1);
    }
    if (REACTION_PAIRS[key]) {
      return orderCard(key, id1) || REACTION_PAIRS[key];
    }

    var r1 = getReagent(r1Id);
    var r2 = getReagent(r2Id);
    var dry = r1 && r2 && r1.solid && r2.solid;
    var hasSolid = (r1 && r1.solid) || (r2 && r2.solid);
    var order = defaultOrder(key);
    var note = NO_VISIBLE_CHANGE_NOTES[key] || '';
    var f1 = r1 ? r1.f : 'Madde 1', f2 = r2 ? r2.f : 'Madde 2';
    // No arrow: an equation-shaped line would imply a reaction that the scenario does not show.
    return applyTemperature({
      title: dry ? 'Kuru Katı Karışımı (Belirgin Tepkime Gözlenmez)' : 'Belirgin Tepkime Gözlenmeyen Karışım',
      canonical: 'E — Bu koşullarda belirgin bir tepkime gözlenmez',
      typeCategory: 'none',
      typeCategories: ['none'],
      pedagogicalNote: (dry ? 'İki kuru katı fiziksel olarak karışır. Sulu ortam bulunmadığı için tanecikler hidratlanmış değildir; başlangıçtaki katı yeni oluşan çökelti sayılmaz.' : 'Bu senaryo koşullarında belirgin kimyasal değişim gözlenmez. Çözünme veya mevcut katının dağılması, yeni çökelti oluşmasıyla aynı şey değildir.') + ' ' + NO_VISIBLE_CHANGE_GENERAL + (note ? ' ' + note : ''),
      conditionNote: note,
      resultNote: NO_VISIBLE_CHANGE_RESULT,
      teacherNote: NO_VISIBLE_CHANGE_TEACHER_NOTES[key] || '',
      eq: f1 + ' ve ' + f2 + ' karıştırıldı; bu koşullarda belirgin bir değişim gözlenmez (denklem yazılmaz).',
      netIonic: dry ? 'Bu kuru katı karışımı için net iyon denklemi yazılmaz.' : 'Bu koşullarda belirgin tepkime gözlenmez; net iyon denklemi yazılmaz.',
      spectators: 'Bu koşullarda belirgin bir değişim gözlenmez; tanecikler karışımda ayrı ayrı bulunur.',
      products: 'Karışım: ' + f1 + ' ve ' + f2 + ' tanecikleri (belirgin yeni ürün gözlenmez)',
      mainProductSymbol: 'Belirgin değişim yok',
      obs: ['none'],
      macroReactantsText: (r1 ? r1.name : '1. Madde') + ' ile ' + (r2 ? r2.name : '2. Madde') + ' deney masasında ayrı ayrı hazır bulunur.',
      macroProductsText: dry ? 'Beyaz katı tanecikler kuru bir karışım oluşturur. Beherde sıvı, gaz kabarcığı veya yeni çökelti oluşmaz.' : (hasSolid ? 'Başlangıçtaki katı çözünür veya sulu ortamda dağılır. Bu senaryoda gaz çıkışı veya yeni çökelti gözlenmez.' : 'Çözeltiler karışır; gaz veya yeni çökelti gözlenmez. Başlangıçtaki madde rengi karışımda korunabilir.'),
    }, order[0], order[1]);
  }

  /* ----------------- SICAKLIK (tek ısı modeli + ölçüm eşiği) -----------------
     Values come from MebiStoichiometry.thermal (stoichiometry.js), which registers itself
     with setTemperatureModel. Card temperatures use the default pouring order: a solid is
     poured into the liquid; two liquids follow the pair key. Every consumer (thermometer,
     prediction answer key, observation record, texts) reads the fields set here. */
  var temperatureModel = null;
  function defaultOrder(key) {
    var ids = key.split('|'), a = getReagent(ids[0]), b = getReagent(ids[1]);
    return a && a.solid && b && !b.solid ? [ids[1], ids[0]] : ids;
  }
  function roundDelta(rx) { return Math.round((Number(rx.tempFinal) - Number(rx.tempInit)) * 10) / 10; }
  function isNoticeable(delta) { return Math.abs(delta) >= TEMPERATURE.noticeable - 1e-9; }
  function formatNumber(value) { return Math.abs(value).toFixed(1).replace('.', ','); }
  function temperatureSentence(rx) {
    var d = roundDelta(rx), signed = (d > 0 ? '+' : d < 0 ? '−' : '') + formatNumber(d) + ' °C';
    var physical = rx.typeCategory === 'none';
    // Teacher review: concentrated conditions get no definite verdict; slow ones keep extreme and end apart.
    if (rx.tempConcentrated) return 'Derişik koşulda model kesin bir ısınma ya da soğuma hükmü vermez (model ΔT ≈ ' + signed + '): çözeltinin ısı kapasitesi suya yakın kabul edildi, seyrelme ısısı ihmal edildi.';
    var slow = rx.tempSlow && Math.abs(rx.tempEnd - rx.tempFinal) >= 0.1 ? ' Yavaş süreç: en uç değer ≈ ' + formatNumber(rx.tempFinal) + ' °C, gözlem sonundaki ölçüm ≈ ' + formatNumber(rx.tempEnd) + ' °C.' : '';
    if (rx.hasTempRise || rx.hasTempFall) {
      return 'Sıcaklık yaklaşık ' + formatNumber(d) + ' °C ' + (d > 0 ? 'artar' : 'düşer') + ' (ΔT ≈ ' + signed + ').' + slow +
        (physical ? ' Bu değişim katının çözünmesinden kaynaklanır; yeni madde oluşmaz, fiziksel bir değişimdir.' : '');
    }

    return 'Sıcaklık farkı modelin belirgin değişim eşiğinin altında (ΔT ≈ ' + signed + '; |ΔT| < ' + formatNumber(TEMPERATURE.noticeable) + ' °C).' + slow;
  }
  // Fills the amount placeholders of the card texts from the stoichiometry engine
  // (amounts of the default pouring order and the given condition).
  var amountModel = null;
  function formatMmol(v) { v = Number(v) || 0; return v < 0.05 ? '0' : v.toFixed(1).replace('.', ','); }
  function fillAmounts(text, a) {
    if (!text || text.indexOf('{') < 0) return text;
    return text.replace(/\{(start|free|reacted|ppt|complex|gas|solidLeft|solidLeftG)(?::([^}]+))?\}/g, function(all, field, id) {
      if (!a) return '…';
      // Qualitative equilibrium: no exact conversion amounts, only the starting amounts.
      if (a.qualitative && field !== 'start') return 'dengeye bağlı bir miktar';
      if (field === 'start') return formatMmol(a.start[id]);
      if (field === 'free') return formatMmol(a.free[id]);
      if (field === 'reacted') return formatMmol(a.consumed[id]);
      if (field === 'solidLeft') return formatMmol(a.solidLeft);
      if (field === 'solidLeftG') return (a.solidLeftG || 0).toFixed(2).replace('.', ',');
      return formatMmol(a[field]);
    });
  }
  function applyAmounts(rx, id1, id2, condition) {
    if (!rx._tpl) rx._tpl = { pedagogicalNote: rx.pedagogicalNote || '', macroProducts: rx.macroProductsBase != null ? rx.macroProductsBase : (rx.macroProductsText || ''), scenarioExtra: rx.scenarioExtra || '' };
    var t = rx._tpl, needs = (t.pedagogicalNote + t.macroProducts + t.scenarioExtra).indexOf('{') > -1;
    var a = amountModel && needs ? amountModel(id1, id2, condition) : null;
    rx.pedagogicalNote = fillAmounts(rx._tpl.pedagogicalNote, a);
    rx.macroProductsBase = fillAmounts(rx._tpl.macroProducts, a);
    rx.scenarioExtraText = fillAmounts(rx._tpl.scenarioExtra, a);
  }
  function applyTemperature(rx, id1, id2, condition) {
    applyAmounts(rx, id1, id2, condition);
    var m = temperatureModel ? temperatureModel(id1, id2, condition) : null;
    rx.tempInit = m ? m.initial : TEMPERATURE.initial;
    rx.tempFinal = m ? m.final : TEMPERATURE.initial;
    rx.tempEnd = m && m.end != null ? m.end : rx.tempFinal;
    rx.tempSlow = !!(m && m.slow);
    rx.tempConcentrated = !!(m && m.concentrated);
    var d = roundDelta(rx);
    rx.hasTempRise = d > 0 && isNoticeable(d);
    rx.hasTempFall = d < 0 && isNoticeable(d);
    var obs = (rx.obs || []).filter(function(k) { return k !== 'temp' && k !== 'none'; });
    if (rx.hasTempRise || rx.hasTempFall) obs.push('temp');
    rx.obs = obs.length ? obs : ['none'];
    // Teacher review: a new solid during mixing and a solid at the end are two observations. A solid that
    // turns into the complex is gone at the end; CaCO₃ and dry mixtures still show their starting solid.
    rx.solidTransient = obs.indexOf('precipitate') > -1 && rx.typeCategory === 'complex';
    rx.solidStart = [id1, id2].some(function(id) { return getReagent(id).solid; });
    rx.solidEnd = (obs.indexOf('precipitate') > -1 && !rx.solidTransient) || id1 === 'CaCO3' || id2 === 'CaCO3' || [id1, id2].every(function(id) { return getReagent(id).solid; });
    rx.temperatureEstimated = !!m;
    rx.temperatureModelNote = m ? 'Yaklaşık model verisi, ±' + formatNumber(TEMPERATURE.uncertainty) + ' °C' + (m.lossIncluded ? '; ısı kaybı dahil' : '') : '';
    rx.temperatureText = temperatureSentence(rx);
    rx.macroProductsText = (rx.macroProductsBase ? rx.macroProductsBase + ' ' : '') + rx.temperatureText;
    rx.scenarioNote = (m ? 'Sıcaklıklar yaklaşık model değerleridir; tüm çiftlerde aynı ısı modeliyle hesaplanır: harcanan tepken ve çözünen madde miktarları, 25 °C standart oluşum entalpilerinden tepkime/çözünme entalpileri kullanılır. Model, karışımın yoğunluğunu yaklaşık 1 g/mL ve özgül ısısını suyunkine yakın (4,18 J/(g·°C)) kabul eder; çözeltinin ısı kapasitesi kütle × özgül ısı ile bulunur (100 mL için ≈ 418 J/°C). Kabın ısı kapasitesi ihmal edilir' +
      (m.slow ? ', yavaş tepkimede çevreye ısı kaybı hesaba katılır ve ulaşılan en uç değer gösterilir' : '') + '. Derişik çözeltilerde tahminin belirsizliği daha büyüktür. ' : 'Sıcaklık modeli yüklenmedi. ') +
      'Termometre belirsizliği ±' + formatNumber(TEMPERATURE.uncertainty) + ' °C; |ΔT| < ' + formatNumber(TEMPERATURE.noticeable) + ' °C ise sıcaklık farkı modelin belirgin değişim eşiğinin altında sayılır (sıfır kabul edilmez).' +
      (SCENARIO_EXTRA[[id1, id2].sort().join('|')] ? ' ' + SCENARIO_EXTRA[[id1, id2].sort().join('|')] : '') +
      (rx.scenarioExtraText ? ' ' + rx.scenarioExtraText : '');
    return rx;
  }
  var SCENARIO_EXTRA = {
    'H2O2|KI': 'İyodür katalizi modellenir. Deterjan eklenmediği için gaz kabarcıkları gösterilir; kalıcı sabun köpüğü oluşturulmaz. İyot rengi koşula bağlıdır. Bu derişimde bozunma yavaştır (yarılanma ≈ 20 dk; temsili model değeridir, ölçülmüş bir süre değildir), açığa çıkan ısı çevreye kaybolur.'
  };
  // Recomputes every card (temperatures and amount texts). Pairs with virtual conditions
  // are rebuilt; REACTION_PAIRS holds their default condition.
  function refreshCards() {
    variantCache = {}; orderCache = {};
    Object.keys(REACTION_PAIRS).forEach(function(key) {
      if (REACTION_VARIANTS[key]) { REACTION_PAIRS[key] = buildVariant(key, variantIds(key)[0]); return; }
      var order = defaultOrder(key);
      applyTemperature(REACTION_PAIRS[key], order[0], order[1]);
    });
  }
  function setTemperatureModel(fn) {
    temperatureModel = typeof fn === 'function' ? fn : null;
    refreshCards();
  }
  function setAmountModel(fn) {
    amountModel = typeof fn === 'function' ? fn : null;
    refreshCards();
  }
  // The thermometer's warm (orange) style marks a noticeable rise, the same threshold
  // the observation answer key uses.
  function showsHeating(rx) { return !!rx && !!rx.hasTempRise; }

  function foldTR(s) {
    if (!s) return '';
    return String(s).toLowerCase()
      .replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ş/g, 's')
      .replace(/ı/g, 'i').replace(/ö/g, 'o').replace(/ç/g, 'c')
      .replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  // Defaults until stoichiometry.js registers the heat model.
  setTemperatureModel(null);

  /* Equations carry only formula and physical state; a colour written after " · " in the card
     data is lifted out and shown as a note under the equation ("Sarı çökelti (PbI₂)"). */
  var EQ_DESC = /(\S+?\((?:k|suda|g|s)\)[↓↑]?) · ([^+;→⇌]+?)(?=\s*(?:[+;→⇌—]|$))/g;
  function splitEquation(text) {
    var notes = [];
    var equation = String(text || '').replace(EQ_DESC, function(m, species, desc) {
      var formula = species.replace(/\((?:k|suda|g|s)\)[↓↑]?$/, '').replace(/^\d+(?=[A-Z\[])/, '');
      var words = desc.trim();
      if (/↓$/.test(species) && !/çökelti|tortu/.test(words)) words += ' çökelti';
      else if (/\(k\)$/.test(species) && !/katı/.test(words)) words += ' katı';
      else if (/\(suda\)$/.test(species) && !/çözelti/.test(words)) words += ' çözelti';
      var item = words.charAt(0).toLocaleUpperCase('tr') + words.slice(1) + ' (' + formula + ')';
      if (notes.indexOf(item) < 0) notes.push(item);
      return species;
    });
    return { equation: equation, note: notes.join(' · ') };
  }

  // Global erişim
  window.MebiData = {
    REAGENTS: REAGENTS,
    experimentDefaults: EXPERIMENT_DEFAULTS,
    initialAmount: initialAmount,
    OBS: OBS,
    REACTION_PAIRS: REACTION_PAIRS,
    getReagent: getReagent,
    getReaction: getReaction,
    colorWhere: colorWhere,
    safetyNotice: safetyNotice,
    temperature: TEMPERATURE,
    setTemperatureModel: setTemperatureModel,
    setAmountModel: setAmountModel,
    REACTION_VARIANTS: REACTION_VARIANTS,
    reactionConditions: reactionConditions,
    typeText: typeText, sideTypeText: sideTypeText,
    experimentSetup: experimentSetup,
    reactionCondition: reactionCondition,
    setReactionCondition: setReactionCondition,
    isNoticeableTemperatureChange: isNoticeable,
    showsHeating: showsHeating,
    splitEquation: splitEquation,
    foldTR: foldTR
  };

})(window);
