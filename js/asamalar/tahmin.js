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


  /* Tablo satırları js/prediction.js'ten gelir; düğmelerin ve yazı alanlarının data-* bağları korunur. */
  function satirlar(matrix) {
    var t = document.createElement('template'); t.innerHTML = matrix;
    return { none: t.content.querySelector('.prediction-none label').outerHTML, html: Array.prototype.map.call(t.content.querySelectorAll('tbody tr'), function (tr, i) {
      var dugme = Array.prototype.map.call(tr.querySelectorAll('.sign-choice'), function (b) {
        var ad = b.getAttribute('data-v') === 'flat' ? 'Belirgin değişmez' : b.getAttribute('title');
        b.className = 'ts-sec'; b.innerHTML = '<span>' + ad + '</span>'; return b.outerHTML;
      });
      var yazi = tr.querySelector('textarea'); yazi.className = 'prediction-reason ts-yazi'; yazi.setAttribute('rows', '1');
      yazi.setAttribute('aria-label', tr.querySelector('strong').textContent + ' için kısa gerekçem');
      return '<div class="ts-satir" role="group" aria-labelledby="tsAd' + i + '"><div class="ts-ad"><h2 id="tsAd' + i + '">' + tr.querySelector('strong').innerHTML + '</h2><p>' + tr.querySelector('.prediction-label small').innerHTML + '</p></div>' +
        '<div class="ts-secenek" data-n="' + dugme.length + '">' + dugme.join('') + '</div><div class="ts-gerekce">' + yazi.outerHTML + '</div></div>';
    }).join('') };
  }
  function madde(S, p, i) {
    var id = i ? S.selectedSlot2 : S.selectedSlot1, r = window.MebiData.getReagent(id), t = document.createElement('template');
    t.innerHTML = p.pair; var c = t.content.querySelectorAll('.prediction-material')[i], ikon = c.querySelector('.reagent-chip-icon').className;
    return { f: kac(r.f).replace(/[₀-₉]/g, function (c) { return '<sub>' + (c.charCodeAt(0) - 8320) + '</sub>'; }), ad: kac((c.getAttribute('title') || '').split(' · ')[0]), miktar: kac(p.setup ? p.setup.items[i].amount : ''), tur: /powder/.test(ikon) ? 'kati' : /blue/.test(ikon) ? 'mavi' : 'renksiz' };
  }
  function kosulAdi(p) { return p.setup && p.setup.conditionLabel ? kac(p.setup.conditionLabel) : ''; }

  function ekranHTML(S) {
    var p = window.MebiPrediction.parts(S), s = satirlar(p.matrix), a = madde(S, p, 0), b = madde(S, p, 1), k = kosulAdi(p);
    var terim = function (m, alt) { return '<div class="ts-terim"><strong>' + m.f + '</strong><span>' + alt + '<br>' + m.miktar + '</span></div>'; };
    return window.MebiMasa.iskelet({
      asama: 'tahmin', nitelik: { yon: 'a' },
      icerik: '<div class="ts" aria-labelledby="predictionTitle"><header class="ts-bas"><div class="ts-giris"><h1 id="predictionTitle" tabindex="-1">Tepkime Belirtilerini Tahmin Et</h1>' +
        '<p><b class="deney-kunye-no">' + window.MebiObservation.identity(S).no + '</b> · Maddeler karıştırıldığında hangi değişimlerin gözlenebileceğini tahmin et. Her kararını gerekçelendir.</p></div>' +
        '<div class="ts-denklem" role="group" aria-label="Bu tahminin koşulu">' + terim(a, '1. beher') + '<i aria-hidden="true">+</i>' + terim(b, '2. beher, 1. behere aktarılır') +
        '<i aria-hidden="true">→</i><div class="ts-terim ts-soru"><strong aria-label="ne olur">?</strong>' + (k ? '<span>Koşul<br>' + k + '</span>' : '') + '</div></div></header>' +
        '<div class="ts-tablo"><div class="ts-ust" aria-hidden="true"><span>Belirti</span><span>Tahminim</span><span>Kısa gerekçem <small>en fazla 240 karakter</small></span></div>' + s.html + '</div>' +
        '<div class="ts-hic">' + s.none + '</div>' + p.message + '</div>',
      eylem: { ilerleme: { metin: p.status }, dugmeler: p.button.replace('<span>Kaydet ve Deney aşamasına geç</span>', '<span>Kaydet ve Deney Aşamasına Geç</span>') }
    });
  }

  /* Sonraki bir aşamadan ilk tahmine bakış: aynı sayfa, kayıttaki yanıtlarla. Düğme ve yazı kutusu yok; hepsi düz metin. */
  function incelemeHTML(S) {
    var p = window.MebiPrediction.parts(S), kayit = p.record; if (kayit && kayit.setup && kayit.setup.items) p.setup = kayit.setup;
    var a = madde(S, p, 0), b = madde(S, p, 1), k = kosulAdi(p), t = document.createElement('template');
    t.innerHTML = kayit ? window.MebiPrediction.lockedMatrix(S) : '';
    var terim = function (m, alt) { return '<div class="ts-terim"><strong>' + m.f + '</strong><span>' + alt + '<br>' + m.miktar + '</span></div>'; };
    var satir = Array.prototype.map.call(t.content.querySelectorAll('tbody tr'), function (tr) {
      var d = Array.prototype.map.call(tr.querySelectorAll('.sign-choice'), function (x) {
        var sec = x.getAttribute('aria-pressed') === 'true', ad = x.getAttribute('data-v') === 'flat' ? 'Belirgin değişmez' : x.getAttribute('title');
        return '<span class="ts-sec"' + (sec ? ' data-secili="true"' : ' aria-hidden="true"') + '>' + (sec ? '<b class="sr-only">Tahminim: </b>' : '') + '<span>' + ad + '</span></span>';
      });
      var yazi = tr.querySelector('textarea').value.trim();
      return '<div class="ts-satir"><div class="ts-ad"><h2>' + tr.querySelector('strong').innerHTML + '</h2><p>' + tr.querySelector('.prediction-label small').innerHTML + '</p></div>' +
        '<div class="ts-secenek" data-n="' + d.length + '">' + d.join('') + '</div><div class="ts-gerekce"><p class="ts-kayit"><b class="sr-only">Gerekçem: </b>' + (yazi ? kac(yazi) : 'Gerekçe yazılmamış.') + '</p></div></div>';
    }).join('');
    var hic = t.content.querySelector('.prediction-none input');
    return window.MebiMasa.iskelet({
      asama: 'tahmin', nitelik: { yon: 'a', gorunum: 'inceleme' },
      icerik: '<div class="ts ts-kilitli" aria-labelledby="predictionReviewTitle"><header class="ts-bas"><div class="ts-giris"><h1 id="predictionReviewTitle" tabindex="-1">Tepkime Belirtilerini Tahmin Et</h1>' +
        '<p class="ts-kilit-not"><b class="deney-kunye-no">' + window.MebiObservation.identity(S).no + '</b> · Deneyden önceki tahminin; değiştirilemez.</p></div>' +
        '<div class="ts-denklem" role="group" aria-label="Bu tahminin koşulu">' + terim(a, '1. beher') + '<i aria-hidden="true">+</i>' + terim(b, '2. beher, 1. behere aktarılır') +
        (k ? '<i aria-hidden="true">·</i><div class="ts-terim"><span>Koşul<br>' + k + '</span></div>' : '') + '</div></header>' +
        (kayit ? '<div class="ts-tablo" data-kilitli="true"><div class="ts-ust" aria-hidden="true"><span>Belirti</span><span>Tahminim</span><span>Kısa gerekçem</span></div>' + satir + '</div>' +
          (hic && hic.hasAttribute('checked') ? '<p class="ts-hic">✓ Hiçbiri — belirgin bir değişim beklemiyordum</p>' : '') : '<p>Henüz tahmin kaydı yok.</p>') + '</div>',
      eylem: { dugmeler: '<button type="button" class="mebi-btn mebi-btn-primary" data-action="closeStageReview">Kaldığım aşamaya dön <span aria-hidden="true">→</span></button>' }
    });
  }
  window.MebiTahmin = { ekranHTML: ekranHTML, incelemeHTML: incelemeHTML };
})();