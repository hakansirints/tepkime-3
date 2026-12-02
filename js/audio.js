/**
 * MEBİ Web Audio API Ses Efektleri Motoru (audio.js)
 * Sıfır harici dosya/ağ bağımlılığı; tarayıcı tabanlı dinamik ses sentezleyici.
 */

(function(window) {
  'use strict';

  var audioCtx = null;
  var isAudioEnabled = true;

  // Ses tercihini localStorage'dan oku
  try {
    var savedSound = localStorage.getItem('mebi-sound-enabled');
    if (savedSound !== null) {
      isAudioEnabled = (savedSound === 'true');
    }
  } catch (e) {
    isAudioEnabled = true;
  }

  function getAudioContext() {
    if (!audioCtx) {
      var AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      if (AudioCtxClass) {
        audioCtx = new AudioCtxClass();
      }
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  }

  /**
   * 1. Buton Hover Sesi (Mikro Gamified Blip: 520Hz -> 720Hz, 45ms)
   */
  function playHoverSound() {
    if (!isAudioEnabled) return;
    var ctx = getAudioContext();
    if (!ctx) return;

    try {
      var now = ctx.currentTime;
      var osc = ctx.createOscillator();
      var gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(720, now + 0.04);

      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.045);
    } catch (e) {}
  }

  /**
   * 2. Buton Tıklama Sesi (3D Katı Basılma Pop/Woodblock Efekti: 75ms)
   */
  function playClickSound() {
    if (!isAudioEnabled) return;
    var ctx = getAudioContext();
    if (!ctx) return;

    try {
      var now = ctx.currentTime;

      // Gövde dalgası (Düşen üçgen dalga)
      var osc1 = ctx.createOscillator();
      var gain1 = ctx.createGain();
      osc1.type = 'triangle';
      osc1.frequency.setValueAtTime(320, now);
      osc1.frequency.exponentialRampToValueAtTime(110, now + 0.07);

      gain1.gain.setValueAtTime(0.12, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.075);

      // Tok klik çıtırtısı
      var osc2 = ctx.createOscillator();
      var gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(640, now);
      osc2.frequency.exponentialRampToValueAtTime(220, now + 0.035);

      gain2.gain.setValueAtTime(0.08, now);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.04);

      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now);
      osc2.stop(now + 0.04);
    } catch (e) {}
  }

  /**
   * 4. Kimyasal Reaksiyon / Köpürme Sesi (Gaz ve Cızırtı: ~1.2s)
   */
  function playFizzSound() {
    if (!isAudioEnabled) return;
    var ctx = getAudioContext();
    if (!ctx) return;

    try {
      var now = ctx.currentTime;
      var bufferSize = ctx.sampleRate * 1.2;
      var buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      var output = buffer.getChannelData(0);
      for (var i = 0; i < bufferSize; i++) {
        output[i] = (Math.random() * 2 - 1) * 0.15;
      }

      var whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = buffer;

      var filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1200, now);
      filter.frequency.linearRampToValueAtTime(2400, now + 0.6);
      filter.frequency.linearRampToValueAtTime(1400, now + 1.2);
      filter.Q.setValueAtTime(3.0, now);

      var gain = ctx.createGain();
      gain.gain.setValueAtTime(0.02, now);
      gain.gain.linearRampToValueAtTime(0.1, now + 0.3);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

      whiteNoise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      whiteNoise.start(now);
      whiteNoise.stop(now + 1.2);
    } catch (e) {}
  }

  /**
   * 5. Başarı / Yeni Tepkime Keşif Fanfarı (3 Tonlu Arpej: C5, E5, G5)
   */
  function playSuccessSound() {
    if (!isAudioEnabled) return;
    var ctx = getAudioContext();
    if (!ctx) return;

    try {
      var now = ctx.currentTime;
      var notes = [523.25, 659.25, 783.99]; // C5, E5, G5
      notes.forEach(function(freq, index) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        var startAt = now + index * 0.11;

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, startAt);

        gain.gain.setValueAtTime(0.12, startAt);
        gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.35);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startAt);
        osc.stop(startAt + 0.35);
      });
    } catch (e) {}
  }

  /* ---------- Sürekli laboratuvar sesleri (tuy laboratuvarından uyarlandı) ----------
     Döküm ve gaz sesleri her karede çağrılan bir değerle sürülür. Değer gelmeyi keserse
     (sahne durdu, sekme gizlendi, ekran değişti) bekçi zamanlayıcı sesi kendisi söndürür. */
  var master = null, noiseBuf = null, loops = {};

  function labBus() {
    var ctx = getAudioContext();
    if (!ctx) return null;
    if (!master) {
      master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
      var len = ctx.sampleRate * 2;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    return ctx;
  }
  function noiseSource(ctx) { var s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; return s; }
  function blip(ctx, dest, f0, rise, dur, vol, when) {
    var o = ctx.createOscillator(), g = ctx.createGain(), t0 = when;
    o.type = 'sine';
    o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f0 * rise, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.008, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest); o.start(t0); o.stop(t0 + dur + 0.02);
  }

  function stopLoop(name, fade) {
    var l = loops[name];
    if (!l) return;
    delete loops[name];
    clearInterval(l.timer);
    var t = fade == null ? 0.35 : fade;
    try { l.out.gain.setTargetAtTime(0, audioCtx.currentTime, t / 3); } catch (e) {}
    setTimeout(function() { l.sources.forEach(function(s) { try { s.stop(); } catch (e) {} }); try { l.out.disconnect(); } catch (e) {} }, t * 1000 + 200);
  }
  function stopAllLoops() { Object.keys(loops).forEach(function(k) { stopLoop(k, 0.1); }); }

  /* Döküm: sıçrama hışırtısı + kabın hava boşluğu rezonansı (kap doldukça incelir) +
     düşük gürgürtü + akışın sürüklediği küçük kabarcıkların "plop" sesleri. */
  function startPourLoop(ctx) {
    var out = ctx.createGain(); out.gain.value = 0; out.connect(master);
    var src = noiseSource(ctx), hp = ctx.createBiquadFilter(), splash = ctx.createBiquadFilter(), res = ctx.createBiquadFilter(), mod = ctx.createGain();
    hp.type = 'highpass'; hp.frequency.value = 420;
    splash.type = 'bandpass'; splash.frequency.value = 3200; splash.Q.value = 0.55;
    res.type = 'peaking'; res.frequency.value = 620; res.Q.value = 3.2; res.gain.value = 11;
    mod.gain.value = 0.7;
    src.connect(hp); hp.connect(splash); splash.connect(res); res.connect(mod); mod.connect(out);
    var src2 = noiseSource(ctx), lp = ctx.createBiquadFilter(), low = ctx.createGain();
    lp.type = 'lowpass'; lp.frequency.value = 240; low.gain.value = 0.55;
    src2.connect(lp); lp.connect(low); low.connect(out);
    src.start(); src2.start();
    var l = { out: out, res: res, fill: 0, seen: performance.now(), sources: [src, src2] };
    l.timer = setInterval(function() {
      if (performance.now() - l.seen > 250) { stopLoop('pour'); return; }
      var now = ctx.currentTime;
      mod.gain.setTargetAtTime(0.45 + Math.random() * 0.55, now, 0.03);
      low.gain.setTargetAtTime(0.35 + Math.random() * 0.4, now, 0.06);
      var n = Math.random() < 0.7 ? 1 : 2;
      for (var i = 0; i < n; i++) {
        blip(ctx, out, (380 + Math.random() * 900) * (1 + l.fill * 0.8), 1.5 + Math.random() * 0.6,
          0.025 + Math.random() * 0.05, 0.05 + Math.random() * 0.09, now + Math.random() * 0.03);
      }
    }, 38);
    return l;
  }

  /** Her karede: flow (aktarım/sn, 0 = akış yok), fill (hedef beherin doluluğu 0..1). */
  function pourFlow(flow, fill) {
    if (!isAudioEnabled || document.hidden || !(flow > 0)) {
      if (loops.pour && !(flow > 0)) loops.pour.seen = Math.min(loops.pour.seen, performance.now() - 200);
      return;
    }
    var ctx = labBus();
    if (!ctx) return;
    var l = loops.pour || (loops.pour = startPourLoop(ctx));
    l.seen = performance.now();
    var k = Math.max(0, Math.min(1, fill || 0));
    l.fill = k;
    l.res.frequency.setTargetAtTime(620 + k * 1300, ctx.currentTime, 0.25);
    l.out.gain.setTargetAtTime(Math.max(0.12, Math.min(0.42, 0.12 + flow * 0.6)), ctx.currentTime, 0.15);
  }

  /* Gaz çıkışı: yükselen kabarcıkların "blup" sesleri (küçük kabarcık tiz, büyük kabarcık pes)
     ve yüzeyde patlayanların çok kısık köpük hışırtısı. */
  function startFizzLoop(ctx) {
    var out = ctx.createGain(); out.gain.value = 0; out.connect(master);
    var src = noiseSource(ctx), hp = ctx.createBiquadFilter(), crackle = ctx.createGain(), blub = ctx.createBiquadFilter();
    hp.type = 'highpass'; hp.frequency.value = 3800; crackle.gain.value = 0.18;
    blub.type = 'lowpass'; blub.frequency.value = 1600; blub.connect(out);
    src.connect(hp); hp.connect(crackle); crackle.connect(out); src.start();
    var l = { out: out, seen: performance.now(), sources: [src] };
    l.timer = setInterval(function() {
      if (performance.now() - l.seen > 400) { stopLoop('fizz', 0.6); return; }
      var now = ctx.currentTime;
      crackle.gain.setTargetAtTime(0.08 + Math.random() * 0.22, now, 0.02);
      var n = Math.random() < 0.55 ? 1 : (Math.random() < 0.6 ? 2 : 0);
      for (var i = 0; i < n; i++) {
        var big = Math.random() < 0.3;
        blip(ctx, blub, big ? 150 + Math.random() * 130 : 300 + Math.random() * 380, 1.6 + Math.random() * 0.5,
          big ? 0.09 + Math.random() * 0.06 : 0.045 + Math.random() * 0.05, (big ? 0.5 : 0.32) * (0.6 + Math.random() * 0.4), now + Math.random() * 0.05);
      }
    }, 55);
    return l;
  }

  /** Her karede: gazın şiddeti 0..1 (0 = gaz yok). */
  function gasLevel(level) {
    if (!isAudioEnabled || document.hidden || !(level > 0.01)) return;
    var ctx = labBus();
    if (!ctx) return;
    var l = loops.fizz || (loops.fizz = startFizzLoop(ctx));
    l.seen = performance.now();
    l.out.gain.setTargetAtTime(0.06 + 0.22 * Math.min(1, level), ctx.currentTime, 0.3);
  }

  /** Beherin ağzı diğer beherin kenarına değdiğinde ince cam sesi. */
  function playGlassSound() {
    if (!isAudioEnabled) return;
    var ctx = labBus();
    if (!ctx) return;
    try {
      [[2637, 0.5, 0.06, 0], [3951, 0.35, 0.03, 0.01]].forEach(function(n) {
        var o = ctx.createOscillator(), g = ctx.createGain(), t0 = ctx.currentTime + n[3];
        o.type = 'sine'; o.frequency.value = n[0];
        g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(n[2], t0 + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t0 + n[1]);
        o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + n[1] + 0.05);
      });
    } catch (e) {}
  }

  /** Çökelti oluştu: yumuşak, çan benzeri, inen iki nota (uyarı gibi değil). */
  function playPrecipitateSound() {
    if (!isAudioEnabled) return;
    var ctx = labBus();
    if (!ctx) return;
    try {
      [[523.25, 0, 0.07, 1.4], [392.0, 0.16, 0.055, 1.7]].forEach(function(n) {
        var o = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), g2 = ctx.createGain(), lp = ctx.createBiquadFilter();
        var t0 = ctx.currentTime + n[1];
        o.type = o2.type = 'sine'; o.frequency.value = n[0]; o2.frequency.value = n[0] * 2.01; g2.gain.value = 0.18;
        lp.type = 'lowpass'; lp.frequency.value = 2400;
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(n[2], t0 + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t0 + n[3]);
        o.connect(g); o2.connect(g2); g2.connect(g); g.connect(lp); lp.connect(master);
        o.start(t0); o2.start(t0); o.stop(t0 + n[3] + 0.05); o2.stop(t0 + n[3] + 0.05);
      });
    } catch (e) {}
  }

  document.addEventListener('visibilitychange', function() { if (document.hidden) stopAllLoops(); });

  function setSoundEnabled(enabled) {
    isAudioEnabled = !!enabled;
    if (!isAudioEnabled) stopAllLoops();
    try {
      localStorage.setItem('mebi-sound-enabled', isAudioEnabled);
    } catch (e) {}
  }

  function isSoundActive() {
    return isAudioEnabled;
  }

  // Global ses API'sini pencereye bağla
  window.MebiAudio = {
    playHover: playHoverSound,
    playClick: playClickSound,
    // Döküm başlarken ağız kenara değer; akış sesi ise pourFlow ile her karede sürülür.
    playPour: playGlassSound,
    playFizz: playFizzSound,
    playGlass: playGlassSound,
    playPrecipitate: playPrecipitateSound,
    pourFlow: pourFlow,
    gasLevel: gasLevel,
    stopLoops: stopAllLoops,
    playSuccess: playSuccessSound,
    setEnabled: setSoundEnabled,
    isEnabled: isSoundActive
  };

})(window);
