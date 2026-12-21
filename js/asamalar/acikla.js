/* 4. Aşama · Açıkla ve 5. Aşama · Model, çalışma masasında (yeni düzen, B sistemi).
   Kartları js/explanation.js, js/model.js ve js/nonreaction.js üretir; js/arayuz/kart-masa.js onları
   masaya yerleştirir. Burada yalnız yan panele taşınacak parçalar ve başlıkları seçilir.
     Açıkla yan paneli: karışım, gözlem kaydım, tahminim, laboratuvara dön (deneyi tekrar gözle,
                        üç boyutlu tanecik modeli)
     Model yan paneli : karışım, laboratuvara dön (üç boyutlu tanecik modeli) */
(function (window) {
  'use strict';
  function K() { return window.MebiKartMasa; }

  /* Açıkla'nın üstünde açılan kart (dönüt, tahmin ve gerekçelerim, gözlemlerin nedenleri). Arkada soluk
     Açıkla sayfası görünür; böylece yeni bir aşama gibi algılanmaz. "Kapat", Esc ya da kartın dışı kapatır. */
  function kartliHTML(S, k) {
    var arka = document.createElement('template');
    arka.innerHTML = aciklaSayfasi(S);
    var masa = arka.content.querySelector('.masa');
    Array.prototype.forEach.call(arka.content.querySelectorAll('[data-exp-fb-backdrop], dialog'), function (e) { e.remove(); });
    Array.prototype.forEach.call(masa.children, function (c) { c.setAttribute('inert', ''); });
    masa.setAttribute('data-kart', k.ad);
    masa.insertAdjacentHTML('beforeend', '<div class="acikla-kart"><div class="acikla-kart-zemin" data-action="' + k.kapat + '"></div>' +
      '<section class="acikla-kart-kutu" role="dialog" aria-labelledby="' + k.id + '">' +
        '<header class="acikla-kart-bas"><div><h2 id="' + k.id + '" tabindex="-1">' + k.baslik + '</h2>' + (k.aciklama ? '<p>' + k.aciklama + '</p>' : '') + '</div>' +
          '<button type="button" class="acikla-kart-kapat" data-action="' + k.kapat + '">Kapat</button></header>' +
        '<div class="acikla-kart-govde">' + k.icerik + '</div>' +
        (k.dugmeler ? '<footer class="acikla-kart-alt">' + k.dugmeler + '</footer>' : '') +
      '</section></div>');
    return arka.innerHTML;
  }
  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Escape' || ev.defaultPrevented) return;
    var kapat = document.querySelector('#app .acikla-kart-kapat');
    if (kapat) { ev.preventDefault(); kapat.click(); }
  });

  /* Dönüt (Açıklaman kaydedildi). Tablo js/explanation-feedback.js'ten gelir. */
  function donutAcik(S) {
    var X = window.MebiExplanation;
    return !!(window.MebiExplanationFeedback && S.explanationFeedback && X && X.get(S) && S.explanationFeedback === X.get(S).observationId);
  }
  function donutHTML(S) {
    var t = document.createElement('template');
    t.innerHTML = window.MebiExplanationFeedback.html(S);
    var govde = t.content.querySelector('.exp-fb-body'), alt = t.content.querySelector('.exp-fb-foot'), cift = t.content.querySelector('.exp-fb-pair');
    var dugmeler = alt ? Array.prototype.map.call(alt.querySelectorAll('button'), function (b) { return b.outerHTML.replace(/\s?mebi-btn-sm\b/g, ''); }).join('') : '';
    return kartliHTML(S, {
      ad: 'donut', id: 'expFbTitle', kapat: 'closeExplanationFeedback',
      baslik: 'Açıklaman kaydedildi',
      aciklama: 'Bilimsel açıklama ve dönüt' + (cift ? ' · ' + cift.textContent : ''),
      icerik: '<div class="exp-fb exp-fb--masa">' + (govde ? govde.outerHTML : '') + '</div>',
      dugmeler: dugmeler
    });
  }

  function dugmeler(kok, degis) {
    return kok ? Array.prototype.map.call(kok.querySelectorAll('button'), function (b) {
      b.classList.remove('mebi-btn-sm');
      if (degis) degis(b);
      return b.outerHTML;
    }).join('') : '';
  }

  /* Tahmin ve gerekçelerim (ya da kayıttan sonra Gözlemlerin nedenleri). İçeriği js/observation.js
     reviewModalHTML üretir; burada yalnız karta yerleşir. */
  function tahminHTML(S) {
    var t = document.createElement('template');
    t.innerHTML = window.MebiObservation.reviewModalHTML(S);
    var dlg = t.content.querySelector('dialog'), baslik = t.content.querySelector('#predictionReviewTitle'),
      giris = t.content.querySelector('.prediction-intro'), ic = t.content.querySelector('#observationPanelModal'),
      alt = t.content.querySelector('.prediction-actions');
    var sinif = dlg ? dlg.className.replace(/\b(explanation-prediction-dialog|mebi-comparison-dialog|is-modal-view|prediction-card)\b/g, '').trim() + ' masa-form' : '';
    /* Tahminde alt düğme "Kapat" ile aynı işi yapar; yalnız nedenlerde Model'e geçiş için alt satır kalır. */
    return kartliHTML(S, {
      ad: 'tahmin', id: 'predictionReviewTitle', kapat: 'closePredictionDialog',
      baslik: S.reasonsReview ? 'Gözlemlerin nedenleri' : baslik ? baslik.innerHTML : 'Tahminim ve Gözlemim',
      aciklama: giris ? giris.innerHTML : '',
      icerik: '<div class="tahmin-sayfa ' + sinif + '">' + (ic ? ic.outerHTML : '') + '</div>',
      dugmeler: S.reasonsReview ? dugmeler(alt) : ''
    });
  }

  /* Üç boyutlu (3B) tanecik görünümü masada: kart değil, görev alanını dolduran bir sayfa.
     Laboratuvar bu sayfada gösterilmez. */
  function tanecikHTML(S) {
    var p = S.particleInspection, t = document.createElement('template');
    t.innerHTML = window.MebiParticleInspection.panelHTML(S);
    var panel = t.content.querySelector('.beaker-particle-panel'), don = panel && panel.querySelector('.pp-return');
    if (don) don.remove();
    if (panel) { panel.classList.add('masa-tanecik'); panel.classList.remove('bench-dock'); }
    var donus = p && p.returnScreen === 'model' ? 'Modele dön' : 'Açıklamaya dön';
    var eylem = { dugmeler: '<button type="button" class="mebi-btn mebi-btn-primary" data-action="closeParticleInspection">← ' + donus + '</button>' };
    var html = panel ? panel.outerHTML : '';
    var asama = p && p.returnScreen === 'model' ? 'model' : 'acikla';
    return window.MebiMasa.iskelet({ asama: asama, nitelik: { gorunum: 'tanecik' }, icerik: html, eylem: eylem });
  }

  function aciklaHTML(S) {
    if (donutAcik(S)) return donutHTML(S);
    if (S.tahminSayfa && window.MebiObservation && window.MebiObservation.reviewModalHTML) return tahminHTML(S);
    return aciklaSayfasi(S);
  }
  function aciklaSayfasi(S) {
    return K().masaHTML(window.MebiExplanation.render(S), {
      asama: 'acikla',
      karisimBaslikta: true,
      araclarEylemde: true
    });
  }

  function modelHTML(S) {
    return K().masaHTML(window.MebiModel.render(S), {
      asama: 'model',
      karisimBaslikta: true
    });
  }

  window.MebiAcikla = { aciklaHTML: aciklaHTML, modelHTML: modelHTML, tanecikHTML: tanecikHTML };
})(window);
