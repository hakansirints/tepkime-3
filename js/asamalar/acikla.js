/* 4. Aşama · Açıkla ve 5. Aşama · Model, çalışma masasında (yeni düzen, B sistemi).
   Kartları js/explanation.js, js/model.js ve js/nonreaction.js üretir; js/arayuz/kart-masa.js onları
   masaya yerleştirir. Burada yalnız yan panele taşınacak parçalar ve başlıkları seçilir.
     Açıkla yan paneli: karışım, gözlem kaydım, tahminim, laboratuvara dön (deneyi tekrar gözle,
                        üç boyutlu tanecik modeli)
     Model yan paneli : karışım, laboratuvara dön (üç boyutlu tanecik modeli) */
(function (window) {
  'use strict';
  function K() { return window.MebiKartMasa; }

  function aciklaHTML(S) {
    return K().masaHTML(window.MebiExplanation.render(S), {
      asama: 'acikla',
      ust: '4. Aşama · Açıkla',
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
      ust: '5. Aşama · Model',
      yanAd: 'Araçlar'
    });
  }

  window.MebiAcikla = { aciklaHTML: aciklaHTML, modelHTML: modelHTML };
})(window);
