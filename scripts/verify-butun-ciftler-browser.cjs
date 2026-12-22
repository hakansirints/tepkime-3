/* Every learning card of all 66 pairs accepts short, reaction-specific answers (scripts/test-fill.js),
   from the prediction to the balanced equation. */
const proj=require('node:path').join(__dirname,'..');
const path=require('node:path'),os=require('node:os'),fs=require('node:fs');
let pw;try{pw=require('playwright')}catch{pw=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))}
(async()=>{
 const root=path.resolve(proj);
 const server=require('node:http').createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://x').pathname));fs.readFile(file,(err,body)=>{res.writeHead(err?404:200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream'});res.end(err?'':body)})});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));server.unref();const base='http://127.0.0.1:'+server.address().port+'/index.html';
 const browser=await pw.chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',args:['--enable-webgl','--ignore-gpu-blocklist']});
 const page=await browser.newPage({viewport:{width:1366,height:768}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript({path:path.join(__dirname,'test-fill.js')});
 await page.addInitScript(()=>{localStorage.setItem('mebi_hide_welcome_modal','true')});
 await page.goto(base,{waitUntil:'networkidle'});await page.waitForFunction(()=>window.TepkimeArenasi&&window.LabScene?.available&&window.MebiExplanationModel&&window.MebiTestFill);
 const only=process.argv[2];
 const ids=await page.evaluate(()=>MebiData.REAGENTS.map(r=>r.id));
 const problems=[],out=[];
 for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++){
  const a=ids[i],b=ids[j];if(only&&!(only.includes(a)&&only.includes(b)))continue;
  const r=await page.evaluate(async([a,b])=>{
   const A=TepkimeArenasi,d=(x,g)=>A.dispatch(x,g),S=()=>A.state,log={pair:a+'+'+b,issues:[]};
   localStorage.clear();localStorage.setItem('mebi_hide_welcome_modal','true');
   d('goPool');d('resetPool');d('clickReagent',a);d('clickReagent',b);d('closeSafetyNotice');
   await new Promise(r=>{const t=setInterval(()=>{if(!S().isFilling){clearInterval(t);r()}},30)});
   d('startExperiment');
   MebiTestFill.fill();log.pred=JSON.parse(JSON.stringify(S().predictionAnswers));
   if(!d('savePrediction')&&S().labStep!=='predictionSaved')log.issues.push('prediction not saved: '+S().predictionMessage);
   d('beginExperiment');
   const s=S();s.labStep='observed';s.poured=true;s.experiment.transfer=1;s.currentTemp=s.activeReaction.tempFinal;MebiObservation.reset(s);A.render(false);
   await new Promise(r=>setTimeout(r,450));
   MebiTestFill.fill();const o=MebiObservation.get(S());log.note=o.note;
   d('saveObservation');if(!o.record)log.issues.push('observation not saved: '+o.message);
   d('setObservationTab','compare');MebiTestFill.fill();log.refl=MebiObservation.get(S()).reflection;
   d('toCard');MebiTestFill.fill();log.expl=MebiExplanation.get(S()).html;log.change=MebiExplanation.get(S()).changeType;
   if(!MebiExplanation.save(S()))log.issues.push('explanation not saved: '+MebiExplanation.get(S()).message);
   d('toModel');if(S().screen!=='model')log.issues.push('not on model: '+S().screen);
   MebiTestFill.fill();
   if(MebiNonReaction.scenario(S())){const v=MebiNonReaction.validate(S());if(!v.valid)log.issues.push('nonreaction invalid '+JSON.stringify(v));log.model='nonreaction'}
   else{const v=MebiModel.validate?MebiModel.validate(S()):null;const sum=MebiModel.summary?MebiModel.summary(S()):null;
     log.modelCheck=MebiModel.check(S());if(!log.modelCheck)log.issues.push('model check failed: '+MebiModel.get(S()).message);
     MebiModel.setSubView(S(),'equation');MebiTestFill.fill();const ev=MebiModel.equationVerdict(S());log.eq=ev.code;if(!ev.ok)log.issues.push('equation '+ev.code+': '+ev.message)}
   return log;
  },[a,b]);
  out.push(r);if(r.issues.length)problems.push(r.pair+': '+r.issues.join(' | '));
 }
 await browser.close();
 console.log('pairs',out.length,'problems',problems.length);problems.forEach(p=>console.log(p));if(errors.length)console.log('errors',errors.slice(0,5));
 if(problems.length||errors.length||out.length!==66){console.error('verify-butun-ciftler-browser: FAIL');process.exit(1)}
 console.log('verify-butun-ciftler-browser: PASS');
})().catch(e=>{console.error(e);process.exit(1)});
