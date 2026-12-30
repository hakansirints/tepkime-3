/* The particle-relationship activity and equation-balancing builder in Model stage (5. Model). */
(function(window){
  'use strict';
  var KEY='tepkime_arenasi_particle_models_v1';
  var roles=[
    ['reactant','Tepken (bir bölümü kalabilir)'],
    ['solid','Oluşan çökelti / katı'],
    ['gas','Oluşan gaz'],
    ['water','Oluşan su'],
    ['other','Suda çözünmüş ürün'],
    ['spectator','Seyirci iyon'],
    ['solvent','Çözücü'],
    ['catalyst','Katalizör (korunan tür)'],
    ['unchanged','Diğer değişmeden kalan']
  ];

  // Board zones of the relationship view. A species dropped on "Ürünler" (or on "Korunan" when two
  // kept roles exist) waits as a pending value until the learner picks its kind.
  var PENDING = ['product', 'kept'];
  var PRODUCT_SUBS = [['gas','gaz'],['solid','katı'],['water','su'],['other','suda çözünmüş iyon']];
  // A dissolved product without a charge (I₂) is a molecule, not an ion.
  function productSubLabel(p, s){ return s[0] === 'other' && !/[⁺⁻]$/.test(p.label) ? 'suda çözünmüş molekül' : s[1]; }
  var KEPT_SUBS = [['catalyst','katalizör'],['unchanged','değişmeyen']];
  // Job 7 · B: a reactant is also marked as limiting ('used') or in excess ('left'), assuming full conversion
  // (amounts from stoichiometry.js): at equilibrium no reactant is used up completely.
  var AMOUNT_SUBS = [['used','sınırlayıcı'],['left','fazla olan']], AMOUNT_VALUES = ['used','left'];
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
        amounts: {},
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
      if (source && source.amounts && typeof source.amounts === 'object') Object.keys(source.amounts).forEach(function(k){ if (AMOUNT_VALUES.indexOf(source.amounts[k]) >= 0) draft.amounts[k] = source.amounts[k]; });
      if (source && source.subView) draft.subView = source.subView;
      if (source && source.equationDraft && Array.isArray(source.equationDraft.reactants) && Array.isArray(source.equationDraft.products)) {
        draft.equationDraft = source.equationDraft;
      }
      if (source && source.equationFeedback) draft.equationFeedback = source.equationFeedback;
      if (source && source.equationSaved) draft.equationSaved = source.equationSaved;
      if (source && source.inspected3D) draft.inspected3D = true;
      if (source && source.firstModel && source.firstModel.assignments) draft.firstModel = source.firstModel;
      state.particleModel = draft;
    }
    return state.particleModel;
  }

  function persist(state){
    var draft = get(state);
    try {
      var all = entries();
      all[draft.observationId] = {
        version: 1,
        observationId: draft.observationId,
        pair: draft.pair,
        condition: draft.condition || null,
        subView: draft.subView || 'relationships',
        inspected3D: !!draft.inspected3D,
        assignments: draft.assignments,
        amounts: draft.amounts || {},
        revisions: draft.revisions,
        firstModel: draft.firstModel || null,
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
      different: model ? model.species.filter(function(p){ var v = draft.assignments[p.key||p.kind]; return v && PENDING.indexOf(v) < 0 && v !== p.role; }) : [],
      // Asked only once the reactant itself is in the reactant box.
      amountMissing: model ? model.species.filter(function(p){ return p.role === 'reactant' && amountAsked(p, model) && draft.assignments[p.key||p.kind] === 'reactant' && !draft.amounts[p.key||p.kind]; }) : [],
      amountDifferent: model ? model.species.filter(function(p){ var a = draft.amounts[p.key||p.kind]; return p.role === 'reactant' && amountAsked(p, model) && draft.assignments[p.key||p.kind] === 'reactant' && a && a !== amountTruth(p); }) : []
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
        : /^Modelin kaydedildi/.test(draft.message || '') ? '' : draft.message || ''; // older drafts may still carry the removed note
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
      if (p.role === 'reactant' && chosen === 'spectator') return speciesName(p) + ' net tepkimeye girdi' + (p.partial ? '; fazla olması onu seyirci yapmaz' : '') + '.';
      if (p.role === 'catalyst' && chosen === 'spectator') return speciesName(p) + ' tepkimeyi hızlandırıp sonunda korunur; bu katalizördür, seyirci iyon değil.';
      if (p.role === 'spectator' && chosen === 'reactant') return speciesName(p) + ' seçilen net tepkimede yer almaz; değişmeden çözeltide kalır.';
      if (p.key === 'H2O_solvent') return 'Çözücü su ile net tepkimedeki suyu ayrı düşün: ' + speciesName(p) + ' ortamı oluşturur.';
      if (p.kind === 'H2O' && chosen === 'solvent') return speciesName(p) + ' bu net tepkimede ' + (p.role === 'reactant' ? 'tepken' : 'ürün') + ' olarak yer alır; çözücü su ayrı kartta.';
      return '';
    })();
  }

  /* ---------- Job 7 · B: used up or left over ---------- */
  // Reacting water is never asked: as the solvent it is always in excess.
  // Equilibrium pairs (every reactant partly left over) are not asked either (job 8 decision):
  // the strip only says the reaction stops at equilibrium.
  function equilibriumOnly(model){
    var r = model ? model.species.filter(function(p){ return p.role === 'reactant' && p.kind !== 'H2O' && p.coefficient > 0; }) : [];
    return r.length > 0 && r.every(function(p){ return p.partial; });
  }
  function amountAsked(p, model){ return p.kind !== 'H2O' && !(model && equilibriumOnly(model)); }
  function amountTruth(p){ return p.partial ? 'left' : 'used'; }
  function mmol(n){ return (Math.round(n * 10) / 10).toFixed(1).replace('.', ','); }
  // Starting amount of each asked reactant particle (reagent amount from stoichiometry.js × particles per
  // formula unit) and its coefficient in the net reaction the roles and the equation use.
  function perFormula(reagentId, kind){
    var m = new RegExp(kind.replace(/[()]/g, '\\$&') + '(\\d*)(?![a-z])').exec(reagentId);
    return m && m[1] ? parseInt(m[1], 10) : 1;
  }
  function amountInfo(state){
    var St = window.MebiStoichiometry, D = window.MebiData, model = data(state);
    if (!St || !D || !St.startMmol || !model || !model.model) return null;
    var pr = St.profile ? St.profile(state.selectedSlot1, state.selectedSlot2) : null, spec = pr && pr.conditionSpec;
    var m = model.model;
    var list = model.species.filter(function(p){ return p.role === 'reactant' && amountAsked(p) && p.coefficient > 0; }).map(function(p){
      var item = (m.dissolved || []).filter(function(q){ return q.kind === p.kind && !q.solvent; })[0];
      var id = item && m.pair ? m.pair[item.source] : null, r = id && D.getReagent(id);
      if (!r) return null;
      var a = D.initialAmount ? D.initialAmount(r) : {}, M = spec && spec.molarity && spec.molarity[id];
      var how = r.solid ? mmolGrams(a.solidGrams) : (a.solutionMl ? Math.round(a.solutionMl) + ' mL × ' + String(M || a.molarity || 0).replace('.', ',') + ' M ' + formatFormula(r.f || id) : '');
      return { key:p.key || p.kind, label:p.label, mmol:St.startMmol(r, spec) * perFormula(id, p.kind), coef:p.coefficient, how:how, partial:!!p.partial };
    });
    if (!list.length || list.some(function(x){ return !x; })) return null;
    var g = list.reduce(function(n, x){ return gcdInt(n, x.coef); }, 0) || 1;
    list.forEach(function(x){ x.ratio = x.coef / g; });
    return list;
  }
  function gcdInt(a, b){ while (b) { var t = b; b = a % b; a = t; } return a; }
  function mmolGrams(g){ return g ? String(Number(g).toFixed(3)).replace('.', ',') + ' g' : ''; }
  function amountStripHTML(state, model){
    var info = amountInfo(state);
    if (!info) return '';
    var allLeft = info.every(function(i){ return i.partial; });
    return '<p class="mra-amounts" data-mra-amounts>' +
      '<span>Başta:</span>' + info.map(function(i){ return '<span><b>' + esc(i.label) + ' ' + mmol(i.mmol) + ' mmol</b>' + (i.how ? ' (' + esc(i.how) + ')' : '') + '</span>'; }).join('') +
      (info.length > 1 ? '<span>Net tepkimede <b>' + info.map(function(i){ return i.ratio + ' ' + esc(i.label); }).join(' : ') + '</b> oranında harcanır.</span>' : '') +
      '<span class="mra-amounts-q">' + (allLeft ? '' : info.length > 1 ? 'Tam dönüşüm varsayılırsa hangisi sınırlayıcı, hangisi fazla olur?' : 'Tam dönüşüm varsayılırsa sınırlayıcı mı, fazla olan mı?') + '</span>' +
      equilibriumNote(model, info) +
    '</p>';
  }
  // Reversible reactions: the limiting/excess choice is a full-conversion assumption, not what is left at equilibrium.
  function equilibriumNote(model, info){
    if (!model.model.recipe || !model.model.recipe.equilibrium) return '';
    return '<span class="mra-amounts-eq">Bu bir denge tepkimesidir (⇌): dengede çözeltide ürünle birlikte serbest ' + info.map(function(i){ return esc(i.label); }).join(' ve ') + ' da bulunabilir.</span>';
  }
  // Guiding hint for a differing choice: never "yanlış", always back to the amounts.
  function amountHint(state, model, p){
    var name = speciesName(p), info = amountInfo(state) || [], key = p.key || p.kind;
    var own = info.filter(function(i){ return i.key === key; })[0], others = info.filter(function(i){ return i.key !== key; });
    var lead = name + ' için miktarlara yeniden bak: ';
    if (!own || !others.length) return lead + 'tam dönüşüm varsayılırsa ' + name + ' sınırlayıcı mı, fazla olan mı?';
    if (info.every(function(i){ return i.partial; })) return name + ' için yeniden bak: bu tepkime tepkenlerden biri bitmeden dengede durur; ' + name + ' tamamen harcanıyor mu?';
    var o = others[0], canUse = o.mmol * own.ratio / o.ratio;
    if (amountTruth(p) === 'left') return lead + mmol(o.mmol) + ' mmol ' + o.label + ' ile en çok ' + mmol(canUse) + ' mmol ' + own.label + ' tepkimeye girebilir; başta ' + mmol(own.mmol) + ' mmol ' + own.label + ' vardı.';
    if (canUse > own.mmol + 1e-9) return lead + mmol(o.mmol) + ' mmol ' + o.label + ', ' + mmol(canUse) + ' mmol ' + own.label + ' ile tepkimeye girebilir; başta yalnızca ' + mmol(own.mmol) + ' mmol ' + own.label + ' vardı.';
    return lead + 'başta ' + mmol(own.mmol) + ' mmol ' + own.label + ' ve ' + mmol(o.mmol) + ' mmol ' + o.label + ' vardı; net tepkimede oran ' + own.ratio + ' : ' + o.ratio + '. Miktarlar tam bu orandaysa fazla olan yoktur; ikisi de sınırlayıcı sayılır.';
  }
  function setAmount(state, key, value){
    if (AMOUNT_VALUES.indexOf(value) < 0) return false;
    var draft = get(state); draft.amounts[key] = value; draft.message = ''; draft.error = false; persist(state); return true;
  }
  function amountMessage(model, draft){
    var asked = model.species.filter(function(p){ return p.role === 'reactant' && amountAsked(p, model); });
    var used = asked.filter(function(p){ return draft.amounts[p.key||p.kind] === 'used'; }).map(function(p){ return p.label; });
    var left = asked.filter(function(p){ return draft.amounts[p.key||p.kind] === 'left'; }).map(function(p){ return p.label; });
    if (!used.length && !left.length) return '';
    return ' Tam dönüşüm varsayılırsa ' + (used.length ? 'sınırlayıcı: ' + used.join(', ') : '') + (used.length && left.length ? '; ' : '') + (left.length ? 'fazla olan: ' + left.join(', ') : '') + '.';
  }

  function choiceOf(draft, p){ var k = p.key||p.kind; return (draft.assignments[k] || '') + '|' + (draft.amounts[k] || ''); }
  function check(state){
    var result = validate(state), draft = get(state), model = data(state);
    draft.error = !result.ready || !!(result.missing.length || result.different.length || result.amountMissing.length || result.amountDifferent.length);
    // Teacher review: the student's own first complete model is kept, to be compared with the corrected one.
    if (result.ready && !result.missing.length && !draft.firstModel) {
      draft.firstModel = { assignments: JSON.parse(JSON.stringify(draft.assignments)), amounts: JSON.parse(JSON.stringify(draft.amounts || {})), createdAt: new Date().toISOString() };
      persist(state);
    } else if (result.ready && draft.firstModel) {
      // The amounts may be asked only after the roles: their first choice belongs to the first model too.
      var firstAmounts = draft.firstModel.amounts, added = Object.keys(draft.amounts || {}).filter(function(k){ return !firstAmounts[k]; });
      added.forEach(function(k){ firstAmounts[k] = draft.amounts[k]; });
      if (added.length) persist(state);
    }
    // The marks show the result of this check; a card changed afterwards loses its mark.
    draft.checked = {};
    if (model) model.species.forEach(function(p){ draft.checked[p.key||p.kind] = choiceOf(draft, p); });
    draft.message = !result.ready
      ? 'Tanecik modeli hazırlanıyor…'
      : result.pending.length && result.pending.length === result.missing.length
        ? result.pending.map(speciesName).join(', ') + ' için türü de seç (ürünse gaz / katı / su / suda çözünmüş).'
      : result.missing.length
        ? 'Henüz rol vermediğin ' + result.missing.length + ' tanecik var.'
        : result.different.length
          ? differenceMessage(model, draft, result.different)
          : result.amountMissing.length
            ? result.amountMissing.map(speciesName).join(', ') + ' için sınırlayıcı mı, fazla olan mı seç: tam dönüşüm varsay; başlangıç miktarları kutunun altında.'
            : result.amountDifferent.length
              ? result.amountDifferent.map(function(p){ return amountHint(state, model, p); }).join(' ')
              : 'Tanecik rollerin bu öğretim modeliyle uyumlu.' + amountMessage(model, draft) + ' Modelini kaydedebilirsin.';
    status(state);
    return !draft.error;
  }

  function save(state){
    if (!canEnter(state) || !check(state)) return false;
    var draft = get(state), assignments = JSON.parse(JSON.stringify(draft.assignments)), amounts = JSON.parse(JSON.stringify(draft.amounts || {})), explanation = window.MebiExplanation.get(state), last = draft.revisions[draft.revisions.length - 1];
    if (!last || JSON.stringify(last.assignments) !== JSON.stringify(assignments) || JSON.stringify(last.amounts || {}) !== JSON.stringify(amounts) || last.explanationRevision !== explanation.revisions.length) {
      draft.revisions.push({
        assignments: assignments,
        amounts: amounts,
        explanationRevision: explanation.revisions.length,
        createdAt: new Date().toISOString()
      });
    }
    draft.message = '';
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

  // The counter reads the formula shown on screen, never the 3D template (state symbols are not part of it).
  function getSpeciesAtoms(kind) {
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
    incomplete: 'Denklem henüz tamamlanmadı. Tepkenler ve ürünler tarafına türleri ekle.',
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
    var drawn = {};
    left.forEach(function(t){ drawn[t.kind] = (drawn[t.kind] || 0) - coeff(t); });
    right.forEach(function(t){ drawn[t.kind] = (drawn[t.kind] || 0) + coeff(t); });
    // A reaction with several valid steps (carbonate: CO₃²⁻ → HCO₃⁻, HCO₃⁻ → CO₂, or both together)
    // accepts any of them; the first entry is the step that dominates for this pouring order.
    var steps = [recipe].concat((recipe.accepted || []).filter(function(r){ return r.consume !== recipe.consume; }));
    var results = steps.map(function(step){ return stepMatch(drawn, step); });
    var hit = results.indexOf('match');
    if (hit < 0) return verdict(results.indexOf('reversed') >= 0 ? 'reversed' : 'mismatch');
    var common = left.concat(right).reduce(function(g, t){ return gcd(g, coeff(t)); }, 0);
    if (common > 1) return verdict('simplify');
    return hit === 0 ? verdict('ok') : verdict('ok', VERDICT.ok + ' Bu denklem karbonatın proton alma basamaklarından birini gösteriyor; bu aktarım sırasında baskın olan: ' + model.equation.equation + '.');
  }
  // Net change of every species (right − left) as a positive multiple of one reaction step.
  function stepMatch(drawn, step) {
    var expected = {};
    Object.keys(step.consume || {}).forEach(function(k){ expected[k] = (expected[k] || 0) - step.consume[k]; });
    (step.produce || []).forEach(function(e){ expected[e[0]] = (expected[e[0]] || 0) + e[1]; });
    var all = Object.keys(drawn).concat(Object.keys(expected)).filter(function(k, i, a){ return a.indexOf(k) === i && ((drawn[k] || 0) !== 0 || (expected[k] || 0) !== 0); });
    if (!all.length || all.some(function(k){ return !drawn[k] || !expected[k]; })) return 'mismatch';
    var ratio = drawn[all[0]] / expected[all[0]];
    if (all.some(function(k){ return Math.abs(drawn[k] / expected[k] - ratio) > 1e-9; })) return 'mismatch';
    return ratio < 0 ? 'reversed' : 'match';
  }

  /* ----------------- EQUATION ACTIONS ----------------- */
  function checkAutoCelebration(state) {
    if (window.MebiNonReaction && window.MebiNonReaction.scenario(state)) return;
    var v = equationVerdict(state), draft = get(state);
    if (v.cons.isBalanced) {
      // The page checks live, so there is no "check" button: the first time the draft becomes the
      // selected, balanced reaction it celebrates once (confetti + sound, no dialog). A conserved
      // draft that does not show the selected reaction gets its reason right away, never a congratulation.
      draft.showBalancedModal = false;
      draft.equationFeedback = { message: v.message, error: !v.ok };
      draft.error = !v.ok;
      if (v.ok) {
        if (!draft.hasCelebrated) {
          draft.hasCelebrated = true;
          if (window.MebiUI && window.MebiUI.fireConfetti) window.MebiUI.fireConfetti();
          if (window.MebiAudio && window.MebiAudio.playSuccess) window.MebiAudio.playSuccess();
        }
        return;
      }
    }
    draft.hasCelebrated = false;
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
      // A new coefficient makes the last verdict stale ("Tebrikler!" must not stay on an unbalanced equation).
      draft.equationFeedback = { message: '', error: false };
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
    draft.showBalancedModal = false;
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
  // Particles present before mixing (from the two reagents), for the explanation's "Tanecik" part.
  // Products and solvent water are left out: listing them would give the answer away.
  function sourceParticles(state){
    var model = data(state), out = [];
    if (!model) return out;
    sourceGroups(model).forEach(function(g){
      if (g.kind !== 'source') return;
      // role is the scientific role (job 6 feedback compares the student's choice with it); never put it in the page.
      g.items.forEach(function(p){ out.push({ key:p.key || p.kind, kind:p.kind, label:formatFormula(p.label || p.kind), from:formatFormula(g.formula), role:p.role, partial:!!p.partial }); });
    });
    return out;
  }
  // Products of the net reaction, for the scientific explanation in the job 6 feedback.
  function productParticles(state){
    var model = data(state);
    if (!model) return [];
    return model.species.filter(function(p){ return zoneOf(p.role) === 'product'; }).map(function(p){ return { key:p.key || p.kind, label:formatFormula(p.label || p.kind) }; });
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
    // Job 7 · B: a placed reactant (not reacting water) is also marked as used up or left over.
    if (placed && value === 'reactant' && amountAsked(p, model)) {
      var amount = draft.amounts[key];
      return '<span class="mra-chip-wrap is-placed" data-species-card="' + esc(key) + '">' + chipButton(state, p, placed, selected, key) +
        '<span class="mra-subs mra-amount" role="group" aria-label="' + esc(speciesName(p)) + ' tam dönüşüm varsayılırsa sınırlayıcı mı, fazla olan mı">' + AMOUNT_SUBS.map(function(s){
          return '<button type="button" class="mra-sub is-' + s[0] + (amount === s[0] ? ' is-on' : '') + '" data-mra-amount="' + esc(key) + '|' + s[0] + '" aria-pressed="' + (amount === s[0]) + '">' + s[1] + '</button>';
        }).join('') + '</span></span>';
    }
    var subHTML = subs ? '<span class="mra-subs" role="group" aria-label="' + esc(speciesName(p)) + ' türü">' + subs.map(function(s){
      return '<button type="button" class="mra-sub' + (value === s[0] ? ' is-on' : '') + '" data-mra-sub="' + esc(key) + '|' + s[0] + '" aria-pressed="' + (value === s[0]) + '">' + productSubLabel(p, s) + '</button>';
    }).join('') + '</span>' : '';
    return '<span class="mra-chip-wrap' + (placed ? ' is-placed' : '') + '" data-species-card="' + esc(key) + '">' + chipButton(state, p, placed, selected, key) + subHTML + '</span>';
  }
  function chipButton(state, p, placed, selected, key){
    return '<button type="button" class="mra-chip' + (selected ? ' is-selected' : '') + '" data-mra-chip="' + esc(key) + '" draggable="true" aria-pressed="' + selected + '" ' +
        'aria-label="' + esc(speciesName(p)) + (placed ? ' · yerini değiştirmek için seç' : ' · seç, sonra bir kutuya yerleştir') + '">' +
        particleThumb(p) + '<span class="mra-chip-text"><strong>' + esc(p.label) + '</strong>' + (p.caption ? '<small>' + esc(p.caption) + '</small>' : '') + '</span>' +
        '<span class="mra-mark" aria-hidden="true"></span>' +
      '</button>';
  }
  function relationsHTML(state, model){
    var draft = get(state);
    var zones = [['reactant','Tepkenler','Buraya yerleştir'],['product','Oluşan ürünler','Buraya yerleştir · sonra gaz / katı / su / suda çözünmüş'],
      ['spectator','Seyirci iyonlar','—'],['solvent','Çözücü','—'],['kept', roleOptions(model).some(function(r){ return r[0] === 'unchanged'; }) ? 'Katalizör / değişmeden kalan' : 'Katalizör (korunan)','—']];
    function zoneHTML(z){
      var items = model.species.filter(function(p){ return zoneOf(draft.assignments[p.key||p.kind]) === z[0]; });
      var asks = z[0] === 'reactant' && items.some(function(p){ return amountAsked(p, model); });
      return '<div class="mra-zone is-' + z[0] + '" data-mra-zone="' + z[0] + '" role="group" aria-label="' + z[1] + '">' +
        '<button type="button" class="mra-zone-target" data-mra-zone-target="' + z[0] + '"' + (draft.selected ? '' : ' tabindex="-1"') + '><span class="mra-dot" aria-hidden="true"></span>' + z[1] + '</button>' +
        '<div class="mra-zone-items">' + (asks ? '<span class="mra-amount-lead">Tam dönüşüm varsayılırsa:</span>' : '') + (items.length ? items.map(function(p){ return chipHTML(state, model, p, true); }).join('') : '<span class="mra-zone-empty">' + z[2] + '</span>') + '</div>' +
        (z[0] === 'reactant' ? amountStripHTML(state, model) : '') + '</div>';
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
      '<div class="mra-toolbar"><p class="mra-label" id="mraHint">' + (draft.selected ? 'Şimdi bir kutuya dokun · vazgeçmek için taneciğe yeniden dokun' : 'Tanecikler nereden geliyor? · birini seç, sonra kutusuna dokun (veya sürükle)') + '</p></div>' +
      '<div class="mra-sources">' + sources + '</div>' +
      '<div class="mra-board">' + zoneHTML(zones[0]) + '<span class="mra-board-arrow" aria-hidden="true">→</span>' + zoneHTML(zones[1]) + '</div>' +
      '<p class="mra-label mra-shelf-label">Bu net denklemde yer almayanlar</p>' +
      '<div class="mra-shelf">' + zoneHTML(zones[2]) + zoneHTML(zones[3]) + zoneHTML(zones[4]) + '</div>' +
      (model.equation ? '<details class="mra-target"><summary>' + window.MebiSVG.icon('info') + '<span>Takıldın mı? Hedef net tepkimeyi göster</span></summary>' + netReactionHTML(model) + '</details>' : '') +
    '</div>';
  }

  // The first complete model and the cards that differ from the saved one, as readable text.
  function development(state){
    var model = data(state), draft = get(state), first = draft.firstModel;
    if (!model || !first) return null;
    function name(rec, k){
      var v = rec.assignments[k], r = roles.filter(function(x){ return x[0] === v; })[0], a = AMOUNT_SUBS.filter(function(x){ return x[0] === (rec.amounts || {})[k]; })[0];
      return (r ? r[1].replace(/\s*\(.*\)$/, '') : '—') + (v === 'reactant' && a ? ', ' + a[1] : '');
    }
    var changes = model.species.map(function(p){
      var k = p.key || p.kind, was = name(first, k), now = name(draft, k);
      // An amount asked only after the role was corrected is not a change of mind.
      if (first.assignments[k] === draft.assignments[k] && !(first.amounts || {})[k]) return '';
      return was === now ? '' : p.label + ': ' + was + ' → ' + now;
    }).filter(Boolean);
    return { summary: summary(state, first), changes: changes, createdAt: first.createdAt };
  }

  function summary(state, record){
    var model = data(state), draft = record || get(state);
    if (!model) return '';
    return roles.map(function(role){
      var labels = model.species.filter(function(p){
        return draft.assignments[p.key||p.kind] === role[0];
      }).map(function(p){ return p.label; });
      return labels.length ? role[1] + ': ' + labels.join(', ') : '';
    }).filter(Boolean).join(' · ');
  }

  function updateSpeciesFeedback(container, state){
    if (!container) return;
    var model = data(state), draft = get(state);
    if (!model || !model.species) return;
    model.species.forEach(function(p){
      var cards = container.querySelectorAll('[data-species-card="' + esc(p.key||p.kind) + '"]');
      cards.forEach(function(card){
        var userVal = draft.assignments[p.key||p.kind];
        card.classList.remove('is-correct', 'is-incorrect', 'is-pending', 'is-amount-off');
        // A particle on the right zone still waiting for its kind (gas / solid …) is neither right nor wrong yet.
        if (PENDING.indexOf(userVal) >= 0 && zoneOf(userVal) === zoneOf(p.role)) {
          card.classList.add('is-pending');
        } else if (userVal && draft.checked && draft.checked[p.key||p.kind] === choiceOf(draft, p)) {
          var amount = draft.amounts[p.key||p.kind];
          if (userVal === p.role && p.role === 'reactant' && amountAsked(p, model) && amount !== amountTruth(p)) {
            card.classList.add('is-amount-off'); // right box, amount still open: no green mark
          } else if (userVal === p.role) {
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

  /* ----------------- MODAL POPUP (COMPLETION) ----------------- */
  // The balanced-equation dialog is gone: the page checks live and celebrates without a dialog.
  function getModalsHTML(state, draft) {
    var completionModalHTML = '';
    if (state && state.showCompletionModal) {
      completionModalHTML = '<div class="equation-modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="equationCompletionTitle">' +
        '<div class="equation-modal-card is-completion">' +
          '<button type="button" class="equation-modal-close" data-action="dismissCompletionModal" aria-label="Kapat" title="Kapat"><svg class="ikn" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button>' +
          '<div class="equation-modal-badge is-saved" aria-hidden="true">' + window.MebiSVG.icon('check') + '</div>' +
          '<h3 id="equationCompletionTitle" class="equation-modal-title">Denklem Laboratuvar Günlüğüne Kaydedildi</h3>' +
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

    return completionModalHTML;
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
    // Reversible reactions (complex formation, HO₂⁻) show the equilibrium arrow, as the reaction card does.
    var recipe = model && model.model && model.model.recipe;
    var reversible = !!(recipe && recipe.equilibrium);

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
      var inDraft = (eq.reactants || []).concat(eq.products || []).map(function(t){ return t.kind; });
      return list.map(function(p){
        return '<button type="button" class="equation-source-chip' + (inDraft.indexOf(p.kind) >= 0 ? ' is-used' : '') + '" draggable="true" data-action="addEquationTerm" data-side="' + side + '" data-kind="' + esc(p.kind) + '" title="' + (side === 'reactants' ? 'Tepkenlere ekle' : 'Ürünlere ekle') + '">' +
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
      var placeholderLabel = isReactants ? 'Tepken ekle' : 'Ürün ekle';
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
              '<button type="button" class="coeff-arrow coeff-up" data-action="stepEquationCoeff" data-side="' + side + '" data-index="' + idx + '" data-delta="1" aria-label="Katsayıyı artır"><svg class="ikn" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 14.5 6-6 6 6"/></svg></button>' +
              '<button type="button" class="coeff-arrow coeff-down" data-action="stepEquationCoeff" data-side="' + side + '" data-index="' + idx + '" data-delta="-1" aria-label="Katsayıyı azalt"><svg class="ikn" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9.5 6 6 6-6"/></svg></button>' +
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
        '<button type="button" class="equation-add-placeholder is-compact" data-action="quickAddPlaceholder" data-side="' + side + '" title="Yeni ' + (isReactants ? 'tepken' : 'ürün') + ' ekle">' +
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

    var sgn = function(q){ return (q > 0 ? '+' : '') + q; };
    // Status line under the equation: the reason it is not done yet, in the learner's words.
    var statusText = 'Türleri ekle: önce tepkenler, sonra ürünler.';
    if (draft.equationFeedback && draft.equationFeedback.message) {
      statusText = draft.equationFeedback.message;
    } else if (cons.isComplete) {
      var offRows = cons.atomRows.filter(function(row){ return !row.isEqual; }).map(function(row){ return row.element; });
      if (cons.isBalanced) statusText = verdict.message;
      // Job 7 · K: say the difference with the numbers, then ask which coefficient closes it.
      else if (offRows.length) statusText = cons.atomRows.filter(function(row){ return !row.isEqual; }).map(function(row){ return esc(row.element) + ': solda <b>' + row.left + '</b>, sağda <b>' + row.right + '</b>'; }).concat(cons.chargeEqual ? [] : ['Yük: solda <b>' + sgn(cons.chargeRow.left) + '</b>, sağda <b>' + sgn(cons.chargeRow.right) + '</b>']).join(' · ') + '. Hangi türün katsayısı bu farkı kapatır? Saymak için bir etikete dokun.';
      else statusText = 'Yük: solda <b>' + sgn(cons.chargeRow.left) + '</b>, sağda <b>' + sgn(cons.chargeRow.right) + '</b>. Atomlar eşit; iyonların yüklerini ve katsayılarını kontrol et.';
    }
    var isReadyToSave = verdict.ok && !draft.equationFeedback.error;
    // Job 7 · K: a left-over reactant is not written again in the equation.
    var leftover = model ? model.species.filter(function(p){ return p.role === 'reactant' && p.partial && amountAsked(p); }).map(function(p){ return formatFormula(p.label); }) : [];
    var excessNote = leftover.length ? '<p class="eqa-aux eqa-excess-note">' + (leftover.length > 1 ? 'Dengede çözeltide serbest kalan ' : 'Fazla olan ') + esc(leftover.join(' ve ')) + ' denkleme ayrıca yazılmaz: denklem yalnızca harcanan ve oluşan türlerin oranını gösterir.</p>' : '';
    var hasInlineError = !!(draft.error && draft.equationFeedback && draft.equationFeedback.error && draft.equationFeedback.message);

    // Balance strip: one pill per element (left | right), then charge and "shows the selected reaction".
    var focus = draft.eqaFocus && cons.atomRows.some(function(row){ return row.element === draft.eqaFocus; }) ? draft.eqaFocus : '';
    var pills = cons.atomRows.map(function(row){
      var cls = !cons.isComplete ? 'is-pending' : row.isEqual ? 'is-equal' : 'is-unequal';
      return '<button type="button" class="eqa-pill ' + cls + (focus === row.element ? ' is-open' : '') + '" data-eqa-el="' + esc(row.element) + '" aria-pressed="' + (focus === row.element) + '"' +
        ' aria-label="' + esc(row.element) + ' atomu: solda ' + row.left + ', sağda ' + row.right + (row.isEqual ? ', eşit' : ', eşit değil') + '. Atomları saymak için dokun">' +
        '<b>' + esc(row.element) + '</b><em>' + row.left + '</em><i aria-hidden="true">|</i><em>' + row.right + '</em></button>';
    }).join('');
    var chargeCls = !cons.isComplete ? 'is-pending' : cons.chargeRow.isEqual ? 'is-equal' : 'is-unequal';
    var reactionState = !cons.isBalanced ? 'pending' : verdict.reaction ? 'equal' : 'unequal';
    var reactionWord = reactionState === 'pending' ? 'Tepkime: önce atom ve yük' : reactionState === 'equal' ? '✓ Seçilen tepkime' : 'Seçilen tepkimeyi göstermiyor';
    var balanceHTML = cons.atomRows.length
      ? '<div class="eqa-balance equation-conservation-col" aria-label="Atom ve yük korunumu">' + pills +
          '<span class="eqa-sep" aria-hidden="true"></span>' +
          '<span class="eqa-pill is-static ' + chargeCls + '" aria-label="Toplam yük: solda ' + sgn(cons.chargeRow.left) + ', sağda ' + sgn(cons.chargeRow.right) + '"><b>Yük</b><em>' + sgn(cons.chargeRow.left) + '</em><i aria-hidden="true">|</i><em>' + sgn(cons.chargeRow.right) + '</em></span>' +
          '<span class="eqa-pill is-static is-reaction is-reaction-row is-' + reactionState + '" data-reaction-match="' + reactionState + '" title="Denklem seçilen maddelerin tepkimesini gösteriyor mu?">' + reactionWord + '</span>' +
        '</div>'
      : '';

    // Atom count for the focused element: each term's coefficient × atoms per particle, as dots.
    var ATOM_COLORS = {H:'#e2e8f0',O:'#ef4444',N:'#3b82f6',C:'#334155',Cl:'#22c55e',Na:'#a855f7',K:'#ec4899',Ca:'#94a3b8',Mg:'#65a30d',Cu:'#c2410c',Ag:'#9ca3af',Fe:'#ea580c',Zn:'#64748b',S:'#eab308',Ba:'#10b981',Pb:'#475569',I:'#7c3aed',Br:'#b91c1c',Al:'#cbd5e1',Mn:'#db2777',Cr:'#0d9488',Co:'#be185d',Ni:'#16a34a'};
    function countSideHTML(side, terms){
      var total = 0;
      var groups = (terms || []).map(function(term){
        var per = getSpeciesAtoms(term.kind)[focus] || 0, n = Math.max(1, parseInt(term.coeff, 10) || 1);
        if (!per) return '';
        total += per * n;
        var found = model && model.species && model.species.find(function(p){ return p.kind === term.kind; });
        var sym = found ? found.label : ((window.MebiExplanationModel && window.MebiExplanationModel.symbol && window.MebiExplanationModel.symbol(term.kind)) || term.kind);
        var dots = per * n <= 24
          ? Array.apply(null, Array(n)).map(function(){ return '<span class="eqa-mol">' + Array.apply(null, Array(per)).map(function(){ return '<i></i>'; }).join('') + '</span>'; }).join('')
          : '<span class="eqa-many">' + n + ' × ' + per + '</span>';
        return '<span class="eqa-group"><span class="eqa-term">' + (n > 1 ? '<b>' + n + '</b>' : '') + formatFormula(sym) + '</span><span class="eqa-dots">' + dots + '</span></span>';
      }).filter(Boolean);
      return '<div class="eqa-side"><span class="eqa-side-label">' + (side === 'reactants' ? 'Sol' : 'Sağ') + '</span>' + (groups.length ? groups.join('<span class="eqa-plus" aria-hidden="true">+</span>') : '<span class="eqa-none">—</span>') + '<span class="eqa-total">= ' + total + '</span></div>';
    }
    // The learner's equation written out as in a book: plain coefficients (1 left out) and state symbols.
    // Gray while it is not balanced yet, green once it is the balanced equation of the selected reaction.
    function writtenSide(terms){
      return (terms || []).map(function(term){
        var found = model && model.species && model.species.find(function(p){ return p.kind === term.kind; });
        var sym = found ? found.label : ((window.MebiExplanationModel && window.MebiExplanationModel.symbol && window.MebiExplanationModel.symbol(term.kind)) || term.kind);
        var n = Math.max(1, parseInt(term.coeff, 10) || 1);
        return '<span class="eqa-w-term">' + (n > 1 ? '<b class="eqa-w-coeff">' + n + '</b>' : '') + formatFormula(sym) + '<span class="eqa-w-state">' + getSpeciesPhaseTag(found || term.kind, model, state) + '</span></span>';
      }).join('<span class="eqa-w-plus" aria-hidden="true"> + </span>');
    }
    var writtenHTML = (eq.reactants || []).length && (eq.products || []).length
      ? '<div class="eqa-written' + (verdict.ok ? ' is-ok' : '') + '" aria-live="polite">' +
          '<span class="eqa-w-label">' + (verdict.ok ? '✓ Denkleştirilmiş denklem' : cons.isBalanced ? 'Yazdığın denklem' : 'Yazdığın denklem · henüz denk değil') + '</span>' +
          '<span class="eqa-w-eq">' + writtenSide(eq.reactants) + '<span class="eqa-w-arrow" aria-label="' + (reversible ? 'dengede oluşturur' : 'oluşturur') + '"> ' + (reversible ? '⇌' : '→') + ' </span>' + writtenSide(eq.products) + '</span>' +
        '</div>'
      : '';

    var focusRow = focus && cons.atomRows.filter(function(row){ return row.element === focus; })[0];
    var countHTML = focusRow
      ? '<div class="eqa-count" style="--atom:' + (ATOM_COLORS[focus] || '#a78bfa') + '" role="region" aria-label="' + esc(focus) + ' atomlarını say">' +
          '<div class="eqa-count-head"><strong>' + esc(focus) + ' atomlarını say</strong><span>katsayı × tanecikteki atom</span><button type="button" class="eqa-close" data-eqa-el="' + esc(focus) + '" aria-label="Kapat"><svg class="ikn" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button></div>' +
          countSideHTML('reactants', eq.reactants) + countSideHTML('products', eq.products) +
          '<p class="eqa-count-note ' + (focusRow.isEqual ? 'is-equal' : 'is-unequal') + '">' + (focusRow.isEqual ? '✓ İki tarafta da ' + focusRow.left + ' ' + esc(focus) + ' atomu var.' : (focusRow.left < focusRow.right ? 'Solda ' : 'Sağda ') + Math.abs(focusRow.left - focusRow.right) + ' ' + esc(focus) + ' atomu eksik. Hangi türün katsayısı bunu değiştirir?') + '</p>' +
        '</div>'
      : '';

    return '<section class="prediction-card explanation-card model-card is-equation-view eqa" id="modelCard" aria-labelledby="modelTitle">' +
      '<header class="learning-card-header model-unified-header">' +
        '<div class="learning-header-copy">' +
          '<div class="prediction-heading arena-stage-heading">' +
            '<span class="prediction-eyebrow">' + window.MebiSVG.icon('beakerIc') + ' 5. Model</span>' +
            '<h1 id="modelTitle">Kimyasal denklemimi kuruyorum</h1>' +
          '</div>' +
          '<p class="prediction-intro">Türleri önceki modelinden seç, katsayıları ayarla, korunumu gör.</p>' +
        '</div>' +
        '<div class="model-header-tools">' +
          window.MebiObservation.pairHTML(state) +
        '</div>' +
      '</header>' +

      '<div class="prediction-content model-content equation-page-content">' +
        '<section class="eqa-tray" aria-labelledby="equationSourceTitle">' +
          '<p class="eqa-label" id="equationSourceTitle">Önceki modelimden · dokun ya da sürükle</p>' +
          '<div class="eqa-tray-row">' +
            '<div class="eqa-tray-group"><span class="eqa-group-label">Tepkenler</span>' +
            '<div class="equation-source-chips" data-source-group="reactants">' + renderSourceChips(reactantsPool, 'reactants') + '</div></div>' +
            '<div class="eqa-tray-group"><span class="eqa-group-label">Ürünler</span>' +
            '<div class="equation-source-chips" data-source-group="products">' + renderSourceChips(productsPool, 'products') + '</div></div>' +
          '</div>' +
        '</section>' +

        '<div class="equation-draft-container eqa-canvas' + (verdict.ok ? ' is-balanced' : '') + '" id="equationDraftDropzone">' +
          '<div class="equation-draft-row">' +
            '<div class="equation-side is-reactants" data-side="reactants" aria-label="Tepkenler tarafı">' + renderSideTerms('reactants', eq.reactants) + '</div>' +
            (reversible ? '<span class="eqa-arrow is-equilibrium" aria-label="dengede oluşturur" title="Tersinir tepkime: denge oku">⇌</span>' : '<span class="eqa-arrow" aria-label="oluşturur">⟶</span>') +
            '<div class="equation-side is-products" data-side="products" aria-label="Oluşan ürünler tarafı">' + renderSideTerms('products', eq.products) + '</div>' +
          '</div>' +
          writtenHTML +
          balanceHTML +
          countHTML +
          (!hasInlineError ? '<p class="eqa-tip' + (verdict.ok ? ' is-ok' : '') + '">' + (verdict.ok ? '✓ ' + statusText : '<span class="equation-status-text">' + statusText + '</span>') + '</p>' : '') +
          (hasInlineError ? '<div class="equation-action-row"><span class="equation-inline-error"><span aria-hidden="true">!</span><span>' + draft.equationFeedback.message + '</span></span></div>' : '') +
        '</div>' +
        '<p class="eqa-aux">Seyirci: <strong>' + spectatorsStr + '</strong><span aria-hidden="true">·</span>Çözücü: <strong>' + solventsStr + '</strong><span aria-hidden="true">·</span>Değişmeden kalan: <strong>' + remainingsStr + '</strong></p>' +
        excessNote +
        (model && model.equation && model.equation.stepNote ? '<div class="eqa-step-note"><p>' + esc(model.equation.stepNote) + '</p>' + (model.equation.steps && model.equation.steps.length ? '<ol>' + model.equation.steps.map(function(t){ return '<li>' + esc(t) + '</li>'; }).join('') + '</ol>' : '') + '</div>' : '') +
      '</div>' +

      '<footer class="prediction-footer explanation-footer">' +
        '<div id="modelFeedback" class="explanation-feedback">' +
          '<p id="modelStatus" role="status" aria-live="polite">' + (draft.storageError ? 'Bu oturumda korunuyor; tarayıcıya kaydedilemedi.' : '') + '</p>' +
        '</div>' +
        '<div class="prediction-actions">' +
          '<button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-sm" data-action="setModelSubView" data-arg="relationships">← Tanecik modelime dön</button>' +
          (isReadyToSave
            ? '<button type="button" class="mebi-btn mebi-btn-primary mebi-btn-sm is-ready-to-collect" data-action="saveEquation">Denklemi Laboratuvar Günlüğüne Kaydet</button>'
            : '<button type="button" class="mebi-btn mebi-btn-primary mebi-btn-sm" data-action="checkEquation" disabled aria-disabled="true" title="Önce denkleminizi kurup atom ve yük korunumunu sağlayın">Denklemi Laboratuvar Günlüğüne Kaydet</button>') +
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

    var toEquationBtn = '<button type="button" data-action="setModelSubView" data-arg="equation" class="mebi-btn mebi-btn-secondary mebi-btn-sm">Denklemimi Kur →</button>';

    return '<section class="prediction-card explanation-card model-card" id="modelCard" aria-labelledby="modelTitle">' +
      '<header class="learning-card-header model-unified-header">' +
        '<div class="learning-header-copy">' +
          '<div class="prediction-heading arena-stage-heading">' +
            '<span class="prediction-eyebrow">' + window.MebiSVG.icon('beakerIc') + ' 5. Model</span>' +
            '<h1 id="modelTitle">Tanecikleri ilişkilendiriyorum</h1>' +
          '</div>' +
          '<p class="prediction-intro">Her tanecik türünün süreçteki rolünü belirle. Modelini kontrol et.</p>' +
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
        var amt = t.closest('[data-mra-amount]');
        if (amt) { var ap = amt.dataset.mraAmount.split('|'); draft.selected = null; draft.amounts[ap[0]] = ap[1]; draft.message = ''; draft.error = false; persist(state); refreshBoard('[data-mra-amount="' + amt.dataset.mraAmount + '"]'); return; }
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

    // Balance pills open (or close) the atom count for that element.
    host.querySelectorAll('[data-eqa-el]').forEach(function(btn){
      btn.addEventListener('click', function(){
        var el = btn.dataset.eqaEl;
        draft.eqaFocus = draft.eqaFocus === el ? '' : el;
        if (window.TepkimeArenasi && window.TepkimeArenasi.render) window.TepkimeArenasi.render(false);
        var again = document.querySelector('#modelCard .eqa-pill[data-eqa-el="' + el + '"]');
        if (again) again.focus({preventScroll:true});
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

    status(state);
  }

  // Plain-text equation for the collection ("Ag⁺(suda) + Cl⁻(suda) → AgCl(k)"). With a state the
  // species labels and phases come from the live model; without one (old entries) only the symbols.
  function equationText(state, equation){
    var model = state ? data(state) : null;
    equation = equation || (state ? get(state).equationDraft : null);
    if (!equation || !(equation.reactants || []).length || !(equation.products || []).length) return '';
    function side(terms){
      return terms.map(function(term){
        var found = model && model.species && model.species.find(function(p){ return p.kind === term.kind; });
        var sym = found ? found.label : ((window.MebiExplanationModel && window.MebiExplanationModel.symbol && window.MebiExplanationModel.symbol(term.kind)) || term.kind);
        var phase = model ? getSpeciesPhaseTag(found || term.kind, model, state) : '';
        return (term.coeff > 1 ? term.coeff : '') + formatFormula(sym) + phase;
      }).join(' + ');
    }
    // The arrow of the equation page (⇌ for reversible reactions) is kept in the record.
    var recipe = model && model.model && model.model.recipe;
    return side(equation.reactants) + (recipe && recipe.equilibrium ? ' ⇌ ' : ' → ') + side(equation.products);
  }

  window.MebiModel = {
    equationText: equationText,
    canEnter: canEnter,
    get: get,
    render: render,
    wire: wire,
    check: check,
    updateSpeciesFeedback: updateSpeciesFeedback,
    save: save,
    persist: persist,
    summary: summary,
    development: development,
    validate: validate,
    assign: assign,
    setSubView: setSubView,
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
    sourceParticles: sourceParticles,
    productParticles: productParticles,
    setAmount: setAmount,
    amountTruth: amountTruth,
    amountAsked: amountAsked,
    amountInfo: amountInfo,
    data: data
  };
})(window);
