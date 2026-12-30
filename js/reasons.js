/* Per-symptom reasons ("Neden?") for every reagent pair.
 * One short reason for each scientific-observation row (gas, precipitate, colour, temperature),
 * built from the site's own data: the net ionic equation and products (data.js), the reaction
 * profile (gas, precipitate, catalyst, kinetics) and the heat terms of the temperature model
 * (stoichiometry.js). Nothing here is a second chemistry model: when amounts or equilibria
 * change in stoichiometry.js, the reasons follow. Used by the teacher review page (ogretmen.html)
 * and, later, by the scientific-observation panel. */
(function(root) {
  'use strict';
  var SYMPTOMS = [['gas', 'Gaz'], ['precipitate', 'Çökelti'], ['color', 'Renk'], ['temp', 'Sıcaklık']];
  var GAS = { CO2: 'CO₂', O2: 'O₂', Cl2: 'Cl₂' };
  var CATALYST_ION = { KI: 'I⁻', 'Cu(NO3)2': 'Cu²⁺' };
  var CARBONATE = { NaHCO3: 'HCO₃⁻', Na2CO3: 'CO₃²⁻', CaCO3: 'CaCO₃' };
  var SOLUBILITY = { 'Ca(OH)₂': 'az', 'PbCl₂': 'az' }; // slightly soluble, not "çok az"

  function D() { return root.MebiData; }
  function S() { return root.MebiStoichiometry; }
  function signed(v) { return (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1).replace('.', ','); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function join(list) { return list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' ve ' + list[list.length - 1]; }
  function soluble(species) { return SOLUBILITY[species] || 'çok az'; }
  function strip(sp) { return sp.replace(/\((suda|k|s|g)\)/g, '').replace(/[↓↑]/g, '').replace(/·.*$/, '').trim().replace(/^\d+/, ''); }
  // Species on each side of the first net ionic step, without water and state labels.
  function sides(net) {
    var parts = String(net || '').split(';')[0].replace(/\(.*?katalizör.*?\)/, '').split(/→|⇌/);
    function list(s) { return String(s || '').split(' + ').map(strip).filter(function(x) { return x && x !== 'H₂O'; }); }
    return { left: list(parts[0]), right: list(parts[1]) };
  }
  function processName(label) {
    if (/çözünmesi/.test(label)) return label.replace(' çözünmesi', '') + ' katısının suda çözünmesi';
    if (/çözeltide kalır/.test(label)) return 'oluşan gazın bir kısmının suda çözünmesi';
    if (label === 'çökelme') return 'çökelme tepkimesi';
    if (label === 'kompleks oluşumu') return 'kompleks oluşumu';
    return 'tepkime';
  }
  function reagent(id) { return D().REAGENTS.filter(function(r) { return r.id === id; })[0]; }

  function gasReason(c) {
    var p = c.p, sd = c.sd, has = c.has, carbon = c.carbon, rx = c.rx;
    var sparse = p && p.note && /çözeltide kalır/.test(p.note) ? ' Gazın büyük kısmı çözeltide kaldığı için kabarcıklar seyrek olabilir.' : '';
    if (c.oc.gas) {
      var g = GAS[p.gas.species];
      if (p.catalyst) return 'H₂O₂ kendiliğinden çok yavaş su ve O₂’ye ayrışır. ' + CATALYST_ION[p.catalyst] + ' iyonları katalizör olarak bu ayrışmayı hızlandırır; oluşan O₂ kabarcık olarak çıkar.' +
        (p.note && /yavaş/.test(p.note) && p.catalyst !== 'KI' ? ' Bu derişimde hızlanma azdır; kabarcıklar geç ve seyrek görünür.' : '');
      if (p.gas.species === 'O2') return 'Ag⁺ iyonları H₂O₂ ile tepkimeye girer; H₂O₂ yükseltgenirken O₂ gazı oluşur ve kabarcık olarak çıkar. Tepkime yavaş olduğu için kabarcıklar geç ve seyrek görünür.';
      if (p.special === 'carbonate') return 'H₃O⁺ iyonları önce CO₃²⁻’yi HCO₃⁻’e, sonra HCO₃⁻’i CO₂ ve suya dönüştürür. CO₂ suda az çözündüğü için fazlası kabarcık olarak çıkar.';
      if (has('NaHCO3') && has('HCl')) return 'H₃O⁺ iyonları HCO₃⁻ iyonlarıyla tepkimeye girince CO₂ ve su oluşur (HCO₃⁻(suda) + H₃O⁺(suda) → CO₂(g) + 2H₂O(s)). CO₂ suda az çözündüğü için fazlası kabarcık olarak çıkar.';
      if (has('NaHCO3')) return join(sd.left.filter(function(x) { return !/HCO₃/.test(x); })) + ' iyonları karbonatı katı olarak bağlar. Bu sırada HCO₃⁻ iyonları CO₃²⁻, CO₂ ve suya dönüşür (2HCO₃⁻(suda) → CO₃²⁻(suda) + CO₂(g) + H₂O(s)). CO₂ suda az çözündüğü için fazlası kabarcık olarak çıkar.' + sparse;
      var partner = sd.left.filter(function(x) { return x !== 'CaCO₃' && !/HCO₃|CO₃/.test(x); });
      return (partner.length ? join(partner) + ' iyonları ' : '') + (CARBONATE[carbon] || 'karbonat') + (carbon === 'CaCO3' ? ' ile' : ' iyonlarıyla') + ' tepkimeye girince ' + g + ' oluşur. ' + g + ' suda az çözündüğü için fazlası kabarcık olarak çıkar.' + sparse;
    }
    if (!c.active || rx.typeCategory === 'none') {
      if (has('H2O2')) return 'H₂O₂ kendiliğinden çok yavaş ayrışır. Bu karışımda ayrışmayı hızlandıran bir tür olmadığı için O₂ kabarcığı gözlenmez.';
      if (carbon) return (carbon === 'CaCO3' ? 'CaCO₃' : CARBONATE[carbon] + ' iyonları') + ' CO₂’yi yalnızca bir asitle (H₃O⁺) karşılaşınca verir. Bu karışımda asit olmadığı için gaz oluşmaz.';
      return 'Karışımda tepkime olmaz; gaz oluşturacak yeni bir madde yoktur.';
    }
    if (has('NaHCO3') && has('NaOH')) return 'HCO₃⁻ burada asitle değil bazla (OH⁻) karşılaşır; CO₂ yerine CO₃²⁻ ve su oluşur. Bu yüzden gaz çıkmaz.';
    if (!sd.right.length) return 'H₃O⁺ ve OH⁻ iyonları birleşip su oluşturur; gaz oluşmaz.';
    return 'Tepkimede oluşan ' + join(sd.right) + ' gaz değildir; bu yüzden kabarcık çıkmaz.';
  }

  function precipitateReason(c) {
    var p = c.p, sd = c.sd, has = c.has, ppt = c.ppt, slow = p && p.kinetics ? ' Bu çökelme yavaştır; bulanıklık zamanla artar.' : '';
    if (c.oc.precipitate) {
      if (ppt === 'Ag') return 'Ag⁺ iyonları elektron alarak metalik gümüşe (Ag) dönüşür. Metal suda çözünmediği için katı olarak ayrılır.';
      if (has('CaCO3')) return join(sd.left.filter(function(x) { return x !== 'CaCO₃'; })) + ' iyonları CaCO₃ katısının yüzeyindeki karbonatla birleşir. ' + ppt + ' suda CaCO₃’tan da az çözündüğü için yüzeyde yeni bir katı oluşur.';
      if (has('NaHCO3')) return 'HCO₃⁻ iyonlarından oluşan CO₃²⁻ iyonları ' + join(sd.left.filter(function(x) { return !/HCO₃/.test(x); })) + ' ile birleşince ' + ppt + ' oluşur. ' + ppt + ' suda ' + soluble(ppt) + ' çözündüğü için çözeltiden katı olarak ayrılır.' + slow;
      var ions = sd.left.filter(function(x) { return x !== 'NH₃'; });
      if (has('NH3')) ions = ions.concat('OH⁻');
      if (has('KI') && has('Cu(NO3)2')) return 'Cu²⁺ iyonları I⁻ iyonlarından elektron alarak Cu⁺’ya indirgenir. Cu⁺ ve I⁻ iyonları birleşince CuI oluşur. CuI suda çok az çözündüğü için çözeltiden katı olarak ayrılır.';
      return (has('NH3') ? 'NH₃ suda OH⁻ iyonları oluşturur. ' : '') + join(ions) + ' iyonları bir araya gelince ' + ppt + ' oluşur. ' + ppt + ' suda ' + soluble(ppt) + ' çözündüğü için çözeltiden katı olarak ayrılır.' + slow + (c.complex ? ' NH₃ fazla olduğu için bu katı sonra ' + c.complex + ' iyonunu oluşturarak yeniden çözünür.' : '');
    }
    if (has('CaCO3') && c.oc.gas) return 'CaCO₃ katısı asitte çözünerek harcanır. Oluşan Ca²⁺ ve Cl⁻ iyonları suda çözündüğü için yeni bir katı oluşmaz.';
    if (has('CaCO3')) return 'Kaptaki beyaz katı başlangıçta eklenen CaCO₃’tır; tepkimeye girmeden kalır. Yeni bir katı oluşmaz.';
    if (c.dry) return 'İki madde de katıdır ve ortamda su yoktur; aralarında tepkime gözlenmez. Kaptaki beyaz katı başlangıçta eklenen tozların karışımıdır.';
    if (!c.active || c.rx.typeCategory === 'none') return (c.solid ? 'Eklenen ' + c.solid.f + ' katısı suda çözünür. ' : '') + 'Karışımdaki iyonlar birbirleriyle suda çözünen bileşikler oluşturur; bu yüzden katı ayrılmaz.';
    return 'Tepkimenin ürünleri suda çözünür; çözeltiden ayrılan bir katı olmaz.';
  }

  function colorReason(c) {
    var oc = c.oc, has = c.has, ppt = c.ppt, p = c.p, where = oc.colorWhere || [], cu = has('Cu(NO3)2');
    if (cu && c.complex) return 'Cu²⁺ iyonları NH₃ ile birleşerek ' + c.complex + ' iyonunu oluşturur. Deney sonundaki koyu mavi renk bu iyondan gelir.';
    if (cu && has('HCl') && c.active) return 'Cl⁻ derişimi yüksek olduğu için Cu²⁺ iyonlarının bir kısmı [CuCl₄]²⁻ iyonuna dönüşür. Bu iyon sarıdır; kalan mavi Cu²⁺ ile birlikte çözelti sarı-yeşil görünür.';
    if (c.complex && oc.precipitate) return 'Karıştırma sırasında oluşan Ag₂O kahverengidir. NH₃ fazla olduğu için çözünür ve renksiz ' + c.complex + ' iyonu oluşur; deney sonunda çözelti renksizdir.';
    if (oc.color && where.indexOf('precipitate') > -1 && where.indexOf('solution') < 0)
      return 'Gördüğün renk oluşan ' + (ppt === 'Ag' ? 'metalik gümüşün' : ppt + ' katısının') + ' rengidir; renk çözeltiden değil, oluşan katıdan gelir.';
    if (oc.color && has('KI') && cu) return 'Cu²⁺ iyonları I⁻ iyonlarını I₂’ye yükseltger. Kahverengi renk çözeltideki I₂’den gelir. Cu²⁺ iyonlarının bir kısmı harcanır; kalanların mavisi koyu kahverengi içinde seçilmez.';
    if (oc.color && has('KI')) return 'Ayrışma sırasında I⁻ iyonlarının bir kısmı I₂’ye yükseltgenir. I₂ çözeltiye sarı-kahverengi renk verir.';
    if (cu && !c.active) return 'Mavi renk Cu²⁺ iyonlarından gelir. Tepkime olmadığı için Cu²⁺ yalnızca seyrelir; mavi biraz açılır ama yeni bir renk oluşmaz.';
    if (cu && p && p.catalyst) return 'Cu²⁺ burada katalizördür; harcanmaz. Mavi renk Cu²⁺ iyonlarından gelir ve yalnızca seyrelir, yeni bir renk oluşmaz.';
    if (c.dry) return 'İki toz da beyazdır ve aralarında tepkime gözlenmez; renk değişmez.';
    if (cu && has('HCl')) return 'Mavi renk Cu²⁺ iyonlarından gelir. Cl⁻ bu derişimde rengi belirgin biçimde değiştirmez; mavi yalnızca seyrelir.';
    if (oc.precipitate) return 'Oluşan ' + ppt + ' beyazdır, diğer ürünler renksizdir. Bu yüzden belirgin bir renk değişimi olmaz.';
    if (c.active && c.rx.typeCategory !== 'none') return 'Tepken ve ürün tanecikleri renksizdir; bu yüzden renk değişmez.';
    return 'Karışımdaki iyonların hepsi renksizdir ve yeni madde oluşmaz; renk değişmez.';
  }

  // Which process gives or takes the heat, from the temperature model's heat terms.
  function tempReason(c) {
    var th = S().thermal(c.id1, c.id2, D().reactionCondition(c.id1, c.id2)), terms = th.terms || [], d = c.delta;
    if (!terms.length && c.active) return 'Bu tepkimenin ısısı modelde hesaplanmaz; derişik asidin seyrelmesi de ısı verebilir. Bu yüzden bu koşulda kesin bir ısınma ya da soğuma sonucu verilmez.';
    if (!terms.length) return 'Tepkime olmaz ve çözünürken ısı alan ya da veren bir katı da yok. Isı alışverişi olmadığı için sıcaklık belirgin değişmez.';
    var exo = terms.filter(function(t) { return t.q < 0; }).sort(function(a, b) { return a.q - b.q; });
    var endo = terms.filter(function(t) { return t.q > 0; }).sort(function(a, b) { return b.q - a.q; });
    var main = d >= 0 ? exo[0] : endo[0], other = d >= 0 ? endo[0] : exo[0], text, balanced = false, weaker = false;
    if (main) {
      text = cap(processName(main.label)) + (main.q < 0 ? ' ısı verir (ekzotermik).' : ' ısı alır (endotermik).');
      balanced = !!other && Math.abs(other.q) > 0.6 * Math.abs(main.q);
      weaker = !balanced && !!other && Math.abs(other.q) > 0.2 * Math.abs(main.q);
      if (balanced) text += ' ' + cap(processName(other.label)) + (other.q < 0 ? ' ise ısı verir;' : ' ise ısı alır;') + ' ikisi birbirini büyük ölçüde dengeler.';
      else if (weaker) text += ' ' + cap(processName(other.label)) + (other.q < 0 ? ' ısı verir' : ' ısı alır') + ' ama daha azdır.';
    } else text = 'Isı alışverişi çok küçüktür.';
    if (D().isNoticeableTemperatureChange(d)) return text + (d > 0 ? ' Açığa çıkan ısı çözeltiyi ısıtır: ΔT ≈ ' + signed(d) + ' °C.' : ' Bu ısı çözeltiden alındığı için sıcaklık düşer: ΔT ≈ ' + signed(d) + ' °C.');
    var limit = String(D().temperature.noticeable.toFixed(1)).replace('.', ',');
    return text + (balanced || weaker ? ' Sonuçta' : ' Ama ısı miktarı küçüktür;') + ' ΔT ≈ ' + signed(d) + ' °C, ' + limit + ' °C eşiğinin altında kalır.' +
      (th.slow ? (d < 0 ? ' Tepkime yavaş olduğu için bu sırada çevreden ısı alınır ve fark daha da azalır.' : ' Tepkime yavaş olduğu için ısı açığa çıktıkça çevreye kaçar.') : '');
  }

  /* { pair, title, type, net, rows: { gas|precipitate|color|temp: { value, text } } } for one pair. */
  function forPair(id1, id2) {
    var data = D(), rx = data.getReaction(id1, id2);
    if (!rx) return null;
    var oc = root.MebiPrediction.outcomes(rx), p = S().profile(id1, id2), ids = [id1, id2];
    var a = reagent(id1), b = reagent(id2);
    var c = {
      id1: id1, id2: id2, rx: rx, oc: oc, p: p, active: !!(p && p.active), sd: sides(rx.netIonic),
      has: function(id) { return ids.indexOf(id) > -1; },
      solid: a && a.solid ? a : b && b.solid ? b : null,
      carbon: ids.filter(function(id) { return CARBONATE[id]; })[0],
      ppt: p && p.ppt && p.ppt.species,
      dry: !!(a && a.solid && b && b.solid),
      complex: (rx.typeCategories || [rx.typeCategory]).indexOf('complex') > -1 && ids.indexOf('NH3') > -1 ? rx.mainProductSymbol : '',
      delta: Math.round(((rx.tempFinal || 0) - (rx.tempInit || 0)) * 10) / 10
    };
    var tempValue = oc.temp === 'up' ? 'Arttı' : oc.temp === 'down' ? 'Azaldı' : 'Eşiğin altında';
    return {
      pair: a.f + ' + ' + b.f, ids: ids, title: rx.title, type: rx.typeCategory, net: rx.netIonic || '', teacherNote: rx.teacherNote || '',
      rows: {
        gas: { value: oc.gas ? 'Var' : 'Yok', text: gasReason(c) },
        precipitate: { value: oc.precipitate ? 'Var' : 'Yok', text: precipitateReason(c) },
        color: { value: oc.color ? 'Var' : 'Yok', text: colorReason(c) },
        temp: { value: tempValue, text: tempReason(c) }
      }
    };
  }

  // Every pair in reagent order (66 pairs).
  function all() {
    var ids = D().REAGENTS.map(function(r) { return r.id; }), out = [];
    for (var i = 0; i < ids.length; i++) for (var j = i + 1; j < ids.length; j++) {
      var item = forPair(ids[i], ids[j]);
      if (item) out.push(item);
    }
    return out;
  }

  root.MebiReasons = { SYMPTOMS: SYMPTOMS, forPair: forPair, all: all };
})(typeof window !== 'undefined' ? window : this);
