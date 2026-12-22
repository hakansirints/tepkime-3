/* Dikey telefon, sıcaklık yazarken: klavyenin üstünde yalnız beherler ve sıcaklık kutusu kalır (html[data-klavye]). */
(function () {
  var html = document.documentElement, V = window.visualViewport, enBoy = 0, enEn = 0, sira = 0, ongoru = 0, klBoy = 0;
  function bak() {
    var a = document.activeElement, yaziyor = !!(a && a.matches && a.matches('#app [data-temp-input]')), tam = Math.max(html.clientHeight, innerHeight);
    if (innerWidth !== enEn) { enEn = innerWidth; enBoy = klBoy = 0; } enBoy = Math.max(enBoy, tam);
    var ust = V ? Math.max(0, V.offsetTop) : 0, boy = V ? Math.min(V.height, tam) : tam, var_ = boy < enBoy - 120, tel = html.dataset.ekran === 'dikey' ? 150 : html.dataset.ekran === 'yatay' ? 90 : 0;
    if (yaziyor && var_) { klBoy = enBoy - boy; ongoru = 0; }
    // Kutuya dokununca klavye gelmeden yer açılır: Safari kutuyu zaten görünür bulur, sayfayı kaydırmaz.
    else if (yaziyor && Date.now() < ongoru) { boy = enBoy - (klBoy || enBoy * .46); var_ = true; }
    // Safari sabit katmanı sayfanın alt sınırında keser: kart o sınırı aşmaz.
    boy = Math.min(boy, Math.max(html.clientHeight, 1) - ust);
    var acik = yaziyor && var_ && tel && boy > tel, once = html.dataset.klavye === 'acik';
    if (acik) { html.style.setProperty('--kl-ust', Math.round(ust) + 'px'); html.style.setProperty('--kl-boy', Math.round(boy) + 'px'); html.dataset.klavye = 'acik'; }
    else if (once) delete html.dataset.klavye;
    if (window.LabScene && window.LabScene.kadrajYenile) window.LabScene.kadrajYenile();
  }
  // Klavye kayarak açılıp kapanır, bazı telefonlar son ölçüyü geç bildirir: bir süre daha bakılır.
  function izle() { bak(); clearInterval(sira); var n = 0; sira = setInterval(function () { bak(); if (++n > 9) clearInterval(sira); }, 120); }
  if (V) { V.addEventListener('resize', izle); V.addEventListener('scroll', bak); }
  addEventListener('resize', izle);
  document.addEventListener('focusin', function (e) { if (matchMedia('(pointer: coarse)').matches && e.target.matches && e.target.matches('#app [data-temp-input]')) { ongoru = Date.now() + 900; bak(); } }, true);
  ['focusin', 'focusout', 'submit'].forEach(function (o) { document.addEventListener(o, function () { setTimeout(izle, 0); }, true); });
})();
