/* 1. Aşama · Seç, çalışma masasında (yeni düzen, B sistemi).
   Görev alanı: başlık, arama ve süzgeçler, madde kartları. Yan panel: seçimin (1. ve 2. beher),
   deney koşulu ve güvenlik. Eylem çubuğu: kaç madde seçildi, Temizle, Tahmin aşamasına geç.
   Parçaları app.js (galleryParts) üretir; burada yalnızca yerleşim kurulur. */
(function () {
  'use strict';

  function kac(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }
  function D() { return window.MebiData; }

  function secimHTML(S) {
    var roller = ['tepkime kabı', 'aktarılacak'];
    return '<section class="sec-yan-bolum"><h2 class="sec-yan-baslik">Seçimin</h2><div class="sec-secim" aria-label="Seçilen maddeler">' +
      [S.selectedSlot1, S.selectedSlot2].map(function (id, i) {
        var r = D().getReagent(id);
        return '<div class="sec-beher' + (r ? ' is-filled' : '') + '"><span class="sec-beher-no" aria-hidden="true">' + (i + 1) + '</span>' +
          '<span class="sec-beher-yazi"><small>' + (i + 1) + '. beher · ' + roller[i] + '</small><b>' + (r ? kac(r.f) : 'Madde seçilmedi') + '</b>' +
          (r ? '<span class="sec-beher-ad">' + kac(r.name) + '</span>' : '') + '</span></div>';
      }).join('') + '</div></section>';
  }

  function kosulHTML(S, p) {
    if (p.count !== 2) return '';
    // Seçilebilir bir koşulu olmayan çiftte bu bölüm gösterilmez (p.setup yalnız koşullu çiftlerde gelir).
    var ic = p.setup;
    if (!ic) return '';
    return '<section class="sec-yan-bolum"><h2 class="sec-yan-baslik">Deney koşulu</h2>' + ic + '</section>';
  }

  function guvenlikHTML(S, p) {
    var n = p.count === 2 && D().safetyNotice ? D().safetyNotice(S.selectedSlot1, S.selectedSlot2) : null;
    if (!n) return '';
    return '<section class="sec-yan-bolum"><h2 class="sec-yan-baslik">Güvenlik</h2>' +
      '<div class="sec-kutu sec-uyari is-' + kac(n.kind) + '"><b>' + kac(n.title) + '</b><p>' + kac(n.lead || n.text) + '</p>' + p.safetyChip + '</div></section>';
  }

  function ekranHTML(S, p) {
    var bos = !p.count;
    return window.MebiMasa.iskelet({
      asama: 'sec',
      nitelik: p.review ? { gorunum: 'inceleme' } : null,
      baslik: {
        ust: '1. Aşama · Seç',
        baslik: '<span id="reagentGalleryTitle">Maddelerini seç</span>',
        aciklama: p.review ? 'Seçimine geri bakıyorsun. Değiştirmek için “Yeni maddeler seç”.' : 'İlk seçtiğin madde 1. behere, ikincisi 2. behere konur.',
        ek: '<div class="reagent-gallery-tools sec-araclar">' + p.tools + '</div>'
      },
      icerik: '<div class="sec-galeri" aria-labelledby="reagentGalleryTitle">' + p.grid + '</div>',
      yan: {
        ad: 'Seçimin',
        dugmesiz: true,
        html: secimHTML(S) + kosulHTML(S, p) + guvenlikHTML(S, p) +
          (bos ? '<p class="sec-ipucu">Bir madde kartına dokun: 1. behere konur. İkinci kart 2. behere gider.</p>' : '')
      },
      eylem: {
        ilerleme: { metin: '<span class="gallery-selection-status" role="status" aria-live="polite">' + p.count + ' / 2 madde seçildi</span>' +
          /* Telefonda yan panel çekmecede kapalı durur: güvenlik rozeti eylem çubuğunda da görünür. */
          (p.safetyChip ? '<span class="sec-eylem-guvenlik">' + p.safetyChip + '</span>' : '') +
          /* Telefonda panel kapatıldıysa buradan yeniden açılır (üstteki sabit Seçimin satırı yok). */
          (p.count ? '<button type="button" class="sec-secim-ac" data-masa="cekmece-ac" aria-controls="masaYan">Seçimi gör</button>' : ''), oran: p.count / 2 },
        dugmeler: p.actions
      }
    });
  }

  window.MebiSec = { ekranHTML: ekranHTML };
})();
