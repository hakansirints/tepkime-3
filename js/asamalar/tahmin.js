/* 2. Aşama · Tahmin, çalışma masasında (yeni düzen, B sistemi).
   Görev alanı: koşul satırı, dört belirti için karar ve kısa gerekçe tablosu. Eylem çubuğu: kaydet ve geç.
   Tablo, mesaj ve düğme js/prediction.js (parts) ile üretilir; burada yalnızca yerleşim kurulur. */
(function () {
  'use strict';

  function kac(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }

  /* Eski tahmin kartının sırası korunur: başlık ve açıklama (sağda seçilen maddeler), koşul satırı,
     belirti tablosu, mesaj ve alttaki kaydet düğmesi. Yan panel yok; sayfa ortadaki sütunda durur. */
  function kosulHTML(setup) {
    return setup ? '<p class="prediction-setup"><b>Bu tahmin şu koşul için:</b> ' + kac(setup.text) + '</p>' : '';
  }

  function ekranHTML(S) {
    var p = window.MebiPrediction.parts(S);
    return window.MebiMasa.iskelet({
      asama: 'tahmin',
      baslik: {
        ust: '2. Tahmin',
        baslik: '<span id="predictionTitle">Tepkime Belirtilerini Tahmin Et</span>',
        aciklama: 'Maddeler karıştırıldığında hangi değişimlerin gözlenebileceğini tahmin et. Her kararını gerekçelendir.',
        ek: p.pair
      },
      icerik: '<div class="tahmin-form masa-form" aria-labelledby="predictionTitle">' + kosulHTML(p.setup) + p.matrix + p.message + '</div>',
      eylem: {
        ilerleme: { metin: p.status },
        dugmeler: p.button.replace('<span>Kaydet ve Deney aşamasına geç</span>', '<span>Kaydet ve Deney Aşamasına Geç</span>')
      }
    });
  }

  /* Sonraki bir aşamadan kaydedilmiş ilk tahmine bakış: değiştirilemez. */
  function incelemeHTML(S) {
    var p = window.MebiPrediction.parts(S), setup = p.record && p.record.setup;
    return window.MebiMasa.iskelet({
      asama: 'tahmin',
      nitelik: { gorunum: 'inceleme' },
      baslik: {
        ust: '2. Tahmin',
        baslik: '<span id="predictionReviewTitle">Kaydettiğim ilk tahmin</span>',
        aciklama: 'Deneyden önceki tahminin korunur. Yeni değerlendirmeni gözlem alanındaki karşılaştırmaya yazabilirsin.',
        ek: p.pair
      },
      icerik: '<div class="tahmin-ozet masa-form prediction-review">' + kosulHTML(setup) + (p.record ? p.answers : '<p>Henüz tahmin kaydı yok.</p>') + '</div>',
      eylem: { dugmeler: '<button type="button" class="mebi-btn mebi-btn-primary" data-action="closeStageReview">Kaldığım aşamaya dön <span aria-hidden="true">→</span></button>' }
    });
  }
  window.MebiTahmin = { ekranHTML: ekranHTML, incelemeHTML: incelemeHTML };
})();
