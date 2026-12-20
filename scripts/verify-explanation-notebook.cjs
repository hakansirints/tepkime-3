// Non-reaction "4. Açıkla" card, notebook (C) layout: decision, coloured evidence tools, observation record,
// sentence starters and the "Henüz karar veremiyorum" cue — on desktop and on short landscape screens.
const enterStudentInputs=require('./student-inputs.cjs');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
let pw;try{pw=require('playwright')}catch{pw=require(path.join(os.homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'))}
const root=path.resolve(__dirname,'..'),output=path.join(root,'artifacts','explanation-notebook-qa');fs.mkdirSync(output,{recursive:true});
(async()=>{
  const server=require('node:http').createServer((req,res)=>{const file=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root+path.sep)||file.includes(path.sep+'.git'+path.sep)){res.writeHead(403);return res.end()}fs.readFile(file,(err,body)=>{res.writeHead(err?404:200,{'Content-Type':({'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream'});res.end(err?'Not found':body)})});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
  try{
    browser=await pw.chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',args:['--enable-webgl','--ignore-gpu-blocklist']});
    for(const [name,viewport,touch] of [['desktop',{width:1366,height:768},false],['landscape-844',{width:844,height:390},true],['landscape-667',{width:667,height:375},true]]){
      const page=await browser.newPage({viewport,hasTouch:touch}),errors=[];page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(()=>localStorage.setItem('mebi_hide_welcome_modal','true'));
      await page.goto('http://127.0.0.1:'+server.address().port+'/index.html',{waitUntil:'networkidle'});await page.waitForFunction(()=>window.LabScene?.available&&window.MebiExplanationModel);
      const dispatch=(action,arg)=>page.evaluate(({action,arg})=>TepkimeArenasi.dispatch(action,arg),{action,arg});
      await dispatch('goPool');await dispatch('clickReagent','KI');await dispatch('clickReagent','HCl');await dispatch('startExperiment');
      await enterStudentInputs(page,'prediction');await dispatch('savePrediction');await dispatch('beginExperiment');
      await page.evaluate(()=>{const s=TepkimeArenasi.state;s.labStep='observed';s.poured=true;s.experiment.transfer=1;s.currentTemp=s.activeReaction.tempFinal;MebiObservation.reset(s);TepkimeArenasi.render(false)});
      await enterStudentInputs(page,'observation');await dispatch('saveObservation');await dispatch('setObservationTab','compare');await dispatch('toCard');await page.waitForTimeout(400);
      assert.equal(await page.locator('#explanationCard.nrx-card').count(),1,'KI + HCl opens the notebook explanation card');
      assert.equal(await page.locator('.masa-yan .prediction-pair.is-chips .prediction-material').count(),2,'Reagent chips in the header');
      // Tools keep their full accessible names (other checks and screen readers rely on them).
      assert.deepEqual(await page.locator('.nrx-tool').evaluateAll(b=>b.map(x=>x.getAttribute('aria-label'))),['Gözlem Kaydım','Deneyi Tekrar Gözle','Üç Boyutlu (3B) Tanecik Modelini İncele']);
      assert.equal(await page.locator('.nrx-tool[data-action="openParticleInspection"][data-arg="before"]').count(),1);
      const colours=await page.locator('.nrx-tool').evaluateAll(b=>b.map(x=>getComputedStyle(x).backgroundColor));
      assert.equal(new Set(colours).size,3,'Blue, amber and violet tools: '+colours.join(' | '));
      // The separate record section is gone: the "Gözlem Kaydım" tool carries four glyphs (temperature once) and reads them out.
      assert.equal(await page.locator('.nrx-record,.nrx-record-chip,.nrx-quote').count(),0);
      assert.equal(await page.locator('.nrx-tool.is-obs .nrx-record-sum .nrx-glyph').count(),4);
      assert.equal(await page.locator('.nrx-tool.is-obs .nrx-glyph[data-v="unsure"],.nrx-tool.is-obs .nrx-glyph[data-v="none"]').count(),0);
      assert.match(await page.locator('.nrx-tool.is-obs').getAttribute('aria-description'),/^Kabarcık .+, Sıcaklık .+$/);
      const small=viewport.width<=1024&&viewport.height<650;
      // Çalışma masası (yeni düzen): araçlar yan panelde. Telefonda yan panel çekmecedir; açılınca araçlar görünür.
      if(small){assert.equal(await page.locator('.nrx-tools').isVisible(),false,'Phone: tools wait in the side drawer');await page.locator('[data-masa="cekmece-ac"]').click();await page.waitForTimeout(350);}
      const shape=await page.evaluate(()=>{const yan=document.querySelector('.masa-yan'),tools=document.querySelector('.nrx-tools'),hint=document.querySelector('.nrx-tool.is-lab small');return {inSide:!!(yan&&yan.contains(tools)),visible:tools.getClientRects().length>0&&tools.getBoundingClientRect().width>0,toolHeights:[...document.querySelectorAll('.nrx-tool')].map(t=>t.getBoundingClientRect().height),hintShown:getComputedStyle(hint).display!=='none',labels:[...document.querySelectorAll('.nrx-tool strong')].map(s=>s.scrollWidth<=s.clientWidth+1)};});
      assert(shape.inSide&&shape.visible,'Tools sit in the side panel and are visible: '+JSON.stringify(shape));
      assert.equal(shape.hintShown,true,'Side panel tiles show a short description');assert(shape.labels.every(Boolean),'Tool labels fit: '+JSON.stringify(shape.labels));
      assert(await page.locator('.nrx-tool.is-obs .nrx-record-sum').isVisible(),'The glyphs stay visible');
      if(small){await page.keyboard.press('Escape');await page.waitForTimeout(350);}
      // The writing area is a framed, filled field (not just a line).
      const field=await page.locator('#explanationEditor').evaluate(e=>{const s=getComputedStyle(e);return {border:s.borderTopWidth,bg:s.backgroundColor}});
      assert(parseFloat(field.border)>=1,'Framed field: '+field.border);assert.notEqual(field.bg,'rgba(0, 0, 0, 0)');
      assert(shape.toolHeights.every(h=>h>=44),'Tools stay at least 44 px tall: '+shape.toolHeights);
      await page.screenshot({path:path.join(output,name+'.png')});
      // "Henüz karar veremiyorum" shows the cue and pulses the tools; another decision clears it.
      assert.equal(await page.locator('.nrx-nudge').isVisible(),false);
      await page.locator('[data-explanation-change][value="unsure"]').check({force:true});
      assert.equal(await page.locator('#explanationCard.needs-evidence.is-nudging').count(),1);assert(await page.locator('.nrx-nudge').isVisible());
      await page.screenshot({path:path.join(output,name+'-unsure.png')});
      await page.locator('[data-explanation-change][value="physical"]').check({force:true});
      assert.equal(await page.locator('#explanationCard.needs-evidence').count(),0);assert.equal(await page.locator('.nrx-nudge').isVisible(),false);
      // Sentence starters are typed into the editor and kept in the draft.
      await page.locator('[data-explanation-starter="Gözlemimde "]').click();
      assert.equal((await page.locator('#explanationEditor').innerText()).trim(),'Gözlemimde');
      await page.keyboard.type('kabarcık görmedim.');await page.locator('[data-explanation-starter="Bu, "]').click();
      const draft=await page.evaluate(()=>MebiExplanation.get(TepkimeArenasi.state).html.replace(/<[^>]+>/g,'').replace(/&nbsp;|\u00a0/g,' '));
      assert.equal(draft.replace(/\s+/g,' ').trim(),'Gözlemimde kabarcık görmedim. Bu,','Starters and typed text reach the draft');
      // "Deneyi Tekrar Gözle": the live-card skin with the observation record; pause, restart, return.
      // "Deneyi Tekrar Gözle": laboratuvara dönüş masada; yan panelde tekrar paneli ve gözlem kaydı, altta duraklat / baştan izle / dön.
      await page.locator('.nrx-tool.is-lab').evaluate(b=>b.click());await page.waitForSelector('.masa[data-gorunum="tekrar"]');/* Yatay telefonda tekrar paneli dar şeride katlanır (deney.css, A + B); şeride dokununca açılır. */if(await page.locator('.masa[data-gorunum="tekrar"][data-yan-durum="kapali"] .deney-yan-serit').isVisible())await page.locator('.deney-yan-serit').evaluate(b=>b.click());await page.waitForSelector('.masa[data-gorunum="tekrar"] .deney-tekrar');
      const dock=page.locator('.deney-tekrar'),bar=page.locator('.masa[data-gorunum="tekrar"] .masa-eylem-dugmeler');
      assert.equal(await dock.locator('.deney-belirti').count(),4);assert.equal(await dock.locator('.review-glyph').count(),4);
      assert(await page.locator('.masa[data-gorunum="tekrar"] .masa-sahne').isVisible(),'The lab scene is shown again');
      assert(await bar.locator('[data-action="closeExplanationExperiment"]').isVisible(),'Return button in the action bar');
      if(!small){
        assert(await dock.locator('.deney-belirti-ad').first().isVisible(),'Sign names stay visible');assert(await dock.locator('.deney-kutu').isVisible());
        await page.waitForFunction(()=>TepkimeArenasi.state.explanationReview.elapsed>0.3);
        await bar.locator('[data-action="toggleExplanationReplay"]').click();
        const paused=await page.evaluate(()=>TepkimeArenasi.state.explanationReview.elapsed);await page.waitForTimeout(400);
        assert.equal(await page.evaluate(()=>TepkimeArenasi.state.explanationReview.elapsed),paused,'Paused replay does not advance');
        assert.equal(await dock.locator('[data-review-badge-text]').textContent(),'Duraklatıldı');
        await bar.locator('[data-action="restartExplanationReplay"]').click();
        assert(await page.evaluate(()=>TepkimeArenasi.state.explanationReview.elapsed<0.5&&!TepkimeArenasi.state.explanationReview.paused));
      }else{
        const box=await bar.boundingBox();assert(box.y+box.height<=viewport.height+1,'Action bar fits the phone screen: '+JSON.stringify(box));
      }
      await page.waitForFunction(()=>TepkimeArenasi.state.explanationReview.elapsed>=9,null,{timeout:15000});await page.waitForTimeout(100);
      assert.equal(await dock.locator('[data-review-badge-text]').textContent(),'İzleme tamamlandı');
      assert.match(await page.locator('#explanationReplayStatus').innerText(),/^Tekrar tamamlandı · Son sıcaklık/);
      await page.screenshot({path:path.join(output,name+'-review.png')});
      await bar.locator('[data-action="closeExplanationExperiment"]').click();await page.waitForSelector('#explanationCard');
      // "Gözlem Kaydım" opens the comparison table: one row per question, round signs, a score.
      await page.locator('.nrx-tool.is-obs').evaluate(b=>b.click());await page.waitForSelector('.masa[data-gorunum="tahmin"]');
      const dlg=page.locator('.masa[data-gorunum="tahmin"]');
      assert.equal(await dlg.locator('.observation-comparison-row').count(),4);assert.equal(await dlg.locator('.cmp-glyph').count(),8);
      /* No score: two wrong answers that agree are not a success; statuses are same / different / undecided. */assert.equal(await dlg.locator('.comparison-score').count(),0);for(const s of await dlg.locator('.comparison-result > span').allInnerTexts())assert(['Aynı','Farklı','Kararsız'].includes(s.trim()),s);assert.equal(await dlg.locator('.cmp-look').count(),0,'The review dialog has no reflection field to point to');
      assert.match(await dlg.locator('.cmp-delta').innerText(),/^ΔT -?\d+,\d °C$/);
      await page.screenshot({path:path.join(output,name+'-compare.png')});
      assert.deepEqual(errors,[]);await page.close();
    }
    console.log(JSON.stringify({passed:true,output,checks:['notebook layout','reagent chips','coloured tools with full accessible names','record chips and note','desktop tiles / small-screen bar above writing','44px tools','unsure cue and pulse','sentence starters reach the draft']}));
  }finally{if(browser)await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1)});
