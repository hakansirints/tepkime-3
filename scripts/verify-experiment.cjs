const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),context={console,document:{querySelector(){return null},querySelectorAll(){return[]},getElementById(){return null}}};context.window=context;vm.createContext(context);
for(const file of ['data.js','stoichiometry.js','experiment.js'])vm.runInContext(fs.readFileSync(path.join(root,'js',file),'utf8'),context,{filename:file});
const e=context.MebiExperiment,data=context.MebiData;
assert.equal(e.defaults.solutionMl,50);
for(const [id,grams]of Object.entries({NaHCO3:1,CaCO3:1,Na2CO3:1}))assert.equal(e.initialAmount(id).solidGrams,grams);
assert(Math.abs(e.initialAmount('HCl').moles-.005)<1e-12);
for(const [id,molarMass] of Object.entries({NaHCO3:84.01,CaCO3:100.09,Na2CO3:105.99}))assert(Math.abs(e.initialAmount(id).moles*molarMass-1)<1e-12);
assert(Object.isFrozen(e.defaults.solidGrams));
const state={screen:'lab',labStep:'ready',selectedSlot1:'HCl',selectedSlot2:'NaOH'};
// Job 4: the initial thermometer reading comes first; nothing opens or pours before it.
const readI=s=>{e.reading(s).initial={value:22,tries:1};};
e.reset(state);assert.equal(e.needsInitialReading(state),true);assert.equal(e.request(state,'manual'),false);assert.equal(state.experiment.safetyOpen,false,'No safety card before the initial reading');assert.equal(e.startManual(state),false);assert.equal(e.startAuto(state),false);
readI(state);assert.equal(e.request(state,'manual'),false);assert.equal(state.experiment.safetyOpen,true);assert.equal(e.startManual(state),false);assert.equal(e.accept(state),null);e.toggleAllSafetyItems(state);assert.equal(e.accept(state),'manual');assert(e.startManual(state));
e.scrub(state,.20);for(let i=0;i<30;i++)e.advance(state,.02);assert.equal(state.experiment.transfer,0,'Approach alone does not transfer');
e.scrub(state,.48);for(let i=0;i<25;i++)e.advance(state,.02);const partial=state.experiment.transfer;assert(partial>0&&partial<1);
e.scrub(state,0);for(let i=0;i<40;i++)e.advance(state,.02);const paused=state.experiment.transfer;for(let i=0;i<20;i++)e.advance(state,.02);assert.equal(state.experiment.transfer,paused,'Rewinding stops transfer and never unmixes material');assert(paused>=partial);
e.release(state);for(let i=0;i<40;i++)assert.equal(e.advance(state,.02),false);assert.equal(state.experiment.mode,'idle');assert.equal(state.experiment.path,0);assert.equal(state.experiment.transfer,paused,'Return preserves inventory');
const run=state.experiment.run;e.reset(state,true);assert(state.experiment.run!==run);assert.equal(state.experiment.safetyAccepted,false,'A new run always requires the reminder');assert.equal(state.experiment.transfer,0);assert.equal(e.needsInitialReading(state),true,'A restart asks for a new reading');readI(state);assert.equal(e.request(state,'manual'),false);e.toggleAllSafetyItems(state);e.accept(state);
assert(e.startManual(state));e.scrub(state,.80);for(let i=0;i<160;i++)e.advance(state,.02);assert.equal(state.experiment.transfer,1,'A full manual pour is easy to finish');assert.equal(state.experiment.mode,'manual');e.scrub(state,0);for(let i=0;i<40;i++)e.advance(state,.02);assert.equal(state.experiment.transfer,1);e.release(state);let completed=0;for(let i=0;i<60;i++)if(e.advance(state,.02))completed++;assert.equal(completed,1,'Completion is emitted once and only after returning');
// Exact original keyframes, shared between the button and manual timeline.
assert.equal(e.sample(0).angle,0);assert.equal(e.sample(.22).angle,.8);assert.equal(e.sample(.8).angle,1.32);assert.equal(e.sample(1).angle,0);
const original=p=>{const ease=x=>.5-Math.cos(Math.max(0,Math.min(1,x))*Math.PI)/2;return p<.22?ease(p/.22)*.80:p<.80?.80+.52*ease((p-.22)/.58):1.32*(1-ease((p-.8)/.2));};
for(let i=0;i<=100;i++)assert(Math.abs(e.sample(i/100).angle-original(i/100))<1e-12);
state.selectedSlot2='NaHCO3';e.reset(state);readI(state);e.request(state,'manual');e.toggleAllSafetyItems(state);e.accept(state);assert(e.startManual(state));e.scrub(state,.5);for(let i=0;i<40;i++)e.advance(state,.02);assert.equal(state.experiment.transfer,0,'Solids first slide toward the lip before leaving');e.scrub(state,.8);for(let i=0;i<160;i++)e.advance(state,.02);assert.equal(state.experiment.transfer,1,'The inverted vessel can completely empty');assert(e.sample(.8,true).angle>Math.PI/2);assert.equal(e.sample(.57,true).fraction,0,'Smaller solid samples reach the lip before transfer begins');
let cases=0;
for(const a of data.REAGENTS)for(const b of data.REAGENTS){if(a===b)continue;state.selectedSlot1=a.id;state.selectedSlot2=b.id;e.reset(state);for(const f of [0,.25,.5,1]){state.experiment.transfer=f;const q=e.quantities(state);assert.equal(q.volume+q.remainingMl,(a.solid?0:50)+(b.solid?0:50));assert(Math.abs(q.inputGrams+q.remainingGrams-(e.initialAmount(a).solidGrams+e.initialAmount(b).solidGrams))<1e-12);if(!a.solid&&q.volume)assert(Math.abs(q.concentration1*q.volume-5)<1e-12);if(!b.solid&&q.volume)assert(Math.abs(q.concentration2*q.volume-5*f)<1e-12);if(b.solid)assert.equal(q.sourceConcentration,null);}cases++;}
state.selectedSlot1='HCl';state.selectedSlot2='NaOH';e.reset(state);readI(state);e.request(state,'auto');e.toggleAllSafetyItems(state);e.accept(state);state.experiment.transfer=.4;assert(e.startAuto(state));let done=0;for(let i=0;i<270;i++)if(e.advance(state,.02))done++;assert.equal(done,1);assert.equal(state.experiment.transfer,1);assert.equal(state.experiment.path,0);const q=e.quantities(state);assert.equal(q.volume,100);assert.equal(q.concentration1,.05);assert.equal(q.concentration2,.05);assert.equal(q.sourceConcentration,null);
context.MebiSVG={icon:()=>''};state.activeReaction=data.getReaction('HCl','NaOH');
// Trend uses the same noticeable threshold (|ΔT| ≥ 1,0 °C) as the observation answer key.
for(const [current,delta,trend] of [[22,0,'Sabit'],[22.5,0.5,'Belirgin değişim yok'],[21.1,-0.9,'Belirgin değişim yok'],[23,1,'↑ Artış'],[18,-4,'↓ Düşüş']]){
 state.currentTemp=current;const t=e.temperature(state);assert.equal(t.current,current);assert.equal(t.delta,delta);assert.equal(t.trend,trend);
 assert.equal(t.minimum,0);assert.equal(t.maximum,100);assert.equal(t.startPercent,22);assert(t.currentPercent>0);assert(Math.abs(t.currentPercent-current/t.maximum*100)<1e-9);
 // Job 4: the bench panel never prints the thermometer value; it shows the student's readings.
 const html=e.cardHTML(state);assert(!html.includes('data-experiment-meter="temperature"'));assert(html.includes('experiment-read-cells'));assert(!html.includes('<details'));assert(!html.includes('experiment-model-conditions'));assert(!html.includes('100 mL Beherler'));
}
for (const pair of [['HCl','NaOH'], ['NaOH','HCl']]) {
 state.selectedSlot1=pair[0];state.selectedSlot2=pair[1];state.activeReaction=data.getReaction(...pair);
 state.labStep='ready';state.currentTemp=state.activeReaction.tempInit;
 assert(!e.cardHTML(state).includes('Model tahmini'));
 state.labStep='observed';state.currentTemp=state.activeReaction.tempFinal;
 assert.equal(state.activeReaction.tempInit,22);
 // 5 mmol × −55,8 kJ/mol over 100 mL: +0,7 °C, inside the measurement uncertainty.
 assert.equal(state.activeReaction.tempFinal,22.7);
 assert.equal(state.activeReaction.hasTempRise,false);
 assert.deepEqual([...state.activeReaction.obs],['none']);
 assert.equal(e.temperature(state).delta,0.7);
 assert.equal(e.temperature(state).trend,'Belirgin değişim yok');
 assert.match(state.activeReaction.macroProductsText, /belirgin değişim eşiğinin altında/);
 const html=e.cardHTML(state);
 assert(!html.includes('22,7'),'The model value is not printed; the student reads it');
}
// Heat is energy, not a substance: never list it among equation products.
for (const [key, rx] of Object.entries(data.REACTION_PAIRS)) assert.doesNotMatch(rx.eq + rx.products, /\+\s*Isı/, key);
// Every pair takes its temperature from the single heat model; 'temp' follows the threshold.
for (const [key, rx] of Object.entries(data.REACTION_PAIRS)) {
 assert.equal(rx.temperatureEstimated,true,key);
 const d=Math.round((rx.tempFinal-rx.tempInit)*10)/10, noticeable=Math.abs(d)>=1;
 assert.equal(rx.obs.includes('temp'),noticeable,key);assert.equal(rx.hasTempRise,noticeable&&d>0,key);assert.equal(rx.hasTempFall,noticeable&&d<0,key);
 assert(Math.abs(d)<3,key+' stays within a few °C at 5 mmol');
 assert.doesNotMatch(rx.macroProductsText.replace(rx.temperatureText,''),/°C/,key+' card text has no hand-entered temperature');
}
// The warm thermometer style follows the same threshold.
assert.equal(data.showsHeating(data.getReaction('HCl','NaOH')), false);
assert.equal(data.showsHeating(data.getReaction('HCl','NaHCO3')), false);
assert.equal(data.showsHeating(data.getReaction('HCl','Na2CO3')), true);
for (const pair of [['HCl','NaHCO3'], ['NaHCO3','HCl']]) {
 state.selectedSlot1=pair[0];state.selectedSlot2=pair[1];state.activeReaction=data.getReaction(...pair);
 state.labStep='observed';state.currentTemp=state.activeReaction.tempFinal;
 assert.equal(state.activeReaction.tempInit,22);
 // 5 mmol H⁺ + HCO₃⁻ (+12,7 kJ/mol), dissolved CO₂ (−20,3) and 11,9 mmol NaHCO₃ dissolving (+18,7).
 assert.equal(state.activeReaction.tempFinal,20.8);
 assert.equal(state.activeReaction.hasTempRise,false);
 assert.equal(state.activeReaction.hasTempFall,true);
 assert.doesNotMatch(state.activeReaction.eq + state.activeReaction.products, /[Iı]s[ıI]/);
 assert.doesNotMatch(state.activeReaction.netIonic, /⁻\(k\)/);
 assert.match(state.activeReaction.macroProductsText, /artan NaHCO₃/);
 assert.equal(e.temperature(state).trend,'↓ Düşüş');
 const html=e.cardHTML(state);
 assert(!html.includes('20,8'),'The model value is not printed; the student reads it');
}
for (const pair of [['NaHCO3','NaOH'], ['HCl','Na2CO3']]) {
 assert.doesNotMatch(data.getReaction(...pair).netIonic, /[⁻⁺]\(k\)/);
}
for(const a of data.REAGENTS)for(const b of data.REAGENTS){
 if(a===b)continue;
 state.selectedSlot1=a.id;state.selectedSlot2=b.id;state.activeReaction=data.getReaction(a.id,b.id);state.currentTemp=state.activeReaction.tempInit;state.labStep='ready';e.reset(state);
 const html=e.cardHTML(state);
 assert(html.includes('<strong class="experiment-formula">'+a.f+'</strong>')&&html.includes('<strong class="experiment-formula">'+b.f+'</strong>'),'Formula case: '+a.id+' / '+b.id);assert(html.includes('Ölçüm alanı'));assert(!html.includes('Kalan Tepken Miktarını Göstermez'));assert(html.includes('data-layout="vertical"'));
 assert(html.includes('data-experiment-value="'+(a.solid?'initialGrams':'initialMl')+'"'));
 /* tuy entry row: before completion the final reading is a grey placeholder chip, never a value. */assert(html.includes('<span class=\"nt-chip\">Son · tepkimeden sonra</span>')&&!/Son <b>/.test(html),'Final temperature must not be revealed before completion');
 if(a.solid&&b.solid)assert(!html.includes('data-experiment-value="volume"'),'Dry solids have no invented solution volume');
 state.labStep='observed';state.currentTemp=state.activeReaction.tempFinal;
 assert(!/Son <b>/.test(e.cardHTML(state)),'Still blank until the student reads it');
 e.reading(state).initial={value:22};e.reading(state).final={value:23.4};
 const read=e.cardHTML(state);assert(read.includes('Son <b>23,4 °C</b>')&&read.includes('+1,4 °C'),'The student readings and their ΔT');
}
console.log(JSON.stringify({passed:true,cases,checks:['first-action safety gate','original automatic keyframes','manual rewind preserves transfer','partial pause/resume','full manual pour','return before completion','single completion event','restart and run identity','50 mL solutions and 1 g solid samples; conservation at every transfer step','formal input concentrations','automatic completion after partial pour','live temperature increase decrease and no change','always visible concentrations; removed education-model footer','vertical initial/source/mixture card for all 132 pairs','chemical formula case and final temperature timing']}));
