/* Eski öğrenme kartını (Açıkla, Model, denklem, tepkimesiz kartlar) çalışma masasına taşır.
   Kartların ortak kalıbı: <section id=… class="prediction-card …"> → header (başlık, ipucu, araçlar),
   .prediction-content (görev), footer (durum iletisi ve düğmeler), ardından pencereler. Bu dosya kartı
   parçalarına ayırır ve js/arayuz/masa.js iskeletine yerleştirir:
     başlık  : kartın üst başlığı, h1 ve tanıtım cümlesi
     görev   : kartın içeriği; kartın kimliği (#explanationCard, #modelCard) içerik sarmalayıcısında kalır,
               böylece kartın kendi olay bağlantıları (wire) olduğu gibi çalışır
     yan     : kartın başlık araçları ve çağıranın seçtiği içerik parçaları (taşınır, kopyalanmaz)
     eylem   : alt çubuktaki durum iletisi (sol) ve düğmeler (sağ)
   Yalnız tarayıcıda çalışır (template öğesiyle ayrıştırır). */
(function (window) {
  'use strict';

  function ayir(html) {
    var t = document.createElement('template');
    t.innerHTML = html;
    var kok = t.content.querySelector('section');
    if (!kok) return null;
    var dis = [];
    Array.prototype.forEach.call(t.content.childNodes, function (n) { if (n !== kok && n.nodeType === 1) dis.push(n); });
    return { kok: kok, dis: dis };
  }
  function metin(el) { return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; }
  function bolum(baslik, html) { return '<section class="masa-kart-yan">' + (baslik ? '<h2 class="masa-kart-yan-baslik">' + baslik + '</h2>' : '') + html + '</section>'; }
  function kucukDugme(html) { return html.replace(/\s?mebi-btn-sm\b/g, ''); }

  /* p: { asama, yanAd, yanSecici: [CSS seçiciler, içerikten yana taşınacak], yanBas: HTML, yanSon: HTML,
          ilerleme: {metin, oran}, nitelik } */
  function masaHTML(html, p) {
    var a = ayir(html);
    if (!a) return html;
    var kok = a.kok, bas = kok.querySelector(':scope > header'), ic = kok.querySelector(':scope > .prediction-content'), alt = kok.querySelector(':scope > footer');
    var h1 = bas && bas.querySelector('h1'), ust = bas && bas.querySelector('.prediction-eyebrow'), giris = bas && bas.querySelector('.prediction-intro');
    var araclar = [];
    if (bas) Array.prototype.forEach.call(bas.children, function (c) { if (!c.classList.contains('learning-header-copy')) araclar.push(c); });

    var yanParca = [], tasinan = [];
    (p.yanSecici || []).forEach(function (s) {
      var el = ic && ic.querySelector(s.secici);
      if (el) { yanParca.push(bolum(s.baslik, el.outerHTML)); el.remove(); }
    });

    var ileti = '', dugmeler = '';
    if (alt) {
      var geri = alt.querySelector('.explanation-feedback');
      if (geri) { ileti = geri.outerHTML; geri.remove(); }
      Array.prototype.forEach.call(alt.querySelectorAll('button, .prediction-saved-status'), function (b) {
        if (!b.parentElement.closest('button')) dugmeler += kucukDugme(b.outerHTML);
      });
    }
    var kalan = '';
    Array.prototype.forEach.call(kok.children, function (c) { if (c !== bas && c !== ic && c !== alt) kalan += c.outerHTML; });
    var disHTML = a.dis.map(function (n) { return n.outerHTML; }).join('');

    var sinif = kok.className.replace(/\bprediction-card\b/, '').trim() + ' masa-kart masa-form';
    var nitelik = '';
    Array.prototype.forEach.call(kok.attributes, function (at) { if (/^data-/.test(at.name)) nitelik += ' ' + at.name + '="' + at.value.replace(/"/g, '&quot;') + '"'; });
    var icerik = '<div id="' + kok.id + '" class="' + sinif + '"' + nitelik + '>' +
      (ic ? '<div class="' + ic.className + '">' + ic.innerHTML + '</div>' : '') + kalan + '</div>' + disHTML;

    /* Başlık araçlarından karışım ve üç boyutlu (3B) model düğmesi kendi başlıklarıyla yana geçer. */
    var karisimEk = '';
    var araclarHTML = araclar.map(function (c) {
      Array.prototype.forEach.call(c.querySelectorAll('.model-3d-btn, [data-action="openParticleInspection"]'), function (b) { tasinan.push(b.outerHTML); b.remove(); });
      if (c.matches('.model-3d-btn, [data-action="openParticleInspection"]')) { tasinan.push(c.outerHTML); return ''; }
      if (!c.innerHTML.trim()) return '';
      if (p.karisimBaslikta) { karisimEk += c.outerHTML; return ''; }
      return bolum('Karışım', c.outerHTML);
    }).join('');
    /* p.araclarEylemde: üç boyutlu (3B) düğmesi yan panel yerine alt çubuğa (ikincil) geçer. */
    var eylemOn = '';
    if (p.araclarEylemde && tasinan.length) { eylemOn = tasinan.map(function (b) { var m = b.match(/data-action="([^"]+)"[^>]*?data-arg="([^"]*)"/); return m ? '<button type="button" class="mebi-btn mebi-btn-secondary masa-3b-dugme" data-action="' + m[1] + '" data-arg="' + m[2] + '" data-model-3d><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 16V8l-9-5-9 5v8l9 5 9-5z"/><path d="M3.3 7 12 12l8.7-5M12 22V12"/></svg><span>Üç boyutlu (3B) model</span></button>' : ''; }).join(''); tasinan = []; }
    var yan = (p.yanBas || '') + araclarHTML + yanParca.join('') + (tasinan.length ? bolum('Tanecik görünümü', tasinan.join('')) : '') + (p.yanSon || '');

    return window.MebiMasa.iskelet({
      asama: p.asama,
      nitelik: p.nitelik,
      baslik: {
        ust: p.ust || metin(ust),
        baslik: h1 ? '<span id="' + h1.id + '" tabindex="-1">' + h1.innerHTML + '</span>' : '',
        aciklama: metin(giris),
        ek: karisimEk || undefined
      },
      icerik: icerik,
      yan: yan ? { ad: p.yanAd || 'Yardımcılar', html: yan } : null,
      eylem: { ilerleme: { metin: (p.ilerleme && p.ilerleme.metin || '') + ileti, oran: p.ilerleme ? p.ilerleme.oran : null }, dugmeler: eylemOn + dugmeler }
    });
  }

  window.MebiKartMasa = { masaHTML: masaHTML };
})(window);
