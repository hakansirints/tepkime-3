/* Controls for the original laboratory beakers; student records stay immutable. */
(function(window){
 'use strict';
 function eligible(state){return !!(state.predictionRecord&&state.observation&&state.observation.record&&state.selectedSlot1&&state.selectedSlot2)}
 function buttons(view){return '<div class="beaker-particle-modes" role="group" aria-label="Beherlerde tanecik görünümü">'+[['before','Dökülmeden önce'],['reaction','Tepkimeyi izle']].map(([key,label])=>'<button type="button" class="mebi-btn mebi-btn-sm '+(key===view?'mebi-btn-primary':'mebi-btn-secondary')+'" data-action="openParticleInspection" data-arg="'+key+'" aria-pressed="'+(key===view)+'">'+window.MebiSVG.icon(key==='before'?'beakerIc':'eye')+label+'</button>').join('')+'</div>'}
 
 function pairBadgeHTML(state) {
  if (!state.selectedSlot1 || !state.selectedSlot2 || !window.MebiData) return '';
  var r1 = window.MebiData.getReagent(state.selectedSlot1);
  var r2 = window.MebiData.getReagent(state.selectedSlot2);
  if (!r1 || !r2) return '';
  function item(r) {
    var kind = r.solid ? 'powder' : r.id === 'Cu(NO3)2' ? 'blue' : 'clear';
    var amount = r.solid ? 'katı · 5 g' : 'suda · 50 mL';
    return '<div class="pair-badge-item"><span class="pair-badge-thumb is-' + kind + '"><img src="image/reagents/' + kind + '.webp?v=505c24e0105a" width="640" height="440" alt=""></span><div class="pair-badge-info"><strong class="pair-badge-name">' + r.f + '</strong><span class="pair-badge-desc">' + r.name + ' · ' + amount + '</span></div></div>';
  }
  return '<div class="beaker-particle-pair-badge" id="beakerParticlePairBadge" aria-label="İncelenen tepkime">' + item(r1) + '<span class="pair-badge-plus" aria-hidden="true">+</span>' + item(r2) + '</div>';
 }
function panelHTML(state){const p=state.particleInspection;return pairBadgeHTML(state)+'<aside class="bench-dock beaker-particle-panel" id="benchDock" aria-label="Tanecik inceleme kontrolleri"><div class="beaker-particle-scroll"><header class="dock-header"><span class="dock-badge">TANECİK GÖRÜNÜMÜ</span><p class="dock-subtext">Kartlar, beherlerdeki tanecik türlerini gösterir; karışım kartı aktarım sonunda ortada birleşir. Tanecik ve su sayıları temsilidir. Boyutlar ve süreler ölçekli değildir; hareketler yavaşlatılmıştır.</p></header><p class="beaker-particle-phase" id="particleInspectionPhase" role="status">Tanecik modelleri hazırlanıyor…</p>'+buttons(p.view)+'<div class="beaker-particle-timeline"'+(p.view==='before'?' hidden':'')+'><label for="particleInspectionTime">Tepkimeyi incele</label><input id="particleInspectionTime" type="range" min="0" max="1600" value="0" step="1" aria-label="Tanecik gösteriminin ilerlemesi"></div></div><button type="button" class="mebi-btn mebi-btn-primary dock-btn-full" data-action="closeParticleInspection">'+(p.returnScreen==='model'?'Model kartına dön':p.returnScreen==='card'?'Açıklama kartına dön':'Gözlem kartına dön')+'</button></aside>'+'<div class="beaker-particle-legends" id="beakerParticleLegends" aria-label="Etiketli örnek tanecik modelleri"><section class="beaker-particle-legend" data-particle-legend="left"></section><section class="beaker-particle-legend" data-particle-legend="right"></section></div>'}
 function paint(state,summary){const p=state.particleInspection;if(!p)return;const normal=document.getElementById('particleNormalButton');if(normal){normal.textContent=p.micro?'Normal görünüm':'Tanecik görünümü';normal.setAttribute('aria-pressed',String(!p.micro))}if(summary){const phase=document.getElementById('particleInspectionPhase'),range=document.getElementById('particleInspectionTime');if(phase&&phase.textContent!==summary.phase)phase.textContent=summary.phase;if(range){range.value=Math.round(summary.time*100);range.setAttribute('aria-valuetext',summary.phase)}}}
 function wire(state){const range=document.getElementById('particleInspectionTime');if(range)range.addEventListener('input',()=>window.TepkimeArenasi.dispatch('seekParticleInspection',Number(range.value)/100));paint(state)}
 window.MebiParticleInspection={eligible,buttons,panelHTML,paint,wire};
})(window);
