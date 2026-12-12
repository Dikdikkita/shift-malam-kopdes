/* Audio Manager: suara dari berkas eksternal (assets/audio) bila tersedia, dan sintesis Web Audio sebagai cadangan.
 * Tiap suara memeriksa sendiri apakah berkasnya sudah didekode; bila belum atau tidak ada, versi sintetis dipakai. */
(function (KD) {
  'use strict';
  var U = KD.U;

  // Setiap berkas dinormalisasi otomatis ke RMS 0,1 (-20 dBFS) saat dimuat; angka di bawah adalah
  // volume relatif terhadap level itu. Ubah di sini untuk menyetel campuran suara.
  KD.AUDIO_LEVELS = {
    music: { menu: 0.5, game: 0.42, chase: 0.55 },
    ambient: { room: 0.35, wind: 0.3, lamp: 0.3, night: 0.32 },
    ghost: { voice: 1.4, detect: 1.5, catchScream: 1.4, chaseFar: 0.9, chaseNear: 1.1 },
    player: { walk: 0.4, run: 0.45, breathTired: 0.55, breathHide: 0.28 },
    asisten: { voice: 1.3, detect: 1.5, grab: 1.4, scream: 1.0, stun: 1.2 },
    dialog: { ghost: 1.7, asisten: 1.7 },
    dapur: { wash: 0.9, carStart: 1.0, carLoop: 0.8, carAway: 1.2 }
  };

  // Loop yang dipakai tiap map (musik gameplay dan ambience). null = tidak dipakai di map itu.
  KD.AUDIO_PROFILES = {
    kopdes: { game: 'bgm_game', room: 'amb_room', wind: 'amb_wind', night: 'amb_night', lamp: 'amb_lamp', outdoor: true, gameLevel: 0.42, roomLevel: 0.35 },
    dapur: { game: 'bgm_game_dapur', room: 'amb_kitchen', wind: null, night: null, lamp: 'amb_lamp', outdoor: false, gameLevel: 0.42, roomLevel: 0.4 }
  };
  var TARGET_RMS = 0.1, SILENCE = 0.001; // -60 dBFS

  KD.AudioManager = function (raw) {
    this.ctx = null;
    this.volume = { master: 0.8, ambient: 0.7 };
    this.timers = { cricket: 2, creak: 7, heart: 0, breath: 0, chase: 0, voice: 9 + Math.random() * 8, avoice: 5 + Math.random() * 6 };
    this.raw = raw || {};   // {kunci: ArrayBuffer | [ArrayBuffer]} dari KD.loadAssets
    this.buf = {};          // {kunci: AudioBuffer | [AudioBuffer]} setelah didekode
    this.loops = {};        // loop berkas yang sedang berjalan
    this.sloops = {};       // loop efek (cuci, mesin mobil, jeritan) yang dinyalakan sesuai kebutuhan
    this.profile = KD.AUDIO_PROFILES.kopdes;
    this.lastPick = {};
    this.mix = { menu: 0, game: 0, chase: 0 };
    this.wasChasing = false;
  };

  KD.AudioManager.prototype = {
    // Browser hanya mengizinkan audio setelah ada gesture pengguna
    init: function () {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var ctx = null;
      // ponsel: 24 kHz memangkas memori buffer musik hasil dekode hingga setengahnya
      if (KD.IS_TOUCH) { try { ctx = new AC({ sampleRate: 24000 }); } catch (e) { ctx = null; } }
      ctx = this.ctx = ctx || new AC();
      var comp = ctx.createDynamicsCompressor();
      comp.connect(ctx.destination);
      this.master = ctx.createGain(); this.master.connect(comp);
      this.sfx = ctx.createGain(); this.sfx.connect(this.master);
      this.ambient = ctx.createGain();
      this.muffle = ctx.createBiquadFilter();
      this.muffle.type = 'lowpass'; this.muffle.frequency.value = 9000;
      this.ambient.connect(this.muffle); this.muffle.connect(this.master);

      var len = ctx.sampleRate * 2, buffer = ctx.createBuffer(1, len, ctx.sampleRate), d = buffer.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuffer = buffer;

      // Loop: dengung rendah, angin, dengung lampu, dan hawa kehadiran Ghost
      this.drone = this.loop([['sine', 48], ['sine', 48.7], ['triangle', 96.5]], this.ambient);
      this.wind = this.noiseLoop('lowpass', 320, 0.7, this.ambient);
      this.buzz = this.loop([['sawtooth', 100], ['square', 200.6]], this.ambient, 'bandpass', 1300);
      this.presence = this.loop([['sawtooth', 55], ['sawtooth', 58.3], ['sine', 311], ['sine', 329.6]], this.sfx, 'lowpass', 420);
      this.hiss = this.noiseLoop('bandpass', 2400, 6, this.sfx);
      this.applyVolume();
      this.decodeAll();
    },

    /* ---------- Berkas audio eksternal ---------- */
    decode: function (ab) {
      var ctx = this.ctx;
      return new Promise(function (resolve) {
        try {
          var p = ctx.decodeAudioData(ab.slice(0), resolve, function () { resolve(null); });
          if (p && p.catch) p.catch(function () { resolve(null); });
        } catch (e) { resolve(null); }
      });
    },

    // Menambah grup aset (mis. saat map dipilih); didekode segera bila AudioContext sudah ada
    addRaw: function (raw) {
      for (var k in raw) this.raw[k] = raw[k];
      if (this.ctx) this.decodeAll();
    },

    // Membuang buffer yang tidak dipakai lagi (map lain) agar memori ponsel tidak membengkak
    dropKeys: function (keys) {
      keys.forEach(function (key) {
        [this.loops, this.sloops].forEach(function (set) {
          var l = set[key];
          if (!l) return;
          try { l.src.stop(); } catch (e) { /* sudah berhenti */ }
          try { l.gain.disconnect(); } catch (e) { /* abaikan */ }
          delete set[key];
        });
        delete this.buf[key]; delete this.raw[key];
        if (this.decoding) delete this.decoding[key];
      }, this);
    },

    setProfile: function (id) { this.profile = KD.AUDIO_PROFILES[id] || KD.AUDIO_PROFILES.kopdes; },

    // Loop efek: dibuat saat pertama dibutuhkan; level 0 membuatnya hening
    setSfx: function (key, level, time, pan) {
      var b = this.buf[key], l = this.sloops[key], ctx = this.ctx;
      if (!ctx) return;
      if (!l) {
        if (!b || level <= 0) return;
        var gain = ctx.createGain(), panner = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
        gain.gain.value = 0;
        if (panner) { gain.connect(panner); panner.connect(this.sfx); } else gain.connect(this.sfx);
        var src = ctx.createBufferSource();
        src.buffer = b; src.loop = true; src.connect(gain); src.start();
        l = this.sloops[key] = { buffer: b, gain: gain, panner: panner, src: src };
      }
      this.ramp(l.gain.gain, level * l.buffer.kdNorm, time || 0.15);
      if (l.panner && pan !== undefined) this.ramp(l.panner.pan, U.clamp(pan, -1, 1), 0.15);
    },

    decodeAll: function () {
      var self = this;
      this.decoding = this.decoding || {};
      Object.keys(this.raw).forEach(function (key) {
        if (self.buf[key] || self.decoding[key]) return;
        self.decoding[key] = true;
        var item = self.raw[key], many = Array.isArray(item), list = many ? item : [item];
        Promise.all(list.map(function (ab) { return self.decode(ab); })).then(function (bufs) {
          bufs = bufs.filter(Boolean);
          if (!bufs.length || self.raw[key] !== item) return;   // kosong, atau sudah dibuang saat didekode
          bufs.forEach(function (b) { self.analyse(b, key); });
          self.buf[key] = many ? bufs : bufs[0];
          self.onReady(key);
        });
      });
    },

    // Normalisasi level dan rentang aktif (BGM: membuang senyap digital di ujung agar loop tidak berjeda)
    analyse: function (b, key) {
      var ch = [], c, i, n = b.length;
      for (c = 0; c < b.numberOfChannels; c++) ch.push(b.getChannelData(c));
      var first = -1, last = -1, peak = 0, sum = 0;
      for (i = 0; i < n; i++) {
        var m = 0;
        for (c = 0; c < ch.length; c++) { var v = Math.abs(ch[c][i]); if (v > m) m = v; }
        if (m > peak) peak = m;
        if (m > SILENCE) { if (first < 0) first = i; last = i; }
      }
      if (first < 0) { first = 0; last = n - 1; }
      for (i = first; i <= last; i++) for (c = 0; c < ch.length; c++) sum += ch[c][i] * ch[c][i];
      var rms = Math.sqrt(sum / Math.max(1, (last - first + 1) * ch.length));
      b.kdNorm = Math.min(TARGET_RMS / Math.max(rms, 1e-5), 0.95 / Math.max(peak, 1e-5));
      b.kdLoopStart = 0; b.kdLoopEnd = 0;
      if (key.indexOf('bgm_') === 0) { b.kdLoopStart = first / b.sampleRate; b.kdLoopEnd = (last + 1) / b.sampleRate; }
      // awal suara keras (dipakai menyelaraskan jeritan dengan adegan tertangkap)
      b.kdOnset = 0;
      for (i = 0; i < n; i++) {
        var mm = 0;
        for (c = 0; c < ch.length; c++) { var vv = Math.abs(ch[c][i]); if (vv > mm) mm = vv; }
        if (mm > peak * 0.1) { b.kdOnset = i / b.sampleRate; break; }
      }
    },

    onReady: function (key) {
      if (key.indexOf('bgm_') === 0 || key.indexOf('amb_') === 0) this.makeLoop(key, this.ambient);
      else if (key === 'ghost_chase_far' || key === 'ghost_chase_near') this.makeLoop(key, this.sfx, true);
    },

    makeLoop: function (key, dest, pan) {
      var b = this.buf[key], ctx = this.ctx;
      if (!b || this.loops[key]) return;
      var gain = ctx.createGain(), panner = null;
      gain.gain.value = 0;
      if (pan && ctx.createStereoPanner) { panner = ctx.createStereoPanner(); gain.connect(panner); panner.connect(dest); }
      else gain.connect(dest);
      var loop = this.loops[key] = { buffer: b, gain: gain, panner: panner, src: null };
      this.startLoop(loop);
    },

    startLoop: function (loop) {
      if (loop.src) { try { loop.src.stop(); } catch (e) { /* sudah berhenti */ } }
      var b = loop.buffer, src = this.ctx.createBufferSource();
      src.buffer = b; src.loop = true;
      if (b.kdLoopEnd) { src.loopStart = b.kdLoopStart; src.loopEnd = b.kdLoopEnd; }
      src.connect(loop.gain);
      src.start(0, b.kdLoopStart || 0);
      loop.src = src;
    },

    // Atur volume loop (setelah dinormalisasi); aman dipanggil walau berkas belum ada
    setLoop: function (key, level, time) {
      var l = this.loops[key];
      if (l) this.ramp(l.gain.gain, level * l.buffer.kdNorm, time);
    },

    pick: function (key, list) {
      if (list.length === 1) return list[0];
      var i, last = this.lastPick[key];
      do { i = Math.floor(Math.random() * list.length); } while (i === last);
      this.lastPick[key] = i;
      return list[i];
    },

    /* Putar satu klip (acak dari variasi bila berupa daftar). Mengembalikan false bila berkasnya tidak ada.
     * o: {vol, pan, jitter (variasi kecepatan ±), lowpass (Hz), dest} */
    play: function (key, o) {
      var item = this.buf[key];
      if (!this.ctx || !item) return false;
      o = o || {};
      var b = Array.isArray(item) ? this.pick(key, item) : item, ctx = this.ctx;
      var src = ctx.createBufferSource(), node = src;
      src.buffer = b;
      var j = o.jitter === undefined ? 0.05 : o.jitter;
      src.playbackRate.value = 1 + (Math.random() * 2 - 1) * j;
      if (o.lowpass) {
        var f = ctx.createBiquadFilter();
        f.type = 'lowpass'; f.frequency.value = o.lowpass;
        node.connect(f); node = f;
      }
      var g = ctx.createGain();
      g.gain.value = (o.vol === undefined ? 1 : o.vol) * b.kdNorm;
      node.connect(g);
      g.connect(this.out(o.pan, o.dest));
      src.start();
      return true;
    },

    // detik antara awal berkas jeritan dan bagian yang keras (0 bila memakai suara sintetis)
    catchLead: function () {
      var b = this.buf.ghost_catch;
      return b ? b.kdOnset : 0;
    },

    loop: function (oscs, dest, filterType, freq) {
      var ctx = this.ctx, gain = ctx.createGain(), input = gain, filter = null;
      gain.gain.value = 0;
      if (filterType) {
        filter = ctx.createBiquadFilter();
        filter.type = filterType; filter.frequency.value = freq;
        filter.connect(gain); input = filter;
      }
      oscs.forEach(function (o) {
        var osc = ctx.createOscillator();
        osc.type = o[0]; osc.frequency.value = o[1];
        osc.connect(input); osc.start();
      });
      gain.connect(dest);
      return { gain: gain, filter: filter };
    },

    noiseLoop: function (type, freq, q, dest) {
      var ctx = this.ctx, src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      src.buffer = this.noiseBuffer; src.loop = true;
      filter.type = type; filter.frequency.value = freq; filter.Q.value = q;
      gain.gain.value = 0;
      src.connect(filter); filter.connect(gain); gain.connect(dest); src.start();
      return { gain: gain, filter: filter };
    },

    setVolumes: function (master, ambient) {
      this.volume.master = master;
      this.volume.ambient = ambient;
      this.applyVolume();
    },
    applyVolume: function () {
      if (!this.ctx) return;
      this.master.gain.value = this.volume.master;
      this.ambient.gain.value = this.volume.ambient;
    },

    ramp: function (param, value, time) {
      if (this.ctx) param.setTargetAtTime(value, this.ctx.currentTime, time || 0.15);
    },

    // Sumber suara sekali jalan
    out: function (pan, dest) {
      var ctx = this.ctx;
      if (!pan || !ctx.createStereoPanner) return dest || this.sfx;
      var p = ctx.createStereoPanner();
      p.pan.value = U.clamp(pan, -1, 1);
      p.connect(dest || this.sfx);
      return p;
    },
    envelope: function (vol, attack, dur, delay, pan, dest) {
      var g = this.ctx.createGain(), t = this.ctx.currentTime + (delay || 0);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      g.connect(this.out(pan, dest));
      return g;
    },
    tone: function (o) {
      if (!this.ctx) return;
      var ctx = this.ctx, t = ctx.currentTime + (o.delay || 0), osc = ctx.createOscillator();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.freq, t);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
      osc.connect(this.envelope(o.vol, o.attack || 0.005, o.dur, o.delay, o.pan, o.dest));
      osc.start(t); osc.stop(t + o.dur + 0.05);
    },
    noise: function (o) {
      if (!this.ctx) return;
      var ctx = this.ctx, t = ctx.currentTime + (o.delay || 0);
      var src = ctx.createBufferSource(), f = ctx.createBiquadFilter();
      src.buffer = this.noiseBuffer;
      f.type = o.type || 'lowpass'; f.Q.value = o.q || 1;
      f.frequency.setValueAtTime(o.freq, t);
      if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + o.dur);
      src.connect(f);
      f.connect(this.envelope(o.vol, o.attack || 0.005, o.dur, o.delay, o.pan, o.dest));
      src.start(t, Math.random()); src.stop(t + o.dur + 0.05);
    },

    /* ---------- Efek suara ---------- */
    uiHover: function () { this.tone({ freq: 220, to: 180, dur: 0.08, vol: 0.08, type: 'triangle' }); },
    uiClick: function () { this.tone({ freq: 130, to: 70, dur: 0.18, vol: 0.3, type: 'square' }); },
    footstep: function (sprint) {
      var P = KD.AUDIO_LEVELS.player;
      if (this.play(sprint ? 'step_run' : 'step_walk', { vol: sprint ? P.run : P.walk, jitter: 0.06 })) return;
      this.noise({ freq: 520 + Math.random() * 200, to: 160, dur: 0.12, vol: sprint ? 0.34 : 0.2 });
      this.tone({ freq: 90, to: 55, dur: 0.09, vol: sprint ? 0.16 : 0.09 });
    },
    ghostStep: function (vol, pan, muffled) {
      if (vol < 0.01) return;
      this.tone({ freq: 64, to: 34, dur: 0.28, vol: vol * 0.9, pan: pan });
      this.noise({ freq: muffled ? 180 : 700, to: 90, dur: 0.2, vol: vol * 0.45, pan: pan });
    },
    door: function (vol, opening) {
      if (vol < 0.01) return;
      this.tone({ freq: opening ? 160 : 240, to: opening ? 290 : 130, dur: 0.55, vol: 0.09 * vol, type: 'sawtooth', attack: 0.08 });
      this.noise({ freq: 900, to: 300, dur: 0.5, vol: 0.2 * vol, type: 'bandpass', q: 3, attack: 0.05 });
      this.tone({ freq: 70, to: 45, dur: 0.15, vol: 0.4 * vol, delay: 0.45 });
    },
    pickup: function (type) {
      var f = type === 'key' ? 1900 : 700;
      this.tone({ freq: f, dur: 0.18, vol: 0.16, type: 'triangle' });
      this.tone({ freq: f * 1.5, dur: 0.22, vol: 0.1, type: 'triangle', delay: 0.06 });
    },
    drop: function () { this.noise({ freq: 1200, to: 400, dur: 0.1, vol: 0.12 }); },
    throwItem: function () { this.noise({ freq: 400, to: 2200, dur: 0.25, vol: 0.18, type: 'bandpass', q: 2, attack: 0.08 }); },
    impact: function (type, vol, pan) {
      if (vol < 0.01) return;
      var base = type === 'key' ? 2600 : type === 'bottle' ? 1700 : 900;
      this.tone({ freq: base, to: base * 0.8, dur: 0.22, vol: 0.2 * vol, type: 'triangle', pan: pan });
      this.tone({ freq: base * 1.41, dur: 0.14, vol: 0.1 * vol, type: 'square', pan: pan });
      this.noise({ freq: 1800, to: 300, dur: 0.12, vol: 0.35 * vol, pan: pan });
    },
    unlock: function () {
      this.tone({ freq: 900, dur: 0.06, vol: 0.2, type: 'square' });
      this.tone({ freq: 300, to: 120, dur: 0.25, vol: 0.35, type: 'square', delay: 0.14 });
      this.noise({ freq: 3000, to: 800, dur: 0.2, vol: 0.2, delay: 0.14 });
    },
    locked: function () {
      for (var i = 0; i < 3; i++) this.noise({ freq: 1400, to: 300, dur: 0.09, vol: 0.3, delay: i * 0.11 });
    },
    interact: function () { this.noise({ freq: 700, to: 200, dur: 0.16, vol: 0.22 }); },
    hide: function (type) {
      if (type === 'lemari') { this.door(0.9, false); }
      else this.noise({ freq: 900, to: 200, dur: 0.6, vol: 0.25, attack: 0.15 });
      this.tone({ freq: 55, dur: 1.4, vol: 0.25, attack: 0.5 });
    },
    // Ghost baru saja melihat pemain. sp: hasil spatial() (vol, pan)
    ghostDetect: function (sp) {
      if (!this.ctx) return;
      var G = KD.AUDIO_LEVELS.ghost;
      if (this.play('ghost_detect', { vol: G.detect * Math.max(0.65, sp ? sp.vol : 1), pan: sp ? sp.pan : 0, jitter: 0.04 })) return;
      this.chaseStinger();
    },
    chaseStinger: function () {
      [220, 233, 311, 466].forEach(function (f) {
        this.tone({ freq: f, to: f * 1.9, dur: 1.1, vol: 0.13, type: 'sawtooth', attack: 0.04 });
      }, this);
      this.noise({ freq: 300, to: 3500, dur: 0.9, vol: 0.3, attack: 0.3 });
      this.tone({ freq: 90, to: 30, dur: 1.0, vol: 0.5 });
    },
    jumpscare: function () {
      if (this.play('ghost_catch', { vol: KD.AUDIO_LEVELS.ghost.catchScream, jitter: 0 })) return;
      this.noise({ freq: 6000, to: 700, dur: 1.6, vol: 0.85, attack: 0.01 });
      [180, 193, 587, 622, 1245].forEach(function (f) {
        this.tone({ freq: f * 1.6, to: f * 0.7, dur: 1.7, vol: 0.2, type: 'sawtooth', attack: 0.01 });
      }, this);
      this.tone({ freq: 80, to: 24, dur: 1.8, vol: 0.8, type: 'square' });
    },
    victoryTone: function () {
      [73.4, 110, 146.8].forEach(function (f) { this.tone({ freq: f, dur: 4.5, vol: 0.13, attack: 1.5 }); }, this);
    },

    /* Dipanggil tiap frame.
     * p: {scene:'menu'|'game'|'paused'|'silent', proximity, buzz, hiding, chasing, exhausted,
     *     ghostVol, ghostPan, ghostOccluded} */
    update: function (dt, p) {
      if (!this.ctx) return;
      var scene = p.scene, on = scene === 'menu' || scene === 'game';
      var k = scene === 'paused' ? 0.35 : on ? 1 : 0;
      var game = scene === 'game';
      var prox = game ? p.proximity || 0 : 0;
      var L = KD.AUDIO_LEVELS, now = this.ctx.currentTime, loops = this.loops, P = this.profile;

      // Loop berkas menggantikan loop sintetis yang sepadan (yang sintetis dibisukan, bukan dihapus)
      this.ramp(this.drone.gain.gain, (P.room && loops[P.room] ? 0 : 0.11) * k, 0.5);
      this.ramp(this.wind.gain.gain, (!P.outdoor || (P.wind && loops[P.wind]) ? 0 : 0.09) * k, 0.8);
      this.ramp(this.buzz.gain.gain, (P.lamp && loops[P.lamp] ? 0 : 0.004 + (p.buzz || 0) * 0.028) * k, 0.1);
      this.ramp(this.presence.gain.gain, prox * prox * 0.22, 0.25);
      this.ramp(this.presence.filter.frequency, 260 + prox * 1100, 0.3);
      this.ramp(this.hiss.gain.gain, prox > 0.55 ? (prox - 0.55) * 0.12 : 0, 0.3);
      this.ramp(this.muffle.frequency, p.hiding ? 550 : 9000, 0.2);
      this.wind.filter.frequency.value = 280 + Math.sin(now * 0.23) * 120;

      if (P.room) this.setLoop(P.room, P.roomLevel * k, 0.8);
      if (P.wind) this.setLoop(P.wind, L.ambient.wind * (0.85 + Math.sin(now * 0.23) * 0.15) * k, 0.8);
      if (P.lamp) this.setLoop(P.lamp, L.ambient.lamp * (0.12 + (p.buzz || 0) * 0.88) * k, 0.1);
      if (P.night) this.setLoop(P.night, L.ambient.night * k, 0.8);

      // Musik latar: menu, gameplay, dan pengejaran saling menggantikan lewat crossfade
      if (scene === 'menu') this.mix = { menu: 1, game: 0, chase: 0 };
      else if (game) this.mix = p.chasing ? { menu: 0, game: 0.25, chase: 1 } : { menu: 0, game: 1, chase: 0 };
      var chasing = game && !!p.chasing, mx = this.mix;
      if (chasing && !this.wasChasing && loops.bgm_chase && loops.bgm_chase.gain.gain.value < 0.02) this.startLoop(loops.bgm_chase);
      this.wasChasing = chasing;
      this.setLoop('bgm_menu', mx.menu * L.music.menu * k, 1.2);
      this.setLoop(P.game, mx.game * P.gameLevel * k, chasing ? 0.5 : 1.5);
      this.setLoop('bgm_chase', mx.chase * L.music.chase * k, chasing ? 0.35 : 1.4);

      // Suara Ghost saat mengejar: loop jauh dan dekat saling melebur menurut jarak
      var gch = game && (p.ghostChase !== undefined ? !!p.ghostChase : !!p.chasing);   // loop ini khusus Ghost
      var near = gch ? U.clamp((prox - 0.25) / 0.5, 0, 1) : 0;
      this.setLoop('ghost_chase_far', gch ? (1 - near * 0.7) * L.ghost.chaseFar : 0, gch ? 0.25 : 0.5);
      this.setLoop('ghost_chase_near', near * L.ghost.chaseNear, gch ? 0.25 : 0.5);
      ['ghost_chase_far', 'ghost_chase_near'].forEach(function (key) {
        var l = loops[key];
        if (l && l.panner) this.ramp(l.panner.pan, U.clamp(p.ghostPan || 0, -1, 1), 0.2);
      }, this);
      if (!on) return;

      var t = this.timers;
      t.cricket -= dt;
      if (t.cricket <= 0) {
        t.cricket = 1.2 + Math.random() * 3;
        if (P.outdoor && !(P.night && loops[P.night])) {
          var pan = Math.random() * 2 - 1;
          for (var i = 0; i < 4; i++) this.tone({ freq: 4300 + pan * 200, dur: 0.035, vol: 0.016, delay: i * 0.06, pan: pan, dest: this.ambient });
        }
      }
      t.creak -= dt;
      if (t.creak <= 0) {
        t.creak = 9 + Math.random() * 14;
        this.tone({ freq: 90 + Math.random() * 60, to: 60, dur: 0.9, vol: 0.05, type: 'sawtooth', attack: 0.3, pan: Math.random() * 2 - 1, dest: this.ambient });
      }
      if (!game) return;

      // Suara acak Ghost pada selang yang tidak tetap; hanya terdengar bila ia cukup dekat
      t.voice -= dt;
      if (t.voice <= 0 && this.buf.ghost_voice) {
        if (!p.chasing && (p.ghostVol || 0) > 0.03) {
          this.play('ghost_voice', {
            vol: L.ghost.voice * Math.max(0.35, p.ghostVol), pan: p.ghostPan || 0,
            lowpass: p.ghostOccluded ? 700 : 0, jitter: 0.09
          });
          t.voice = 7 + Math.random() * 16;
        } else t.voice = 1.5;
      }

      // Suara acak Asisten saat berpatroli (hanya terdengar bila dekat)
      t.avoice -= dt;
      if (t.avoice <= 0 && this.buf.asisten_voice) {
        if (p.asistenPatrol && (p.asistenVol || 0) > 0.03) {
          this.play('asisten_voice', { vol: L.asisten.voice * Math.max(0.35, p.asistenVol), pan: p.asistenPan || 0, lowpass: p.asistenOccluded ? 700 : 0, jitter: 0.06 });
          t.avoice = 6 + Math.random() * 10;
        } else t.avoice = 1.5;
      }

      t.heart -= dt;
      if (t.heart <= 0 && (prox > 0.25 || p.chasing || p.hiding)) {
        var intensity = Math.max(prox, p.chasing ? 0.7 : 0);
        t.heart = 1.15 - intensity * 0.7;
        var v = 0.12 + intensity * 0.35;
        this.tone({ freq: 62, to: 38, dur: 0.14, vol: v });
        this.tone({ freq: 55, to: 34, dur: 0.14, vol: v * 0.7, delay: 0.17 });
      }
      t.breath -= dt;
      if (t.breath <= 0 && (p.hiding || p.exhausted)) {
        t.breath = p.hiding ? 2.6 : 1.3;
        var bv = p.hiding ? 0.09 : 0.14;
        var played = this.play(p.hiding ? 'breath_hide' : 'breath_tired', { vol: p.hiding ? L.player.breathHide : L.player.breathTired, jitter: 0.03 });
        if (!played) {
          this.noise({ freq: 700, dur: 0.7, vol: bv, type: 'bandpass', q: 1.5, attack: 0.3 });
          this.noise({ freq: 450, dur: 0.8, vol: bv * 0.8, type: 'bandpass', q: 1.5, attack: 0.2, delay: t.breath * 0.45 });
        }
      }
      t.chase -= dt;
      // denyut sintetis hanya dipakai bila musik pengejaran dari berkas tidak ada
      if (p.chasing && t.chase <= 0 && !loops.bgm_chase) {
        t.chase = 0.27;
        this.chaseBeat = (this.chaseBeat || 0) + 1;
        this.tone({ freq: this.chaseBeat % 4 === 0 ? 116 : 82, dur: 0.2, vol: 0.2, type: 'sawtooth' });
        if (this.chaseBeat % 8 === 0) this.tone({ freq: 740, to: 700, dur: 0.5, vol: 0.06, type: 'sawtooth' });
      }
    }
  };
})(window.KD = window.KD || {});
