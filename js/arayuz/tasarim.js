/* Her aşamanın üstündeki "sıradaki iş" bandı (MebiMasa.iskelet'i sarar), kısa düğme yazıları ve ölçülen gerekçe kutuları. */
(function () {
  'use strict';
  var html = document.documentElement; 
  function q(k, s) { return k.querySelector(s); }
  function hepsi(k, s) { return Array.prototype.slice.call(k.querySelectorAll(s)); }
  function yaziVar(e) { return !!e && (e.value != null ? e.value : e.textContent).trim().length > 2; }

  /* kok: çizilecek parça ya da ekrandaki .masa. Dönen: { adim: [[iş, yer]], simdi } */
  function yol(asama, gorunum, kok) {
    var S = window.TepkimeArenasi && window.TepkimeArenasi.state; if (!S || gorunum === 'inceleme' || gorunum === 'tanecik' || gorunum === 'tekrar') return null;
    if (asama === 'sec') return { simdi: (S.selectedSlot1 ? 1 : 0) + (S.selectedSlot2 ? 1 : 0), adim: [['1. maddeyi seç', '1. behere konur'], ['2. maddeyi seç', '1. behere aktarılacak'], ['Seçimini kontrol et', 'sonra Tahmin aşamasına geç']] };
    if (asama === 'tahmin') {
      var satir = hepsi(kok, '.ts-satir'), secili = satir.filter(function (r) { return q(r, '[aria-pressed="true"]'); }).length, yazili = satir.filter(function (r) { return yaziVar(q(r, 'textarea')); }).length;
      return { simdi: secili < satir.length ? 0 : yazili < satir.length ? 1 : 2, adim: [['Tahminini seç', 'dört belirti için'], ['Kısa gerekçeni yaz', 'neden böyle düşündün?'], ['Kaydet', 'sonra Deney aşamasına geç']] };
    }
    if (asama === 'deney') {
      var r = window.MebiExperiment.reading(S), n = gorunum === 'karsilastir' ? 5 : S.labStep === 'ready' ? (r.initial ? 1 : 0) : S.labStep !== 'observed' ? 2 : r.final ? 4 : 3;
      return { simdi: n, adim: [['İlk sıcaklığı yaz', 'Ölçüm alanında'], ['Beheri dök', 'alttaki düğmeyle'], ['Değişimi izle', 'laboratuvarda'], ['Son sıcaklığı yaz', 'Ölçüm alanında'], ['Gözlemini kaydet', 'Gözlem alanında'], document.documentElement.dataset.ekran === 'dikey' ? ['Karşılaştır', 'tahmininle'] : ['Tahmininle karşılaştır', 'sonra Açıkla aşamasına geç']] };
    }
    if (asama === 'acikla') {
      var yazi = yaziVar(q(kok, '#explanationEditor'));
      if (q(kok, '.nrx-layout')) { var k = q(kok, '.nr-decision input[checked], .nr-decision input:checked'); return { simdi: !k ? 0 : !yazi ? 1 : 2, adim: [['Kararını seç', 'yeni madde oluştu mu?'], ['Kararını açıkla', 'nasıl ulaştın?'], ['Kaydet', 'alttaki düğmeyle']] }; }
      var t = hepsi(kok, '.exp-particle'), ok = [q(kok, '.explanation-change-option.is-selected'), q(kok, '.exp-pick.is-on') || !q(kok, '.exp-pick'), t.every(function (e) { return q(e, '.is-on'); }), yazi], i = 0;
      while (i < 4 && ok[i]) i++;
      return { simdi: i, adim: [['Değişim türünü seç', 'kimyasal mı, fiziksel mi?'], ['Kanıtını seç', 'gözlem kaydından'], ['Tanecikleri işaretle', 'değişti ya da değişmedi'], ['Gerekçeni yaz', 'kanıtı sonuca bağla'], ['Kaydet', 'dönütünü gör']] };
    }
    if (asama === 'model') {
      if (q(kok, '.nr-card, .nrt-work, .nrt-net')) { var g = hepsi(kok, '.nr-radio-group'), kac = g.filter(function (f) { return q(f, 'input[checked], input:checked'); }).length, y = yaziVar(q(kok, '#nrReason')); return { simdi: kac < g.length || !g.length ? 0 : !y ? 1 : 2, adim: [['Önce ve sonrayı karşılaştır', 'tanecikleri say, kararını seç'], ['Gerekçeni yaz', 'gözleminle ilişkilendir'], ['Sonucunu kaydet', 'alttaki düğmeyle']] }; }
      if (q(kok, '.eqa')) { var chip = hepsi(kok, '.equation-source-chip'), used = chip.filter(function (c) { return c.classList.contains('is-used'); }).length, denk = q(kok, '.eqa-pill') && !q(kok, '.eqa-pill.is-unequal') && !q(kok, '.is-reaction.is-pending'); return { simdi: used < chip.length ? 0 : !denk ? 1 : 2, adim: [['Türleri ekle', 'üstteki listeden denkleme'], ['Katsayıları ayarla', 'atom sayısı ve yük eşitlensin'], ['Kaydet', 'denklemin günlüğüne eklenir']] }; }
      var zone = hepsi(kok, '.mra-chip-wrap'), kaynak = hepsi(kok, '.mra-src-items > :not(.mra-src-plus)').length, bos = hepsi(kok, '.mra-zone .mra-subs').some(function (e) { return !q(e, '.is-on'); });
      var elde = q(kok, '.mra.is-armed, .mra-chip.is-selected'), yerlesik = hepsi(kok, '.mra-zone .mra-chip-wrap').length;
      return { simdi: yerlesik < kaynak ? (elde ? 1 : 0) : bos ? 2 : 3, adim: [['Bir tanecik seç', 'Tanecikler listesinden'], ['Kutusuna yerleştir', 'süreçteki rolüne göre'], ['Ayrıntısını işaretle', 'tükendi, arttı, katı, gaz…'], ['Kaydet', 'sonra denklemi kur']] };
    }
    return null;
  }
  function yolHTML(y) {
    return '<ol class="yol" data-toplam="' + y.adim.length + '" aria-label="Bu aşamadaki adımlar">' + y.adim.map(function (a, i) {
      var d = i < y.simdi ? 'bitti' : i === y.simdi ? 'simdi' : 'sonra';
      return '<li data-durum="' + d + '"' + (d === 'simdi' ? ' aria-current="step"' : '') + '><i aria-hidden="true">' + (d === 'bitti' ? '✓' : i + 1) + '</i><span><b>' + a[0] + '</b><small>' + a[1] + '</small></span></li>';
    }).join('') + '</ol>';
  }
  var asil = window.MebiMasa.iskelet;
  window.MebiMasa.iskelet = function (p) {
    if (p.asama === 'deney' && p.eylem && p.eylem.ilerleme) p.eylem.ilerleme.metin = p.eylem.ilerleme.metin.replace(/^Adım \d \/ \d · (.)/, function (_, c) { return c.toLocaleUpperCase('tr'); });
    var h = asil(p).replace('1. Gözlem kaydım', 'Gözlem kaydım').replace('<div class="ts-tablo">', '<p class="ts-yonerge">Her belirti için bir karar seç ve kısa gerekçeni yaz.</p><div class="ts-tablo">'), y = null, t = document.createElement('template');
    try { t.innerHTML = h; y = yol(p.asama, (p.nitelik || {}).gorunum, t.content); } catch (e) { console.error(e); }
    return h.replace(/^(<div class="masa"[^>]*)>/, function (_, a) { return a + (y ? ' data-yol="true"' : '') + '>' + (y ? yolHTML(y) : ''); });
  };
  function tazele() {
    var m = document.querySelector('#app .masa'), o = m && m.querySelector(':scope > .yol'); if (!o || m.hasAttribute('data-kart')) return;
    try { var y = yol(m.dataset.asama, m.dataset.gorunum, m), yeni = y && yolHTML(y); if (yeni && yeni !== o.outerHTML) o.outerHTML = yeni; } catch (e) { console.error(e); }
  }
  ['click', 'input', 'change', 'pointerup'].forEach(function (a) { document.addEventListener(a, function () { setTimeout(tazele, 30); }); });
})();

/* Seçimin kartı alttaki düğme çubuğunun üstünde biter: çubuğun gerçek yüksekliği --eylem-h'ye yazılır. */
(function () {
  var son = null, ro = new ResizeObserver(yaz);
  function yaz() { var e = document.querySelector('#app .masa-eylem'); if (e !== son) { if (son) ro.unobserve(son); son = e; if (e) ro.observe(e); } if (e) document.documentElement.style.setProperty('--eylem-h', e.offsetHeight + 'px'); }
  function kur() { var a = document.getElementById('app'); if (a) new MutationObserver(yaz).observe(a, { childList: true, subtree: true }); yaz(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', kur); else kur();
})();
/* Dikey telefon: geri düğmesi ok simgesi, uzun ana düğme kısa yazı. Asıl yazı düğmede durur (ekran okuyucu onu okur); kısası CSS ile gösterilir. */
(function () {
  var KISA = { 'Tanecik Modelini Kaydet ve Denklemi Kur': 'Kaydet ve Denklemi Kur →', 'Denklemi Laboratuvar Günlüğüne Kaydet': 'Denklemi Kaydet', 'Modelimi ve sonucumu kaydet': 'Sonucumu Kaydet', 'Net değişimi incele': 'Net değişim', 'Model Aşamasına Geç': 'Modele Geç →', 'Gözlemlerin Nedenleri': 'Nedenleri Gör', 'Kaydet ve Gerekçeleri Gör': 'Kaydet ve Gör', 'Kaydet ve Dönütü Gör': 'Kaydet ve Dönütü Gör', 'Yeni Bir Deney Yap': 'Yeni Deney', 'Tepkenleri değiştir': '', 'Yeniden başlat': '' };
  var ANAHTAR = {}; Object.keys(KISA).forEach(function (x) { ANAHTAR[x.replace(/\s/g, '').toLocaleLowerCase('tr')] = KISA[x]; });
  function ata(b, ad, v) { if (b.getAttribute(ad) !== v) b.setAttribute(ad, v); }
  function yaz() {
    document.querySelectorAll('.masa-eylem-dugmeler > .mebi-btn, .acikla-kart-alt .mebi-btn').forEach(function (b) {
      var t = (b.querySelector('.nr-button-full') || b).textContent.replace(/\s+/g, ' ').trim(), s = t.replace(/^←\s*|\s*→$/g, ''), kk = ANAHTAR[s.replace(/\s/g, '').toLocaleLowerCase('tr')];
      if (!b.classList.contains('mebi-btn-primary') && t.charAt(0) === '←') { ata(b, 'data-kisa', '←'); ata(b, 'data-geri', ''); ata(b, 'title', s); }
      else if (kk === '') { b.removeAttribute('data-kisa'); ata(b, 'data-simge', ''); ata(b, 'title', s); }
      else if (kk) ata(b, 'data-kisa', kk);
      else if (b.hasAttribute('data-kisa')) { b.removeAttribute('data-kisa'); b.removeAttribute('data-geri'); }
    });
  }
  function kur() { new MutationObserver(yaz).observe(document.body, { childList: true, subtree: true, characterData: true }); yaz(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', kur); else kur();
})();
/* Tahmin gerekçe kutusu: boyu yazıya, boşken yönergeye göre ölçülür. field-sizing her telefonda yok ve yönergeyi kesiyordu. */
(function () {
  var ayna, sira = 0;
  function olc() {
    sira = 0;
    var k = document.querySelectorAll('.ts-yazi, .observation-textarea'); if (!k.length) return;
    if (!ayna) { ayna = document.createElement('textarea'); ayna.tabIndex = -1; ayna.rows = 1; ayna.setAttribute('aria-hidden', 'true'); ayna.id = 'tsAyna'; document.body.appendChild(ayna); }
    k.forEach(function (t) {
      var c = getComputedStyle(t), s = 'position:fixed!important;left:-9999px!important;top:0!important;visibility:hidden!important;overflow:hidden!important;height:0!important;min-height:0!important;border:0!important;resize:none!important;box-sizing:border-box!important;width:' + t.clientWidth + 'px!important;padding:' + c.padding + '!important;';
      ['font-family', 'font-size', 'font-weight', 'line-height', 'letter-spacing'].forEach(function (a) { s += a + ':' + c.getPropertyValue(a) + '!important;'; });
      ayna.style.cssText = s; ayna.value = t.value || t.placeholder;
      if (!t.value) { var y = getComputedStyle(t, '::placeholder'); ayna.style.setProperty('font-size', y.fontSize, 'important'); ayna.style.setProperty('letter-spacing', y.letterSpacing, 'important'); }
      var h = Math.ceil(ayna.scrollHeight + (parseFloat(c.borderBottomWidth) || 0) + (parseFloat(c.borderTopWidth) || 0)) + 1 + 'px';
      if (t.style.getPropertyValue('--kutu') !== h) t.style.setProperty('--kutu', h);
    });
  }
  function iste() { if (!sira) sira = requestAnimationFrame(olc); }
  function kur() { new MutationObserver(iste).observe(document.body, { childList: true, subtree: true }); document.addEventListener('input', iste, true); addEventListener('resize', iste); if (document.fonts) { document.fonts.ready.then(iste); if (document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', iste); } iste(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', kur); else kur();
})();
/* Yatay telefon: Ölçüm alanı laboratuvarın üstüne açılınca madde kartı panelin yanına kayar (--sol-ort: örtülen genişlik). */
(function () {
  var ro = new ResizeObserver(yaz), izlenen = [];
  function yaz() {
    var s = document.querySelector('#app .masa[data-asama="deney"] .masa-sahne'), p = document.querySelector('#app .masa[data-asama="deney"] > .masa-sol');
    if (s !== izlenen[0] || p !== izlenen[1]) { izlenen.forEach(function (n) { if (n) ro.unobserve(n); }); izlenen = [s, p]; izlenen.forEach(function (n) { if (n) ro.observe(n); }); }
    if (!s || !p) return;
    var a = s.getBoundingClientRect(), b = p.getBoundingClientRect(), v = document.documentElement.dataset.ekran === 'yatay' && b.width ? Math.max(0, Math.round(b.right - a.left)) : 0;
    if (s.style.getPropertyValue('--sol-ort') !== v + 'px') s.style.setProperty('--sol-ort', v + 'px');
  }
  function kur() { new MutationObserver(yaz).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-sekme', 'data-sayfa', 'data-sol', 'class'] }); addEventListener('resize', yaz); document.addEventListener('transitionend', yaz); yaz(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', kur); else kur();
})();
/* Yatay telefon: adım bandı üst çubuğa toplanır. Çubukta "1/3 · sıradaki iş ⌄" durur; dokununca bütün adımlar sayfanın üstüne açılır. */
(function () {
  var html = document.documentElement, dugme = null, sira = 0;
  function acik(v) { if (v) html.setAttribute('data-yol-acik', ''); else html.removeAttribute('data-yol-acik'); if (dugme) dugme.setAttribute('aria-expanded', String(!!v)); }
  function yaz() {
    sira = 0;
    var app = document.getElementById('app'), yol = app && app.querySelector('.masa > .yol'), serit = app && app.querySelector('.mebi-header-recall .mebi-strip-steps');
    if (html.dataset.ekran !== 'yatay' || !yol || !serit) { if (dugme && dugme.parentNode) dugme.remove(); acik(false); return; }
    if (!dugme) {
      dugme = document.createElement('button'); dugme.type = 'button'; dugme.className = 'yol-ac'; dugme.setAttribute('aria-expanded', 'false');
      dugme.addEventListener('click', function (e) { e.stopPropagation(); acik(!html.hasAttribute('data-yol-acik')); });
    }
    if (dugme.parentNode !== app) app.appendChild(dugme);
    var li = yol.querySelector('[data-durum="simdi"]') || yol.lastElementChild, no = Array.prototype.indexOf.call(yol.children, li) + 1, is = li.querySelector('b').textContent, yer = li.querySelector('small').textContent;
    var ic = '<em>' + no + '/' + yol.children.length + '</em><span><b>' + is + '</b><small>' + yer + '</small></span><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
    if (dugme.dataset.ic !== ic) { dugme.dataset.ic = ic; dugme.innerHTML = ic; dugme.setAttribute('aria-label', 'Adım ' + no + ' / ' + yol.children.length + ': ' + is + ', ' + yer + '. Bütün adımları göster'); }
    var son = serit.lastElementChild.getBoundingClientRect(), menu = app.querySelector('.mebi-header-recall .mebi-strip-more').getBoundingClientRect();
    if (son.width) { dugme.style.left = Math.round(son.right + 10) + 'px'; dugme.style.maxWidth = Math.round(menu.left - son.right - 20) + 'px'; html.style.setProperty('--yol-sol', Math.round(son.right + 10) + 'px'); }
  }
  function iste() { if (!sira) sira = requestAnimationFrame(yaz); }
  document.addEventListener('pointerdown', function (e) { if (html.hasAttribute('data-yol-acik') && !e.target.closest('.yol-ac, .yol')) acik(false); }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && html.hasAttribute('data-yol-acik')) { acik(false); if (dugme) dugme.focus(); } });
  // Sayfa yeniden çizilince düğme de silinir: aynı karede geri konur, yoksa yazı titrer.
  function degisti() { if (dugme && !dugme.isConnected) yaz(); else iste(); }
  function kur() { new MutationObserver(degisti).observe(document.getElementById('app'), { childList: true, subtree: true }); new MutationObserver(iste).observe(html, { attributes: true, attributeFilter: ['data-ekran'] }); addEventListener('resize', iste); if (document.fonts) document.fonts.ready.then(iste); yaz(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', kur); else kur();
})();