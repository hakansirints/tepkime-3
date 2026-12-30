/* Chemistry teacher review: hydroxide precipitations are classified as precipitation only
 * (proton-transfer criterion), sparingly soluble solids are never called "insoluble",
 * and pairs without a visible reaction get no equation arrow plus a condition note. */
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const source = fs.readFileSync(path.join(__dirname, '../js/data.js'), 'utf8');
const c = { console }; c.window = c;
vm.runInNewContext(source, c);
const D = c.MebiData;

for (const pair of [['NaOH', 'Pb(NO3)2'], ['NH3', 'Pb(NO3)2'], ['CaCl2', 'NaOH'], ['AgNO3', 'NaOH'], ['Cu(NO3)2', 'NaOH']]) {
  const rx = D.getReaction(...pair);
  assert.deepEqual([...rx.typeCategories], ['ppt'], pair.join('+'));
  assert.equal(rx.canonical, 'A — Çökelme tepkimesi', pair.join('+'));
  assert.doesNotMatch(rx.pedagogicalNote, /\(Asit–Baz\)/, pair.join('+'));
}
const leadAmmonia = D.getReaction('NH3', 'Pb(NO3)2').pedagogicalNote;
assert.match(leadAmmonia, /NH₃\(suda\) \+ H₂O\(s\) ⇌ NH₄⁺\(suda\) \+ OH⁻\(suda\)/);
assert.match(leadAmmonia, /1\. basamak.*2\. basamak/);

assert.doesNotMatch(source, /suda çözünmeyen|etkileşerek çözünmeyen|yüzeyinde çözünmeyen/);
assert.match(D.getReaction('AgNO3', 'HCl').pedagogicalNote, /çok az çözünen/);
assert.match(D.getReaction('HCl', 'Pb(NO3)2').pedagogicalNote, /sıcak suda/);
assert.match(D.getReaction('CaCl2', 'NaOH').pedagogicalNote, /yeterince yüksek/);
assert.match(D.getReaction('Cu(NO3)2', 'HCl', 'concentrated').pedagogicalNote, /ölçülmüş bir denge değeri ya da verim değildir/);

const ids = D.REAGENTS.map(r => r.id);
let none = 0;
for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) {
  const rx = D.getReaction(ids[i], ids[j]);
  if (rx.typeCategory !== 'none') continue;
  none++;
  assert.doesNotMatch(rx.eq, /→/, ids[i] + '+' + ids[j] + ' must not use a reaction arrow');
  assert.doesNotMatch(rx.title + rx.mainProductSymbol + rx.spectators, /Fiziksel Karışım|bağımsızdır/);
}
assert.equal(none, 32, '30 default pairs plus dilute Cu(NO₃)₂ + HCl and H₂O₂ + HCl');
const ammonia = D.getReaction('NH3', 'NaHCO3');
assert.match(ammonia.conditionNote, /NH₃\(suda\) \+ HCO₃⁻\(suda\) ⇌ NH₄⁺\(suda\) \+ CO₃²⁻\(suda\)/);
assert.match(ammonia.pedagogicalNote, /kimyasal değişim olmadığını kanıtlamaz/);
// Teacher review: the possible surface conversion is for the teacher only, never in the student's note.
assert.match(D.getReaction('CaCO3', 'Pb(NO3)2').teacherNote, /PbCO₃/);
assert.doesNotMatch(D.getReaction('CaCO3', 'Pb(NO3)2').conditionNote + D.getReaction('CaCO3', 'Pb(NO3)2').pedagogicalNote, /PbCO₃/);
assert.match(D.getReaction('CaCl2', 'NH3').conditionNote, /Ca\(OH\)₂ çökmesine yetmez/);
console.log('verify-classification-solubility: PASS');
