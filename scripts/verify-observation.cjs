const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const storage=new Map();let failWrites=false;
const context=vm.createContext({console,Date,Math,localStorage:{getItem:k=>storage.get(k)||null,setItem(k,v){if(failWrites)throw Error('Quota exceeded');storage.set(k,String(v));}}});context.window=context;
for(const file of ['data.js','stoichiometry.js','svg-models.js','prediction.js','experiment.js','observation.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,'../js',file),'utf8'),context,{filename:file});
const p=context.MebiPrediction,o=context.MebiObservation,e=context.MebiExperiment;
const state={screen:'lab',labStep:'predict',selectedSlot1:'HCl',selectedSlot2:'NaOH',activeReaction:context.MebiData.getReaction('HCl','NaOH'),currentTemp:55.5,poured:false};
p.reset(state);e.reset(state,false);o.reset(state);
p.questions.forEach(i=>{p.setChoice(state,i.key+':'+(i.key==='temp'?'up':'yes'));p.setReason(state,i.key,'Önceki bilgilerime göre değerlendiriyorum.');});assert(p.save(state));assert(p.begin(state));
const originalPrediction=JSON.stringify(state.predictionRecord);
assert.equal(o.setChoice(state,'gas:yes'),false);assert.equal(o.save(state),false,'Cannot save an observation before the experiment');assert.equal(o.showLab(state,true),false);
state.labStep='observed';state.poured=true;state.experiment.transfer=1;
assert.equal(o.get(state).labVisible,false,'The main observation card opens by default');assert(o.showLab(state,true));assert(o.showLab(state,false));assert(o.render(state).includes('id="observationCard"'));assert(!o.render(state).includes('id="benchDock"'));
assert.equal(o.complete(state),0);assert(!o.render(state).includes('observation-comparison-head'));assert.equal(o.setTab(state,'compare'),false);assert.equal(o.save(state),false);assert(o.get(state).message.includes('Her belirti'));
assert.equal(o.setChoice(state,'invalid:yes'),false);assert.equal(o.setChoice(state,'gas:invalid'),false);
p.items.forEach(i=>assert(o.setChoice(state,i.key+':no')));assert.equal(o.complete(state),4,'Temperature is one observation row, as in the prediction');assert.equal(o.save(state),false,'A common evidence note is required');
o.setNote(state,'   ');assert.equal(o.save(state),false);
// One temperature answer (Arttı / Azaldı / Belirgin değişmedi / Emin değilim) derives the two stored fields.
assert.equal(o.setChoice(state,'temp:yes'),false);assert.equal(o.setChoice(state,'temp:sideways'),false);
for(const [choice,rise,fall] of [['up','yes','no'],['down','no','yes'],['unsure','unsure','unsure'],['flat','no','no']]){assert(o.setChoice(state,'temp:'+choice));const a=o.get(state).answers;assert.deepEqual([a.temp,a.tempRise,a.tempFall],[choice,rise,fall]);}
assert(o.render(state).includes('data-observation-control="temp-flat"')&&!o.render(state).includes('data-observation-control="tempRise-yes"'),'The observation card shows one temperature row');
assert(o.render(state).includes(p.questions.find(q=>q.key==='temp').detail),'Same temperature wording as the prediction card');
assert.equal((o.render(state).match(/data-observation-hint="/g)||[]).length,5,'Five observation-language starters under the note');assert(!/koku/i.test(o.render(state)),'No smell starter: students do not smell laboratory chemicals');
assert(o.render(state).includes('prediction-pair is-chips'),'Reagent chips in the observation header');
// Older callers that set the two rows still cannot record both a rise and a fall.
o.setChoice(state,'tempRise:yes');o.setChoice(state,'tempFall:yes');assert.equal(o.get(state).answers.tempRise,null);assert.equal(o.get(state).answers.temp,'down');o.setChoice(state,'temp:flat');o.setChoice(state,'solidEnd:no');
o.setNote(state,'<script>unsafe</script> Kabarcık görmedim.');assert(o.render(state).includes('&lt;script&gt;unsafe&lt;/script&gt;'));
// Job 4: the record needs the student's two thermometer readings (taken at the bench).
assert.equal(o.save(state),false,'No record without the thermometer readings');assert(o.get(state).message.includes('termometreden oku'));
e.reading(state).initial={value:22,tries:1};e.reading(state).final={value:55,tries:2};
assert(o.save(state));assert.deepEqual(JSON.parse(JSON.stringify(o.get(state).record.temperature.read)),{initial:22,final:55,tries:{initial:1,final:2}},'The student readings are kept');assert.equal(o.get(state).tab,'observe');assert(o.render(state).includes('id="saveAndProceedButton"'));assert(!o.render(state).includes('observation-tabs'));assert(o.setTab(state,'compare'));assert.equal(state.labStep,'observed');assert.equal(o.get(state).record.temperature.final,55.5,'Capture the observed thermometer, not the scenario target');
assert.equal(o.get(state).record.answers.tempRise,'no','Never replace a student response with the model outcome');assert.equal(o.get(state).record.predictionId,state.predictionRecord.id);assert.equal(o.get(state).record.quantities.volume,100);
const firstRecord=JSON.stringify(o.get(state).record),firstId=o.get(state).attemptId;
assert(o.setTab(state,'observe'));assert(!o.render(state).includes(' readonly'));assert(!o.render(state).includes('data-observation-control="save" disabled'));
assert.equal(o.setChoice(state,'gas:yes'),true);assert.equal(o.setNote(state,'Düzenlenen gözlem notu'),true);
assert(o.setTab(state,'compare'));assert.equal(o.get(state).record.answers.gas,'yes');assert.equal(o.get(state).record.note,'Düzenlenen gözlem notu');
assert.equal(o.saveReflection(state),false);o.setReflection(state,'Termometre verisiyle ilk tahminimi karşılaştırdım.');assert(o.saveReflection(state));assert.equal(o.get(state).reflectionSaved,true);
const updatedRecord=JSON.stringify(o.get(state).record);assert.equal(JSON.stringify(state.predictionRecord),originalPrediction);
o.get(state).record=null;o.get(state);assert.equal(JSON.stringify(o.get(state).record),updatedRecord,'A restored navigation snapshot reloads the updated record');
o.reset(state);assert.notEqual(o.get(state).attemptId,firstId);assert.equal(o.complete(state),0);assert.equal(o.get(state).record,null);assert.equal(JSON.parse(storage.get('tepkime_arenasi_observations_v1')).length,1,'Restart keeps previous local records');
[...p.items,{key:'solidEnd'}].forEach(i=>o.setChoice(state,i.key+':unsure'));o.setNote(state,'İkinci denememde bulgulardan emin değilim.');assert(o.save(state));assert(o.setTab(state,'compare'));assert(o.render(state).includes('Gözlemimden emin değilim'));assert.equal(JSON.parse(storage.get('tepkime_arenasi_observations_v1')).length,2);
o.reset(state);failWrites=true;[...p.items,{key:'solidEnd'}].forEach(i=>o.setChoice(state,i.key+':no'));o.setNote(state,'Bu denemede gözlemimi kaydettim.');assert(o.save(state));assert.equal(o.get(state).storageError,true);assert(o.render(state).includes('kalıcı kayıt yapılamadı'));assert(o.get(state).record,'Storage failure must not lose the current session record');
// "Renk nerede değişti?": asked only after a seen colour change; solution and precipitate together, "unsure" alone.
failWrites=false;o.reset(state);[...p.items,{key:'solidEnd'}].forEach(i=>o.setChoice(state,i.key+':no'));o.setNote(state,'Renk değişimini inceledim.');
assert(!o.render(state).includes('observation-where-row'),'No follow-up while the colour row is not "Gözledim"');assert.equal(o.setChoice(state,'colorWhere:solution'),false,'Where needs a seen colour change');
o.setChoice(state,'color:yes');assert(o.render(state).includes('data-observation-control="colorWhere-precipitate"'),'Follow-up opens under the colour row');
assert.equal(o.save(state),false,'A seen colour change needs a place');assert(o.get(state).message.includes('Renk nerede'));assert(o.get(state).errors.rows.color);
assert(o.setChoice(state,'colorWhere:solution'));assert(o.setChoice(state,'colorWhere:precipitate'));assert.deepEqual([...o.get(state).answers.colorWhere],['solution','precipitate'],'Both places may be chosen');
assert(o.setChoice(state,'colorWhere:unsure'));assert.deepEqual([...o.get(state).answers.colorWhere],['unsure'],'"Emin değilim" stands alone');
assert(o.setChoice(state,'colorWhere:precipitate'));assert.deepEqual([...o.get(state).answers.colorWhere],['precipitate']);
assert(o.save(state));assert.deepEqual([...o.get(state).record.answers.colorWhere],['precipitate']);
assert.equal(o.answerSummary(o.get(state).record).find(r=>r.key==='color').brief,'gördüm · renkli çökelti');
assert(o.setTab(state,'compare'));assert(o.render(state).includes('class="cmp-where">renkli çökelti'),'Comparison names where the colour was seen');
assert(o.setTab(state,'observe'));o.setChoice(state,'color:no');assert.equal(o.get(state).answers.colorWhere,undefined,'Changing the colour answer clears the place');
// Answer key: where each reaction shows its colour.
const W=(a,b,c)=>[...context.MebiData.colorWhere(context.MebiData.getReaction(a,b,c))];
assert.deepEqual(W('KI','Pb(NO3)2'),['precipitate'],'PbI₂: yellow solid, colourless liquid');assert.deepEqual(W('Cu(NO3)2','KI'),['solution'],'I₂ colours the solution; CuI is white');
assert.deepEqual(W('H2O2','KI'),['solution']);assert.deepEqual(W('Cu(NO3)2','HCl','concentrated'),['solution']);assert.deepEqual(W('AgNO3','HCl'),[],'White AgCl: no colour change');
assert.deepEqual(W('Cu(NO3)2','NH3','excess'),['solution','precipitate'],'NH₃ onto Cu²⁺: transient blue solid, then deep blue solution');assert.deepEqual(W('NH3','Cu(NO3)2','excess'),['solution'],'Cu²⁺ into excess NH₃: no precipitate');
assert.deepEqual([...p.outcomes(context.MebiData.getReaction('KI','Pb(NO3)2')).colorWhere],['precipitate'],'Outcomes carry the place');
// Teacher review: a solid that forms and dissolves again is told apart from one that stays.
for(const [a,b,c,during,end] of [['Cu(NO3)2','NH3','excess',true,false],['AgNO3','NH3','excess',true,false],['AgNO3','HCl',undefined,false,true],['KI','Pb(NO3)2',undefined,false,true]]){const r=context.MebiData.getReaction(a,b,c);assert.equal(!!r.solidTransient,during,a+' + '+b+': transient solid');assert.equal(!!r.solidEnd,end,a+' + '+b+': solid at the end');}
console.log(JSON.stringify({passed:true,checks:['colour follow-up: solution / coloured precipitate','experiment completion guard','blank form and evidence validation','temperature contradiction','student answers distinct from model outcomes','actual thermometer snapshot','escaped free text','original prediction protection','local persistence and restored navigation','reflection without overwriting observation','separate restart attempts','storage failure fallback']}));
