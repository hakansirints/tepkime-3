// Kapatma, yön ve ayar işaretleri klavye karakteri değil, tek çizgi kalınlığında SVG simge olmalı.
const assert = require('assert'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const files = ['index.html'].concat(...['js', 'js/arayuz', 'js/asamalar'].map(d =>
  fs.readdirSync(path.join(ROOT, d)).filter(f => f.endsWith('.js')).map(f => d + '/' + f)));

for (const f of files) {
  const hit = read(f).match(/>\s*[✕×▲▼›]\s*<|⚙/);
  assert(!hit, f + ': karakter işareti kalmış: ' + (hit && hit[0]));
}

const X = 'M6.5 6.5l11 11M17.5 6.5l-11 11';
const CLOSE = [['js/app.js', 'closeLabSettings'], ['js/app.js', 'safety-sheet-close'], ['js/app.js', 'collection-model-close'],
  ['js/model.js', 'equation-modal-close'], ['js/model.js', 'eqa-close'], ['js/observation.js', 'modal-close-btn-topright'],
  ['js/ui.js', '"mebi-toast-close"'], ['js/arayuz/masa.js', 'masa-yan-kapat'],
  ['index.html', 'btnCloseDrawer'], ['index.html', 'btnCloseWelcomeModal'], ['index.html', 'btnCloseResetModal']];
for (const [f, key] of CLOSE) {
  const lines = read(f).split('\n').filter(l => l.includes(key) && l.includes('<button'));
  assert(lines.length, f + ': ' + key + ' düğmesi bulunamadı');
  for (const l of lines) assert(l.includes(X), f + ': ' + key + ' kapatma simgesini kullanmıyor');
}
assert(read('js/asamalar/deney.js').includes('serit-ok'), 'sağdaki şerit panel simgesini kullanmıyor');
console.log('Simgeler: ' + CLOSE.length + ' kapatma düğmesi ve ' + files.length + ' dosya temiz');
