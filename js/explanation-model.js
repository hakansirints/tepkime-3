import {buildModel, template, COLORS, CHARGES, LABELS, symbol, unique, isLattice, latticeSection, complexInfo, ionicEquation,transientStepsOf} from './particle-models.js?v=5c8ce78271ea';

// Share the laboratory's chemical model; never infer spectators from leftover quantity.
function build(state) {
  const pair = [state.selectedSlot1, state.selectedSlot2];
  const amounts = pair.map((id, i) =>
    window.MebiExperiment.initialAmount(window.MebiData.getReagent(id), pair[1 - i]));
  const condition = window.MebiData.reactionCondition ? window.MebiData.reactionCondition(pair[0], pair[1]) : null;
  const model = buildModel(pair[0], pair[1], amounts, condition);
  const consumed = model.recipe?.consume || {};
  const species = unique([...model.dissolved.filter(p => !p.solvent || consumed[p.kind]), ...model.products]);
  // Roles follow the selected net reaction: a consumed species is a reactant even when part of
  // it is left over (it is never a spectator); spectator / catalyst / solvent stay separate.
  const left = kind => model.spectators.filter(p => p.kind === kind).length;
  const list = species.map(p => {
    const product = model.products.find(item => item.kind === p.kind);
    const role = consumed[p.kind] ? 'reactant' : product ?
      (product.phase === 'solid' ? 'solid' : product.phase === 'gas' ? 'gas' : p.kind === 'H2O' ? 'water' : 'other') :
      model.recipe?.catalyst === p.kind ? 'catalyst' : CHARGES[p.kind] && p.phase === 'aqueous' ? 'spectator' : 'unchanged';
    return {key:p.kind, kind:p.kind, label:symbol(p.kind), role, phase:p.phase,
      partial: role === 'reactant' && p.kind !== 'H2O' && left(p.kind) > 0,
      coefficient:consumed[p.kind] || model.recipe?.produce.find(([name]) => name === p.kind)?.[1] || null};
  });
  // Water can be the solvent and, in some net reactions, also a reactant or product: two cards.
  if (model.wet) {
    const reacting = list.find(p => p.kind === 'H2O');
    if (reacting) reacting.caption = reacting.role === 'reactant' ? 'net tepkimede (tepken)' : 'net tepkimede (ürün)';
    list.push({key:'H2O_solvent', kind:'H2O', label:symbol('H2O'), role:'solvent', phase:'aqueous', caption:'çözücü su', partial:false, coefficient:null});
  }
  // Limiting reactant: the reagent whose consumed species ran out (water excluded: solvent excess).
  const reagentOf = kind => { const item = model.dissolved.find(p => p.kind === kind && !p.solvent); return item ? model.pair[item.source] : null; };
  const reacting = Object.keys(consumed).filter(kind => kind !== 'H2O');
  const exhausted = reacting.filter(kind => !left(kind)), leftover = reacting.filter(kind => left(kind) > 0);
  const formula = id => window.MebiData.getReagent(id)?.f || id;
  const limitingIds = [...new Set(exhausted.map(reagentOf).filter(Boolean))];
  const limiting = model.events.length && leftover.length && limitingIds.length === 1 ? {
    reagent: formula(limitingIds[0]), exhausted: exhausted.map(symbol), leftover: leftover.map(symbol)
  } : null;
  // The net reaction the roles are judged against, with its virtual condition.
  const conditions = window.MebiData.reactionConditions ? window.MebiData.reactionConditions(pair[0], pair[1]) : null;
  const spec = condition && conditions && conditions.length > 1 && window.MebiStoichiometry?.conditionSpec ? window.MebiStoichiometry.conditionSpec([...pair].sort().join('|'), condition) : null;
  return {model, species:list, equation:ionicEquation(model), condition:condition || null, conditionLabel:spec?.short || '', limiting};
}

// A schematic projection of the exact same atom templates used inside the 3D beakers.
function thumbnail(kind) {
  if (isLattice(kind)) return latticeThumbnail(kind);
  const t = template(kind), points = t.atoms.map(a => [a.position[0], a.position[1]]);
  const scale = Math.min(320, 50 / Math.max(.08, ...points.map(p => Math.abs(p[0]) * 2)), 34 / Math.max(.08, ...points.map(p => Math.abs(p[1]) * 2)));
  const xy = i => [36 + points[i][0] * scale, 23 - points[i][1] * scale];
  const atoms = t.atoms.map((a,i) => {
    const [x,y]=xy(i), r = a.element === 'H' ? 6.5 : Math.max(7.5, Math.min(13, a.radius * 360));
    const textFill = ['C','Pb','I','N','O'].includes(a.element) ? '#ffffff' : '#15222e';
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="${COLORS[a.element]}" stroke="#4b575d" stroke-width=".7"/><text x="${x}" y="${y+2.7}" text-anchor="middle" fill="${textFill}" font-size="8" font-weight="700">${a.element}</text>`;
  }).join('');
  return `<svg viewBox="0 0 72 46" aria-hidden="true" focusable="false">${atoms}</svg>`;
}
// Ionic solids: a two-formula-unit section of the lattice (e.g. Ag⁺ I⁻ / I⁻ Ag⁺), ions touching.
function latticeThumbnail(kind) {
  const {points, ratio} = latticeSection(kind);
  const xs = points.flatMap(p => [p.position[0] - p.radius, p.position[0] + p.radius]), ys = points.flatMap(p => [p.position[1] - p.radius, p.position[1] + p.radius]);
  const k = Math.min(66 / (Math.max(...xs) - Math.min(...xs)), 42 / (Math.max(...ys) - Math.min(...ys)));
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
  const atoms = [...points].sort((a, b) => a.position[2] - b.position[2]).map(p => {
    const x = 36 + (p.position[0] - cx) * k, y = 23 - (p.position[1] - cy) * k, r = p.radius * k;
    const textFill = ['C','Pb','I','N','O'].includes(p.element) ? '#ffffff' : '#15222e';
    const text = r >= 6 && p.element !== 'H' ? `<text x="${x.toFixed(2)}" y="${(y + 2.7).toFixed(2)}" text-anchor="middle" fill="${textFill}" font-size="8" font-weight="700">${p.element}</text>` : '';
    return `<circle cx="${x.toFixed(2)}" cy="${y.toFixed(2)}" r="${r.toFixed(2)}" fill="${COLORS[p.element]}" stroke="#4b575d" stroke-width=".7"/>${text}`;
  }).join('');
  return `<svg viewBox="0 0 72 46" aria-hidden="true" focusable="false" data-lattice="true"><title>${symbol(kind)} örgü kesiti · ${ratio} · temsili, ölçekli değildir</title>${atoms}</svg>`;
}
function notationAliases(){
  const aliases=Object.create(null),normalize=window.MebiChemicalWriting.normalize;
  for(const [kind,label]of Object.entries(LABELS)){
    const base=label.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]+$/g,''),plain=normalize(base),charge=CHARGES[kind];
    aliases[plain]=base;
    if(charge){const sign=charge>0?'+':'-',amount=String(Math.abs(charge));for(const suffix of[(amount==='1'?'':amount)+sign,sign+(amount==='1'?'':amount),amount+sign,sign+amount])aliases[plain+suffix]=label;}
    aliases[normalize(label)]=label;
  }
  for(const reagent of window.MebiData.REAGENTS)aliases[normalize(reagent.f)]=reagent.f;
  aliases['H+']='H⁺';
  return aliases;
}
window.MebiExplanationModel = {build, thumbnail, notationAliases, template, CHARGES, LABELS, symbol, COLORS, isLattice, complexInfo, transientStepsOf};
if (['card','model'].includes(window.TepkimeArenasi?.state.screen)) window.TepkimeArenasi.render(false);
