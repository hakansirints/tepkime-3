/* 4. Aşama · Açıkla ve 5. Aşama · Model, çalışma masasında (yeni düzen, B sistemi).
   Kartları js/explanation.js, js/model.js ve js/nonreaction.js üretir; js/arayuz/kart-masa.js onları
   masaya yerleştirir. Burada yalnız yan panele taşınacak parçalar ve başlıkları seçilir.
     Açıkla yan paneli: karışım, gözlem kaydım, tahminim, laboratuvara dön (deneyi tekrar gözle,
                        üç boyutlu tanecik modeli)
     Model yan paneli : karışım, laboratuvara dön (üç boyutlu tanecik modeli) */
(function (window) {
  'use strict';
  function K() { return window.MebiKartMasa; }

  /* Dönüt (Açıklaman kaydedildi): pencere ya da kart değil, görev alanında düz bir sayfa. Tablo
     js/explanation-feedback.js'ten gelir; düğmeleri eylem çubuğuna geçer. */
  function donutAcik(S) {
    var X = window.MebiExplanation;
    return !!(window.MebiExplanationFeedback && S.explanationFeedback && X && X.get(S) && S.explanationFeedback === X.get(S).observationId);
  }
  function donutHTML(S) {
    var t = document.createElement('template');
    t.innerHTML = window.MebiExplanationFeedback.html(S);
    var govde = t.content.querySelector('.exp-fb-body'), alt = t.content.querySelector('.exp-fb-foot'), cift = t.content.querySelector('.exp-fb-pair');
    var dugmeler = alt ? Array.prototype.map.call(alt.querySelectorAll('button'), function (b) { return b.outerHTML.replace(/\s?mebi-btn-sm\b/g, ''); }).join('') : '';
    return window.MebiMasa.iskelet({
      asama: 'acikla',
      nitelik: { gorunum: 'donut' },
      baslik: {
        baslik: '<span id="expFbTitle" tabindex="-1">Açıklaman kaydedildi</span>',
        aciklama: 'Bilimsel açıklama ve dönüt' + (cift ? ' · ' + cift.textContent : '')
      },
      icerik: '<section class="exp-fb exp-fb--masa" aria-labelledby="expFbTitle">' + (govde ? govde.outerHTML : '') + '</section>',
      eylem: { dugmeler: dugmeler }
    });
  }

  function dugmeler(kok, degis) {
    return kok ? Array.prototype.map.call(kok.querySelectorAll('button'), function (b) {
      b.classList.remove('mebi-btn-sm');
      if (degis) degis(b);
      return b.outerHTML;
    }).join('') : '';
  }

  /* Tahmin ve gerekçelerim (ya da kayıttan sonra Gözlemlerin nedenleri): pencere değil, görev alanında
     düz bir sayfa. İçeriği js/observation.js reviewModalHTML üretir; burada yalnız sayfaya yerleşir. */
  function tahminHTML(S) {
    var t = document.createElement('template');
    t.innerHTML = window.MebiObservation.reviewModalHTML(S);
    var dlg = t.content.querySelector('dialog'), baslik = t.content.querySelector('#predictionReviewTitle'),
      giris = t.content.querySelector('.prediction-intro'), ic = t.content.querySelector('#observationPanelModal'),
      alt = t.content.querySelector('.prediction-actions');
    var sinif = dlg ? dlg.className.replace(/\b(explanation-prediction-dialog|mebi-comparison-dialog|is-modal-view|prediction-card)\b/g, '').trim() + ' masa-form' : '';
    return window.MebiMasa.iskelet({
      asama: 'acikla',
      nitelik: { gorunum: 'tahmin' },
      baslik: {
        baslik: '<span id="predictionReviewTitle" tabindex="-1">' + (baslik ? baslik.innerHTML : 'Tahminim ve Gözlemim') + '</span>',
        aciklama: giris ? giris.innerHTML : ''
      },
      icerik: '<section class="tahmin-sayfa ' + sinif + '" aria-labelledby="predictionReviewTitle">' + (ic ? ic.outerHTML : '') + '</section>',
      eylem: { dugmeler: dugmeler(alt, function (b) {
        if (b.getAttribute('data-action') === 'closePredictionDialog') b.textContent = '← Açıklamaya dön';
      }) }
    });
  }

  /* Üç boyutlu (3B) tanecik görünümü masada: kart değil. Laboratuvar gizliyken görev alanını doldurur;
     laboratuvar gösterilince sahne ortada, tanecikler sağdaki panelde durur. */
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
    if (p && p.lab) {
      // Laboratuvar görünür: Deney masasıyla aynı saydam sahne ve kamera araçları.
      return window.MebiMasa.iskelet({ asama: 'deney', sahne: true, nitelik: { gorunum: 'tanecik' }, icerik: '',
        yan: { ad: 'Tanecik modeli', html: html, kalici: true }, eylem: eylem });
    }
    return window.MebiMasa.iskelet({ asama: asama, nitelik: { gorunum: 'tanecik' }, icerik: html, eylem: eylem });
  }

  function aciklaHTML(S) {
    if (donutAcik(S)) return donutHTML(S);
    if (S.tahminSayfa && window.MebiObservation && window.MebiObservation.reviewModalHTML) return tahminHTML(S);
    return K().masaHTML(window.MebiExplanation.render(S), {
      asama: 'acikla',
      yanAd: 'Kanıt ve araçlar',
      yanSecici: [
        { secici: '.explanation-observation-record', baslik: '' },
        { secici: '.explanation-decision-actions', baslik: 'Kanıtına yeniden bak' },
        { secici: '.nrx-tools', baslik: '' }
      ]
    });
  }

  function modelHTML(S) {
    return K().masaHTML(window.MebiModel.render(S), {
      asama: 'model',
      yanAd: 'Araçlar'
    });
  }

  window.MebiAcikla = { aciklaHTML: aciklaHTML, modelHTML: modelHTML, tanecikHTML: tanecikHTML };
})(window);
