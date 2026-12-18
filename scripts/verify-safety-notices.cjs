/* Substance-specific safety: lead salts, the chlorine pair and every pair with a hazardous substance
 * get their own warning and a fifth safety-card reminder that must be read before pouring; pairs of
 * harmless substances keep the four general ones. */
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm'), assert = require('node:assert/strict');
const c = { localStorage:{ removeItem(){}, getItem(){ return null; }, setItem(){} }, MebiSVG:{ icon:() => '' }, console };
c.window = c;
for (const file of ['data.js', 'experiment.js']) vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../js', file), 'utf8'), c);
const D = c.MebiData, X = c.MebiExperiment;

assert.equal(D.getReagent('Pb(NO3)2').hazard, 'Toksik');
assert.equal(D.getReagent('HCl').hazard, 'Aşındırıcı');
assert.equal(D.getReagent('KI').hazard, undefined);
assert.equal(D.safetyNotice('HCl', 'H2O2').kind, 'chlorine');
assert.match(D.safetyNotice('H2O2', 'HCl').text, /yalnızca sanal/);
// Teacher review: the warning says chlorine "can" form depending on conditions, and the card,
// key and beaker all follow the same dilute scenario (no visible gas, equation only possible).
assert.match(D.safetyNotice('H2O2', 'HCl').lead, /koşullara bağlı olarak zehirli klor gazı oluşabilir/);
assert.match(D.safetyNotice('H2O2', 'HCl').lead, /öğrenci tarafından gerçek ortamda denenmez/);
const chlorineRx = D.getReaction('H2O2', 'HCl');
assert.equal(chlorineRx.typeCategory, 'none');
assert.deepEqual([...chlorineRx.obs], ['none']);
assert.match(chlorineRx.possibleEq, /Cl₂\(g\)/);
assert.doesNotMatch(chlorineRx.macroProductsText, /kabarcık çıkışı gerçekleşir/);
for (const other of ['KI', 'HCl', 'CaCl2', 'NaOH', 'NH3', 'Na2CO3', 'NaHCO3']) {
  const n = D.safetyNotice('Pb(NO3)2', other);
  assert.equal(n.kind, 'lead', other);
  assert.match(n.text, /tehlikeli atık/);
  assert.match(n.text, /Evde asla denenmez/);
  // Teacher review: no impression that a student does this in a real lab or at home.
  assert.match(n.text, /öğrenci tarafından gerçek ortamda yapılmaz/);
  assert.doesNotMatch(n.lead, /güvenle çalışıyorsun|gerçek laboratuvarda:/);
}
// Selection card: short rules with a known icon, a heading and a lead line.
const ICONS = ['teacher', 'glove', 'bin', 'home', 'gas', 'screen'];
for (const [a, b, count] of [['Pb(NO3)2', 'KI', 4], ['H2O2', 'HCl', 4]]) {
  const n = D.safetyNotice(a, b);
  assert.ok(n.heading && n.lead && n.eyebrow, a + ' card texts');
  assert.equal(n.rules.length, count, a + ' rule count');
  for (const [icon, text] of n.rules) { assert.ok(ICONS.includes(icon), icon); assert.ok(text.length <= 48, 'short rule: ' + text); }
  assert.ok(n.rules.some(r => /Evde asla denenmez/.test(r[1])), a + ' says never at home');
}
assert.ok(D.safetyNotice('Pb(NO3)2', 'KI').rules.some(r => /tehlikeli atık/.test(r[1])));
// Teacher review: every hazardous substance has its tag and its warning; two of them share one card.
for (const [id, tag] of [['NH3', 'Tahriş edici'], ['AgNO3', 'Aşındırıcı'], ['Cu(NO3)2', 'Zararlı'], ['H2O2', 'Yükseltgen'], ['NaOH', 'Aşındırıcı']]) assert.equal(D.getReagent(id).hazard, tag, id);
assert.equal(D.safetyNotice('Pb(NO3)2', 'KI').eyebrow, 'Yalnızca sanal deney');
for (const [a, b] of [['NaOH', 'HCl'], ['AgNO3', 'NH3'], ['Cu(NO3)2', 'AgNO3'], ['H2O2', 'KI'], ['NH3', 'NaOH'], ['Cu(NO3)2', 'Na2CO3']]) {
  const n = D.safetyNotice(a, b);
  assert.equal(n.kind, 'caution', a + b);
  assert.ok(n.rules.length >= 3 && n.rules.length <= 4, a + b + ' rule count');
  assert.equal(n.rules[n.rules.length - 1][1], 'Evde asla denenmez');
  for (const [icon, text] of n.rules) { assert.ok(ICONS.includes(icon), icon); assert.ok(text.length <= 48, 'short rule: ' + text); }
  assert.equal(new Set(n.rules.map(r => r[0])).size, n.rules.length, a + b + ' no repeated rule');
  assert.match(n.text, /Evde denenmez/);
}
const agNh3 = D.safetyNotice('NH3', 'AgNO3');
assert.equal(agNh3.heading, 'Gümüş nitrat ve amonyak çözeltisi');
assert.ok(agNh3.rules.some(r => r[0] === 'gas') && agNh3.rules.some(r => /Gümüşlü atık/.test(r[1])));
assert.ok(D.safetyNotice('Cu(NO3)2', 'AgNO3').rules.some(r => /Metal atığı/.test(r[1])));
assert.equal(D.safetyNotice('KI', 'CaCl2'), null);
assert.equal(D.safetyNotice('Na2CO3', 'CaCO3'), null);
assert.equal(D.safetyNotice('Pb(NO3)2', null), null);

function card(a, b) {
  const s = { screen:'lab', labStep:'ready', selectedSlot1:a, selectedSlot2:b };
  // Job 4: the initial thermometer reading comes before the safety card.
  X.reset(s); X.reading(s).initial = { value: 22, tries: 1 }; X.request(s, 'manual');
  return s;
}
const rows = html => (html.match(/data-action="toggleSafetyCheck"/g) || []).length;

const lead = card('Pb(NO3)2', 'KI');
let html = X.safetyHTML(lead);
assert.equal(rows(html), 5);
assert.match(html, /0 \/ 5 Okundu/);
assert.match(html, /Beş hatırlatmayı/);
assert.match(html, /is-specific is-lead/);
for (let i = 0; i < 4; i++) X.toggleSafetyItem(lead, i);
assert.equal(X.allSafetyChecked(lead), false, 'the lead reminder must be read too');
assert.equal(X.accept(lead), null);
X.toggleSafetyItem(lead, 4);
assert.equal(X.allSafetyChecked(lead), true);
assert.equal(X.accept(lead), 'manual');

const chlorine = card('H2O2', 'HCl');
html = X.safetyHTML(chlorine);
assert.match(html, /Bu deneye özel: Yalnızca sanal gözlem: klor gazı/);
// Teacher review: the pair's warning is the first reminder, keeps the last check index, shows its
// rules, and the separate virtual-lab note is folded into the intro line.
assert.ok(html.indexOf('is-specific') < html.indexOf('Tehlikeyi tanı'), 'pair warning comes first');
assert.match(html, /is-specific is-chlorine[^>]*data-arg="4"/);
assert.match(html, /Klor gazı oluşabilir/);
assert.match(html, /Evde asla denenmez/);
assert.doesNotMatch(html, /experiment-safety-note/);
assert.match(html, /Sanal gösterim; gerçek deney yönergesi değildir\./); assert.match(html, /Maddeler evde karıştırılmamalıdır\. Tehlikeli maddeler ve atıklar kurumun laboratuvar güvenliği kurallarına göre yönetilir\./);
X.toggleAllSafetyItems(chlorine);
assert.equal(X.allSafetyChecked(chlorine), true);

const corrosive = card('NaOH', 'HCl');
html = X.safetyHTML(corrosive);
assert.equal(rows(html), 5);
assert.match(html, /is-specific is-caution/);

const plain = card('KI', 'CaCl2');
html = X.safetyHTML(plain);
assert.equal(rows(html), 4);
assert.match(html, /0 \/ 4 Okundu/);
assert.doesNotMatch(html, /is-specific/);
console.log('verify-safety-notices: PASS');
