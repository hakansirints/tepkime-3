const fs = require('fs');

const files = ['js/explanation-model.js', 'js/particle-models.js'];
const labels = new Set();
for (const f of files) {
  const content = fs.readFileSync(f, 'utf8');
  const matches = content.matchAll(/label:\s*['"]([^'"]+)['"]/g);
  for (const m of matches) labels.add(m[1]);
}

// Also check all kind symbols
const content = fs.readFileSync('js/explanation-model.js', 'utf8');
const symbolMatches = content.matchAll(/([A-Za-z0-9_()]+):\s*'([^']+)'/g);
for (const m of symbolMatches) {
  if (m[2].length > 4) labels.add(m[2]);
}

console.log(Array.from(labels).sort((a,b) => b.length - a.length));
