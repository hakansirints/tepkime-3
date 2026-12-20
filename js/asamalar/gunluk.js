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
      yan: p.toplam ? { ad: 'Deney ayrıntısı', dugmesiz: true, html: p.ayrinti } : null,
      ara: p.katman,
      eylem: { dugmeler: p.dugmeler }
    });
  }

  window.MebiGunluk = { ekranHTML: ekranHTML };
})();
