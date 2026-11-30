/* The particle-relationship activity and equation-balancing builder in Model stage (5. Model). */
(function(window){
  'use strict';
  var KEY='tepkime_arenasi_particle_models_v1';
  var roles=[
    ['reactant','Tepkimeye katılan (bir bölümü artabilir)'],
    ['solid','Oluşan çökelti / katı'],
    ['gas','Oluşan gaz'],
    ['water','Oluşan su'],
    ['other','Diğer ürün / kompleks'],
    ['spectator','Seyirci iyon'],
    ['solvent','Çözücü'],
    ['catalyst','Katalizör (korunan tür)'],
    ['unchanged','Diğer değişmeden kalan']
  ];

  // Board zones of the relationship view. A species dropped on "Ürünler" (or on "Korunan" when two
  // kept roles exist) waits as a pending value until the learner picks its kind.
  var PENDING = ['product', 'kept'];
  var PRODUCT_SUBS = [['gas','gaz'],['solid','katı'],['water','su'],['other','diğer']];
  var KEPT_SUBS = [['catalyst','katalizör'],['unchanged','değişmeyen']];
  function isRoleValue(v){ return roles.some(function(r){ return r[0] === v; }) || PENDING.indexOf(v) >= 0; }
  function zoneOf(v){
    return v === 'reactant' ? 'reactant' : ['product','solid','gas','water','other'].indexOf(v) >= 0 ? 'product' :
      v === 'spectator' ? 'spectator' : v === 'solvent' ? 'solvent' : ['kept','catalyst','unchanged'].indexOf(v) >= 0 ? 'kept' : '';
  }

  // "Diğer değişmeden kalan" is offered only where the selected net reaction has such a species.
  function roleOptions(model){
    var needed = !!(model && model.species && model.species.some(function(p){ return p.role === 'unchanged'; }));
    return roles.filter(function(r){ return r[0] !== 'unchanged' || needed; });
  }

  // The net reaction (and virtual condition) the roles are judged against.
  function netReactionHTML(model){
    if (!model || !model.equation) return '';
    return '<p class="model-net-reaction"><span class="model-net-reaction-label">Roller bu net tepkimeye göre' +
      (model.conditionLabel ? ' · ' + esc(model.conditionLabel) : '') + ':</span> <strong>' + esc(model.equation.equation) + '</strong></p>';
  }

  function esc(v){
    return String(v==null?'':v).replace(/[&<>"']/g,function(c){
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
    });
  }

  function data(state){
    return window.MebiExplanationModel ? window.MebiExplanationModel.build(state) : null;
  }

  function entries(){
    var all = JSON.parse(localStorage.getItem(KEY) || '{}');
    return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  }

  function canEnter(state){
    return !!(window.MebiExplanation.eligible(state) && window.MebiExplanation.get(state).revisions.length);
  }

  function get(state){
    var id = state.observation && state.observation.record && state.observation.record.id;
    var pair = [state.selectedSlot1, state.selectedSlot2].join('|');
    // Roles are judged against the net reaction of the chosen condition: keep them per condition.
    var condition = (window.MebiData && window.MebiData.reactionCondition ? window.MebiData.reactionCondition(state.selectedSlot1, state.selectedSlot2) : null) || null;
    if (!state.particleModel || state.particleModel.observationId !== id || state.particleModel.pair !== pair || state.particleModel.condition !== condition) {
      var saved;
      try { saved = entries()[id]; } catch(e){}
      var legacy = window.MebiExplanation.get(state).legacyAssignments || {};
      var draft = {
        version: 1,
        observationId: id,
        pair: pair,
        condition: condition,
        subView: 'relationships',
        assignments: {},
        equationDraft: { reactants: [], products: [] },
        equationFeedback: { message: '', error: false },
        equationSaved: false,
        revisions: [],
        message: '',
        error: false,
        storageError: false
      };
      var source = saved && saved.version === 1 && saved.pair === pair && (saved.condition || null) === condition ? saved : null;
      var assignments = source ? source.assignments : saved && saved.pair === pair ? {} : legacy;
      if (assignments && typeof assignments === 'object') {
        Object.keys(assignments).forEach(function(kind){
          if (isRoleValue(assignments[kind])) {
            draft.assignments[kind] = assignments[kind];
          }
        });
      }
      if (source && Array.isArray(source.revisions)) draft.revisions = source.revisions;
      if (source && source.subView) draft.subView = source.subView;
      if (source && source.equationDraft && Array.isArray(source.equationDraft.reactants) && Array.isArray(source.equationDraft.products)) {
        draft.equationDraft = source.equationDraft;
      }
      if (source && source.equationFeedback) draft.equationFeedback = source.equationFeedback;
      if (source && source.equationSaved) draft.equationSaved = source.equationSaved;
      state.particleModel = draft;
    }
    return state.particleModel;
  }

  function persist(state){
    if (state.exampleAttempt) return;
    var draft = get(state);
    try {
      var all = entries();
      all[draft.observationId] = {
        version: 1,
        observationId: draft.observationId,
        pair: draft.pair,
        condition: draft.condition || null,
        subView: draft.subView || 'relationships',
        assignments: draft.assignments,
        revisions: draft.revisions,
        equationDraft: draft.equationDraft || { reactants: [], products: [] },
        equationFeedback: draft.equationFeedback || { message: '', error: false },
        equationSaved: !!draft.equationSaved
      };
      localStorage.setItem(KEY, JSON.stringify(all));
      draft.storageError = false;
    } catch(e) {
      draft.storageError = true;
    }
  }

  function setSubView(state, view){
    var draft = get(state);
    draft.subView = (view === 'equation') ? 'equation' : 'relationships';
    if (state.modelHelpTimeout) { clearTimeout(state.modelHelpTimeout); state.modelHelpTimeout = null; }
    persist(state);
    return true;
  }

  function validate(state){
    var model = data(state), draft = get(state);
    return {
      ready: !!model,
      missing: model ? model.species.filter(function(p){ return !roles.some(function(r){ return r[0] === draft.assignments[p.key||p.kind]; }); }) : [],
      pending: model ? model.species.filter(function(p){ return PENDING.indexOf(draft.assignments[p.key||p.kind]) >= 0; }) : [],
      different: model ? model.species.filter(function(p){ var v = draft.assignments[p.key||p.kind]; return v && PENDING.indexOf(v) < 0 && v !== p.role; }) : []
    };
  }

  function status(state){
    var draft = get(state);
    var el = document.getElementById('modelStatus');
    if (!el) return;
    el.setAttribute('role', draft.error ? 'alert' : 'status');
    el.setAttribute('aria-live', draft.error ? 'assertive' : 'polite');
    if (draft.subView === 'equation') {
      // Equation validation belongs beside the draft and conservation table.
      el.textContent = draft.storageError ? 'Bu oturumda korunuyor; tarayıcıya kaydedilemedi.' : '';
    } else {
      el.textContent = draft.storageError
        ? 'Bu oturumda korunuyor; tarayıcıya kaydedilemedi.'
        : draft.message || '';
    }
    var feedbackEl = document.getElementById('modelFeedback');
    if (feedbackEl) feedbackEl.classList.toggle('is-error', draft.subView === 'equation' ? !!draft.storageError : draft.error);
  }

  function speciesName(p){ return p.label + (p.caption ? ' (' + p.caption + ')' : ''); }

  // Role feedback that names the usual confusions: a partly left-over reactant is not a
  // spectator; a catalyst is not a spectator; solvent water differs from reacting water.
  function differenceMessage(model, draft, different){
    var rest = [];
    var hints = different.map(function(p){
      var hint = roleHint(p, draft.assignments[p.key||p.kind]);
      if (!hint) rest.push(p);
      return hint;
    }).filter(Boolean);
    return hints.concat(rest.length ? [rest.map(speciesName).join(', ') + ' için seçtiğin rolleri yeniden incele.'] : []).join(' ');
  }

  function roleHint(p, chosen){
    return (function(){
      if (p.role === 'reactant' && chosen === 'spectator') return speciesName(p) + ' net tepkimeye girdi' + (p.partial ? '; bir bölümünün artması onu seyirci yapmaz' : '') + '.';
      if (p.role === 'catalyst' && chosen === 'spectator') return speciesName(p) + ' tepkimeyi hızlandırıp sonunda korunur; bu katalizördür, seyirci iyon değil.';
      if (p.role === 'spectator' && chosen === 'reactant') return speciesName(p) + ' seçilen net tepkimede yer almaz; değişmeden çözeltide kalır.';
      if (p.key === 'H2O_solvent') return 'Çözücü su ile net tepkimedeki suyu ayrı düşün: ' + speciesName(p) + ' ortamı oluşturur.';
      if (p.kind === 'H2O' && chosen === 'solvent') return speciesName(p) + ' bu net tepkimede ' + (p.role === 'reactant' ? 'tepken' : 'ürün') + ' olarak yer alır; çözücü su ayrı kartta.';
      return '';
    })();
  }

  function limitingMessage(model){
    var l = model && model.limiting;
    if (!l) return '';
    return ' Sınırlayıcı tepken: ' + l.reagent + ' (' + l.exhausted.join(', ') + ' tükendi); ' + l.leftover.join(', ') + ' tepkimeye girdi ama bir bölümü arttı.';
  }

  function check(state){
    var result = validate(state), draft = get(state), model = data(state);
    draft.error = !result.ready || !!(result.missing.length || result.different.length);
    draft.message = !result.ready
      ? 'Tanecik modeli hazırlanıyor…'
      : result.pending.length && result.pending.length === result.missing.length
        ? result.pending.map(speciesName).join(', ') + ' için türü de seç (ürünse gaz / katı / su / diğer).'
      : result.missing.length
        ? 'Henüz rol vermediğin ' + result.missing.length + ' tanecik var.'
        : result.different.length
          ? differenceMessage(model, draft, result.different)
          : 'Tanecik rollerin bu öğretim modeliyle uyumlu.' + limitingMessage(model) + ' Modelini kaydedebilirsin.';
    status(state);
    return !draft.error;
  }

  function save(state){
    if (!canEnter(state) || !check(state)) return false;
    var draft = get(state), assignments = JSON.parse(JSON.stringify(draft.assignments)), explanation = window.MebiExplanation.get(state), last = draft.revisions[draft.revisions.length - 1];
    if (!last || JSON.stringify(last.assignments) !== JSON.stringify(assignments) || last.explanationRevision !== explanation.revisions.length) {
      draft.revisions.push({
        assignments: assignments,
        explanationRevision: explanation.revisions.length,
        createdAt: new Date().toISOString()
      });
    }
    draft.message = 'Modelin kaydedildi. Açıklamana dönüp düşünceni geliştirebilir veya denklemini kurabilirsin.';
    draft.error = false;
    persist(state);
    status(state);
    return true;
  }

  function assign(state, kind, value){
    var model = data(state);
    if (!canEnter(state) || !model || !model.species.some(function(p){ return (p.key||p.kind) === kind; }) || (value && !isRoleValue(value))) return false;
    var draft = get(state);
    draft.assignments[kind] = value;
    draft.message = '';
    draft.error = false;
    persist(state);
    return true;
  }


  function isSpeciesFormulaTooLong(p){
    if (!p) return false;
    var kind = p.kind || '';
    if (['malachite', 'CuNH3', 'AgNH3', 'CuCl4', 'Pb(OH)2', 'Ca(OH)2', 'Cu(OH)2', 'Ag2CO3'].indexOf(kind) >= 0) return true;
    var lbl = String(p.label || kind).replace(/<[^>]+>/g, '').trim();
    if (lbl.length >= 7) return true;
    return false;
  }

  // Two water cards (solvent / reacting) are told apart by a short caption under the formula.
  function caption(p){ return p.caption ? '<small class="species-card-caption">' + esc(p.caption) + '</small>' : ''; }

  function badge(p){
    var tooLong = isSpeciesFormulaTooLong(p);
    if (tooLong) {
      // Complex ions: geometry and, for copper, that the short formula is a high-school abbreviation.
      var info = window.MebiExplanationModel && window.MebiExplanationModel.complexInfo ? window.MebiExplanationModel.complexInfo(p.kind) : null;
      var note = info ? '<small class="species-card-complex-note">' + esc(info.geometry) + (info.full ? '<br>' + esc(info.abbreviation) + ': ' + esc(info.full) : '') + '</small>' : '';
      return '<div class="species-card-visual is-formula-only" title="' + esc(p.label) + (info && info.full ? ' · ' + esc(info.abbreviation) + ', ayrıntılı yapı ' + esc(info.full) : '') + '">' +
        '<div class="species-card-symbol">' +
          '<strong>' + esc(p.label) + '</strong>' + note +
        '</div>' +
      '</div>';
    }
    var thumb = window.MebiExplanationModel && window.MebiExplanationModel.thumbnail ? window.MebiExplanationModel.thumbnail(p.kind) : '';
    return '<div class="species-card-visual">' +
      '<div class="species-card-symbol">' +
        '<strong>' + esc(p.label) + '</strong>' +
      '</div>' +
      '<div class="species-card-arrow" aria-hidden="true" title="Sembolün modeli">' +
        '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">' +
          '<path d="M6 10h8M10 6l4 4-4 4"/>' +
        '</svg>' +
      '</div>' +
      '<div class="species-card-model" title="' + esc(p.label) + (window.MebiExplanationModel && window.MebiExplanationModel.isLattice && window.MebiExplanationModel.isLattice(p.kind) ? ' örgü kesiti · temsili, ölçekli değildir' : ' tanecik modeli') + '">' +
        thumb +
      '</div>' +
    '</div>';
  }

  function formatFormula(label){
    if (!label) return '';
    var str = String(label);
    var subMap = {'0':'₀','1':'₁','2':'₂','3':'₃','4':'₄','5':'₅','6':'₆','7':'₇','8':'₈','9':'₉'};
    var supMap = {'0':'⁰','1':'¹','2':'²','3':'³','4':'⁴','5':'⁵','6':'⁶','7':'⁷','8':'⁸','9':'⁹','+':'⁺','-':'⁻','−':'⁻'};
    str = str.replace(/<sub>(.*?)<\/sub>/gi, function(_, val){ return val.split('').map(function(c){ return subMap[c] || c; }).join(''); });
    str = str.replace(/<sup>(.*?)<\/sup>/gi, function(_, val){ return val.split('').map(function(c){ return supMap[c] || c; }).join(''); });
    str = str.replace(/([0-9]*)([+-])$/, function(_, num, sign){
      var res = '';
      if (num) res += num.split('').map(function(c){ return supMap[c] || c; }).join('');
      res += supMap[sign] || sign;
      return res;
    });
    return esc(str);
  }

  /* ----------------- SPECIES PHASE & CANONICAL ORDER ----------------- */
  function getSpeciesPhaseTag(kindOrItem, model, state) {
    if (!kindOrItem) return '';
    var kind = '';
    var label = '';
    var role = '';
    var phase = '';

    if (typeof kindOrItem === 'string') {
      kind = kindOrItem;
    } else if (kindOrItem) {
      kind = kindOrItem.kind || '';
      label = kindOrItem.label || '';
      role = kindOrItem.role || '';
      phase = kindOrItem.phase || '';
    }

    if (model && model.species) {
      var found = model.species.find(function(p){
        return p.kind === kind || (label && p.label === label);
      });
      if (found) {
        if (!role) role = found.role;
        if (!phase) phase = found.phase;
        if (!label) label = found.label;
      }
    }

    // A free ion is never a solid on its own: it exists either inside a salt lattice
    // (written with the salt's formula, e.g. NaHCO₃(k)) or dissolved in water.
    var chargeTable = (window.MebiExplanationModel && window.MebiExplanationModel.CHARGES) || {};
    if (chargeTable[kind] || /[⁺⁻]$/.test(label)) return '(suda)';

    // Role / Phase direct checks
    if (phase === 'gas' || role === 'gas') return '(g)';
    if (phase === 'solid' || role === 'solid') return '(k)';
    if (kind === 'H2O' || label === 'H₂O') return '(s)';
    if (['CO2', 'O2', 'Cl2'].indexOf(kind) >= 0 || ['CO₂', 'O₂', 'Cl₂'].indexOf(label) >= 0) return '(g)';
    if (['PbI2', 'AgCl', 'AgI', 'PbCl2', 'CaCO3', 'Ag2CO3', 'Cu2CO3(OH)2', 'malachite', 'Ag2O', 'Ca(OH)2', 'Cu(OH)2', 'Pb(OH)2', 'PbCO3', 'CuI', 'AgMetal', 'Ag'].indexOf(kind) >= 0) return '(k)';

    // Search active reaction netIonic
    var rx = (state && state.activeReaction) || (window.MebiData && state && window.MebiData.getReaction(state.selectedSlot1, state.selectedSlot2));
    if (rx && rx.netIonic) {
      var searchName = (label || kind).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      var re = new RegExp(searchName + '\\s*\\(([^)]+)\\)');
      var m = rx.netIonic.match(re);
      if (m) {
        var tag = m[1].toLowerCase();
        if (tag.indexOf('katı') >= 0 || tag === 'k') return '(k)';
        if (tag.indexOf('gaz') >= 0 || tag === 'g') return '(g)';
        if (tag.indexOf('sıvı') >= 0 || tag === 's') return '(s)';
        if (tag.indexOf('suda') >= 0 || tag === 'aq') return '(suda)';
      }
    }

    if (phase === 'aqueous' || role === 'water' || role === 'spectator' || role === 'reactant') return '(suda)';
    return '(suda)';
  }

  function sortSpeciesOrder(a, b, state, side) {
    if (!a && !b) return 0;
    if (!a) return 1;
    if (!b) return -1;

    var kindA = typeof a === 'string' ? a : (a.kind || a.label || '');
    var kindB = typeof b === 'string' ? b : (b.kind || b.label || '');
    var labelA = (typeof a === 'object' && a.label) ? a.label : ((window.MebiExplanationModel && window.MebiExplanationModel.symbol && window.MebiExplanationModel.symbol(kindA)) || kindA);
    var labelB = (typeof b === 'object' && b.label) ? b.label : ((window.MebiExplanationModel && window.MebiExplanationModel.symbol && window.MebiExplanationModel.symbol(kindB)) || kindB);

    var rx = (state && state.activeReaction) || (window.MebiData && state && window.MebiData.getReaction(state.selectedSlot1, state.selectedSlot2));
    if (rx && rx.netIonic) {
      var parts = rx.netIonic.split(/→|⇌/);
      var sideStr = side === 'products' ? (parts[1] || '') : (parts[0] || '');

      function findPos(kind, label) {
        if (!sideStr) return -1;
        var cleanKind = String(kind).replace(/[^A-Za-z0-9]/g, '');
        var cleanLabel = String(label).replace(/[⁺⁻⁰¹²³⁴⁵⁶⁷⁸⁹]/g, '');
        var idx = sideStr.indexOf(label);
        if (idx >= 0) return idx;
        idx = sideStr.indexOf(kind);
        if (idx >= 0) return idx;
        if (cleanLabel && sideStr.indexOf(cleanLabel) >= 0) return sideStr.indexOf(cleanLabel);
        if (cleanKind && sideStr.indexOf(cleanKind) >= 0) return sideStr.indexOf(cleanKind);
        return -1;
      }

      var posA = findPos(kindA, labelA);
      var posB = findPos(kindB, labelB);

      if (posA >= 0 && posB >= 0) {
        if (posA !== posB) return posA - posB;
      } else if (posA >= 0) {
        return -1;
      } else if (posB >= 0) {
        return 1;
      }
    }

    var chargeMap = (window.MebiExplanationModel && window.MebiExplanationModel.CHARGES) || {
      Pb: 2, Ca: 2, Cu: 2, Ag: 1, Na: 1, K: 1, H3O: 1, NH4: 1,
      I: -1, Cl: -1, OH: -1, NO3: -1, HCO3: -1, CO3: -2, HO2: -1
    };
    var chA = chargeMap[kindA] !== undefined ? chargeMap[kindA] : (String(labelA).indexOf('⁺') >= 0 || String(kindA).indexOf('+') >= 0 ? 1 : (String(labelA).indexOf('⁻') >= 0 || String(kindA).indexOf('-') >= 0 ? -1 : 0));
    var chB = chargeMap[kindB] !== undefined ? chargeMap[kindB] : (String(labelB).indexOf('⁺') >= 0 || String(kindB).indexOf('+') >= 0 ? 1 : (String(labelB).indexOf('⁻') >= 0 || String(kindB).indexOf('-') >= 0 ? -1 : 0));

    if (side !== 'products') {
      if (chA !== chB) return chB - chA;
    } else {
      var isSolidA = ['PbI2','AgCl','AgI','PbCl2','CaCO3','Ag2CO3','Ag2O','Pb(OH)2','Ca(OH)2','Cu(OH)2','PbCO3','CuI','malachite'].indexOf(kindA) >= 0;
      var isSolidB = ['PbI2','AgCl','AgI','PbCl2','CaCO3','Ag2CO3','Ag2O','Pb(OH)2','Ca(OH)2','Cu(OH)2','PbCO3','CuI','malachite'].indexOf(kindB) >= 0;
      if (isSolidA && !isSolidB) return -1;
      if (!isSolidA && isSolidB) return 1;
    }

    return String(labelA).localeCompare(String(labelB));
  }

  /* ----------------- CHEMICAL FORMULA PARSER & CONSERVATION ----------------- */
  function parseFormulaFallback(str) {
    if (!str) return { atoms: {}, charge: 0 };
    var charge = 0;
    var clean = String(str).trim();

    // Check for superscript charge at end: e.g. ⁺, ⁻, ²⁺, ²⁻
    var supCharge = clean.match(/([⁰¹²³⁴⁵⁶⁷⁸⁹]*)([⁺⁻])$/);
    if (supCharge) {
      var numMap = {'⁰':0,'¹':1,'²':2,'³':3,'⁴':4,'⁵':5,'⁶':6,'⁷':7,'⁸':8,'⁹':9};
      var num = 1;
      if (supCharge[1]) {
        num = supCharge[1].split('').reduce(function(acc, c){ return acc * 10 + (numMap[c] || 0); }, 0);
      }
      charge = supCharge[2] === '⁺' ? num : -num;
      clean = clean.slice(0, -supCharge[0].length);
    } else {
      var stdCharge = clean.match(/([0-9]*)([+-])$/);
      if (stdCharge) {
        var numStd = stdCharge[1] ? parseInt(stdCharge[1], 10) : 1;
        charge = stdCharge[2] === '+' ? numStd : -numStd;
        clean = clean.slice(0, -stdCharge[0].length);
      }
    }

    var subMap = {'₀':'0','₁':'1','₂':'2','₃':'3','₄':'4','₅':'5','₆':'6','₇':'7','₈':'8','₉':'9'};
    clean = clean.replace(/[₀-₉]/g, function(c){ return subMap[c] || c; }).replace(/[\[\]]/g, '');

    function parseSegment(seg) {
      var counts = {};
      var regex = /\(([^)]+)\)(\d*)|([A-Z][a-z]*)(\d*)/g;
      var m;
      while ((m = regex.exec(seg)) !== null) {
        if (m[1]) {
          var groupCount = m[2] ? parseInt(m[2], 10) : 1;
          var inner = parseSegment(m[1]);
          for (var el in inner) {
            counts[el] = (counts[el] || 0) + inner[el] * groupCount;
          }
        } else if (m[3]) {
          var element = m[3];
          var count = m[4] ? parseInt(m[4], 10) : 1;
          counts[element] = (counts[element] || 0) + count;
        }
      }
      return counts;
    }

    return { atoms: parseSegment(clean), charge: charge };
  }

  function getSpeciesAtoms(kind) {
    if (window.MebiExplanationModel && window.MebiExplanationModel.template) {
      try {
        var t = window.MebiExplanationModel.template(kind);
        if (t && t.atoms && Array.isArray(t.atoms)) {
          var counts = {};
          t.atoms.forEach(function(a){
            counts[a.element] = (counts[a.element] || 0) + 1;
          });
          return counts;
        }
      } catch(e) {}
    }
    var label = (window.MebiExplanationModel && window.MebiExplanationModel.symbol && window.MebiExplanationModel.symbol(kind)) || kind;
    return parseFormulaFallback(label).atoms;
  }

  function getSpeciesCharge(kind) {
    if (window.MebiExplanationModel && window.MebiExplanationModel.CHARGES && typeof window.MebiExplanationModel.CHARGES[kind] === 'number') {
      return window.MebiExplanationModel.CHARGES[kind];
    }
    var label = (window.MebiExplanationModel && window.MebiExplanationModel.symbol && window.MebiExplanationModel.symbol(kind)) || kind;
    return parseFormulaFallback(label).charge;
  }

  function calculateConservation(state) {
    var draft = get(state);
    var eq = draft.equationDraft || { reactants: [], products: [] };
    var reactants = eq.reactants || [];
    var products = eq.products || [];

    var leftAtoms = {}, rightAtoms = {};
    var leftCharge = 0, rightCharge = 0;

    reactants.forEach(function(term){
      var coeff = Math.max(1, parseInt(term.coeff, 10) || 1);
      var atoms = getSpeciesAtoms(term.kind);
      for (var el in atoms) {
        leftAtoms[el] = (leftAtoms[el] || 0) + atoms[el] * coeff;
      }
      leftCharge += getSpeciesCharge(term.kind) * coeff;
    });

    products.forEach(function(term){
      var coeff = Math.max(1, parseInt(term.coeff, 10) || 1);
      var atoms = getSpeciesAtoms(term.kind);
      for (var el in atoms) {
        rightAtoms[el] = (rightAtoms[el] || 0) + atoms[el] * coeff;
      }
      rightCharge += getSpeciesCharge(term.kind) * coeff;
    });

    var allElements = [];
    for (var el1 in leftAtoms) { if (allElements.indexOf(el1) < 0) allElements.push(el1); }
    for (var el2 in rightAtoms) { if (allElements.indexOf(el2) < 0) allElements.push(el2); }
    allElements.sort();

    var atomRows = allElements.map(function(el){
      var l = leftAtoms[el] || 0;
      var r = rightAtoms[el] || 0;
      return {
        element: el,
        left: l,
        right: r,
        isEqual: (l === r && l > 0)
      };
    });

    var isComplete = (reactants.length > 0 && products.length > 0);
    var allAtomsEqual = isComplete && atomRows.length > 0 && atomRows.every(function(row){ return row.isEqual; });
    var chargeEqual = isComplete && (leftCharge === rightCharge);

    return {
      atomRows: atomRows,
      chargeRow: {
        left: leftCharge,
        right: rightCharge,
        isEqual: chargeEqual
      },
      isComplete: isComplete,
      allAtomsEqual: allAtomsEqual,
      chargeEqual: chargeEqual,
      isBalanced: isComplete && allAtomsEqual && chargeEqual
    };
  }

  /* ----------------- DOES THE EQUATION SHOW THE SELECTED REACTION? -----------------
     Conservation alone is not enough: "NH₃ → NH₃", a reversed equation, a catalyst on both
     sides or doubled coefficients all conserve atoms and charge. The draft's net change of
     every species (right − left) must be a positive multiple of the selected condition's net
     reaction, with no species on both sides, no spectator, no catalyst and lowest coefficients. */
  function gcd(a, b){ a = Math.abs(a); b = Math.abs(b); while (b) { var t = b; b = a % b; a = t; } return a; }

  var VERDICT = {
    incomplete: 'Denklem henüz tamamlanmadı. Katılanlar ve ürünler tarafına türleri ekle.',
    atoms: 'Toplam elektriksel yük korunuyor (+ / -); ancak atom sayıları henüz eşit değil. Katsayıları düzenleyin.',
    charge: 'Atom sayıları eşit; ancak toplam elektriksel yük korunmuyor. İyon yüklerini kontrol edin.',
    both: 'Denklemde atom sayıları veya elektriksel yükler henüz eşit değil. Katsayıları düzenleyin.',
    spectator: 'Atom sayıları ve yükler korunuyor; ancak net tepkime denkleminde seyirci iyonlar yer almaz. Seyirci iyonları denklem taslağından çıkarın.',
    reversed: 'Atom ve yük korunuyor; ancak tepkenlerle ürünler yer değiştirmiş. Hangi türlerin harcandığını, hangilerinin oluştuğunu gözden geçir.',
    mismatch: 'Atom ve yük korunuyor; ancak seçilen maddelerin tepkimesi gösterilmiyor. Tepkenleri ve ürünleri gözden geçir.',
    simplify: 'Tepkime doğru gösteriliyor; ancak katsayılar sade değil. Tüm katsayıları ortak bölenlerine bölerek en küçük tam sayılara sadeleştir.',
    ok: 'Tebrikler! Atom sayıları ve toplam elektriksel yük tam olarak korunuyor. Denkleminiz denkleştirildi ve seçilen tepkimeyi gösteriyor.'
  };

  function equationVerdict(state) {
    var cons = calculateConservation(state), draft = get(state), model = data(state);
    var eq = draft.equationDraft || { reactants: [], products: [] };
    var left = eq.reactants || [], right = eq.products || [];
    var name = function(kind){ return (window.MebiExplanationModel && window.MebiExplanationModel.symbol && window.MebiExplanationModel.symbol(kind)) || kind; };
    var coeff = function(t){ return Math.max(1, parseInt(t.coeff, 10) || 1); };
    var verdict = function(code, extra){ return { code: code, ok: code === 'ok', message: extra || VERDICT[code], cons: cons, reaction: code === 'ok' || code === 'simplify' }; };
    if (!cons.isComplete) return verdict('incomplete');
    if (!cons.allAtomsEqual || !cons.chargeEqual) return verdict(cons.chargeEqual ? 'atoms' : cons.allAtomsEqual ? 'charge' : 'both');
    var kinds = left.concat(right).map(function(t){ return t.kind; });
    if (model && model.species && kinds.some(function(k){ return model.species.some(function(p){ return p.kind === k && p.role === 'spectator'; }); })) return verdict('spectator');
    var recipe = model && model.model && model.model.recipe;
    if (!recipe) return verdict('ok');
    if (recipe.catalyst && kinds.indexOf(recipe.catalyst) >= 0) {
      return verdict('catalyst', 'Atom ve yük korunuyor; ancak ' + name(recipe.catalyst) + ' katalizördür: tepkimeyi hızlandırır ama harcanmaz, net denkleme yazılmaz.');
    }
    var twice = left.map(function(t){ return t.kind; }).filter(function(k){ return right.some(function(t){ return t.kind === k; }); });
    if (twice.length) {
      return verdict('twice', 'Atom ve yük korunuyor; ancak ' + twice.map(name).join(', ') + ' iki tarafta da yer alıyor. Net denklem yalnızca harcanan ve oluşan türleri gösterir.');
    }
    var drawn = {}, expected = {};
    left.forEach(function(t){ drawn[t.kind] = (drawn[t.kind] || 0) - coeff(t); });
    right.forEach(function(t){ drawn[t.kind] = (drawn[t.kind] || 0) + coeff(t); });
    Object.keys(recipe.consume || {}).forEach(function(k){ expected[k] = (expected[k] || 0) - recipe.consume[k]; });
    (recipe.produce || []).forEach(function(e){ expected[e[0]] = (expected[e[0]] || 0) + e[1]; });
    var all = Object.keys(drawn).concat(Object.keys(expected)).filter(function(k, i, a){ return a.indexOf(k) === i && ((drawn[k] || 0) !== 0 || (expected[k] || 0) !== 0); });
    if (!all.length || all.some(function(k){ return !drawn[k] || !expected[k]; })) return verdict('mismatch');
    var ratio = drawn[all[0]] / expected[all[0]];
    if (all.some(function(k){ return Math.abs(drawn[k] / expected[k] - ratio) > 1e-9; })) return verdict('mismatch');
    if (ratio < 0) return verdict('reversed');
    var common = left.concat(right).reduce(function(g, t){ return gcd(g, coeff(t)); }, 0);
    return verdict(common > 1 ? 'simplify' : 'ok');
  }

  /* ----------------- EQUATION ACTIONS ----------------- */
  function checkAutoCelebration(state) {
    if (window.MebiNonReaction && window.MebiNonReaction.scenario(state)) return;
    var v = equationVerdict(state), draft = get(state);
    if (v.cons.isBalanced) {
      // Do NOT auto open modal when balanced by coefficient/term editing.
      // Modal opens strictly when clicking "Denklemi Kontrol Et"! A conserved draft that does not
      // show the selected reaction gets its reason right away, never a congratulation.
      draft.showBalancedModal = false;
      draft.equationFeedback = { message: v.message, error: !v.ok };
      draft.error = !v.ok;
      if (v.ok) return;
    }
    draft.hasCelebrated = false;
  }

  function fillExample(state) {
    var model = data(state), recipe = model && model.model.recipe;
    if (!recipe) return false;
    var draft = get(state);
    if (draft.subView === 'equation') {
      draft.equationDraft = {
        reactants: Object.entries(recipe.consume).map(function(entry) { return {kind:entry[0], coeff:entry[1]}; }),
        products: recipe.produce.map(function(entry) { return {kind:entry[0], coeff:entry[1]}; })
      };
      draft.equationFeedback = { message:'', error:false };
      draft.equationSaved = false;
      draft.showBalancedModal = false;
      draft.hasCelebrated = false;
      checkAutoCelebration(state);
    } else {
      draft.assignments = {};
      model.species.forEach(function(species) { draft.assignments[species.key||species.kind] = species.role; });
      draft.message = '';
      draft.error = false;
    }
    return true;
  }

  function addTerm(state, side, kind) {
    if (!side || !kind) return false;
    var draft = get(state);
    if (!draft.equationDraft) draft.equationDraft = { reactants: [], products: [] };
    var list = side === 'products' ? draft.equationDraft.products : draft.equationDraft.reactants;
    var existing = list.find(function(item){ return item.kind === kind; });
    if (existing) {
      existing.coeff = (existing.coeff || 1) + 1;
    } else {
      list.push({ kind: kind, coeff: 1 });
    }
    draft.equationFeedback = { message: '', error: false };
    draft.equationSaved = false;
    checkAutoCelebration(state);
    persist(state);
    return true;
  }

  function removeTerm(state, side, index) {
    var draft = get(state);
    if (!draft.equationDraft) return false;
    var list = side === 'products' ? draft.equationDraft.products : draft.equationDraft.reactants;
    if (index >= 0 && index < list.length) {
      list.splice(index, 1);
      draft.equationFeedback = { message: '', error: false };
      draft.equationSaved = false;
      draft.showBalancedModal = false;
      draft.hasCelebrated = false;
      checkAutoCelebration(state);
      persist(state);
      return true;
    }
    return false;
  }

  function setCoefficient(state, side, index, coeff) {
    var draft = get(state);
    if (!draft.equationDraft) return false;
    var list = side === 'products' ? draft.equationDraft.products : draft.equationDraft.reactants;
    if (index >= 0 && index < list.length) {
      var val = Math.max(1, Math.min(99, parseInt(coeff, 10) || 1));
      list[index].coeff = val;
      draft.equationSaved = false;
      checkAutoCelebration(state);
      persist(state);
      return true;
    }
    return false;
  }

  function stepCoefficient(state, side, index, delta) {
    var draft = get(state);
    if (!draft.equationDraft) return false;
    var list = side === 'products' ? draft.equationDraft.products : draft.equationDraft.reactants;
    if (index >= 0 && index < list.length) {
      var cur = list[index].coeff || 1;
      return setCoefficient(state, side, index, cur + delta);
    }
    return false;
  }

  function clearEquation(state) {
    var draft = get(state);
    draft.equationDraft = { reactants: [], products: [] };
    draft.equationFeedback = { message: 'Denklem taslağı temizlendi.', error: false };
    draft.equationSaved = false;
    draft.showBalancedModal = false;
    draft.hasCelebrated = false;
    persist(state);
    return true;
  }

  function quickAddPlaceholder(state, side) {
    var model = data(state);
    if (!model || !model.species) return false;
    var draft = get(state);
    var list = side === 'products' ? draft.equationDraft.products : draft.equationDraft.reactants;
    var candidates;
    if (side === 'reactants') {
      candidates = model.species.filter(function(p){
        return draft.assignments[p.key||p.kind] === 'reactant' || p.role === 'reactant';
      });
    } else {
      candidates = model.species.filter(function(p){
        return ['solid','gas','water','other'].indexOf(draft.assignments[p.key||p.kind]) >= 0 || ['solid','gas','water','other'].indexOf(p.role) >= 0;
      });
    }
    if (!candidates.length) candidates = model.species;
    var unadded = candidates.find(function(c){
      return !list.some(function(item){ return item.kind === c.kind; });
    });
    var target = unadded || candidates[0];
    if (target) {
      return addTerm(state, side, target.kind);
    }
    return false;
  }

  function checkEquation(state) {
    if (window.MebiNonReaction && window.MebiNonReaction.scenario(state)) return false;
    var v = equationVerdict(state), draft = get(state);
    draft.equationFeedback = { message: v.message, error: !v.ok };
    draft.error = !v.ok;
    draft.showBalancedModal = v.ok;
    if (v.ok) {
      draft.hasCelebrated = true;
      if (window.MebiUI && window.MebiUI.fireConfetti) window.MebiUI.fireConfetti();
      if (window.MebiAudio && window.MebiAudio.playSuccess) window.MebiAudio.playSuccess();
    }
    persist(state);
    status(state);
    return v.ok;
  }

  function saveEquation(state) {
    if (!checkEquation(state)) return false;
    var draft = get(state);
    draft.equationSaved = true;
    draft.equationFeedback = {
      message: 'Kimyasal denkleminiz ve atom/yük korunum analizi başarıyla kaydedildi.',
      error: false
    };
    persist(state);
    status(state);
    // Info toast removed per requirement 1 ("1. Görseldeki bilgi kartını gösterme.")
    return true;
  }

  /* ----------------- RELATIONSHIP BOARD (sources → role zones) -----------------
     Particles sit in rows that say where they come from: a solid salt dissolves, an acid ionises in
     water, a solution already holds its ions; products appear after mixing; solvent water was there
     from the start. The learner picks a particle and taps (or drops it on) a zone. A placed particle
     leaves a ghost in its source row, so "this ion came from the dissolved solid" stays visible. */
  function sourceGroups(model){
    var pm = model && model.model, groups = [], index = {};
    if (!pm) return groups;
    function group(id, meta){ if (!index[id]) { index[id] = meta; meta.id = id; meta.items = []; groups.push(meta); } return index[id]; }
    var producedWater = (pm.products || []).some(function(p){ return p.kind === 'H2O'; });
    model.species.forEach(function(p){
      var key = p.key || p.kind;
      if (key === 'H2O_solvent' || (p.kind === 'H2O' && !producedWater)) { group('env', {kind:'env'}).items.push(p); return; }
      if (p.kind === 'H2O') { group('after', {kind:'after'}).items.push(p); return; }
      var d = (pm.dissolved || []).find(function(q){ return q.kind === p.kind && !q.solvent; });
      if (!d) { group('after', {kind:'after'}).items.push(p); return; }
      var reagent = window.MebiData && window.MebiData.getReagent ? window.MebiData.getReagent(pm.pair && pm.pair[d.source]) : null;
      group('src' + d.source, {kind:'source', source:d.source, formula:reagent ? reagent.f : '', items:[]}).items.push(Object.assign({}, p, {_dissolving:!!d.dissolving, _solid:d.phase === 'solid'}));
    });
    groups.forEach(function(g){
      if (g.kind !== 'source') return;
      var items = g.items;
      if (items.some(function(p){ return p._dissolving; })) { g.verb = 'suda çözünür'; g.tone = 'diss'; g.solid = true; }
      else if (items.length === 1 && items[0]._solid) { g.verb = 'katı hâlde'; g.tone = 'solid'; g.solid = true; }
      else if (items.some(function(p){ return p.kind === 'H3O'; })) { g.verb = 'suda iyonlaşır'; g.tone = 'ion'; g.water = true; }
      else if (items.every(function(p){ return getSpeciesCharge(p.kind) !== 0; })) { g.verb = 'sulu çözeltide'; g.tone = 'sol'; }
      else { g.verb = 'suda çözünmüş'; g.tone = 'sol'; }
    });
    var order = {src0:0, src1:1, after:2, env:3};
    return groups.sort(function(a, b){ return order[a.id] - order[b.id]; });
  }
  function sourceLead(g){
    if (g.kind === 'after') return '<span class="mra-src-word">Karışımdan sonra</span>';
    if (g.kind === 'env') return '<span class="mra-src-word">Başlangıçtan beri ortamda</span>';
    return '<span class="mra-src-formula">' + esc(formatFormula(g.formula)) + (g.solid ? '<sub class="equation-phase">(k)</sub>' : '') + '</span>' +
      (g.water ? '<span class="mra-src-plus">+</span><span class="mra-src-formula">H₂O</span>' : '');
  }
  function particleThumb(p){
    if (isSpeciesFormulaTooLong(p) || !window.MebiExplanationModel || !window.MebiExplanationModel.thumbnail) return '';
    return '<span class="mra-thumb" aria-hidden="true">' + window.MebiExplanationModel.thumbnail(p.kind) + '</span>';
  }
  function chipHTML(state, model, p, placed){
    var draft = get(state), key = p.key || p.kind, value = draft.assignments[key], selected = draft.selected === key;
    var subs = '', zone = zoneOf(value);
    if (placed && zone === 'product') subs = PRODUCT_SUBS;
    if (placed && zone === 'kept' && roleOptions(model).some(function(r){ return r[0] === 'unchanged'; })) subs = KEPT_SUBS;
    var subHTML = subs ? '<span class="mra-subs" role="group" aria-label="' + esc(speciesName(p)) + ' türü">' + subs.map(function(s){
      return '<button type="button" class="mra-sub' + (value === s[0] ? ' is-on' : '') + '" data-mra-sub="' + esc(key) + '|' + s[0] + '" aria-pressed="' + (value === s[0]) + '">' + s[1] + '</button>';
    }).join('') + '</span>' : '';
    return '<span class="mra-chip-wrap' + (placed ? ' is-placed' : '') + '" data-species-card="' + esc(key) + '">' +
      '<button type="button" class="mra-chip' + (selected ? ' is-selected' : '') + '" data-mra-chip="' + esc(key) + '" draggable="true" aria-pressed="' + selected + '" ' +
        'aria-label="' + esc(speciesName(p)) + (placed ? ' · yerini değiştirmek için seç' : ' · seç, sonra bir kutuya yerleştir') + '">' +
        particleThumb(p) + '<span class="mra-chip-text"><strong>' + esc(p.label) + '</strong>' + (p.caption ? '<small>' + esc(p.caption) + '</small>' : '') + '</span>' +
        '<span class="mra-mark" aria-hidden="true"></span>' +
      '</button>' + subHTML + '</span>';
  }
  function relationsHTML(state, model){
    var draft = get(state);
    var zones = [['reactant','Tepkimeye katılanlar','Buraya yerleştir'],['product','Oluşan ürünler','Buraya yerleştir · sonra gaz / katı / su / diğer'],
      ['spectator','Seyirci iyonlar','—'],['solvent','Çözücü','—'],['kept', roleOptions(model).some(function(r){ return r[0] === 'unchanged'; }) ? 'Katalizör / değişmeden kalan' : 'Katalizör (korunan)','—']];
    function zoneHTML(z){
      var items = model.species.filter(function(p){ return zoneOf(draft.assignments[p.key||p.kind]) === z[0]; });
      return '<div class="mra-zone is-' + z[0] + '" data-mra-zone="' + z[0] + '" role="group" aria-label="' + z[1] + '">' +
        '<button type="button" class="mra-zone-target" data-mra-zone-target="' + z[0] + '"' + (draft.selected ? '' : ' tabindex="-1"') + '><span class="mra-dot" aria-hidden="true"></span>' + z[1] + '</button>' +
        '<div class="mra-zone-items">' + (items.length ? items.map(function(p){ return chipHTML(state, model, p, true); }).join('') : '<span class="mra-zone-empty">' + z[2] + '</span>') + '</div></div>';
    }
    var sources = sourceGroups(model).map(function(g){
      var items = g.items.map(function(p){
        var key = p.key || p.kind, value = draft.assignments[key];
        return value ? '<button type="button" class="mra-ghost is-' + zoneOf(value) + '" data-mra-unplace="' + esc(key) + '" title="Yerleştirildi · geri almak için dokun" aria-label="' + esc(speciesName(p)) + ' yerleştirildi; geri al"><span class="mra-dot" aria-hidden="true"></span>' + esc(p.label) + '</button>' : chipHTML(state, model, p, false);
      });
      return '<div class="mra-src is-' + (g.tone || g.kind) + '">' + '<span class="mra-src-lead">' + sourceLead(g) + '</span>' +
        (g.verb ? '<span class="mra-src-arrow"><small>' + g.verb + '</small><b aria-hidden="true">⟶</b></span>' : '') +
        '<span class="mra-src-items">' + items.join(g.kind === 'source' ? '<span class="mra-src-plus" aria-hidden="true">+</span>' : '') + '</span></div>';
    }).join('');
    return '<div class="mra' + (draft.selected ? ' is-armed' : '') + '">' +
      '<div class="mra-toolbar"><p class="mra-label" id="mraHint">' + (draft.selected ? 'Şimdi bir kutuya dokun · vazgeçmek için taneciğe yeniden dokun' : 'Tanecikler nereden geliyor? · birini seç, sonra kutusuna dokun (veya sürükle)') + '</p>' +
        '<span class="model-desk-action-wrap"><button type="button" class="mra-desk-link" data-action="openParticleInspection" data-arg="before">' + window.MebiSVG.icon('eye') + '<span>3B masada ilişkilendir</span></button></span></div>' +
      '<div class="mra-sources">' + sources + '</div>' +
      '<div class="mra-board">' + zoneHTML(zones[0]) + '<span class="mra-board-arrow" aria-hidden="true">→</span>' + zoneHTML(zones[1]) + '</div>' +
      '<p class="mra-label mra-shelf-label">Denklemde yer almayanlar</p>' +
      '<div class="mra-shelf">' + zoneHTML(zones[2]) + zoneHTML(zones[3]) + zoneHTML(zones[4]) + '</div>' +
      (model.equation ? '<details class="mra-target"><summary>' + window.MebiSVG.icon('info') + '<span>Takıldın mı? Hedef net tepkimeyi göster</span></summary>' + netReactionHTML(model) + '</details>' : '') +
    '</div>';
  }

  function summary(state){
    var model = data(state), draft = get(state);
    if (!model) return '';
    return roles.map(function(role){
      var labels = model.species.filter(function(p){
        return draft.assignments[p.key||p.kind] === role[0];
      }).map(function(p){ return p.label; });
      return labels.length ? role[1] + ': ' + labels.join(', ') : '';
    }).filter(Boolean).join(' · ');
  }

  function dockHTML(state){
    if (!canEnter(state)) return '';
    var model = data(state), draft = get(state);
    if (!model || !model.species || !model.species.length) return '';
    return '<aside class="particle-inspection-model-dock" id="particleInspectionModelDock" aria-label="Tanecik rolleri belirleme">' +
      '<div class="model-dock-bar">' +
        '<div class="model-dock-header">' +
          '<div class="model-dock-title-group">' +
            '<span class="model-dock-badge">5. Model</span>' +
            '<strong class="model-dock-title">Taneciklerin Tepkime İçindeki Rollerini Belirle</strong>' +
          '</div>' +
          '<div class="model-dock-actions">' +
            '<button type="button" class="model-dock-return-link" data-action="closeParticleInspection">Model kartına dön ↗</button>' +
          '</div>' +
        '</div>' +
        netReactionHTML(model) +
        '<div class="explanation-species model-dock-species">' +
          model.species.map(function(p){
            return '<label class="explanation-species-card" data-species-card="' + esc(p.key||p.kind) + '">' + badge(p) + caption(p) +
              '<select data-model-species="' + esc(p.key||p.kind) + '" aria-label="' + esc(speciesName(p)) + ' rolü">' +
                '<option value="">Rolünü seç…</option>' +
                roleOptions(model).map(function(r){
                  return '<option value="' + r[0] + '"' + (draft.assignments[p.key||p.kind] === r[0] ? ' selected' : '') + '>' + r[1] + '</option>';
                }).join('') +
              '</select>' +
            '</label>';
          }).join('') +
        '</div>' +
      '</div>' +
    '</aside>';
  }

  function updateSpeciesFeedback(container, state){
    if (!container) return;
    var model = data(state), draft = get(state);
    if (!model || !model.species) return;
    model.species.forEach(function(p){
      var cards = container.querySelectorAll('[data-species-card="' + esc(p.key||p.kind) + '"]');
      cards.forEach(function(card){
        var userVal = draft.assignments[p.key||p.kind];
        card.classList.remove('is-correct', 'is-incorrect', 'is-pending');
        // A particle on the right zone still waiting for its kind (gas / solid …) is neither right nor wrong yet.
        if (PENDING.indexOf(userVal) >= 0 && zoneOf(userVal) === zoneOf(p.role)) {
          card.classList.add('is-pending');
        } else if (userVal) {
          if (userVal === p.role) {
            card.classList.add('is-correct');
          } else {
            card.classList.add('is-incorrect');
          }
        }
      });
    });
    // Karta sığmayan uzun tanecik sembol ve modelleri için çalışma zamanı koruması:
    container.querySelectorAll('.explanation-species-card').forEach(function(card){
      var visual = card.querySelector('.species-card-visual');
      if (!visual || visual.classList.contains('is-formula-only')) return;
      var sym = visual.querySelector('.species-card-symbol strong');
      var arrow = visual.querySelector('.species-card-arrow');
      var mod = visual.querySelector('.species-card-model');
      if (sym && arrow) {
        var symRect = sym.getBoundingClientRect();
        var arrowRect = arrow.getBoundingClientRect();
        if (symRect.right >= (arrowRect.left - 2)) {
          visual.classList.add('is-formula-only');
          arrow.style.display = 'none';
          if (mod) mod.style.display = 'none';
        }
      }
    });
  }

  function checkDock(state){
    var dock = document.getElementById('particleInspectionModelDock');
    if (dock) updateSpeciesFeedback(dock, state);
  }

  /* ----------------- MODAL POPUPS (CELEBRATION & COMPLETION) ----------------- */
  function getModalsHTML(state, draft) {
    var celebrationModalHTML = '';
    if (draft && draft.showBalancedModal && !state.showCompletionModal) {
      celebrationModalHTML = '<div class="equation-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="equationCelebrationTitle">' +
        '<div class="equation-modal-card is-celebration">' +
          '<button type="button" class="equation-modal-close" data-action="dismissBalancedModal" aria-label="Kapat" title="Kapat">✕</button>' +
          '<div class="equation-modal-badge" aria-hidden="true">🎉</div>' +
          '<h3 id="equationCelebrationTitle" class="equation-modal-title">Denklem Başarıyla Denkleştirildi!</h3>' +
          '<div class="equation-modal-text">' +
            '<p class="equation-modal-message"><strong class="equation-modal-check-pill">✓ Tebrikler!</strong> Atom sayıları ve toplam elektriksel yük tam olarak korunuyor. Denkleminiz denkleştirildi ve seçilen tepkimeyi gösteriyor. Şimdi Denklemi Tepkime Koleksiyonunuza Kaydedebilirsiniz.</p>' +
          '</div>' +
          '<div class="equation-modal-actions">' +
            '<button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-md" data-action="dismissBalancedModal">Denklemi İncele</button>' +
            '<button type="button" class="mebi-btn mebi-btn-primary mebi-btn-md is-ready-to-collect" data-action="saveEquation">' +
              '<span class="mebi-btn-badge">' + window.MebiSVG.icon('grid') + '</span>' +
              '<span>Denklemi Tepkime Koleksiyonuma Kaydet</span>' +
            '</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    }

    var completionModalHTML = '';
    if (state && state.showCompletionModal) {
      completionModalHTML = '<div class="equation-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="equationCompletionTitle">' +
        '<div class="equation-modal-card is-completion">' +
          '<button type="button" class="equation-modal-close" data-action="dismissCompletionModal" aria-label="Kapat" title="Kapat">✕</button>' +
          '<div class="equation-modal-badge is-saved" aria-hidden="true">' + window.MebiSVG.icon('check') + '</div>' +
          '<h3 id="equationCompletionTitle" class="equation-modal-title">Denklem Koleksiyonunuza Kaydedildi</h3>' +
          '<p class="equation-modal-question">Şimdi ne yapmak istersiniz?</p>' +
          '<div class="equation-modal-actions is-choice-row">' +
            '<button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-md" data-action="viewCollectionFromCompletion">' +
              '<span class="mebi-btn-badge">' + window.MebiSVG.icon('grid') + '</span>' +
              '<span>Laboratuvar Günlüğünü Görüntüle</span>' +
            '</button>' +
            '<button type="button" class="mebi-btn mebi-btn-primary mebi-btn-md" data-action="startNewExperiment">' +
              '<span class="mebi-btn-badge">' + window.MebiSVG.icon('flask') + '</span>' +
              '<span>Yeni Bir Deney Yap</span>' +
            '</button>' +
          '</div>' +
        '</div>' +
      '</div>';
    }

    return celebrationModalHTML + completionModalHTML;
  }

  /* ----------------- SUB-VIEW SWITCHER ----------------- */
  function renderViewSwitcher(subView){
    return '<div class="model-view-switcher" role="group" aria-label="5. Model görünüm seçimi">' +
      '<button type="button" class="model-view-btn' + (subView === 'relationships' ? ' is-active' : '') + '" data-action="setModelSubView" data-arg="relationships" title="Tanecik modeli görünümüne geç">' +
        '<span>Tanecik modeli</span>' +
        '<span class="model-view-tick" aria-hidden="true">✓</span>' +
      '</button>' +
      '<span class="model-view-arrow" aria-hidden="true">→</span>' +
      '<button type="button" class="model-view-btn' + (subView === 'equation' ? ' is-active' : '') + '" data-action="setModelSubView" data-arg="equation" title="Kimyasal denklem kurma görünümüne geç">' +
        '<span>Denklem</span>' +
      '</button>' +
    '</div>';
  }

  /* ----------------- EQUATION BUILDER VIEW HTML ----------------- */
  function equationViewHTML(state, model){
    var draft = get(state);
    var eq = draft.equationDraft || { reactants: [], products: [] };
    var verdict = equationVerdict(state), cons = verdict.cons;

    // Filter species from previous model
    var reactantsPool = model ? model.species.filter(function(p){
      return draft.assignments[p.key||p.kind] === 'reactant' || (p.role === 'reactant' && !draft.assignments[p.key||p.kind]);
    }).sort(function(a, b){ return sortSpeciesOrder(a, b, state, 'reactants'); }) : [];
    if (!reactantsPool.length && model) {
      reactantsPool = model.species.filter(function(p){ return p.role === 'reactant'; }).sort(function(a, b){ return sortSpeciesOrder(a, b, state, 'reactants'); });
    }

    var productsPool = model ? model.species.filter(function(p){
      var r = draft.assignments[p.key||p.kind] || p.role;
      return ['solid','gas','water','other'].indexOf(r) >= 0;
    }).sort(function(a, b){ return sortSpeciesOrder(a, b, state, 'products'); }) : [];

    function renderSourceChips(list, side){
      if (!list.length) return '<span class="equation-empty-chip">—</span>';
      return list.map(function(p){
        return '<button type="button" class="equation-source-chip" draggable="true" data-action="addEquationTerm" data-side="' + side + '" data-kind="' + esc(p.kind) + '" title="' + (side === 'reactants' ? 'Katılanlara ekle' : 'Ürünlere ekle') + '">' +
          '<span class="equation-chip-drag" aria-hidden="true">' +
            '<svg viewBox="0 0 16 16" width="11" height="11" fill="currentColor">' +
              '<circle cx="5" cy="4" r="1.3"/><circle cx="11" cy="4" r="1.3"/>' +
              '<circle cx="5" cy="8" r="1.3"/><circle cx="11" cy="8" r="1.3"/>' +
              '<circle cx="5" cy="12" r="1.3"/><circle cx="11" cy="12" r="1.3"/>' +
            '</svg>' +
          '</span>' +
          '<strong>' + formatFormula(p.label) + '</strong>' +
        '</button>';
      }).join('');
    }

    function renderSideTerms(side, terms){
      var isReactants = (side === 'reactants');
      var placeholderLabel = isReactants ? 'Katılan ekle' : 'Ürün ekle';
      var html = '';

      if (!terms || !terms.length) {
        return '<button type="button" class="equation-add-placeholder is-empty" data-action="quickAddPlaceholder" data-side="' + side + '">' +
          '<span class="equation-add-icon">+</span>' +
          '<span>' + placeholderLabel + '</span>' +
        '</button>';
      }

      html = terms.map(function(term, idx){
        var found = model && model.species && model.species.find(function(p){ return p.kind === term.kind; });
        var sym = found ? found.label : ((window.MebiExplanationModel && window.MebiExplanationModel.symbol && window.MebiExplanationModel.symbol(term.kind)) || term.kind);
        var phaseTag = getSpeciesPhaseTag(found || term.kind, model, state);
        var phaseHTML = phaseTag ? '<sub class="equation-phase">' + phaseTag + '</sub>' : '';
        return '<div class="equation-term-card" data-side="' + side + '" data-index="' + idx + '">' +
          '<div class="equation-coeff-spinner">' +
            '<input type="number" class="coeff-input" min="1" max="99" value="' + (term.coeff || 1) + '" data-side="' + side + '" data-index="' + idx + '" aria-label="' + formatFormula(sym) + ' katsayısı">' +
            '<div class="coeff-arrows">' +
              '<button type="button" class="coeff-arrow coeff-up" data-action="stepEquationCoeff" data-side="' + side + '" data-index="' + idx + '" data-delta="1" aria-label="Katsayıyı arttır">▲</button>' +
              '<button type="button" class="coeff-arrow coeff-down" data-action="stepEquationCoeff" data-side="' + side + '" data-index="' + idx + '" data-delta="-1" aria-label="Katsayıyı azalt">▼</button>' +
            '</div>' +
          '</div>' +
          '<span class="equation-term-formula">' + formatFormula(sym) + phaseHTML + '</span>' +
          '<button type="button" class="equation-term-remove" data-action="removeEquationTerm" data-side="' + side + '" data-index="' + idx + '" aria-label="' + formatFormula(sym) + ' terimini kaldır" title="Terimi kaldır">' +
            '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>' +
          '</button>' +
        '</div>';
      }).join('<span class="equation-plus">+</span>');

      // Add placeholder button at the end
      html += '<span class="equation-plus">+</span>' +
        '<button type="button" class="equation-add-placeholder is-compact" data-action="quickAddPlaceholder" data-side="' + side + '" title="Yeni ' + (isReactants ? 'katılan' : 'ürün') + ' ekle">' +
          '<span class="equation-add-icon">+</span>' +
          '<span>' + placeholderLabel + '</span>' +
        '</button>';

      return html;
    }

    // Auxiliary species line:
    function getAuxSpecies(roleKeys){
      if (!model) return '—';
      var list = model.species.filter(function(p){
        var assigned = draft.assignments[p.key||p.kind];
        return roleKeys.indexOf(assigned) >= 0 || (!assigned && roleKeys.indexOf(p.role) >= 0);
      });
      if (!list.length) return '—';
      return list.map(function(p){ return formatFormula(p.label); }).join(', ');
    }
    var spectatorsStr = getAuxSpecies(['spectator']);
    var solventsStr = getAuxSpecies(['solvent']);
    var remainingsStr = getAuxSpecies(['catalyst', 'unchanged']);

    // Guidance text
    var guidanceText = !cons.isComplete
      ? 'Önce denklemini tamamla, sonra katsayıları düzenle.'
      : verdict.ok
        ? VERDICT.ok
        : cons.isBalanced
        ? 'Atom ve yük korunuyor; denklemin seçilen tepkimeyi gösterip göstermediğini de kontrol et.'
        : 'Türler eklendi; katsayıları düzenleyerek sol ve sağ toplamları eşitle.';

    // Table rows
    var tableRowsHTML = '';
    if (cons.atomRows.length > 0) {
      tableRowsHTML = cons.atomRows.map(function(row){
        var isEq = row.isEqual;
        var pillCls = isEq ? 'is-equal' : 'is-unequal';
        var statusWord = isEq ? 'Eşit' : 'Eşit değil';
        return '<tr>' +
          '<th scope="row" class="equation-el-symbol">' + esc(row.element) + '</th>' +
          '<td><span class="equation-stat-pill ' + pillCls + '" title="' + statusWord + '" aria-label="Sol ' + row.left + ' (' + statusWord + ')">' + row.left + '</span></td>' +
          '<td><span class="equation-stat-pill ' + pillCls + '" title="' + statusWord + '" aria-label="Sağ ' + row.right + ' (' + statusWord + ')">' + row.right + '</span></td>' +
        '</tr>';
      }).join('');
    } else {
      tableRowsHTML = '<tr><td colspan="3" style="text-align:center;color:#64748b;padding:12px;">Henüz tür eklenmedi.</td></tr>';
    }

    // Charge row:
    var chargeEqual = cons.chargeRow.isEqual;
    var chargeCls = chargeEqual ? 'is-equal' : 'is-unequal';
    var chargeStatusWord = chargeEqual ? 'Eşit' : 'Eşit değil';
    var leftChargeStr = (cons.chargeRow.left > 0 ? '+' : '') + cons.chargeRow.left;
    var rightChargeStr = (cons.chargeRow.right > 0 ? '+' : '') + cons.chargeRow.right;

    var chargeRowHTML = '<tr class="is-charge-row">' +
      '<th scope="row" class="equation-el-symbol">Yük</th>' +
      '<td><span class="equation-stat-pill ' + chargeCls + '" title="' + chargeStatusWord + '" aria-label="Sol yük ' + leftChargeStr + ' (' + chargeStatusWord + ')">' + leftChargeStr + '</span></td>' +
      '<td><span class="equation-stat-pill ' + chargeCls + '" title="' + chargeStatusWord + '" aria-label="Sağ yük ' + rightChargeStr + ' (' + chargeStatusWord + ')">' + rightChargeStr + '</span></td>' +
    '</tr>';

    // Conservation is necessary, not sufficient: does the draft show the selected net reaction?
    var reactionState = !cons.isBalanced ? 'pending' : verdict.reaction ? 'equal' : 'unequal';
    var reactionWord = reactionState === 'pending' ? 'Önce atom ve yük' : reactionState === 'equal' ? 'Gösteriyor' : 'Göstermiyor';
    var reactionRowHTML = '<tr class="is-reaction-row" data-reaction-match="' + reactionState + '">' +
      '<th scope="row" class="equation-el-symbol">Tepkime</th>' +
      '<td colspan="2"><span class="equation-stat-pill ' + (reactionState === 'equal' ? 'is-equal' : reactionState === 'unequal' ? 'is-unequal' : 'is-pending') + '" title="Seçilen tepkimeyi gösteriyor mu?" aria-label="Seçilen tepkimeyi gösteriyor mu: ' + reactionWord + '">' + reactionWord + '</span></td>' +
    '</tr>';

    // Status message under table
    var statusIconClass = 'is-warning';
    var statusIconSymbol = '!';
    var statusText = 'Denklem henüz tamamlanmadı.';

    if (draft.equationFeedback && draft.equationFeedback.message) {
      statusText = draft.equationFeedback.message;
      statusIconClass = draft.equationFeedback.error ? 'is-warning' : 'is-success';
      statusIconSymbol = draft.equationFeedback.error ? '!' : '✓';
    } else if (cons.isComplete) {
      if (cons.isBalanced) {
        statusIconClass = verdict.ok ? 'is-success' : 'is-warning';
        statusIconSymbol = verdict.ok ? '✓' : '!';
        statusText = verdict.message;
      } else if (cons.chargeEqual && !cons.allAtomsEqual) {
        statusIconClass = 'is-warning';
        statusIconSymbol = '!';
        statusText = 'Yük korunuyor ancak atom sayıları eşit değil.';
      } else if (!cons.chargeEqual && cons.allAtomsEqual) {
        statusIconClass = 'is-warning';
        statusIconSymbol = '!';
        statusText = 'Atomlar korunuyor ancak yükler eşit değil.';
      } else {
        statusIconClass = 'is-warning';
        statusIconSymbol = '!';
        statusText = 'Atom sayıları veya yükler eşit değil.';
      }
    }

    var isReadyToSave = verdict.ok && !draft.equationFeedback.error;

    function buildLiveEquationSide(terms, side) {
      if (!terms || !terms.length) {
        return '<span class="equation-live-empty">—</span>';
      }
      var sortedTerms = terms.slice().sort(function(a, b){
        return sortSpeciesOrder(a, b, state, side);
      });
      return sortedTerms.map(function(term){
        var found = model && model.species && model.species.find(function(p){ return p.kind === term.kind; });
        var sym = found ? found.label : ((window.MebiExplanationModel && window.MebiExplanationModel.symbol && window.MebiExplanationModel.symbol(term.kind)) || term.kind);
        var coeff = term.coeff && term.coeff > 1 ? '<span class="equation-live-coeff">' + term.coeff + '</span>' : '';
        var phaseTag = getSpeciesPhaseTag(found || term.kind, model, state);
        var phaseHTML = phaseTag ? '<sub class="equation-phase">' + phaseTag + '</sub>' : '';
        return '<span class="equation-live-term">' + coeff + '<span class="equation-live-formula">' + formatFormula(sym) + phaseHTML + '</span></span>';
      }).join('<span class="equation-live-plus">+</span>');
    }

    var liveReactantsHTML = buildLiveEquationSide(eq.reactants, 'reactants');
    var liveProductsHTML = buildLiveEquationSide(eq.products, 'products');
    var hasAnyTerms = (eq.reactants && eq.reactants.length > 0) || (eq.products && eq.products.length > 0);
    var liveEquationCls = 'equation-live-display' + (verdict.ok ? ' is-balanced' : (hasAnyTerms ? ' is-active' : ' is-empty'));

    var liveEquationHTML = '<div class="' + liveEquationCls + '" aria-label="Kimyasal denklem önizlemesi">' +
      '<div class="equation-live-badge-label">Kimyasal Denklem:</div>' +
      '<div class="equation-live-expression">' +
        '<span class="equation-live-side is-reactants">' + liveReactantsHTML + '</span>' +
        '<span class="equation-live-arrow" aria-label="oluşturur">→</span>' +
        '<span class="equation-live-side is-products">' + liveProductsHTML + '</span>' +
      '</div>' +
    '</div>';

    return '<section class="prediction-card explanation-card model-card is-equation-view" id="modelCard" aria-labelledby="modelTitle">' +
      '<header class="learning-card-header model-unified-header">' +
        '<div class="learning-header-copy">' +
          '<div class="prediction-heading arena-stage-heading">' +
            '<span class="prediction-eyebrow">' + window.MebiSVG.icon('beakerIc') + ' 5. Model</span>' +
            '<h1 id="modelTitle">Kimyasal denklemimi kuruyorum</h1>' +
          '</div>' +
          '<p class="prediction-intro">Türleri önceki modelinden seç, denklemini kur ve korunumu kontrol et.</p>' +
        '</div>' +
        '<div class="model-header-tools">' +
          window.MebiObservation.pairHTML(state) +
        '</div>' +
      '</header>' +

      '<div class="prediction-content model-content equation-page-content">' +
        '<!-- 1. ÜST BÖLÜM: ÖNCEKİ MODELİMDEN TÜRLER -->' +
        '<section class="equation-source-box" aria-labelledby="equationSourceTitle">' +
          '<div class="equation-source-meta">' +
            '<strong id="equationSourceTitle" class="equation-source-title">Önceki modelimden</strong>' +
            '<span class="equation-source-hint">Sürükle veya seçip ekle.</span>' +
          '</div>' +
          '<div class="equation-source-divider" aria-hidden="true"></div>' +
          '<div class="equation-source-group">' +
            '<span class="equation-source-label">Katılanlar</span>' +
            '<div class="equation-source-chips" data-source-group="reactants">' +
              renderSourceChips(reactantsPool, 'reactants') +
            '</div>' +
          '</div>' +
          '<div class="equation-source-divider" aria-hidden="true"></div>' +
          '<div class="equation-source-group">' +
            '<span class="equation-source-label">Ürünler</span>' +
            '<div class="equation-source-chips" data-source-group="products">' +
              renderSourceChips(productsPool, 'products') +
            '</div>' +
          '</div>' +
        '</section>' +

        '<!-- 2. ORTA BÖLÜM: DENKLEM TASLAĞI (70%) VE KORUNUM KONTROLÜ (30%) -->' +
        '<div class="equation-middle-split">' +
          '<!-- SOL: DENKLEM TASLAĞIM -->' +
          '<div class="equation-workspace-col">' +
            '<div class="equation-section-header">' +
              '<strong>Denklem taslağım</strong>' +
            '</div>' +
            '<div class="equation-draft-container" id="equationDraftDropzone">' +
              '<div class="equation-draft-row">' +
                '<div class="equation-side is-reactants" data-side="reactants" aria-label="Tepkimeye katılanlar tarafı">' +
                  renderSideTerms('reactants', eq.reactants) +
                '</div>' +
                '<div class="equation-arrow-wrap" aria-label="oluşturur">' +
                  '<span class="equation-arrow-circle">' +
                    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
                      '<path d="M5 12h14M13 6l6 6-6 6"/>' +
                    '</svg>' +
                  '</span>' +
                '</div>' +
                '<div class="equation-side is-products" data-side="products" aria-label="Oluşan ürünler tarafı">' +
                  renderSideTerms('products', eq.products) +
                '</div>' +
              '</div>' +
              liveEquationHTML +
              '<div class="equation-action-row">' +
                '<button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-sm equation-check-button' + (isReadyToSave ? ' is-balanced' : '') + '" data-action="checkEquation">' +
                  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
                    '<polyline points="20 6 9 17 4 12"></polyline>' +
                  '</svg>' +
                  '<span>Denklemi kontrol et</span>' +
                '</button>' +
                (draft.error && draft.equationFeedback && draft.equationFeedback.error && draft.equationFeedback.message
                  ? '<span class="equation-inline-error" style="display:inline-flex;align-items:center;gap:6px;color:#dc2626;font-size:12.5px;font-weight:600;background:#fef2f2;border:1px solid #fecaca;padding:5px 12px;border-radius:8px;">' +
                      '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>' +
                      '<span>' + draft.equationFeedback.message + '</span>' +
                    '</span>'
                  : '') +
              '</div>' +
            '</div>' +
            '<div class="equation-aux-summary">' +
              '<span class="equation-aux-item">Seyirci: <strong>' + spectatorsStr + '</strong></span>' +
              '<span class="equation-aux-sep">·</span>' +
              '<span class="equation-aux-item">Çözücü: <strong>' + solventsStr + '</strong></span>' +
              '<span class="equation-aux-sep">·</span>' +
              '<span class="equation-aux-item">Değişmeden kalan: <strong>' + remainingsStr + '</strong></span>' +
            '</div>' +
          '</div>' +

          '<div class="equation-split-divider" aria-hidden="true"></div>' +

          '<!-- SAĞ: KORUNUM KONTROLÜ TABLOSU -->' +
          '<div class="equation-conservation-col">' +
            '<div class="equation-section-header">' +
              '<strong>Korunum kontrolü</strong>' +
            '</div>' +
            '<div class="equation-conservation-table-card">' +
              '<div class="equation-table-scroll">' +
                '<table class="equation-conservation-table" aria-label="Atom ve yük korunum kontrolü tablosu">' +
                  '<thead>' +
                    '<tr>' +
                      '<th scope="col">Tür</th>' +
                      '<th scope="col">Sol</th>' +
                      '<th scope="col">Sağ</th>' +
                    '</tr>' +
                  '</thead>' +
                  '<tbody>' +
                    tableRowsHTML +
                    chargeRowHTML +
                    reactionRowHTML +
                  '</tbody>' +
                '</table>' +
              '</div>' +
              (!verdict.ok && statusText ? ('<div class="equation-conservation-status">' +
                '<span class="equation-status-icon ' + statusIconClass + '" aria-hidden="true">' + statusIconSymbol + '</span>' +
                '<span class="equation-status-text">' + statusText + '</span>' +
              '</div>') : '') +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<footer class="prediction-footer explanation-footer">' +
        '<div id="modelFeedback" class="explanation-feedback">' +
          '<p id="modelStatus" role="status" aria-live="polite">' + (draft.storageError ? 'Bu oturumda korunuyor; tarayıcıya kaydedilemedi.' : '') + '</p>' +
        '</div>' +
        '<div class="prediction-actions">' +
          '<button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-sm" data-action="setModelSubView" data-arg="relationships">← Tanecik modelime dön</button>' +
          (isReadyToSave
            ? '<button type="button" class="mebi-btn mebi-btn-primary mebi-btn-sm is-ready-to-collect" data-action="saveEquation">Denklemi Tepkime Koleksiyonuma Kaydet</button>'
            : '<button type="button" class="mebi-btn mebi-btn-primary mebi-btn-sm" data-action="checkEquation" disabled aria-disabled="true" title="Önce denkleminizi kurup atom ve yük korunumunu sağlayın">Denklemi Tepkime Koleksiyonuma Kaydet</button>') +
        '</div>' +
      '</footer>' +
      getModalsHTML(state, draft) +
    '</section>';
  }

  /* ----------------- MAIN RENDER DISPATCHER ----------------- */
  function render(state){
    if (window.MebiNonReaction && window.MebiNonReaction.scenario(state)) return window.MebiNonReaction.renderModel(state);
    var model = data(state), draft = get(state);

    if (draft.subView === 'equation') {
      return equationViewHTML(state, model);
    }

    var helpBox = '<details class="explanation-help" open><summary id="modelStepTitle" tabindex="-1">Rolleri ayırt ederken nelere bakmalıyım?</summary><p>Katı tepkeni başlangıçta serbest iyon gibi gösterme. Çözeltide kalan her tanecik seyirci değildir; artan tepken ve katalizörü ayırt et. Oluşan suyu çözücü sudan, katı iyonik örgüyü molekülün bağ yapısından ayır.</p></details>';
    var toEquationBtn = '<button type="button" data-action="setModelSubView" data-arg="equation" class="mebi-btn mebi-btn-secondary mebi-btn-sm">Denklemimi Kur →</button>';

    return '<section class="prediction-card explanation-card model-card" id="modelCard" aria-labelledby="modelTitle">' +
      '<header class="learning-card-header model-unified-header">' +
        '<div class="learning-header-copy">' +
          '<div class="prediction-heading arena-stage-heading">' +
            '<span class="prediction-eyebrow">' + window.MebiSVG.icon('beakerIc') + ' 5. Model</span>' +
            '<h1 id="modelTitle">Tanecikleri ilişkilendiriyorum</h1>' +
          '</div>' +
          '<p class="prediction-intro">Hangi tanecikler tepkimeye katıldı, neler oluştu, hangileri değişmeden kaldı?</p>' +
        '</div>' +
        '<div class="model-header-tools">' +
          window.MebiObservation.pairHTML(state) +
        '</div>' +
      '</header>' +
      '<div class="prediction-content model-content">' +
        '<section class="explanation-work">' +
          (model
            ? '<div class="explanation-map mra-host" id="modelMap">' + relationsHTML(state, model) + '</div>'
            : '<p role="status">Tanecik modeli hazırlanıyor…</p>') +
        '</section>' +
      '</div>' +
      '<footer class="prediction-footer explanation-footer">' +
        '<div id="modelFeedback" class="explanation-feedback">' +
          '<span class="explanation-error-icon" aria-hidden="true">!</span>' +
          '<p id="modelStatus" role="status" aria-live="polite"></p>' +
        '</div>' +
        '<div class="prediction-actions">' +
          '<button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-sm" data-action="backToExplanation">← Açıklamama Dön</button>' +
          '<button type="button" class="mebi-btn mebi-btn-primary mebi-btn-sm" data-action="saveModelAndToEquation" id="saveModelToEquationBtn">Tanecik Modelini Kaydet ve Denklemi Kur →</button>' +
        '</div>' +
      '</footer>' +
      '<div id="modelHelpModal" class="model-info-modal-overlay is-hidden" role="dialog" aria-modal="true" aria-labelledby="modelHelpTitle">' +
        '<div class="model-info-modal-card">' +
          '<header class="model-info-modal-header">' +
            '<div class="model-info-modal-title-group">' +
              '<span class="model-info-icon" aria-hidden="true">💡</span>' +
              '<h2 id="modelHelpTitle">Rolleri ayırt ederken nelere bakmalıyım?</h2>' +
            '</div>' +
            '<button type="button" class="model-info-close" data-action="closeModelHelpModal" aria-label="Bilgi kartını kapat" title="Kapat">×</button>' +
          '</header>' +
          '<div class="model-info-modal-body">' +
            '<p>Katı tepkeni başlangıçta serbest iyon gibi gösterme. Çözeltide kalan her tanecik seyirci değildir; artan tepken ve katalizörü ayırt et. Oluşan suyu çözücü sudan, katı iyonik örgüyü molekülün bağ yapısından ayır.</p>' +
          '</div>' +
          '<footer class="model-info-modal-footer">' +
            '<button type="button" class="mebi-btn mebi-btn-primary mebi-btn-sm" data-action="closeModelHelpModal">Anladım, Tamam</button>' +
          '</footer>' +
        '</div>' +
      '</div>' +
      getModalsHTML(state, draft) +
    '</section>';
  }

  /* ----------------- EVENT WIRING ----------------- */
  function wire(state){
    if (window.MebiNonReaction && window.MebiNonReaction.scenario(state)) return;
    var host = document.getElementById('modelCard');
    if (!host) return;
    var draft = get(state);

    // 1. Role dropdowns in relationship view:
    updateSpeciesFeedback(host, state);

    var deskBtn = host.querySelector('.model-desk-action-btn');
    if (deskBtn) {
      deskBtn.classList.remove('is-attention-glowing');
      void deskBtn.offsetWidth;
      deskBtn.classList.add('is-attention-glowing');
      setTimeout(function(){
        if (deskBtn) deskBtn.classList.remove('is-attention-glowing');
      }, 5000);
    }

    // Relationship board: pick a particle, then tap (or drop on) a zone. Delegated on #modelMap,
    // whose contents are re-rendered in place after every change.
    var board = host.querySelector('.mra-host');
    if (board) {
      var refreshBoard = function(focusSelector){
        var model = data(state);
        if (!model) return;
        var target = board.querySelector('.mra-target');
        if (target) draft.targetOpen = target.open;
        board.innerHTML = relationsHTML(state, model);
        var nextTarget = board.querySelector('.mra-target');
        if (nextTarget && draft.targetOpen) nextTarget.open = true;
        updateSpeciesFeedback(host, state);
        var dock = document.getElementById('particleInspectionModelDock');
        if (dock) updateSpeciesFeedback(dock, state);
        status(state);
        var next = focusSelector && board.querySelector(focusSelector);
        if (next) next.focus({preventScroll:true});
      };
      var place = function(key, zone){
        var model = data(state), value = zone === 'product' ? 'product' : zone === 'kept' ? (roleOptions(model).some(function(r){ return r[0] === 'unchanged'; }) ? 'kept' : 'catalyst') : zone;
        var current = draft.assignments[key];
        // Moving within the same zone keeps a chosen kind (e.g. gas stays gas).
        if (zoneOf(current) === zone && PENDING.indexOf(current) < 0) value = current;
        draft.selected = null;
        if (assign(state, key, value)) refreshBoard('[data-mra-chip="' + key + '"]');
      };
      board.addEventListener('click', function(e){
        var t = e.target;
        var sub = t.closest('[data-mra-sub]');
        if (sub) { var parts = sub.dataset.mraSub.split('|'); draft.selected = null; if (assign(state, parts[0], parts[1])) refreshBoard('[data-mra-sub="' + sub.dataset.mraSub + '"]'); return; }
        var unplace = t.closest('[data-mra-unplace]');
        if (unplace) { var k = unplace.dataset.mraUnplace; draft.selected = null; if (assign(state, k, '')) refreshBoard('[data-mra-chip="' + k + '"]'); return; }
        var chip = t.closest('[data-mra-chip]');
        if (chip) { var key = chip.dataset.mraChip; draft.selected = draft.selected === key ? null : key; refreshBoard(draft.selected ? '[data-mra-zone-target="reactant"]' : '[data-mra-chip="' + key + '"]'); return; }
        var zone = t.closest('[data-mra-zone]');
        if (zone && draft.selected) place(draft.selected, zone.dataset.mraZone);
      });
      board.addEventListener('keydown', function(e){
        if (e.key === 'Escape' && draft.selected) { var key = draft.selected; draft.selected = null; refreshBoard('[data-mra-chip="' + key + '"]'); }
      });
      board.addEventListener('dragstart', function(e){
        var chip = e.target.closest && e.target.closest('[data-mra-chip]');
        if (chip && e.dataTransfer) { e.dataTransfer.setData('application/x-tepkime-species', chip.dataset.mraChip); e.dataTransfer.effectAllowed = 'move'; board.classList.add('is-dragging'); }
      });
      board.addEventListener('dragend', function(){ board.classList.remove('is-dragging'); });
      board.addEventListener('dragover', function(e){
        var zone = e.target.closest && e.target.closest('[data-mra-zone]');
        if (zone) { e.preventDefault(); board.querySelectorAll('.mra-zone.is-drop').forEach(function(z){ if (z !== zone) z.classList.remove('is-drop'); }); zone.classList.add('is-drop'); }
      });
      board.addEventListener('dragleave', function(e){ var zone = e.target.closest && e.target.closest('[data-mra-zone]'); if (zone && !zone.contains(e.relatedTarget)) zone.classList.remove('is-drop'); });
      board.addEventListener('drop', function(e){
        var zone = e.target.closest && e.target.closest('[data-mra-zone]');
        var key = e.dataTransfer && e.dataTransfer.getData('application/x-tepkime-species');
        board.classList.remove('is-dragging');
        if (zone && key) { e.preventDefault(); place(key, zone.dataset.mraZone); }
      });
      board.addEventListener('toggle', function(e){ if (e.target.classList && e.target.classList.contains('mra-target')) draft.targetOpen = e.target.open; }, true);
    }

    // 2. Drag and drop for equation view:
    host.querySelectorAll('.equation-source-chip[draggable="true"]').forEach(function(chip){
      chip.addEventListener('dragstart', function(e){
        var side = chip.dataset.side;
        var kind = chip.dataset.kind;
        chip.classList.add('is-dragging');
        if (e.dataTransfer) {
          e.dataTransfer.setData('text/plain', JSON.stringify({ side: side, kind: kind }));
          e.dataTransfer.effectAllowed = 'copy';
        }
      });
      chip.addEventListener('dragend', function(){
        chip.classList.remove('is-dragging');
      });
    });

    var dropzones = host.querySelectorAll('.equation-side');
    dropzones.forEach(function(zone){
      zone.addEventListener('dragover', function(e){
        e.preventDefault();
        zone.classList.add('is-drop-active');
        if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      });
      zone.addEventListener('dragleave', function(){
        zone.classList.remove('is-drop-active');
      });
      zone.addEventListener('drop', function(e){
        e.preventDefault();
        zone.classList.remove('is-drop-active');
        var dataStr = e.dataTransfer ? e.dataTransfer.getData('text/plain') : null;
        if (!dataStr) return;
        try {
          var payload = JSON.parse(dataStr);
          var targetSide = zone.dataset.side || payload.side;
          if (payload.kind && targetSide) {
            addTerm(state, targetSide, payload.kind);
            if (window.TepkimeArenasi && window.TepkimeArenasi.render) {
              window.TepkimeArenasi.render(false);
            }
          }
        } catch(err){}
      });
    });

    // 3. Numeric input change:
    host.querySelectorAll('.coeff-input').forEach(function(inp){
      inp.addEventListener('change', function(){
        var side = inp.dataset.side;
        var idx = parseInt(inp.dataset.index, 10);
        var val = parseInt(inp.value, 10) || 1;
        setCoefficient(state, side, idx, val);
        if (window.TepkimeArenasi && window.TepkimeArenasi.render) {
          window.TepkimeArenasi.render(false);
        }
      });
    });

    // Auto-open help modal after 1.5s if not yet shown:
    if (draft.subView !== 'equation' && !draft.helpPopupShown) {
      if (state.modelHelpTimeout) clearTimeout(state.modelHelpTimeout);
      state.modelHelpTimeout = setTimeout(function(){
        var modal = document.getElementById('modelHelpModal');
        if (modal && !draft.helpPopupShown && draft.subView !== 'equation') {
          modal.classList.remove('is-hidden');
        }
      }, 1500);
    }

    status(state);
  }

  window.MebiModel = {
    canEnter: canEnter,
    get: get,
    render: render,
    wire: wire,
    check: check,
    checkDock: checkDock,
    updateSpeciesFeedback: updateSpeciesFeedback,
    save: save,
    persist: persist,
    summary: summary,
    validate: validate,
    assign: assign,
    dockHTML: dockHTML,
    setSubView: setSubView,
    fillExample: fillExample,
    addTerm: addTerm,
    removeTerm: removeTerm,
    setCoefficient: setCoefficient,
    stepCoefficient: stepCoefficient,
    clearEquation: clearEquation,
    quickAddPlaceholder: quickAddPlaceholder,
    calculateConservation: calculateConservation,
    checkEquation: checkEquation,
    equationVerdict: equationVerdict,
    saveEquation: saveEquation,
    data: data
  };
})(window);
