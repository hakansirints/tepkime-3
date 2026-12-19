/* Controls for the original laboratory beakers; student records stay immutable. */
(function(window){
 'use strict';
 function eligible(state){return !!(state.predictionRecord&&state.observation&&state.observation.record&&state.selectedSlot1&&state.selectedSlot2)}
 function buttons(view){return '<div class="beaker-particle-modes" role="group" aria-label="Beherlerde tanecik görünümü">'+[['before','Dökülmeden önce'],['reaction','Tepkimeyi izle']].map(([key,label])=>'<button type="button" class="mebi-btn mebi-btn-sm '+(key===view?'mebi-btn-primary':'mebi-btn-secondary')+'" data-action="openParticleInspection" data-arg="'+key+'" aria-pressed="'+(key===view)+'">'+window.MebiSVG.icon(key==='before'?'beakerIc':'eye')+label+'</button>').join('')+'</div>'}
 function segment(step){return '<div class="pp-seg pc-steps" role="group" aria-label="Tanecik görünümü aşaması">'+[['before','Önce','Karıştırmadan önce'],['reaction','Tepkime','Tepkimeyi izle'],['after','Sonra','Tepkime sonrası']].map(([key,label,full])=>'<button type="button" class="'+(key===step?'is-on':'')+'" data-action="openParticleInspection" data-arg="'+key+'" aria-pressed="'+(key===step)+'" title="'+full+'">'+label+'</button>').join('')+'</div>'}
 function stepOf(p){return p.view==='before'?'before':(p.time||0)>=15.95?'after':'reaction'}
 function esc(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
 function phaseHTML(text){const m=String(text).match(/^(.*?)(?: · |; )(.+)$/);return m?'<strong>'+esc(m[1])+'</strong><span>'+esc(m[2].charAt(0).toUpperCase()+m[2].slice(1))+'</span>':'<strong>'+esc(text)+'</strong>'}
 function pairBadgeHTML(state) {
  if (!state.selectedSlot1 || !state.selectedSlot2 || !window.MebiData) return '';
  var r1 = window.MebiData.getReagent(state.selectedSlot1);
  var r2 = window.MebiData.getReagent(state.selectedSlot2);
  if (!r1 || !r2) return '';
  function item(r) {
    var kind = r.solid ? 'powder' : r.id === 'Cu(NO3)2' ? 'blue' : 'clear';
    var amount = r.solid ? 'katı · 5 g' : 'suda · 50 mL';
    return '<div class="pair-badge-item"><span class="pair-badge-thumb is-' + kind + '"><img src="image/reagents/' + kind + '.webp?v=e05570db4624" width="640" height="440" alt=""></span><div class="pair-badge-info"><strong class="pair-badge-name">' + r.f + '</strong><span class="pair-badge-desc">' + r.name + ' · ' + amount + '</span></div></div>';
  }
  return '<div class="beaker-particle-pair-badge" id="beakerParticlePairBadge" aria-label="İncelenen tepkime">' + item(r1) + '<span class="pair-badge-plus" aria-hidden="true">+</span>' + item(r2) + '</div>';
 }
 /* The particle card: the lab keeps the real beakers; this card draws the particles in 2D
    (beaker-particles.js fills #particleStage and #particleSummary). */
 function panelHTML(state){const p=state.particleInspection,step=stepOf(p);return pairBadgeHTML(state)+(p.lab?'<span class="pc-lab-label" id="particleLabLabel">Gözlem · gerçek deney</span>':'')+'<aside class="bench-dock beaker-particle-panel pc-card" id="benchDock" data-step="'+step+'" aria-label="Tanecik görünümü">'+
  '<header class="pc-head"><details class="pp-head"><summary><span class="pp-kicker pc-model-badge">Tanecik modeli · temsili</span><span class="pp-info" aria-label="Model notu" title="Model notu">i</span></summary><p class="pp-note">Tanecikler laboratuvara eklenmez; bu kartta çizilir. Tanecik miktarları deneydeki oranlara göre temsilidir. Boyutlar ve süreler ölçekli değildir; hareketler yavaşlatılmıştır.</p></details>'+
  '<div class="pc-tools"><button type="button" class="pc-lab" data-action="toggleParticleLab" aria-pressed="'+!!p.lab+'" title="'+(p.lab?'Laboratuvarı gizle; tanecik kartı tam ekran olur':'Gerçek beherleri tanecik kartının yanında göster')+'">'+(window.MebiSVG?window.MebiSVG.icon('beakerIc'):'')+'<span>'+(p.lab?'Laboratuvarı gizle':'Laboratuvarı göster')+'</span></button>'+
  '<div class="pc-water" role="group" aria-label="Su molekülleri"><button type="button" class="is-on" data-particle-water="1" aria-pressed="true">Su</button><button type="button" data-particle-water="0" aria-pressed="false">Yalnız iyonlar</button></div><button type="button" class="pc-labels" data-particle-labels aria-pressed="false" title="Her iyonun yanında formülünü ve yükünü göster">Etiketler</button><button type="button" class="pc-labels pc-pause" data-particle-pause aria-pressed="false" title="Tanecik hareketini durdur; incelemek için bekle"><svg viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="1.5" width="3" height="9" rx="1" fill="currentColor"/><rect x="7" y="1.5" width="3" height="9" rx="1" fill="currentColor"/></svg><span>Duraklat</span></button></div></header>'+
  '<p class="beaker-particle-phase pp-phase pc-caption" id="particleInspectionPhase" role="status">Tanecik modelleri hazırlanıyor…</p>'+
  '<div class="pc-tabs" id="particleTabs" role="group" aria-label="Beher seç"'+(p.view==='before'?'':' hidden')+'><button type="button" class="is-on" data-particle-tab="0" aria-pressed="true">1. beher</button><button type="button" data-particle-tab="1" aria-pressed="false">2. beher</button></div>'+
  '<div class="pc-stage" id="particleStage"></div>'+
  '<p class="pc-scale-note" id="particleScaleNote">Temsili model · tanecik sayıları ve boyutları gerçek ölçekte değildir.</p>'+
  '<div class="pc-summary" id="particleSummary"'+(step==='after'?'':' hidden')+'></div>'+
  '<div class="beaker-particle-timeline pp-timeline"'+(p.view==='before'?' hidden':'')+'><input id="particleInspectionTime" type="range" min="0" max="1600" value="'+Math.round((p.time||0)*100)+'" step="1" aria-label="Tepkimeyi incele: tanecik gösteriminin ilerlemesi"><div class="pp-ticks" aria-hidden="true"><span>Aktarım</span><span>Etkileşim</span><span>Son</span></div></div>'+
  segment(step)+
  '<button type="button" class="pp-return" data-action="closeParticleInspection"><svg aria-hidden="true" viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 8H3M7.5 3.5L3 8l4.5 4.5"/></svg>'+(p.returnScreen==='model'?'Model kartına dön':p.returnScreen==='card'?'Açıklama kartına dön':'Gözlem kartına dön')+'</button></aside>'}
 function paint(state,summary){const p=state.particleInspection;if(!p)return;if(summary){const phase=document.getElementById('particleInspectionPhase'),range=document.getElementById('particleInspectionTime');if(phase&&phase.dataset.phase!==summary.phase){phase.dataset.phase=summary.phase;phase.innerHTML=phaseHTML(summary.phase);phase.dataset.tone=summary.step==='after'?'done':summary.step==='reaction'?'live':''}if(range){const v=Math.round(summary.time*100);if(Number(range.value)!==v)range.value=v;range.setAttribute('aria-valuetext',summary.phase)}}}
 function wire(state){const range=document.getElementById('particleInspectionTime');if(range)range.addEventListener('input',()=>window.TepkimeArenasi.dispatch('seekParticleInspection',Number(range.value)/100));paint(state)}
 window.MebiParticleInspection={eligible,buttons,panelHTML,paint,wire};
})(window);
