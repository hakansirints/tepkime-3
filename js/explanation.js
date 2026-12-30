/* Observe and explain here; particle roles belong to the separate Model stage. */
(function(window) {
  'use strict';
  var KEY = 'tepkime_arenasi_explanations_v1';
  // Job 5 · C: the explanation has three parts. Kanıt (evidence picked from the student's own
  // observation record), Tanecik (each particle present before mixing: changed or unchanged) and
  // Gerekçe (written: how the evidence supports the change). The editor below holds the Gerekçe.
  var writingPrompt='“… gösteriyor, çünkü …” Seçtiğin kanıtın, değişen taneciklerle nasıl ilişkili olduğunu kendi cümlelerinle yaz.';
  var unsurePrompt='Kararını vermek için hangi gözlemi yeniden incelemen gerekiyor? Neden emin değilsin?';
  var changeTypes = [['chemical','Kimyasal değişim','Yeni madde oluştuğunu düşünüyorum.'],['physical','Fiziksel değişim','Yeni madde oluşmadığını düşünüyorum.'],['unsure','Henüz karar veremedim','Gözlemimi yeniden incelemem gerekiyor.']];
  // Job 3 · A: until the first save the button also unlocks the "Neden?" reasons.
  function lockedReasons(state) {
    var O = window.MebiObservation, R = window.MebiReasons;
    return !!(O && O.reasonsOpen && R && R.forPair && !O.reasonsOpen(state) && R.forPair(state.selectedSlot1, state.selectedSlot2));
  }
  function isNonReaction(state) { return !!(window.MebiNonReaction && window.MebiNonReaction.scenario(state)); }
  function hasDecision(draft) { return changeTypes.some(function(item){return item[0]===draft.changeType;}); }
  // Observable signs that point to a new substance (temperature alone is not decisive).
  var chemicalSigns=['gas','precipitate','color'];
  var signWords={gas:/gaz|kabarc|köpür|fokur/i,precipitate:/çökel|katı|bulan|tortu|dibe/i,color:/renk|mavi|yeşil|sarı|kırmızı|beyaz|siyah|turuncu|mor|kahverengi|berrak|saydam|bulanık/i,temp:/sıcakl|ısın|soğu|°|derece|ılı/i};
  var particleWords=/tanecik|iyon|atom|molekül|bağ|madde|katyon|anyon|elektron|[A-Z][a-z]?\d*[+\-⁺⁻]|[A-Z][a-z]?[₀-₉\d]|H2O|su\b|suyun/;
  // Evidence the student can pick: only what their own observation record says they saw.
  function evidenceOptions(state) {
    var record=state.observation&&state.observation.record||{}, a=record.answers||{}, out=[];
    var metal=state.activeReaction&&state.activeReaction.solidLabel, read=record.temperature&&record.temperature.read;
    var dT=read?Math.round((read.final-read.initial)*10)/10:null, num=function(v){return Math.abs(v).toLocaleString('tr-TR',{minimumFractionDigits:1,maximumFractionDigits:1});};
    if(a.gas==='yes')out.push(['gas','Kabarcık gözledim']);
    if(a.precipitate==='yes')out.push(['precipitate',metal?'Yeni katı oluştu':'Çökelti oluştu']);
    if(a.color==='yes')out.push(['color','Renk değişti']);
    if(a.temp==='up'||a.tempRise==='yes')out.push(['temp','Sıcaklık arttı'+(dT!=null?' (+'+num(dT)+' °C)':'')]);
    if(a.temp==='down'||a.tempFall==='yes')out.push(['temp','Sıcaklık düştü'+(dT!=null?' (−'+num(dT)+' °C)':'')]);
    if(!out.length)out.push(['none','Kabarcık, çökelti, renk ya da sıcaklık değişimi görmedim']);
    return out;
  }
  function particles(state) { return window.MebiModel&&window.MebiModel.sourceParticles?window.MebiModel.sourceParticles(state):[]; }
  // "Ag⁺" → "Ag", "CaCO₃" → "CaCO3": the formula core a student would write.
  function core(label){return String(label).replace(/[₀-₉]/g,function(c){return String(c.charCodeAt(0)-8320);}).replace(/[⁰¹²³⁴-⁹⁺⁻+\-−]|\(.*?\)/g,'').trim();}
  function mentions(text,label){var c=core(label);if(!c)return false;var plainText=text.replace(/[₀-₉]/g,function(ch){return String(ch.charCodeAt(0)-8320);});return new RegExp('(^|[^A-Za-z])'+c.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![a-z])').test(plainText);}
  // Content feedback; never blocks saving. [ok, text] pairs shown under the Gerekçe.
  function hints(state,text) {
    var draft=get(state), answers=state.observation.record.answers||{}, out=[], change=draft.changeType;
    var seen=chemicalSigns.filter(function(k){return answers[k]==='yes';});
    var metal=state.activeReaction&&state.activeReaction.solidLabel;
    if(change==='physical'&&seen.length)out.push([false,'Fiziksel değişim seçtin ama '+seen.map(function(k){return metal&&k==='precipitate'?'yeni katı oluşumu':signName(k);}).join(', ')+' gözlemledin. Bu gözlem kararınla nasıl uyuşuyor?']);
    if(change==='chemical'&&!seen.length&&answers.tempRise!=='yes'&&answers.tempFall!=='yes')out.push([false,'Kimyasal değişim seçtin ama kabarcık, çökelti, renk ya da sıcaklık değişimi işaretlemedin. Kararını hangi kanıta dayandırıyorsun?']);
    if(change==='unsure'||!text)return out;
    var picked=draft.picks.filter(function(k){return k!=='none';});
    if(picked.length)out.push(picked.some(function(k){return signWords[k]&&signWords[k].test(text);})?[true,'Seçtiğin kanıtı kullandın']:[false,'Seçtiğin kanıtı gerekçende de an']);
    var changed=particles(state).filter(function(p){return draft.particles[p.key]==='changed';});
    if(changed.length)out.push(changed.some(function(p){return mentions(text,p.label);})?[true,'Değişen taneciklere bağladın']:[false,'Gerekçende değişen taneciklerden en az birini an']);
    else if(!particleWords.test(text))out.push([false,'Gerekçende tanecikleri de an']);
    if(/çünkü|bu yüzden|bu nedenle|gösteriyor|gösterir|kanıt/i.test(text))out.push([true,'Kanıtı sonuca bağladın']);
    else out.push([false,'Kanıtı sonuca bağla: “… gösteriyor, çünkü …”']);
    return out;
  }
  function signName(key){return {gas:'kabarcık',precipitate:'çökelti oluşumu',color:'renk değişimi'}[key]||key;}
  function esc(value) { return String(value == null ? '' : value).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); }
  function eligible(state) { return !!(state.predictionRecord && state.observation && state.observation.record && state.poured && state.labStep === 'observed'); }
  function entries() { var data = JSON.parse(window.localStorage.getItem(KEY) || '{}'); return data && typeof data === 'object' && !Array.isArray(data) ? data : {}; }
  function get(state) {
    var id = state.observation && state.observation.record && state.observation.record.id;
    if (!state.explanation || state.explanation.observationId !== id) {
      var saved; try { saved = entries()[id]; } catch(e) {}
      state.explanation = {observationId:id, layoutVersion:3, html:'', picks:[], particles:{}, legacyAssignments:{}, evidence:[], changeType:'', revisions:[], visits:0, step:1, message:'', storageError:false};
      if (saved && saved.observationId === id) {
        state.explanation.html = typeof saved.html === 'string' ? saved.html : '';
        state.explanation.picks = Array.isArray(saved.picks) ? saved.picks.slice() : [];
        state.explanation.particles = saved.particles && typeof saved.particles === 'object' ? Object.assign({}, saved.particles) : {};
        state.explanation.legacyAssignments = saved.legacyAssignments || saved.assignments || {};
        state.explanation.gasFormed = saved.gasFormed || '';
        state.explanation.bubbleProof = saved.bubbleProof || '';
        state.explanation.bubbleWhy = typeof saved.bubbleWhy === 'string' ? saved.bubbleWhy : '';
        state.explanation.changeType = saved.changeType;
        state.explanation.revisions = Array.isArray(saved.revisions) ? saved.revisions : [];
        state.explanation.visits = Number(saved.visits) || 0;
        state.explanation.step = saved.layoutVersion>=2 ? saved.step : saved.step===1 ? 1 : 2;
      }
    }
    if(state.explanation.layoutVersion!==3){state.explanation.legacyAssignments=state.explanation.assignments||state.explanation.legacyAssignments||{};delete state.explanation.assignments;state.explanation.step=state.explanation.step===1?1:2;state.explanation.layoutVersion=3;}
    if ([1,2].indexOf(state.explanation.step)<0) state.explanation.step=1;
    // Observation choices belong to the immutable observation record, not this draft.
    var answers=state.observation && state.observation.record && state.observation.record.answers || {};
    state.explanation.evidence=window.MebiPrediction.items.filter(function(item){return answers[item.key]==='yes';}).map(function(item){return item.key;});
    if (!hasDecision(state.explanation,state)) {state.explanation.changeType='';state.explanation.step=1;}
    return state.explanation;
  }
  // Persist only text, line breaks, subscript and superscript. Pasted HTML never executes.
  function cleanHTML(value) {
    if (!value) return '';
    var source = document.createElement('template'); source.innerHTML = String(value);
    function walk(node) {
      if (node.nodeType === 3) return esc(node.textContent);
      if (node.nodeType !== 1 && node.nodeType !== 11) return '';
      var tag = node.nodeName.toLowerCase();
      if (/^(script|style|iframe|object|svg|math|img)$/.test(tag)) return '';
      if (tag === 'br') return '<br>';
      var inner = Array.from(node.childNodes).reduce(function(html,child){
        var block=child.nodeType===1 && /^(div|p)$/i.test(child.nodeName);
        return html+(block && html && !/<br>$/.test(html)?'<br>':'')+walk(child);
      },'');
      return /^(sub|sup)$/.test(tag) ? '<'+tag+'>'+inner+'</'+tag+'>' : inner + (/^(div|p)$/.test(tag) && !/<br>$/.test(inner) ? '<br>' : '');
    }
    return walk(source.content);
  }
  function plain(html) { var box=document.createElement('div');box.innerHTML=cleanHTML(html);return (box.textContent || '').trim(); }
  function persist(state) {
    var draft = get(state);
    try { var data=entries(); data[draft.observationId]={observationId:draft.observationId,layoutVersion:3,html:cleanHTML(draft.html),picks:draft.picks,particles:draft.particles,legacyAssignments:draft.legacyAssignments,evidence:draft.evidence,gasFormed:draft.gasFormed||'',bubbleProof:draft.bubbleProof||'',bubbleWhy:draft.bubbleWhy||'',changeType:draft.changeType,revisions:draft.revisions,visits:draft.visits,step:draft.step};window.localStorage.setItem(KEY,JSON.stringify(data));draft.storageError=false; }
    catch(e) { draft.storageError=true; }
  }
  function setStep(state,value) {
    if(!eligible(state)||[1,2].indexOf(Number(value))<0)return false;
    get(state).step=Number(value);persist(state);return true;
  }
  function status(state) {
    var draft=get(state), el=document.getElementById('explanationStatus'), nonReaction=isNonReaction(state);
    // Live, non-blocking evidence feedback once the student has written a sentence.
    var text=nonReaction?'':plain(draft.html);
    draft.info=false;
    // Job 5: live, non-blocking hints sit under the Gerekçe as small chips.
    var box=document.getElementById('explanationHints');
    if (box) {
      var found=!nonReaction && hasDecision(draft) && text.length>=12 ? hints(state,text) : [];
      // Job 6: the text is never judged (report: a word alone is not evidence), so no ✓ chips; only guiding prompts remain.
      box.innerHTML=found.filter(function(h){return !h[0];}).map(function(h){return '<span class="exp-hint is-todo">'+esc(h[1])+'</span>';}).join('');
    }
    var parts=invalidParts(state);
    document.querySelectorAll('[data-explanation-part]').forEach(function(el){el.classList.toggle('is-invalid',!!draft.error&&parts.indexOf(el.dataset.explanationPart)>-1);el.classList.toggle('is-done',!draft.error&&partDone(state,el.dataset.explanationPart));});
    if (el) {
      el.setAttribute('role',draft.error?'alert':'status');
      el.setAttribute('aria-live',draft.error?'assertive':'polite');
      el.textContent=nonReaction ? '' : draft.storageError ? 'Bu oturumda korunuyor; tarayıcıya kaydedilemedi.' : (draft.message && draft.message.indexOf('Açıklaman kaydedildi') < 0 ? draft.message : '');
    }
    var feedback=document.getElementById('explanationFeedback');if(feedback){feedback.classList.toggle('is-error',!nonReaction&&!!draft.error);feedback.classList.toggle('is-info',!nonReaction&&!draft.error&&!!draft.info&&!draft.storageError);}
    var attempted=nonReaction ? !!draft.validationAttempted : !!draft.error;
    var group=document.getElementById('explanationDecisionGroup');if(group){var invalid=attempted&&!hasDecision(draft,state);group.classList.toggle('is-invalid',invalid);group.setAttribute('aria-invalid',String(invalid));}
    if(nonReaction){var editor=document.getElementById('explanationEditor');if(editor){var empty=attempted&&!plain(draft.html);editor.classList.toggle('is-invalid',empty);editor.setAttribute('aria-invalid',String(empty));}}
  }
  // Job 5: which of the three parts is still missing (only for reacting pairs with a decision).
  function threeParts(state){var d=get(state);return !isNonReaction(state)&&(d.changeType==='chemical'||d.changeType==='physical');}
  function validPicks(state){var ok=evidenceOptions(state).map(function(o){return o[0];});return get(state).picks.filter(function(k){return ok.indexOf(k)>-1;});}
  function partDone(state,part){
    var d=get(state);
    if(part==='evidence')return validPicks(state).length>0;
    if(part==='particles'){var list=particles(state);return list.length>0&&list.every(function(p){return d.particles[p.key]==='changed'||d.particles[p.key]==='kept';});}
    if(part==='reason')return !!plain(d.html);
    return false;
  }
  function invalidParts(state){
    if(!threeParts(state))return [];
    var list=particles(state);
    return ['evidence','particles','reason'].filter(function(p){return !(p==='particles'&&!list.length)&&!partDone(state,p);});
  }
  var partMessages={evidence:'Kanıt: gözlem kaydından en az bir bulgu seç.',particles:'Tanecik: her tanecik için “Değişti” ya da “Değişmedi” seç.',reason:'Gerekçe: gözleminin bu değişimi nasıl desteklediğini kendi cümlelerinle yaz.'};
  function save(state) {
    if (!eligible(state)) return false;
    var draft=get(state);draft.error=true;
    if(isNonReaction(state))draft.validationAttempted=true;
    var text=plain(draft.html), missing=invalidParts(state);
    if (!hasDecision(draft,state)) draft.message=isNonReaction(state)?'Yeni madde oluşumuna ilişkin yorumunu veya henüz karar veremediğini seç.':'Değişime ilişkin ilk yorumunu seç (Kimyasal değişim, Fiziksel değişim veya Henüz karar veremedim).';
    else if (missing.length) draft.message=partMessages[missing[0]];
    else if (!text) draft.message=draft.changeType==='unsure'?'Neden emin olmadığını ve hangi gözlemi yeniden inceleyeceğini yaz.':'Taneciklerin değişimini ve gözleminle ilişkisini kendi cümlelerinle açıkla.';
    else {
      var keep=particles(state).reduce(function(o,p){if(draft.particles[p.key])o[p.key]=draft.particles[p.key];return o;},{});
      var record={html:cleanHTML(draft.html),evidence:draft.evidence.slice(),changeType:draft.changeType,createdAt:new Date().toISOString(),visits:draft.visits};
      if(threeParts(state)){record.picks=validPicks(state);record.particles=keep;if(window.MebiExplanationFeedback)record.feedback=window.MebiExplanationFeedback.levels(state);}
      var last=draft.revisions[draft.revisions.length-1];
      if (!last || last.html!==record.html || last.changeType!==record.changeType || JSON.stringify(last.evidence)!==JSON.stringify(record.evidence) || JSON.stringify(last.picks)!==JSON.stringify(record.picks) || JSON.stringify(last.particles)!==JSON.stringify(record.particles)) draft.revisions.push(record);
      draft.error=false;draft.message='';persist(state);status(state);return true;
    }
    status(state);return false;
  }
  function decide(state,value) {
    if (!eligible(state) || !changeTypes.some(function(item){return item[0]===value;})) return;
    var draft=get(state);draft.changeType=value;
    draft.message='';draft.error=false;draft.info=false;persist(state);
    paintDecision(draft);
  }
  function promptFor(draft){return draft.changeType==='unsure'?unsurePrompt:writingPrompt;}
  // Unsure changes the writing prompt and highlights "Deneyi Tekrar Gözle" without re-rendering the editor.
  function paintDecision(draft) {
    if (typeof document==='undefined' || !document.getElementById('explanationCard')) return;
    document.querySelectorAll('.explanation-change-option').forEach(function(label){var input=label.querySelector('input');label.classList.toggle('is-selected',!!input&&input.value===draft.changeType);});
    var editor=document.getElementById('explanationEditor');if(editor){editor.dataset.placeholder=promptFor(draft);editor.setAttribute('aria-placeholder',promptFor(draft));}
    var replay=document.querySelector('.explanation-replay-link');if(replay)replay.classList.toggle('is-emphasized',draft.changeType==='unsure');
  }
  function changeIconSVG(type) {
    if (type === 'chemical') {
      return '<svg viewBox="0 0 24 24" class="change-type-icon change-type-chemical" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 2h6M10 2v6.2L4.8 18a2 2 0 0 0 1.8 3h10.8a2 2 0 0 0 1.8-3L14 8.2V2"/><circle cx="9.5" cy="16" r="1.1" fill="currentColor"/><circle cx="14" cy="14.5" r="1.3" fill="currentColor"/><path d="M17.5 4l1 1.5 1.5 1-1.5 1-1 1.5-1-1.5-1.5-1 1.5-1z" fill="currentColor"/></svg>';
    }
    if (type === 'physical') {
      return '<svg viewBox="0 0 24 24" class="change-type-icon change-type-physical" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><path d="M14 6.5h7m-3.5-3.5 3.5 3.5-3.5 3.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/><path d="M10 17.5H3m3.5-3.5L3 17.5l3.5 3.5"/></svg>';
    }
    return '<svg viewBox="0 0 24 24" class="change-type-icon change-type-unsure" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M9.2 9.5a2.8 2.8 0 0 1 5.4.8c0 1.8-2.6 2.2-2.6 3.7"/><circle cx="12" cy="17" r="1" fill="currentColor"/></svg>';
  }

  function predictionDialogHTML(state) {
    if (window.MebiObservation && window.MebiObservation.reviewModalHTML) {
      return window.MebiObservation.reviewModalHTML(state);
    }
    return '';
  }

  function evidenceHTML(state) {
    var draft=get(state);
    var actionButtons = '<div class="explanation-decision-actions">' +
      '<button type="button" class="explanation-writing-btn explanation-replay-link'+(draft.changeType==='unsure'?' is-emphasized':'')+'" data-action="reviewExplanationExperiment">' +
        window.MebiSVG.icon('eye') + '<span>Deneyi Tekrar Gözle</span>' +
      '</button>' +
      '<button type="button" class="explanation-writing-btn explanation-prediction-trigger" data-action="openPredictionDialog">' +
        window.MebiSVG.icon('helpCircle') + '<span>Tahmin ve Gerekçelerim</span>' +
      '</button>' +
      '<button type="button" class="explanation-writing-btn explanation-particle-btn" data-action="openParticleInspection" data-arg="before">' +
        window.MebiSVG.icon('eye') + '<span>Üç Boyutlu (3B) Tanecik Modelini İncele</span>' +
      '</button>' +
    '</div>';

    var decision='<fieldset class="explanation-decision is-horizontal" id="explanationDecisionGroup" aria-describedby="explanationStatus">' +
      '<legend><span class="explanation-legend-icon" aria-hidden="true">' + window.MebiSVG.icon('atom') + '</span>Bu değişim kimyasal mı, fiziksel mi?</legend>' + actionButtons +
      '<div class="explanation-change-options is-horizontal is-three">' + changeTypes.map(function(item){
        var isChecked = draft.changeType === item[0];
        return '<label class="explanation-change-option is-horizontal' + (isChecked ? ' is-selected' : '') + '">' +
          '<input type="radio" name="explanationChangeType" data-explanation-change value="'+item[0]+'"'+(isChecked ? ' checked' : '')+'>' +
          '<span class="explanation-change-icon-badge is-' + item[0] + '" aria-hidden="true">' + changeIconSVG(item[0]) + '</span>' +
          '<span class="explanation-change-content"><strong>'+item[1]+'</strong><small>'+item[2]+'</small></span>' +
        '</label>';
      }).join('') + '</div></fieldset>';

    return '<section class="explanation-evidence">' +
      '<div class="explanation-interpretation-grid is-horizontal">' + decision + '</div>' +
    '</section>';
  }
  function formatIcon(kind) {
    if(kind==='normal')return '<svg viewBox="0 0 24 24" aria-hidden="true"><text x="3" y="16" fill="currentColor" font-family="inherit" font-size="13" font-weight="550">Aa</text><path d="M4 20h16" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>';
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 7 9 11M13 7 4 18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><text x="16" y="'+(kind==='subscript'?'22':'9')+'" fill="currentColor" font-size="9" font-family="inherit" font-weight="550">2</text></svg>';
  }
  function partHead(n,title,tag,extra){return '<div class="exp-part-head"><span class="exp-part-n" aria-hidden="true">'+n+'</span><h3 class="exp-part-title" id="expPart'+n+'">'+title+(extra?' <small>'+extra+'</small>':'')+'</h3><span class="exp-part-tag">'+tag+'</span></div>';}
  function evidencePartHTML(state){
    var draft=get(state);
    return '<section class="exp-part" data-explanation-part="evidence" aria-labelledby="expPart1">'+partHead(1,'Ne gözledim?','Kanıt','kaydından seç')+
      '<div class="exp-picks" role="group" aria-labelledby="expPart1">'+evidenceOptions(state).map(function(o){var on=draft.picks.indexOf(o[0])>-1;return '<button type="button" class="exp-pick'+(on?' is-on':'')+'" data-explanation-pick="'+o[0]+'" aria-pressed="'+on+'">'+(on?'✓ ':'')+esc(o[1])+'</button>';}).join('')+'</div>'+
      '<p class="exp-part-note">Yalnızca gözlem kaydındaki bulgular listelenir.</p>'+bubbleHTML(state)+gasFormationHTML(state)+'</section>';
  }
  // Teacher review: whether a gas formed is judged apart from the bubbles seen (a gas may first dissolve).
  var GAS_FORMED=[['yes','Gaz oluştu'],['no','Gaz oluşmadı'],['unsure','Emin değilim']];
  // Teacher review: asked only when the student saw bubbles; bubbles alone do not prove a new gas.
  var BUBBLE_PROOF=[['yes','Evet, kanıtlar'],['no','Hayır, tek başına kanıtlamaz'],['unsure','Emin değilim']];
  function bubbleHTML(state){
    var d=get(state),answers=state.observation&&state.observation.record&&state.observation.record.answers||{};
    if(answers.gas!=='yes')return '';
    return '<div class="exp-gas exp-bubble" role="radiogroup" aria-labelledby="expBubbleTitle"><span class="exp-gas-q" id="expBubbleTitle">Gözlemlediğin kabarcıklar yeni gaz oluşumunu tek başına kanıtlar mı? Neden?</span><span class="exp-seg">'+
      BUBBLE_PROOF.map(function(o){var on=d.bubbleProof===o[0];return '<button type="button" role="radio" class="is-gas-'+o[0]+(on?' is-on':'')+'" data-explanation-bubble="'+o[0]+'" aria-checked="'+on+'">'+o[1]+'</button>';}).join('')+'</span>'+
      '<input type="text" class="exp-bubble-why" id="expBubbleWhy" maxlength="200" aria-label="Neden?" placeholder="Neden? Kabarcık başka nereden gelebilir?" value="'+esc(d.bubbleWhy||'')+'"></div>';
  }
  function gasFormationHTML(state){
    var v=get(state).gasFormed||'';
    return '<div class="exp-gas" role="radiogroup" aria-labelledby="expGasTitle"><span class="exp-gas-q" id="expGasTitle">Gaz oluştu mu? <small>Kabarcık görmek ya da görmemek tek başına karar vermez: gaz önce suda çözünebilir.</small></span><span class="exp-seg">'+
      GAS_FORMED.map(function(o){return '<button type="button" role="radio" class="is-gas-'+o[0]+(v===o[0]?' is-on':'')+'" data-explanation-gas="'+o[0]+'" aria-checked="'+(v===o[0])+'">'+o[1]+'</button>';}).join('')+'</span></div>';
  }
  function particlePartHTML(state){
    var draft=get(state), list=particles(state);
    var rows=list.length?list.map(function(p){
      var v=draft.particles[p.key];
      return '<div class="exp-particle" role="radiogroup" aria-label="'+esc(p.label)+'"><span class="exp-particle-name">'+esc(p.label)+'<small>'+esc(p.from)+'</small></span>'+
        '<span class="exp-seg"><button type="button" role="radio" class="is-changed'+(v==='changed'?' is-on':'')+'" data-explanation-particle="'+esc(p.key)+'|changed" aria-checked="'+(v==='changed')+'">Değişti</button>'+
        '<button type="button" role="radio" class="is-kept'+(v==='kept'?' is-on':'')+'" data-explanation-particle="'+esc(p.key)+'|kept" aria-checked="'+(v==='kept')+'">Değişmedi</button></span></div>';
    }).join(''):'<p class="exp-part-note">Tanecik listesi hazırlanıyor…</p>';
    return '<section class="exp-part" data-explanation-part="particles" aria-labelledby="expPart2">'+partHead(2,'Hangi tanecikler değişti, hangileri kaldı?','Tanecik','karıştırmadan önce ortamda olanlar')+'<div class="exp-particles">'+rows+'</div></section>';
  }
  // Job 6 · A: with the three parts the save shows the feedback card; otherwise the job 3 path stays.
  function nextStep(state){
    if(threeParts(state)&&window.MebiExplanationFeedback)return ['saveExplanationAndShowFeedback','Kaydet ve Dönütü Gör'];
    return lockedReasons(state)?['saveExplanationAndShowReasons','Kaydet ve Gerekçeleri Gör']:['toModel','Kaydet ve Model Aşamasına Geç'];
  }
  function writingHTML(state) {
    var draft=get(state), prompt=promptFor(draft);
    return evidencePartHTML(state)+particlePartHTML(state)+'<section class="explanation-writing exp-part" data-explanation-part="reason" aria-labelledby="explanationWritingTitle">' +
      '<div class="explanation-writing-header exp-part-head"><span class="exp-part-n" aria-hidden="true">3</span>' +
        '<h2 class="exp-part-title" id="explanationWritingTitle">Gözlemim bu değişimi nasıl destekliyor?</h2><span class="exp-part-tag">Gerekçe</span>' +
      '</div>' +
      '<div id="explanationEditor" class="explanation-editor" contenteditable="true" role="textbox" aria-multiline="true" aria-labelledby="explanationWritingTitle" aria-describedby="explanationEditorHelp" data-placeholder="'+esc(prompt)+'" aria-placeholder="'+esc(prompt)+'" data-empty="'+!plain(draft.html)+'" spellcheck="false">'+cleanHTML(draft.html)+'</div>' +
      '<div class="explanation-writing-tools" role="group" aria-label="Kimyasal yazım araçları">' +
        '<div class="explanation-format-buttons">' +
          [['subscript','Alt simge','Ctrl+='],['superscript','Üst simge','Ctrl+Shift+='],['normal','Normal yazı','Ctrl+Boşluk']].map(function(item){return '<button type="button" data-explanation-format="'+item[0]+'" aria-label="'+item[1]+'" aria-pressed="'+(item[0]==='normal')+'" title="'+item[1]+' ('+item[2]+')">'+formatIcon(item[0])+'</button>';}).join('') +
        '</div>' +
        '<span class="explanation-format-status-group">' +
          '<span id="explanationFormatState">Normal yazı</span> ' +
          '<span class="explanation-format-hint" id="explanationEditorHelp">(Seçili metni biçimlendir veya simgeyi açıp yazmaya devam et.)</span>' +
        '</span>' +
      '</div>' +
      '<div class="exp-hints" id="explanationHints" aria-live="polite"></div>' +
    '</section>';
  }
  // Read-only copy of the student's own observation record, the evidence for the explanation.
  function observationRecordHTML(state) {
    // Only the student's written note; the ticked signs are not repeated here.
    var record=state.observation.record;
    return '<section class="explanation-observation-record" aria-labelledby="explanationRecordTitle">' +
      '<h2 id="explanationRecordTitle">'+window.MebiSVG.icon('eye')+'1. Gözlem kaydım</h2>' +
      '<blockquote class="explanation-record-note">'+esc(record.note)+'</blockquote>' +
    '</section>';
  }
  function render(state) {
    var draft=get(state);
    if (isNonReaction(state)) return window.MebiNonReaction.explanationHTML(state,cleanHTML(draft.html));
    return '<section class="prediction-card explanation-card explanation-unified" id="explanationCard" aria-labelledby="explanationTitle">' +
      '<header class="learning-card-header">' +
        '<div class="learning-header-copy">' +
          '<div class="prediction-heading arena-stage-heading">' +
            '<span class="prediction-eyebrow">'+window.MebiSVG.icon('beakerIc')+' 4. Açıkla</span>' +
            '<h1 id="explanationTitle" tabindex="-1">Açıklamamı yazıyorum</h1>' +
          '</div>' +
          '<p class="prediction-intro">Gözlemlerini kullanarak değişimi açıkla. Hangi taneciklerin değiştiğini veya değişmeden kaldığını belirt.</p>' +
        '</div>' +
        window.MebiObservation.pairHTML(state) +
      '</header>' +
      '<div class="prediction-content explanation-content">' +
        '<section class="explanation-combined">' +
          evidenceHTML(state) +
          '<div class="explanation-evidence-pair">' + observationRecordHTML(state) + '<div class="exp-parts">' + writingHTML(state) + '</div></div>' +
        '</section>' +
      '</div>' +
      '<footer class="prediction-footer explanation-footer">' +
        '<div id="explanationFeedback" class="explanation-feedback">' +
          '<span class="explanation-error-icon" aria-hidden="true">!</span>' +
          '<p id="explanationStatus" role="status" aria-live="polite"></p>' +
        '</div>' +
        '<div class="prediction-actions">' +
          '<button type="button" class="mebi-btn mebi-btn-secondary mebi-btn-sm" data-action="backToObservation">← Gözlem alanına dön</button>' +
          '<span id="explanationSavedStatus" class="prediction-saved-status" role="status" aria-live="polite"></span>' +
          (function(){var n=nextStep(state);return '<button type="button" id="toModelButton" class="mebi-btn mebi-btn-primary mebi-btn-sm" data-action="'+n[0]+'">'+window.MebiSVG.icon('save')+' <span data-next-label>'+n[1]+'</span></button>';})() +
        '</div>' +
      '</footer>' +
      (state.explanationFeedback===get(state).observationId && threeParts(state) && window.MebiExplanationFeedback ? window.MebiExplanationFeedback.html(state) : '') +
    '</section>' + predictionDialogHTML(state);
  }
    var cleanupSelection=null;
  function wire(state) {
    if(cleanupSelection){cleanupSelection();cleanupSelection=null;}
    if(!document.getElementById('explanationCard'))return;
    document.querySelectorAll('[data-explanation-observation]').forEach(function(input){input.indeterminate=state.observation.record.answers[input.dataset.explanationObservation]==='unsure';});
    document.querySelectorAll('[data-explanation-change]').forEach(function(input){input.addEventListener('change',function(){if(input.checked){decide(state,input.value);paintParts();status(state);nudge(input.value);}});});
    // Job 5: Kanıt and Tanecik choices change in place, so the Gerekçe editor keeps its caret.
    function paintParts(){var card=document.getElementById('explanationCard');if(card)card.classList.toggle('is-unsure-change',get(state).changeType==='unsure');var b=document.getElementById('toModelButton'),n=nextStep(state);if(b){b.dataset.action=n[0];var l=b.querySelector('[data-next-label]');if(l)l.textContent=n[1];}}
    paintParts();
    document.querySelectorAll('[data-explanation-pick]').forEach(function(button){button.addEventListener('click',function(){
      var d=get(state),k=button.dataset.explanationPick,i=d.picks.indexOf(k);
      if(i>-1)d.picks.splice(i,1);else{if(k==='none')d.picks=[];else d.picks=d.picks.filter(function(x){return x!=='none';});d.picks.push(k);}
      document.querySelectorAll('[data-explanation-pick]').forEach(function(b){var on=d.picks.indexOf(b.dataset.explanationPick)>-1;b.classList.toggle('is-on',on);b.setAttribute('aria-pressed',String(on));b.textContent=(on?'✓ ':'')+b.textContent.replace(/^✓ /,'');});
      persist(state);status(state);
    });});
    document.querySelectorAll('[data-explanation-gas]').forEach(function(button){button.addEventListener('click',function(){
      var d=get(state);d.gasFormed=button.dataset.explanationGas;
      document.querySelectorAll('[data-explanation-gas]').forEach(function(b){var on=b.dataset.explanationGas===d.gasFormed;b.classList.toggle('is-on',on);b.setAttribute('aria-checked',String(on));});
      persist(state);
    });});
    document.querySelectorAll('[data-explanation-bubble]').forEach(function(button){button.addEventListener('click',function(){
      var d=get(state);d.bubbleProof=button.dataset.explanationBubble;
      document.querySelectorAll('[data-explanation-bubble]').forEach(function(b){var on=b.dataset.explanationBubble===d.bubbleProof;b.classList.toggle('is-on',on);b.setAttribute('aria-checked',String(on));});
      persist(state);
    });});
    var bubbleWhy=document.getElementById('expBubbleWhy');if(bubbleWhy)bubbleWhy.addEventListener('input',function(){get(state).bubbleWhy=bubbleWhy.value.slice(0,200);persist(state);});
    document.querySelectorAll('[data-explanation-particle]').forEach(function(button){button.addEventListener('click',function(){
      var d=get(state),parts=button.dataset.explanationParticle.split('|');d.particles[parts[0]]=parts[1];
      button.parentNode.querySelectorAll('button').forEach(function(b){var on=b===button;b.classList.toggle('is-on',on);b.setAttribute('aria-checked',String(on));});
      persist(state);status(state);
    });});
    // "Henüz karar veremiyorum" turns indecision into a cue: the evidence tools pulse once and a short line points to them.
    function nudge(value){var card=document.getElementById('explanationCard');if(!card||!card.classList.contains('nrx-card'))return;card.classList.toggle('needs-evidence',value==='unsure');card.classList.remove('is-nudging');if(value==='unsure'){void card.offsetWidth;card.classList.add('is-nudging');}}
    // Sentence starters are typed into the editor like the student's own text, so the draft and undo stay consistent.
    document.querySelectorAll('[data-explanation-starter]').forEach(function(button){button.addEventListener('click',function(){
      var target=document.getElementById('explanationEditor');if(!target)return;
      target.focus();var selection=window.getSelection(),end=document.createRange();end.selectNodeContents(target);end.collapse(false);selection.removeAllRanges();selection.addRange(end);
      var text=target.textContent,lead=text&&!/\s$/.test(text)?' ':'';
      if(!document.execCommand('insertText',false,lead+button.dataset.explanationStarter)){target.appendChild(document.createTextNode(lead+button.dataset.explanationStarter));target.dispatchEvent(new Event('input',{bubbles:true}));}
    });});
    var predictionTrigger=document.querySelector('.explanation-prediction-trigger'),predictionDialog=document.getElementById('explanationPredictionDialog');
    if(predictionTrigger&&predictionDialog){predictionTrigger.addEventListener('click',function(){predictionDialog.showModal();});predictionDialog.addEventListener('click',function(event){var r=predictionDialog.getBoundingClientRect();if(event.target===predictionDialog&&(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom))predictionDialog.close();});}
    var editor=document.getElementById('explanationEditor');
    if(editor){
      var draft=get(state),range=null;
      function inside(selection){return selection.rangeCount && editor.contains(selection.anchorNode) && editor.contains(selection.focusNode);}
      function paintFormat(){
        var selection=window.getSelection();if(!inside(selection))return;
        var sub=document.queryCommandState('subscript'),sup=document.queryCommandState('superscript');
        document.querySelectorAll('[data-explanation-format]').forEach(function(button){button.setAttribute('aria-pressed',String(button.dataset.explanationFormat==='subscript'?sub:button.dataset.explanationFormat==='superscript'?sup:!sub&&!sup));});
        var label=document.getElementById('explanationFormatState');if(label)label.textContent=sub?'Alt simge açık':sup?'Üst simge açık':'Normal yazı';
      }
      function remember(){var selection=window.getSelection();if(inside(selection)){range=selection.getRangeAt(0).cloneRange();paintFormat();}}
      function update(){editor.dataset.empty=String(!plain(editor.innerHTML));draft.html=cleanHTML(editor.innerHTML);draft.message='';draft.error=false;draft.info=false;persist(state);status(state);remember();}
      function restore(){
        editor.focus({preventScroll:true});var selection=window.getSelection();
        if(!range || !editor.contains(range.commonAncestorContainer)){range=document.createRange();range.selectNodeContents(editor);range.collapse(false);}
        selection.removeAllRanges();selection.addRange(range);
      }
      function format(command){
        restore();
        if(command==='normal'){
          if(!window.getSelection().isCollapsed)document.execCommand('removeFormat',false,null);
          if(document.queryCommandState('subscript'))document.execCommand('subscript',false,null);
          if(document.queryCommandState('superscript'))document.execCommand('superscript',false,null);
        }else document.execCommand(command,false,null);
        update();
      }
      editor.addEventListener('input',update);editor.addEventListener('keyup',remember);editor.addEventListener('mouseup',remember);editor.addEventListener('focusout',function(){remember();if(!plain(editor.innerHTML)){editor.innerHTML='';update();}});
      editor.addEventListener('keydown',function(event){
        if(!(event.ctrlKey||event.metaKey)||event.altKey)return;
        if(event.code==='Equal'||event.key==='='||event.key==='+'){event.preventDefault();remember();format(event.shiftKey?'superscript':'subscript');}
        else if(event.code==='Space'||event.key===' '){event.preventDefault();remember();format('normal');}
      });
      editor.addEventListener('paste',function(event){event.preventDefault();document.execCommand('insertText',false,event.clipboardData.getData('text/plain'));update();});
      editor.addEventListener('drop',function(event){event.preventDefault();});
      document.querySelectorAll('[data-explanation-format]').forEach(function(button){
        button.addEventListener('pointerdown',function(event){remember();event.preventDefault();});
        button.addEventListener('click',function(){format(button.dataset.explanationFormat);});
      });
      document.addEventListener('selectionchange',remember);
      cleanupSelection=function(){document.removeEventListener('selectionchange',remember);};
    }
    status(state);
  }
  window.MebiExplanation={evidenceOptions:evidenceOptions,particles:particles,threeParts:threeParts,plainText:plain,lockedReasons:lockedReasons,eligible:eligible,get:get,render:render,wire:wire,save:save,persist:persist,cleanHTML:cleanHTML,setStep:setStep,};
})(window);
