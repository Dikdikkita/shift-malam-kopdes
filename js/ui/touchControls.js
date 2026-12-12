/* Kontrol layar sentuh: joystick melayang (kiri), geser untuk melihat (kanan), dan tombol aksi.
 * Semuanya hanya mengisi InputManager (tombol virtual, sumbu gerak, gerak lihat), jadi logika game tidak berubah. */
(function (KD) {
  'use strict';
  var U = KD.U;
  var LOOK_GAIN = 2.0;    // piksel geser layar -> setara piksel mouse
  var LOOK_SMOOTH = 0.035; // detik; gerak lihat disebar halus antar-frame agar tidak patah-patah
  var DEADZONE = 0.14;
  var SPRINT_DIST = 2.4;  // jarak pusat tombol lari di atas joystick (kelipatan radius)
  var SPRINT_RADIUS = 0.7; // radius tombol lari (kelipatan radius joystick)

  function el(tag, cls, text, parent) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }

  KD.TouchControls = function (input, game) {
    var self = this;
    this.input = input;
    this.game = game;
    this.mode = 'off';
    this.sprintOn = false;   // tombol lari di atas joystick tersentuh: lari sampai joystick dilepas
    this.stickId = null;
    this.lookQ = { x: 0, y: 0 };
    this.lookId = null;
    this.ctx = {};

    var root = this.root = el('div', null, null, document.body);
    root.id = 'touch';
    root.dataset.mode = 'off';
    var moveZone = this.moveZone = el('div', 't-zone t-move', null, root);
    var lookZone = this.lookZone = el('div', 't-zone t-look', null, root);
    this.base = el('div', 't-base', null, root);
    this.knob = el('div', 't-knob', null, this.base);
    this.sprintBtn = el('div', 't-sprint', null, root);
    el('b', null, '\u00bb', this.sprintBtn);
    el('span', null, 'LARI', this.sprintBtn);

    this.btn = {};
    // AKSI: ketuk untuk interaksi, tahan untuk mencuci ompreng (KeyE tetap "ditekan" selama jari menempel)
    this.btn.e = this.button('t-btn t-e', 'AKSI', function () { input.tap('KeyE'); input.setVirtual('KeyE', true); }, function () { input.setVirtual('KeyE', false); });
    this.btn.f = this.button('t-btn t-f', 'AMBIL', function () { input.tap('KeyF'); });
    this.btn.g = this.button('t-btn t-g', 'JATUH', function () { input.tap('KeyG'); });
    this.btn.q = this.button('t-btn t-q', 'LEMPAR', function () { input.tap('KeyQ'); });
    this.btn.pause = this.button('t-btn t-pause', 'II', function () { game.pause(); });
    this.btn.skip = this.button('t-btn t-skip', 'LEWATI', function () { input.tap('Space'); });
    this.btn.struggle = this.button('t-btn t-struggle', 'LEPAS', function () { input.tap('KeyE'); });

    this.bindStick(moveZone);
    this.bindLook(lookZone);
    this.resize();
    window.addEventListener('resize', function () { self.resize(); });
    root.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    // layar potret: game dijeda dan petunjuk memutar perangkat muncul (lewat CSS)
    var portrait = window.matchMedia ? window.matchMedia('(orientation: portrait)') : null;
    if (portrait) {
      var onChange = function (e) { if (e.matches && game.state.isGameplay()) game.pause(); };
      if (portrait.addEventListener) portrait.addEventListener('change', onChange);
      else if (portrait.addListener) portrait.addListener(onChange);
    }
  };

  KD.TouchControls.prototype = {
    button: function (cls, label, onPress, onRelease) {
      var b = el('button', cls, label, this.root), self = this;
      b.type = 'button';
      b.addEventListener('pointerdown', function (e) {
        e.preventDefault();
        b.classList.add('down');
        if (navigator.vibrate) navigator.vibrate(10);
        onPress(e);
      });
      var up = function () { b.classList.remove('down'); if (onRelease) onRelease(); };
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('pointerleave', up);
      return b;
    },

    resize: function () {
      this.R = Math.max(44, Math.round(Math.min(window.innerHeight, window.innerWidth) * 0.15));
      this.base.style.width = this.base.style.height = this.R * 2 + 'px';
      this.knob.style.width = this.knob.style.height = this.R * 0.95 + 'px';
      var sr = this.R * SPRINT_RADIUS;
      this.sprintBtn.style.width = this.sprintBtn.style.height = sr * 2 + 'px';
    },

    /* ---------- joystick ---------- */
    bindStick: function (zone) {
      var self = this, ox = 0, oy = 0;
      zone.addEventListener('pointerdown', function (e) {
        if (self.stickId !== null) return;
        e.preventDefault();
        self.stickId = e.pointerId;
        try { zone.setPointerCapture(e.pointerId); } catch (err) { /* abaikan */ }
        var r = self.R;
        // pusat dijepit agar seluruh joystick tetap terlihat di layar
        var sr = r * SPRINT_RADIUS;
        ox = U.clamp(e.clientX, r + 8, window.innerWidth - r - 8);
        oy = U.clamp(e.clientY, r * SPRINT_DIST + sr + 8, window.innerHeight - r - 8);
        self.base.style.left = (ox - r) + 'px';
        self.base.style.top = (oy - r) + 'px';
        self.sprintBtn.style.left = (ox - sr) + 'px';
        self.sprintBtn.style.top = (oy - r * SPRINT_DIST - sr) + 'px';
        self.base.classList.add('on');
        self.sprintBtn.classList.add('on');
        self.moveStick(e.clientX - ox, e.clientY - oy);
      });
      zone.addEventListener('pointermove', function (e) {
        if (e.pointerId !== self.stickId) return;
        e.preventDefault();
        self.moveStick(e.clientX - ox, e.clientY - oy);
      });
      var end = function (e) {
        if (e.pointerId !== self.stickId) return;
        self.releaseStick();
      };
      zone.addEventListener('pointerup', end);
      zone.addEventListener('pointercancel', end);
    },

    moveStick: function (dx, dy) {
      var r = this.R, d = Math.hypot(dx, dy), k = d > r ? r / d : 1;
      this.knob.style.transform = 'translate(' + dx * k + 'px,' + dy * k + 'px)';
      // Kecepatan jalan konstan: joystick hanya menentukan arah, sama seperti menekan WASD.
      if (d / r < DEADZONE) this.input.move = null;
      else this.input.move = { f: -dy / d, s: dx / d };
      // Seperti PUBG: geser jari ke tombol LARI di atas joystick, lari bertahan sampai joystick dilepas.
      if (!this.sprintOn && Math.hypot(dx, dy + r * SPRINT_DIST) <= r * SPRINT_RADIUS * 1.15) {
        this.sprintOn = true;
        this.sprintBtn.classList.add('latched');
        this.base.classList.add('run');
        if (navigator.vibrate) navigator.vibrate(15);
      }
      this.input.setVirtual('ShiftLeft', this.sprintOn);
    },

    releaseStick: function () {
      this.stickId = null;
      this.sprintOn = false;
      this.input.move = null;
      this.base.classList.remove('on', 'run');
      this.sprintBtn.classList.remove('on', 'latched');
      this.knob.style.transform = '';
      this.input.setVirtual('ShiftLeft', false);
    },

    /* ---------- melihat ---------- */
    bindLook: function (zone) {
      var self = this, lx = 0, ly = 0;
      zone.addEventListener('pointerdown', function (e) {
        if (self.lookId !== null) return;
        e.preventDefault();
        self.lookId = e.pointerId;
        try { zone.setPointerCapture(e.pointerId); } catch (err) { /* abaikan */ }
        lx = e.clientX; ly = e.clientY;
      });
      zone.addEventListener('pointermove', function (e) {
        if (e.pointerId !== self.lookId) return;
        e.preventDefault();
        var dx = e.clientX - lx, dy = e.clientY - ly;
        lx = e.clientX; ly = e.clientY;
        // usapan cepat sedikit lebih jauh (hingga 1,6x), usapan pelan tetap presisi
        var speed = Math.hypot(dx, dy);
        var gain = LOOK_GAIN * (1 + 0.6 * U.clamp((speed - 3) / 18, 0, 1));
        self.lookQ.x += dx * gain;
        self.lookQ.y += dy * gain;
      });
      var end = function (e) { if (e.pointerId === self.lookId) self.lookId = null; };
      zone.addEventListener('pointerup', end);
      zone.addEventListener('pointercancel', end);
    },

    // Dipanggil tiap frame: menyalurkan gerak lihat dengan peredaman eksponensial. Total gerak tidak berkurang,
    // hanya disebar antar-frame, sehingga tetap halus walau sampel sentuhan dan frame tidak selaras.
    update: function (dt) {
      var q = this.lookQ;
      if (!q.x && !q.y) return;
      var k = 1 - Math.exp(-dt / LOOK_SMOOTH);
      var ox = q.x * k, oy = q.y * k;
      q.x -= ox; q.y -= oy;
      if (Math.abs(q.x) < 0.05) { ox += q.x; q.x = 0; }
      if (Math.abs(q.y) < 0.05) { oy += q.y; q.y = 0; }
      this.input.addLook(ox, oy);
    },

    /* ---------- status game ---------- */
    setState: function (state) {
      var S = KD.STATES;
      var mode = (state === S.PLAYING || state === S.CHASE || state === S.HIDING) ? 'play' :
        state === S.GRABBED ? 'grab' : state === S.INTRO ? 'intro' : 'off';
      if (mode === this.mode) return;
      this.mode = mode;
      this.root.dataset.mode = mode;
      if (mode !== 'play') this.releaseAll();
    },

    // dipanggil tiap frame dari game: {hiding, held, nearItem, interact}
    setContext: function (c) {
      var r = this.root, o = this.ctx;
      if (o.hiding !== c.hiding) r.classList.toggle('hiding', !!c.hiding);
      if (o.held !== c.held) r.classList.toggle('held', !!c.held);
      if (o.nearItem !== c.nearItem) r.classList.toggle('near-item', !!c.nearItem);
      if (o.interact !== c.interact) this.btn.e.classList.toggle('ready', !!c.interact);
      if (c.hiding && !o.hiding) this.releaseStick();
      this.ctx = { hiding: c.hiding, held: c.held, nearItem: c.nearItem, interact: c.interact };
    },

    releaseAll: function () {
      this.releaseStick();
      this.lookId = null;
      this.lookQ.x = this.lookQ.y = 0;
      this.input.setVirtual('ShiftLeft', false);
      this.input.setVirtual('KeyE', false);
      Object.keys(this.btn).forEach(function (k) { this.btn[k].classList.remove('down'); }, this);
    },

    // layar penuh dan kunci landscape; dicoba sekali setelah sentuhan pertama (butuh gestur pengguna)
    immersive: function () {
      if (this.triedImmersive) return;
      this.triedImmersive = true;
      var el = document.documentElement, p = null;
      try { if (el.requestFullscreen && !document.fullscreenElement) p = el.requestFullscreen({ navigationUI: 'hide' }); } catch (e) { /* tidak didukung */ }
      var lock = function () {
        try {
          if (window.screen.orientation && window.screen.orientation.lock) {
            var q = window.screen.orientation.lock('landscape');
            if (q && q.catch) q.catch(function () { /* iOS tidak mendukung */ });
          }
        } catch (e) { /* abaikan */ }
      };
      if (p && p.then) p.then(lock, function () { /* ditolak */ }); else lock();
    }
  };
})(window.KD = window.KD || {});
