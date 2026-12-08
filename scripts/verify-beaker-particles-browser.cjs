// Particle card: the lab stays macroscopic, the side card draws the particles in 2D (js/beaker-particles.js).
const enterStudentInputs = require('./student-inputs.cjs');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
let pw;try{pw=require('playwright')}catch{pw=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))}
const root=path.resolve(__dirname,'..'),output=path.join(root,'artifacts','beaker-particles-qa');fs.mkdirSync(output,{recursive:true});
(async()=>{
 const server=require('node:http').createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root+path.sep)||file.includes(path.sep+'.git'+path.sep)){res.writeHead(403);return res.end()}fs.readFile(file,(err,body)=>{res.writeHead(err?404:200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp'})[path.extname(file)]||'application/octet-stream'});res.end(err?'Not found':body)})});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));let browser;
 try{
  browser=await pw.chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',args:['--enable-webgl','--ignore-gpu-blocklist']});
  const page=await browser.newPage({viewport:{width:1366,height:768}}),errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));await page.addInitScript(()=>{localStorage.setItem('mebi_hide_welcome_modal','true');localStorage.setItem('mebi_particle_lab','1')});
  await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.LabScene?.available&&window.MebiExplanationModel);
  const dispatch=(action,arg)=>page.evaluate(({action,arg})=>TepkimeArenasi.dispatch(action,arg),{action,arg}),summary=()=>page.evaluate(()=>LabScene.getParticleState());
  const waitTime=n=>page.waitForFunction(n=>{const s=LabScene.getParticleState();return s&&s.time>=n&&s.time<n+.6&&s.panes?.length},n);
  await dispatch('goPool');await dispatch('clickReagent','NH3');await dispatch('clickReagent','HCl');await page.waitForFunction(()=>!TepkimeArenasi.state.isFilling);await dispatch('startExperiment');await enterStudentInputs(page, 'prediction');await dispatch('savePrediction');await dispatch('beginExperiment');
  await page.evaluate(()=>{const s=TepkimeArenasi.state;s.labStep='observed';s.poured=true;s.experiment.transfer=1;s.currentTemp=s.activeReaction.tempFinal;MebiObservation.reset(s);TepkimeArenasi.render(false)});await enterStudentInputs(page, 'observation');await dispatch('saveObservation');await dispatch('setObservationTab','compare');await dispatch('toCard');await enterStudentInputs(page, 'explanation');await dispatch('setExplanationStep',2);await page.locator('#explanationEditor').fill('Taneciklerin yeniden düzenlendiğini düşünüyorum.');
  const records=()=>page.evaluate(()=>JSON.stringify([TepkimeArenasi.state.predictionRecord,TepkimeArenasi.state.observation.record,TepkimeArenasi.state.experiment,TepkimeArenasi.state.currentTemp,TepkimeArenasi.state.explanation.html]));
  await page.waitForTimeout(800);
  const original=await records(),cameraBefore=await page.evaluate(()=>LabScene.getCameraState());assert(!requests.some(url=>url.includes('/beaker-particles.js')),'the particle module loads only on demand');
  await page.locator('[data-action="openParticleInspection"]').first().click();await page.waitForFunction(()=>LabScene.getParticleState()?.renderer==='2d');await dispatch('openParticleInspection','before');await page.waitForFunction(()=>LabScene.getParticleState()?.panes?.length===2);
  // One WebGL canvas for the lab; the particles live in the card's own 2D canvases.
  assert.equal(await page.locator('#labWorld canvas').count(),1);assert.equal(await page.locator('#beakerParticleLegends,.beaker-particle-legend').count(),0);
  assert.equal(await page.locator('.pc-card .pc-win canvas').count(),2);
  let s=await summary();assert(s.balanced&&s.drawnParticles>0&&!s.macroAtomsVisible);assert.equal(s.step,'before');
  // Counts come from the model (stoichiometry): every pane draws what its beaker holds.
  const model=await page.evaluate(()=>{const s=TepkimeArenasi.state;return[MebiExperiment.initialAmount(s.selectedSlot1,s.selectedSlot2),MebiExperiment.initialAmount(s.selectedSlot2,s.selectedSlot1)]});assert.deepEqual(s.startingAmounts,model);
  assert.deepEqual(s.panes.map(p=>Object.values(p.counts).reduce((a,b)=>a+b,0)),s.panes.map(p=>p.drawn));
  const motion=s.motion;await page.waitForFunction(m=>LabScene.getParticleState()?.motion>m+.2,motion);
  assert.match(await page.locator('#particleInspectionPhase').innerText(),/Karıştırmadan önce/);
  // Chips: one per species with its count; tapping one highlights it.
  await page.locator('.pc-chip[data-kind="NH3"]').click();await page.waitForFunction(()=>LabScene.getParticleState()?.focus==='NH3');assert.equal(await page.locator('.pc-chip.is-on').getAttribute('data-kind'),'NH3');await page.locator('.pc-chip[data-kind="NH3"]').click();await page.waitForFunction(()=>LabScene.getParticleState()?.focus===null);
  // Water toggle hides the solvent molecules.
  const withWater=(await summary()).drawnParticles;await page.locator('[data-particle-water="0"]').click();await page.waitForFunction(n=>{const s=LabScene.getParticleState();return s&&!s.showWater&&s.drawnParticles<n},withWater);await page.locator('[data-particle-water="1"]').click();await page.waitForFunction(()=>LabScene.getParticleState()?.showWater);
  // Reaction: one mixture pane; the second beaker enters as the lab pours it; products appear.
  await dispatch('openParticleInspection','reaction');await dispatch('seekParticleInspection',1.7);await waitTime(1.7);s=await summary();assert.equal(s.panes.length,1);assert(s.panes[0].mixture);assert.equal(s.step,'reaction');assert.equal(await page.locator('#particleSummary').isHidden(),true);
  await dispatch('seekParticleInspection',16);await page.waitForFunction(()=>LabScene.getParticleState()?.step==='after');
  assert(await page.locator('#particleSummary').isVisible());assert.equal(await page.locator('.pc-eq p').textContent(),'H₃O⁺(suda) + NH₃(suda) → NH₄⁺(suda) + H₂O(sıvı)');assert(await page.locator('.pc-chip[data-kind="NH4"]').isVisible());assert.equal(await page.locator('.pp-seg button.is-on').getAttribute('data-arg'),'after');
  // Roles stay the student's job until the model step is finished; afterwards the card names them.
  assert.equal(await page.locator('.pc-chip.is-spectator,.pc-chip.is-catalyst').count(),0);assert.doesNotMatch(await page.locator('.pc-card').innerText(),/seyirci|artan|katalizör/);
  await page.evaluate(()=>{TepkimeArenasi.state.particleModel={...(TepkimeArenasi.state.particleModel||{}),equationSaved:true}});await page.waitForSelector('.pc-chip.is-spectator[data-kind="Cl"]');await dispatch('openParticleInspection','after');await page.waitForFunction(()=>/seyirci/.test(document.querySelector('#particleSummary')?.innerText||''));
  await page.evaluate(()=>{TepkimeArenasi.state.particleModel=null});await dispatch('openParticleInspection','after');await page.waitForFunction(()=>!/seyirci/.test(document.querySelector('#particleSummary')?.innerText||'')&&!document.querySelector('.pc-chip.is-spectator'));
  await dispatch('seekParticleInspection',0);await page.waitForFunction(()=>LabScene.getParticleState()?.step==='reaction');assert(await page.locator('#particleSummary').isHidden());
  await dispatch('openParticleInspection','after');await page.waitForFunction(()=>LabScene.getParticleState()?.step==='after');
  await dispatch('openParticleInspection','before');
  const beforeCamera=await page.evaluate(()=>LabScene.getCameraState());await dispatch('openParticleInspection','reaction');await dispatch('seekParticleInspection',16);await page.waitForFunction(()=>LabScene.getParticleState()?.step==='after');s=await summary();assert.deepEqual(s.initialInventory,s.finalInventory);assert.equal(await records(),original);assert.deepEqual(await page.evaluate(()=>LabScene.getCameraState()),beforeCamera);
  let layouts=0;
  for(const [width,height]of[[1440,1000],[1366,768],[1024,768],[844,390],[667,375]])for(const theme of ['light','dark'])for(const step of ['before','reaction','after']){
   await page.setViewportSize({width,height});await page.evaluate(t=>MebiUI.applyTheme(t),theme);await dispatch('openParticleInspection',step);if(step==='reaction')await dispatch('seekParticleInspection',9);
   await page.waitForTimeout(500);await page.waitForFunction(()=>{const pose=LabScene.getCameraState(),last=window.lastPose;window.lastPose=pose;return !!last&&['position','target'].every(key=>pose[key].every((n,i)=>Math.abs(n-last[key][i])<.000001));});
   const card=await page.locator('.pc-card').boundingBox(),m=await summary(),tag=JSON.stringify({width,height,theme,step});
   assert(card.y>=0&&card.y+card.height<=height+1&&card.x+card.width<=width+1,tag);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),tag);
   assert(m.beakerBounds[0].right<=card.x+1&&m.beakerBounds[0].left>=0,'first beaker beside the card '+tag+JSON.stringify(m.beakerBounds));
   if(step==='before')assert(m.beakerBounds[1].right<=card.x+1,'second beaker beside the card '+tag);
   // Card parts follow each other without overlapping; every visible canvas has room.
   const parts=await page.evaluate(()=>[...document.querySelectorAll('.pc-card > *')].filter(el=>el.offsetParent&&getComputedStyle(el).position!=='absolute').map(el=>{const r=el.getBoundingClientRect();return{cls:el.className,top:r.top,bottom:r.bottom}}));
   for(let i=1;i<parts.length;i++)assert(parts[i].top>=parts[i-1].bottom-1,'overlap '+tag+JSON.stringify(parts));
   for(const pane of m.panes.filter(p=>!p.hidden)){assert(pane.height>=60,'canvas height '+tag+JSON.stringify(pane));for(const L of pane.labels)assert(L.x>=0&&L.y>=0&&L.x+L.w<=pane.width+1&&L.y+L.h<=pane.height+1,'label inside '+tag)}
   const tools=await page.locator('#labCameraTools').boundingBox();if(tools)assert(tools.x+tools.width<=card.x+1,'camera tools beside the card '+tag);
   const ret=await page.locator('.pc-card .pp-return').boundingBox();assert(ret.y+ret.height<=card.y+card.height+1,tag);
   if(step==='before'&&height<650){assert.equal(m.panes.filter(p=>!p.hidden).length,1,'phone shows one beaker at a time');await page.locator('[data-particle-tab="1"]').click();await page.waitForFunction(()=>LabScene.getParticleState()?.tab===1);await page.waitForFunction(()=>LabScene.getParticleState()?.panes?.[1]?.drawn>0);await page.locator('[data-particle-tab="0"]').click()}
   if(step!=='reaction'||width===1366||width===667)await page.screenshot({path:path.join(output,step+'-'+width+'-'+theme+'.png')});layouts++;
  }
  // Hidden lab: the card fills the screen, no 3D frame is drawn, the particles keep moving; the choice is remembered.
  let hiddenLayouts=0;
  await page.setViewportSize({width:1366,height:768});await page.locator('.pc-card .pc-lab').click();await page.waitForFunction(()=>document.body.dataset.particleLab==='hidden');
  assert.equal(await page.evaluate(()=>localStorage.getItem('mebi_particle_lab')),'0');assert.equal(await page.locator('.pc-card .pc-lab').getAttribute('aria-pressed'),'false');
  for(const [width,height]of[[1366,768],[1024,768],[667,375]])for(const theme of ['light','dark'])for(const step of ['before','reaction','after']){
   await page.setViewportSize({width,height});await page.evaluate(t=>MebiUI.applyTheme(t),theme);await dispatch('openParticleInspection',step);if(step==='reaction')await dispatch('seekParticleInspection',9);await page.waitForTimeout(400);
   const tag=JSON.stringify({hidden:true,width,height,theme,step}),frames=await page.evaluate(()=>LabScene.getFrameCount()),m0=await summary();await page.waitForTimeout(500);const m=await summary();
   assert.equal(await page.evaluate(()=>LabScene.getFrameCount()),frames,'no 3D frames while the lab is hidden '+tag);assert(m.motion>m0.motion+.2,'particles keep moving '+tag);
   const card=await page.locator('.pc-card').boundingBox();assert(card.width>=Math.min(1180,width-30)-1&&card.x>=0&&card.x+card.width<=width+1&&card.y+card.height<=height+1,'full-width card '+tag);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),tag);assert.equal(await page.locator('#labWorld').evaluate(el=>getComputedStyle(el).visibility),'hidden');
   const visible=m.panes.filter(p=>!p.hidden);for(const pane of visible)assert(pane.height>=60&&pane.width>=120,'canvas size '+tag+JSON.stringify(pane));
   if(step==='before'){assert.equal(visible.length,2,'both beakers side by side '+tag);const [a,b]=await page.locator('.pc-pane').evaluateAll(els=>els.map(e=>e.getBoundingClientRect().toJSON()));assert(b.left>=a.right-1&&Math.abs(a.top-b.top)<2,'panes side by side '+tag)}
   if(step==='after'){const st=await page.locator('.pc-stage').boundingBox(),su=await page.locator('#particleSummary').boundingBox();assert(su.x>=st.x+st.width-1&&su.y<st.y+st.height,'summary beside the canvas '+tag)}
   assert.doesNotMatch(await page.locator('.pc-card').innerText(),/×\s*\d/,'no particle counts '+tag);
   const ret=await page.locator('.pc-card .pp-return').boundingBox();assert(ret.y+ret.height<=card.y+card.height+1,tag);
   if(width===1366||width===667)await page.screenshot({path:path.join(output,'hidden-'+step+'-'+width+'-'+theme+'.png')});hiddenLayouts++;
  }
  // Zoom: buttons, wheel at the cursor, drag to pan, double-click and reset; the motion speed does not depend on the pane width.
  await page.setViewportSize({width:1366,height:768});await page.evaluate(()=>MebiUI.applyTheme('light'));await dispatch('openParticleInspection','before');await page.waitForFunction(()=>LabScene.getParticleState()?.panes?.length===2);
  {const zoom=()=>summary().then(s=>s.panes.map(p=>p.zoom));assert.deepEqual(await zoom(),[1,1]);assert(await page.locator('.pc-pane').first().locator('[data-zoom="out"]').isDisabled());
   await page.locator('.pc-pane').first().locator('[data-zoom="in"]').click();await page.waitForFunction(()=>LabScene.getParticleState().panes[0].zoom>1.4);assert.equal((await zoom())[1],1,'zoom is per pane');
   assert(await page.locator('.pc-pane').first().locator('[data-zoom="reset"]').isVisible());assert.match(await page.locator('.pc-pane').first().locator('.pc-zoom output').innerText(),/1,5×/);
   const win=await page.locator('.pc-pane').nth(1).locator('.pc-win').boundingBox();await page.mouse.move(win.x+win.width*.8,win.y+win.height*.8);for(let i=0;i<20;i++)await page.mouse.wheel(0,-200);
   await page.waitForFunction(()=>LabScene.getParticleState().panes[1].zoom===4);let s=await summary();assert(s.panes[1].view.x>0&&s.panes[1].view.y>0,'wheel zooms towards the cursor');
   const before=s.panes[1].view.x;await page.mouse.move(win.x+win.width/2,win.y+win.height/2);await page.mouse.down();await page.mouse.move(win.x+win.width/2+80,win.y+win.height/2,{steps:5});await page.mouse.up();await page.waitForTimeout(100);s=await summary();assert(s.panes[1].view.x<before,'drag pans the zoomed view');
   assert(s.panes[1].drawn>0);await page.locator('.pc-pane').nth(1).locator('[data-zoom="reset"]').click();await page.waitForFunction(()=>{const p=LabScene.getParticleState().panes[1];return p.zoom===1&&p.view.x===0&&p.view.y===0});
   await page.locator('.pc-pane').first().locator('canvas').dblclick();await page.waitForFunction(()=>LabScene.getParticleState().panes[0].zoom===1);await page.locator('.pc-pane').first().locator('canvas').dblclick();await page.waitForFunction(()=>LabScene.getParticleState().panes[0].zoom>2);
   await dispatch('openParticleInspection','reaction');await page.waitForFunction(()=>LabScene.getParticleState()?.panes?.length===1&&LabScene.getParticleState().panes[0].zoom===1);
   await page.screenshot({path:path.join(output,'zoom-check.png')});}
  // Showing the lab again frames the beakers beside the card.
  await page.setViewportSize({width:1366,height:768});await page.evaluate(()=>MebiUI.applyTheme('light'));await dispatch('openParticleInspection','before');
  await page.locator('.pc-card .pc-lab').click();await page.waitForFunction(()=>document.body.dataset.particleLab==='shown');assert.equal(await page.evaluate(()=>localStorage.getItem('mebi_particle_lab')),'1');
  {const f=await page.evaluate(()=>LabScene.getFrameCount());await page.waitForFunction(f=>LabScene.getFrameCount()>f+3,f);await page.waitForTimeout(900);const card=await page.locator('.pc-card').boundingBox(),m=await summary();assert(m.beakerBounds[1].right<=card.x+1,'beakers beside the card after showing the lab '+JSON.stringify(m.beakerBounds))}
  layouts+=hiddenLayouts;
  await page.setViewportSize({width:1366,height:768});await page.evaluate(()=>MebiUI.applyTheme('light'));await dispatch('closeParticleInspection');await page.waitForTimeout(100);assert.equal(await summary(),null);assert.equal(await records(),original);const restoredCamera=await page.evaluate(()=>LabScene.getCameraState());for(const key of ['position','target'])restoredCamera[key].forEach((n,i)=>assert(Math.abs(n-cameraBefore[key][i])<1e-9));for(const key of ['projection','fov','view','near','minDistance','zoomToCursor'])assert.deepEqual(restoredCamera[key],cameraBefore[key]);assert.equal(await page.locator('#explanationEditor').innerText(),'Taneciklerin yeniden düzenlendiğini düşünüyorum.');
  await dispatch('toModel');await enterStudentInputs(page, 'model');const roles=await page.evaluate(()=>JSON.stringify(TepkimeArenasi.state.particleModel.assignments));await dispatch('openParticleInspection','reaction');await page.waitForFunction(()=>LabScene.getParticleState()?.renderer==='2d');await page.getByRole('button',{name:/model kartına dön/i}).first().click();assert.equal(await page.evaluate(()=>JSON.stringify(TepkimeArenasi.state.particleModel.assignments)),roles);assert(await page.locator('#modelCard').isVisible());assert.equal(await records(),original);
  // Excess NH₃: the hydroxide shows up first, then dissolves into the complex.
  await page.evaluate(()=>{const s=TepkimeArenasi.state;s.selectedSlot1='Cu(NO3)2';s.selectedSlot2='NH3';s.activeReaction=MebiData.getReaction('Cu(NO3)2','NH3');MebiData.setReactionCondition('Cu(NO3)2','NH3','excess');TepkimeArenasi.dispatch('openParticleInspection','reaction')});
  await page.waitForFunction(()=>LabScene.getParticleState()?.pair?.[0]==='Cu(NO3)2');const captions=new Set();let transientSolid=false;
  for(let t=3;t<=15;t+=.5){await dispatch('seekParticleInspection',t);await waitTime(t);const m=await summary();captions.add(m.caption);if(m.panes[0].labels.some(L=>L.text.includes('ara çökelti')))transientSolid=true}
  assert((await summary()).intermediates>0);assert([...captions].some(c=>c.includes('ara çökelti')),[...captions].join(' | '));assert([...captions].some(c=>c.includes('çözünüyor')));assert(transientSolid,'transient precipitate drawn with its label');
  await dispatch('seekParticleInspection',16);await page.waitForFunction(()=>LabScene.getParticleState()?.step==='after');assert.match(await page.locator('.pc-eq p').textContent(),/⇌/);assert(await page.locator('.pc-row.is-eq').isVisible());assert(await page.locator('.pc-row.is-color').isVisible(),'colour change listed');
  await page.evaluate(()=>MebiData.setReactionCondition('Cu(NO3)2','NH3',null));await dispatch('closeParticleInspection');
  let pairs=0;
  if(!process.argv.includes('--layout-only')){
   const all=await page.evaluate(()=>MebiData.REAGENTS.flatMap(a=>MebiData.REAGENTS.filter(b=>a.id!==b.id).map(b=>[a.id,b.id])));
   for(const [a,b]of all){await page.evaluate(({a,b})=>{const s=TepkimeArenasi.state;s.selectedSlot1=a;s.selectedSlot2=b;s.activeReaction=MebiData.getReaction(a,b);s.currentTemp=s.activeReaction.tempFinal;TepkimeArenasi.dispatch('openParticleInspection','before')},{a,b});
    await page.waitForFunction(({a,b})=>{const m=LabScene.getParticleState();return m&&m.pair[0]===a&&m.pair[1]===b&&m.step==='before'&&m.panes?.length},{a,b});let m=await summary();assert(m.drawnParticles>0,'Before: '+a+' / '+b);
    await dispatch('openParticleInspection','after');await page.waitForFunction(()=>{const m=LabScene.getParticleState();return m&&m.step==='after'&&m.panes?.length===1});m=await summary();assert(m.balanced);assert.deepEqual(m.initialInventory,m.finalInventory);
    assert.equal(m.escapedGas,m.gasProducts,'every gas particle has left the liquid: '+a+' / '+b);
    if(m.solidProducts)assert(m.panes[0].labels.some(L=>/çökelti|metal katı/.test(L.text)),'solid product label: '+a+' / '+b);
    assert(await page.locator('#particleSummary .pc-eq').isVisible());pairs++;await dispatch('closeParticleInspection');}
  }
  assert.deepEqual(errors,[]);console.log(JSON.stringify({passed:true,pairs,layouts,output,checks:['particles drawn in the side card, not in the 3D scene','single WebGL canvas; lazy module','counts from the stoichiometry amounts','chips highlight a species; water toggle','Önce / Tepkime / Sonra with summary and net ionic equation','camera and immutable student records preserved','return to Explanation or Model','desktop and landscape mobile in both themes without overlaps','beakers framed beside the card','phone tabs for the two beakers','excess NH₃ transient precipitate, equilibrium and colour change','gas escapes, precipitate labelled for every pair']}));
 }finally{if(browser)await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve))}
})().catch(e=>{console.error(e);process.exitCode=1});
