/* Çalışma masası iskeleti (yeni düzen, B sistemi). Bütün aşamaların ortak yerleşimini çizer:
   [sol panel (yalnız Deney)] [görev alanı: başlık · içerik · eylem çubuğu] [yan panel].
   Her aşama yalnızca kendi parçalarını verir; yerleşim tek yerde, burada ve css/10-yerlesim/ altında.

   Ekran türü de burada, tek yerde belirlenir ve <html data-ekran="masa|yatay|dikey"> olarak yazılır.
   CSS hiçbir yerde kendi ekran sınırını yazmaz, yalnızca bu özniteliği okur (css/10-yerlesim/ekranlar.css).
     yatay: yatay tutulan telefon (yükseklik ≤ 500 px)
     dikey: dikey tutulan telefon (genişlik ≤ 600 px)
     masa : geri kalan her şey (masaüstü, tablet)
   Yan panel masada sağda bir sütundur; yatayda sağdan açılan çekmece, dikeyde alttan açılan sayfa olur.
   Deney'de yan panel gözlem görevini taşıdığı için yatayda da yerinde kalır (yan.kalici). */
(function () {
  'use strict';

  var SINIRLAR = {
    yatay: '(orientation: landscape) and (max-height: 500px)',
    dikey: '(orientation: portrait) and (max-width: 600px)'
  };
  var dinleyiciler = [];
  var html = document.documentElement;

  function ekranBul() {
    if (!window.matchMedia) return 'masa';
    var yazi = document.activeElement; if (html.getAttribute('data-ekran') === 'dikey' && window.innerWidth === ekranBul.en && yazi && /^(INPUT|TEXTAREA)$/.test(yazi.tagName)) return 'dikey';
    ekranBul.en = window.innerWidth;
    if (window.matchMedia(SINIRLAR.yatay).matches) return 'yatay';
    if (window.matchMedia(SINIRLAR.dikey).matches) return 'dikey';
    return 'masa';
  }
  function ekranYaz() {
    var once = html.getAttribute('data-ekran'), simdi = ekranBul();
    if (once === simdi) return;
    html.setAttribute('data-ekran', simdi);
    if (simdi === 'masa') cekmeceKapat(false);
    dinleyiciler.forEach(function (fn) { try { fn(simdi, once); } catch (e) { console.error(e); } });
  }
  ekranYaz();
  if (window.matchMedia) {
    Object.keys(SINIRLAR).forEach(function (k) {
      var mq = window.matchMedia(SINIRLAR[k]);
      if (mq.addEventListener) mq.addEventListener('change', ekranYaz); else if (mq.addListener) mq.addListener(ekranYaz);
    });
  }
  window.addEventListener('resize', ekranYaz);

  function kac(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }

  /* İskeletin HTML'i. parcalar:
       asama     : 'sec' | 'tahmin' | 'deney' | 'acikla' | 'model' | 'gunluk' ... (data-asama)
       baslik    : { ust, baslik, aciklama, ek }   görev başlığı (ek: sağa yaslanan araçlar, HTML)
       icerik    : HTML                              görev alanının kayan içeriği
       sahne     : true ise görev alanı laboratuvara açılır (Deney, laboratuvara dönüş); icerik çizilmez
       sol       : HTML (yalnız Deney: Ölçüm alanı)
       yan       : { ad, html, kalici }              yan panel; ad, telefonda açma düğmesinin yazısı
       eylem     : { ilerleme: { metin, oran }, dugmeler: HTML }
       ara       : HTML, görev alanı ile yan panel arasına (Deney: dikey telefondaki sekmeler)
       nitelik   : { ad: değer } .masa'ya data-* olarak yazılır (Deney: sekme)
     Dönen HTML #app içine konur. */
  function iskelet(p) {
    p = p || {};
    var yan = p.yan || null, b = p.baslik || null, e = p.eylem || {};
    var yanAd = yan && yan.ad ? yan.ad : 'Bağlam';
    /* yan.dugmesiz: panel kendiliğinden açılır (Seç: ikinci madde seçilince); üstte sabit açma satırı çizilmez. */
    var acDugme = yan && !yan.dugmesiz ? '<button type="button" class="masa-yan-ac" data-masa="cekmece-ac" aria-controls="masaYan" aria-expanded="false">' +
      '<span aria-hidden="true">☰</span> ' + kac(yanAd) + '</button>' : '';
    /* Sabit duran yalnız sayfanın en üstündeki başlık barıdır: görev başlığı içerikle birlikte kayar.
       Aşama adı (b.ust) gösterilmez; başlık barındaki aşama şeridi onu zaten söyler.
       Telefonda yan panel düğmesi kaymasın diye ince bir satırda sabit kalır. */
    var baslikHTML = b ? '<header class="masa-gorev-bas">' +
        '<div class="masa-gorev-baslik">' +
          (b.baslik ? '<h1 class="masa-baslik" tabindex="-1">' + b.baslik + '</h1>' : '') +
          (b.aciklama ? '<p class="masa-aciklama">' + b.aciklama + '</p>' : '') +
        '</div>' +
        (b.ek ? '<div class="masa-gorev-ek">' + b.ek + '</div>' : '') +
      '</header>' : '';
    var bas = acDugme ? '<div class="masa-gorev-bas masa-gorev-bas--yalin">' + acDugme + '</div>' : '';
    /* Sahneli ekranda (Deney) içerik kaymaz: başlık sahnenin üstünde kalır. */
    if (p.sahne) { bas = baslikHTML + bas; baslikHTML = ''; }
    var ilerleme = e.ilerleme ? '<p class="masa-ilerleme"' + (e.ilerleme.oran != null ? ' style="--oran:' + Math.max(0, Math.min(1, e.ilerleme.oran)) + '"' : '') + '>' +
      (e.ilerleme.oran != null ? '<span class="masa-ilerleme-cubuk" aria-hidden="true"></span>' : '') + '<span class="masa-ilerleme-metin">' + e.ilerleme.metin + '</span></p>' : '';
    var eylem = (ilerleme || e.dugmeler) ? '<footer class="masa-eylem">' + ilerleme + '<div class="masa-eylem-dugmeler">' + (e.dugmeler || '') + '</div></footer>' : '';
    var yanHTML = yan ? '<aside class="masa-yan" id="masaYan" aria-label="' + kac(yanAd) + '"' + (yan.kalici ? ' data-kalici="true"' : '') + '>' +
      '<div class="masa-yan-bas"><strong>' + kac(yanAd) + '</strong><button type="button" class="masa-yan-kapat" data-masa="cekmece-kapat" aria-label="' + kac(yanAd) + ' panelini kapat"><svg class="ikn" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg></button></div>' +
      '<div class="masa-yan-ic">' + (yan.html || '') + '</div></aside>' : '';
    var nit = Object.keys(p.nitelik || {}).map(function (k) { return ' data-' + kac(k) + '="' + kac(p.nitelik[k]) + '"'; }).join('');
    return '<div class="masa" data-asama="' + kac(p.asama || '') + '"' + nit + (p.sol ? ' data-sol="true"' : '') + (yan ? ' data-yan="true"' : '') + (p.sahne ? ' data-sahne="true"' : '') + '>' +
      (p.sol ? '<aside class="masa-sol" aria-label="Ölçüm alanı">' + p.sol + '</aside>' : '') +
      '<section class="masa-gorev">' + bas +
        (p.sahne ? '<div class="masa-sahne">' + (p.icerik || '') + '</div>' : '<div class="masa-gorev-ic">' + baslikHTML + (p.icerik || '') + '</div>') +
        eylem +
      '</section>' + (p.ara || '') + yanHTML +
      (yan ? '<div class="masa-perde" data-masa="cekmece-kapat" aria-hidden="true"></div>' : '') +
    '</div>';
  }

  /* Çekmece: yatayda sağdan, dikeyde alttan açılan yan panel. Açılınca odak panele geçer, Esc ya da
     perde kapatır, odak açma düğmesine döner. Masada çekmece yoktur. */
  var acan = null;
  function cekmeceAcik() { return html.getAttribute('data-cekmece') === 'acik'; }
  function cekmeceAc(dugme) {
    var yan = document.getElementById('masaYan');
    if (!yan || ekranBul() === 'masa' || (yan.getAttribute('data-kalici') === 'true' && ekranBul() === 'yatay')) return;
    acan = dugme || document.querySelector('[data-masa="cekmece-ac"]');
    html.setAttribute('data-cekmece', 'acik');
    document.querySelectorAll('[data-masa="cekmece-ac"]').forEach(function (d) { d.setAttribute('aria-expanded', 'true'); });
    yan.setAttribute('role', 'dialog'); yan.setAttribute('aria-modal', 'true');
    var kapat = yan.querySelector('.masa-yan-kapat');
    if (kapat) kapat.focus({ preventScroll: true });
  }
  function cekmeceKapat(odakDon) {
    if (!cekmeceAcik()) return;
    html.removeAttribute('data-cekmece');
    document.querySelectorAll('[data-masa="cekmece-ac"]').forEach(function (d) { d.setAttribute('aria-expanded', 'false'); });
    var yan = document.getElementById('masaYan');
    if (yan) { yan.removeAttribute('role'); yan.removeAttribute('aria-modal'); }
    if (odakDon !== false && acan && document.contains(acan)) acan.focus({ preventScroll: true });
    acan = null;
  }
  document.addEventListener('click', function (ev) {
    var t = ev.target.closest ? ev.target.closest('[data-masa]') : null;
    if (!t) return;
    var is = t.getAttribute('data-masa');
    if (is === 'cekmece-ac') { ev.preventDefault(); cekmeceAc(t); }
    else if (is === 'cekmece-kapat') { ev.preventDefault(); cekmeceKapat(); }
  });
  document.addEventListener('keydown', function (ev) {
    if (!cekmeceAcik()) return;
    if (ev.key === 'Escape') { ev.preventDefault(); cekmeceKapat(); return; }
    if (ev.key !== 'Tab') return;
    var yan = document.getElementById('masaYan');
    if (!yan) return;
    var odak = yan.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])');
    if (!odak.length) return;
    var ilk = odak[0], son = odak[odak.length - 1];
    if (ev.shiftKey && document.activeElement === ilk) { ev.preventDefault(); son.focus(); }
    else if (!ev.shiftKey && document.activeElement === son) { ev.preventDefault(); ilk.focus(); }
  });

  /* Yeniden çizimden sonra çağrılır: açık çekmece yeni HTML'de de açık kalsın (düğme durumu). */
  var sonSayfa = null;
  function bagla() {
    if (!document.getElementById('masaYan')) { cekmeceKapat(false); sonSayfa = null; return; }
    // Başka bir aşamaya ya da görünüme geçilince açık çekmece kapanır; aynı sayfanın yeniden çiziminde açık kalır.
    var m = document.querySelector('.masa'), sayfa = m ? (m.getAttribute('data-asama') || '') + '|' + (m.getAttribute('data-gorunum') || '') : null;
    if (sonSayfa !== null && sayfa !== sonSayfa) cekmeceKapat(false);
    sonSayfa = sayfa;
    var acik = cekmeceAcik();
    document.querySelectorAll('[data-masa="cekmece-ac"]').forEach(function (d) { d.setAttribute('aria-expanded', String(acik)); });
  }

  window.MebiMasa = {
    SINIRLAR: SINIRLAR,
    ekran: ekranBul,
    ekranDegisince: function (fn) { dinleyiciler.push(fn); },
    iskelet: iskelet,
    bagla: bagla,
    cekmeceAc: cekmeceAc,
    cekmeceKapat: cekmeceKapat,
    cekmeceAcik: cekmeceAcik
  };
})();
