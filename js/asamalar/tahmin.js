/* 2. Aşama · Tahmin, çalışma masasında (yeni düzen, B sistemi).
   Görev alanı: dört belirti için karar ve kısa gerekçe tablosu. Yan panel: tahminin hangi koşul için
   yapıldığı, iyi bir gerekçenin ölçütleri, hatırlatma. Eylem çubuğu: kaç karar tamamlandı, kaydet ve geç.
   Tablo, mesaj ve düğme js/prediction.js (parts) ile üretilir; burada yalnızca yerleşim kurulur. */
(function () {
  'use strict';

  function kac(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }

  function yanHTML(p, setup) {
    return '<section class="tahmin-yan-bolum"><h2 class="tahmin-yan-baslik">Bu tahmin şu koşul için</h2>' + p.pair +
        (setup ? '<p class="tahmin-kutu tahmin-kosul">' + kac(setup.text) + '</p>' : '') + '</section>' +
      '<section class="tahmin-yan-bolum"><h2 class="tahmin-yan-baslik">İyi bir gerekçe</h2><ul class="tahmin-liste">' +
        '<li>Maddelerin içindeki taneciklerden söz eder.</li><li>“Çünkü” ile bir bilgiye dayanır.</li><li>Emin değilsen “Kararsızım” da bir karardır.</li></ul></section>' +
      '<section class="tahmin-yan-bolum"><h2 class="tahmin-yan-baslik">Hatırla</h2><p class="tahmin-kutu tahmin-bilgi">Tahminini deneyde kendi gözleminle karşılaştıracaksın. Belirti görmemek, tepkime olmadığını kanıtlamaz.</p></section>';
  }

  function ekranHTML(S) {
    var p = window.MebiPrediction.parts(S);
    return window.MebiMasa.iskelet({
      asama: 'tahmin',
      baslik: {
        ust: '2. Aşama · Tahmin',
        baslik: '<span id="predictionTitle">Karıştırınca ne olacağını düşünüyorsun?</span>',
        aciklama: 'Her belirti için karar ver ve bir cümleyle gerekçelendir. Yanlış tahmin ilerlemeni engellemez.'
      },
      icerik: '<div class="tahmin-form masa-form" aria-labelledby="predictionTitle">' + p.matrix + p.message + '</div>',
      yan: { ad: 'Koşul ve ipuçları', html: yanHTML(p, p.setup) },
      eylem: {
        ilerleme: { metin: '<span id="predictionCompletion">' + p.done + ' / ' + p.total + ' yanıtlandı</span>' + p.status, oran: p.done / p.total },
        dugmeler: p.button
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
        ust: '2. Aşama · Tahmin',
        baslik: '<span id="predictionReviewTitle">Kaydettiğim ilk tahmin</span>',
        aciklama: 'Deneyden önceki tahminin korunur. Yeni değerlendirmeni gözlem alanındaki karşılaştırmaya yazabilirsin.'
      },
      icerik: '<div class="tahmin-ozet masa-form prediction-review">' + (p.record ? p.answers : '<p>Henüz tahmin kaydı yok.</p>') + '</div>',
      yan: { ad: 'Koşul', html: yanHTML(p, setup) },
      eylem: { dugmeler: '<button type="button" class="mebi-btn mebi-btn-primary" data-action="closeStageReview">Kaldığım aşamaya dön <span aria-hidden="true">→</span></button>' }
    });
  }

  window.MebiTahmin = { ekranHTML: ekranHTML, incelemeHTML: incelemeHTML };
})();
