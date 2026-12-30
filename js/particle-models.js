/* Qualitative, balanced teaching models. Water and particle sizes are not to scale.
 * Net ionic conventions: OpenStax Chemistry 2e, 4.1–4.2, 15.1.
 * Iodide/copper catalysis retains the catalyst; intermediate pathways are omitted.
 */
export const COLORS={H:'#FFFFFF',O:'#FF0D0D',N:'#3050F8',C:'#333333',Na:'#AB5CF2',K:'#EC4899',Cl:'#1FF01F',Ca:'#00E676',Ag:'#C0C0C0',Pb:'#575961',Cu:'#C88033',I:'#940094'};
const atomicRadii={H:.0090,O:.0165,N:.0170,C:.0175,Cu:.0195,Na:.0240,Cl:.0250,Ca:.0255,Ag:.0288,Pb:.0305,K:.0315,I:.0340};
export const CHARGES={H3O:1,Na:1,K:1,Cl:-1,I:-1,Ca:2,Ag:1,Pb:2,Cu:2,OH:-1,NO3:-1,HCO3:-1,CO3:-2,NH4:1,HO2:-1,CuCl4:-2,AgNH3:1,CuNH3:2};
const FORMULAS={AgNH3:'AgN2H6',CuNH3:'CuN4H12',CuCl4:'CuCl4',malachite:'Cu2CO5H2',AgMetal:'Ag'};
// Spoken names for the species tag shown next to a highlighted particle in the 3D beaker.
export const NAMES={H2O:'su molekülü',H3O:'hidronyum iyonu',H2O2:'hidrojen peroksit molekülü',Na:'sodyum iyonu',K:'potasyum iyonu',Cl:'klorür iyonu',I:'iyodür iyonu',Ca:'kalsiyum iyonu',Ag:'gümüş iyonu',Pb:'kurşun(II) iyonu',Cu:'bakır(II) iyonu',OH:'hidroksit iyonu',NO3:'nitrat iyonu',HCO3:'hidrojen karbonat iyonu',CO3:'karbonat iyonu',NH3:'amonyak molekülü',NH4:'amonyum iyonu',HO2:'hidroperoksit iyonu',CO2:'karbon dioksit molekülü',O2:'oksijen molekülü',Cl2:'klor molekülü',I2:'iyot molekülü',AgMetal:'gümüş metali',AgCl:'gümüş klorür',AgI:'gümüş iyodür',PbI2:'kurşun(II) iyodür',PbCl2:'kurşun(II) klorür',CaCO3:'kalsiyum karbonat',NaHCO3:'sodyum hidrojen karbonat',Na2CO3:'sodyum karbonat',PbCO3:'kurşun(II) karbonat','Pb(OH)2':'kurşun(II) hidroksit','Ca(OH)2':'kalsiyum hidroksit','Cu(OH)2':'bakır(II) hidroksit',Ag2O:'gümüş oksit',Ag2CO3:'gümüş karbonat',CuI:'bakır(I) iyodür',malachite:'bazik bakır karbonat',CuCl4:'tetraklorokuprat(II) iyonu',AgNH3:'diamingümüş(I) iyonu',CuNH3:'tetraaminbakır(II) iyonu'};
export const LABELS={H2O:'H₂O',H3O:'H₃O⁺',H2O2:'H₂O₂',Na:'Na⁺',K:'K⁺',Cl:'Cl⁻',I:'I⁻',Ca:'Ca²⁺',Ag:'Ag⁺',Pb:'Pb²⁺',Cu:'Cu²⁺',OH:'OH⁻',NO3:'NO₃⁻',HCO3:'HCO₃⁻',CO3:'CO₃²⁻',NH3:'NH₃',NH4:'NH₄⁺',HO2:'HO₂⁻',CO2:'CO₂',O2:'O₂',Cl2:'Cl₂',I2:'I₂',AgMetal:'Ag',AgCl:'AgCl',AgI:'AgI',PbI2:'PbI₂',PbCl2:'PbCl₂',CaCO3:'CaCO₃',NaHCO3:'NaHCO₃',Na2CO3:'Na₂CO₃',PbCO3:'PbCO₃','Pb(OH)2':'Pb(OH)₂','Ca(OH)2':'Ca(OH)₂','Cu(OH)2':'Cu(OH)₂',Ag2O:'Ag₂O',Ag2CO3:'Ag₂CO₃',CuI:'CuI',malachite:'Cu₂CO₃(OH)₂',CuCl4:'[CuCl₄]²⁻',AgNH3:'[Ag(NH₃)₂]⁺',CuNH3:'[Cu(NH₃)₄]²⁺'};
const molecule=(atoms,bonds)=>({atoms:atoms.map(([element,x,y,z=0])=>({element,position:[x,y,z],radius:atomicRadii[element]})),bonds});
const TRIGON_N=[['O',0,.0210],['O',-.0182,-.0105],['O',.0182,-.0105]];
const TRIGON_C=[['O',0,.0215],['O',-.0186,-.0108],['O',.0186,-.0108]];
const T={
 H2O:molecule([['O',0,0],['H',-.0126,.0098],['H',.0126,.0098]],[[0,1],[0,2]]),
 H3O:molecule([['O',0,.003,0],['H',.0150,-.005,0],['H',-.0075,-.005,.0130],['H',-.0075,-.005,-.0130]],[[0,1],[0,2],[0,3]]),
 H2O2:molecule([['O',-.0110,0,0],['O',.0110,0,0],['H',-.0215,.0120,.0040],['H',.0215,-.0040,.0120]],[[0,1],[0,2],[1,3]]),
 NH3:molecule([['N',0,.003,0],['H',.0150,-.005,0],['H',-.0075,-.005,.0130],['H',-.0075,-.005,-.0130]],[[0,1],[0,2],[0,3]]),
 NH4:molecule([['N',0,0],['H',.0095,.0095,.0095],['H',-.0095,-.0095,.0095],['H',-.0095,.0095,-.0095],['H',.0095,-.0095,-.0095]],[[0,1],[0,2],[0,3],[0,4]]),
 NO3:molecule([['N',0,0],...TRIGON_N],[[0,1],[0,2],[0,3]]),
 CO3:molecule([['C',0,0],...TRIGON_C],[[0,1],[0,2],[0,3]]),
 HCO3:molecule([['C',0,0],...TRIGON_C,['H',.0330,-.0040,0]],[[0,1],[0,2],[0,3],[3,4]]),
 OH:molecule([['O',-.003,0,0],['H',.0125,0,0]],[[0,1]]),
 HO2:molecule([['O',-.0110,0,0],['O',.0110,0,0],['H',-.0215,.0120,0]],[[0,1],[0,2]]),
 CO2:molecule([['C',0,0],['O',-.0210,0],['O',.0210,0]],[[0,1],[0,2]]),
 O2:molecule([['O',-.0110,0],['O',.0110,0]],[[0,1]]),
 Cl2:molecule([['Cl',-.0160,0],['Cl',.0160,0]],[[0,1]]),
 I2:molecule([['I',-.0220,0],['I',.0220,0]],[[0,1]])
};
const IONIC={NaHCO3:['Na','HCO3'],Na2CO3:['Na','Na','CO3'],CaCO3:['Ca','CO3'],AgCl:['Ag','Cl'],AgI:['Ag','I'],PbI2:['Pb','I','I'],PbCl2:['Pb','Cl','Cl'],PbCO3:['Pb','CO3'],'Pb(OH)2':['Pb','OH','OH'],'Ca(OH)2':['Ca','OH','OH'],'Cu(OH)2':['Cu','OH','OH'],Ag2O:['Ag','Ag','O'],Ag2CO3:['Ag','Ag','CO3'],CuI:['Cu','I'],malachite:['Cu','Cu','CO3','OH','OH']};
const REAGENTS={NaHCO3:{parts:['NaHCO3'],solid:true,soluble:true},Na2CO3:{parts:['Na2CO3'],solid:true,soluble:true},CaCO3:{parts:['CaCO3'],solid:true},HCl:{parts:['H3O','Cl'],acid:true},H2O2:{parts:['H2O2']},KI:{parts:['K','I']},'Pb(NO3)2':{parts:['Pb','NO3','NO3']},CaCl2:{parts:['Ca','Cl','Cl']},NaOH:{parts:['Na','OH']},NH3:{parts:['NH3']},AgNO3:{parts:['Ag','NO3']},'Cu(NO3)2':{parts:['Cu','NO3','NO3']}};
// Small vector helpers: ligands and hydration waters are turned so their donor end faces the ion.
const vsub=(a,b)=>a.map((n,i)=>n-b[i]),vlen=a=>Math.hypot(...a),vnorm=a=>{const l=vlen(a)||1;return a.map(n=>n/l)},vdot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],vcross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export function rotateTo(from,to){
 const f=vnorm(from),t=vnorm(to),c=vdot(f,t);let axis=vcross(f,t),s=vlen(axis);
 if(s<1e-9){if(c>0)return v=>[...v];axis=Math.abs(f[0])<.9?vcross(f,[1,0,0]):vcross(f,[0,1,0]);s=0}
 const k=vnorm(axis),angle=Math.atan2(s,c),cos=Math.cos(angle),sin=Math.sin(angle);
 return v=>{const kv=vcross(k,v),kd=vdot(k,v);return v.map((n,i)=>n*cos+kv[i]*sin+k[i]*kd*(1-cos))};
}
// Lone-pair (donor) direction of each ligand template: NH₃ N points +y, H₂O O points −y.
export const DONOR={NH3:{atom:'N',lone:[0,1,0]},H2O:{atom:'O',lone:[0,-1,0]}};
const ligand=(name,offset)=>[name,offset,rotateTo(DONOR[name].lone,vsub([0,0,0],offset))];
function combine(parts){const atoms=[],bonds=[];parts.forEach(([name,offset,rot])=>{const t=template(name),base=atoms.length;t.atoms.forEach(a=>atoms.push({...a,position:(rot?rot(a.position):a.position).map((n,i)=>n+offset[i])}));t.bonds.forEach(([a,b,order=1])=>bonds.push([a+base,b+base,order]))});return{atoms,bonds}}
export function template(name){
 if(T[name])return T[name];
 if(name==='AgMetal')return T[name]=molecule([['Ag',0,0]],[]);
 if(name==='PbI2')return T[name]=combine([['Pb',[0,0,0]],['I',[.025,.018,.010]],['I',[-.025,-.018,-.010]]]);
 if(name==='PbCl2')return T[name]=combine([['Pb',[0,0,0]],['Cl',[.022,.016,.010]],['Cl',[-.022,-.016,-.010]]]);
 if(name==='Pb(OH)2')return T[name]=combine([['Pb',[0,0,0]],['OH',[.025,0,0]],['OH',[-.025,0,0]]]);
 if(name==='Ca(OH)2')return T[name]=combine([['Ca',[0,0,0]],['OH',[.024,0,0]],['OH',[-.024,0,0]]]);
 if(name==='Cu(OH)2')return T[name]=combine([['Cu',[0,0,0]],['OH',[.023,0,0]],['OH',[-.023,0,0]]]);
 if(name==='Ag2O')return T[name]=combine([['O',[0,0,0]],['Ag',[.025,0,0]],['Ag',[-.025,0,0]]]);
 if(name==='Ag2CO3')return T[name]=combine([['CO3',[0,0,0]],['Ag',[.030,0,0]],['Ag',[-.030,0,0]]]);
 if(name==='malachite')return T[name]=combine([['CO3',[0,0,0]],['Cu',[.028,0,0]],['Cu',[-.028,0,0]],['OH',[.050,0,0]],['OH',[-.050,0,0]]]);
 if(name==='CuCl4')return T[name]=combine([['Cu',[0,0,0]],...[[.030,.020,.020],[-.030,.020,.020],[0,-.028,.028],[0,-.012,-.032]].map(p=>['Cl',p])]);
 // Coordination bonds carry a 4th field: 'N' (metal–NH₃).
 if(name==='AgNH3'){const centers=[[-.038,0,0],[.038,0,0]],result=combine([['Ag',[0,0,0]],...centers.map(p=>ligand('NH3',p))]);centers.forEach((_,i)=>result.bonds.push([0,1+i*4,1,'N']));return T[name]=result}
 if(name==='CuNH3'){const eq=[[.036,0,0],[-.036,0,0],[0,0,.036],[0,0,-.036]],result=combine([['Cu',[0,0,0]],...eq.map(p=>ligand('NH3',p))]);eq.forEach((_,i)=>result.bonds.push([0,1+i*4,1,'N']));return T[name]=result}
 if(IONIC[name]){const ions=IONIC[name],positions=ions.length===2?[[-.024,0,0],[.024,0,0]]:ions.map((_,i)=>[Math.cos(i/ions.length*Math.PI*2)*.030,Math.sin(i/ions.length*Math.PI*2)*.024,0]);return T[name]=combine(ions.map((n,i)=>[n,positions[i]]))}
 if(atomicRadii[name])return T[name]=molecule([[name,0,0]],[]);
 throw new Error('Unknown particle species: '+name);
}
/* Ionic solids as a representative lattice section (not to scale): neighbouring ions touch,
 * cations and anions alternate, polyatomic ions stay intact and every formula unit keeps its
 * ratio. Coordinates are template units; x/z are centred and the lowest ion rests on y=0.
 *  rocksalt  1:1 → alternating checkerboard in every row, layer and depth row;
 *  layered   1:2 / 2:1 → dense–sparse–dense sandwiches (sparse ions sit in the hollows);
 *  rows      anything else (malachite) → alternating cation and anion rows per formula unit. */
const ION_LABELS={O:'O²⁻'};
const ionLabel=name=>ION_LABELS[name]||LABELS[name]||name;
const ionCharge=name=>name==='O'?-2:CHARGES[name]||0;
const ionRadius=name=>{const t=template(name);return Math.max(...t.atoms.map(a=>Math.hypot(...a.position)+a.radius))};
export function isLattice(kind){return !!IONIC[kind]}
export function ionSlices(kind){let start=0;return IONIC[kind].map(name=>{const length=template(name).atoms.length,slice={name,start,length,cation:ionCharge(name)>0};start+=length;return slice})}
export function formulaRatio(kind){
 const counts=new Map();for(const name of IONIC[kind])counts.set(name,(counts.get(name)||0)+1);
 const names=[...counts.keys()].sort((a,b)=>(ionCharge(b)>0)-(ionCharge(a)>0));
 return names.map(ionLabel).join(' : ')+' = '+names.map(n=>counts.get(n)).join(' : ');
}
const latticeCache=new Map();
export function lattice(kind,count,options={}){
 const id=kind+'|'+count+'|'+(options.maxHalf||'')+'|'+(options.nx||'')+'|'+(options.nz||'')+'|'+(options.fullLayers||'');if(latticeCache.has(id))return latticeCache.get(id);
 // fullLayers: the first N units should fill whole layers (a solid reagent that is partly
 // consumed keeps a flat top, so the product section can rest on it without a gap).
 const adjust=(nx,nz,maxNx,step,per)=>{const R=options.fullLayers;if(!R||options.nx||R%per(nx,nz)===0)return[nx,nz];let best=null;for(const z of[2,1])for(let x=maxNx;x>=step;x-=step){const n=per(x,z);if(n>=2&&R%n===0&&(!best||n>best[2]))best=[x,z,n]}return best?[best[0],best[1]]:[nx,nz]};
 const ions=IONIC[kind],cations=ions.filter(n=>ionCharge(n)>0),anions=ions.filter(n=>ionCharge(n)<0),maxHalf=options.maxHalf||.21;
 const rc=Math.max(...cations.map(ionRadius)),ra=Math.max(...anions.map(ionRadius)),units=[];
 const one=(list)=>new Set(list).size===1;
 let mode='rows';
 if(cations.length===anions.length&&cations.length===1)mode='rocksalt';
 else if(one(cations)&&one(anions)&&(cations.length===2*anions.length||anions.length===2*cations.length))mode='layered';
 const fit=(pitch,radius)=>Math.max(1,Math.floor((2*maxHalf-2*radius)/pitch)+1);
 if(mode==='rocksalt'){
   const s=(rc+ra)*.96,maxNx=Math.max(2,fit(s,Math.max(rc,ra))-fit(s,Math.max(rc,ra))%2);let nz=options.nz||(count*2<=maxNx?1:2);
   let nx=options.nx||Math.min(maxNx,2*Math.ceil(count/nz));nx=Math.max(2,nx-nx%2);
   [nx,nz]=adjust(nx,nz,maxNx,2,(x,z)=>x/2*z);
   const perLayer=nx/2*nz;
   for(let u=0;u<count;u++){
     const j=Math.floor(u/perLayer),rest=u%perLayer,k=Math.floor(rest/(nx/2)),m=rest%(nx/2);
     const a=[2*m*s,j*s,k*s],b=[(2*m+1)*s,j*s,k*s],cationFirst=(2*m+j+k)%2===0;
     units.push(ions.map(n=>ionCharge(n)>0===cationFirst?a:b));
   }
 }else if(mode==='layered'){
   const denseName=cations.length>anions.length?cations[0]:anions[0],sparseName=denseName===cations[0]?anions[0]:cations[0];
   const rd=ionRadius(denseName),rp=ionRadius(sparseName),s=2*Math.max(rd,rp)*.98;
   const maxNx=Math.max(1,fit(s,rd)-1);let nz=options.nz||(count<=maxNx?1:2),nx=options.nx||Math.max(1,Math.min(maxNx,Math.ceil(count/nz)));
   [nx,nz]=adjust(nx,nz,maxNx,1,(x,z)=>x*z);
   const offset2=nz>1?s*s/2:s*s/4,dy=Math.max(Math.sqrt(Math.max(0,Math.pow((rd+rp)*.94,2)-offset2)),.9*rd),pitch=2*dy+2*rd*.98,perLayer=nx*nz;
   for(let u=0;u<count;u++){
     const L=Math.floor(u/perLayer),rest=u%perLayer,k=Math.floor(rest/nx),i=rest%nx,y=L*pitch;
     const sites=[[i*s,y,k*s],[i*s,y+2*dy,k*s]],sparse=[(i+.5)*s,y+dy,(k+(nz>1?.5:0))*s];let d=0;
     units.push(ions.map(n=>n===sparseName?sparse:sites[d++]));
   }
 }else{
   // One formula unit is an alternating chain (e.g. OH⁻ Cu²⁺ CO₃²⁻ Cu²⁺ OH⁻), so every ion
   // touches an oppositely charged neighbour and the unit's ratio can be counted along a row.
   const plus=ions.map((n,j)=>j).filter(j=>ionCharge(ions[j])>0),minus=ions.map((n,j)=>j).filter(j=>ionCharge(ions[j])<0);
   const major=minus.length>=plus.length?minus:plus,minor=major===minus?plus:minus,chain=[];
   for(let i=0;i<major.length;i++){chain.push(major[i]);if(i<minor.length)chain.push(minor[i])}
   for(let i=major.length;i<minor.length;i++)chain.push(minor[i]);
   const xs=[0];for(let i=1;i<chain.length;i++)xs.push(xs[i-1]+(ionRadius(ions[chain[i-1]])+ionRadius(ions[chain[i]]))*.96);
   const ends=ionRadius(ions[chain[0]])+ionRadius(ions[chain[chain.length-1]]),width=xs[xs.length-1]+ends*.98,pitch=2*Math.max(rc,ra)*.96;
   const maxNx=Math.max(1,Math.floor(2*maxHalf/width));let nz=options.nz||(count<=maxNx?1:2),nx=options.nx||Math.max(1,Math.min(maxNx,Math.ceil(count/nz)));
   [nx,nz]=adjust(nx,nz,maxNx,1,(x,z)=>x*z);const perLayer=nx*nz;
   for(let u=0;u<count;u++){
     const L=Math.floor(u/perLayer),rest=u%perLayer,k=Math.floor(rest/nx),i=rest%nx,sites=[];
     chain.forEach((j,slot)=>{sites[j]=[i*width+xs[slot],L*pitch,k*pitch]});units.push(sites);
   }
 }
 const all=units.flatMap((sites,u)=>sites.map((site,j)=>({site,r:ionRadius(ions[j])})));
 const mid=i=>(Math.min(...all.map(x=>x.site[i]))+Math.max(...all.map(x=>x.site[i])))/2,cx=mid(0),cz=mid(2),floor=Math.min(...all.map(x=>x.site[1]-x.r));
 const placed=units.map(sites=>sites.map(([x,y,z])=>[x-cx,y-floor,z-cz]));
 const result={kind,mode,count,ratio:formulaRatio(kind),units:placed.map(sites=>({ions:sites,center:[0,1,2].map(i=>sites.reduce((t,s)=>t+s[i],0)/sites.length)})),height:Math.max(...placed.flatMap((sites)=>sites.map((s,j)=>s[1]+ionRadius(ions[j])))),halfWidth:Math.max(...placed.flatMap(sites=>sites.map((s,j)=>Math.hypot(s[0],s[2])+ionRadius(ions[j]))))};
 latticeCache.set(id,result);return result;
}
// Atom offsets of one formula unit relative to its lattice centre, in template order.
export function latticeAtoms(kind,layout,unit){const {ions,center}=layout.units[unit],out=[];ionSlices(kind).forEach((slice,j)=>{for(const atom of template(slice.name).atoms)out.push(atom.position.map((n,i)=>n+ions[j][i]-center[i]))});return out}
// A tiny front section for model cards and legends: two formula units in one depth row.
export function latticeSection(kind){const columns=sectionColumns(kind),layout=lattice(kind,columns,{nx:columns,nz:1}),points=[];layout.units.forEach((u,unit)=>ionSlices(kind).forEach((slice,j)=>{for(const atom of template(slice.name).atoms)points.push({element:atom.element,radius:atom.radius,position:atom.position.map((n,i)=>n+u.ions[j][i]),ion:slice.name})}));return{points,ratio:layout.ratio}}
function sectionColumns(kind){const ions=IONIC[kind],c=ions.filter(n=>ionCharge(n)>0).length,a=ions.length-c;return c===1&&a===1?2:(c===2*a||a===2*c)&&new Set(ions).size===2?2:1}
// The particle model's own net ionic equation, with the ions that stay in solution.
export function ionicEquation(model){
 if(!model?.recipe||!model.events.length)return null;
 const phaseOf=kind=>{const item=model.dissolved.find(p=>p.kind===kind)||model.intermediates?.find(p=>p.kind===kind);return item?.phase||'aqueous'};
 const tag=(kind,phase)=>phase==='solid'?'(k)':phase==='gas'?'(g)':kind==='H2O'?'(s)':'(suda)';
 const term=(kind,n,phase)=>(n>1?n:'')+symbol(kind)+tag(kind,phase);
 // Reversible steps (complex formation, HO₂⁻) use the equilibrium arrow, as in the reaction card (data.js).
 const text=(r,reversible=!!r.equilibrium)=>Object.entries(r.consume).map(([kind,n])=>term(kind,n,phaseOf(kind))).join(' + ')+(reversible?' ⇌ ':' → ')+r.produce.map(([kind,n,phase])=>term(kind,n,phase)).join(' + ');
 const stay=unique(model.spectators.filter(p=>CHARGES[p.kind]&&!model.recipe.consume[p.kind]&&p.kind!==model.recipe.catalyst)).map(p=>symbol(p.kind));
 const join=list=>list.length>1?list.slice(0,-1).join(', ')+' ve '+list[list.length-1]:list[0]||'';
 // Carbonate: the card keeps one line (the step that dominates for this pouring order) and names the other.
 const chain=model.recipe.transient?transientSteps(model.pair[0]):null;
 const stepNote=chain?chain.intro
  :!model.recipe.carbonate?'':model.recipe.step==='toHCO3'
  ?'Asit fazla olduğu yerde ikinci basamak da yürür: '+text(CARBONATE_STEPS.toCO2)+'. Bu aktarım sırasında az CO₂ çıkar.'
  :'İki basamakta yürür: '+text(CARBONATE_STEPS.toHCO3)+', ardından '+text(CARBONATE_STEPS.toCO2)+'. Asit fazla olduğu için ikisi de tamamlanır.';
 return{equation:text(model.recipe),remain:stay.length?join(stay)+' çözeltide kalır':'',catalyst:model.recipe.catalyst?symbol(model.recipe.catalyst)+' katalizör olarak korunur':'',stepNote,steps:chain?chain.steps:[]};
}
// The intermediate steps of an excess-NH₃ experiment: one source for the equation page, the particle view and the log.
export function transientSteps(metal){
 const t=TRANSIENT[metal];if(!t)return null;
 const side=list=>list.map(([kind,n])=>(n>1?n:'')+symbol(kind)+(IONIC[kind]||kind==='Ag2O'?'(k)':kind==='H2O'?'(s)':'(suda)')).join(' + ');
 return{intro:t.intro,complex:symbol(t.steps[1].produce[0][0]),steps:t.steps.map((r,i)=>side(Object.entries(r.consume))+(i?' ⇌ ':' → ')+side(r.produce))};
}
// The same steps found from the complex they end in (the lab log keeps only the reaction card).
export function transientStepsOf(complex){for(const metal of Object.keys(TRANSIENT)){const t=transientSteps(metal);if(t.complex===complex)return t}return null}
// Complex ions: geometry and the high-school abbreviation shown to the student.
const COMPLEX_INFO={
 AgNH3:{metal:'Ag',geometry:'doğrusal · N–Ag–N 180°',bonds:['N']},
 CuNH3:{metal:'Cu',geometry:'4 NH₃, Cu²⁺ çevresinde kare düzlemde',bonds:['N']}
};
export function complexInfo(kind){return COMPLEX_INFO[kind]||null}
// One hydration water next to an ion, in template units relative to the ion centre:
// a cation gets the water's O end (lone pairs), an anion gets one O–H end. dir: ion → water.
export function hydrationWater(ionKind,dir){
 const t=template('H2O'),[O,H]=t.atoms,d=vnorm(dir),toIon=d.map(n=>-n),r=ionRadius(ionKind),cation=(CHARGES[ionKind]||0)>0;
 const rot=cation?rotateTo(DONOR.H2O.lone,toIon):rotateTo(H.position,toIon);
 const dist=cation?(r+O.radius)*.97:(r+H.radius)*.97+vlen(H.position);
 return t.atoms.map(a=>rot(a.position).map((n,i)=>n+d[i]*dist));
}
const key=(a,b)=>[a,b].sort().join('|');
const recipes={};
function reaction(a,b,consume,produce,options={}){recipes[key(a,b)]={consume,produce,...options}}
const solid='solid',gas='gas',aq='aqueous';
reaction('NaHCO3','Pb(NO3)2',{Pb:1,HCO3:2},[['PbCO3',1,solid],['CO2',1,gas],['H2O',1,aq]]);
reaction('NaHCO3','HCl',{H3O:1,HCO3:1},[['CO2',1,gas],['H2O',2,aq]]);
reaction('NaHCO3','CaCl2',{Ca:1,HCO3:2},[['CaCO3',1,solid],['CO2',1,gas],['H2O',1,aq]]);
reaction('NaHCO3','NaOH',{OH:1,HCO3:1},[['CO3',1,aq],['H2O',1,aq]]);
reaction('NaHCO3','AgNO3',{Ag:2,HCO3:2},[['Ag2CO3',1,solid],['CO2',1,gas],['H2O',1,aq]]);
reaction('NaHCO3','Cu(NO3)2',{Cu:2,HCO3:4},[['malachite',1,solid],['CO2',3,gas],['H2O',1,aq]]);
reaction('H2O2','KI',{H2O2:2},[['H2O',2,aq],['O2',1,gas]],{catalyst:'I',condition:'İyodür (I⁻) hidrojen peroksidin parçalanmasını katalizler; I⁻ net tepkimede tükenmez ve çözeltide korunur; ürün değildir. Koşullara bağlı olarak görülebilen geçici sarımsı renk ara türlerden kaynaklanır; iyot bu senaryoda son ürün değildir.'});
reaction('H2O2','Cu(NO3)2',{H2O2:2},[['H2O',2,aq],['O2',1,gas]],{catalyst:'Cu',condition:'Bakır(II) iyonları H₂O₂ parçalanmasını katalizler; Cu²⁺ katalizör olarak çözeltide korunur.'});
// H2O2 + HCl: no recipe. At 0,10 M the possible Cl₂ conversion is too slow to see, so the
// particles only mix (same as the card, the observation key and the beaker).
// Very weak acid: equilibrium, not full conversion. The share shown is representative only
// (qualitative model; no quantitative equilibrium is computed for the student).
reaction('H2O2','NaOH',{H2O2:1,OH:1},[['HO2',1,aq],['H2O',1,aq]],{fraction:.75,equilibrium:true,qualitative:true,
  equilibriumNote:'Tepkime dengeye ulaşır; çözeltide her iki peroksit türü de (H₂O₂ ve HO₂⁻) bulunabilir.'});
reaction('H2O2','AgNO3',{H2O2:1,Ag:2,H2O:2},[['AgMetal',2,solid],['H3O',2,aq],['O2',1,gas]],{condition:'Ag⁺ iyonları elektron alarak Ag katısına indirgenebilir; H₂O₂ yükseltgenir. Bu bir çökelme değil, yükseltgenme–indirgenmedir. Hız koşullara bağlıdır (nötr ortamda yavaş); model nitel ve ölçeksizdir.'});
reaction('KI','Pb(NO3)2',{Pb:1,I:2},[['PbI2',1,solid]]);
reaction('KI','AgNO3',{Ag:1,I:1},[['AgI',1,solid]]);
reaction('KI','Cu(NO3)2',{Cu:2,I:4},[['CuI',2,solid],['I2',1,aq]],{condition:'Bakır(II)-iyodür yükseltgenme–indirgenme tepkimesinde Cu²⁺ iyonları Cu⁺ katyonuna indirgenir; çöken beyaz-krem CuI katısında bakırın yükseltgenme basamağı +1\'dir (Cu⁺ : I⁻ = 1:1).'});
reaction('Pb(NO3)2','HCl',{Pb:1,Cl:2},[['PbCl2',1,solid]],{fraction:.65,solubility:true});
reaction('Pb(NO3)2','CaCl2',{Pb:1,Cl:2},[['PbCl2',1,solid]],{fraction:.65,solubility:true});
reaction('Pb(NO3)2','NaOH',{Pb:1,OH:2},[['Pb(OH)2',1,solid]]);
reaction('Pb(NO3)2','NH3',{Pb:1,NH3:2,H2O:2},[['Pb(OH)2',1,solid],['NH4',2,aq]]);
reaction('Pb(NO3)2','Na2CO3',{Pb:1,CO3:1},[['PbCO3',1,solid]]);
reaction('CaCO3','HCl',{CaCO3:1,H3O:2},[['Ca',1,aq],['CO2',1,gas],['H2O',3,aq]]);
reaction('CaCO3','AgNO3',{CaCO3:1,Ag:2},[['Ag2CO3',1,solid],['Ca',1,aq]],{condition:'Kalsiyum karbonat yüzeyinde gümüş karbonat oluşumu heterojen yüzey tepkimesi varsayımına dayanır; katı tanecikler üzerinde ince Ag₂CO₃ tabakası oluşur.'});
reaction('CaCO3','Cu(NO3)2',{CaCO3:2,Cu:2,H2O:1},[['malachite',1,solid],['Ca',2,aq],['CO2',1,gas]],{condition:'Kalsiyum karbonat yüzeyinde bazik bakır karbonat (malakit) oluşumu ve hafif CO₂ çıkışı heterojen yüzey tepkimesi varsayımına dayanır.'});
reaction('HCl','NaOH',{H3O:1,OH:1},[['H2O',2,aq]]);
reaction('HCl','NH3',{H3O:1,NH3:1},[['NH4',1,aq],['H2O',1,aq]]);
reaction('HCl','AgNO3',{Ag:1,Cl:1},[['AgCl',1,solid]]);
reaction('HCl','Cu(NO3)2',{Cu:1,Cl:4},[['CuCl4',1,aq]],{fraction:.6,equilibrium:true,condition:'Klorokompleks görünümü yüksek klorür derişimi varsayımına aittir; 0,10 M çözeltiler için nicel denge hesabı değildir.'});
reaction('HCl','Na2CO3',{CO3:1,H3O:2},[['CO2',1,gas],['H2O',3,aq]],{carbonate:true});
reaction('CaCl2','NaOH',{Ca:1,OH:2},[['Ca(OH)2',1,solid]],{fraction:.8,solubility:true,condition:'Kalsiyum hidroksit çökelti oluşumu yeterli derişim varsayımına dayanır; seyreltik çözeltilerde tam çözünme görülebilir.'});
reaction('CaCl2','AgNO3',{Ag:1,Cl:1},[['AgCl',1,solid]]);
reaction('CaCl2','Na2CO3',{Ca:1,CO3:1},[['CaCO3',1,solid]]);
reaction('NaOH','AgNO3',{Ag:2,OH:2},[['Ag2O',1,solid],['H2O',1,aq]]);
reaction('NaOH','Cu(NO3)2',{Cu:1,OH:2},[['Cu(OH)2',1,solid]]);
reaction('NH3','AgNO3',{Ag:1,NH3:2},[['AgNH3',1,aq]],{equilibrium:true,teachingModel:true});
reaction('NH3','Cu(NO3)2',{Cu:1,NH3:4},[['CuNH3',1,aq]],{equilibrium:true,teachingModel:true,condition:'Fazla NH₃ varlığında [Cu(NH₃)₄]²⁺ kompleksi oluşur (az NH₃ ortamında geçici Cu(OH)₂ çökeleği oluşabilir). Bu model, taneciklerin yapısını ve değişimini temsil eder; ölçekli değildir.'});
// Virtual conditions (stoichiometry.js): a recipe keyed "pair#condition" replaces the pair recipe;
// null means no reaction under that condition. Amounts come from the caller (initialAmount).
const conditionRecipes={};
function conditional(a,b,condition,consume,produce,options={}){conditionRecipes[key(a,b)+'#'+condition]=consume?{consume,produce,...options}:null}
conditional('NH3','Cu(NO3)2','limited',{Cu:1,NH3:2,H2O:2},[['Cu(OH)2',1,solid],['NH4',2,aq]],{teachingModel:true,condition:'Sınırlı NH₃ (1 : 1): amonyak kompleks için yetmez; açık mavi Cu(OH)₂ çöker ve Cu²⁺ iyonlarının bir kısmı çözeltide kalır.'});
conditional('NH3','Cu(NO3)2','excess',{Cu:1,NH3:4},[['CuNH3',1,aq]],{equilibrium:true,teachingModel:true,condition:'Fazla NH₃ (0,50 M): önce oluşan Cu(OH)₂ çözünür ve [Cu(NH₃)₄]²⁺ kompleksi oluşur. Bu model, taneciklerin yapısını ve değişimini temsil eder; ölçekli değildir. Artan NH₃ molekülleri çözeltide kalır.'});
conditional('NH3','AgNO3','limited',{Ag:2,NH3:2,H2O:1},[['Ag2O',1,solid],['NH4',2,aq]],{teachingModel:true,condition:'Sınırlı NH₃ (1 : 1): amonyak kompleks için yetmez; kahverengi Ag₂O çöker ve çökelti çözünmez.'});
conditional('NH3','AgNO3','excess',{Ag:1,NH3:2},[['AgNH3',1,aq]],{equilibrium:true,teachingModel:true,condition:'Fazla NH₃ (0,50 M): önce oluşan Ag₂O çözünür ve berrak [Ag(NH₃)₂]⁺ kompleksi oluşur; artan NH₃ molekülleri çözeltide kalır.'});
conditional('HCl','Cu(NO3)2','dilute',null);
conditional('HCl','Cu(NO3)2','concentrated',{Cu:1,Cl:4},[['CuCl4',1,aq]],{fraction:.6,equilibrium:true,condition:'Derişik HCl (karışımda Cl⁻ ≈ 3 M): Cu²⁺ iyonlarının bir kısmı [CuCl₄]²⁻ klorokompleksine dönüşür; denge tersinirdir.'});
reaction('Na2CO3','AgNO3',{Ag:2,CO3:1},[['Ag2CO3',1,solid]]);
// HCl + Na₂CO₃: carbonate takes protons in two steps (CO₃²⁻ → HCO₃⁻ → CO₂). How far it gets depends on
// the pouring order, so the event mix comes from the lab's stoichiometry (js/stoichiometry.js).
const CARBONATE_STEPS={
 toHCO3:{consume:{CO3:1,H3O:1},produce:[['HCO3',1,aq],['H2O',1,aq]]},
 toCO2:{consume:{HCO3:1,H3O:1},produce:[['CO2',1,gas],['H2O',2,aq]]},
 net:{consume:{CO3:1,H3O:2},produce:[['CO2',1,gas],['H2O',3,aq]]}
};
// Share of the reacted carbonate that leaves as CO₂ when `second` is poured into `first`.
function carbonateGasShare(first,second){
 const f=globalThis.MebiStoichiometry?.finalAmounts?.(first,second);
 if(f&&Number.isFinite(f.hco3)&&f.gas+f.hco3>0)return f.gas/(f.gas+f.hco3);
 return first==='HCl'?1:.2;   // without the engine (unit tests): powder into acid / acid onto powder
}
// Sparingly soluble precipitates (PbCl₂, Ca(OH)₂): share of the stoichiometric maximum that precipitates, from the
// lab's Ksp calculation (js/stoichiometry.js). consumed/start of the limiting reagent equals ppt / maximum ppt.
function solubilityShare(first,second,condition,fallback){
 const f=globalThis.MebiStoichiometry?.finalAmounts?.(first,second,condition);
 if(!f||!f.start||!f.consumed||!(f.ppt>0))return fallback;   // without the engine (unit tests): the fixed teaching share
 const share=Math.max(...Object.keys(f.start).map(id=>f.start[id]>0?(f.consumed[id]||0)/f.start[id]:0));
 return Number.isFinite(share)&&share>0?Math.min(1,share):fallback;
}
function carbonatePlan(first,second,available){
 const share=carbonateGasShare(first,second),h=available.H3O?.length||0,c=available.CO3?.length||0;
 const gasN=Math.max(0,Math.min(Math.round(Math.min(c,h/(1+share))*share),Math.floor(h/2),c));
 const hco3N=Math.max(0,Math.min(c-gasN,h-2*gasN));
 const mainStep=hco3N>gasN?'toHCO3':'net',other=mainStep==='net'?'toHCO3':'net';
 const recipe={...CARBONATE_STEPS[mainStep],carbonate:true,step:mainStep,
  accepted:Object.values(CARBONATE_STEPS),
  condition:mainStep==='net'?'Toz asidin içine döküldüğü için ilk anlarda asit fazladır: karbonat iki basamakta proton alır ve büyük ölçüde CO₂ olarak çıkar.':'Asit karbonatın üzerine döküldüğü için karbonat fazladır: H₃O⁺ çoğunlukla CO₃²⁻ ile HCO₃⁻ oluşturur; yalnızca asidin değdiği yerde az CO₂ çıkar.'};
 // CO₂ forms first (local acid excess at the start of pouring), then HCO₃⁻ as carbonate builds up.
 return{recipe,plan:[[CARBONATE_STEPS.net,gasN],[CARBONATE_STEPS.toHCO3,hco3N]].filter(([,n])=>n>0)};
}
// Excess NH₃ poured into a metal solution: the first drops meet the metal in excess, so the hydroxide/oxide
// precipitates first and dissolves into the complex as more NH₃ arrives. Atom and charge balanced per step.
const TRANSIENT={
 'Cu(NO3)2':{metal:'Cu',per:1,intro:'Başlangıçta açık mavi bir çökelti oluşabilir. Amonyak yeterince fazla olduğunda çökelti çözünür ve koyu mavi renkli kompleks iyonu oluşur.',steps:[{consume:{Cu:1,NH3:2,H2O:2},produce:[['Cu(OH)2',1,solid],['NH4',2,aq]]},{consume:{'Cu(OH)2':1,NH4:2,NH3:2},produce:[['CuNH3',1,aq],['H2O',2,aq]]}]},
 AgNO3:{metal:'Ag',per:2,intro:'Başlangıçta kahverengi bir çökelti oluşabilir. Amonyak yeterince fazla olduğunda çökelti çözünür ve renksiz kompleks iyonu oluşur.',steps:[{consume:{Ag:2,NH3:2,H2O:1},produce:[['Ag2O',1,solid],['NH4',2,aq]]},{consume:{Ag2O:1,NH4:2,NH3:2},produce:[['AgNH3',2,aq],['H2O',1,aq]]}]}
};
reaction('Na2CO3','Cu(NO3)2',{Cu:2,CO3:2,H2O:1},[['malachite',1,solid],['CO2',1,gas]]);
export function inventory(items){const result={charge:0,atoms:{}};for(const item of items){result.charge+=CHARGES[item.kind]||0;for(const atom of template(item.kind).atoms)result.atoms[atom.element]=(result.atoms[atom.element]||0)+1}return result}
function add(list,kind,count,source,phase='aqueous',extra={}){for(let i=0;i<count;i++)list.push({id:list.length,kind,source,phase,...extra})}
export function buildModel(first,second,amounts,condition){
 const definitions=[REAGENTS[first],REAGENTS[second]];if(definitions.some(x=>!x))throw new Error('Unsupported reagent');
 if(!Array.isArray(amounts)||amounts.length!==2||amounts.some(a=>!Number.isFinite(a.moles)||a.moles<=0))throw new Error('Two explicit starting sample amounts are required');
 const mols=amounts.map(a=>a.moles),quantum=Math.max(...mols)/12,units=mols.map(m=>Math.max(2,Math.round(m/quantum)));
 const initial=[],dissolved=[];let virtualID=0;
 definitions.forEach((d,source)=>{const waters=d.solid?0:(d.acid?28:20);d.parts.forEach(name=>add(initial,name,units[source],source,d.solid?'solid':'aqueous',{reagent:true}));add(initial,'H2O',waters-(d.acid?units[source]:0),source,'aqueous',{solvent:true})});
 const wet=definitions.some(d=>!d.solid);
 for(const item of initial){const d=definitions[item.source];if(item.phase==='solid'&&d.soluble&&wet){for(const name of IONIC[item.kind])dissolved.push({...item,id:virtualID++,parent:item.id,kind:name,phase:'aqueous',dissolving:true})}else dissolved.push({...item,id:virtualID++,parent:item.id})}
 const conditionKey=key(first,second)+'#'+condition,available={};let recipe=(condition&&conditionKey in conditionRecipes?conditionRecipes[conditionKey]:recipes[key(first,second)])||null;for(const item of dissolved)(available[item.kind]??=[]).push(item);
 let plan;
 if(recipe?.carbonate)({recipe,plan}=carbonatePlan(first,second,available));
 else{
   let cycles=recipe?Math.min(...Object.entries(recipe.consume).map(([name,count])=>Math.floor((available[name]?.length||0)/count))):0;
   if(recipe?.solubility&&cycles>0)cycles=Math.max(1,Math.round(cycles*solubilityShare(first,second,condition,recipe.fraction)));
   else if(recipe?.fraction&&cycles>0)cycles=Math.max(1,Math.floor(cycles*recipe.fraction));
   plan=cycles?[[recipe,cycles]]:[];
   const t=condition==='excess'&&second==='NH3'?TRANSIENT[first]:null;
   if(t&&cycles>0){const n=Math.floor(cycles/t.per),rest=cycles-n*t.per;
    if(n>0){recipe={...recipe,transient:t.steps};plan=[...t.steps.map(s=>[{...s,chained:true},n]),...(rest?[[recipe,rest]]:[])]}}
 }
 const events=[],used=new Set();let products=[];
 for(const[step,count]of plan)for(let n=0;n<count;n++){
   const index=events.length,reactants=[];for(const[name,k]of Object.entries(step.consume))for(let i=0;i<k;i++){const item=available[name].shift();used.add(item.id);reactants.push(item)}
   const generated=[];for(const[name,k,phase]of step.produce)for(let i=0;i<k;i++){const item={id:virtualID++,kind:name,phase,source:0,product:true,event:index};generated.push(item);products.push(item);if(step.chained)(available[name]??=[]).push(item)}
   events.push({index,reactants,products:generated});
 }
 // Products a later step used up are intermediates: shown while they exist, never in the final state.
 const intermediates=products.filter(p=>used.has(p.id));intermediates.forEach(p=>p.transient=true);products=products.filter(p=>!used.has(p.id));
 // Water a chained step gives back only returns what an earlier step took from the solvent: list it with the solvent.
 const returned=recipe?.transient?products.filter(p=>p.kind==='H2O'):[];returned.forEach(p=>p.solvent=true);products=products.filter(p=>!returned.includes(p));
 const spectators=[...dissolved.filter(item=>!used.has(item.id)),...returned],final=[...spectators,...products],startInventory=inventory(initial),endInventory=inventory(final);
 const atoms=new Set([...Object.keys(startInventory.atoms),...Object.keys(endInventory.atoms)]),balanced=startInventory.charge===endInventory.charge&&Array.from(atoms).every(atom=>startInventory.atoms[atom]===endInventory.atoms[atom]);
 if(!balanced)throw new Error('Unbalanced particle model '+key(first,second));
 return{pair:[first,second],condition:condition||null,amounts,mols,initial,dissolved,spectators,products,intermediates,events,recipe,units,wet,balanced,startInventory,endInventory,notes:[recipe?.condition,recipe?.catalyst?'Katalizörün net miktarı korunur; ara basamaklar sadeleştirilmiştir.':'',first==='NH3'||second==='NH3'?'Amonyağın sulu çözeltisinde çoğunlukla nötr NH₃ molekülleri ve su bulunur; az miktarda NH₄⁺ ve OH⁻ iyonu denge hâlindedir.':'',definitions.some(d=>d.solid)||products.some(p=>p.phase==='solid'&&IONIC[p.kind])?'Tanecikler alan dolduran (CPK / space-filling) modelle gösterilir; çubuk şeklinde mekanik bağ bulunmaz, elektron bulutları birbirine temas eder. İyonik katılar, iyonların birbirine değdiği temsili bir örgü kesitiyle gösterilir; formül birimi oranı korunur, ancak gerçek kristal geometrisi, tanecik sayısı ve boyutları ölçekli değildir.':'',wet?'Sulu çözeltide çözücü su molekülleri ve ayrı hidratlanmış iyonlar gösterilir; katyonun yanındaki suyun O ucu, anyonun yanındaki suyun H ucu iyona yönelir.':'',definitions.some(d=>d.acid)?'Modeldeki H₃O⁺ (hidronyum) iyonu, metinlerde kısaca H⁺(suda) olarak da yazılır.':''].filter(Boolean)};
}
export function symbol(kind){return LABELS[kind]||kind}
export function unique(items){return [...new Map(items.map(item=>[item.kind,item])).values()]}
