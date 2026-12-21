/* Laboratuvar günlüğü: çalışma masası iskeletinde.
   Görev alanı: filtreler + deney kartları. Yan panel: seçilen deneyin ayrıntısı
   (telefonda çekmece; bir karta dokununca kendiliğinden açılır). Eylem çubuğu: rapor, sıfırla, dönüş.
   Kartların ve ayrıntının HTML'i app.js'ten gelir (kayıt yardımcıları orada). */
(function () {
  'use strict';

  function ekranHTML(p) {
    return window.MebiMasa.iskelet({
      asama: 'gunluk',
      nitelik: { secili: p.secili ? 'true' : 'false', bos: p.toplam ? 'false' : 'true' },
      baslik: {
        baslik: 'Laboratuvar günlüğü',
        // Tek satır; dokununca ölçütün tamamı aşağı açılır, başka yere dokununca ya da okuma süresi dolunca kapanır.
        aciklama: '<button type="button" class="gunluk-bilgi" aria-expanded="false"><span class="gunluk-bilgi-metin"><b>' + p.toplam + ' deney</b> · ' + p.bilgi + '</span>' +
          '<span class="gunluk-bilgi-ok" aria-hidden="true"></span></button>'
      },
      icerik: (p.toplam ? p.filtreler : '') + '<div class="collection-list">' + p.liste + '</div>',
      yan: null,
      // Seçilen deneyin ayrıntısı yan panel yerine geniş bir pencerede açılır; dışına tıklayınca ya da Esc ile kapanır.
      ara: (p.secili && p.ayrinti ? '<div class="gunluk-pencere"><div class="gunluk-pencere-zemin" data-action="selectCollectionEntry" data-arg="" aria-hidden="true"></div>' +
        '<section class="gunluk-pencere-kutu" role="dialog" aria-modal="true" aria-labelledby="gpBaslik">' +
        p.ayrinti + '</section></div>' : '') + (p.katman || ''),
      eylem: { dugmeler: p.dugmeler }
    });
  }

  // Esc ayrıntı penceresini kapatır (açık bir "Modelimi gör" kartı önce kendisi kapanır).
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !document.querySelector('.gunluk-pencere') || document.querySelector('.collection-model-dialog')) return;
    window.TepkimeArenasi.dispatch('selectCollectionEntry', '');
  });

  var sayac = 0;
  function bilgiAc(d, acik) {
    clearTimeout(sayac); d.setAttribute('aria-expanded', acik);
    if (acik) sayac = setTimeout(function () { kapatOkununca(d); }, Math.max(12000, d.textContent.split(/\s+/).length * 400));
  }
  // İmleç yazının üstündeyken okuma sürüyor sayılır.
  function kapatOkununca(d) {
    if (!d.isConnected) return;
    if (d.matches(':hover') && window.matchMedia('(hover: hover)').matches) { sayac = setTimeout(function () { kapatOkununca(d); }, 3000); return; }
    bilgiAc(d, false);
  }
  document.addEventListener('click', function (e) {
    var d = e.target.closest && e.target.closest('.gunluk-bilgi');
    if (d) { bilgiAc(d, d.getAttribute('aria-expanded') !== 'true'); return; }
    var acik = document.querySelector('.gunluk-bilgi[aria-expanded="true"]'); if (acik) bilgiAc(acik, false);
  });
  document.addEventListener('keydown', function (e) {
    var acik = e.key === 'Escape' && document.querySelector('.gunluk-bilgi[aria-expanded="true"]'); if (acik) bilgiAc(acik, false);
  });
  window.MebiGunluk = { ekranHTML: ekranHTML };
})();
