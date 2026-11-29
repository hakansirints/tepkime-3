/**
 * Tepkime Arenası - Reaktif ve Tepkime Veritabanı (data.js)
 * MEB Kimya Müfredatı ve yonerge.docx standartlarına uygun 12 reaktif ve 66 reaksiyon matrisi.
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
  function conditionSpec(a, b, id) {
    var S = stoich(); if (!S || !S.conditionSpec) return null;
    return S.conditionSpec(pairKey(a, b), id || reactionCondition(a, b));
  }

  // Measurement settings of the virtual thermometer. A temperature change counts as an
  // observation ("Sıcaklık değişimi") only when |ΔT| ≥ noticeable; smaller differences lie
  // within the measurement uncertainty and are reported as "belirgin değişim yok".
  // The temperatures themselves come from the heat model in stoichiometry.js.
  var TEMPERATURE = Object.freeze({ initial:22.0, resolution:0.1, uncertainty:0.5, noticeable:1.0 });

  /* ----------------- 1. REAKTİF HAVUZU (12 REAGENT) -----------------
     Gerçek Görünüm Standardı:
     - Sulu çözeltilerin neredeyse tamamı renksiz ve şeffaftır.
     - Sadece Cu(NO₃)₂ karakteristik mavi çözeltidir.
     - NaHCO₃, CaCO₃ ve Na₂CO₃ katı beyaz tozdur.
  ---------------------------------------------------------------------- */
  var REAGENTS = [
    {
      id: 'NaHCO3',
      f: 'NaHCO₃',
      name: 'Sodyum Hidrojen Karbonat',
      state: '(katı toz)',
      category: 'salt',
      solid: true,
      beakerColor: '#ffffff',
      desc: 'Yemek sodası tozu; katı beyaz kristal, asitlerle köpürerek CO₂ gazı açığa çıkarır.'
    },
    {
      id: 'H2O2',
      f: 'H₂O₂',
      name: 'Hidrojen Peroksit',
      state: '(suda)',
      category: 'acid',
      solid: false,
      beakerColor: 'rgba(232, 244, 253, 0.45)',
      desc: 'Oksijenli su çözeltisi; renksiz berrak sıvı, katalizör varlığında hızla O₂ gazı ve ısı üretir.'
    },
    {
      id: 'KI',
      f: 'KI',
      name: 'Potasyum İyodür',
      state: '(suda)',
      category: 'salt',
      solid: false,
      beakerColor: 'rgba(232, 244, 253, 0.45)',
      desc: 'Berrak ve renksiz iyodür tuzu çözeltisi; kurşun iyonlarıyla parlak altın sarısı çökelti verir.'
    },
    {
      id: 'Pb(NO3)2',
      f: 'Pb(NO₃)₂',
      name: 'Kurşun(II) Nitrat',
      state: '(suda)',
      category: 'salt',
      solid: false,
      beakerColor: 'rgba(232, 244, 253, 0.45)',
      desc: 'Berrak ve renksiz kurşun tuzu çözeltisi; ağır metal çökelme tepkimelerinde kullanılır.'
    },
    {
      id: 'CaCO3',
      f: 'CaCO₃',
      name: 'Kalsiyum Karbonat',
      state: '(katı toz)',
      category: 'salt',
      solid: true,
      beakerColor: '#ffffff',
      desc: 'Doğal kireç taşı tozu; suda çözünmeyen beyaz toz, asitlerle köpürerek CO₂ gazı açığa çıkarır.'
    },
    {
      id: 'HCl',
      f: 'HCl',
      name: 'Hidroklorik Asit',
      state: '(suda)',
      category: 'acid',
      solid: false,
      beakerColor: 'rgba(232, 244, 253, 0.45)',
      desc: 'Kuvvetli mineral asit; renksiz ve şeffaf sıvı, bazlarla ekzotermik nötrleşir, karbonatlarla gaz açığa çıkarır.'
    },
    {
      id: 'CaCl2',
      f: 'CaCl₂',
      name: 'Kalsiyum Klorür',
      state: '(suda)',
      category: 'salt',
      solid: false,
      beakerColor: 'rgba(232, 244, 253, 0.45)',
      desc: 'Kalsiyum tuzu çözeltisi; renksiz ve berrak sıvı, karbonat iyonlarıyla beyaz tebeşir (CaCO₃) çökeltisi kurar.'
    },
    {
      id: 'NaOH',
      f: 'NaOH',
      name: 'Sodyum Hidroksit',
      state: '(suda)',
      category: 'base',
      solid: false,
      beakerColor: 'rgba(232, 244, 253, 0.45)',
      desc: 'Kuvvetli baz (kostik); renksiz ve şeffaf sıvı, ısı açığa çıkaran nötrleşmeler ve metal hidroksit çökelmeleri yapar.'
    },
    {
      id: 'NH3',
      f: 'NH₃',
      name: 'Amonyak Çözeltisi',
      state: '(suda)',
      category: 'base',
      solid: false,
      beakerColor: 'rgba(232, 244, 253, 0.45)',
      desc: 'Zayıf baz çözeltisi; renksiz berrak sıvı, bakır iyonlarıyla safir laciverti tetraamin koordinasyon kompleksi kurar.'
    },
    {
      id: 'AgNO3',
      f: 'AgNO₃',
      name: 'Gümüş Nitrat',
      state: '(suda)',
      category: 'salt',
      solid: false,
      beakerColor: 'rgba(232, 244, 253, 0.45)',
      desc: 'Hassas gümüş tuzu çözeltisi; renksiz şeffaf sıvı, klorür iyonuyla temas edince anında süt beyazı AgCl çökeltisi verir.'
    },
    {
      id: 'Cu(NO3)2',
      f: 'Cu(NO₃)₂',
      name: 'Bakır(II) Nitrat',
      state: '(suda)',
      category: 'salt',
      solid: false,
      beakerColor: '#0284c7',
      desc: 'Karakteristik açık mavi bakır çözeltisi; bazla mavi jel çökelti, amonyakla koyu safir çözelti verir.'
    },
    {
      id: 'Na2CO3',
      f: 'Na₂CO₃',
      name: 'Sodyum Karbonat',
      state: '(katı toz)',
      category: 'salt',
      solid: true,
      beakerColor: '#ffffff',
      desc: 'Çamaşır sodası tozu; beyaz kristal katı, asitlerle tepkimesinden şiddetli CO₂ gazı ve sofra tuzu üretir.'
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
     C — Yükseltgenme–indirgenme (redoks) tepkimesi
     D — Kompleksleşme tepkimesi
     E — Bu koşullarda belirgin bir tepkime gözlenmez
  ---------------------------------------------------------------------------- */

  /* ----------------- 4. REAKSİYON MATRİSİ (66 REAKSİYON ÇİFTİ) ----------------- */
  var REACTION_PAIRS = {
    // 1. NaHCO3 + Pb(NO3)2
    'NaHCO3|Pb(NO3)2': {
      title: 'Kurşun(II) Karbonat Çökelmesi ve Gaz Çıkışı',
      canonical: 'A — Çökelme tepkimesi ve B — Asit–baz tepkimesi',
      typeCategories: ["ppt","acidbase"],
      pedagogicalNote: "Pb²⁺ iyonları suda çözünmeyen katı PbCO₃ oluşturarak çökelir (Çökelme); bikarbonatın proton aktarımıyla CO₂ gazı ve su açığa çıkar (Asit–Baz).",
      typeCategory: 'ppt',
      eq: 'Pb(NO₃)₂(suda) + 2NaHCO₃(katı) → PbCO₃(katı, beyaz)↓ + 2NaNO₃(suda) + CO₂(gaz)↑ + H₂O(sıvı)',
      netIonic: 'Pb²⁺(suda) + 2HCO₃⁻(suda) → PbCO₃(katı)↓ + CO₂(gaz)↑ + H₂O(sıvı)',
      spectators: 'Na⁺(suda) ve NO₃⁻(suda)',
      products: 'PbCO₃(katı, beyaz çökelti) + CO₂(gaz) + 2NaNO₃(suda) + H₂O(sıvı)',
      mainProductSymbol: 'PbCO₃(k)',
      obs: ['precipitate', 'gas'],
      precipColor: '#ffffff',
      macroReactantsText: 'Renksiz kurşun(II) nitrat çözeltisi ile beyaz sodyum hidrojen karbonat tozu hazırlanmıştır.',
      macroProductsText: 'Maddeler karıştığında beherde beyaz PbCO₃ çökeltisi oluşur ve hafif CO₂ gaz kabarcıkları gözlenir.',
    },

    // 2. HCl + NaHCO3
    'HCl|NaHCO3': {
      title: 'Asit - Bikarbonat Gaz Çıkışı ve Nötrleşme',
      canonical: 'B — Asit–baz tepkimesi',
      typeCategories: ["acidbase"],
      pedagogicalNote: "Hidroklorik asit ile katı sodyum hidrojen karbonat tepkimeye girdiğinde CO₂ gazı, su ve çözünmüş sodyum klorür oluşur. Katı tuz önce çözünür (NaHCO₃(k) → Na⁺(suda) + HCO₃⁻(suda)); net tepkime HCO₃⁻(suda) + H₃O⁺(suda) → CO₂(g) + 2H₂O(s) şeklindedir. Na⁺ ve Cl⁻ seyirci iyon olarak çözeltide kalır. Bu koşullarda süreç endotermiktir ve ısı alır. HCl sınırlayıcı tepkendir: 5 mmol HCl tükendiğinde yaklaşık 6,9 mmol NaHCO₃ artar ve çözeltide çözünür; bu çözünme de ısı alır.",
      typeCategory: 'acidbase',
      eq: 'HCl(suda) + NaHCO₃(katı) → NaCl(suda) + H₂O(sıvı) + CO₂(gaz)↑',
      netIonic: 'HCO₃⁻(suda) + H₃O⁺(suda) → CO₂(gaz)↑ + 2H₂O(sıvı)',
      spectators: 'Na⁺(suda) ve Cl⁻(suda)',
      products: 'NaCl(suda) + H₂O(sıvı) + CO₂(gaz)',
      mainProductSymbol: 'NaCl + H₂O + CO₂',
      obs: ['gas'],
      macroReactantsText: 'Renksiz berrak hidroklorik asit ile beyaz katı yemek sodası tozu tepkime için hazır bekler.',
      macroProductsText: 'CO₂ gazı kabarcıkları gözlenir. Asit tükenince gaz çıkışı durur; artan NaHCO₃ çözeltide çözünmüş hâlde kalır.',
    },

    // 3. CaCl2 + NaHCO3
    'CaCl2|NaHCO3': {
      title: 'Kalsiyum Klorür - Bikarbonat Çökelmesi ve Gaz Çıkışı',
      canonical: 'A — Çökelme tepkimesi ve B — Asit–baz tepkimesi',
      typeCategories: ["ppt","acidbase"],
      pedagogicalNote: "Ca²⁺ iyonları kalsiyum karbonat (CaCO₃) katısı halinde çöker (Çökelme); bikarbonatın asit-baz tepkimesiyle CO₂ gazı açığa çıkar (Asit–Baz).",
      typeCategory: 'ppt',
      eq: 'CaCl₂(suda) + 2NaHCO₃(katı) → CaCO₃(katı, beyaz)↓ + 2NaCl(suda) + CO₂(gaz)↑ + H₂O(sıvı)',
      netIonic: 'Ca²⁺(suda) + 2HCO₃⁻(suda) → CaCO₃(katı)↓ + CO₂(gaz)↑ + H₂O(sıvı)',
      spectators: 'Na⁺(suda) ve Cl⁻(suda)',
      products: 'CaCO₃(katı, beyaz çökelti) + CO₂(gaz) + 2NaCl(suda) + H₂O(sıvı)',
      mainProductSymbol: 'CaCO₃(k)',
      obs: ['precipitate', 'gas'],
      precipColor: '#ffffff',
      macroReactantsText: 'Renksiz kalsiyum klorür çözeltisi ile beyaz katı bikarbonat tozu hazır bekler.',
      macroProductsText: 'Karışım gerçekleştikten sonra beyaz tebeşir (CaCO₃) çökeltisi oluşur ve çözeltiden hafif CO₂ gazı çıkar.',
    },

    // 4. NaHCO3 + NaOH
    'NaHCO3|NaOH': {
      title: 'Sodyum Hidrojen Karbonat - Baz Nötrleşmesi',
      canonical: 'B — Asit–baz tepkimesi',
      typeCategories: ["acidbase"],
      pedagogicalNote: "Kuvvetli baz (OH⁻), amfoterik bikarbonatın asidik protonunu alarak su ve çözünmüş karbonat tuzuna dönüştürür.",
      typeCategory: 'acidbase',
      eq: 'NaHCO₃(katı) + NaOH(suda) → Na₂CO₃(suda) + H₂O(sıvı)',
      netIonic: 'HCO₃⁻(suda) + OH⁻(suda) → CO₃²⁻(suda) + H₂O(sıvı)',
      spectators: 'Na⁺(suda)',
      products: 'Na₂CO₃(suda) + H₂O(sıvı)',
      mainProductSymbol: 'Na₂CO₃ + H₂O',
      obs: [],
      macroReactantsText: 'Renksiz sodyum hidroksit bazı ile katı beyaz yemek sodası tozu hazırlanmıştır.',
      macroProductsText: 'Katı toz çözünür; belirgin bir renk değişimi, gaz çıkışı veya çökelti oluşmaz.',
    },

    // 5. AgNO3 + NaHCO3
    'AgNO3|NaHCO3': {
      title: 'Gümüş Karbonat Çökelmesi ve Gaz Çıkışı',
      canonical: 'A — Çökelme tepkimesi ve B — Asit–baz tepkimesi',
      typeCategories: ["ppt","acidbase"],
      pedagogicalNote: "Ag⁺ iyonları sarı-beyaz Ag₂CO₃ katısını çöktürür (Çökelme); bikarbonat tepkimesinden CO₂ gazı ve su açığa çıkar (Asit–Baz).",
      typeCategory: 'ppt',
      eq: '2AgNO₃(suda) + 2NaHCO₃(katı) → Ag₂CO₃(katı, sarı-beyaz)↓ + 2NaNO₃(suda) + CO₂(gaz)↑ + H₂O(sıvı)',
      netIonic: '2Ag⁺(suda) + 2HCO₃⁻(suda) → Ag₂CO₃(katı)↓ + CO₂(gaz)↑ + H₂O(sıvı)',
      spectators: 'Na⁺(suda) ve NO₃⁻(suda)',
      products: 'Ag₂CO₃(katı, soluk sarı-beyaz çökelti) + CO₂(gaz) + 2NaNO₃(suda) + H₂O(sıvı)',
      mainProductSymbol: 'Ag₂CO₃(k)',
      obs: ['precipitate', 'color', 'gas'],
      precipColor: '#fef08a',
      toColor: '#fef9c3',
      macroReactantsText: 'Berrak renksiz gümüş nitrat çözeltisi ile beyaz katı bikarbonat tozu birleştirilmek üzere bekler.',
      macroProductsText: 'Maddeler karıştırıldığında soluk sarı-beyaz renkli Ag₂CO₃ çökeltisi ve hafif gaz kabarcıkları gözlenir.',
    },

    // 6. Cu(NO3)2 + NaHCO3
    'Cu(NO3)2|NaHCO3': {
      title: 'Bazik Bakır(II) Karbonat Çökelmesi ve Gaz Çıkışı',
      canonical: 'A — Çökelme tepkimesi ve B — Asit–baz tepkimesi',
      typeCategories: ["ppt","acidbase"],
      pedagogicalNote: "Cu²⁺ iyonları mavi-yeşil bazik bakır karbonat katısını çöktürür (Çökelme); eşzamanlı olarak CO₂ gazı açığa çıkar (Asit–Baz).",
      typeCategory: 'ppt',
      eq: '2Cu(NO₃)₂(suda) + 4NaHCO₃(katı) → Cu₂CO₃(OH)₂(katı, mavi-yeşil)↓ + 4NaNO₃(suda) + 3CO₂(gaz)↑ + H₂O(sıvı)',
      netIonic: '2Cu²⁺(suda) + 4HCO₃⁻(suda) → Cu₂CO₃(OH)₂(katı)↓ + 3CO₂(gaz)↑ + H₂O(sıvı)',
      spectators: 'Na⁺(suda) ve NO₃⁻(suda)',
      products: 'Cu₂CO₃(OH)₂(katı, mavi-yeşil malahit çökeltisi) + 3CO₂(gaz) + 4NaNO₃(suda) + H₂O(sıvı)',
      mainProductSymbol: 'Cu₂CO₃(OH)₂(k)',
      obs: ['precipitate', 'gas', 'color'],
      precipColor: '#0d9488',
      toColor: '#0f766e',
      macroReactantsText: 'Karakteristik berrak mavi bakır(II) nitrat çözeltisi ile beyaz bikarbonat tozu masadadır.',
      macroProductsText: 'Karışım anında yoğun köpürerek CO₂ gazı çıkarır ve beher tabanında mavi-yeşil renkli katı tortu birikir.',
    },

    // 7. H2O2 + KI
    'H2O2|KI': {
      title: 'Katalitik Bozunma ve Oksijen Gazı',
      canonical: 'C — Yükseltgenme–indirgenme (redoks) tepkimesi',
      typeCategories: ["redox"],
      pedagogicalNote: "İyodür iyonlarının katalizörlüğünde hidrojen peroksit elektron aktarımıyla O₂ gazı ve suya bozunur. Net dönüşüm 2H₂O₂(suda) → 2H₂O(s) + O₂(g) şeklindedir. I⁻ katalizördür; tükenmez ve ürün değildir. Görülebilen sarımsı renk, koşullara bağlı olarak oluşan ara türlerden kaynaklanan geçici bir gözlemdir; iyot bu senaryoda son ürün değildir.",
      typeCategory: 'redox',
      eq: '2H₂O₂(suda) —[I⁻]→ 2H₂O(sıvı) + O₂(gaz)↑',
      netIonic: '2H₂O₂(suda) → 2H₂O(sıvı) + O₂(gaz)↑ (I⁻ katalizör; tükenmez, korunan tür)',
      spectators: 'K⁺(suda)',
      catalyst: 'I⁻(suda) — katalizör, korunan tür (ürün değil)',
      products: '2H₂O(sıvı) + O₂(gaz kabarcıkları)',
      mainProductSymbol: 'O₂ + H₂O',
      obs: ['gas', 'color'],
      toColor: '#d9a441',
      colorTransient: true,
      macroReactantsText: 'İki adet tamamen renksiz ve berrak sulu çözelti (peroksit ve iyodür) hazır bekler.',
      macroProductsText: 'O₂ gaz kabarcıkları çıkar. Koşullara bağlı olarak çözeltide geçici, soluk sarımsı bir renk görülebilir; bu renk ara türlerden kaynaklanır ve kalıcı bir ürünü göstermez.',
    },

    // 8. H2O2 + HCl
    'H2O2|HCl': {
      title: 'Hidrojen Peroksit - Hidroklorik Asit Redoks Dönüşümü',
      canonical: 'C — Yükseltgenme–indirgenme (redoks) tepkimesi',
      typeCategories: ["redox"],
      pedagogicalNote: "Peroksit ve asidik klorür iyonları arasındaki elektron aktarımı redoks mekanizmasıyla gerçekleşir.",
      typeCategory: 'redox',
      eq: 'H₂O₂(suda) + 2HCl(suda) → Cl₂(gaz)↑ + 2H₂O(sıvı)',
      netIonic: 'H₂O₂(suda) + 2H₃O⁺(suda) + 2Cl⁻(suda) → Cl₂(gaz)↑ + 4H₂O(sıvı)',
      spectators: 'Yok',
      products: 'Cl₂(gaz, keskin klor gazı) + 2H₂O(sıvı)',
      mainProductSymbol: 'Cl₂ + 2H₂O',
      obs: ['gas'],
      macroReactantsText: 'Her iki beherde de tamamen renksiz, şeffaf ve berrak asidik çözeltiler yer alır.',
      macroProductsText: 'Maddeler birleştiğinde ortamda klor gazı (Cl₂) oluşumu ve ince kabarcık çıkışı gerçekleşir.',
    },

    // 9. H2O2 + NaOH
    'H2O2|NaOH': {
      title: 'Hidrojen Peroksit - Baz Etkileşimi',
      canonical: 'B — Asit–baz tepkimesi',
      typeCategories: ["acidbase"],
      pedagogicalNote: "Çok zayıf bir asit gibi davranan H₂O₂, kuvvetli baz NaOH ile proton alışverişi yaparak hidroperoksit iyonu (HO₂⁻) ve su oluşturur.",
      typeCategory: 'acidbase',
      eq: 'H₂O₂(suda) + NaOH(suda) ⇌ NaHO₂(suda) + H₂O(sıvı)',
      netIonic: 'H₂O₂(suda) + OH⁻(suda) ⇌ HO₂⁻(suda) + H₂O(sıvı)',
      spectators: 'Na⁺(suda)',
      products: 'NaHO₂(suda) + H₂O(sıvı)',
      mainProductSymbol: 'NaHO₂ + H₂O',
      obs: [],
      macroReactantsText: 'İki renksiz, berrak sıvı deney masasında ayrı beherlerde bulunur.',
      macroProductsText: 'Görünür bir renk değişimi, gaz çıkışı veya çökelti oluşmaz.',
    },

    // 10. AgNO3 + H2O2
    'AgNO3|H2O2': {
      title: 'Gümüş(I) İndirgenmesi ve Oksijen Gazı Çıkışı',
      canonical: 'C — Yükseltgenme–indirgenme (redoks) tepkimesi ve A — Çökelme tepkimesi',
      typeCategories: ["redox","ppt"],
      pedagogicalNote: "H₂O₂, Ag⁺ iyonlarını metalik gümüş (Ag) katısına indirgeyerek çöktürür (Çökelme); kendisi O₂ gazına yükseltgenir (Redoks).",
      typeCategory: 'redox',
      eq: 'H₂O₂(suda) + 2AgNO₃(suda) → 2Ag(katı, gri-siyah)↓ + 2HNO₃(suda) + O₂(gaz)↑',
      netIonic: 'H₂O₂(suda) + 2Ag⁺(suda) + 2H₂O(sıvı) → 2Ag(katı)↓ + 2H₃O⁺(suda) + O₂(gaz)↑',
      spectators: 'NO₃⁻(suda)',
      products: '2Ag(katı, gri-siyah metalik çökelti) + O₂(gaz) + 2HNO₃(suda)',
      mainProductSymbol: '2Ag(k) + O₂',
      obs: ['precipitate', 'color', 'gas'],
      precipColor: '#475569',
      toColor: '#334155',
      macroReactantsText: 'İki tamamen berrak, renksiz tuz ve peroksit çözeltisi masadadır.',
      macroProductsText: 'Karıştığında çözeltiden O₂ gazı kabarır ve ortamda ince taneli gri-siyah metalik gümüş çökeltisi belirir.',
    },

    // 11. Cu(NO3)2 + H2O2
    'Cu(NO3)2|H2O2': {
      title: 'Bakır(II) Katalizli Peroksit Bozunması',
      canonical: 'C — Yükseltgenme–indirgenme (redoks) tepkimesi',
      typeCategories: ["redox"],
      pedagogicalNote: "Cu²⁺ iyonları katalizörlüğünde hidrojen peroksit redoks basamaklarıyla oksijen gazı ve suya ayrışır. Cu²⁺ katalizördür; tepkime sonunda çözeltide korunur ve ürün olarak sayılmaz.",
      typeCategory: 'redox',
      eq: '2H₂O₂(suda) —[Cu²⁺]→ 2H₂O(sıvı) + O₂(gaz)↑',
      netIonic: '2H₂O₂(suda) → 2H₂O(sıvı) + O₂(gaz)↑ (Cu²⁺ katalizör; tükenmez, korunan tür)',
      spectators: 'NO₃⁻(suda)',
      catalyst: 'Cu²⁺(suda) — katalizör, korunan tür (ürün değil)',
      products: '2H₂O(sıvı) + O₂(gaz kabarcıkları)',
      mainProductSymbol: 'O₂ + 2H₂O',
      obs: ['gas'],
      macroReactantsText: 'Mavi bakır çözeltisi ile renksiz peroksit çözeltisi hazırlanmıştır.',
      macroProductsText: 'Maddeler birleştiğinde mavi renk korunur; çözelti içerisinden O₂ gaz kabarcıkları yükselir.',
    },

    // 12. KI + Pb(NO3)2
    'KI|Pb(NO3)2': {
      title: '"Altın Yağmuru" Kurşun(II) İyodür Çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Pb²⁺ ve I⁻ iyonları birleşerek karakteristik altın sarısı kurşun(II) iyodür (PbI₂) katısını çöktürür.",
      typeCategory: 'ppt',
      eq: 'Pb(NO₃)₂(suda) + 2KI(suda) → PbI₂(katı, parlak sarı)↓ + 2KNO₃(suda)',
      netIonic: 'Pb²⁺(suda) + 2I⁻(suda) → PbI₂(katı, sarı)↓',
      spectators: 'K⁺(suda) ve NO₃⁻(suda)',
      products: 'PbI₂(katı, göz alıcı altın sarısı çökelti) + 2KNO₃(suda)',
      mainProductSymbol: 'PbI₂(k)',
      obs: ['precipitate', 'color'],
      precipColor: '#f5c318',
      toColor: '#fef08a',
      macroReactantsText: 'İki beherde de tamamen şeffaf, berrak ve renksiz iki tuz çözeltisi yer alır.',
      macroProductsText: 'İki berrak sıvı birleştiği mikrosaniyede çözelti göz alıcı parlak altın sarısı bir katı çökeltiye bürünür.',
    },

    // 13. AgNO3 + KI
    'AgNO3|KI': {
      title: 'Gümüş İyodür Sarı Çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Ag⁺ ve I⁻ iyonları bir araya geldiğinde suda çözünmeyen açık sarı AgI katısı çökelir.",
      typeCategory: 'ppt',
      eq: 'AgNO₃(suda) + KI(suda) → AgI(katı, soluk sarı)↓ + KNO₃(suda)',
      netIonic: 'Ag⁺(suda) + I⁻(suda) → AgI(katı, sarı)↓',
      spectators: 'K⁺(suda) ve NO₃⁻(suda)',
      products: 'AgI(katı, soluk sarı çökelti) + KNO₃(suda)',
      mainProductSymbol: 'AgI(k)',
      obs: ['precipitate', 'color'],
      precipColor: '#fde047',
      toColor: '#fef9c3',
      macroReactantsText: 'İki renksiz, berrak ve şeffaf çözelti deney için hazırlanmıştır.',
      macroProductsText: 'Sıvılar karıştığında anında açık sarı renkte opak bir katı AgI çökeltisi meydana gelir.',
    },

    // 14. Cu(NO3)2 + KI
    'Cu(NO3)2|KI': {
      title: 'Bakır(II) - İyodür Redoks ve Çökelme Tepkimesi',
      canonical: 'C — Yükseltgenme–indirgenme (redoks) tepkimesi ve A — Çökelme tepkimesi',
      typeCategories: ["redox","ppt"],
      pedagogicalNote: "Cu²⁺ iyonları Cu⁺ katyonuna indirgenirken I⁻ iyonları I₂ molekülüne yükseltgenir (Redoks); oluşan Cu⁺ ise iyodürle beyaz-krem CuI katısı olarak çöker (Çökelme).",
      typeCategory: 'redox',
      eq: '2Cu(NO₃)₂(suda) + 4KI(suda) → 2CuI(katı, beyaz)↓ + I₂(suda, kahve) + 4KNO₃(suda)',
      netIonic: '2Cu²⁺(suda) + 4I⁻(suda) → 2CuI(katı)↓ + I₂(suda)',
      spectators: 'K⁺(suda) ve NO₃⁻(suda)',
      products: '2CuI(katı çökelti) + I₂(kahverengi çözelti) + 4KNO₃(suda)',
      mainProductSymbol: 'CuI(k) + I₂',
      obs: ['precipitate', 'color'],
      precipColor: '#e2e8f0',
      toColor: '#92400e',
      macroReactantsText: 'Açık mavi bakır çözeltisi ile renksiz iyodür çözeltisi masada bekler.',
      macroProductsText: 'Maddeler temas ettiği anda çözelti koyu kahverengi renge bürünür ve dipte katı CuI çökeltisi birikir.',
    },

    // 15. HCl + Pb(NO3)2
    'HCl|Pb(NO3)2': {
      title: 'Kurşun(II) Klorür Beyaz Çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Klorür (Cl⁻) ve kurşun (Pb²⁺) iyonları suda çözünürlüğü düşük beyaz PbCl₂ katısını çöktürür.",
      typeCategory: 'ppt',
      eq: 'Pb(NO₃)₂(suda) + 2HCl(suda) → PbCl₂(katı, beyaz)↓ + 2HNO₃(suda)',
      netIonic: 'Pb²⁺(suda) + 2Cl⁻(suda) → PbCl₂(katı, beyaz)↓',
      spectators: 'H⁺(suda) ve NO₃⁻(suda)',
      products: 'PbCl₂(katı, beyaz çökelti) + 2HNO₃(suda)',
      mainProductSymbol: 'PbCl₂(k)',
      obs: ['precipitate'],
      precipColor: '#ffffff',
      macroReactantsText: 'İki berrak ve renksiz çözelti masada beklemektedir.',
      macroProductsText: 'Çözeltiler birleştiği anda beyaz bir PbCl₂ çökeltisi oluşur.',
    },

    // 16. CaCl2 + Pb(NO3)2
    'CaCl2|Pb(NO3)2': {
      title: 'Kalsiyum Klorür ile Kurşun(II) Klorür Çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Pb²⁺ ve Cl⁻ iyonları bir araya gelerek beyaz PbCl₂ kristallerini çöktürür.",
      typeCategory: 'ppt',
      eq: 'Pb(NO₃)₂(suda) + CaCl₂(suda) → PbCl₂(katı, beyaz)↓ + Ca(NO₃)₂(suda)',
      netIonic: 'Pb²⁺(suda) + 2Cl⁻(suda) → PbCl₂(katı, beyaz)↓',
      spectators: 'Ca²⁺(suda) ve NO₃⁻(suda)',
      products: 'PbCl₂(katı, beyaz çökelti) + Ca(NO₃)₂(suda)',
      mainProductSymbol: 'PbCl₂(k)',
      obs: ['precipitate'],
      precipColor: '#ffffff',
      macroReactantsText: 'İki berrak tuz çözeltisi deney masasında yer alır.',
      macroProductsText: 'Maddeler karıştığında beyaz bir PbCl₂ çökeltisi meydana gelir.',
    },

    // 17. NaOH + Pb(NO3)2
    'NaOH|Pb(NO3)2': {
      title: 'Kurşun(II) Hidroksit Beyaz Çökelmesi',
      canonical: 'A — Çökelme tepkimesi ve B — Asit–baz tepkimesi',
      typeCategories: ["ppt","acidbase"],
      pedagogicalNote: "Pb²⁺ katyonları kuvvetli bazdan gelen hidroksit (OH⁻) ile birleşerek beyaz Pb(OH)₂ katısını çöktürür (Çökelme); süreç hidroksit iyon transferidir (Asit–Baz).",
      typeCategory: 'ppt',
      eq: 'Pb(NO₃)₂(suda) + 2NaOH(suda) → Pb(OH)₂(katı, beyaz)↓ + 2NaNO₃(suda)',
      netIonic: 'Pb²⁺(suda) + 2OH⁻(suda) → Pb(OH)₂(katı, beyaz)↓',
      spectators: 'Na⁺(suda) ve NO₃⁻(suda)',
      products: 'Pb(OH)₂(katı, beyaz çökelti) + 2NaNO₃(suda)',
      mainProductSymbol: 'Pb(OH)₂(k)',
      obs: ['precipitate'],
      precipColor: '#ffffff',
      macroReactantsText: 'İki adet renksiz ve şeffaf çözelti deney için hazırdır.',
      macroProductsText: 'Maddeler birleştiğinde anında beyaz bir Pb(OH)₂ katısı çöker.',
    },

    // 18. NH3 + Pb(NO3)2
    'NH3|Pb(NO3)2': {
      title: 'Amonyak ile Kurşun(II) Hidroksit Çökelmesi',
      canonical: 'A — Çökelme tepkimesi ve B — Asit–baz tepkimesi',
      typeCategories: ["ppt","acidbase"],
      pedagogicalNote: "Zayıf baz amonyak (NH₃) suda oluşturduğu OH⁻ ile beyaz Pb(OH)₂ katısını çöktürür (Çökelme); süreç amonyağın bazik hidrolizine dayanır (Asit–Baz).",
      typeCategory: 'ppt',
      eq: 'Pb(NO₃)₂(suda) + 2NH₃(suda) + 2H₂O(sıvı) → Pb(OH)₂(katı, beyaz)↓ + 2NH₄NO₃(suda)',
      netIonic: 'Pb²⁺(suda) + 2NH₃(suda) + 2H₂O(sıvı) → Pb(OH)₂(katı, beyaz)↓ + 2NH₄⁺(suda)',
      spectators: 'NO₃⁻(suda)',
      products: 'Pb(OH)₂(katı, beyaz çökelti) + 2NH₄NO₃(suda)',
      mainProductSymbol: 'Pb(OH)₂(k)',
      obs: ['precipitate'],
      precipColor: '#ffffff',
      macroReactantsText: 'Renksiz kurşun çözeltisi ile renksiz amonyak çözeltisi bulunur.',
      macroProductsText: 'Karışım gerçekleştiğinde beyaz jel kıvamında Pb(OH)₂ çökeltisi oluşur.',
    },

    // 19. Na2CO3 + Pb(NO3)2
    'Na2CO3|Pb(NO3)2': {
      title: 'Kurşun(II) Karbonat Beyaz Çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Kurşun iyonları (Pb²⁺) karbonatla birleşerek suda çözünmeyen beyaz PbCO₃ katısını oluşturur.",
      typeCategory: 'ppt',
      eq: 'Pb(NO₃)₂(suda) + Na₂CO₃(katı) → PbCO₃(katı, beyaz)↓ + 2NaNO₃(suda)',
      netIonic: 'Pb²⁺(suda) + CO₃²⁻(suda) → PbCO₃(katı, beyaz)↓',
      spectators: 'Na⁺(suda) ve NO₃⁻(suda)',
      products: 'PbCO₃(katı, beyaz çökelti) + 2NaNO₃(suda)',
      mainProductSymbol: 'PbCO₃(k)',
      obs: ['precipitate'],
      precipColor: '#ffffff',
      macroReactantsText: 'Renksiz kurşun nitrat çözeltisi ile beyaz katı çamaşır sodası tozu hazırlanmıştır.',
      macroProductsText: 'Maddeler birleştiğinde anında yoğun beyaz PbCO₃ çökeltisi meydana gelir.',
    },

    // 20. CaCO3 + HCl
    'CaCO3|HCl': {
      title: 'Kireçtaşının Asitle Çözünmesi ve Gaz Çıkışı',
      canonical: 'B — Asit–baz tepkimesi',
      typeCategories: ["acidbase"],
      pedagogicalNote: "Katı kalsiyum karbonat, hidroklorik asidin protonlarıyla tepkimeye girerek CO₂ gazı, su ve çözünmüş Ca²⁺ verir. HCl sınırlayıcıdır: {start:HCl} mmol H⁺ yalnızca {reacted:CaCO3} mmol CaCO₃ ile tepkimeye girer. Asit bitince gaz çıkışı durur ve yaklaşık {solidLeft} mmol (≈ {solidLeftG} g) CaCO₃ beherde katı olarak kalır.",
      typeCategory: 'acidbase',
      eq: 'CaCO₃(katı) + 2HCl(suda) → CaCl₂(suda) + CO₂(gaz)↑ + H₂O(sıvı)',
      netIonic: 'CaCO₃(katı) + 2H₃O⁺(suda) → Ca²⁺(suda) + CO₂(gaz)↑ + 3H₂O(sıvı)',
      spectators: 'Cl⁻(suda)',
      products: 'CaCl₂(suda) + CO₂(gaz) + H₂O(sıvı)',
      mainProductSymbol: 'CaCl₂ + CO₂ + H₂O',
      obs: ['gas'],
      macroReactantsText: 'Beyaz katı kireçtaşı tozu ile berrak renksiz asit çözeltisi hazırlanmıştır.',
      macroProductsText: 'Asit kireçtaşı tozuyla temas edince köpürme ve CO₂ kabarcıkları görülür. Asit tükenince gaz çıkışı durur; tozun büyük kısmı (≈ {solidLeftG} g) beherin dibinde çözünmeden kalır.',
    },

    // 21. AgNO3 + CaCO3
    'AgNO3|CaCO3': {
      title: 'Kireçtaşı Üzerinde Gümüş Karbonat Çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Çözeltideki Ag⁺ katyonları katı yüzeyindeki karbonatla etkileşerek çözünmeyen Ag₂CO₃ katısını oluşturur.",
      typeCategory: 'ppt',
      eq: '2AgNO₃(suda) + CaCO₃(katı) → Ag₂CO₃(katı, soluk sarı)↓ + Ca(NO₃)₂(suda)',
      netIonic: '2Ag⁺(suda) + CaCO₃(katı) → Ag₂CO₃(katı)↓ + Ca²⁺(suda)',
      spectators: 'NO₃⁻(suda)',
      products: 'Ag₂CO₃(katı, soluk sarı yüzey çökeltisi) + Ca(NO₃)₂(suda)',
      mainProductSymbol: 'Ag₂CO₃(k)',
      obs: ['precipitate', 'color'],
      precipColor: '#fef08a',
      toColor: '#fef9c3',
      macroReactantsText: 'Berrak gümüş çözeltisi ile katı beyaz kireçtaşı tozu birleştirilir.',
      macroProductsText: 'Katı taneciklerin yüzeyi soluk sarı-beyaz renkli Ag₂CO₃ tabakasıyla kaplanır.',
    },

    // 22. CaCO3 + Cu(NO3)2
    'CaCO3|Cu(NO3)2': {
      title: 'Kireçtaşı - Bakır Yüzey Tepkimesi',
      canonical: 'A — Çökelme tepkimesi ve B — Asit–baz tepkimesi',
      typeCategories: ["ppt","acidbase"],
      pedagogicalNote: "Cu²⁺ katyonları karbonat yüzeyinde çözünmeyen bazik bakır karbonat çökeleği oluşturur (Çökelme) ve hidroliz sonucu hafif CO₂ gazı çıkar (Asit–Baz).",
      typeCategory: 'ppt',
      eq: '2Cu(NO₃)₂(suda) + 2CaCO₃(katı) + H₂O(sıvı) → Cu₂CO₃(OH)₂(katı, mavi-yeşil)↓ + 2Ca(NO₃)₂(suda) + CO₂(gaz)↑',
      netIonic: '2Cu²⁺(suda) + 2CaCO₃(katı) + H₂O(sıvı) → Cu₂CO₃(OH)₂(katı)↓ + 2Ca²⁺(suda) + CO₂(gaz)↑',
      spectators: 'NO₃⁻(suda)',
      products: 'Cu₂CO₃(OH)₂(katı, mavi-yeşil tortu) + CO₂(gaz) + 2Ca(NO₃)₂(suda)',
      mainProductSymbol: 'Cu₂CO₃(OH)₂(k)',
      obs: ['precipitate', 'color', 'gas'],
      precipColor: '#0d9488',
      toColor: '#0f766e',
      macroReactantsText: 'Mavi bakır çözeltisi ile beyaz katı kireçtaşı tozu bulunur.',
      macroProductsText: 'Zamanla katı yüzeyinde mavi-yeşil bazik bakır karbonat tabakası oluşur ve hafif kabarcıklar görülür.',
    },

    // 23. HCl + NaOH
    'HCl|NaOH': {
      title: 'Kuvvetli Asit - Kuvvetli Baz Nötrleşmesi',
      canonical: 'B — Asit–baz tepkimesi',
      typeCategories: ["acidbase"],
      pedagogicalNote: "Kuvvetli asit ile kuvvetli bazın ekzotermik nötrleşme tepkimesidir. Net iyon tepkimesinde H₃O⁺ ve OH⁻ iyonları birleşerek yalnızca su oluşturur: H₃O⁺(suda) + OH⁻(suda) → 2H₂O(s). Na⁺ ve Cl⁻ seyirci iyonlardır; tepkimeye girmez, çözeltide ayrı ayrı kalır. Metinlerde geçen H⁺(suda), sulu çözeltideki H₃O⁺ iyonunun kısa gösterimidir.",
      typeCategory: 'acidbase',
      eq: 'HCl(suda) + NaOH(suda) → NaCl(suda) + H₂O(sıvı)',
      netIonic: 'H₃O⁺(suda) + OH⁻(suda) → 2H₂O(sıvı)',
      spectators: 'Na⁺(suda) ve Cl⁻(suda)',
      products: 'NaCl(suda; ayrı Na⁺ ve Cl⁻ iyonları) + H₂O(sıvı)',
      mainProductSymbol: 'NaCl + H₂O',
      obs: [],
      macroReactantsText: 'Renksiz, şeffaf asit ve baz çözeltileri karıştırılmadan önce ayrı beherlerde oda sıcaklığında bulunur.',
      macroProductsText: 'Maddeler birleştiğinde renk değişimi, gaz çıkışı veya çökelti oluşmaz.',
    },

    // 24. HCl + NH3
    'HCl|NH3': {
      title: 'Asit - Baz Amonyum Klorür Nötrleşmesi',
      canonical: 'B — Asit–baz tepkimesi',
      typeCategories: ["acidbase"],
      pedagogicalNote: "Kuvvetli asit HCl, zayıf baz NH₃ molekülüne proton aktararak amonyum klorür (NH₄Cl) tuzu oluşturur.",
      typeCategory: 'acidbase',
      eq: 'HCl(suda) + NH₃(suda) → NH₄Cl(suda)',
      netIonic: 'H₃O⁺(suda) + NH₃(suda) → NH₄⁺(suda) + H₂O(sıvı)',
      spectators: 'Cl⁻(suda)',
      products: 'NH₄Cl(suda)',
      mainProductSymbol: 'NH₄Cl',
      obs: [],
      macroReactantsText: 'İki berrak ve renksiz çözelti tepkime için hazır bekler.',
      macroProductsText: 'Görünür renk değişimi, gaz çıkışı veya çökelti oluşmaz.',
    },

    // 25. AgNO3 + HCl
    'AgNO3|HCl': {
      title: 'Gümüş Klorür Süt Beyazı Çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Ag⁺ ve Cl⁻ iyonları anında birleşerek suda tamamen çözünmez süt beyazı AgCl katısını çöktürür.",
      typeCategory: 'ppt',
      eq: 'AgNO₃(suda) + HCl(suda) → AgCl(katı, süt beyazı)↓ + HNO₃(suda)',
      netIonic: 'Ag⁺(suda) + Cl⁻(suda) → AgCl(katı, beyaz)↓',
      spectators: 'H⁺(suda) ve NO₃⁻(suda)',
      products: 'AgCl(katı, süt beyazı çökelti) + HNO₃(suda)',
      mainProductSymbol: 'AgCl(k)',
      obs: ['precipitate'],
      precipColor: '#ffffff',
      macroReactantsText: 'Berrak renksiz gümüş nitrat ile berrak hidroklorik asit çözeltisi masada hazırdır.',
      macroProductsText: 'Sıvılar karıştığında anında süt beyazı, opak ve çöken bir katı AgCl tortusu meydana gelir.',
    },

    // 26. Cu(NO3)2 + HCl
    'Cu(NO3)2|HCl': {
      title: 'Klorokompleks Denge Oluşumu ve Renk Değişimi',
      canonical: 'D — Kompleksleşme tepkimesi',
      typeCategories: ["complex"],
      pedagogicalNote: "Bakır(II) katyonları klorür ligandlarıyla sarı-yeşil renkli tetraklorokuprat(II) [CuCl₄]²⁻ koordinasyon kompleksini kurar.",
      typeCategory: 'complex',
      eq: '[Cu(H₂O)₆]²⁺(suda, mavi) + 4HCl(suda) ⇌ [CuCl₄]²⁻(suda, yeşil/sarı) + 4H⁺(suda) + 6H₂O(sıvı)',
      netIonic: 'Cu²⁺(suda) + 4Cl⁻(suda) ⇌ [CuCl₄]²⁻(suda)',
      spectators: 'NO₃⁻(suda) ve H⁺(suda)',
      products: '[CuCl₄]²⁻(suda, yeşil klorokompleks çözelti)',
      mainProductSymbol: '[CuCl₄]²⁻',
      obs: ['color'],
      toColor: '#15803d',
      macroReactantsText: 'Açık mavi bakır çözeltisi ile renksiz asit çözeltisi masadadır.',
      macroProductsText: 'Çözeltiler birleştiğinde klorür iyonlarının ligand etkisiyle renk maviden yeşilimsi tona kayar; çökelti oluşmaz.',
    },

    // 27. HCl + Na2CO3
    'HCl|Na2CO3': {
      title: 'Asit - Karbonat Gaz Çıkışı ve Nötrleşme',
      canonical: 'B — Asit–baz tepkimesi',
      typeCategories: ["acidbase"],
      pedagogicalNote: "Na₂CO₃ fazladadır ({start:Na2CO3} mmol karbonat, {start:HCl} mmol H⁺), HCl sınırlayıcıdır. Karbonat iki basamakta proton alır: önce CO₃²⁻ + H⁺ → HCO₃⁻, asit hâlâ fazlaysa HCO₃⁻ + H⁺ → CO₂ + H₂O. Toz aside dökülürken ilk anlarda asit fazla olduğu için gaz çıkar (toplam ≈ {gas} mmol CO₂); karbonat biriktikçe kalan H⁺ yalnızca HCO₃⁻ oluşturur ve gaz çıkışı durur. Asit karbonatın üzerine dökülürse gaz daha da az olur.",
      typeCategory: 'acidbase',
      eq: 'Na₂CO₃(katı) + HCl(suda) → NaHCO₃(suda) + NaCl(suda);  NaHCO₃(suda) + HCl(suda) → NaCl(suda) + H₂O(sıvı) + CO₂(gaz)↑',
      netIonic: 'CO₃²⁻(suda) + H₃O⁺(suda) → HCO₃⁻(suda) + H₂O(sıvı);  HCO₃⁻(suda) + H₃O⁺(suda) → CO₂(gaz)↑ + 2H₂O(sıvı)',
      spectators: 'Na⁺(suda) ve Cl⁻(suda)',
      products: 'NaCl(suda) + NaHCO₃(suda) + az CO₂(gaz); artan Na₂CO₃(suda)',
      mainProductSymbol: 'NaHCO₃ + NaCl + CO₂',
      obs: ['gas'],
      macroReactantsText: 'Renksiz berrak hidroklorik asit ile beyaz kristal toz formundaki sodyum karbonat hazır bekler.',
      macroProductsText: 'Toz asitle temas ettiği anda kabarcıklar çıkar. Kısa sürede gaz çıkışı azalıp durur, çünkü fazla karbonat kalan asidi HCO₃⁻ olarak bağlar. Toz tamamen çözünür.',
    },

    // 28. CaCl2 + NaOH
    'CaCl2|NaOH': {
      title: 'Kalsiyum Hidroksit Çökelmesi',
      canonical: 'A — Çökelme tepkimesi ve B — Asit–baz tepkimesi',
      typeCategories: ["ppt","acidbase"],
      pedagogicalNote: "Ca²⁺ katyonları hidroksit (OH⁻) ile birleşerek beyaz Ca(OH)₂ katısını çöktürür (Çökelme); süreç bazik iyon etkileşimidir (Asit–Baz).",
      typeCategory: 'ppt',
      eq: 'CaCl₂(suda) + 2NaOH(suda) → Ca(OH)₂(katı, beyaz)↓ + 2NaCl(suda)',
      netIonic: 'Ca²⁺(suda) + 2OH⁻(suda) → Ca(OH)₂(katı, beyaz)↓',
      spectators: 'Na⁺(suda) ve Cl⁻(suda)',
      products: 'Ca(OH)₂(katı, beyaz çökelti) + 2NaCl(suda)',
      mainProductSymbol: 'Ca(OH)₂(k)',
      obs: ['precipitate'],
      precipColor: '#ffffff',
      macroReactantsText: 'İki renksiz ve berrak çözelti masada beklemektedir.',
      macroProductsText: 'Karışım gerçekleştikten sonra çözeltide beyaz renkli Ca(OH)₂ çökeltisi belirir.',
    },

    // 29. AgNO3 + CaCl2
    'AgNO3|CaCl2': {
      title: 'Kalsiyum Klorür ile Gümüş Klorür Çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Gümüş ve klorür iyonları temas ettiği anda süt beyazı AgCl katısı çökelir.",
      typeCategory: 'ppt',
      eq: '2AgNO₃(suda) + CaCl₂(suda) → 2AgCl(katı, beyaz)↓ + Ca(NO₃)₂(suda)',
      netIonic: 'Ag⁺(suda) + Cl⁻(suda) → AgCl(katı, beyaz)↓',
      spectators: 'Ca²⁺(suda) ve NO₃⁻(suda)',
      products: 'AgCl(katı, beyaz çökelti) + Ca(NO₃)₂(suda)',
      mainProductSymbol: 'AgCl(k)',
      obs: ['precipitate'],
      precipColor: '#ffffff',
      macroReactantsText: 'İki renksiz, şeffaf tuz çözeltisi deney için hazırlanmıştır.',
      macroProductsText: 'Çözeltiler birleştiğinde derhal yoğun beyaz AgCl çökelmesi gerçekleşir.',
    },

    // 30. CaCl2 + Na2CO3
    'CaCl2|Na2CO3': {
      title: 'Kalsiyum Karbonat (Tebeşir) Çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Ca²⁺ ve CO₃²⁻ iyonları kenetlenerek beyaz tebeşir (CaCO₃) katısı halinde çöker.",
      typeCategory: 'ppt',
      eq: 'CaCl₂(suda) + Na₂CO₃(katı) → CaCO₃(katı, beyaz tebeşir)↓ + 2NaCl(suda)',
      netIonic: 'Ca²⁺(suda) + CO₃²⁻(suda) → CaCO₃(katı, beyaz)↓',
      spectators: 'Na⁺(suda) ve Cl⁻(suda)',
      products: 'CaCO₃(katı, beyaz tebeşir çökeltisi) + 2NaCl(suda)',
      mainProductSymbol: 'CaCO₃(k)',
      obs: ['precipitate'],
      precipColor: '#ffffff',
      macroReactantsText: 'Berrak kalsiyum klorür çözeltisi ile beyaz sodyum karbonat tozu hazır bekler.',
      macroProductsText: 'Maddeler birleştiğinde anında beyaz tebeşir çökeltisi (CaCO₃) oluşur ve dipte birikir.',
    },

    // 31. AgNO3 + NaOH
    'AgNO3|NaOH': {
      title: 'Gümüş(I) Oksit Kahverengi-Siyah Çökelmesi',
      canonical: 'A — Çökelme tepkimesi ve B — Asit–baz tepkimesi',
      typeCategories: ["ppt","acidbase"],
      pedagogicalNote: "Ag⁺ katyonları hidroksit ile anında kahverengi Ag₂O katısı halinde çöker (Çökelme); süreç bazik hidroksit transferi içerir (Asit–Baz).",
      typeCategory: 'ppt',
      eq: '2AgNO₃(suda) + 2NaOH(suda) → Ag₂O(katı, kahverengi-siyah)↓ + 2NaNO₃(suda) + H₂O(sıvı)',
      netIonic: '2Ag⁺(suda) + 2OH⁻(suda) → Ag₂O(katı)↓ + H₂O(sıvı)',
      spectators: 'Na⁺(suda) ve NO₃⁻(suda)',
      products: 'Ag₂O(katı, kahverengi-siyah çökelti) + 2NaNO₃(suda) + H₂O(sıvı)',
      mainProductSymbol: 'Ag₂O(k)',
      obs: ['precipitate', 'color'],
      precipColor: '#451a03',
      toColor: '#78350f',
      macroReactantsText: 'İki renksiz, berrak sıvı deney için hazırlanmıştır.',
      macroProductsText: 'Maddeler karıştırıldığında derhal koyu kahverengi/siyah renkli Ag₂O çökeltisi oluşur.',
    },

    // 32. Cu(NO3)2 + NaOH
    'Cu(NO3)2|NaOH': {
      title: 'Bakır(II) Hidroksit Mavi Jel Çökelmesi',
      canonical: 'A — Çökelme tepkimesi ve B — Asit–baz tepkimesi',
      typeCategories: ["ppt","acidbase"],
      pedagogicalNote: "Cu²⁺ katyonları kuvvetli bazdan gelen OH⁻ ile mavi jel Cu(OH)₂ katısını oluşturarak çöker (Çökelme); süreç baz-katyon etkileşimidir (Asit–Baz).",
      typeCategory: 'ppt',
      eq: 'Cu(NO₃)₂(suda) + 2NaOH(suda) → Cu(OH)₂(katı, koyu mavi jel)↓ + 2NaNO₃(suda)',
      netIonic: 'Cu²⁺(suda) + 2OH⁻(suda) → Cu(OH)₂(katı, mavi)↓',
      spectators: 'Na⁺(suda) ve NO₃⁻(suda)',
      products: 'Cu(OH)₂(katı, koyu mavi jel çökelti) + 2NaNO₃(suda)',
      mainProductSymbol: 'Cu(OH)₂(k)',
      obs: ['precipitate', 'color'],
      precipColor: '#1d78e3',
      toColor: '#1e40af',
      macroReactantsText: 'Açık mavi renkli bakır(II) nitrat çözeltisi ile renksiz kostik bazı bulunur.',
      macroProductsText: 'Maddeler birleştiğinde açık mavi berrak sıvı derhal jel kıvamında koyu mavi bir katı çökeltiye dönüşür.',
    },

    // 33. AgNO3 + NH3
    'AgNO3|NH3': {
      title: 'Diammingümüş(I) Kompleks İyon Oluşumu',
      canonical: 'D — Kompleksleşme tepkimesi ve A — Çökelme tepkimesi',
      typeCategories: ["complex","ppt"],
      pedagogicalNote: "İlk damlalarda Ag₂O çökeltisi oluşur (Çökelme); amonyak fazlasında bu çökelti çözünerek berrak [Ag(NH₃)₂]⁺ koordinasyon kompleksine dönüşür (Kompleksleşme).",
      typeCategory: 'complex',
      eq: 'AgNO₃(suda) + 2NH₃(suda) ⇌ [Ag(NH₃)₂]NO₃(suda)',
      netIonic: 'Ag⁺(suda) + 2NH₃(suda) ⇌ [Ag(NH₃)₂]⁺(suda)',
      spectators: 'NO₃⁻(suda)',
      products: '[Ag(NH₃)₂]⁺(suda, berrak kompleks çözelti)',
      mainProductSymbol: '[Ag(NH₃)₂]⁺',
      obs: ['none'],
      macroReactantsText: 'İki berrak ve renksiz çözelti deney masasında hazırdır.',
      macroProductsText: 'Maddeler karıştırıldığında çözelti tamamen berrak ve renksiz kalır; kompleks iyon çözünür durumdadır.',
    },

    // 34. Cu(NO3)2 + NH3
    'Cu(NO3)2|NH3': {
      title: 'Tetraaminbakır(II) Kompleks İyon Oluşumu',
      canonical: 'D — Kompleksleşme tepkimesi ve A — Çökelme tepkimesi',
      typeCategories: ["complex","ppt"],
      pedagogicalNote: "Amonyak eklendiğinde önce açık mavi Cu(OH)₂ katısı çöker (Çökelme); amonyak ilavesiyle çökelti çözünerek koyu safir mavisi [Cu(NH₃)₄]²⁺ kompleksine dönüşür (Kompleksleşme).",
      typeCategory: 'complex',
      eq: 'Cu(NO₃)₂(suda) + 4NH₃(suda) → [Cu(NH₃)₄](NO₃)₂(suda, derin safir)',
      netIonic: 'Cu²⁺(suda) + 4NH₃(suda) → [Cu(NH₃)₄]²⁺(suda, safir)',
      spectators: 'NO₃⁻(suda)',
      products: '[Cu(NH₃)₄]²⁺ (koyu safir lacivert çözelti)',
      mainProductSymbol: '[Cu(NH₃)₄]²⁺',
      obs: ['color'],
      toColor: '#0a1d63',
      macroReactantsText: 'Açık gök mavisi bakır çözeltisi ile renksiz amonyak çözeltisi masada bekler.',
      macroProductsText: 'Amonyak eklendiği anda çözelti aniden büyüleyici bir koyu safir lacivert renge bürünür; hiçbir çökelti oluşmaz.',
    },

    // 35. AgNO3 + Na2CO3
    'AgNO3|Na2CO3': {
      title: 'Gümüş Karbonat Soluk Sarı Çökelmesi',
      canonical: 'A — Çökelme tepkimesi',
      typeCategories: ["ppt"],
      pedagogicalNote: "Ag⁺ katyonları karbonat ile birleşerek suda çözünmeyen sarımsı-beyaz Ag₂CO₃ katısını çöktürür.",
      typeCategory: 'ppt',
      eq: '2AgNO₃(suda) + Na₂CO₃(katı) → Ag₂CO₃(katı, soluk sarı)↓ + 2NaNO₃(suda)',
      netIonic: '2Ag⁺(suda) + CO₃²⁻(suda) → Ag₂CO₃(katı, soluk sarı)↓',
      spectators: 'Na⁺(suda) ve NO₃⁻(suda)',
      products: 'Ag₂CO₃(katı, soluk sarı çökelti) + 2NaNO₃(suda)',
      mainProductSymbol: 'Ag₂CO₃(k)',
      obs: ['precipitate', 'color'],
      precipColor: '#fef08a',
      toColor: '#fef9c3',
      macroReactantsText: 'Renksiz gümüş çözeltisi ile katı beyaz sodyum karbonat tozu hazırlanmıştır.',
      macroProductsText: 'Maddeler birleştiğinde anında soluk sarı-krem renkli bir Ag₂CO₃ çökeltisi oluşur.',
    },

    // 36. Cu(NO3)2 + Na2CO3
    'Cu(NO3)2|Na2CO3': {
      title: 'Bazik Bakır(II) Karbonat Çökelmesi ve Gaz Çıkışı',
      canonical: 'A — Çökelme tepkimesi ve B — Asit–baz tepkimesi',
      typeCategories: ["ppt","acidbase"],
      pedagogicalNote: "Bakır(II) iyonları yeşil renkli bazik bakır karbonat [Cu₂CO₃(OH)₂] katısını çöktürür (Çökelme); sulu ortamdaki hidroliz dengesi sonucu CO₂ gazı açığa çıkar (Asit–Baz).",
      typeCategory: 'ppt',
      eq: '2Cu(NO₃)₂(suda) + 2Na₂CO₃(katı) + H₂O(sıvı) → Cu₂CO₃(OH)₂(katı, mavi-yeşil)↓ + 4NaNO₃(suda) + CO₂(gaz)↑',
      netIonic: '2Cu²⁺(suda) + 2CO₃²⁻(suda) + H₂O(sıvı) → Cu₂CO₃(OH)₂(katı)↓ + CO₂(gaz)↑',
      spectators: 'Na⁺(suda) ve NO₃⁻(suda)',
      products: 'Cu₂CO₃(OH)₂(katı, mavi-yeşil çökelti) + CO₂(gaz) + 4NaNO₃(suda)',
      mainProductSymbol: 'Cu₂CO₃(OH)₂(k)',
      obs: ['precipitate', 'gas', 'color'],
      precipColor: '#0d9488',
      toColor: '#0f766e',
      macroReactantsText: 'Berrak mavi bakır(II) nitrat çözeltisi ile beyaz sodyum karbonat tozu masadadır.',
      macroProductsText: 'Karışım anında mavi-yeşil renkli katı çökelti oluşturur ve hafif CO₂ gaz kabarcıkları açığa çıkar.',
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
        title: 'Bakır(II) Hidroksit Çökelmesi (Sınırlı Amonyak)',
        canonical: 'A — Çökelme tepkimesi',
        typeCategories: ['ppt'], typeCategory: 'ppt',
        pedagogicalNote: 'Amonyak zayıf bir bazdır (NH₃ + H₂O ⇌ NH₄⁺ + OH⁻). Kompleks için Cu²⁺ : NH₃ = 1 : 4 gerekir; beherde ise {start:Cu(NO3)2} mmol Cu²⁺ ve yalnızca {start:NH3} mmol NH₃ vardır, yani NH₃ sınırlayıcıdır. Oluşan OH⁻ iyonları Cu²⁺ ile açık mavi Cu(OH)₂ çökeltisi verir ({ppt} mmol); {free:Cu(NO3)2} mmol Cu²⁺ çözeltide kalır. Koyu mavi [Cu(NH₃)₄]²⁺ yalnızca NH₃ fazlasında oluşur (Fazla NH₃ koşulu).',
        eq: 'Cu(NO₃)₂(suda) + 2NH₃(suda) + 2H₂O(sıvı) → Cu(OH)₂(katı, açık mavi)↓ + 2NH₄NO₃(suda)',
        netIonic: 'Cu²⁺(suda) + 2NH₃(suda) + 2H₂O(sıvı) → Cu(OH)₂(katı)↓ + 2NH₄⁺(suda)',
        spectators: 'NO₃⁻(suda)',
        products: 'Cu(OH)₂(katı, açık mavi) + NH₄⁺(suda); artan Cu²⁺(suda)',
        mainProductSymbol: 'Cu(OH)₂',
        obs: ['precipitate'], precipColor: '#8fcdea', toColor: null,
        macroProductsText: 'Amonyak eklendikçe açık mavi, jel kıvamlı Cu(OH)₂ çökeltisi oluşur. NH₃ yetersiz olduğu için çökelti çözünmez ve koyu mavi renk oluşmaz; üstteki çözelti artan Cu²⁺ nedeniyle soluk mavi kalır.',
        scenarioExtra: 'Sınırlı NH₃ koşulu: iki çözelti de 50 mL × 0,10 M (Cu²⁺ : NH₃ = 1 : 1).'
      },
      excess: {
        title: 'Tetraaminbakır(II) Kompleks İyon Oluşumu (Fazla Amonyak)',
        canonical: 'D — Kompleksleşme tepkimesi ve A — Çökelme tepkimesi',
        typeCategories: ['complex', 'ppt'], typeCategory: 'complex',
        pedagogicalNote: 'Bu sanal koşulda amonyak 0,50 M’dir: {start:NH3} mmol NH₃, {start:Cu(NO3)2} mmol Cu²⁺ için gereken 20 mmol’ü aşar. İlk eklenen NH₃ önce açık mavi Cu(OH)₂ çöktürür (çökelme); NH₃ miktarı Cu²⁺’nin 2 katını aştıkça çökelti çözünür ve koyu mavi [Cu(NH₃)₄]²⁺ oluşur (kompleksleşme). Sonunda {complex} mmol kompleks oluşur ve {free:NH3} mmol NH₃ artar. Kompleksleşme bir dengedir; seyreltme ya da asit eklenmesi dengeyi geri kaydırır.',
        eq: 'Cu(NO₃)₂(suda) + 4NH₃(suda) ⇌ [Cu(NH₃)₄](NO₃)₂(suda, koyu mavi)',
        netIonic: 'Cu²⁺(suda) + 4NH₃(suda) ⇌ [Cu(NH₃)₄]²⁺(suda)  (ara basamak: Cu²⁺ + 2NH₃ + 2H₂O → Cu(OH)₂↓ + 2NH₄⁺)',
        spectators: 'NO₃⁻(suda)',
        products: '[Cu(NH₃)₄]²⁺(suda, koyu mavi); artan NH₃(suda)',
        mainProductSymbol: '[Cu(NH₃)₄]²⁺',
        obs: ['precipitate', 'color'], precipColor: '#8fcdea', toColor: '#0a1d63',
        macroProductsText: 'İlk amonyak damlalarıyla açık mavi Cu(OH)₂ çökeltisi görülür. Amonyak eklenmeye devam ettikçe çökelti çözünür ve çözelti koyu mavi renge döner.',
        scenarioExtra: 'Fazla NH₃ sanal koşulu: NH₃ 50 mL × 0,50 M, Cu(NO₃)₂ 50 mL × 0,10 M.',
        // Cu(NO₃)₂ poured into the excess NH₃: every drop meets NH₃ in excess, no Cu(OH)₂ forms.
        whenFirst: { NH3: {
          canonical: 'D — Kompleksleşme tepkimesi',
          typeCategories: ['complex'], typeCategory: 'complex',
          pedagogicalNote: 'Bu sanal koşulda amonyak 0,50 M’dir: {start:NH3} mmol NH₃, {start:Cu(NO3)2} mmol Cu²⁺ için gereken 20 mmol’ü aşar. Cu(NO₃)₂ çözeltisi fazla amonyağın içine döküldüğü için her damla NH₃ fazlasıyla karşılaşır; Cu(OH)₂ çökeltisi oluşmaz ve Cu²⁺ doğrudan koyu mavi [Cu(NH₃)₄]²⁺ kompleksine dönüşür. Sonunda {complex} mmol kompleks oluşur ve {free:NH3} mmol NH₃ artar. Dökme sırası ters olsaydı (NH₃ Cu²⁺ üzerine) önce geçici bir çökelti görülürdü. Kompleksleşme bir dengedir; seyreltme ya da asit eklenmesi dengeyi geri kaydırır.',
          netIonic: 'Cu²⁺(suda) + 4NH₃(suda) ⇌ [Cu(NH₃)₄]²⁺(suda)',
          obs: ['color'], precipColor: null,
          macroProductsText: 'Cu(NO₃)₂ çözeltisi amonyağın içine damladıkça her damla hemen koyu maviye döner. NH₃ fazlası olduğu için çökelti görülmez; çözelti berrak ve koyu mavidir.'
        } }
      }
    },
    'AgNO3|NH3': {
      limited: {
        title: 'Gümüş(I) Oksit Çökelmesi (Sınırlı Amonyak)',
        canonical: 'A — Çökelme tepkimesi',
        typeCategories: ['ppt'], typeCategory: 'ppt',
        pedagogicalNote: 'Amonyak çözeltisindeki OH⁻ iyonları Ag⁺ ile kahverengi Ag₂O çökeltisi verir. Berrak [Ag(NH₃)₂]⁺ kompleksi için Ag⁺ : NH₃ = 1 : 2 gerekir; beherde ise {start:AgNO3} mmol Ag⁺ ve {start:NH3} mmol NH₃ vardır (1 : 1). NH₃ yetmediği için {ppt} mmol Ag₂O çökeltisi kalır ve çözelti berraklaşmaz.',
        eq: '2AgNO₃(suda) + 2NH₃(suda) + H₂O(sıvı) → Ag₂O(katı, kahverengi)↓ + 2NH₄NO₃(suda)',
        netIonic: '2Ag⁺(suda) + 2NH₃(suda) + H₂O(sıvı) → Ag₂O(katı)↓ + 2NH₄⁺(suda)',
        spectators: 'NO₃⁻(suda)',
        products: 'Ag₂O(katı, kahverengi) + NH₄⁺(suda)',
        mainProductSymbol: 'Ag₂O',
        obs: ['precipitate', 'color'], precipColor: '#451a03', toColor: '#78350f',
        macroProductsText: 'Amonyak eklendiğinde berrak çözeltide kahverengi Ag₂O çökeltisi oluşur. NH₃ yetersiz olduğu için çökelti çözünmez; karışım bulanık ve kahverengi kalır.',
        scenarioExtra: 'Sınırlı NH₃ koşulu: iki çözelti de 50 mL × 0,10 M (Ag⁺ : NH₃ = 1 : 1).'
      },
      excess: {
        title: 'Diammingümüş(I) Kompleks İyon Oluşumu (Fazla Amonyak)',
        canonical: 'D — Kompleksleşme tepkimesi ve A — Çökelme tepkimesi',
        typeCategories: ['complex', 'ppt'], typeCategory: 'complex',
        pedagogicalNote: 'Bu sanal koşulda amonyak 0,50 M’dir: {start:NH3} mmol NH₃, {start:AgNO3} mmol Ag⁺ için gereken 10 mmol’ü aşar. İlk damlalarda kahverengi Ag₂O çöker (çökelme); NH₃ arttıkça çökelti çözünerek berrak ve renksiz [Ag(NH₃)₂]⁺ kompleksine dönüşür (kompleksleşme). Sonunda {complex} mmol kompleks oluşur ve {free:NH3} mmol NH₃ artar.',
        eq: 'AgNO₃(suda) + 2NH₃(suda) ⇌ [Ag(NH₃)₂]NO₃(suda)',
        netIonic: 'Ag⁺(suda) + 2NH₃(suda) ⇌ [Ag(NH₃)₂]⁺(suda)  (ara basamak: 2Ag⁺ + 2NH₃ + H₂O → Ag₂O↓ + 2NH₄⁺)',
        spectators: 'NO₃⁻(suda)',
        products: '[Ag(NH₃)₂]⁺(suda, berrak kompleks çözelti); artan NH₃(suda)',
        mainProductSymbol: '[Ag(NH₃)₂]⁺',
        obs: ['precipitate'], precipColor: '#451a03', toColor: null,
        macroProductsText: 'İlk amonyak damlalarıyla kahverengi Ag₂O bulanıklığı görülür. Amonyak eklenmeye devam ettikçe çökelti çözünür; son çözelti berrak ve renksizdir.',
        scenarioExtra: 'Fazla NH₃ sanal koşulu: NH₃ 50 mL × 0,50 M, AgNO₃ 50 mL × 0,10 M.',
        // AgNO₃ poured into the excess NH₃: Ag⁺ meets NH₃ in excess, no Ag₂O forms.
        whenFirst: { NH3: {
          canonical: 'D — Kompleksleşme tepkimesi',
          typeCategories: ['complex'], typeCategory: 'complex',
          pedagogicalNote: 'Bu sanal koşulda amonyak 0,50 M’dir: {start:NH3} mmol NH₃, {start:AgNO3} mmol Ag⁺ için gereken 10 mmol’ü aşar. AgNO₃ çözeltisi fazla amonyağın içine döküldüğü için her damla NH₃ fazlasıyla karşılaşır; Ag₂O çökeltisi oluşmaz ve Ag⁺ doğrudan berrak, renksiz [Ag(NH₃)₂]⁺ kompleksine dönüşür. Sonunda {complex} mmol kompleks oluşur ve {free:NH3} mmol NH₃ artar. Gözle görülen bir değişim olmaması tepkime olmadığı anlamına gelmez. Dökme sırası ters olsaydı (NH₃ Ag⁺ üzerine) önce geçici kahverengi bir çökelti görülürdü.',
          netIonic: 'Ag⁺(suda) + 2NH₃(suda) ⇌ [Ag(NH₃)₂]⁺(suda)',
          obs: ['none'], precipColor: null,
          macroProductsText: 'AgNO₃ çözeltisi amonyağın içine damladığında bulanıklık veya renk oluşmaz; karışım berrak ve renksiz kalır. Değişim gözle görülmese de Ag⁺ iyonları kompleks iyona dönüşür.'
        } }
      }
    },
    'Cu(NO3)2|HCl': {
      dilute: {
        title: 'Bakır(II) Nitrat ve Seyreltik HCl: Belirgin Tepkime Yok',
        canonical: 'E — Bu koşullarda belirgin bir tepkime gözlenmez',
        typeCategories: ['none'], typeCategory: 'none',
        pedagogicalNote: 'Karışımda Cl⁻ derişimi yalnızca 0,05 M’dir. [CuCl₄]²⁻ klorokompleksi ancak çok yüksek klorür derişiminde (birkaç mol/L) belirgin miktarda oluşur. Bu koşulda Cu²⁺(suda) ve Cl⁻(suda) iyonları ayrı ayrı kalır ve mavi renk korunur. Kompleksleşmenin derişime bağlı bir denge olduğunu görmek için Derişik HCl koşulunu dene.',
        eq: 'Cu(NO₃)₂(suda) + HCl(suda) → belirgin tepkime yok (iyonlar ayrı kalır)',
        netIonic: 'Bu koşulda net iyon denklemi yazılmaz; Cu²⁺(suda), NO₃⁻(suda), H₃O⁺(suda) ve Cl⁻(suda) serbest kalır.',
        spectators: 'Tüm iyonlar: Cu²⁺, NO₃⁻, H⁺ ve Cl⁻ (suda)',
        products: 'Cu²⁺(suda), NO₃⁻(suda), H⁺(suda) ve Cl⁻(suda) iyonlarının karışımı',
        mainProductSymbol: 'Fiziksel Karışım',
        obs: ['none'], toColor: null,
        macroProductsText: 'Çözeltiler karışır; renk mavi kalır (seyrelme nedeniyle biraz açılır). Gaz, çökelti veya yeşil renk gözlenmez.',
        scenarioExtra: 'Seyreltik koşul: iki çözelti de 50 mL × 0,10 M; karışımda [Cl⁻] = 0,05 M.'
      },
      concentrated: {
        title: 'Klorokompleks Denge Oluşumu ve Renk Değişimi (Derişik HCl)',
        canonical: 'D — Kompleksleşme tepkimesi',
        typeCategories: ['complex'], typeCategory: 'complex',
        pedagogicalNote: 'Bu sanal koşulda HCl 6,0 M’dir; karışımda Cl⁻ derişimi yaklaşık 3 M olur. Bu yüksek klorür derişiminde Cu²⁺ iyonlarının bir kısmı sarı-yeşil [CuCl₄]²⁻ klorokompleksine dönüşür (yaklaşık {complex} mmol). Kalan {free:Cu(NO3)2} mmol mavi Cu²⁺ ile karışınca renk yeşile kayar. Denge tersinirdir: çözelti suyla seyreltilirse renk yeniden maviye döner.',
        eq: '[Cu(H₂O)₆]²⁺(suda, mavi) + 4Cl⁻(suda) ⇌ [CuCl₄]²⁻(suda, sarı-yeşil) + 6H₂O(sıvı)',
        netIonic: 'Cu²⁺(suda) + 4Cl⁻(suda) ⇌ [CuCl₄]²⁻(suda)',
        spectators: 'NO₃⁻(suda) ve H⁺(suda)',
        products: '[CuCl₄]²⁻(suda, sarı-yeşil) ve kalan Cu²⁺(suda)',
        mainProductSymbol: '[CuCl₄]²⁻',
        obs: ['color'], toColor: '#15803d',
        macroProductsText: 'Derişik asit eklendiğinde mavi renk yeşile kayar; çökelti oluşmaz. Karışım suyla seyreltilirse renk yeniden maviye döner.',
        scenarioExtra: 'Derişik HCl sanal koşulu: HCl 50 mL × 6,0 M (karışımda Cl⁻ ≈ 3 M); seyrelme ısısı ihmal edilir. Derişik HCl aşındırıcıdır ve çeker ocakta kullanılır.'
      }
    }
  };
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
      return REACTION_PAIRS[key];
    }

    var r1 = getReagent(r1Id);
    var r2 = getReagent(r2Id);
    var dry = r1 && r2 && r1.solid && r2.solid;
    var hasSolid = (r1 && r1.solid) || (r2 && r2.solid);
    var order = defaultOrder(key);
    return applyTemperature({
      title: 'Fiziksel Karışım (Kimyasal Tepkime Yok)',
      canonical: 'E — Bu koşullarda belirgin bir tepkime gözlenmez',
      typeCategory: 'none',
      typeCategories: ['none'],
      pedagogicalNote: dry ? 'İki kuru katı fiziksel olarak karışır. Sulu ortam bulunmadığı için tanecikler hidratlanmış değildir; başlangıçtaki katı yeni oluşan çökelti sayılmaz.' : 'Bu senaryo koşullarında belirgin kimyasal değişim gözlenmez. Çözünme veya mevcut katının dağılması, yeni çökelti oluşmasıyla aynı şey değildir.',
      eq: (r1 ? r1.f : 'Madde 1') + ' + ' + (r2 ? r2.f : 'Madde 2') + ' → Fiziksel Karışım (Belirgin Tepkime Yok)',
      netIonic: dry ? 'Bu kuru katı karışımı için net iyon denklemi yazılmaz.' : 'Bu koşullarda belirgin tepkime gözlenmez; net iyon denklemi yazılmaz.',
      spectators: 'Tüm tanecikler bağımsızdır (Fiziksel Karışım)',
      products: 'Fiziksel Karışım: ' + (r1 ? r1.f : '') + ' ve ' + (r2 ? r2.f : '') + ' serbest tanecikleri',
      mainProductSymbol: 'Fiziksel Karışım',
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
    if (rx.hasTempRise || rx.hasTempFall) {
      return 'Sıcaklık yaklaşık ' + formatNumber(d) + ' °C ' + (d > 0 ? 'artar' : 'düşer') + ' (ΔT ≈ ' + signed + ').' +
        (physical ? ' Bu değişim katının çözünmesinden kaynaklanır; yeni madde oluşmaz, fiziksel bir değişimdir.' : '');
    }
    if (d === 0) return 'Sıcaklık değişmez.';
    return 'Sıcaklıkta belirgin değişim olmaz (ΔT ≈ ' + signed + '; ' + formatNumber(TEMPERATURE.noticeable) +
      ' °C’den küçük farklar ölçüm belirsizliği içinde kalır).';
  }
  // Fills the amount placeholders of the card texts from the stoichiometry engine
  // (amounts of the default pouring order and the given condition).
  var amountModel = null;
  function formatMmol(v) { v = Number(v) || 0; return v < 0.05 ? '0' : v.toFixed(1).replace('.', ','); }
  function fillAmounts(text, a) {
    if (!text || text.indexOf('{') < 0) return text;
    return text.replace(/\{(start|free|reacted|ppt|complex|gas|solidLeft|solidLeftG)(?::([^}]+))?\}/g, function(all, field, id) {
      if (!a) return '…';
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
    var d = roundDelta(rx);
    rx.hasTempRise = d > 0 && isNoticeable(d);
    rx.hasTempFall = d < 0 && isNoticeable(d);
    var obs = (rx.obs || []).filter(function(k) { return k !== 'temp' && k !== 'none'; });
    if (rx.hasTempRise || rx.hasTempFall) obs.push('temp');
    rx.obs = obs.length ? obs : ['none'];
    rx.temperatureEstimated = !!m;
    rx.temperatureModelNote = m ? 'Model tahmini, ±' + formatNumber(TEMPERATURE.uncertainty) + ' °C' + (m.lossIncluded ? '; ısı kaybı dahil' : '') : '';
    rx.temperatureText = temperatureSentence(rx);
    rx.macroProductsText = (rx.macroProductsBase ? rx.macroProductsBase + ' ' : '') + rx.temperatureText;
    rx.scenarioNote = (m ? 'Sıcaklıklar tüm çiftlerde aynı ısı modeliyle hesaplanan tahminlerdir: tepkimeye giren ve çözünen miktarlar, 25 °C standart oluşum entalpilerinden tepkime/çözünme entalpileri ve çözeltinin ısı kapasitesi (4,18 J/(g·°C)) kullanılır; kabın ısı kapasitesi ihmal edilir' +
      (m.slow ? ', yavaş tepkimede çevreye ısı kaybı hesaba katılır ve ulaşılan en uç değer gösterilir' : '') + '. ' : 'Sıcaklık modeli yüklenmedi. ') +
      'Termometre belirsizliği ±' + formatNumber(TEMPERATURE.uncertainty) + ' °C; |ΔT| < ' + formatNumber(TEMPERATURE.noticeable) + ' °C ise “belirgin değişim yok” sayılır.' +
      (SCENARIO_EXTRA[[id1, id2].sort().join('|')] ? ' ' + SCENARIO_EXTRA[[id1, id2].sort().join('|')] : '') +
      (rx.scenarioExtraText ? ' ' + rx.scenarioExtraText : '');
    return rx;
  }
  var SCENARIO_EXTRA = {
    'H2O2|KI': 'İyodür katalizi modellenir. Deterjan eklenmediği için gaz kabarcıkları gösterilir; kalıcı sabun köpüğü oluşturulmaz. İyot rengi koşula bağlıdır. Bu derişimde bozunma yavaştır (yarılanma ≈ 20 dk), açığa çıkan ısı çevreye kaybolur.'
  };
  // Recomputes every card (temperatures and amount texts). Pairs with virtual conditions
  // are rebuilt; REACTION_PAIRS holds their default condition.
  function refreshCards() {
    variantCache = {};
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

  // Global erişim
  window.MebiData = {
    REAGENTS: REAGENTS,
    experimentDefaults: EXPERIMENT_DEFAULTS,
    initialAmount: initialAmount,
    OBS: OBS,
    REACTION_PAIRS: REACTION_PAIRS,
    getReagent: getReagent,
    getReaction: getReaction,
    temperature: TEMPERATURE,
    setTemperatureModel: setTemperatureModel,
    setAmountModel: setAmountModel,
    REACTION_VARIANTS: REACTION_VARIANTS,
    reactionConditions: reactionConditions,
    reactionCondition: reactionCondition,
    setReactionCondition: setReactionCondition,
    isNoticeableTemperatureChange: isNoticeable,
    showsHeating: showsHeating,
    foldTR: foldTR
  };

})(window);
