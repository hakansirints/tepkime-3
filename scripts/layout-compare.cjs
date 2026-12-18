/* Development only: builds artifacts/duzen/<after>-karsilastirma.html, the shots of two
   layout-shots.cjs runs side by side (before | after), one row per screen.
   usage: node scripts/layout-compare.cjs <before> <after> [title] */
const fs = require('node:fs'), path = require('node:path');
const root = path.resolve(__dirname, '..'), dir = path.join(root, 'artifacts', 'duzen');
const [before, after, title] = process.argv.slice(2);
const SIZE = { masa: 'Masaüstü 1440 × 900', genis: 'Geniş ekran 1920 × 1080', yatay: 'Yatay telefon 844 × 390', dikey: 'Dikey telefon 390 × 844' };
const STAGE = { giris: 'Ana sayfa', 'secim-bos': 'Seç · boş', 'guvenlik-notu': 'Seç · güvenlik notu', 'secim-secili': 'Seç · maddeler seçili', 'tahmin-bos': 'Tahmin · boş', 'tahmin-dolu': 'Tahmin · dolu', 'deney-hazir': 'Deney · dökmeden önce', 'deney-dokuldu': 'Deney · döküldükten sonra', gozlem: 'Gözlem kartı', 'gozlem-kaydedildi': 'Gözlem kaydedildi', 'acikla-bos': 'Açıkla · boş', 'acikla-dolu': 'Açıkla · dolu', model: 'Model', 'model-dolu': 'Model · dolu', denklem: 'Denklem', 'denklem-kaydedildi': 'Denklem kaydedildi', gunluk: 'Laboratuvar günlüğü' };
const shots = n => fs.existsSync(path.join(dir, n)) ? fs.readdirSync(path.join(dir, n)).filter(f => f.endsWith('.png')) : [];
const a = new Set(shots(before)), b = shots(after);
let rows = '', current = '';
for (const f of b.sort()) {
  const [size, , ...rest] = f.replace('.png', '').split('-'), stage = rest.join('-');
  if (size !== current) { current = size; rows += '<h2 id="' + size + '">' + (SIZE[size] || size) + '</h2>'; }
  rows += '<section><h3>' + (STAGE[stage] || stage) + '</h3><div class="pair">' +
    '<figure>' + (a.has(f) ? '<img loading="lazy" src="' + before + '/' + f + '">' : '<p class="none">Önceki düzende bu ekran yok</p>') + '<figcaption>Önce</figcaption></figure>' +
    '<figure><img loading="lazy" src="' + after + '/' + f + '"><figcaption>Sonra</figcaption></figure></div></section>';
}
const nav = Object.keys(SIZE).filter(s => b.some(f => f.startsWith(s + '-'))).map(s => '<a href="#' + s + '">' + SIZE[s] + '</a>').join('');
const html = '<!DOCTYPE html><html lang="tr"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + (title || after) + '</title><style>' +
  'body{margin:0;font:15px/1.5 system-ui,"Segoe UI",sans-serif;color:#0f172a;background:#f1f5f9}main{max-width:1600px;margin:0 auto;padding:22px 22px 60px}' +
  'h1{font-size:24px;margin:0 0 6px}h2{font-size:20px;margin:30px 0 8px;padding-top:10px;border-top:2px solid #cbd5e1}h3{font-size:15px;margin:16px 0 6px}' +
  'nav{position:sticky;top:0;background:#f1f5f9;padding:8px 0;display:flex;gap:8px;z-index:2}nav a{padding:5px 12px;border-radius:99px;background:#fff;border:1px solid #cbd5e1;color:#1e40af;text-decoration:none;font-weight:600;font-size:13px}' +
  '.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}figure{margin:0;background:#fff;border:1px solid #e2e8f0;border-radius:10px;padding:8px}img{width:100%;display:block;border-radius:6px}' +
  'figcaption{font-size:12px;color:#475569;margin-top:4px}.none{color:#94a3b8;padding:30px;text-align:center}</style></head><body><main><h1>' + (title || after) + '</h1><nav>' + nav + '</nav>' + rows + '</main></body></html>';
const out = path.join(dir, after + '-karsilastirma.html');
fs.writeFileSync(out, html);
console.log(out);
