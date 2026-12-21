/* Nonreacting teaching scenarios: evidence -> inventory matching / dissolution.
 * Deliberately separate from chemical equation construction and its success rules.
 */
(function(window) {
  'use strict';
  var KEY = 'tepkime_arenasi_nonreaction_v1';
  var MAX_COUNT = 999;
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function(c) { return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function icon(name) { return window.MebiSVG ? window.MebiSVG.icon(name) : ''; }
  function label(kind) { return window.MebiExplanationModel.symbol(kind); }
  function phase(p, kind) { return p === 'solid' && !(kind && window.MebiExplanationModel && window.MebiExplanationModel.CHARGES[kind]) ? 'k' : p === 'gas' ? 'g' : p === 'liquid' ? 's' : 'suda'; }
  function charge(kind) { return window.MebiExplanationModel.CHARGES[kind] || 0; }
  function termKey(t) { return t.kind + ':' + t.phase; }
  function count(items) {
    var map = {};
    items.filter(function(p) { return !p.solvent; }).forEach(function(p) {
      var key = termKey(p);
      if (!map[key]) map[key] = {kind:p.kind, phase:p.phase, count:0};
      map[key].count++;
    });
    return Object.keys(map).sort().map(function(key) { return map[key]; });
  }
  function scenario(state) {
    var rx = window.MebiData.getReaction(state.selectedSlot1, state.selectedSlot2);
    // Never infer this branch from observation answers or an empty product list.
    if (!rx || rx.typeCategory !== 'none' || !window.MebiExplanationModel) return null;
    var data = window.MebiExplanationModel.build(state), model = data.model;
    if (!model || model.recipe || model.events.length) return null;
    var before = count(model.initial), after = count(model.dissolved);
    // Use the smallest common representative packet on both sides, rather than
    // making the learner copy the 3D renderer's arbitrary sampling multiplicity.
    function gcd(a,b) { return b ? gcd(b,a%b) : a; }
    var divisor=before.concat(after).reduce(function(n,t){return gcd(n,t.count);},0)||1;
    before.concat(after).forEach(function(t){t.count/=divisor;});
    var mode = model.dissolved.some(function(p) { return p.dissolving; }) ? 'dissolution' : !model.wet ? 'dry' : 'mixture';
    if (mode === 'dry') {
      before.forEach(function(t) { t.count = 1; });
      after.forEach(function(t) { t.count = 1; });
    }
    var ionic = mode === 'mixture' && after.length > 0 && after.every(function(t) { return t.phase === 'aqueous' && charge(t.kind) !== 0; });
    return {mode:mode, ionic:ionic, wet:model.wet, before:before, after:after, model:model};
  }
  // Rows of the species table: every starting species, then the ones that only appear after mixing.
  // The learner sets a count for each one, so before-only species (an undissolved solid) are a real choice.
  function species(s) {
    var list = [];
    s.before.concat(s.after).forEach(function(t) { if (!list.some(function(u) { return termKey(u) === termKey(t); })) list.push({kind:t.kind, phase:t.phase}); });
    return list;
  }
  function get(state) {
    var id = state.observation && state.observation.record && state.observation.record.id;
    var pair = [state.selectedSlot1, state.selectedSlot2].join('|');
    if (!state.nonReaction || state.nonReaction.observationId !== id || state.nonReaction.pair !== pair) {
      var saved;
      try { saved = JSON.parse(localStorage.getItem(KEY) || '{}')[id]; } catch(e) {}
      var d = {version:1, observationId:id, pair:pair, view:'compare', terms:[], decision:'', reason:'', interpretation:'', pairs:[], checked:false, saved:false, message:'', error:false, revisions:[]};
      var s = scenario(state);
      if (saved && saved.version === 1 && saved.pair === pair && s) {
        ['decision','reason','interpretation'].forEach(function(k) { if (typeof saved[k] === 'string') d[k] = saved[k].slice(0, 2000); });
        if (Array.isArray(saved.terms)) saved.terms.forEach(function(t) {
          if (species(s).some(function(a) { return termKey(a) === termKey(t); }) && !d.terms.some(function(a) { return termKey(a) === termKey(t); })) {
            d.terms.push({kind:t.kind, phase:t.phase, count:Math.max(1,Math.min(MAX_COUNT,parseInt(t.count,10)||1))});
          }
        });
        if (Array.isArray(saved.pairs)) d.pairs = saved.pairs.filter(function(k) { return s.before.some(function(t) { return termKey(t) === k; }); });
        if (saved.view === 'cancel' && s.ionic) d.view = 'cancel';
        if (Array.isArray(saved.revisions)) d.revisions = saved.revisions;
        d.saved = !!saved.saved;
        if(!sameInventory(s.after,d.terms)){d.saved=false;d.view='compare';d.pairs=[];}
      }
      state.nonReaction = d;
    }
    return state.nonReaction;
  }
  function persist(state) {
    var d = get(state);
    try {
      var all = JSON.parse(localStorage.getItem(KEY) || '{}');
      if (!all || typeof all !== 'object' || Array.isArray(all)) all = {};
      all[d.observationId] = {version:1, observationId:d.observationId, pair:d.pair, view:d.view, terms:d.terms, decision:d.decision, reason:d.reason, interpretation:d.interpretation, pairs:d.pairs, saved:d.saved, revisions:d.revisions};
      localStorage.setItem(KEY,JSON.stringify(all)); d.storageError = false;
    } catch(e) { d.storageError = true; }
    return !d.storageError;
  }
  function totals(terms) {
    var atoms = {}, totalCharge = 0;
    terms.forEach(function(t) {
      window.MebiExplanationModel.template(t.kind).atoms.forEach(function(a) { atoms[a.element] = (atoms[a.element] || 0) + t.count; });
      totalCharge += charge(t.kind) * t.count;
    });
    return {atoms:atoms, charge:totalCharge};
  }
  function sameInventory(a, b) {
    return a.length === b.length && a.every(function(t) { return b.some(function(u) { return termKey(t) === termKey(u) && t.count === u.count; }); });
  }
  function validate(state) {
    var s = scenario(state), d = get(state);
    if (!s) return {ready:false, inventory:false, atoms:false, charge:false};
    var a = totals(s.before), b = totals(d.terms), elements = Object.keys(a.atoms).concat(Object.keys(b.atoms)).filter(function(k,i,list) { return list.indexOf(k) === i; }).sort();
    var atoms = elements.length > 0 && elements.every(function(k) { return (a.atoms[k] || 0) === (b.atoms[k] || 0); });
    var expectedInterpretation = s.mode === 'dissolution' ? 'dissolved' : s.mode === 'dry' ? 'dry' : s.after.some(function(t) { return t.phase === 'solid'; }) ? 'dispersed' : 'mixed';
    var inventory = sameInventory(s.after, d.terms);
    var allPairs = s.ionic && d.pairs.length === s.before.length && s.before.every(function(t) { return d.pairs.indexOf(termKey(t)) >= 0; });
    var reasonComplete = d.view === 'cancel' || d.reason.trim().length > 0;
    return {ready:true, inventory:inventory, atoms:atoms, charge:a.charge === b.charge, before:a, after:b, elements:elements,
      interpretation:d.interpretation === expectedInterpretation, expectedInterpretation:expectedInterpretation, decision:d.decision === 'no', reason:reasonComplete,
      allPairs:allPairs, valid:inventory && atoms && a.charge === b.charge && d.decision === 'no' && reasonComplete && d.interpretation === expectedInterpretation && (d.view !== 'cancel' || allPairs)};
  }
  function invalidate(d) { d.checked=false; d.saved=false; d.message=''; d.error=false; d.pairs=[]; }
  function check(state) {
    var d=get(state), v=validate(state);
    d.checked=true;
    d.error=!v.valid;
    d.message=!v.ready ? 'Tanecik modeli hazırlanıyor…' : !v.inventory ? 'Türleri, fiziksel hâllerini ve temsili sayılarını yeniden karşılaştır. Atom ve yük eşitliği tek başına eşleştirmeyi tamamlamaz.' : !v.interpretation ? 'Karışmadaki fiziksel değişimi yeniden yorumla.' : !d.decision ? 'Yeni ürün oluşumuna ilişkin kararını seç.' : !v.decision ? 'Bu öğretim modelinde yeni kimyasal ürün gösterilmiyor. Önce–sonra türlerini inceleyip kararını yeniden değerlendir.' : !v.reason ? 'Sonucunu gözlemin ve tanecik modelinle ilişkilendirerek gerekçelendir.' : d.view==='cancel'&&!v.allPairs ? 'Aynı tür ve miktardaki iyon çiftlerinin tamamını eşleştir.' : 'Türler, atomlar ve toplam yük korunuyor. Gerekçeli sonucunu kaydedebilirsin.';
    persist(state);
    return v.valid;
  }
  function save(state) {
    if (!window.MebiModel.canEnter(state) || !check(state)) return false;
    var d=get(state), s=scenario(state), explanation=window.MebiExplanation.get(state);
    var record={mode:s.mode, before:clone(s.before), after:clone(d.terms), decision:d.decision, reason:d.reason, interpretation:d.interpretation,
      cancelled:d.view==='cancel', pairs:d.pairs.slice(), explanationRevision:explanation.revisions.length, createdAt:new Date().toISOString()};
    d.revisions.push(record); d.saved=true;
    if (!persist(state)) { d.saved=false; d.error=true; d.message='Sonucun bu oturumda korunuyor; tarayıcıya kaydedilemedi. Yeniden kaydetmeyi dene.'; return false; }
    d.message='Modelin ve tepkimesiz sonucunun gerekçesi laboratuvar günlüğüne kaydedildi.';
    return record;
  }
  function action(state, type, value) {
    var s=scenario(state), d=get(state);
    if (!s || !window.MebiModel.canEnter(state) || state.screen !== 'model') return false;
    // Counts live in the species table: 0 means "not in my draft", so setting 0 removes the term.
    function setCount(key, n) {
      var t=species(s).find(function(u) { return termKey(u)===key; });
      if (!t) return false;
      invalidate(d);
      n=Math.max(0,Math.min(MAX_COUNT,n));
      var old=d.terms.find(function(u) { return termKey(u)===key; });
      if(!n) d.terms=d.terms.filter(function(u){return termKey(u)!==key;});
      else if(old) old.count=n;
      else d.terms.push({kind:t.kind,phase:t.phase,count:n});
      return true;
    }
    function current(key) { var t=d.terms.find(function(u){return termKey(u)===key;}); return t?t.count:0; }
    if (type==='add') {
      if (!setCount(value, current(value)+1)) return false;
    } else if(type==='count') {
      var split=String(value).split('|'), n=parseInt(split[1],10);
      if (!setCount(split[0], isNaN(n)?0:n)) return false;
    } else if(type==='step') {
      var parts=String(value).split('|');
      if (!setCount(parts[0], current(parts[0])+(parseInt(parts[1],10)||0))) return false;
    } else if(type==='remove') { invalidate(d);d.terms=d.terms.filter(function(t){return termKey(t)!==value;}); }
    else if(type==='clear') { invalidate(d);d.terms=[]; }
    else if(type==='decision') { if(['yes','no','unsure'].indexOf(value)<0)return false;invalidate(d);d.decision=value;if(s.mode==='mixture'&&s.after.every(function(t){return t.phase==='aqueous';}))d.interpretation='mixed'; }
    else if(type==='interpret') { if(['dissolved','precipitate','dispersed','dry','mixed'].indexOf(value)<0)return false;invalidate(d);d.interpretation=value;d.decision=value==='precipitate'?'yes':'no'; }
    else if(type==='reason') { d.saved=false;d.checked=false;d.reason=String(value).slice(0,2000);d.message='';d.error=false; }
    else if(type==='check') return check(state);
    else if(type==='cancelView') {
      if(!s.ionic || !validate(state).inventory){d.error=true;d.message='Önce türleri ve temsili sayılarını eşleştir.';persist(state);return false;}
      d.view='cancel';d.saved=false;d.checked=false;d.message='';d.error=false;
    } else if(type==='compareView') {d.view='compare';d.saved=false;d.checked=false;d.message='';d.error=false;}
    else if(type==='pair') {
      if(!s.ionic || !validate(state).inventory || !s.before.some(function(t){return termKey(t)===value;}))return false;
      d.saved=false;d.checked=false;d.message='';d.error=false;
      if(d.pairs.indexOf(value)>=0)d.pairs=d.pairs.filter(function(k){return k!==value;});else d.pairs.push(value);
    } else if(type==='resetPairs') {d.pairs=[];d.saved=false;d.checked=false;d.message='';d.error=false;}
    else return false;
    persist(state);return true;
  }
  function number(n) {return n>0?'+'+n:String(n);}
  function formula(t) {return '<strong>'+esc(label(t.kind))+'</strong><small>('+phase(t.phase,t.kind)+')</small>';}
  function compactLabel(text,short) {return '<span class="nr-button-full">'+text+'</span><span class="nr-button-short">'+short+'</span>';}
  function button(text, type, value, primary, disabled) {
    var short={clear:'Temizle',check:'Kontrol et',cancelView:'Net değişim',compareView:'← Geri dön'}[type];
    return '<button type="button" class="mebi-btn '+(primary?'mebi-btn-primary':'mebi-btn-secondary')+' mebi-btn-sm" data-nr-action="'+type+'" data-nr-value="'+esc(value||'')+'"'+(disabled?' disabled':'')+'>'+(short?compactLabel(text,short):text)+'</button>';
  }
  function header(state, stage, title, subtitle) {
    return '<header class="learning-card-header"><div class="learning-header-copy"><div class="prediction-heading arena-stage-heading"><span class="prediction-eyebrow">'+icon('beakerIc')+' '+stage+'</span><h1 id="'+(stage.indexOf('4.')===0?'explanationTitle':'modelTitle')+'">'+title+'</h1></div><p class="prediction-intro">'+subtitle+'</p></div>'+window.MebiObservation.pairHTML(state)+'</header>';
  }
  function feedback(state) {
    var d=get(state), message=d.storageError?'Bu oturumda korunuyor; tarayıcıya kaydedilemedi.':d.message;
    return '<p class="nr-feedback'+(d.error?' is-error':'')+'" id="nrFeedback" role="'+(d.error?'alert':'status')+'" aria-live="polite">'+esc(message)+'</p>';
  }
  function noticeHTML(state) {
    var d=get(state), notice=d.notice;
    if (!notice) return '';
    var success=notice.type==='success';
    return '<dialog id="nrNotice" class="nr-notice" role="'+(success?'dialog':'alertdialog')+'" aria-labelledby="nrNoticeTitle" aria-describedby="nrNoticeMessage">'+
      '<header class="nr-notice-heading"><span class="nr-notice-icon" aria-hidden="true">'+icon(success?'check':'info')+'</span><h2 id="nrNoticeTitle">'+(success?'Sonucun kaydedildi':'Modelini ve sonucunu gözden geçir')+'</h2></header>'+
      '<div class="nr-notice-body">'+
      '<p id="nrNoticeMessage">'+esc(notice.message)+'</p>'+
      (notice.errors&&notice.errors.length?'<ul>'+notice.errors.map(function(e){return '<li>'+esc(e)+'</li>';}).join('')+'</ul>':'')+
      '</div>'+
      '<div class="nr-notice-actions">'+(success?
        '<button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-sm" data-action="startNewExperiment">Yeni bir Deney Yap</button><button type="button" class="mebi-btn mebi-btn-primary mebi-btn-sm" data-action="viewCollectionFromCompletion">Laboratuvar Günlüğünü Görüntüle</button>':
        '<button type="button" class="mebi-btn mebi-btn-primary mebi-btn-sm" data-action="dismissNonReactionNotice" autofocus>Tamam</button>')+'</div></dialog>';
  }
  function showSaveNotice(state, saved) {
    var d=get(state), s=scenario(state), v=validate(state), errors=[];
    if (!saved && !d.storageError) {
      s.after.forEach(function(t){
        var found=d.terms.find(function(u){return termKey(u)===termKey(t);});
        if(!found) errors.push(label(t.kind)+' ('+phase(t.phase,t.kind)+') karışım sonrası taslağında eksik. Temsili sayısı '+t.count+' olmalı.');
        else if(found.count!==t.count) errors.push(label(t.kind)+' ('+phase(t.phase,t.kind)+') temsili sayısı '+found.count+'; başlangıçla eşleşmesi için '+t.count+' olmalı.');
      });
      d.terms.forEach(function(t){if(!s.after.some(function(u){return termKey(u)===termKey(t);}))errors.push(label(t.kind)+' ('+phase(t.phase,t.kind)+') bu karışımın son durumuyla eşleşmiyor. Türü ve fiziksel hâlini kontrol et.');});
      if(!v.interpretation)errors.push('Karışmayı yorumlama seçimini başlangıç ve son durumdaki türlere göre yeniden değerlendir.');
      if(!v.decision)errors.push(d.decision?'Bu koşullarda belirgin yeni ürün oluşumu gözlenmiyor. Kararını gözlemine göre yeniden değerlendir.':'Belirgin yeni ürün oluşumuna ilişkin kararını seç.');
      if(!v.reason)errors.push('Gerekçe alanı boş. Gözlemini tanecik modeliyle ilişkilendirerek sonucunu açıkla.');
      if(d.view==='cancel'&&!v.allPairs)errors.push('Önce ve sonra aynı tür ve miktarda bulunan iyon çiftlerinin tamamını eşleştir.');
    }
    d.notice={type:saved?'success':'error', message:saved?'Modelin ve tepkimesiz sonucunun gerekçesi laboratuvar günlüğüne kaydedildi.':d.storageError?'Sonucun tarayıcıya kaydedilemedi. Yeniden kaydetmeyi dene.':'Kaydetmeden önce aşağıdaki eksik veya hataları düzelt.',errors:errors};
  }
  // Slim atom and charge list: one line per element, a mark when the draft differs, and a one-line summary.
  // The marks only compare totals; they never say which species is right.
  function ledger(state, s, d) {
    var v=validate(state), empty=!d.terms.length, off=[];
    function line(name, left, right, same, text) {
      if(!same&&!empty)off.push(name);
      var mark=empty?'':same?'✓':right<left?'↓':'↑';
      return '<li class="nrt-ledger-row'+(empty?'':same?' is-same':' is-off')+'"><b>'+esc(name)+'</b><span class="nrt-ledger-before">'+text(left)+'</span><em>'+(empty?'—':text(right)+' <span aria-hidden="true">'+mark+'</span>')+'<span class="sr-only">'+(empty?' · taslak boş':same?' · eşit':' · eşit değil')+'</span></em></li>';
    }
    var rows=v.elements.map(function(el){var l=v.before.atoms[el]||0,r=v.after.atoms[el]||0;return line(el,l,r,l===r,String);}).join('')+line('Yük',v.before.charge,v.after.charge,v.charge,number);
    var summary=empty?'Sayaçları doldur':off.length?off.join(', ')+' tutmuyor':'Atomlar ve yük korunuyor ✓';
    return '<aside class="nr-ledger nrt-ledger" aria-labelledby="nrtLedgerTitle"><h2 id="nrtLedgerTitle" class="nrt-label">Atom ve yük</h2><div class="nrt-ledger-head" aria-hidden="true"><span></span><span>Önce</span><span>Taslak</span></div><ul>'+rows+'</ul><p class="nrt-ledger-sum'+(empty?' is-idle':off.length?' is-off':' is-same')+'" role="status">'+summary+'</p></aside>';
  }
  // A descriptive mark per row (same as before / not in draft / new after mixing / different); never a grade.
  function rowStatus(before, now) {
    var st=!now?['idle','•','Taslakta yok']:!before?['new','+','Önce yoktu']:before===now?['same','✓','Önceyle aynı']:['diff','≠','Önceyle farklı'];
    return '<span class="nrt-status is-'+st[0]+'" title="'+st[2]+'"><span aria-hidden="true">'+st[1]+'</span><span class="sr-only">'+st[2]+'</span></span>';
  }
  // Pool, starting inventory and draft in one table: rows only grow downwards, so more species or
  // two-digit counts never push anything sideways.
  function speciesTableHTML(s, d) {
    var rows=species(s).map(function(t) {
      var key=termKey(t), b=s.before.find(function(u){return termKey(u)===key;}), now=(d.terms.find(function(u){return termKey(u)===key;})||{}).count||0, name=esc(label(t.kind));
      return '<tr data-nrt-row="'+esc(key)+'"><th scope="row"><span class="nr-formula">'+formula(t)+'</span></th><td class="nrt-before">'+(b?b.count:'<span aria-label="yok">—</span>')+'</td><td class="nrt-arrow" aria-hidden="true">→</td>'+
        '<td><span class="nrt-stepper'+(now?'':' is-zero')+'"><button type="button" class="nrt-step" data-nr-action="step" data-nr-value="'+esc(key)+'|-1" aria-label="'+name+' bir azalt"'+(now?'':' disabled')+'>−</button>'+
        '<input type="number" inputmode="numeric" min="0" max="'+MAX_COUNT+'" value="'+now+'" data-nr-count="'+esc(key)+'" aria-label="'+name+' karışım sonrası temsili sayısı">'+
        '<button type="button" class="nrt-step" data-nr-action="step" data-nr-value="'+esc(key)+'|1" aria-label="'+name+' bir artır">+</button></span></td>'+
        '<td class="nrt-status-cell">'+rowStatus(b?b.count:0,now)+'</td></tr>';
    }).join('');
    return '<section class="nrt-species" aria-labelledby="nrtSpeciesTitle"><h2 id="nrtSpeciesTitle" class="nrt-label">Türler · temsili tanecik sayıları</h2><table class="nrt-table"><thead><tr><th scope="col">Tür</th><th scope="col">Önce</th><th aria-hidden="true"></th><th scope="col">Sonra · taslağım</th><th scope="col"><span class="sr-only">Durum</span></th></tr></thead><tbody>'+rows+'</tbody></table></section>';
  }
  function interpretationHTML(s,d) {
    var choices=s.mode==='dissolution' ? [['dissolved','Başlangıçtaki katı çözündü.'],['precipitate','Yeni bir katı çökelti oluştu.'],['dispersed','Katı yalnızca dağıldı; çözünmedi.']] : s.mode==='dry' ? [['dry','Katılar kimliklerini koruyarak karıştı.'],['dissolved','Katılar suda çözündü.'],['precipitate','Yeni bir katı çökelti oluştu.']] : s.after.some(function(t){return t.phase==='solid';}) ? [['dispersed','Başlangıçtaki katı karışımda kaldı / dağıldı.'],['precipitate','Yeni bir katı çökelti oluştu.'],['dissolved','Başlangıçtaki katı tamamen çözündü.']] : [['mixed','Başlangıçtaki çözünmüş türler karıştı.'],['precipitate','Yeni bir katı çökelti oluştu.']];
    return '<fieldset class="nr-radio-group"><legend>'+ (s.mode==='dissolution'?'Katıdaki değişimi nasıl yorumluyorum?':'Karışmayı nasıl yorumluyorum?')+'</legend>'+choices.map(function(c){return '<label><input type="radio" name="nrInterpretation" data-nr-choice="interpret" value="'+c[0]+'"'+(d.interpretation===c[0]?' checked':'')+'><span>'+c[1]+'</span></label>';}).join('')+'</fieldset>';
  }
  function decisionHTML(d) {
    return '<fieldset class="nr-radio-group nr-inline"><legend>Bu koşullarda belirgin bir yeni ürün oluşumu gözlendi mi?</legend>'+[['no','Hayır'],['yes','Evet'],['unsure','Henüz karar veremedim']].map(function(c){return '<label><input type="radio" name="nrDecision" data-nr-choice="decision" value="'+c[0]+'"'+(d.decision===c[0]?' checked':'')+'><span>'+c[1]+'</span></label>';}).join('')+'</fieldset>';
  }
  function reasonHTML(d) {return '<label class="nr-reason" for="nrReason">Gerekçem<textarea id="nrReason" maxlength="2000" rows="2" placeholder="Gözleminle tanecik modelini ilişkilendirerek sonucunu açıkla.">'+esc(d.reason)+'</textarea></label>';}
  function auxiliary(s) {
    return '<div class="nr-aux">Çözücü <strong>'+(s.wet?'H₂O':'Yok · kuru karışım')+'</strong><span aria-hidden="true">·</span>Katalizör <strong>—</strong></div>';
  }
  // Net change: one row per ion (before ↔ after) with a toggle; matched rows are struck through in purple,
  // the same move as cancelling spectator ions in a textbook ionic equation.
  function cancelHTML(s,d) {
    var done=validateFrom(s,d)&&sameInventory(s.after,d.terms);
    function side(t){return '<span class="nrt-net-side"><b>'+t.count+'</b><span class="nr-formula">'+formula(t)+'</span></span>';}
    function eq(list){return list.map(function(t){return '<span class="'+(d.pairs.indexOf(termKey(t))>=0?'is-struck':'')+'">'+t.count+'&thinsp;'+esc(label(t.kind))+'</span>';}).join(' + ');}
    var after=s.before.map(function(t){return d.terms.find(function(u){return termKey(u)===termKey(t);})||t;});
    var rows=s.before.map(function(t,i){
      var paired=d.pairs.indexOf(termKey(t))>=0, name=esc(label(t.kind));
      return '<li class="nrt-net-row'+(paired?' is-paired':'')+'">'+side(t)+'<span class="nrt-net-eq" aria-hidden="true">'+(paired?'=':'↔')+'</span>'+side(after[i])+
        '<button type="button" class="nr-pair nrt-net-toggle'+(paired?' is-paired':'')+'" data-nr-action="pair" data-nr-value="'+esc(termKey(t))+'" aria-pressed="'+paired+'" aria-label="'+name+' iyon çiftini '+(paired?'geri al':'eşleştir')+'">'+(paired?'✓ Eşleşti':'Eşleştir')+'</button></li>';
    }).join('');
    return '<div class="nr-work nrt-net"><div class="nrt-net-head" aria-hidden="true"><span>Karıştırmadan önce</span><span></span><span>Karıştırdıktan sonra</span><span></span></div><ul class="nrt-net-rows">'+rows+'</ul>'+
      '<section class="nr-result nrt-net-result'+(done?' is-done':'')+'" aria-live="polite"><div><h3 class="nrt-label">Net değişim</h3><p><strong>'+(done?'Tüm iyonlar aynı kaldı (seyirci).':'Eşleştirdiğin iyonlar net gösterimden çıkarılır.')+'</strong>'+(done?' <small>Bu koşullarda net iyon denklemi yazılmaz.</small>':'')+'</p>'+
      '<p class="nrt-eqline">'+eq(s.before)+' <span aria-hidden="true">→</span> '+eq(after)+'</p></div><span class="nrt-net-progress">'+d.pairs.length+' / '+s.before.length+' çift</span></section>'+
      '<div class="nrt-net-tools">'+button('Eşleştirmeyi geri al','resetPairs',null,false,!d.pairs.length)+auxiliary(s)+'</div></div>';
  }
  function noVisibleChangeReaction(state) {
    return state.activeReaction&&state.activeReaction.typeCategory==='none'?state.activeReaction:window.MebiData.getReaction(state.selectedSlot1,state.selectedSlot2);
  }
  // Teacher review: the standard result sentence, always visible (no visible sign is not proof of no change).
  function resultNoteHTML(state) {
    var rx=noVisibleChangeReaction(state);
    var text=rx&&rx.resultNote||'Bu koşullarda ve gözlem süresinde belirgin kimyasal değişim göstergesi saptanmadı. Bu sonuç tepkimenin hiç gerçekleşmediğini kanıtlamaz.';
    return '<div class="nr-result-note" role="note">'+icon('info')+'<p><strong>Bu deneyin sonucu</strong>'+esc(text)+'</p></div>';
  }
  // Pair-specific condition note (a condition-dependent equilibrium or slow change), folded by default.
  function conditionHTML(state) {
    var rx=noVisibleChangeReaction(state);
    var note=rx&&rx.conditionNote, possible=rx&&rx.possibleEq;
    if(!note&&!possible)return '';
    // A possible-but-unobserved equation gets its own labelled line, kept apart from what was seen.
    var possibleHTML=possible?'<p class="nr-possible"><span class="nr-possible-label">Olası dönüşüm <span class="nr-possible-badge">koşula bağlı · gözlenmedi</span></span><span class="nr-possible-eq">'+esc(possible)+'</span></p>':'';
    return '<details class="nr-condition-note nrt-note"><summary>'+icon('info')+'<strong>Bu çift için not</strong></summary>'+(note?'<p>'+esc(note)+(possible?'':' Bu temsili modelde bu küçük değişim ayrıca gösterilmez.')+'</p>':'')+possibleHTML+'</details>';
  }
  function validateFrom(s,d){return d.pairs.length===s.before.length&&s.before.every(function(t){return d.pairs.indexOf(termKey(t))>=0;});}
  function renderModel(state) {
    var s=scenario(state), d=get(state), cancelling=s.ionic&&d.view==='cancel';
    var title=cancelling?'Net bir değişim kaldı mı?':s.mode==='dissolution'?'Katı çözüldü mü, yeni ürün mü oluştu?':s.mode==='dry'?'Kuru karışımda neler aynı kaldı?':'Karışımda hangi türler aynı kaldı?';
    var subtitle=cancelling?'Önce ve sonra aynı tür ve miktarda bulunan iyonları eşleştir.':s.mode==='dissolution'?'Her türün karışım sonrası sayısını yaz; çözünen katı yerine hangi taneciklerin geldiğine bak.':'Her türün karıştırmadan önceki ve sonraki sayısını yaz; atomlar korunuyor mu bak.';
    var question=s.mode==='mixture'&&s.after.every(function(t){return t.phase==='aqueous';})?decisionHTML(d):interpretationHTML(s,d);
    var workspace=cancelling?cancelHTML(s,d).replace(/<\/div>$/,resultNoteHTML(state)+conditionHTML(state)+'</div>'):
      '<div class="nr-work nrt-work">'+speciesTableHTML(s,d)+question+reasonHTML(d)+resultNoteHTML(state)+'<div class="nrt-foot-row">'+conditionHTML(state)+auxiliary(s)+'</div></div>';
    var v=validate(state);
    return '<section class="prediction-card explanation-card model-card nr-card nrt-card" id="modelCard" data-nr-root data-nr-mode="'+s.mode+'" data-nr-view="'+(cancelling?'cancel':'compare')+'" aria-labelledby="modelTitle">'+header(state,'5. Model',title,subtitle)+'<div class="prediction-content model-content nr-body">'+'<div class="nr-middle'+(cancelling?' is-net':'')+'">'+workspace+(cancelling?'':ledger(state,s,d))+'</div></div><footer class="prediction-footer explanation-footer nr-footer"><div class="prediction-actions">'+(cancelling?button('← Eşleştirmeme dön','compareView'):'<button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-sm" data-action="backToExplanation">← Açıklamama dön</button>')+(s.ionic&&!cancelling?button('Net değişimi incele →','cancelView',null,false,!v.inventory):'')+'<button type="button" class="mebi-btn mebi-btn-primary mebi-btn-sm" data-action="saveNonReaction">'+compactLabel('Modelimi ve sonucumu kaydet','Kaydet')+'</button></div></footer></section>'+noticeHTML(state);
  }
  // The student's own observation record as four small glyphs (✓ ✕ ? / ↑ ↓ ≈ ?) inside the
  // "Gözlem Kaydım" tool: a glance while writing; the tool itself opens the full record.
  function recordSummaryHTML(record) {
    var O=window.MebiObservation, rows=O && O.answerSummary ? O.answerSummary(record) : [];
    if(!rows.length)return '';
    var text=rows.map(function(r){return r.short+': '+r.answer;}).join(' · ');
    return '<span class="nrx-record-sum" title="'+esc(text)+'">'+rows.map(function(r){
      return '<span class="nrx-glyph" data-v="'+r.value+'">'+r.glyph+'</span>';
    }).join('')+'</span>';
  }
  function recordSummaryText(record) {
    var O=window.MebiObservation, rows=O && O.answerSummary ? O.answerSummary(record) : [];
    return rows.map(function(r){return r.short+' '+r.answer.toLocaleLowerCase('tr-TR');}).join(', ');
  }
  // Coloured evidence tools (observation · experiment · particle model): tiles on desktop, one bar on small screens.
  function evidenceToolsHTML(record) {
    var summary=recordSummaryText(record);
    var tools=[['obs','openPredictionDialog','','note','Gözlem Kaydım','Gözlem Kaydım','Not ve işaretlerin'],
      ['lab','reviewExplanationExperiment','','eye','Deneyi Tekrar Gözle','Deneyi Tekrar Gözle','Beherlere geri dön'],
      ['mod','openParticleInspection','before','cube','Üç Boyutlu (3B) Tanecik Modelini İncele','Üç boyutlu (3B) model','Tanecik düzeyinde incele']];
    return '<section class="nrx-tools" aria-labelledby="nrxToolsTitle"><h3 id="nrxToolsTitle" class="nrx-label">Kanıtına yeniden bak</h3><div class="nrx-tool-row">'+tools.map(function(t){
      var obs=t[0]==='obs'&&summary, extra=obs?recordSummaryHTML(record):'<small aria-hidden="true">'+t[6]+'</small>';
      return '<button type="button" class="nrx-tool is-'+t[0]+'" data-action="'+t[1]+'"'+(t[2]?' data-arg="'+t[2]+'"':'')+' aria-label="'+t[4]+'"'+(obs?' aria-description="'+esc(summary)+'"':'')+'><span class="nrx-tool-icon" aria-hidden="true">'+toolIcon(t[3])+'</span><strong aria-hidden="true">'+t[5]+'</strong>'+(obs?'<span aria-hidden="true" class="nrx-tool-extra">'+extra+'</span>':extra)+'</button>';
    }).join('')+'</div></section>';
  }
  function toolIcon(name) {
    var paths={note:'<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h5"/>',eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',cube:'<path d="m12 2 9 5v10l-9 5-9-5V7zM12 22V12M21 7l-9 5-9-5"/>'};
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+paths[name]+'</svg>';
  }
  // Sentence starters keep the observation (what I saw) apart from the interpretation (what it shows).
  var explanationStarters=[['Gözlemimde … gördüm / görmedim.','Gözlemimde '],['Bu, … olduğunu gösteriyor.','Bu, '],['Tanecik düzeyinde …','Tanecik düzeyinde ']];
  function explanationHTML(state, html) {
    var record=state.observation.record, d=window.MebiExplanation.get(state);
    // Teacher review: the decision stays with what was observed, not a verdict that nothing happened.
    var options=[['physical','Hayır, belirgin bir kimyasal değişim göstergesi görmedim'],['chemical','Evet, kimyasal değişim göstergesi gördüm'],['unsure','Henüz karar veremiyorum']];
    var reviewModal = (window.MebiObservation && window.MebiObservation.reviewModalHTML) ? window.MebiObservation.reviewModalHTML(state) : '';

    return '<section class="prediction-card explanation-card explanation-unified nr-card nrx-card'+(d.changeType==='unsure'?' needs-evidence':'')+'" id="explanationCard" data-nr-root aria-labelledby="explanationTitle">' +
      header(state,'4. Açıkla','Gözlemim neyi destekliyor?','Gözlemlerini kullanarak değişimi açıkla. Hangi taneciklerin değiştiğini veya değişmeden kaldığını belirt.') +
      '<div class="prediction-content explanation-content nr-body">' +
        '<div class="nrx-layout">' +
          '<div class="nrx-left">' +
            '<section class="nr-decision-card nrx-decision" id="explanationDecisionGroup" aria-labelledby="nrDecisionTitle">' +
              '<h2 id="nrDecisionTitle">Gözlemlerin yeni madde oluştuğunu gösteriyor mu?</h2>' +
              '<fieldset class="nr-radio-group nr-decision"><legend class="sr-only">Yeni madde oluşumuna ilişkin kararım</legend>' +
                options.map(function(o){return '<label><input type="radio" name="explanationChangeType" data-explanation-change value="'+o[0]+'"'+(d.changeType===o[0]?' checked':'')+'><span>'+o[1]+'</span></label>';}).join('') +
              '</fieldset>' +
              '<p class="nrx-nudge" role="status">Kararını vermeden önce renkli araçlarla kanıtına yeniden bak.</p>' +
            '</section>' +
            evidenceToolsHTML(record) +
          '</div>' +
          '<section class="nr-explanation-writing nrx-writing">' +
            '<h3 id="explanationWritingTitle" class="nrx-label">Bu karara nasıl ulaştım?</h3>' +
            '<div id="explanationEditor" class="explanation-editor nr-editor" role="textbox" aria-multiline="true" aria-labelledby="explanationWritingTitle" contenteditable="true" data-placeholder="Gözlemini ve tanecik düzeyinde araştırmak istediğin durumu açıkla." data-empty="'+(!html)+'">'+html+'</div>' +
            '<div class="nrx-starters" role="group" aria-label="Cümle başlangıçları">'+explanationStarters.map(function(s){return '<button type="button" class="nrx-starter" data-explanation-starter="'+esc(s[1])+'" title="Açıklamana “'+esc(s[0])+'” ile başla">'+esc(s[0])+'</button>';}).join('')+'</div>' +
          '</section>' +
        '</div>' +
      '</div>' +
      '<footer class="prediction-footer explanation-footer nr-footer">' +
        '<div id="explanationFeedback" class="explanation-feedback"><p id="explanationStatus" role="status" aria-live="polite"></p></div>' +
        '<div class="prediction-actions">' +
          '<button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-sm" data-action="backToObservation">← Gözlem alanına dön</button>' +
          (window.MebiExplanation && window.MebiExplanation.lockedReasons && window.MebiExplanation.lockedReasons(state) ?
            '<button type="button" class="mebi-btn mebi-btn-primary mebi-btn-sm" id="toModelButton" data-action="saveExplanationAndShowReasons">Kaydet ve Gerekçeleri Gör →</button>' :
            '<button type="button" class="mebi-btn mebi-btn-primary mebi-btn-sm" id="toModelButton" data-action="toModel">Kaydet ve Model aşamasına geç →</button>') +
        '</div>' +
      '</footer>' +
    '</section>' + reviewModal;
  }
  function wire(state) {
    var host=document.querySelector('[data-nr-root]');
    if(!host)return;
    var notice=document.getElementById('nrNotice');
    if(notice&&!notice.open){notice.showModal();notice.addEventListener('cancel',function(e){e.preventDefault();window.TepkimeArenasi.dispatch('dismissNonReactionNotice');});}
    function refresh(attribute,value,choice) {
      var note=host.querySelector('.nrt-note'),wasOpen=note&&note.open,scroll=host.querySelector('.nr-body'),top=scroll?scroll.scrollTop:0;
      window.TepkimeArenasi.render(false);
      var nextNote=document.querySelector('.nrt-note');if(nextNote&&wasOpen)nextNote.open=true;
      var nextScroll=document.querySelector('[data-nr-root] .nr-body');if(nextScroll)nextScroll.scrollTop=top;
      var next=Array.from(document.querySelectorAll('['+attribute+']')).find(function(el){return el.getAttribute(attribute)===value&&(!choice||el.value===choice);});
      if(next)next.focus({preventScroll:true});
    }
    // Çalışma masasında kartın düğmeleri alt çubuğa taşınır: masanın tamamında aranır.
    ((host.closest&&host.closest('.masa'))||host).querySelectorAll('[data-nr-action]').forEach(function(b){b.addEventListener('click',function(){action(state,b.dataset.nrAction,b.dataset.nrValue);refresh('data-nr-value',b.dataset.nrValue||'');});});
    host.querySelectorAll('[data-nr-choice]').forEach(function(input){input.addEventListener('change',function(){if(input.checked){action(state,input.dataset.nrChoice,input.value);refresh('data-nr-choice',input.dataset.nrChoice,input.value);}});});
    host.querySelectorAll('[data-nr-count]').forEach(function(input){
      function updateCount(normalize){
        if(!input.value&&!normalize)return;
        action(state,'count',input.dataset.nrCount+'|'+input.value);
        var term=get(state).terms.find(function(t){return termKey(t)===input.dataset.nrCount;}),now=term?term.count:0;
        if(normalize)input.value=String(now);
        // Update this row's stepper and status in place; the input itself stays mounted.
        var stepper=input.closest&&input.closest('.nrt-stepper'),row=input.closest&&input.closest('tr');
        if(stepper){stepper.classList.toggle('is-zero',!now);var minus=stepper.querySelector('.nrt-step');if(minus)minus.disabled=!now;}
        var cell=row&&row.querySelector('.nrt-status-cell');
        if(cell){var b=scenario(state).before.find(function(t){return termKey(t)===input.dataset.nrCount;});cell.innerHTML=rowStatus(b?b.count:0,now);}
        var oldLedger=host.querySelector('.nr-ledger');
        if(oldLedger)oldLedger.outerHTML=ledger(state,scenario(state),get(state));
        var next=host.querySelector('[data-nr-action="cancelView"]');if(next)next.disabled=!validate(state).inventory;
        var feedback=host.querySelector('#nrFeedback');if(feedback)feedback.textContent='';
        var saved=host.querySelector('.nr-saved');if(saved)saved.remove();
      }
      // Keep the edited node mounted so Tab can move to the next control.
      input.addEventListener('input',function(){updateCount(false);});
      input.addEventListener('change',function(){updateCount(true);});
    });
    var reason=host.querySelector('#nrReason');
    if(reason)reason.addEventListener('input',function(){action(state,'reason',reason.value);var feedback=host.querySelector('#nrFeedback');if(feedback)feedback.textContent='';var saved=host.querySelector('.nr-saved');if(saved)saved.remove();});
  }
  window.MebiNonReaction={scenario:scenario,get:get,persist:persist,totals:totals,validate:validate,check:check,save:save,showSaveNotice:showSaveNotice,action:action,renderModel:renderModel,explanationHTML:explanationHTML,wire:wire};
})(window);
