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
        aciklama: 'Kartlar, deneyi kaydettiğin anki modelini saklar.',
        ek: '<span class="gunluk-sayi">' + p.toplam + ' deney</span>' + p.bilgi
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

  window.MebiGunluk = { ekranHTML: ekranHTML };
})();
