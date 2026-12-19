/* 3. Deney aşaması, B sistemi (öğretmenin Şekil 2'si) — dökmeden önce ve tepkime sürerken.
   İskeleti js/arayuz/masa.js çizer; bu dosya yalnız Deney'in parçalarını üretir:
     sol  : Ölçüm alanı (js/experiment.js cardHTML: sıcaklık okumaları, okuma girişi, beherler)
     sahne: laboratuvar (3B sahne #labWorld arkada; 3B açılamazsa iki boyutlu tezgâh burada)
     yan  : kalıcı adım paneli — "Dökmeye hazır" (tahminindeki belirtiler) ya da "Tepkime sürüyor"
     eylem: ilerleme (adım 1–3) ve ana düğme (Beheri dök); ikincil eylemler (Tepkenleri değiştir, Baştan)
   Gözlem ve karşılaştırma (labStep 'observed') B2'de bu iskelete taşınacak; şimdilik eski kartta. */
(function (window) {
  'use strict';
  var E = function () { return window.MebiExperiment; };
  var ikon = function (ad) { return window.MebiSVG && window.MebiSVG.icon ? window.MebiSVG.icon(ad) : ''; };
  function kac(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* B1'de iskelete taşınan durumlar. */
  function kapsar(S) { return S.screen === 'lab' && !S.stageReview && !S.explanationReview && !S.particleInspection && (S.labStep === 'ready' || S.labStep === 'pouring' || S.labStep === 'reacting'); }

  function ilkOkumaGerek(S) {
    var r = E().reading(S);
    return !r.initial;
  }
  function terim(r) { return '<span class="deney-terim"><strong>' + kac(r.f) + '</strong><sub>' + (r.solid ? '(k)' : '(suda)') + '</sub></span>'; }

  function karisimHTML(S) {
    var a = window.MebiData.getReagent(S.selectedSlot1), b = window.MebiData.getReagent(S.selectedSlot2);
    return '<div class="deney-karisim" role="group" aria-label="Karışım: ' + kac(a.f) + ' ve ' + kac(b.f) + ', ürünler gözlemle bulunacak">' +
      '<div class="deney-denklem">' + terim(a) + '<span aria-hidden="true">+</span>' + terim(b) + '<span aria-hidden="true">→</span><span class="deney-bilinmez" aria-hidden="true">?</span></div>' +
      '<p class="deney-aktarim">2. beher (' + kac(b.f) + ') 1. behere (' + kac(a.f) + ') aktarılır.</p></div>';
  }

  /* Öğrencinin kilitli tahmini, "neye bakacağım" listesi. Sonucu asla göstermez. */
  var BELIRTILER = [['gas', 'Gaz çıkışı', 'gas'], ['precipitate', 'Çökelti', 'precipitate'], ['color', 'Renk', 'color'], ['temp', 'Sıcaklık', 'temp']];
  function tahminYazi(key, secim) {
    if (key === 'temp') return { up: 'artar', down: 'düşer', flat: 'değişmez', unsure: 'kararsızım' }[secim] || '—';
    return { yes: 'evet', no: 'hayır', unsure: 'kararsızım' }[secim] || '—';
  }
  function belirtilerHTML(S, baslik) {
    var kayit = S.predictionRecord, cevap = (kayit && kayit.answers) || S.predictionAnswers || {};
    return '<section class="deney-bolum"><h3 class="deney-bolum-baslik">' + baslik + '</h3><ul class="deney-belirtiler" aria-label="' + baslik + ': senin tahminin">' +
      BELIRTILER.map(function (b) {
        var secim = cevap[b[0]] && cevap[b[0]].choice, yazi = tahminYazi(b[0], secim);
        var bekliyor = secim === 'yes' || secim === 'up' || secim === 'down';
        return '<li class="deney-belirti' + (bekliyor ? ' is-bekleniyor' : '') + '"><span class="deney-belirti-ikon" aria-hidden="true">' + ikon(b[2]) + '</span><span class="deney-belirti-ad">' + b[1] + '</span><span class="deney-belirti-tahmin">Tahminin: <b>' + yazi + '</b></span></li>';
      }).join('') + '</ul></section>';
  }

  function yanHTML(S) {
    var e = E().get(S);
    if (S.labStep === 'ready') {
      var durum = ilkOkumaGerek(S) ? 'Önce soldaki Ölçüm alanında ilk sıcaklığı kaydet.' : e.safetyAccepted ? '' : 'Dökmeden önce kısa bir güvenlik kontrolü açılır.';
      return '<header class="deney-panel-bas"><h2 class="deney-panel-baslik">' + ikon('flaskIc') + '<span>Dökmeye hazır</span></h2><span class="deney-panel-not">dökerken izle</span></header>' +
        karisimHTML(S) + belirtilerHTML(S, 'Dökerken neye bakacaksın?') +
        '<section class="deney-bolum"><h3 class="deney-bolum-baslik">Nasıl dökülür?</h3><p class="deney-kutu">2. beheri tut ve sola sürükle ya da alttaki <b>Beheri dök</b> düğmesine bas. Sağa sürüklersen akış azalır ve geri alınır.</p>' +
        '<p class="deney-durum" id="experimentTransferStatus" role="status" aria-live="polite">' + kac(durum) + '</p></section>' +
        '<section class="deney-bolum"><p class="deney-kutu deney-kutu--uyari"><b>Sanal gösterim;</b> gerçek deney yönergesi değildir.</p></section>';
    }
    var now = Date.now();
    if (!e.liveSince) e.liveSince = now;
    if (S.labStep === 'reacting' && !e.watchSince) e.watchSince = now;
    return '<header class="deney-panel-bas"><h2 class="deney-panel-baslik"><span class="deney-canli" aria-hidden="true"></span><span>Tepkime sürüyor</span></h2><span class="deney-panel-not" data-live-elapsed aria-label="Geçen süre">0:00</span></header>' +
      karisimHTML(S) + belirtilerHTML(S, 'Şimdi neye bakıyorsun?') +
      '<section class="deney-bolum"><p class="deney-kutu">Değişim durunca son sıcaklığı termometreden okuyup soldaki Ölçüm alanına yazacaksın.</p></section>';
  }

  function eylem(S) {
    var ikincil = '<button type="button" class="mebi-btn mebi-btn-secondary" data-action="changeReactants">' + ikon('undo') + '<span>Tepkenleri değiştir</span></button>';
    if (S.labStep === 'ready') {
      var okuma = ilkOkumaGerek(S), e = E().get(S);
      var pasif = okuma || e.mode !== 'idle' || e.transfer >= 1 || e.safetyOpen;
      return {
        ilerleme: { metin: okuma ? 'Adım 1 / 3 · ilk sıcaklığı oku' : 'Adım 2 / 3 · beheri dök', oran: okuma ? 1 / 3 : 2 / 3 },
        dugmeler: ikincil + '<button type="button" class="mebi-btn mebi-btn-primary" data-action="triggerPour"' + (pasif ? ' disabled' : '') + '>' + ikon('flaskIc') + '<span>Beheri dök</span></button>'
      };
    }
    var p = window.MebiExperiment.liveProgress ? window.MebiExperiment.liveProgress(S) : { label: 'Değişimleri izle', percent: 0 };
    return {
      ilerleme: { metin: S.labStep === 'pouring' ? 'Adım 3 / 3 · dökülüyor' : 'Adım 3 / 3 · değişimleri izle', oran: Math.max(0, Math.min(1, p.percent / 100)) },
      dugmeler: '<button type="button" class="mebi-btn mebi-btn-secondary" data-action="restartExperiment">' + ikon('reset') + '<span>Yeniden başlat</span></button>'
    };
  }

  /* screenLab'ın yerine Deney ekranını üretir. tezgah: iki boyutlu yedek tezgâh ve ayarlar (app.js). */
  /* Dikey telefon: sahnenin altında Ölçüm ve adım paneli aynı yeri paylaşır. Bekleyen okuma varken
     Ölçüm açık gelir; öteki sekmede bekleyen iş varsa turuncu nokta görünür. */
  function sekme(S) {
    if (S.labStep === 'ready' && ilkOkumaGerek(S)) return 'olcum';
    return S.deneySekme || 'panel';
  }
  function sekmelerHTML(S, panelAd) {
    var acik = sekme(S), okumaBekliyor = S.labStep === 'ready' && ilkOkumaGerek(S);
    var dugme = function (arg, ad, nokta) {
      return '<button type="button" role="tab" class="deney-sekme" data-action="setDeneySekme" data-arg="' + arg + '" aria-selected="' + (acik === arg) + '" aria-controls="' + (arg === 'olcum' ? 'deneyOlcum' : 'masaYan') + '">' + ad + (nokta ? '<i class="deney-sekme-nokta" aria-label="bekleyen iş"></i>' : '') + '</button>';
    };
    return '<div class="deney-sekme-bandi"><div class="deney-sekmeler" role="tablist" aria-label="Ölçüm ve ' + kac(panelAd) + '">' + dugme('olcum', 'Ölçüm', okumaBekliyor && acik !== 'olcum') + dugme('panel', kac(panelAd), false) + '</div></div>';
  }

  function ekranHTML(S, tezgah) {
    var panelAd = S.labStep === 'ready' ? 'Dökmeye hazır' : 'Tepkime sürüyor';
    return window.MebiMasa.iskelet({
      asama: 'deney',
      nitelik: { sekme: sekme(S) },
      ara: sekmelerHTML(S, panelAd),
      sahne: true,
      sol: '<div class="lab-experiment-heading" id="deneyOlcum">' + E().cardHTML(S) + '</div>',
      icerik: tezgah,
      yan: { ad: panelAd, kalici: true, html: yanHTML(S) },
      eylem: eylem(S)
    });
  }

  window.MebiDeney = { kapsar: kapsar, ekranHTML: ekranHTML };
})(window);
