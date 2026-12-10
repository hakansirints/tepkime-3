/* Decision/justification contracts, original-record protection and local persistence. */
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),storage=new Map();
function setup(blockStorage=false){
 const c={console,document:{getElementById(){return null},querySelectorAll(){return[]}},localStorage:{getItem(key){if(blockStorage)throw Error('blocked');return storage.get(key)||null},setItem(key,value){if(blockStorage)throw Error('blocked');storage.set(key,String(value))}}};c.window=c;
 vm.createContext(c);for(const file of ['data.js','stoichiometry.js','prediction.js'])vm.runInContext(fs.readFileSync(path.join(root,'js',file),'utf8'),c,{filename:file});c.MebiSVG={icon(){return ''}};
 const state={screen:'lab',labStep:'predict',selectedSlot1:'NaHCO3',selectedSlot2:'HCl',activeReaction:c.MebiData.getReaction('NaHCO3','HCl')};c.MebiPrediction.reset(state);
 return{p:c.MebiPrediction,state,c};
}
const {p,state}=setup();
assert.equal(p.complete(state),0);assert.equal(p.save(state),false);assert.equal(p.begin(state),false);
assert.equal(p.setChoice(state,'invalid:yes'),false);assert.equal(p.setChoice(state,'gas:invalid'),false);
p.setChoice(state,'gas:yes');p.setReason(state,'gas','Ön bilgime göre gaz bekliyorum.');
p.toggleNone(state);assert(p.questions.every(item=>state.predictionAnswers[item.key].choice===(item.key==='temp'?'flat':'no')),'Hiçbiri = no gas/solid/colour and no noticeable temperature change');
assert.equal(state.predictionAnswers.gas.reason,'Ön bilgime göre gaz bekliyorum.');
p.toggleNone(state);assert.equal(state.predictionAnswers.gas.choice,'yes');assert.equal(state.predictionAnswers.color.choice,null);
assert.equal(p.questions.map(q=>q.key).join(','),'gas,precipitate,color,temp','Temperature is asked once');assert.equal(p.setChoice(state,'temp:yes'),false);assert.equal(p.setChoice(state,'tempRise:yes'),false);
for(const item of p.questions){p.setChoice(state,item.key+':unsure');p.setReason(state,item.key,'Bu konuda hangi bilginin gerekli olduğundan emin değilim.');}
p.setReason(state,'gas',' '.repeat(20));assert.equal(p.complete(state),3);assert.equal(p.save(state),false);
p.setReason(state,'gas','<img src=x onerror=alert(1)> & gerekçem');
// One temperature answer is stored with tempRise / tempFall derived for the observation comparison.
for(const [choice,rise,fall] of [['up','yes','no'],['down','no','yes'],['flat','no','no']]){p.setChoice(state,'temp:'+choice);assert.equal(state.predictionAnswers.temp.choice,choice);assert(p.save(state));assert.equal(state.predictionRecord.answers.tempRise.choice,rise);assert.equal(state.predictionRecord.answers.tempFall.choice,fall);assert.equal(state.predictionRecord.answers.tempRise.reason,state.predictionRecord.answers.temp.reason);p.edit(state);}
p.setChoice(state,'temp:unsure');
assert.equal(p.complete(state),4);assert.equal(p.save(state),true);assert.equal(state.labStep,'predictionSaved');assert.equal(state.predictionRecord.startedAt,null);
assert.equal(p.matches(state),false,'Uncertainty is preserved and not graded as an incorrect Yes/No');
const id=state.predictionRecord.id,created=state.predictionRecord.createdAt;
assert(p.render(state).includes('&lt;img'));assert(!p.render(state).includes('<img src=x'));
assert.equal(p.edit(state),true);p.setReason(state,'gas','x'.repeat(300));assert.equal(state.predictionAnswers.gas.reason.length,240);assert.equal(p.save(state),true);
assert.equal(state.predictionRecord.id,id);assert.equal(state.predictionRecord.createdAt,created);assert.equal(JSON.parse([...storage.values()][0]).length,1,'Editing before the experiment updates the same record');
const savedReference=state.predictionRecord;
assert.equal(p.begin(state),true);assert.equal(state.labStep,'ready');assert(state.predictionRecord.startedAt);
const snapshot=JSON.stringify(state.predictionRecord);
assert.equal(p.edit(state),false);assert.equal(p.setReason(state,'gas','Changed after experiment'),false);assert.equal(p.setChoice(state,'gas:no'),false);assert.equal(p.toggleNone(state),false);assert.equal(p.save(state),false);assert.equal(p.begin(state),false);
savedReference.answers.gas.reason='Mutated old reference';assert.equal(JSON.stringify(state.predictionRecord),snapshot);
state.predictionAnswers.gas.reason='Changed mutable draft';assert.equal(JSON.stringify(state.predictionRecord),snapshot);
assert.equal(JSON.stringify(JSON.parse([...storage.values()][0])[0]),snapshot);
// A restored pre-start state cannot edit a record which has already started.
const stale={...state,labStep:'predict',predictionRecord:{...state.predictionRecord,startedAt:null}};assert.equal(p.setChoice(stale,'gas:no'),false);
const storedBeforeReload=storage.get('tepkime_arenasi_predictions_v1');
const reloaded=setup();assert(!reloaded.p.render(reloaded.state).includes('Bu tarayıcıdaki tahmin kayıtları'));
assert.equal(storage.get('tepkime_arenasi_predictions_v1'),storedBeforeReload,'Hiding history preserves saved predictions');
// The answer key uses the explicit noticeable threshold (|ΔT| ≥ 1,0 °C), not any numerical difference.
const D=reloaded.c.MebiData;
assert.equal(p.outcomes(D.getReaction('HCl','NaHCO3')).tempFall,true,'−1,2 °C is a noticeable fall');
assert.equal(p.outcomes(D.getReaction('HCl','Na2CO3')).tempRise,true,'+1,4 °C is a noticeable rise');
const neutral=p.outcomes(D.getReaction('HCl','NaOH'));
assert.equal(neutral.tempRise,false,'+0,7 °C lies within the measurement uncertainty');assert.equal(neutral.tempFall,false);
assert.equal(p.outcomes({obs:[],tempInit:22,tempFinal:22.5}).tempRise,false,'22,0 → 22,5 °C is below the threshold');
assert.equal(p.outcomes({obs:[],tempInit:22,tempFinal:23,hasTempRise:true}).tempRise,true);
assert.equal(p.outcomes({obs:['none'],tempInit:22,tempFinal:22}).tempRise,false);
for(const item of p.items)state.predictionRecord.answers[item.key].choice='no';state.predictionRecord.answers.gas.choice='no';
assert.equal(p.feedbackHTML,undefined,'the old green/red comparison is gone; the neutral observation table compares');
const blocked=setup(true);for(const item of blocked.p.questions){blocked.p.setChoice(blocked.state,item.key+':unsure');blocked.p.setReason(blocked.state,item.key,'Bu bilgiye henüz sahip değilim.');}
assert.equal(blocked.p.save(blocked.state),true);assert.equal(blocked.state.predictionStorageError,true);assert.equal(blocked.p.begin(blocked.state),true);assert.equal(blocked.p.edit(blocked.state),false);
// Manual decisions and reasons remain saveable for every supported pair.
const manual=setup(),reagents=manual.c.MebiData.REAGENTS;
let pairs=0;
for(const a of reagents)for(const b of reagents){
 if(a.id===b.id)continue;
 const s={screen:'lab',labStep:'predict',selectedSlot1:a.id,selectedSlot2:b.id,activeReaction:manual.c.MebiData.getReaction(a.id,b.id)};
 manual.p.reset(s);
 for(const item of manual.p.questions){manual.p.setChoice(s,item.key+':unsure');manual.p.setReason(s,item.key,'Bu belirtiyi deneyde gözlemleyerek değerlendireceğim.');}
 const actual=manual.p.outcomes(s.activeReaction);
 for(const item of manual.p.questions){const answer=s.predictionAnswers[item.key];assert.equal(answer.choice,'unsure');assert(answer.reason.trim());assert(answer.reason.length<=240);assert(!/test|tes amaçlı/i.test(answer.reason));}
 assert.equal(manual.p.complete(s),4);assert.equal(s.predictionRecord,null);
 assert(!/id="beginExperimentButton"[^>]* disabled/.test(manual.p.render(s)));
 assert(manual.p.save(s));assert(!manual.p.matches(s));
 const html=manual.p.render(s);assert.equal((html.match(/class="prediction-row"/g)||[]).length,3);assert.equal((html.match(/data-arg="temp:/g)||[]).length,4);assert(html.includes('Belirgin değişmez'));assert(!html.includes('Tahmin kaydın hazır'));
 assert(html.includes('Tahminin kaydedildi. Deneyden sonra kendi gözleminle karşılaştıracaksın.'));assert(!/id="beginExperimentButton"[^>]* disabled/.test(html));
 manual.p.setReason(s,'gas',s.predictionAnswers.gas.reason+' ');assert.equal(s.labStep,'predict');assert(!manual.p.begin(s));
 assert(manual.p.save(s));manual.p.setChoice(s,'gas:'+(actual.gas?'no':'yes'));assert.equal(s.labStep,'predict');assert(!manual.p.begin(s));
 pairs++;
}
console.log(JSON.stringify({passed:true,pairs,checks:'Four decisions (single temperature question) and reasons; all pairs preserve manually entered uncertainty; inline save confirmation and unchanged form; edits invalidate experiment continuation; save/edit/start and original record protection; local persistence and unavailable storage'},null,2));
