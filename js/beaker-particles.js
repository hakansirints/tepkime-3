import {buildModel,template,COLORS,CHARGES,symbol,unique,isLattice,lattice,latticeAtoms,latticeSection,formulaRatio,ionicEquation,hydrationWater,complexInfo} from './particle-models.js?v=505c24e0105a';

/* One batched layer in the existing WebGL scene. No label is drawn inside a beaker. */
export function createBeakerParticles({THREE,scene,renderer,camera,controls,main,secondary,secondaryHome,setTemperature}){
 const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),ease=v=>{v=clamp(v);return v*v*(3-2*v)},mix=(a,b,u)=>a+(b-a)*u;
 let model=null,enabled=false,pairKey='',command=-1,time=0,motion=0,last=performance.now(),lastDraw=-1,stamp='',view='before',atomMesh=null,bondMesh=null,resources=[],graph=null,cameraSnapshot=null,lastPhase='',legendKey='',lastTemperature=null;
 const v=new THREE.Vector3(),w=new THREE.Vector3(),dir=new THREE.Vector3(),up=new THREE.Vector3(0,1,0),rot=new THREE.Quaternion(),euler=new THREE.Euler(),helper=new THREE.Object3D();
 let positions=[],summary=null,atomScales=[],hiddenAtoms=new Set();
 let legendHost=null,legendLayoutValid=false,legendWidth=0,legendHeight=0,legendTop=0,legendLeftHeight=0;
 const legendCamera=new THREE.Matrix4(),legendProjection=new THREE.Matrix4(),legendVessel=new THREE.Matrix4();
 let glassBindings=[],glassMaterials=[],surfaces=[];
 const surfaceTint=new THREE.Color(0xc5e6eb);
 function prepareVessels(){
   const copies=new Map();
   for(const vessel of[main,secondary]){
     vessel.group.traverse(object=>{
       const original=object.material;if(!original||!original.transmission)return;
       if(!copies.has(original)){
         // Transmission refracts the already-rendered atom silhouettes into dark halos.
         const clear=original.clone();clear.transmission=0;clear.transparent=true;clear.opacity=object.name==='beaker-glass-100ml'?.085:.32;clear.envMapIntensity=.4;
         clear.onBeforeCompile=()=>{};copies.set(original,clear);glassMaterials.push(clear);
       }
       glassBindings.push({object,vessel,original,clear:copies.get(original)});
     });
     const radius=vessel.innerRadius-.004,geometry=new THREE.RingGeometry(.0001,radius,48,8);
     const material=new THREE.MeshPhysicalMaterial({color:0xc5e6eb,transparent:true,opacity:.20,roughness:.19,metalness:0,clearcoat:.35,envMap:vessel.group.getObjectByName('beaker-glass-100ml').material.envMap,envMapIntensity:.45,side:THREE.DoubleSide,depthWrite:false});
     const mesh=new THREE.Mesh(geometry,material);mesh.name='particle-liquid-surface';mesh.rotation.x=-Math.PI/2;mesh.visible=false;vessel.group.add(mesh);
     surfaces.push({vessel,mesh,radius,stamp:''});
   }
 }
 function vesselAppearance(micro,sourceNormal=false,fraction=0){
   for(const binding of glassBindings)binding.object.material=micro&&(binding.vessel===main||!sourceNormal)?binding.clear:binding.original;
   for(const layer of surfaces){
     const {vessel,mesh,radius}=layer,isSource=vessel===secondary;
     const level=isSource?(window.MebiData.getReagent(model.pair[1]).solid?0:depth(window.MebiExperiment.defaults.solutionMl*(1-fraction))):mixedDepth(fraction);
     mesh.visible=micro&&!(isSource&&sourceNormal)&&level>.005;
     if(!mesh.visible)continue;
     mesh.position.y=vessel.floor+level+.002;mesh.material.color.copy(vessel.liquid.material.color).lerp(surfaceTint,.5);
     const key=motion+'|'+level;if(layer.stamp===key)continue;layer.stamp=key;
     const positions=mesh.geometry.attributes.position;
     for(let i=0;i<positions.count;i++){
       const x=positions.getX(i),y=positions.getY(i),edge=Math.max(0,1-(x*x+y*y)/(radius*radius));
       positions.setZ(i,Math.sin(x*22+motion*1.2)*Math.cos(y*19-motion*.9)*.005*edge);
     }
     positions.needsUpdate=true;mesh.geometry.computeVertexNormals();mesh.geometry.computeBoundingBox();
   }
 }
 function restoreVessels(){
   for(const binding of glassBindings)binding.object.material=binding.original;
   for(const material of glassMaterials)material.dispose();
   for(const {vessel,mesh}of surfaces){vessel.group.remove(mesh);mesh.geometry.dispose();mesh.material.dispose()}
   glassBindings=[];glassMaterials=[];surfaces=[];
 }
 function active(state){return !!(state?.particleInspection&&state.screen==='lab'&&!state.stageReview&&state.labStep==='observed'&&window.MebiParticleInspection.eligible(state))}
 function project(p){const a=p.clone().project(camera);return{x:(a.x+1)*innerWidth/2,y:(1-a.y)*innerHeight/2}}
 function depth(ml){return ml*Math.pow(main.height/6.68,3)/(Math.PI*Math.pow(main.innerRadius-.002,2))}
 function mixedDepth(fraction=1){return depth((window.MebiData.getReagent(model.pair[0]).solid?0:window.MebiExperiment.defaults.solutionMl)+(window.MebiData.getReagent(model.pair[1]).solid?0:window.MebiExperiment.defaults.solutionMl*fraction))}
 function solidScale(p){return p.product&&p.phase==='solid'?1.4:1}
 function extent(kind,scale=1){const t=template(kind);return{radius:Math.max(...t.atoms.map(a=>Math.hypot(...a.position)+a.radius))*scale,bottom:Math.max(...t.atoms.map(a=>a.radius-a.position[1]))*scale+.008}}
 function hash(n){const v=Math.sin(n*127.13+78.233)*43758.5453;return v-Math.floor(v)}
 function noise(seed,t){const i=Math.floor(t),u=ease(t-i);return mix(hash(seed+i*17),hash(seed+(i+1)*17),u)-.5}
 function clear(){for(const mesh of[atomMesh,bondMesh]){if(mesh){scene.remove(mesh);mesh.dispose()}}for(const r of resources)r.dispose();resources=[];atomMesh=bondMesh=null;model=graph=null;positions=[];pairKey='';legendKey='';stamp='';}
 function stop(){
   if(!enabled)return;enabled=false;restoreVessels();clear();
   if(cameraSnapshot){camera.near=cameraSnapshot.near;controls.minDistance=cameraSnapshot.minDistance;controls.zoomToCursor=cameraSnapshot.zoomToCursor;camera.updateProjectionMatrix();controls.update();cameraSnapshot=null}
   const legends=document.getElementById('beakerParticleLegends');if(legends)legends.hidden=true;
 }
 function compile(){
   const atoms=[];for(const p of model.initial){p.atomIDs=template(p.kind).atoms.map(atom=>{atoms.push({element:atom.element,radius:atom.radius});return atoms.length-1})}
   const parentPools=new Map(model.initial.map(p=>{const pools={};p.atomIDs.forEach(id=>(pools[atoms[id].element]??=[]).push(id));return[p.id,pools]}));
   for(const p of model.dissolved)p.atomIDs=template(p.kind).atoms.map(atom=>parentPools.get(p.parent)[atom.element].shift());
   for(const event of model.events){const pools={};for(const p of event.reactants)for(const id of p.atomIDs)(pools[atoms[id].element]??=[]).push(id);for(const p of event.products)p.atomIDs=template(p.kind).atoms.map(atom=>pools[atom.element].shift());if(Object.values(pools).some(ids=>ids.length))throw new Error('Reaction atom mapping failed')}
   const sources=[model.initial.filter(p=>p.source===0),model.initial.filter(p=>p.source===1)];
   for(const source of sources)source.forEach((p,i)=>{p.rank=i/source.length*.94;p.order=i;p.seed=p.id*19+3});
   for(const p of model.dissolved){const parent=model.initial[p.parent];p.rank=parent.rank;p.order=parent.order;p.seed=parent.seed+(p.kind===parent.kind?0:p.id*.31)}
   model.products.forEach((p,i)=>{p.order=i;p.seed=p.id*19+3});
   assignLattices();
   for(const event of model.events){let arrival=0;for(const p of event.reactants)if(p.source===1){let a=0,b=1;for(let i=0;i<18;i++){const mid=(a+b)/2;if(window.MebiExperiment.sample(mid,!!window.MebiData.getReagent(model.pair[1]).solid).fraction<p.rank+.04)a=mid;else b=mid}arrival=Math.max(arrival,b*5)}event.start=Math.max(2.8+event.index/Math.max(1,model.events.length)*5,arrival+.15);event.duration=1.3}
   assignHydration();
   const geometry=new THREE.SphereGeometry(1,innerHeight<650||innerWidth<950?8:12,innerHeight<650||innerWidth<950?6:8),bondGeometry=new THREE.CylinderGeometry(1,1,1,6),material=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.38,metalness:.05}),bondMaterial=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.65});
   atomMesh=new THREE.InstancedMesh(geometry,material,atoms.length);bondMesh=new THREE.InstancedMesh(bondGeometry,bondMaterial,Math.max(1,atoms.length*3));atomMesh.name='laboratory-particle-atoms';bondMesh.name='laboratory-particle-bonds';
   resources=[geometry,bondGeometry,material,bondMaterial];for(const mesh of[atomMesh,bondMesh]){mesh.castShadow=mesh.receiveShadow=false;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);scene.add(mesh)}
   atoms.forEach((a,i)=>atomMesh.setColorAt(i,new THREE.Color(COLORS[a.element])));atomMesh.instanceColor.needsUpdate=true;bondMesh.setColorAt(0,BOND_COLORS.plain);
   positions=atoms.map(()=>new THREE.Vector3());atomScales=new Float32Array(atoms.length).fill(1);hiddenAtoms.clear();return{atoms};
 }
 // Ionic solids sit as one lattice section on the beaker floor (see particle-models.js).
 // A partly consumed solid reagent keeps its remaining units in the lower, whole layers; the
 // consumed units leave the top, and the product section settles on what remains (e.g. an
 // Ag₂CO₃ layer on CaCO₃).
 function assignLattices(){
   const solidLattice=p=>p.phase==='solid'&&isLattice(p.kind);
   const remainingIDs=new Set(model.spectators.map(p=>p.parent));
   const place=(list,options,scale,reagent)=>{const byKind=new Map();for(const p of list)if(solidLattice(p))(byKind.get(p.kind)||byKind.set(p.kind,[]).get(p.kind)).push(p);for(const[kind,found]of byKind){const items=reagent?[...found.filter(p=>remainingIDs.has(p.id)),...found.filter(p=>!remainingIDs.has(p.id))]:found,left=reagent?found.filter(p=>remainingIDs.has(p.id)).length:0,layout=lattice(kind,items.length,left&&left<items.length?{...options,fullLayers:left}:options);items.forEach((p,unit)=>{p.lattice={layout,unit,scale,center:layout.units[unit].center,atoms:latticeAtoms(kind,layout,unit),mainBase:0}})}};
   const top=items=>Math.max(0,...items.filter(p=>p.lattice).map(p=>{const l=p.lattice;return (l.mainBase+Math.max(...l.atoms.map((a,i)=>a[1]+l.center[1]+template(p.kind).atoms[i].radius)))*l.scale}));
   for(const source of[0,1])place(model.initial.filter(p=>p.source===source),{maxHalf:.28},1,true);
   const first=model.initial.filter(p=>p.source===0&&p.lattice),firstTop=first.length?top(first)+.01:0;
   for(const p of model.initial)if(p.source===1&&p.lattice)p.lattice.mainBase=firstTop;
   for(const p of model.dissolved){const parent=model.initial[p.parent];if(p.phase==='solid'&&parent.lattice&&p.kind===parent.kind)p.lattice=parent.lattice}
   place(model.products,{maxHalf:.21},1.4,false);
   const remaining=model.spectators.filter(p=>p.lattice),base=remaining.length?top(remaining)/1.4+.006:0;
   for(const p of model.products)if(p.lattice)p.lattice.mainBase=base;
 }
 // Hydration: solvent waters of the same beaker sit next to the aqueous ions, O end toward a
 // cation and an H end toward an anion (particle-models.js hydrationWater). Waters around an ion
 // that reacts are released while that reaction event runs; a few waters always stay free.
 const SHELL_DIRS=[[.94,.34,0],[-.94,.34,0],[0,-.34,.94],[0,-.34,-.94]];
 function assignHydration(){
   const freeWaters=new Set(model.spectators.map(p=>p.id)),eventOf=new Map();
   for(const event of model.events)for(const item of event.reactants)eventOf.set(item.id,event);
   for(const[list,stage]of[[model.initial,'before'],[model.dissolved,'reaction']])for(const source of[0,1]){
     const ions=list.filter(p=>p.source===source&&p.phase==='aqueous'&&CHARGES[p.kind]&&!p.dissolving&&!p.product);
     const cations=ions.filter(p=>CHARGES[p.kind]>0),anions=ions.filter(p=>CHARGES[p.kind]<0),ordered=[];
     for(let i=0;i<Math.max(cations.length,anions.length);i++){if(cations[i])ordered.push(cations[i]);if(anions[i])ordered.push(anions[i])}
     const waters=list.filter(p=>p.source===source&&p.solvent&&p.kind==='H2O'&&(stage==='before'||freeWaters.has(p.id)));
     const budget=Math.max(0,waters.length-4);let w=0;
     for(let pass=0;pass<2;pass++)for(const ion of ordered){
       if(w>=budget)break;const water=waters[w++],dir=SHELL_DIRS[(pass*2+ion.id)%4],atoms=hydrationWater(ion.kind,dir);
       water.hydration={ion,stage,cation:CHARGES[ion.kind]>0,atoms,event:stage==='reaction'?eventOf.get(ion.id)||null:null};water.rank=ion.rank;
       ion.shell=Math.max(ion.shell||0,...atoms.map((a,i)=>Math.hypot(...a)+template('H2O').atoms[i].radius))-extent(ion.kind).radius;
     }
   }
 }
 // World coordinates of an item's atoms, honouring hydration (shell → free while it reacts).
 function coordsOf(item,fraction){
   const h=item.hydration;if(!h)return particleAtoms(item,center(item,fraction,0,motion),motion);
   const ion=center(h.ion,fraction,0,motion),s=main.group.scale.x,shell=h.atoms.map(a=>new THREE.Vector3(a[0]*s,a[1]*s,a[2]*s).add(ion));
   const release=h.event&&view==='reaction'?ease((time-h.event.start)/h.event.duration):0;
   if(release<=0)return shell;const free=particleAtoms(item,center(item,fraction,0,motion),motion);return shell.map((v,i)=>v.lerp(free[i],release));
 }
 function latticeLocal(p,floor,base){const {center,scale}=p.lattice;return new THREE.Vector3(center[0]*scale,floor+.004+base*scale+center[1]*scale,center[2]*scale)}
 function sync(state){
   const wanted=active(state);if(!wanted){stop();return}
   if(!enabled){enabled=true;prepareVessels();cameraSnapshot={near:camera.near,minDistance:controls.minDistance,zoomToCursor:controls.zoomToCursor};camera.near=.0015;controls.minDistance=.015;controls.zoomToCursor=true;camera.updateProjectionMatrix();controls.update();last=performance.now();lastTemperature=null}
   const a=state.selectedSlot1,b=state.selectedSlot2,condition=window.MebiData.reactionCondition?window.MebiData.reactionCondition(a,b):null;
   const key=a+'|'+b+'|'+state.experiment.run+'|'+(condition||'');
   if(pairKey!==key){clear();model=buildModel(a,b,[window.MebiExperiment.initialAmount(a,b),window.MebiExperiment.initialAmount(b,a)],condition);graph=compile();pairKey=key;command=-1;motion=0}
   const p=state.particleInspection;if(command!==p.revision||view!==p.view){view=p.view;time=p.time||0;command=p.revision;stamp='';lastPhase='';legendKey=''}
 }
 function displayState(state){
   sync(state);if(!enabled)return state;
   const p=state.particleInspection,now=performance.now(),dt=Math.min(.1,(now-last)/1000);last=now;
   if(!document.hidden){motion+=dt;if(view==='reaction')time=Math.min(16,time+dt)}
   const path=view==='reaction'?clamp(time/5):0,pose=window.MebiExperiment.sample(path,!!window.MebiData.getReagent(state.selectedSlot2).solid);
   if(!view||path===0||path>=1){secondary.group.position.copy(secondaryHome);secondary.group.rotation.set(0,0,0)}
   return{...state,labStep:view==='reaction'&&time>2.5?'observed':'predict',particleReplayProgress:view==='reaction'?ease((time-2.8)/6):0,experiment:{...state.experiment,mode:path>0&&path<1?'particle-replay':'idle',path,transfer:view==='reaction'?pose.fraction:0,flow:pose.fraction>0&&path<.8?1:0}};
 }
 function center(p,fraction,flow,clock){
   const vessel=p.source?secondary:main,h=p.source?depth(window.MebiExperiment.defaults.solutionMl*(1-fraction)):mixedDepth(fraction),seed=p.seed||p.id*19+3;
   const size=extent(p.kind),radius=size.radius+(p.shell||0),safe=Math.max(.10,vessel.innerRadius-radius-.018);
   let x,y,z;
   if(p.lattice){
     const local=latticeLocal(p,vessel.floor,p.source?0:p.lattice.mainBase);x=local.x+noise(seed,clock*7)*.0008;y=local.y+noise(seed+2,clock*6)*.0008;z=local.z;
   }else if(p.phase==='solid'){
     const index=p.order||0,step=.12;x=((index%3)-1)*step;z=((Math.floor(index/3)%3)-1)*step;y=vessel.floor+size.bottom+Math.floor(index/9)*.09;
     x+=noise(seed,clock*7)*.0018;y+=noise(seed+2,clock*6)*.0018;
   }else{
     const angle=hash(seed+1)*Math.PI*2,r=Math.sqrt(hash(seed+4))*.94*safe;x=Math.cos(angle)*r+noise(seed+5,clock*.6)*.026;z=Math.sin(angle)*r+noise(seed+8,clock*.6)*.026;
     const range=Math.max(.02,h-radius*2-.018);y=vessel.floor+radius+.008+(hash(seed+6)*.88+.06)*range+noise(seed+9,clock*.7)*Math.min(.018,range*.12);
   }
   let local=new THREE.Vector3(x,y,z),position=vessel.group.localToWorld(local);
   if(view==='reaction'&&p.source){
     const u=fraction>=.9999?1:ease((fraction-p.rank)/.04),targetLocal=p.lattice?latticeLocal(p,main.floor,p.lattice.mainBase):new THREE.Vector3(x,p.phase==='solid'?main.floor+size.bottom+Math.floor((p.order||0)/9)*.09:main.floor+radius+.008+(hash(seed+6)*.88+.06)*Math.max(.02,mixedDepth(fraction)-radius*2-.018),z),target=main.group.localToWorld(targetLocal);
     if(u>=1)position=target;else if(u>0){const exit=secondary.group.localToWorld(secondary.spoutPoint.clone()),entry=main.group.localToWorld(new THREE.Vector3(-.025,main.floor+mixedDepth(fraction)+.025,0));if(u<.2)position.lerp(exit,u/.2);else if(u<.8)position.copy(exit).lerp(entry,(u-.2)/.6);else position.copy(entry).lerp(target,(u-.8)/.2)}
   }
   return position;
 }
 function productCenter(p,clock){
   const h=mixedDepth(),local=new THREE.Vector3(),age=Math.max(0,time-model.events[p.event].start-1),i=p.order,seed=p.seed,size=extent(p.kind,solidScale(p));
   if(p.lattice){
     // The section forms in suspension and settles as one block.
     const settle=ease((time-9)/5),c=latticeLocal(p,main.floor,p.lattice.mainBase);
     local.set(c.x+noise(seed,clock*7)*.0008,mix(main.floor+h*.45+p.lattice.center[1]*p.lattice.scale,c.y,settle),c.z);
   }else if(p.phase==='solid'){
     const count=model.products.filter(x=>x.phase==='solid').indexOf(p),columns=3,salt=['AgCl','AgI','CuI'].includes(p.kind),spacing=salt?.235:.16,settle=ease((time-9)/5);
     local.set((count%columns-1)*spacing,mix(main.floor+h*.45,main.floor+size.bottom+Math.floor(count/9)*.12,settle),(Math.floor(count/3)%3-1)*.115);local.x+=noise(seed,clock*7)*.002;local.y+=noise(seed+1,clock*7)*.002;
   }else if(p.phase==='gas'){
     const rise=ease(age/4);local.set(noise(seed,clock*.7)*.36,main.floor+h*.62+rise*(main.height-h*.62+.20)+noise(seed+3,clock*.8)*.035,noise(seed+4,clock*.7)*.30);
   }else{
     const a=hash(seed)*Math.PI*2,r=Math.sqrt(hash(seed+3))*.90*Math.max(.06,main.innerRadius-size.radius-.018);local.set(Math.cos(a)*r+noise(seed+5,clock*.6)*.025,main.floor+size.radius+.009+hash(seed+4)*Math.max(.015,h-size.radius*2-.018)+noise(seed+7,clock*.6)*.006,Math.sin(a)*r+noise(seed+9,clock*.6)*.025);
   }
   return main.group.localToWorld(local);
 }
 function particleAtoms(p,position,clock){if(p.lattice){const s=main.group.scale.x*p.lattice.scale;return p.lattice.atoms.map(a=>new THREE.Vector3(a[0]*s,a[1]*s,a[2]*s).add(position))}const t=template(p.kind),moving=p.phase!=='solid',salt=p.product&&['AgCl','AgI','CuI'].includes(p.kind),solidIndex=salt?model.products.filter(x=>x.phase==='solid').indexOf(p):0,parity=(Math.floor(solidIndex/3)%3+Math.floor(solidIndex/9))%2;euler.set(moving?clock*.31+p.seed:0,moving?clock*.37+p.seed*.7:salt?parity*Math.PI:0,moving?clock*.25:0);rot.setFromEuler(euler);return t.atoms.map(a=>new THREE.Vector3(...a.position).applyQuaternion(rot).multiplyScalar(main.group.scale.x*solidScale(p)).add(position))}
 let bondCount=0,geometryCheck=null;
 const BOND_COLORS={plain:new THREE.Color(0xb2b9b7),N:new THREE.Color(0x4f7cff),O:new THREE.Color(0xef5350)};
 // Live audit of what is actually drawn: hydration ends and ligand donor directions.
 function checkGeometry(){
   const mean=ids=>ids.reduce((v,id)=>v.add(positions[id]),new THREE.Vector3()).multiplyScalar(1/ids.length);
   let hydChecked=0,hydBad=0,cxChecked=0,cxBad=0;
   for(const item of view==='before'?model.initial:model.dissolved){
     const h=item.hydration;if(!h||item.atomIDs.some(id=>hiddenAtoms.has(id))||(h.event&&view==='reaction'&&time>=h.event.start))continue;
     const ion=mean(h.ion.atomIDs),[o,h1,h2]=item.atomIDs.map(id=>positions[id].distanceTo(ion));hydChecked++;
     if(h.cation?!(o<Math.min(h1,h2)):!(Math.min(h1,h2)<o))hydBad++;
   }
   const formed=item=>!item.product||(view==='reaction'&&time>=model.events[item.event].start+model.events[item.event].duration);
   for(const item of[...model.dissolved,...model.products]){
     if(!complexInfo(item.kind)||!formed(item)||item.atomIDs.some(id=>hiddenAtoms.has(id)))continue;
     const t=template(item.kind),P=item.atomIDs.map(id=>positions[id]),metal=P[0],donors=[];
     for(const[a,b,,kind]of t.bonds){if(!kind)continue;const hs=kind==='N'?[b+1,b+2,b+3]:[b+1,b+2];cxChecked++;donors.push(b);if(hs.some(i=>P[i].distanceTo(metal)<=P[b].distanceTo(metal)))cxBad++}
     if(item.kind==='AgNH3'){cxChecked++;const u=P[donors[0]].clone().sub(metal).normalize(),v=P[donors[1]].clone().sub(metal).normalize();if(u.dot(v)>-.99)cxBad++}
   }
   return{hydration:{checked:hydChecked,violations:hydBad},complexes:{checked:cxChecked,violations:cxBad}};
 }
 function drawBonds(p,coords,weight=1){if(weight<.015||p.atomIDs.some(id=>hiddenAtoms.has(id)))return;const t=template(p.kind);for(const[a,b,order=1,kind]of t.bonds)for(let index=0;index<order;index++){const thick=(kind?.0032:.0045)*main.group.scale.x*weight;
   v.copy(coords[b]).sub(coords[a]);const length=v.length();dir.copy(v).normalize();w.crossVectors(dir,Math.abs(dir.z)<.9?new THREE.Vector3(0,0,1):up).normalize().multiplyScalar((index-(order-1)/2)*.0045*main.group.scale.x);
   helper.position.copy(coords[a]).add(coords[b]).multiplyScalar(.5).add(w);helper.quaternion.setFromUnitVectors(up,dir);helper.scale.set(thick,length,thick);helper.updateMatrix();bondMesh.setColorAt(bondCount,kind==="N"?BOND_COLORS.N:kind==="O"?BOND_COLORS.O:BOND_COLORS.plain);bondMesh.setMatrixAt(bondCount++,helper.matrix);
 }}
 // Ionic solids: a small front section of the lattice (two formula units) instead of one "molecule".
 function latticeSVG(kind,width,height,label){const {points}=latticeSection(kind),xs=points.flatMap(p=>[p.position[0]-p.radius,p.position[0]+p.radius]),ys=points.flatMap(p=>[p.position[1]-p.radius,p.position[1]+p.radius]),k=Math.min((width-4)/(Math.max(...xs)-Math.min(...xs)),(height-4)/(Math.max(...ys)-Math.min(...ys))),cx=(Math.max(...xs)+Math.min(...xs))/2,cy=(Math.max(...ys)+Math.min(...ys))/2;let html='<svg viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+label+'">';for(const p of[...points].sort((a,b)=>a.position[2]-b.position[2])){const x=width/2+(p.position[0]-cx)*k,y=height/2-(p.position[1]-cy)*k,r=p.radius*k;html+='<circle cx="'+x.toFixed(2)+'" cy="'+y.toFixed(2)+'" r="'+r.toFixed(2)+'" fill="'+COLORS[p.element]+'" stroke="#65716a55" stroke-width=".4"/><circle cx="'+(x-r*.25).toFixed(2)+'" cy="'+(y-r*.3).toFixed(2)+'" r="'+(r*.35).toFixed(2)+'" fill="#ffffff" opacity=".28"/>'}return html+'</svg>'}
 function sampleSVG(kind){if(isLattice(kind))return latticeSVG(kind,40,32,symbol(kind)+' örgü kesiti');const t=template(kind),project=a=>[20+(a.position[0]+a.position[2]*.28)*170,16-(a.position[1]-a.position[2]*.22)*170];let html='<svg viewBox="0 0 40 32" role="img" aria-label="'+symbol(kind)+' modeli">';for(const[a,b,order=1,kind]of t.bonds){const[x1,y1]=project(t.atoms[a]),[x2,y2]=project(t.atoms[b]);for(let i=0;i<order;i++)html+='<line x1="'+x1+'" y1="'+(y1+(i-(order-1)/2)*2)+'" x2="'+x2+'" y2="'+(y2+(i-(order-1)/2)*2)+'" stroke="'+(kind==='N'?'#4f7cff':kind==='O'?'#ef5350':'#9ba8a6')+'" stroke-width="'+(kind?1.5:2)+'"/>'}for(const a of [...t.atoms].sort((a,b)=>a.position[2]-b.position[2])){const[x,y]=project(a),r=Math.max(2,a.radius*175);html+='<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+COLORS[a.element]+'" stroke="#65716a55" stroke-width=".4"/><circle cx="'+(x-r*.25)+'" cy="'+(y-r*.3)+'" r="'+r*.35+'" fill="#ffffff" opacity=".28"/>'}return html+'</svg>'}
 function legendHTML(title,items){return '<h4>'+title+'</h4>'+(items.length?unique(items).map(p=>'<div class="beaker-particle-key" data-species="'+p.kind+'"'+'>'+sampleSVG(p.kind)+'<span>'+symbol(p.kind)+'<small>'+ (p.phase==='solid'&&!CHARGES[p.kind]?'katı · örgü kesiti':p.phase==='gas'?'gaz':p.kind==='H2O'?'su':'suda')+'</small>'+(p.phase==='solid'&&isLattice(p.kind)?'<small class="beaker-particle-ratio">'+formulaRatio(p.kind)+'</small>':'')+complexLines(p.kind)+'</span></div>').join(''):'<p class="beaker-particle-empty">Yeni ürün oluşmaz.</p>')}
 // Complex ions: geometry, and for copper the note that the short formula is an abbreviation.
 function complexLines(kind){const info=complexInfo(kind);if(!info)return '';return '<small class="beaker-particle-ratio">'+info.geometry+'</small>'+(info.full?'<small class="beaker-particle-abbr">'+info.abbreviation+' · ayrıntılı yapı '+info.full+'</small>':'')}
 const complexNote=items=>{const kinds=unique(items).map(p=>complexInfo(p.kind)).filter(Boolean);if(!kinds.length)return '';const metals=[...new Set(kinds.map(k=>k.metal))].join('/'),o=kinds.some(k=>k.bonds.includes('O'));return '<p class="beaker-particle-bond-key"><span><i style="background:#4f7cff"></i>'+metals+'–N (NH₃)</span>'+(o?'<span><i style="background:#ef5350"></i>Cu–O (eksenel su)</span>':'')+'</p>'};
 const latticeNote=items=>items.some(p=>p.phase==='solid'&&isLattice(p.kind))?'<p class="beaker-particle-scale-note">Temsili örgü kesiti; ölçekli değildir.</p>':'';
 function equationHTML(){const eq=ionicEquation(model);if(!eq)return '';return '<div class="beaker-particle-equation"><h4>Net iyon denklemi</h4><p>'+eq.equation+'</p>'+[eq.remain,eq.catalyst].filter(Boolean).map(t=>'<small>'+t+'</small>').join('')+yieldNote()+'</div>'}
 // Amounts are an idealised teaching model, not a measured yield or a solubility equilibrium.
 function yieldNote(){const solid=model.products.some(p=>p.phase==='solid');return '<small class="beaker-particle-model-note">Öğretim modeli: sınırlayıcı tepkenin tamamen tükendiği varsayılır; gösterilen miktarlar ölçülmüş verim değildir.'+(solid?' Az çözünen katının bir kısmı gerçekte çözeltide kalır.':'')+'</small>'}
 function legends(fraction){
   const host=document.getElementById('beakerParticleLegends');if(!host)return;host.hidden=false;
   if(legendHost!==host){legendHost=host;legendKey='';legendLayoutValid=false}
   const left=host.querySelector('[data-particle-legend="left"]'),right=host.querySelector('[data-particle-legend="right"]'),mixture=view==='reaction'&&fraction>=.9999;
   const key=(mixture?'mixture':'before')+'|'+pairKey;
   if(key!==legendKey){
     legendKey=key;legendLayoutValid=false;left.classList.toggle('is-merged',mixture);
     const firstItems=model.initial.filter(p=>p.source===0),secondItems=model.initial.filter(p=>p.source===1);
     left.innerHTML=mixture?legendHTML('Karışımda kalanlar',model.spectators)+legendHTML('Karışım ürünleri',model.products)+complexNote([...model.spectators,...model.products])+equationHTML()+latticeNote([...model.spectators,...model.products]):legendHTML('1. beher',firstItems)+complexNote(firstItems)+latticeNote(firstItems);
     right.innerHTML=legendHTML('2. beher',secondItems)+complexNote(secondItems)+latticeNote(secondItems);
   }
   // Follow the actual transfer in both playback and timeline scrubbing.
   const fade=view==='reaction'?ease(fraction):0,hidden=fade>=.9999;
   if(right.hidden!==hidden){right.hidden=hidden;legendLayoutValid=false;}
   right.style.opacity=String(1-fade);right.setAttribute('aria-hidden',String(hidden));
   // Re-layout whenever anything the position depends on changes, not only the camera:
   // the first beaker, the header height and the legend's own height.
   const top=(document.querySelector('.mebi-top-shell')?.getBoundingClientRect().bottom||70)+10,leftHeightNow=left.offsetHeight;
   if(legendLayoutValid&&legendWidth===innerWidth&&legendHeight===innerHeight&&legendTop===top&&legendLeftHeight===leftHeightNow&&legendCamera.equals(camera.matrixWorld)&&legendProjection.equals(camera.projectionMatrix)&&legendVessel.equals(main.group.matrixWorld))return;
   legendLayoutValid=true;legendWidth=innerWidth;legendHeight=innerHeight;legendTop=top;legendLeftHeight=leftHeightNow;legendCamera.copy(camera.matrixWorld);legendProjection.copy(camera.projectionMatrix);legendVessel.copy(main.group.matrixWorld);
   const dock=document.getElementById('benchDock')?.getBoundingClientRect(),bottom=innerHeight-10;
   const corners=vessel=>{const points=[];for(const x of[-vessel.radius,vessel.radius])for(const y of[0,vessel.height])for(const z of[-vessel.radius,vessel.radius]){const point=new THREE.Vector3(x,y,z);points.push(project(vessel===main?vessel.group.localToWorld(point):point.multiplyScalar(secondary.group.scale.x).add(secondaryHome)))}return points};
   const first=corners(main),second=corners(secondary),firstLeft=Math.min(...first.map(p=>p.x)),firstRight=Math.max(...first.map(p=>p.x)),secondLeft=Math.min(...second.map(p=>p.x)),secondRight=Math.max(...second.map(p=>p.x)),firstTop=Math.min(...first.map(p=>p.y)),firstBottom=Math.max(...first.map(p=>p.y));
   for(const node of[left,right])node.style.maxHeight=Math.max(80,bottom-top)+'px';
   const width=left.getBoundingClientRect().width,rightWidth=parseFloat(getComputedStyle(right).width)||width,gap=innerHeight<650?6:8;
   const isRightDock=dock&&dock.left>innerWidth*0.4&&dock.top<innerHeight*0.6;
   const maxRight=isRightDock?(dock.left-8):(innerWidth-8);
   // The second beaker is anchored at its resting place (secondaryHome), never at its live
   // position: while pouring it hangs over the first beaker, and a layout taken then would put
   // the merged legend in front of the beaker until the camera moved again.
   let b1Right=firstRight,b2Left=secondLeft;
   if(window.LabScene&&typeof window.LabScene.getCameraFraming==='function'){
     try{
       const framing=window.LabScene.getCameraFraming();
       if(framing&&framing.beakers&&framing.beakers.length>=1)b1Right=framing.beakers[0].right;
     }catch(err){}
   }
   const midBetween=(b1Right+b2Left)/2;
   const leftX=mixture?(midBetween-width/2):firstLeft-width+48;
   const rightX=secondRight-40;
   const height=Math.max(left.getBoundingClientRect().height,right.hidden?0:right.getBoundingClientRect().height),y=Math.max(top,Math.min(firstTop+(firstBottom-firstTop)*.3,bottom-height));
   left.style.left=Math.max(6,Math.min(leftX,maxRight-width))+'px';
   right.style.left=Math.max(6,Math.min(rightX,maxRight-rightWidth))+'px';left.style.top=right.style.top=y+'px';

 }
 function update(state,display){
   if(!enabled)return;const p=state.particleInspection;if(!p)return;
   const visible=p.micro;atomMesh.visible=bondMesh.visible=visible;
   const lowDetail=innerHeight<650||innerWidth<950;if(graph.lowDetail!==lowDetail){const geometry=new THREE.SphereGeometry(1,lowDetail?8:12,lowDetail?6:8);atomMesh.geometry.dispose();atomMesh.geometry=geometry;resources[0]=geometry;graph.lowDetail=lowDetail}
   if(!visible){vesselAppearance(false);last=performance.now();const host=document.getElementById('beakerParticleLegends');if(host)host.hidden=true;if(lastTemperature!==state.currentTemp){lastTemperature=state.currentTemp;setTemperature(state.currentTemp)}window.MebiParticleInspection.paint(state,{phase:'Deneyin normal görünümü',time,notes:model.notes});return}
   main.group.updateMatrixWorld(true);secondary.group.updateMatrixWorld(true);
   const sourceNormal=view==='reaction'&&display.experiment.path>0&&display.experiment.path<1;
   vesselAppearance(true,sourceNormal,display.experiment.transfer);
   for(const vessel of(sourceNormal?[main]:[main,secondary])){vessel.liquid.material.opacity=.065;vessel.surface.visible=vessel.powder.visible=vessel.grains.visible=vessel.sediment.visible=false}
   for(const name of['precipitate-flakes']){const item=scene.getObjectByName(name);if(item)item.visible=false}
   const f=display.experiment.transfer,now=performance.now(),key=view+'|'+time+'|'+motion+'|'+f,shouldDraw=key!==stamp&&(innerHeight>=650&&innerWidth>=950||now-lastDraw>=25);
   if(shouldDraw){stamp=key;lastDraw=now;bondCount=0;atomScales.fill(1);hiddenAtoms.clear();
     // The source and its stream remain macroscopic; reveal its atoms only inside the receiver.
     if(sourceNormal&&f<.9999)for(const item of model.initial)if(item.source===1&&f<item.rank+.04)for(const id of item.atomIDs)hiddenAtoms.add(id);
     const initialCoords=new Map();for(const item of model.initial){const coords=coordsOf(item,f);initialCoords.set(item.id,coords);item.atomIDs.forEach((id,i)=>positions[id].copy(coords[i]))}
     if(view==='before'){for(const item of model.initial)drawBonds(item,initialCoords.get(item.id))}
     else{
       const dissolution=ease((time-1.5)/2),dissolvedCoords=new Map();
       for(const item of model.dissolved){const coords=coordsOf(item,f);dissolvedCoords.set(item.id,coords);item.atomIDs.forEach((id,i)=>{if(item.dissolving){w.copy(coords[i]);coords[i].copy(positions[id]).lerp(w,dissolution)}positions[id].copy(coords[i])})}
       const inReaction=new Set();for(const event of model.events){const u=ease((time-event.start)/event.duration);if(u===0)continue;for(const item of event.reactants){inReaction.add(item.id);if(u<.5)drawBonds(item,dissolvedCoords.get(item.id),1-u*2)}for(const item of event.products){const coords=particleAtoms(item,productCenter(item,motion),motion);item.atomIDs.forEach((id,i)=>{positions[id].lerp(coords[i],u);atomScales[id]=mix(1,solidScale(item),u)});if(u>=.5)drawBonds(item,item.atomIDs.map(id=>positions[id]),(u-.5)*2)}}
       for(const item of model.dissolved)if(!inReaction.has(item.id))drawBonds(item,dissolvedCoords.get(item.id));
     }
     graph.atoms.forEach((atom,index)=>{helper.position.copy(positions[index]);helper.rotation.set(0,0,0);helper.scale.setScalar(hiddenAtoms.has(index)?0:atom.radius*main.group.scale.x*atomScales[index]);helper.updateMatrix();atomMesh.setMatrixAt(index,helper.matrix)});atomMesh.instanceMatrix.needsUpdate=true;bondMesh.count=bondCount;bondMesh.instanceMatrix.needsUpdate=true;if(bondMesh.instanceColor)bondMesh.instanceColor.needsUpdate=true;geometryCheck=checkGeometry();
   }
   const noReaction=!model.events.length,phase=view==='before'?'Dökülmeden önce · İki ayrı beher':time<1.1?'Aktarım başlıyor':time<3?'İkinci beher birinciye aktarılıyor':noReaction?'Tanecikler karışıyor; yeni kimyasal ürün oluşmuyor':time<9?'Atomlar ve iyonlar yeniden düzenleniyor':time<15.95?'Ürünler oluşuyor; gaz yükselir, katı çökelir':'Son durum · Tanecik hareketi sürer';
   if(lastPhase!==phase){lastPhase=phase;window.MebiParticleInspection.paint(state,{phase,time,notes:model.notes})}else window.MebiParticleInspection.paint(state,{phase,time,notes:model.notes});
   legends(display.experiment.transfer);const value=state.activeReaction.tempInit+(state.currentTemp-state.activeReaction.tempInit)*(view==='reaction'?ease((time-3)/8):0),rounded=Math.round(value*10)/10;if(lastTemperature!==rounded){lastTemperature=rounded;setTemperature(rounded)}
   summary={geometry:geometryCheck,mergedLegend:view==='reaction'&&window.MebiExperiment.sample(clamp(time/5),!!window.MebiData.getReagent(model.pair[1]).solid).fraction>=.9999,sourceNormal,hiddenSourceAtoms:hiddenAtoms.size,visibleAtoms:graph.atoms.length-hiddenAtoms.size,solidParticleScale:1.4,vesselVisuals:[main,secondary].map(vessel=>({opacity:vessel.liquid.material.opacity,powder:vessel.powder.visible,liquid:vessel.liquid.visible})),pair:model.pair,view,time,motion,macroAtomsVisible:atomMesh.visible,startingAmounts:model.amounts,atoms:graph.atoms.length,initialParticles:model.initial.length,finalParticles:model.spectators.length+model.products.length,balanced:model.balanced,initialInventory:model.startInventory,finalInventory:model.endInventory,gasProducts:model.products.filter(x=>x.phase==='gas').length,solidProducts:model.products.filter(x=>x.phase==='solid').length,recipe:!!model.recipe,drawCalls:renderer.info.render.calls,geometries:renderer.info.memory.geometries,notes:model.notes,beakerUUIDs:[main.group.uuid,secondary.group.uuid]};
 }
 function getSummary(){
   if(!enabled||!model||!summary)return null;
   const bounds=vessel=>{const points=[];for(const x of[-vessel.radius,vessel.radius])for(const y of[0,vessel.height])for(const z of[-vessel.radius,vessel.radius])points.push(project(vessel.group.localToWorld(new THREE.Vector3(x,y,z))));return{left:Math.min(...points.map(p=>p.x)),right:Math.max(...points.map(p=>p.x)),top:Math.min(...points.map(p=>p.y)),bottom:Math.max(...points.map(p=>p.y))}};
   let outsideVessel=0;const tested=view==='before'?model.initial:time>=15.95?[...model.spectators,...model.products]:[];for(const item of tested){if(item.phase==='gas')continue;const vessel=view==='before'&&item.source?secondary:main;for(const id of item.atomIDs){const local=vessel.group.worldToLocal(positions[id].clone()),radius=graph.atoms[id].radius*atomScales[id];if(Math.hypot(local.x,local.z)+radius>vessel.innerRadius+.003||local.y-radius<vessel.floor-.003||local.y+radius>vessel.rimHeight+.003)outsideVessel++}}
   const cameraInBeakers=[main,secondary].map(vessel=>{const local=vessel.group.worldToLocal(camera.position.clone());return Math.hypot(local.x,local.z)<vessel.innerRadius&&local.y>vessel.floor&&local.y<vessel.rimHeight});
   return{...summary,time,motion,macroAtomsVisible:atomMesh.visible,glassTransmission:[main,secondary].map(v=>v.group.getObjectByName('beaker-glass-100ml').material.transmission),liquidSurfaces:surfaces.map(({mesh})=>({visible:mesh.visible,height:mesh.position.y,waveRange:mesh.geometry.boundingBox?mesh.geometry.boundingBox.max.z-mesh.geometry.boundingBox.min.z:0})),outsideVessel,cameraInBeakers,beakerBounds:[bounds(main),bounds(secondary)]};
 }
 return{sync,displayState,update,stop,get enabled(){return enabled},getSummary};
}
