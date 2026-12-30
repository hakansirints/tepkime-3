/* 3. Deney aşaması, B sistemi (öğretmenin Şekil 2'si) — dökmeden önce, tepkime sürerken, gözlem ve karşılaştırma.
   İskeleti js/arayuz/masa.js çizer; bu dosya yalnız Deney'in parçalarını üretir:
     sol  : Ölçüm alanı (js/experiment.js cardHTML: sıcaklık okumaları, okuma girişi, beherler)
     sahne: laboratuvar (3B sahne #labWorld arkada; 3B açılamazsa iki boyutlu tezgâh burada)
     yan  : kalıcı adım paneli — "Dökmeye hazır" (tahminindeki belirtiler), "Tepkime sürüyor" ya da
            değişim durunca "Gözlem alanı" (js/observation.js formHTML)
     eylem: ilerleme ve ana düğme (Beheri dök · Gözlemimi kaydet); ikincil eylemler
   Gözlem kaydedilince karşılaştırma laboratuvarsız görev alanında açılır (karsilastirHTML). */
(function (window) {
  'use strict';
  var E = function () { return window.MebiExperiment; };
  var ikon = function (ad) { return window.MebiSVG && window.MebiSVG.icon ? window.MebiSVG.icon(ad) : ''; };
  function kac(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  /* İskelette çizilen Deney durumları: dökmeden önce, tepkime sürerken (B1), gözlem ve karşılaştırma (B2).
     Deneyi yeniden izleme (explanationReview) ve 3B tanecik görünümü D adımına kadar eski düzende kalır. */
  /* D: Açıkla'dan ya da karşılaştırmadan deneyi yeniden izleme (laboratuvara dönüş) de iskelette çizilir. */
  function kapsar(S) { return S.screen === 'lab' && !S.stageReview && !S.particleInspection && /^(ready|pouring|reacting|observed)$/.test(S.labStep); }
  function O() { return window.MebiObservation; }
  /* Karşılaştırma görünümü: kayıt var ve öğrenci karşılaştırma sekmesinde. Laboratuvar bu görünümde kapalıdır. */
  function karsilastiriyor(S) { if (S.labStep !== 'observed') return false; var o = O().get(S); return o.tab === 'compare' && !!o.record; }
  function sonOkumaGerek(S) { var X = E(); return !!(X.needsFinalReading && X.needsFinalReading(S) && X.reading(S).initial); }

  function ilkOkumaGerek(S) {
    var r = E().reading(S);
    return !r.initial;
  }
  function terim(r, miktar) { return '<span class="deney-terim"><strong>' + kac(r.f) + '</strong><sub>' + (r.solid ? '(k)' : '(suda)') + '</sub>' + (miktar ? ' <small>' + kac(miktar) + '</small>' : '') + '</span>'; }

  /* Laboratuvarın üstündeki madde kartı: bütün Deney adımlarında hangi maddelerle çalışıldığını gösterir.
     Yarı saydam durur; üzerine gelince ya da dokununca netleşir ve maddelerin adları açılır. */
  function maddeKartiHTML(S) {
    var a = window.MebiData.getReagent(S.selectedSlot1), b = window.MebiData.getReagent(S.selectedSlot2);
    var k = O().identity(S), derisim = function (i) { return k.items[i].amount.replace(/^.*× /, '').replace(' katı', ''); };
    var satir = function (r, no) { return '<span class="deney-madde-satir"><i>' + no + '. beher</i>' + kac(r.name) + '</span>'; };
    return '<button type="button" class="deney-madde" aria-label="Deneydeki maddeler: 1. beher ' + kac(a.name) + ', 2. beher ' + kac(b.name) + '. ' + kac(k.no) + (k.condition ? ', ' + kac(k.condition) : '') + '">' +
      '<span class="deney-denklem">' + terim(a, derisim(0)) + '<span aria-hidden="true">+</span>' + terim(b, derisim(1)) + '</span>' + O().identityHTML(S) +
      '<span class="deney-madde-ayrinti">' + satir(a, 1) + satir(b, 2) + '</span></button>';
  }

  /* Öğrencinin kilitli tahmini, "neye bakacağım" listesi. Sonucu asla göstermez. */
  var BELIRTILER = [['gas', 'Kabarcık', 'gas'], ['precipitate', 'Yeni katı', 'precipitate'], ['color', 'Renk', 'color'], ['temp', 'Sıcaklık', 'temp']];
  function tahminYazi(key, secim) {
    if (key === 'temp') return { up: 'artar', down: 'düşer', flat: 'belirgin değişmez', unsure: 'kararsızım' }[secim] || '—';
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
      var durum = ilkOkumaGerek(S) ? 'Önce soldaki Ölçüm alanında ilk sıcaklığı kaydet.' : e.safetyAccepted ? '' : 'Aktarmadan önce kısa bir güvenlik kontrolü açılır.';
      return '<header class="deney-panel-bas"><h2 class="deney-panel-baslik">' + ikon('flaskIc') + '<span>Aktarıma hazır</span></h2><span class="deney-panel-not">aktarırken izle</span></header>' +
        belirtilerHTML(S, 'Aktarırken neye bakacaksın?') +
        '<section class="deney-bolum">' +
        '<p class="deney-durum" id="experimentTransferStatus" role="status" aria-live="polite">' + kac(durum) + '</p></section>' +
        '<section class="deney-bolum"><p class="deney-kutu deney-kutu--uyari"><b>Sanal gösterim;</b> gerçek deney yönergesi değildir.</p></section>';
    }
    var now = Date.now();
    if (!e.liveSince) e.liveSince = now;
    if (S.labStep === 'reacting' && !e.watchSince) e.watchSince = now;
    return '<header class="deney-panel-bas"><h2 class="deney-panel-baslik"><span class="deney-canli" aria-hidden="true"></span><span>Tepkime sürüyor</span></h2><span class="deney-panel-not" data-live-elapsed aria-label="Geçen süre">0:00</span></header>' +
      belirtilerHTML(S, 'Şimdi neye bakıyorsun?') +
      '<section class="deney-bolum"><p class="deney-kutu">Değişim durunca son sıcaklığı termometreden okuyup soldaki Ölçüm alanına yazacaksın.</p></section>';
  }

  /* B2 · Gözlem alanı (sağ panel): değişim durduktan sonra öğrenci gördüğünü burada kaydeder.
     İçerik js/observation.js formHTML'dir (aynı kimlikler: #observationNote, #observationMessage …). */
  /* Değişim durdu ama son sıcaklık yazılmadı: tek iş budur, gözlem formu bu değer kaydedilince açılır. */
  function sonOkumaHTML() {
    return '<header class="deney-panel-bas"><h2 class="deney-panel-baslik">' + ikon('temp') + '<span id="observationTitle">Son sıcaklığı yaz</span></h2></header>' +
      '<div class="deney-kutu deney-kutu--uyari deney-son-okuma" role="status"><b class="deney-son-okuma-bas"><span aria-hidden="true">←</span> Soldaki Ölçüm alanına yaz</b>' +
      '<ol><li>Termometredeki değeri oku.</li><li><b>Son sıcaklık</b> kutusuna yaz.</li><li>✓ ile kaydet.</li></ol></div>' +
      '<p class="deney-son-okuma-sonra">Kaydedince gözlem alanı burada açılır.</p>';
  }
  function gozlemHTML(S) {
    if (sonOkumaGerek(S)) return sonOkumaHTML();
    var o = O().get(S);
    var not = o.storageError ? 'Bu oturumda kaydedildi; tarayıcıda kalıcı kayıt yapılamadı.' : o.message;
    return '<header class="deney-panel-bas"><h2 class="deney-panel-baslik">' + ikon('eye') + '<span id="observationTitle">Gözlem alanı</span></h2><span class="deney-panel-not">gördüğünü kaydet</span></header>' +
      '<div id="observationPanel" class="deney-gozlem masa-form">' + O().formHTML(S, { yan: true }) + '</div>' +
      '<p class="observation-message" id="observationMessage" role="alert">' + kac(not) + '</p>';
  }
  function gozlemEylem(S) {
    var bastan = '<button type="button" class="mebi-btn mebi-btn-secondary" data-action="restartExperiment">' + ikon('reset') + '<span>Yeniden başlat</span></button>';
    /* openObservationCard son okuma beklerken giriş kutusuna götürür (app.js). */
    if (sonOkumaGerek(S)) return { ilerleme: { metin: 'Değişim durdu', oran: 0 },
      dugmeler: bastan + '<button type="button" class="mebi-btn mebi-btn-primary" data-action="openObservationCard">' + ikon('temp') + '<span>Son sıcaklığı yaz</span></button>' };
    var o = O().get(S), toplam = O().rows ? O().rows().length : 4, yanit = O().complete(S);
    return {
      ilerleme: { metin: yanit + ' / ' + toplam + ' yanıtlandı', oran: yanit / toplam },
      dugmeler: bastan +
        '<button type="button" id="saveAndProceedButton" class="mebi-btn mebi-btn-primary" data-action="saveObservationAndProceed">' + ikon('save') + '<span>' + (o.record ? 'Kaydet ve karşılaştır' : 'Gözlemimi kaydet') + '</span></button>'
    };
  }
  /* B2 · Karşılaştırma: tahmin ile gözlem yan yana, laboratuvarsız görev alanında. */
  function karsilastirHTML(S) {
    var o = O().get(S);
    return window.MebiMasa.iskelet({
      asama: 'deney',
      nitelik: { gorunum: 'karsilastir' },
      baslik: { ust: '3. Deney · Karşılaştır', baslik: '<span id="observationTitle">Tahminim ve Gözlemim</span>', aciklama: 'İlk tahminin ile kendi gözlem kaydını karşılaştır. “Aynı”, bilimsel olarak doğru demek değildir.', ek: O().pairHTML(S) },
      icerik: '<div id="observationPanel" class="deney-karsilastir masa-form">' + O().comparisonHTML(S) + '</div><p class="observation-message" id="observationMessage" role="alert"></p>',
      eylem: {
        ilerleme: { metin: 'Gözlemin kaydedildi', oran: 1 },
        dugmeler: '<button type="button" class="mebi-btn mebi-btn-secondary" data-action="setObservationTab" data-arg="observe" data-observation-control="back-observe">' + ikon('undo') + '<span>' + (o.keyOpen ? 'Gözlemimi düzelt' : 'Gözlem alanına dön') + '</span></button>' +
          '<button type="button" class="mebi-btn mebi-btn-primary" data-action="toCard"><span>Açıklamaya geç</span> →</button>'
      }
    });
  }

  function eylem(S) {
    var ikincil = '<button type="button" class="mebi-btn mebi-btn-secondary" data-action="changeReactants">' + ikon('undo') + '<span>Tepkenleri değiştir</span></button>';
    if (S.labStep === 'ready') {
      var okuma = ilkOkumaGerek(S), e = E().get(S);
      var pasif = okuma || e.mode !== 'idle' || e.transfer >= 1 || e.safetyOpen;
      return {
        ilerleme: { metin: okuma ? 'Adım 1 / 3 · İlk sıcaklık değerini yaz' : 'Adım 2 / 3 · beheri dök', oran: okuma ? 1 / 3 : 2 / 3 },
        dugmeler: ikincil + '<button type="button" class="mebi-btn mebi-btn-primary" data-action="triggerPour"' + (pasif ? ' disabled' : '') + '>' + ikon('flaskIc') + '<span>Beheri dök</span></button>'
      };
    }
    var p = window.MebiExperiment.liveProgress ? window.MebiExperiment.liveProgress(S) : { label: 'Değişimleri izle', percent: 0 };
    return {
      ilerleme: { metin: S.labStep === 'pouring' ? 'Adım 3 / 3 · aktarılıyor' : 'Adım 3 / 3 · değişimleri izle', oran: Math.max(0, Math.min(1, p.percent / 100)) },
      dugmeler: '<button type="button" class="mebi-btn mebi-btn-secondary" data-action="restartExperiment">' + ikon('reset') + '<span>Yeniden başlat</span></button>'
    };
  }

  /* screenLab'ın yerine Deney ekranını üretir. tezgah: iki boyutlu yedek tezgâh ve ayarlar (app.js). */
  /* Dikey telefon: sahnenin altında Ölçüm ve adım paneli aynı yeri paylaşır. Bekleyen okuma varken
     Ölçüm açık gelir; öteki sekmede bekleyen iş varsa turuncu nokta görünür. */
  function okumaBekliyor(S) { return (S.labStep === 'ready' && ilkOkumaGerek(S)) || (S.labStep === 'observed' && sonOkumaGerek(S)); }
  function sekme(S) {
    if (okumaBekliyor(S)) return 'olcum';
    // Öğrencinin seçtiği sekme yalnız aynı adımda geçerli: yeni adım kendi paneliyle açılır.
    return S.deneySekme && S.deneySekmeAdim === S.labStep ? S.deneySekme : 'panel';
  }
  /* Yatay telefon: sağdaki adım paneli dar bir şerittir, dokununca sahnenin üstüne açılır. Gözlem kaydı
     sırasında (son sıcaklık kaydedildikten sonra) kendiliğinden açık gelir; öğrencinin seçimi yalnız o adımda geçerli. */
  function adimAnahtari(S) { return S.explanationReview ? 'tekrar' : S.labStep; }
  function yanAcik(S) {
    if (S.deneyYan != null && S.deneyYanAdim === adimAnahtari(S)) return S.deneyYan;
    return !S.explanationReview && S.labStep === 'observed' && !sonOkumaGerek(S);
  }
  /* Dikey telefon: Ölçüm ve adım paneli alttan açılan bir sayfadır. Tepkime izlenirken aşağı inik, öteki
     adımlarda yarı açık gelir; bekleyen okuma varsa her zaman açıktır. */
  function sayfaAcik(S) {
    if (!S.explanationReview && okumaBekliyor(S)) return true;
    if (S.deneySayfa != null && S.deneySayfaAdim === adimAnahtari(S)) return S.deneySayfa;
    return !S.explanationReview && !/^(pouring|reacting)$/.test(S.labStep);
  }
  function seritHTML(S, panelAd) {
    var acik = yanAcik(S), bekliyor = S.labStep === 'observed' && !sonOkumaGerek(S) && !acik;
    return '<button type="button" class="deney-yan-serit" data-action="toggleDeneyYan" aria-controls="masaYan" aria-expanded="' + acik + '">' +
      '<span class="deney-yan-serit-ok" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="15" rx="3"/><path d="M15 4.5v15"/><path class="serit-ok" d="m10.5 9.5-2.5 2.5 2.5 2.5"/></svg></span><span class="deney-yan-serit-ad">' + kac(panelAd) + '</span>' +
      (bekliyor ? '<i class="deney-sekme-nokta" aria-label="bekleyen iş"></i>' : '') + '</button>';
  }
  function sekmelerHTML(S, panelAd) {
    var acik = sekme(S), bekliyor = okumaBekliyor(S), kilitli = !S.explanationReview && S.labStep === 'observed' && sonOkumaGerek(S);
    var dugme = function (arg, ad, nokta) {
      return '<button type="button" role="tab" class="deney-sekme" data-action="setDeneySekme" data-arg="' + arg + '" aria-selected="' + (acik === arg) + '" aria-controls="' + (arg === 'olcum' ? 'deneyOlcum' : 'masaYan') + '"' + (arg === 'panel' && kilitli ? ' disabled' : '') + '>' + ad + (nokta ? '<i class="deney-sekme-nokta" aria-label="bekleyen iş"></i>' : '') + '</button>';
    };
    var sayfa = sayfaAcik(S);
    return '<div class="deney-sekme-bandi"><button type="button" class="deney-sayfa-tutamak" data-action="toggleDeneySayfa" aria-expanded="' + sayfa + '" aria-label="' + (sayfa ? 'Ölçüm ve panel sayfasını indir' : 'Ölçüm ve panel sayfasını aç') + '"><span aria-hidden="true"></span></button><div class="deney-sekmeler" role="tablist" aria-label="Ölçüm ve ' + kac(panelAd) + '">' + dugme('olcum', 'Ölçüm', bekliyor && acik !== 'olcum') + dugme('panel', kac(panelAd), false) + '</div></div>';
  }

  /* D · Laboratuvara dönüş: deney yeniden oynatılır, öğrencinin kaydı değişmez. Yan panel tekrarın durumunu
     ve öğrencinin gözlem kaydını gösterir; js/experiment.js updateReviewCard bu paneli (.deney-tekrar) günceller. */
  /* Başlangıç → ara görünüm → son görünüm: tekrar izlenirken sahneden alınan üç kare (js/lab-scene.js kareAl). */
  var KARELER = [['start', 'Başlangıç'], ['mid', 'Ara görünüm'], ['end', 'Son görünüm']];
  function karelerHTML(r) {
    var k = r.kare || {};
    return '<section class="deney-bolum"><h3 class="deney-bolum-baslik">Başlangıç, ara ve son görünüm</h3><div class="deney-kareler">' + KARELER.map(function (x) {
      return '<figure class="deney-kare' + (k[x[0]] ? ' is-dolu' : '') + '" data-kare="' + x[0] + '"><img alt="' + x[1] + '"' + (k[x[0]] ? ' src="' + k[x[0]] + '"' : ' hidden') + '><figcaption>' + x[1] + '</figcaption></figure>';
    }).join('') + '</div></section>';
  }
  function tekrarYanHTML(S) {
    var X = E(), r = S.explanationReview || {}, bitti = r.elapsed >= X.REPLAY_SECONDS;
    var satir = O().answerSummary ? O().answerSummary(S.observation.record, S) : [];
    var sure = function (s) { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); };
    return '<div class="deney-tekrar review-card' + (bitti ? ' is-done' : '') + '">' +
      '<header class="deney-panel-bas"><h2 class="deney-panel-baslik">' + ikon('eye') + '<span data-review-badge-text>' + (bitti ? 'İzleme tamamlandı' : 'Tekrar izleniyor') + '</span></h2><span class="deney-panel-not" data-review-elapsed aria-label="Geçen süre">' + sure(r.elapsed) + '</span></header>' +
      '<div class="deney-tekrar-ilerleme"><div class="deney-tekrar-cubuk" aria-hidden="true"><i data-review-bar style="width:' + Math.min(100, (r.elapsed || 0) / X.REPLAY_SECONDS * 100).toFixed(1) + '%"></i></div><p class="deney-durum" id="explanationReplayStatus" role="status">' + (bitti ? 'Tekrar tamamlandı' : 'Maddeler karıştırılıyor…') + '</p></div>' + karelerHTML(r) +
      (satir.length ? '<section class="deney-bolum"><h3 class="deney-bolum-baslik">Gözlem kaydım</h3><ul class="deney-belirtiler">' + satir.map(function (s) {
        return '<li class="deney-belirti' + (/^(yes|up|down)$/.test(s.value) ? ' is-bekleniyor' : '') + '"><span class="deney-belirti-ikon review-glyph" data-v="' + kac(s.value) + '" aria-hidden="true">' + s.glyph + '</span><span class="deney-belirti-ad">' + kac(s.short) + '</span><span class="deney-belirti-tahmin">' + kac(s.brief) + '</span></li>';
      }).join('') + '</ul></section>' : '') +
      '<section class="deney-bolum"><p class="deney-kutu"><b>Neye bak?</b> Üç görünümü karşılaştır: karıştırma sırasında oluşup sonra kaybolan bir katı var mı? Kaydınla karşılaştır.</p></section></div>';
  }
  function tekrarHTML(S, tezgah) {
    var r = S.explanationReview, X = E(), bitti = r.elapsed >= X.REPLAY_SECONDS, gozlemden = r.from === 'observation';
    return window.MebiMasa.iskelet({
      asama: 'deney',
      nitelik: { gorunum: 'tekrar', sekme: S.deneySekme === 'olcum' ? 'olcum' : 'panel', 'yan-durum': yanAcik(S) ? 'acik' : 'kapali', sayfa: sayfaAcik(S) ? 'acik' : 'kapali' },
      ara: sekmelerHTML(S, 'Tekrar izleme') + seritHTML(S, 'Tekrar izleme'),
      sahne: true,
      sol: '<div class="lab-experiment-heading" id="deneyOlcum">' + X.cardHTML(X.replayState(S, 0)) + '</div>',
      icerik: maddeKartiHTML(S) + tezgah,
      yan: { ad: 'Tekrar izleme', kalici: true, html: tekrarYanHTML(S) },
      eylem: {
        ilerleme: { metin: gozlemden ? 'Gözlem kaydın değişmez.' : 'Açıklaman kaydedilmedi; dönünce kaldığın yerden sürer.' },
        dugmeler: '<button type="button" class="mebi-btn mebi-btn-secondary" data-action="toggleExplanationReplay" data-review-pause aria-pressed="' + (r.paused ? 'true' : 'false') + '"' + (bitti ? ' disabled' : '') + '><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg><span>' + (r.paused ? 'Devam et' : 'Duraklat') + '</span></button>' +
          '<button type="button" class="mebi-btn mebi-btn-secondary" data-action="restartExplanationReplay">' + ikon('reset') + '<span>Baştan izle</span></button>' +
          '<button type="button" class="mebi-btn mebi-btn-primary" data-action="closeExplanationExperiment">← <span>' + (gozlemden ? 'Karşılaştırmaya dön' : 'Açıklamaya dön') + '</span></button>'
      }
    });
  }

  function ekranHTML(S, tezgah) {
    if (S.explanationReview) return tekrarHTML(S, tezgah);
    if (karsilastiriyor(S)) return karsilastirHTML(S);
    var gozlem = S.labStep === 'observed';
    var panelAd = S.labStep === 'ready' ? 'Aktarıma hazır' : gozlem ? 'Gözlem alanı' : 'Tepkime sürüyor';
    return window.MebiMasa.iskelet({
      asama: 'deney',
      nitelik: { sekme: sekme(S), 'son-okuma': gozlem && sonOkumaGerek(S) ? 'true' : null, 'yan-durum': yanAcik(S) ? 'acik' : 'kapali', sayfa: sayfaAcik(S) ? 'acik' : 'kapali',
        /* Gözlem adımında son sıcaklık kaydedildi: ölçüm işi bitti (masaüstünde Ölçüm alanı raya iner, gözlem paneli genişler). */
        'olcum-bitti': S.labStep === 'observed' && !S.explanationReview && !!E().reading(S).final ? 'true' : null },
      ara: sekmelerHTML(S, panelAd) + seritHTML(S, gozlem ? panelAd : S.labStep === 'ready' ? 'Neye bakacaksın?' : 'Neye bakıyorsun?'),
      sahne: true,
      sol: '<div class="lab-experiment-heading" id="deneyOlcum">' + E().cardHTML(S) + '</div>',
      icerik: maddeKartiHTML(S) + tezgah,
      yan: { ad: panelAd, kalici: true, html: gozlem ? gozlemHTML(S) : yanHTML(S) },
      eylem: gozlem ? gozlemEylem(S) : eylem(S)
    });
  }

  /* Masaüstünde gözlem sırasında genişletilen Ölçüm alanı, başka yere dokununca ya da Esc ile daralır. */
  function olcumDaralt(e) {
    var T = window.TepkimeArenasi;
    if (!T || !T.state.olcumAcik || document.documentElement.getAttribute('data-ekran') !== 'masa') return;
    if (e.type === 'keydown' ? e.key !== 'Escape' : !!(e.target.closest && e.target.closest('.masa-sol'))) return;
    T.dispatch('toggleOlcumAlani');
  }
  document.addEventListener('pointerdown', olcumDaralt, true);
  document.addEventListener('keydown', olcumDaralt);

  window.MebiDeney = { kapsar: kapsar, ekranHTML: ekranHTML, karsilastiriyor: karsilastiriyor, yanAcik: yanAcik, sayfaAcik: sayfaAcik, adimAnahtari: adimAnahtari };
})(window);
