// Teacher review: the animation is checked against the answer key from the outside.
// MebiStoichiometry.independentOutcomes runs the physical model alone (not gated by rx.obs)
// over the pour and the representative observation time; this script compares what it would
// show (bubbles, precipitate, product colour) with each card's answer key and lists every
// disagreement. A disagreement is a question for the chemistry review, not something to hide.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const root = path.resolve(__dirname, '..'), context = { console };
context.window = context; vm.createContext(context);
for (const file of ['data.js', 'stoichiometry.js']) vm.runInContext(fs.readFileSync(path.join(root, 'js', file), 'utf8'), context, { filename: file });
const S = context.MebiStoichiometry, D = context.MebiData;
const ids = D.REAGENTS.map(r => r.id), rows = [];
for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
  const conds = S.conditions(ids[i], ids[j]) || [{ id: null }];
  for (const c of conds) {
    const rx = D.getReaction(ids[i], ids[j], c.id), key = rx.typeCategory === 'none' ? [] : rx.obs || [];
    const m = S.independentOutcomes(ids[i], ids[j], c.id);
    const check = (name, model, keyHas) => { if (model !== keyHas) rows.push({ pair: D.getReagent(ids[i]).f + ' + ' + D.getReagent(ids[j]).f + (c.id ? ' (' + c.id + ')' : ''), sign: name, model, key: keyHas,
      detail: name === 'kabarcık' ? 'çıkan gaz ' + m.vented.toFixed(3) + ' mmol' : name === 'çökelti' ? 'görünen katı ' + m.maxPpt.toFixed(3) + ' mmol' : '' }); };
    check('kabarcık', m.bubbles, key.includes('gas'));
    check('çökelti', m.precipitate, key.includes('precipitate'));
    if (S.PROFILES[[ids[i], ids[j]].sort().join('|')]?.colorProduct) {
      // Where the key says the colour is the solid's own (Cu(OH)₂, Ag₂O), the solid must be the thing that shows it.
      const where = D.colorWhere(rx), solidOnly = where.length === 1 && where[0] === 'precipitate';
      check('ürün rengi', solidOnly ? m.precipitate && !!rx.precipColor : m.colorProduct, key.includes('color'));
    }
  }
}
const out = { checkedPairs: ids.length * (ids.length - 1) / 2, mismatches: rows };
if (process.argv.includes('--json')) console.log(JSON.stringify(out));
else {
  rows.forEach(r => console.log(`${r.pair} · ${r.sign}: model ${r.model ? 'gösterir' : 'göstermez'}, anahtar ${r.key ? 'var' : 'yok'} der ${r.detail ? '(' + r.detail + ')' : ''}`));
  console.log(rows.length ? `verify-animation-consistency: ${rows.length} uyuşmazlık` : 'verify-animation-consistency: PASS');
}
if (rows.length) process.exitCode = 1;
