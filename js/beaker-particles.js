import {buildModel,template,COLORS,CHARGES,symbol,unique,isLattice,ionSlices,NAMES,ionicEquation,complexInfo} from './particle-models.js?v=58fbd5e45466';

/* Particle card: the lab stays macroscopic (the real beakers replay the pour and show the real
   effects) while a light 2D canvas inside the side card draws the particles. Every count comes
   from buildModel, which reads the starting amounts from the lab's stoichiometry. Positions are a
   pure function of the replay clock, so the timeline can be scrubbed both ways. */
export function createBeakerParticles({THREE,camera,main,secondary,secondaryHome,setTemperature}){
 const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),ease=v=>{v=clamp(v);return v*v*(3-2*v)},mix=(a,b,u)=>a+(b-a)*u;
 let model=null,enabled=false,pairKey='',command=-1,time=0,motion=0,last=performance.now(),view='before',lastTemperature=null;
 let paused=false;const legendIcons=new Map();
  let host=null,layoutKey='',panes=[],tab=0,showWater=true,showLabels=false,focusKind=null,lastDraw=0,phaseText='',chipStamp=[],summaryStamp='',stepNow='',rolesOpen=false,drawn=0,escapedNow=0,labelBoxes=[];
 let summary=null;
 const K=270;   // template units (≈ nm/10) → CSS px at scale 1
 const FALL_LIQUID=.55,FALL_SOLID=.8;   // seconds from leaving the second beaker to reaching the surface / the bottom
 function hash(n){const v=Math.sin(n*127.13+78.233)*43758.5453;return v-Math.floor(v)}
 function noise(seed,t){const i=Math.floor(t),u=ease(t-i);return mix(hash(seed+i*17),hash(seed+(i+1)*17),u)-.5}
 const tri=v=>{v=((v%2)+2)%2;return v>1?2-v:v};
 const isSolidReagent=id=>!!window.MebiData.getReagent(id)?.solid;
 function active(state){return !!(state?.particleInspection&&state.screen==='lab'&&!state.stageReview&&state.labStep==='observed'&&window.MebiParticleInspection.eligible(state))}

 /* ---------- look ---------- */
 // Metals form by reduction (electron transfer), not by precipitation: labelled "metal katı".
 const METAL_SOLIDS=new Set(['AgMetal']);
 // Precipitate colours follow the reaction cards (data.js); words are for the label and summary.
 const SOLID_LOOK={PbI2:['#facc15','#a16207','sarı'],AgI:['#fde68a','#a16207','açık sarı'],AgCl:['#e2e8f0','#475569','beyaz'],PbCl2:['#e2e8f0','#475569','beyaz'],'Pb(OH)2':['#e2e8f0','#475569','beyaz'],PbCO3:['#e2e8f0','#475569','beyaz'],CaCO3:['#e2e8f0','#475569','beyaz'],'Ca(OH)2':['#e2e8f0','#475569','beyaz'],Ag2CO3:['#fef3c7','#92400e','krem-sarı'],Ag2O:['#a16207','#713f12','kahverengi'],'Cu(OH)2':['#7dd3fc','#0369a1','açık mavi'],malachite:['#5eead4','#0f766e','mavi-yeşil'],CuI:['#fef3c7','#92400e','beyaz-krem'],AgMetal:['#64748b','#1e293b','gri-siyah'],NaHCO3:['#e2e8f0','#475569','beyaz'],Na2CO3:['#e2e8f0','#475569','beyaz']};
 const look=kind=>SOLID_LOOK[kind]||['#e2e8f0','#475569','beyaz'];
 // Coloured dissolved species tint the liquid (strength per particle, colour word for the summary).
 const TINT={Cu:[56,189,248,.035,'açık mavi'],CuNH3:[37,99,235,.07,'koyu mavi'],CuCl4:[22,163,74,.06,'yeşil'],I2:[180,83,9,.08,'sarı-kahverengi']};
 const shade=(hex,k)=>{const n=parseInt(hex.slice(1),16);return'rgb('+[(n>>16)*k,(n>>8&255)*k,(n&255)*k].map(Math.round)+')'};
 const light=hex=>{const n=parseInt(hex.slice(1),16);return((n>>16)*.299+(n>>8&255)*.587+(n&255)*.114)>150};
 const chargeText=q=>q?(Math.abs(q)>1?Math.abs(q):'')+(q>0?'+':'−'):'';
 const extentOf=kind=>Math.max(...template(kind).atoms.map(a=>Math.hypot(a.position[0],a.position[1])+a.radius));
 const sprites=new Map();
 function sprite(kind,sc){
   const key=kind+'|'+sc.toFixed(2);if(sprites.has(key))return sprites.get(key);
   // Polyatomic ions carry their charge as a superscript mark outside the atoms (top right). Its size
   // follows the zoom, not the ion, so it never covers a small ion (H₃O⁺, OH⁻) nor swells on a big one.
   const t=template(kind),q=CHARGES[kind]||0,single=t.atoms.length===1,Rm=extentOf(kind)*K*sc,mark=q&&!single?Math.max(7,4.6*sc):0,R=Rm+(mark?mark*1.25+2*sc:4*sc),d=Math.min(window.devicePixelRatio||1,2);
   const c=document.createElement('canvas');c.width=c.height=Math.ceil(R*2*d);const g=c.getContext('2d');g.scale(d,d);g.translate(R,R);
   const atoms=t.atoms.map(a=>({...a,x:a.position[0]*K*sc,y:-a.position[1]*K*sc,z:a.position[2]||0})).sort((a,b)=>a.z-b.z);
   for(const a of atoms){const r=a.radius*K*sc,col=COLORS[a.element]||'#94a3b8',gr=g.createRadialGradient(a.x-r*.35,a.y-r*.4,r*.1,a.x,a.y,r);gr.addColorStop(0,'#ffffff');gr.addColorStop(.38,col);gr.addColorStop(1,shade(col,.62));g.fillStyle=gr;g.beginPath();g.arc(a.x,a.y,r,0,Math.PI*2);g.fill();g.lineWidth=.8;g.strokeStyle='rgba(15,23,42,.28)';g.stroke()}
   if(q){const r=single?atoms[0].radius*K*sc:0,label=single&&r>=7.5?symbol(kind):chargeText(q);g.textAlign='center';g.textBaseline='middle';
     if(single){g.fillStyle=light(COLORS[atoms[0].element]||'#94a3b8')?'#0f172a':'#ffffff';g.font='700 '+Math.max(6.5,Math.min(10*Math.max(1,sc),r*(label.length>2?.62:.8)))+'px "Segoe UI",system-ui,sans-serif';g.fillText(label,0,.5)}
     else{const dist=Rm+mark*.55,bx=dist*Math.SQRT1_2,by=-dist*Math.SQRT1_2;g.font='800 '+(mark*1.15)+'px "Segoe UI",system-ui,sans-serif';g.lineJoin='round';g.lineWidth=Math.max(2.4,mark*.32);g.strokeStyle='rgba(255,255,255,.95)';g.strokeText(label,bx,by+.5);g.fillStyle='#0f172a';g.fillText(label,bx,by+.5)}}
   c.R=R;sprites.set(key,c);if(sprites.size>400)sprites.delete(sprites.keys().next().value);return c;
 }

 /* ---------- model timing (unchanged from the lab replay) ---------- */
 const ionList=kind=>{if(!isLattice(kind))return[kind];const s=ionSlices(kind),cat=s.filter(x=>x.cation).map(x=>x.name),an=s.filter(x=>!x.cation).map(x=>x.name),[a,b]=an.length>=cat.length?[an,cat]:[cat,an],out=[];for(let i=0;i<a.length;i++){out.push(a[i]);if(b[i])out.push(b[i])}return out};
 function compile(){
   const sources=[model.initial.filter(p=>p.source===0),model.initial.filter(p=>p.source===1)];
   for(const source of sources)source.forEach((p,i)=>{p.rank=i/source.length*.94;p.seed=p.id*19+3});
   const usedSlots=new Map();
   for(const p of model.dissolved){const parent=model.initial[p.parent];p.rank=parent.rank;p.seed=500+p.id*23;if(p.dissolving){const used=usedSlots.get(p.parent)||new Set(),i=ionList(parent.kind).findIndex((n,k)=>n===p.kind&&!used.has(k));used.add(i);usedSlots.set(p.parent,used);p.ionIndex=Math.max(0,i)}}
   model.products.forEach(p=>{p.seed=900+p.id*29});(model.intermediates||[]).forEach(p=>{p.seed=900+p.id*29});
   // Pour clock: each particle of the second beaker leaves it when the lab's transfer passes its rank,
   // falls in the stream (or as a solid piece) and lands on the surface FALL seconds later.
   const solidPour=isSolidReagent(model.pair[1]),leaveAt=rank=>{let a=0,b=1;for(let i=0;i<18;i++){const mid=(a+b)/2;if(window.MebiExperiment.sample(mid,solidPour).fraction<rank)a=mid;else b=mid}return b*5};
   model.solidPour=solidPour;model.fall=solidPour?FALL_SOLID:FALL_LIQUID;
   const incoming=model.dissolved.filter(p=>p.source===1);for(const p of incoming)p.te=leaveAt(Math.max(.002,p.rank));
   model.pourStart=incoming.length?Math.min(...incoming.map(p=>p.te)):0;model.pourEnd=incoming.length?Math.max(...incoming.map(p=>p.te)):0;
   // A reactant from the second beaker first lands and starts to spread; only then does it meet its partner.
   for(const event of model.events){let arrival=0;for(const p of event.reactants)if(p.source===1&&p.te!=null)arrival=Math.max(arrival,p.te+model.fall+(p.dissolving?2:.2));event.start=Math.max(2.8+event.index/Math.max(1,model.events.length)*5,arrival+1.1);event.duration=1.3;
     for(const p of event.reactants)if(p.transient){const made=model.events[p.event];made.consumer=event;event.start=Math.min(13.5,Math.max(event.start,made.start+made.duration+2.6))}}
   for(const p of model.intermediates||[])p.consumer=model.events.find(e=>e.reactants.includes(p));
   const reacted=new Set(model.events.flatMap(e=>e.reactants.map(p=>p.kind)));
   model.reactedKinds=reacted;
   model.firstStart=model.events.length?Math.min(...model.events.map(e=>e.start)):99;
   model.lastEnd=model.events.length?Math.max(...model.events.map(e=>e.start+e.duration)):0;
   model.transferEnd=(()=>{let a=0,b=1;for(let i=0;i<18;i++){const mid=(a+b)/2;if(window.MebiExperiment.sample(mid,isSolidReagent(model.pair[1])).fraction<.9999)a=mid;else b=mid}return b*5})();
   // Solid units in the mixture: reagent solids keep their slots (the remaining ones lowest);
   // product solids sit on top of what remains; transient solids hang in suspension.
   const remaining=new Set(model.spectators.map(p=>p.parent));
   const order=[];for(const e of model.events)for(const r of e.reactants)order.push(r.parent??r.id);
   const reagentSolids=model.dissolved.filter(p=>p.phase==='solid');
   reagentSolids.sort((a,b)=>(remaining.has(b.parent)-remaining.has(a.parent))||(order.indexOf(a.parent)-order.indexOf(b.parent)));
   model.reagentSolidUnits=reagentSolids;reagentSolids.forEach((p,i)=>{p.unit=i});
   model.remainingSolidUnits=reagentSolids.filter(p=>remaining.has(p.parent)).length;
   const productSolids=model.products.filter(p=>p.phase==='solid');productSolids.forEach((p,i)=>{p.unit=i});
   const transientSolids=(model.intermediates||[]).filter(p=>p.phase==='solid');transientSolids.forEach((p,i)=>{p.unit=i});
   // Before view: the solid reagent of each beaker as one lattice section.
   for(const source of[0,1])model.initial.filter(p=>p.source===source&&p.phase==='solid').forEach((p,i)=>{p.unit=i});
 }

 /* ---------- geometry (CSS px inside one pane) ---------- */
 // A beaker holds 50 mL, so it is half full. Two solutions fill the mixture; with a solid the level stays at half.
 function paneGeo(pane){const w=pane.w,h=pane.h,sc=clamp(Math.min(w,h*1.25)/230,.62,1.18),full=Math.round(h*.15),half=Math.round(full+(h-4-full)*.5),air=pane.air?(pane.half?half:full):0;return{w,h,sc,air,surf:air,top:pane.air?air+4:pane.dry?6:Math.round(h*.05),bottom:h-4,pad:10*sc}}
 // Slow drift plus a small jiggle (thermal collisions). The drift speed is fixed in px/s
 // (scaled with the particle size), so a wider pane does not make the particles faster.
 const DRIFT={ion:22,water:30};   // drift scale; the average speed is about 0.65 × this in px/s
 function free(seed,water,G,clock){
   const x0=G.pad,x1=G.w-G.pad,y0=G.top+G.pad*.8,y1=G.bottom-G.pad,v=(water?DRIFT.water:DRIFT.ion)*G.sc;
   const fx=v/Math.max(60,x1-x0),fy=v/Math.max(60,y1-y0),jig=1.1*G.sc;
   const u=tri(hash(seed)*2+noise(seed+5,clock*fx)*1.1+noise(seed+31,clock*fx*1.7+.5)*.5);
   const w=tri(hash(seed+3)*2+noise(seed+7,clock*fy)*1.1+noise(seed+37,clock*fy*1.7+.5)*.5);
   return{x:x0+u*(x1-x0)+noise(seed+11,clock*2.2)*jig,y:y0+w*(y1-y0)+noise(seed+13,clock*2.2)*jig};
 }
 // One lattice section: ions alternate, every formula unit keeps its ions together.
 function slots(kind,G,baseRow=0,bottom=G.bottom){
   const ions=ionList(kind),n=ions.length,d=Math.max(...ions.map(i=>extentOf(i)))*K*G.sc*2*.94,maxCols=Math.max(n,Math.floor((G.w-2*G.pad)/d)),upr=Math.max(1,Math.floor(Math.min(maxCols,n===1?10:12)/n)),cols=upr*n;
   return{ions,n,d,upr,rows:count=>Math.ceil(count/upr),at(unit,i){const row=Math.floor(unit/upr),col=(unit%upr)*n+(row%2?n-1-i:i);return{x:G.w/2+(col-(cols-1)/2)*d,y:bottom-d*.55-(baseRow+row)*d*.88}}};
 }
 function meetPoint(e,G){
   if(e.meet&&e.meet.w===G.w&&e.meet.h===G.h)return e.meet;
   const fixed=e.reactants.find(p=>p.phase==='solid'&&(p.unit!=null));
   let x,y;
   if(fixed){const s=fixed.transient?transientSlot(fixed,0,G):fixed.product?null:reagentSlot(fixed,0,G);if(s){x=clamp(s.x,G.pad*3,G.w-G.pad*3);y=s.y-26*G.sc}}
   if(x==null){x=G.w*(.2+.6*hash(e.index*13+7));y=G.top+(G.bottom-G.top)*(.22+.4*hash(e.index*17+3))}
   return e.meet={x,y,w:G.w,h:G.h};
 }
 function reagentSlot(p,i,G){const L=slots(p.kind,G);return L.at(p.unit,i)}
 function productBase(kind,G){if(!model.remainingSolidUnits)return 0;const r=model.reagentSolidUnits[0],L=slots(r.kind,G),rows=L.rows(model.remainingSolidUnits);return rows*L.d*.88/(slots(kind,G).d*.88)}
 function productSlot(p,i,G){const L=slots(p.kind,G,productBase(p.kind,G));return L.at(p.unit,i)}
 function transientSlot(p,i,G){const L=slots(p.kind,G,0,G.top+(G.bottom-G.top)*.62);return L.at(p.unit,i)}
 function cluster(e,j,m,G){const M=meetPoint(e,G),gap=15*G.sc,perRow=Math.min(m,4),row=Math.floor(j/perRow),col=j%perRow,inRow=Math.min(perRow,m-row*perRow);return{x:M.x+(col-(inRow-1)/2)*gap,y:M.y+(row-(Math.ceil(m/perRow)-1)/2)*gap}}

 /* ---------- where everything is at the current clock ---------- */
 // Returns [{kind,x,y,alpha,group,solid?,bubble?}] for one pane.
 function sceneBefore(pane,G){
   const out=[];
   // The second beaker while it is poured: each particle stays here until the moment it leaves for the first beaker.
   if(pane.pouring&&pane.leavesOf!==model){pane.leavesOf=model;pane.leaves=new Map(model.dissolved.filter(p=>p.source===1&&p.te!=null).map(p=>[p.parent,p.te]))}
   for(const p of model.initial.filter(x=>x.source===pane.source)){
     if(pane.pouring&&time>=(pane.leaves.get(p.id)??0))continue;
     if(p.phase==='solid'){const L=slots(p.kind,G);L.ions.forEach((ion,i)=>{const s=L.at(p.unit,i);out.push({kind:ion,x:s.x+noise(p.seed+i,motion*3)*.8,y:s.y+noise(p.seed+i+9,motion*3)*.6,alpha:1,group:p.kind,lattice:p.kind,role:'reagent'})});continue}
     const s=free(p.seed,p.kind==='H2O',G,motion);out.push({kind:p.kind,x:s.x,y:s.y,alpha:1,group:p.kind,water:p.kind==='H2O'});
   }
   return out;
 }
 // Where the stream from the second beaker meets the liquid (x is fixed, the surface rises).
 const streamX=G=>G.w*.62;
 const SPREAD=1.8;
 // Base position of a dissolved (pre-reaction) particle in the mixture.
 function dissolvedBase(p,G){
   const incoming=p.source===1&&p.te!=null;
   if(incoming&&time<p.te)return null;   // still in the second beaker (outside the window)
   let ions;
   if(p.phase==='solid'){const L=slots(p.kind,G);ions=L.ions.map((ion,i)=>{const s=L.at(p.unit,i);return{kind:ion,x:s.x+noise(p.seed+i,motion*3)*.8,y:s.y+noise(p.seed+i+9,motion*3)*.6}})}
   else{
     let pos=free(p.seed,p.kind==='H2O',G,motion);
     // A soluble solid starts in its lattice and its ions drift apart (an added solid only after it has landed).
     if(p.dissolving){const parent=model.initial[p.parent],s=slots(parent.kind,G).at(parent.unit||0,p.ionIndex||0),start=incoming?p.te+model.fall+.2:1.5,u=ease((time-start)/2);pos={x:mix(s.x,pos.x,u),y:mix(s.y,pos.y,u)}}
     ions=[{kind:p.kind,x:pos.x,y:pos.y}];
   }
   if(!incoming)return{ions,alpha:1};
   const tf=time-p.te;
   if(model.solidPour){
     // A solid piece drops straight down through the air and the liquid onto its place; its shape is kept.
     if(tf>=FALL_SOLID)return{ions,alpha:1};
     const u=tf/FALL_SOLID,drop=(G.bottom+16)*(1-u*u);
     return{ions:ions.map(i=>({kind:i.kind,x:i.x,y:i.y-drop})),alpha:1};
   }
   // Liquid: falls inside the stream, dives a little below the surface, then spreads to its place.
   const E={x:streamX(G)+(hash(p.seed+9)-.5)*7*G.sc,y:G.surf};
   if(tf<FALL_LIQUID){const u=tf/FALL_LIQUID;return{ions:ions.map(i=>({kind:i.kind,x:E.x,y:mix(-10,E.y,u*u*.4+u*.6)})),alpha:1,stream:true}}
   const u=ease((tf-FALL_LIQUID)/SPREAD),P={x:E.x+(hash(p.seed+21)-.5)*30*G.sc,y:E.y+(30+hash(p.seed+23)*40)*G.sc};
   return{ions:ions.map(i=>({kind:i.kind,x:mix(mix(E.x,P.x,u),mix(P.x,i.x,u),u),y:mix(mix(E.y,P.y,u),mix(P.y,i.y,u),u)})),alpha:1};
 }
 // Where a product (or intermediate) is after it formed.
 function productBase2(p,G){
   const e=model.events[p.event],m=e.products.length,j=e.products.indexOf(p),c=cluster(e,j,m,G),age=time-(e.start+e.duration);
   if(p.phase==='solid'){
     const L=slots(p.kind,G),gap=L.d;
     return{ions:L.ions.map((ion,i)=>{const from={x:c.x+(i-(L.n-1)/2)*gap*.98,y:c.y},to=p.transient?transientSlot(p,i,G):productSlot(p,i,G),u=ease(age/1.6);return{kind:ion,x:mix(from.x,to.x,u)+noise(p.seed+i,motion*3)*.6,y:mix(from.y,to.y,u)+noise(p.seed+i+5,motion*3)*.5}}),settled:age>=1.6,alpha:1};
   }
   if(p.phase==='gas'){
     // Every bubble reaches the surface before the replay ends (late events rise faster).
     const rise=clamp(15.7-(e.start+e.duration),.6,2.8),run=Math.min(G.air,G.h*.15),speed=Math.max(1,c.y-G.air+run+14)/rise,y=c.y-Math.max(0,age)*speed,x=c.x+Math.sin(Math.max(0,age)*2.6+p.seed)*4*G.sc,escaped=y<G.air;
     const alpha=escaped?clamp(1-(G.air-y)/Math.max(1,run)):1;if(y<G.air-run-12)return{ions:[],gone:true,escaped:true};
     return{ions:[{kind:p.kind,x,y}],bubble:escaped?0:Math.min(12,6+Math.max(0,age)*3)*G.sc,alpha,escaped};
   }
   const to=free(p.seed,p.kind==='H2O',G,motion),u=ease(age/1.2);
   return{ions:[{kind:p.kind,x:mix(c.x,to.x,u),y:mix(c.y,to.y,u)}],alpha:1};
 }
 function sceneMixture(pane,G,fraction){
   const out=[];let escaped=0;
   const formed=e=>time>=e.start+e.duration*.5;
   const reactantOf=new Map();for(const e of model.events)e.reactants.forEach((p,j)=>reactantOf.set(p,{e,j}));
   const push=(p,base,alpha,extra)=>{for(const ion of base.ions)out.push({kind:ion.kind,x:ion.x,y:ion.y,alpha:alpha*(base.alpha??1),group:p.kind,water:p.kind==='H2O',...extra})};
   const place=(p,base,extra)=>{
     const r=reactantOf.get(p);
     if(!r){push(p,base,1,extra);return}
     const {e,j}=r,a=ease((time-(e.start-1))/1.5);
     if(time>=e.start+e.duration*.55)return;
     const target=cluster(e,j,e.reactants.length,G),fade=1-clamp((time-(e.start+e.duration*.42))/(e.duration*.13));
     if(base.ions.length>1){const cx=base.ions.reduce((s,i)=>s+i.x,0)/base.ions.length,cy=base.ions.reduce((s,i)=>s+i.y,0)/base.ions.length;base={...base,ions:base.ions.map(i=>({kind:i.kind,x:mix(i.x,target.x+(i.x-cx)*.6,a),y:mix(i.y,target.y+(i.y-cy)*.6,a)}))}}
     else base={...base,ions:base.ions.map(i=>({kind:i.kind,x:mix(i.x,target.x,a),y:mix(i.y,target.y,a)}))};
     push(p,base,fade,{...extra,reacting:a>0});
   };
   for(const p of model.dissolved){const base=dissolvedBase(p,G,fraction);if(!base)continue;place(p,base,p.phase==='solid'?{lattice:p.kind,role:'reagent',unit:p.unit}:{})}
   for(const p of[...model.products,...(model.intermediates||[])]){
     const e=model.events[p.event];if(!formed(e))continue;
     const base=productBase2(p,G);if(base.gone){escaped++;continue}if(base.escaped)escaped++;
     const born=clamp((time-(e.start+e.duration*.5))/(e.duration*.2));
     place(p,{...base,alpha:(base.alpha??1)*born},p.phase==='solid'?{lattice:p.kind,role:p.transient?'transient':'product',settled:base.settled,unit:p.unit}:p.phase==='gas'?{bubble:base.bubble}:{});
   }
   escapedNow=escaped;
   return out;
 }

 /* ---------- drawing ---------- */
 function css(name,fallback){return getComputedStyle(host).getPropertyValue(name).trim()||fallback}
 function tintOf(list){let best=null,score=0;const counts={};for(const p of list){if(p.alpha<.5)continue;const t=TINT[p.group];if(t)counts[p.group]=(counts[p.group]||0)+1}for(const[k,n]of Object.entries(counts)){const s=n*TINT[k][3];if(s>score){score=s;best=k}}return best?{kind:best,alpha:Math.min(.34,score)}:null}
 function drawPane(pane){
   const G=paneGeo(pane),g=pane.ctx,d=pane.d,z=pane.z||1,zs=Math.round(z*4)/4;g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,G.w,G.h);
   // Zoom: the scene keeps its geometry; only the view is scaled and shifted.
   g.setTransform(d*z,0,0,d*z,-(pane.ox||0)*d*z,-(pane.oy||0)*d*z);
   const fraction=summary?.fraction??1;
   // A poured liquid raises the level: from half (two equal volumes) or from the bottom (onto a dry solid).
   if(pane.pouring){G.surf=mix(G.air,G.bottom+6,clamp(fraction));G.top=Math.min(G.surf+4,G.bottom-24)}
   if(pane.mixture&&!model.solidPour){const dryFirst=model.initial.filter(p=>p.source===0).every(p=>p.phase==='solid'),base=dryFirst?G.bottom-2:pane.half?G.air:G.air+(G.bottom-G.air)*.5;G.surf=mix(base,G.air,clamp(fraction));G.top=Math.min(G.surf+4,G.bottom-24)}
   const list=pane.mixture?sceneMixture(pane,G,fraction):sceneBefore(pane,G);
   const ink=pane.ink,mute=pane.mute;
   // liquid
   if(!pane.dry){const tint=tintOf(list),S=G.surf;g.fillStyle=pane.liquid;g.fillRect(0,S,G.w,G.h-S);if(tint){const t=TINT[tint.kind];g.fillStyle='rgba('+t[0]+','+t[1]+','+t[2]+','+tint.alpha+')';g.fillRect(0,S,G.w,G.h-S)}pane.tint=tint?.kind||null;
     g.strokeStyle='rgba(56,189,248,.6)';g.lineWidth=1.4;g.beginPath();for(let x=0;x<=G.w;x+=6)g.lineTo(x,S+1.5+Math.sin(x/14+motion*2)*1.3);g.stroke()}
   // The stream from the second beaker: a thin band from the top edge to the surface, with rings where it lands.
   pane.stream=0;
   if(pane.mixture&&!model.solidPour&&view==='reaction'){const f=clamp((time-model.pourStart+.15)/.25)*clamp((model.pourEnd+FALL_LIQUID-time)/.35);pane.stream=f;
     if(f>0){const x=streamX(G),w=8*G.sc*f,gr=g.createLinearGradient(x-w,0,x+w,0);gr.addColorStop(0,'rgba(125,211,252,0)');gr.addColorStop(.5,'rgba(125,211,252,.6)');gr.addColorStop(1,'rgba(125,211,252,0)');g.fillStyle=gr;g.fillRect(x-w,0,w*2,G.surf+2);
       for(let i=0;i<3;i++){const ph=(motion*1.4+i/3)%1;g.strokeStyle='rgba(56,189,248,'+(.5*(1-ph)*f).toFixed(3)+')';g.lineWidth=1.2;g.beginPath();g.ellipse(x,G.surf+2,(7+ph*30)*G.sc,(2+ph*5)*G.sc,0,0,Math.PI*2);g.stroke()}
       if(pane.air){g.fillStyle=pane.accent;g.globalAlpha=f;g.font='600 '+Math.round(10*Math.min(G.sc,1.1))+'px "Segoe UI",system-ui,sans-serif';g.textAlign='right';g.textBaseline='middle';g.fillText('↓ 2. beherden',x-w-6,G.air/2);g.globalAlpha=1}}}
   if(pane.air&&!(pane.pouring&&!list.length)){g.fillStyle=mute;g.font='600 '+Math.round(10*Math.min(G.sc,1.1))+'px "Segoe UI",system-ui,sans-serif';g.textAlign='left';g.textBaseline='middle';g.fillText('hava',8,G.air/2);
     const gas=model.products.find(p=>p.phase==='gas');if(gas&&escapedNow){g.fillStyle=ink;g.textAlign='right';g.fillText('↑ '+symbol(gas.kind)+' havaya çıkıyor',G.w-8,G.air/2)}}
   if(pane.pouring){const empty=!list.length&&time>model.pourEnd;pane.el.classList.toggle('is-bos',empty);if(empty){g.fillStyle=mute;g.font='600 '+(G.w<260?11:13)+'px "Segoe UI",system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText('Boşaldı: tanecikler 1. beherde',G.w/2,G.h/2)}}
   // solid backdrops (one per lattice group and role)
   const groups=new Map();for(const p of list){if(!p.lattice||p.alpha<.6)continue;if(p.role==='product'&&!p.settled)continue;const k=p.role+'|'+p.lattice;(groups.get(k)||groups.set(k,[]).get(k)).push(p)}
   labelBoxes=[];
   for(const[k,items]of groups){const[role,kind]=k.split('|'),r=extentOf(items[0].kind)*K*G.sc+3*G.sc;let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;for(const p of items){const rr=extentOf(p.kind)*K*G.sc;x0=Math.min(x0,p.x-rr);y0=Math.min(y0,p.y-rr);x1=Math.max(x1,p.x+rr);y1=Math.max(y1,p.y+rr)}
     const[fill,stroke,word]=look(kind),m=5*G.sc;g.globalAlpha=focusKind&&focusKind!==kind?.35:1;g.fillStyle=fill+(role==='transient'?'44':'66');g.strokeStyle=stroke+'99';g.lineWidth=1.2;g.setLineDash(role==='transient'?[4,3]:[]);g.beginPath();g.roundRect(x0-m,y0-m,x1-x0+2*m,y1-y0+2*m,7*G.sc);g.fill();g.stroke();g.setLineDash([]);g.globalAlpha=1;
     const text=symbol(kind)+'(k) · '+(role==='transient'?'ara çökelti':role==='product'?word+(METAL_SOLIDS.has(kind)?' metal katı':' çökelti'):word+' katı');labelBoxes.push({text,x:(x0+x1)/2,y:y0-m,stroke,fill,kind});void r}
   // particles: water first, then ions; a focused species stays bright
   list.sort((a,b)=>(a.water?0:1)-(b.water?0:1));drawn=0;
   for(const p of list){if(p.water&&!showWater)continue;if(p.alpha<=.01)continue;
     const hit=!focusKind||p.group===focusKind||p.lattice===focusKind;let a=p.alpha*(hit?1:.14);if(p.water&&!focusKind)a*=.5;g.globalAlpha=a;
     if(p.bubble){g.fillStyle='rgba(255,255,255,.55)';g.strokeStyle='rgba(100,116,139,.8)';g.lineWidth=1.2;g.beginPath();g.arc(p.x,p.y,p.bubble,0,Math.PI*2);g.fill();g.stroke()}
     // Sprites are rendered at the zoomed size so zoomed particles stay sharp.
     const img=sprite(p.kind,G.sc*zs),R=img.R/zs;g.drawImage(img,p.x-R,p.y-R,R*2,R*2);drawn++;
     // "Etiketler": formula and charge beside each ion, so colour is never the only cue (they grow only a little when zoomed).
     if(showLabels&&!p.water&&!p.lattice&&!p.bubble&&p.alpha>.5){const s=symbol(p.kind);g.font='700 '+(9.5*Math.min(G.sc,1.1)/Math.pow(z,.75)).toFixed(2)+'px "Segoe UI",system-ui,sans-serif';g.textAlign='left';g.textBaseline='middle';g.lineWidth=3/z;g.strokeStyle='rgba(255,255,255,.9)';g.strokeText(s,p.x+R+1.5,p.y-R*.55);g.fillStyle='#0f172a';g.fillText(s,p.x+R+1.5,p.y-R*.55)}}
   g.globalAlpha=1;
   // labels last, on their own pill, so a passing ion never hides them
   // Label pills grow only a little when zoomed, so they do not cover the particles.
   for(const L of labelBoxes){const k=1/Math.max(1,Math.sqrt(z));g.font='700 '+(10.5*Math.min(G.sc,1.08)*k).toFixed(2)+'px "Segoe UI",system-ui,sans-serif';const tw=g.measureText(L.text).width,ph=16*Math.min(G.sc,1.08)*k,pw=tw+12*k,x=clamp(L.x-pw/2,3,G.w-pw-3),y=clamp(L.y-ph-3*k,G.air+3,G.h-ph-3);
     g.globalAlpha=focusKind&&focusKind!==L.kind?.4:1;g.fillStyle=pane.pill;g.strokeStyle=L.stroke;g.lineWidth=1;g.beginPath();g.roundRect(x,y,pw,ph,ph/2);g.fill();g.stroke();g.fillStyle=L.stroke;g.textAlign='center';g.textBaseline='middle';g.fillText(L.text,x+pw/2,y+ph/2+.5);L.rect={x,y,w:pw,h:ph}}
   g.globalAlpha=1;pane.labels=labelBoxes.map(L=>({text:L.text,...L.rect}));pane.list=list;
   return list;
 }

 /* ---------- card DOM ---------- */
 const reagentLine=(id)=>{const r=window.MebiData.getReagent(id);return r?r.f+(r.solid?'(k)':'(suda)'):id};
 function stepOf(){return view==='before'?'before':time>=15.95?'after':'reaction'}
 function buildStage(){
   const stage=host.querySelector('#particleStage');if(!stage)return;
   const mixture=view!=='before',a=model.pair[0],b=model.pair[1];
   const pane=(i,title,sub)=>'<section class="pc-pane'+(i===tab||mixture?' is-on':'')+'" data-pane="'+i+'"><header class="pc-pane-head"><b>'+title+'</b><span>'+sub+'</span></header><div class="pc-win" title="Yakınlaştırmak için fare tekerleği, iki parmak ya da çift tık"><canvas role="img" aria-label="'+title+' tanecik modeli"></canvas><div class="pc-zoom" role="group" aria-label="'+title+' yakınlaştırma"><button type="button" data-zoom="out" aria-label="Uzaklaştır" disabled>−</button><output aria-live="polite">1×</output><button type="button" data-zoom="in" aria-label="Yakınlaştır">+</button><button type="button" data-zoom="reset" aria-label="Yakınlaştırmayı sıfırla" hidden>⤢</button></div></div><div class="pc-chips" data-pane="'+i+'" role="group" aria-label="'+title+' tanecikleri"></div></section>';
   const line=host.querySelector('.pp-timeline');if(line&&stage.contains(line))stage.after(line);
   stage.innerHTML=mixture?pane(0,'1. beher · karışım',reagentLine(a)+' + '+reagentLine(b))+pane(1,'2. beher',reagentLine(b)):pane(0,'1. beher',reagentLine(a))+pane(1,'2. beher',reagentLine(b));
   // The play line sits right under the first beaker, between it and the particle names.
   if(line)stage.querySelector('.pc-win').after(line);
   panes=[...stage.querySelectorAll('.pc-pane')].map((el,i)=>{
     const pouring=mixture&&i===1,mixed=mixture&&!pouring,dry=!mixed&&isSolidReagent(model.pair[i])&&model.initial.filter(p=>p.source===i).every(p=>p.phase==='solid');
     return{el,canvas:el.querySelector('canvas'),chips:el.querySelector('.pc-chips'),source:mixed?null:i,mixture:mixed,pouring,air:!dry,half:!mixed||[a,b].some(isSolidReagent),dry,w:0,h:0,d:1,z:1,ox:0,oy:0};
   });
   const tabs=host.querySelector('#particleTabs');if(tabs){tabs.hidden=mixture;tabs.querySelectorAll('button').forEach((btn,i)=>{btn.classList.toggle('is-on',i===tab);btn.setAttribute('aria-pressed',String(i===tab))})}
   chipStamp=[];summaryStamp='';
 }
 /* ---------- zoom (wheel, pinch, drag, double-click, buttons) ---------- */
 const ZMAX=4;
 const paneAt=el=>panes.find(p=>p.el.contains(el));
 function clampView(p){const z=p.z;p.ox=clamp(p.ox,0,Math.max(0,p.w-p.w/z));p.oy=clamp(p.oy,0,Math.max(0,p.h-p.h/z))}
 function setZoom(p,z,cx=p.w/2,cy=p.h/2){
   const next=clamp(z,1,ZMAX),wx=p.ox+cx/p.z,wy=p.oy+cy/p.z;p.z=next;p.ox=wx-cx/next;p.oy=wy-cy/next;if(next===1){p.ox=0;p.oy=0}clampView(p);
   const box=p.el.querySelector('.pc-zoom');if(box){const zoomed=next>1.001;box.querySelector('output').textContent=(Math.round(next*10)/10).toString().replace('.',',')+'×';box.querySelector('[data-zoom="out"]').disabled=!zoomed;box.querySelector('[data-zoom="in"]').disabled=next>=ZMAX-.001;box.querySelector('[data-zoom="reset"]').hidden=!zoomed}
   p.el.classList.toggle('is-zoomed',next>1.001);lastDraw=0;
 }
 function local(p,e){const r=p.canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top}}
 const pointers=new Map();let gesture=null;
 function bindZoom(){
   host.addEventListener('wheel',e=>{const c=e.target.closest('.pc-win');if(!c)return;const p=paneAt(c);if(!p)return;/* nothing left to zoom out: the page scrolls */if(e.deltaY>0&&p.z<=1.001)return;e.preventDefault();const at=local(p,e);setZoom(p,p.z*Math.exp(-e.deltaY*(e.deltaMode===1?.05:.0018)),at.x,at.y)},{passive:false});
   host.addEventListener('dblclick',e=>{if(!e.target.closest('.pc-win canvas'))return;const p=paneAt(e.target);if(!p)return;const at=local(p,e);setZoom(p,p.z>1.001?1:2.2,at.x,at.y)});
   host.addEventListener('pointerdown',e=>{if(!e.target.closest('.pc-win canvas'))return;const p=paneAt(e.target);if(!p)return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});e.target.setPointerCapture?.(e.pointerId);gesture={p,moved:false}});
   host.addEventListener('pointermove',e=>{const prev=pointers.get(e.pointerId);if(!prev||!gesture)return;const p=gesture.p,pts=[...pointers.values()];
     if(pointers.size>=2){const [a,b]=pts,d0=Math.hypot(a.x-b.x,a.y-b.y);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});const [c,d]=[...pointers.values()],d1=Math.hypot(c.x-d.x,c.y-d.y),r=p.canvas.getBoundingClientRect(),mid={x:(c.x+d.x)/2-r.left,y:(c.y+d.y)/2-r.top},mid0={x:(a.x+b.x)/2-r.left,y:(a.y+b.y)/2-r.top};
       if(d0>0)setZoom(p,p.z*d1/d0,mid.x,mid.y);p.ox-=(mid.x-mid0.x)/p.z;p.oy-=(mid.y-mid0.y)/p.z;clampView(p);gesture.moved=true;return}
     pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});if(p.z<=1.001)return;p.ox-=(e.clientX-prev.x)/p.z;p.oy-=(e.clientY-prev.y)/p.z;clampView(p);gesture.moved=true;lastDraw=0});
   const end=e=>{pointers.delete(e.pointerId);if(!pointers.size)gesture=null};
   host.addEventListener('pointerup',end);host.addEventListener('pointercancel',end);
 }
 function bind(){
   bindZoom();
   host.addEventListener('click',e=>{
     const zb=e.target.closest('[data-zoom]');if(zb){const p=paneAt(zb);if(p)setZoom(p,zb.dataset.zoom==='reset'?1:p.z*(zb.dataset.zoom==='in'?1.5:1/1.5));return}
     const chip=e.target.closest('.pc-chip');if(chip){focusKind=focusKind===chip.dataset.kind?null:chip.dataset.kind;chipStamp=[];return}
     const water=e.target.closest('[data-particle-water]');if(water){showWater=water.dataset.particleWater==='1';syncToggles();chipStamp=[];lastDraw=0;return}
     const lab=e.target.closest('[data-particle-labels]');if(lab){showLabels=!showLabels;syncToggles();lastDraw=0;return}
     const pz=e.target.closest('[data-particle-pause]');if(pz){paused=!paused;syncToggles();return}
     const t=e.target.closest('[data-particle-tab]');if(t){tab=Number(t.dataset.particleTab);host.querySelectorAll('[data-particle-tab]').forEach(b=>{const on=b===t;b.classList.toggle('is-on',on);b.setAttribute('aria-pressed',String(on))});panes.forEach((p,i)=>p.el.classList.toggle('is-on',i===tab));return}
   });
   host.addEventListener('keydown',e=>{if(e.key==='Escape'&&focusKind){focusKind=null;chipStamp=[]}});
   syncToggles();
 }
 // Water / labels toggles and the note under the stage: the model is never presented as real scale,
 // and when water is hidden the note says that every ion is really surrounded by water molecules.
 function syncToggles(){
   host.querySelectorAll('[data-particle-water]').forEach(b=>{const on=(b.dataset.particleWater==='1')===showWater;b.classList.toggle('is-on',on);b.setAttribute('aria-pressed',String(on))});
   host.querySelectorAll('[data-particle-labels]').forEach(b=>{b.classList.toggle('is-on',showLabels);b.setAttribute('aria-pressed',String(showLabels))});
   host.querySelectorAll('[data-particle-pause]').forEach(b=>{const name=paused?'Oynat':'Duraklat';b.setAttribute('aria-label',name);b.title=name;b.innerHTML='<svg viewBox="0 0 12 12" aria-hidden="true">'+(paused?'<path d="M3 1.5v9l7.5-4.5z" fill="currentColor"/>':'<rect x="2" y="1.5" width="3" height="9" rx="1" fill="currentColor"/><rect x="7" y="1.5" width="3" height="9" rx="1" fill="currentColor"/>')+'</svg>'});
   const note=host.querySelector('#particleScaleNote');if(note){note.classList.toggle('is-su',showWater);note.innerHTML=(showWater?'':'<strong>Su molekülleri gizlendi.</strong> Gerçekte her iyon su molekülleriyle çevrilidir. ')+'<span class="pcs-olcek">Temsili model · tanecik sayıları ve boyutları gerçek ölçekte değildir.</span>'}
 }
 function ensureHost(){
   const el=document.getElementById('benchDock');if(!el||!el.classList.contains('beaker-particle-panel'))return false;
   const key=view+'|'+pairKey+'|'+(view==='before'?'':'mix');
   if(el!==host){host=el;layoutKey='';bind()}
   if(layoutKey!==key){layoutKey=key;focusKind=null;buildStage()}
   return true;
 }
 function measure(pane){
   const box=pane.canvas.parentElement,w=box.clientWidth,h=box.clientHeight;if(!w||!h)return false;
   const d=Math.min(window.devicePixelRatio||1,2);
   if(w!==pane.w||h!==pane.h||d!==pane.d){pane.w=w;pane.h=h;pane.d=d;pane.canvas.width=Math.round(w*d);pane.canvas.height=Math.round(h*d);pane.ctx=pane.canvas.getContext('2d');for(const e of model.events)e.meet=null;clampView(pane)}
   pane.ctx||=pane.canvas.getContext('2d');
   const theme=document.documentElement.dataset.theme||'';if(pane.theme!==theme||!pane.ink){pane.theme=theme;pane.ink=css('--pc-ink','#0f172a');pane.mute=css('--pc-mute','#64748b');pane.liquid=css('--pc-liquid','rgba(186,230,253,.28)');pane.pill=css('--pc-pill','rgba(255,255,255,.94)');pane.accent=css('--pc-accent','#0284c7')}
   return true;
 }
 const badgeOf=(kind,phase,transient)=>transient?['ara çökelti','is-transient']:phase==='solid'?['katı','is-solid']:phase==='gas'?['gaz','is-gas']:null;
 function chipList(pane){
   // [{kind,count,badge,cls,swatch}]
   const counts=new Map(),meta=new Map();
   for(const p of pane.list){if(p.alpha<.5)continue;const k=p.lattice&&p.role!=='reagent'?p.lattice:p.lattice||p.group;if(p.lattice){const key=p.lattice;meta.set(key,{phase:'solid',role:p.role});counts.set(key,(counts.get(key)||0)+1/ionList(key).length)}else{counts.set(k,(counts.get(k)||0)+1)}}
   const out=[];
   const recipe=model.recipe||{};
   const kinds=pane.mixture?[...new Set([...model.dissolved.map(p=>p.phase==='solid'?p.kind:p.kind),...[...counts.keys()]])]:[...new Set(model.initial.filter(p=>p.source===pane.source).map(p=>p.kind))];
   for(const kind of kinds){
     const n=Math.round(counts.get(kind)||0),m=meta.get(kind);
     const product=model.products.find(p=>p.kind===kind),inter=(model.intermediates||[]).find(p=>p.kind===kind);
     if(pane.mixture&&!n&&(product||inter)&&!model.dissolved.some(p=>p.kind===kind))continue;
     let badge=null;
     if(pane.mixture){
       if(rolesOpen&&kind===recipe.catalyst)badge=['katalizör','is-catalyst'];
       else if(inter&&!model.dissolved.some(p=>p.kind===kind))badge=['ara ürün','is-transient'];
       else if(product&&!model.dissolved.some(p=>p.kind===kind))badge=badgeOf(kind,product.phase)||['yeni','is-new'];
       else if(rolesOpen&&model.events.length&&spectatorKind(kind))badge=['seyirci','is-spectator'];
     }else if(m?.phase==='solid'||model.initial.find(p=>p.kind===kind&&p.source===pane.source)?.phase==='solid')badge=['katı','is-solid'];
     const solid=badge?.[1]==='is-solid'||badge?.[1]==='is-transient'&&inter?.phase==='solid';
     out.push({kind,count:n,badge,swatch:solid?look(kind)[0]:kind==='H2O'?'#94a3b8':COLORS[template(kind).atoms[0].element]||'#94a3b8',gas:badge?.[1]==='is-gas',gone:pane.mixture&&n===0});
   }
   return out;
 }
 function paintChips(pane){
   const list=chipList(pane),stamp=list.map(c=>c.kind+c.count+(c.badge?.[0]||'')).join('|')+'|'+focusKind+'|'+showWater;
   const idx=panes.indexOf(pane);if(chipStamp[idx]===stamp)return;const known=pane.kinds;chipStamp[idx]=stamp;pane.kinds=new Set(list.map(c=>c.kind));
   const cls=(c,isNew)=>'pc-chip'+(c.badge?' '+c.badge[1]:'')+(c.gas?' is-gas':'')+(c.gone?' is-gone':'')+(focusKind===c.kind?' is-on':'')+(focusKind&&focusKind!==c.kind?' is-dim':'')+(c.kind==='H2O'&&!showWater?' is-hidden':'')+(isNew?' is-new':'');
   const icon=c=>{if(c.badge?.[1]==='is-solid'||c.badge?.[1]==='is-transient')return '';if(!legendIcons.has(c.kind)){try{legendIcons.set(c.kind,sprite(c.kind,.75).toDataURL())}catch(e){legendIcons.set(c.kind,'')}}return legendIcons.get(c.kind)};
   const inner=c=>(icon(c)?'<i class="is-sprite" style="--spr:url('+icon(c)+')"></i>':'<i style="--sw:'+c.swatch+'"></i>')+'<span>'+symbol(c.kind)+'</span>'+(c.badge?'<em>'+c.badge[0]+'</em>':'');
   // Same species as before: update the buttons in place so keyboard focus is kept.
   const buttons=[...pane.chips.children];
   if(buttons.length===list.length&&list.every((c,i)=>buttons[i].dataset.kind===c.kind)){
     list.forEach((c,i)=>{const b=buttons[i],html=inner(c),keepNew=b.classList.contains('is-new');b.className=cls(c,keepNew);b.setAttribute('aria-pressed',String(focusKind===c.kind));if(b.dataset.html!==html){b.innerHTML=html;b.dataset.html=html}});
     return;
   }
   const active=document.activeElement?.closest?.('.pc-chip');const activeKind=active&&pane.chips.contains(active)?active.dataset.kind:null;
   pane.chips.innerHTML=list.map(c=>{const isNew=known&&!known.has(c.kind)&&c.badge;return '<button type="button" class="'+cls(c,isNew)+'" data-kind="'+c.kind+'" aria-pressed="'+(focusKind===c.kind)+'" title="'+(NAMES[c.kind]||symbol(c.kind))+'">'+inner(c)+'</button>'}).join('');
   [...pane.chips.children].forEach(b=>{b.dataset.html=b.innerHTML});
   if(activeKind)pane.chips.querySelector('[data-kind="'+CSS.escape(activeKind)+'"]')?.focus();
 }
 // A spectator ion was there before mixing and no reaction step touched it.
 const spectatorKind=k=>!!CHARGES[k]&&k!=='H2O'&&!model.reactedKinds.has(k)&&k!==model.recipe?.catalyst&&model.dissolved.some(p=>p.kind===k);
 const join=list=>list.length>1?list.slice(0,-1).join(', ')+' ve '+list[list.length-1]:list[0]||'';
 function finalCounts(){
   const final=[...model.spectators,...model.products],aq=new Map(),solid=new Map(),gas=new Map();
   for(const p of final){if(p.kind==='H2O')continue;const m=p.phase==='solid'?solid:p.phase==='gas'?gas:aq;m.set(p.kind,(m.get(p.kind)||0)+1)}
   return{aq,solid,gas};
 }
 function tintWord(list){const t=tintOf(list.map(p=>({group:p.kind,alpha:1})));return t?TINT[t.kind][4]:null}
 function summaryHTML(){
   const {aq,solid,gas}=finalCounts(),eq=ionicEquation(model),rows=[];
   // Species only: particle counts are representative and never shown to the student.
   const fmt=m=>[...m.keys()].map(k=>'<span class="pc-tag">'+symbol(k)+'</span>').join('');
   if(aq.size){const keys=[...aq.keys()],spect=keys.filter(spectatorKind).map(symbol),left=keys.filter(k=>model.reactedKinds.has(k)&&model.dissolved.some(p=>p.kind===k)).map(symbol),made=keys.filter(k=>!model.dissolved.some(p=>p.kind===k)).map(symbol),freed=keys.filter(k=>model.dissolved.some(p=>p.kind===k&&p.dissolving)).map(symbol);
     // Roles (spectator, left over, catalyst) are the student's job in the model step: named only after it.
     const notes=rolesOpen?[model.events.length&&spect.length?join(spect)+' seyirci: değişmedi':'',freed.length?join(freed)+' katı çözünerek suya geçti':'',made.length?join(made)+' tepkimede oluştu':'',left.length?join(left)+' artan: tamamı tepkimeye girmedi':'',model.recipe?.catalyst?symbol(model.recipe.catalyst)+' katalizör: tükenmedi':'']
      :[freed.length?join(freed)+' katı çözünerek suya geçti':'',made.length?join(made)+' tepkimede oluştu':'',model.events.length?'Hangi tanecikler değişti, hangileri aynı kaldı? Rolleri model adımında sen belirleyeceksin.':''];
     rows.push('<div class="pc-row"><b>Çözeltide</b><div>'+fmt(aq)+'<p>'+notes.filter(Boolean).join(' · ')+'</p></div></div>')}
   if(solid.size)rows.push('<div class="pc-row is-solid" style="--sw:'+look([...solid.keys()].find(k=>model.products.some(p=>p.kind===k))||[...solid.keys()][0])[0]+'"><b>Dipte</b><div>'+fmt(solid)+'<p>'+[...solid.keys()].map(k=>symbol(k)+(model.products.some(p=>p.kind===k)?' · '+look(k)[2]+(METAL_SOLIDS.has(k)?' metal katı (çökelti değil)':' çökelti'):' · kalan katı')).join(' · ')+'</p></div></div>');
   if(gas.size)rows.push('<div class="pc-row is-gas"><b>Havaya</b><div>'+fmt(gas)+'<p>Kabarcıklarla sıvıdan ayrıldı.</p></div></div>');
   const before=tintWord(model.dissolved),after=tintWord([...model.spectators,...model.products]);
   if(after!==before&&(after||before))rows.push('<div class="pc-row is-color"><b>Renk</b><div><p>'+(before?'Çözelti '+before:'Renksiz çözelti')+' → '+(after?after+' renge döndü':'renksizleşti')+'.</p></div></div>');
   for(const k of unique([...model.products,...model.spectators]).map(p=>p.kind).filter(k=>complexInfo(k))){const info=complexInfo(k);rows.push('<div class="pc-row is-complex"><b>Kompleks</b><div><span class="pc-tag">'+symbol(k)+'</span><p>'+info.geometry+(info.full?' · '+info.abbreviation+'; ayrıntılı yapı '+info.full:'')+'</p></div></div>')}
   // Ammine complexes: the precipitate/complex split is a teaching model, not a measured equilibrium.
   if(model.recipe?.teachingModel)rows.push('<div class="pc-row is-eq"><b>Model</b><div><p>'+(eq?.steps?.length?eq.stepNote:model.condition==='excess'?'Her damla fazla NH₃ ile karşılaşır; belirgin bir çökelti görülmeden kompleks iyonu oluşur.':'Amonyak miktarı arttıkça çökelti kısmen veya büyük ölçüde çözünerek kompleks iyon oluşturabilir.')+'</p><p class="pc-qual">Öğretim modeli · gösterilen miktarlar ölçülmüş denge değeri değildir.</p></div></div>');
   else if(model.recipe?.equilibrium)rows.push('<div class="pc-row is-eq"><b>Denge</b><div><p>'+(model.recipe.equilibriumNote||'Tepkime iki yönlüdür (⇌): ürünler oluşurken bir kısmı geri döner; tepkenlerin bir kısmı çözeltide kalır.')+'</p>'+(model.recipe.qualitative?'<p class="pc-qual">Nitel model · tanecik sayıları temsilidir; dönüşüm miktarı hesaplanmaz.</p>':'')+'</div></div>');
   const eqHTML=eq?'<div class="pc-eq"><small>Net iyon denklemi</small><p>'+eq.equation+'</p>'+(eq.steps?.length?'<small class="pc-steps-title">Ara basamaklar</small><ol class="pc-step-list">'+eq.steps.map(t=>'<li>'+t+'</li>').join('')+'</ol>':'')+[eq.steps?.length?'':eq.stepNote,rolesOpen?eq.catalyst:''].filter(Boolean).map(t=>'<small>'+t+'</small>').join('')+'</div>':'<div class="pc-eq is-none"><p>Bu modelde net değişim gösterilmiyor: iyonlar karıştı.</p></div>';
   return rows.join('')+eqHTML+'<button type="button" class="pc-replay" data-action="openParticleInspection" data-arg="reaction">↻ '+(model.events.length?'Tepkimeyi':'Karışımı')+' yeniden izle</button>';
 }
 function paintCard(step){
   if(stepNow!==step){stepNow=step;host.dataset.step=step;host.querySelectorAll('.pp-seg [data-arg]').forEach(b=>{const on=b.dataset.arg===step;b.classList.toggle('is-on',on);b.setAttribute('aria-pressed',String(on))});
     const head=host.querySelector('.pc-pane-head span');if(head&&view!=='before')head.textContent=step==='after'?'tepkime sonrası':reagentLine(model.pair[0])+' + '+reagentLine(model.pair[1])}
   const box=host.querySelector('#particleSummary');if(box){const show=step==='after';box.hidden=!show;if(show&&summaryStamp!==pairKey+rolesOpen){summaryStamp=pairKey+rolesOpen;box.innerHTML=summaryHTML()}}
 }

 /* ---------- captions ---------- */
 function transientPhase(){
   const list=model.intermediates;if(!list?.length||view!=='reaction'||time>=15.95)return '';
   const made=Math.min(...list.map(p=>model.events[p.event].start)),used=Math.min(...list.map(p=>p.consumer.start)),gone=Math.max(...list.map(p=>p.consumer.start+p.consumer.duration));
   return time<made?'':time<used?'Önce ara çökelti oluşuyor · NH₃ henüz az':time<gone?'NH₃ arttıkça çökelti çözünüyor · Kompleks iyon oluşuyor':'Çökelti çözündü · Kompleks iyon çözeltide';
 }
 function caption(){
   const solidFirst=model.initial.some(p=>p.source===0&&p.phase==='solid'),solidSecond=isSolidReagent(model.pair[1]),products=unique(model.products.filter(p=>p.kind!=='H2O')),reactants=[...model.reactedKinds].filter(k=>k!=='H2O').map(symbol);
   const spect=unique(model.spectators.filter(p=>spectatorKind(p.kind))).map(p=>symbol(p.kind));
   if(view==='before')return 'Karıştırmadan önce · '+(solidFirst||solidSecond?(solidFirst?'1':'2')+'. beherde katı iyonlar örgüde sabit; öteki beherde tanecikler suda dolaşıyor':'Tanecikler su molekülleri arasında serbestçe dolaşıyor');
   if(time>=15.95)return model.events.length?'Tepkime sonrası · Kimler değişti, kimler aynı kaldı?':'Karışım · Belirgin yeni madde gösterilmiyor; tanecikler karıştı';
   if(time<Math.min(model.transferEnd,model.firstStart-1))return (solidSecond?'Katı ekleniyor · ':'2. beher aktarılıyor · ')+'Tanecikler 1. behere geçiyor';
   if(!model.events.length)return 'Tanecikler karışıyor · Yeni kimyasal ürün oluşmuyor';
   const tp=transientPhase();if(tp)return tp;
   if(time<model.firstStart-1)return 'Tanecikler karışıyor · İyonlar su molekülleri arasında dağılıyor';
   if(time<model.lastEnd+.6){const parts=products.map(p=>p.phase==='solid'?symbol(p.kind)+' katısı oluşup dibe çöküyor':p.phase==='gas'?symbol(p.kind)+' gazı kabarcıkla sıvıdan ayrılıyor':symbol(p.kind)+' oluşuyor, suda kalıyor');return join(reactants)+' karşılaşıyor · '+(parts.length?parts.join('; '):'Yeni tanecikler oluşuyor')}
   if(model.recipe?.equilibrium)return model.recipe.qualitative?'Denge kuruluyor · Çözeltide hem tepkenler hem ürünler bulunur (nitel model)':'Denge kuruluyor · Tepkime iki yönde sürer; tepkenlerin bir kısmı çözeltide kalır';
   return 'Tepkime tamamlanıyor · '+(rolesOpen&&spect.length?join(spect)+' tepkimeye girmedi; çözeltide dolaşıyor':'Ürünler yerine oturuyor');
 }

 /* ---------- lifecycle ---------- */
 function stop(){if(!enabled)return;enabled=false;paused=false;model=null;pairKey='';host=null;layoutKey='';panes=[];summary=null;stepNow='';sprites.clear()}
 function sync(state){
   const wanted=active(state);if(!wanted){stop();return}
   if(!enabled){enabled=true;last=performance.now();lastTemperature=null}
   const a=state.selectedSlot1,b=state.selectedSlot2,condition=window.MebiData.reactionCondition?window.MebiData.reactionCondition(a,b):null;
   const key=a+'|'+b+'|'+state.experiment.run+'|'+(condition||'');
   if(pairKey!==key){model=buildModel(a,b,[window.MebiExperiment.initialAmount(a,b),window.MebiExperiment.initialAmount(b,a)],condition);compile();pairKey=key;command=-1;motion=0;layoutKey='';tab=0}
   const p=state.particleInspection;if(command!==p.revision||view!==p.view){view=p.view;time=p.time||0;command=p.revision;phaseText='';stepNow='';/* play/pause exists only in Tepkime: a new step always moves */if(paused){paused=false;if(host)syncToggles()}}
 }
 function displayState(state){
   sync(state);if(!enabled)return state;
   const now=performance.now(),dt=Math.min(.1,(now-last)/1000);last=now;
   const reduce=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
   if(!document.hidden&&!paused){motion+=dt*(reduce?.35:1);if(view==='reaction')time=Math.min(16,time+dt)}
   const path=view==='reaction'?clamp(time/5):0,pose=window.MebiExperiment.sample(path,isSolidReagent(state.selectedSlot2));
   if(!view||path===0||path>=1){secondary.group.position.copy(secondaryHome);secondary.group.rotation.set(0,0,0)}
   return{...state,labStep:view==='reaction'&&time>2.5?'observed':'predict',particleReplayProgress:view==='reaction'?ease((time-2.8)/6):0,experiment:{...state.experiment,mode:path>0&&path<1?'particle-replay':'idle',path,transfer:view==='reaction'?pose.fraction:0,flow:pose.fraction>0&&path<.8?1:0}};
 }
 function update(state,display){
   if(!enabled)return;const p=state.particleInspection;if(!p)return;
   const fraction=display.experiment.transfer,step=stepOf(),roles=!!state.particleModel?.equationSaved;if(roles!==rolesOpen){rolesOpen=roles;chipStamp=[]}
   const value=state.activeReaction.tempInit+(state.currentTemp-state.activeReaction.tempInit)*(view==='reaction'?ease((time-3)/8):0),rounded=Math.round(value*10)/10;if(lastTemperature!==rounded){lastTemperature=rounded;setTemperature(rounded)}
   const phase=caption();if(phaseText!==phase){phaseText=phase}
   window.MebiParticleInspection.paint(state,{phase,time,step,notes:model.notes});
   if(!ensureHost())return;
   paintCard(step);
   summary={...(summary||{}),fraction};
   const now=performance.now(),small=innerWidth<950||innerHeight<650;if(now-lastDraw<(small?40:30))return;lastDraw=now;
   let total=0;const paneInfo=[];
   for(const pane of panes){if(!pane.el.classList.contains('is-on')&&getComputedStyle(pane.el).display==='none'){paneInfo.push({hidden:true});continue}if(!measure(pane))continue;drawPane(pane);paintChips(pane);total+=drawn;
     paneInfo.push({source:pane.source,mixture:pane.mixture,width:pane.w,height:pane.h,zoom:pane.z,view:{x:pane.ox,y:pane.oy},drawn,counts:countKinds(pane.list),labels:pane.labels,tint:pane.tint,escaped:pane.mixture?escapedNow:0})}
   summary={fraction,paused,renderer:'2d',pair:model.pair,view,step,time,motion,showWater,focus:focusKind,tab,panes:paneInfo,drawnParticles:total,escapedGas:escapedNow,macroAtomsVisible:false,startingAmounts:model.amounts,units:model.units,initialParticles:model.initial.length,finalParticles:model.spectators.length+model.products.length,balanced:model.balanced,initialInventory:model.startInventory,finalInventory:model.endInventory,gasProducts:model.products.filter(x=>x.phase==='gas').length,solidProducts:model.products.filter(x=>x.phase==='solid').length,intermediates:(model.intermediates||[]).length,events:model.events.length,recipe:!!model.recipe,equilibrium:!!model.recipe?.equilibrium,caption:phase,notes:model.notes};
 }
 function countKinds(list){const out={};for(const p of list||[]){if(p.alpha<.5)continue;out[p.kind]=(out[p.kind]||0)+1}return out}
 // Screen rectangles of the two real beakers (tests check that the card never covers them).
 function beakerBounds(){return[main,secondary].map(vessel=>{const xs=[],ys=[];for(const x of[-vessel.radius,vessel.radius])for(const y of[0,vessel.height])for(const z of[-vessel.radius,vessel.radius]){const p=vessel.group.localToWorld(new THREE.Vector3(x,y,z)).project(camera);xs.push((p.x+1)*innerWidth/2);ys.push((1-p.y)*innerHeight/2)}return{left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...ys),bottom:Math.max(...ys)}})}
 function getSummary(){return enabled&&model&&summary?{...summary,beakerBounds:beakerBounds()}:null}
 return{sync,displayState,update,stop,get enabled(){return enabled},getSummary};
}
