/* UI Manager: menu, HUD, pesan, dan layar akhir. */
(function (KD) {
  'use strict';
  var U = KD.U;

  function $(id) { return document.getElementById(id); }

  KD.UIManager = function (settings, handlers) {
    var self = this;
    this.settings = settings;
    this.handlers = handlers;
    this.messageTime = 0;
    this.cache = {};
    this.panelOpen = null;

    document.querySelectorAll('[data-action]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        handlers.sound('click');
        btn.blur();
        self.action(btn.getAttribute('data-action'));
      });
      btn.addEventListener('mouseenter', function () { handlers.sound('hover'); });
    });

    this.bindSlider('master', 'set-master', '%');
    this.bindSlider('ambient', 'set-ambient', '%');
    this.bindSlider('sensitivity', 'set-sensitivity', '%');
    var q = $('set-quality');
    q.value = settings.quality;
    q.addEventListener('change', function () { settings.quality = q.value; handlers.settingsChanged(); });
    var fs = $('set-fullscreen');
    fs.addEventListener('change', function () { handlers.fullscreen(fs.checked); });
    document.addEventListener('fullscreenchange', function () { fs.checked = !!document.fullscreenElement; });

    this.buildKeySlots();
  };

  KD.UIManager.prototype = {
    bindSlider: function (key, id, suffix) {
      var el = $(id), out = $(id + '-value'), self = this;
      el.value = this.settings[key];
      out.textContent = el.value + suffix;
      el.addEventListener('input', function () {
        self.settings[key] = Number(el.value);
        out.textContent = el.value + suffix;
        self.handlers.settingsChanged();
      });
    },

    action: function (name) {
      if (name === 'settings') this.openPanel('settings');
      else if (name === 'credits') this.openPanel('credits');
      else if (name === 'controls') this.openPanel('controls');
      else if (name === 'close-panel') this.closePanel();
      else this.handlers.action(name);
    },

    openPanel: function (name) {
      this.closePanel();
      this.panelOpen = name;
      $('panel-' + name).classList.add('show');
    },
    closePanel: function () {
      if (!this.panelOpen) return false;
      $('panel-' + this.panelOpen).classList.remove('show');
      this.panelOpen = null;
      return true;
    },

    // Tampilkan layar sesuai state permainan
    showState: function (state) {
      var S = KD.STATES;
      this.closePanel();
      $('menu').classList.toggle('show', state === S.MAIN_MENU);
      $('mapselect').classList.toggle('show', state === S.MAP_SELECT);
      $('pause').classList.toggle('show', state === S.PAUSED);
      $('gameover').classList.toggle('show', state === S.GAME_OVER);
      $('victory').classList.toggle('show', state === S.VICTORY);
      $('hud').classList.toggle('show', state === S.PLAYING || state === S.CHASE || state === S.HIDING || state === S.GRABBED);
      $('struggle').classList.toggle('show', state === S.GRABBED);
      if (state !== S.GRABBED) $('struggle-fill').style.width = '0';
      $('stage').dataset.state = state;
      if (state !== S.INTRO) this.subtitle('');
      $('skip-hint').classList.toggle('show', state === S.INTRO);
    },

    buildKeySlots: function (total) {
      var box = $('key-slots');
      box.innerHTML = '';
      this.slotTotal = total || KD.CONFIG.KEYS_REQUIRED;
      for (var i = 0; i < this.slotTotal; i++) box.appendChild(document.createElement('i'));
      this.cache.slots = -1;
    },

    // Kartu pilih map: gambar mini dan tanda selesai
    setMapCards: function (progress) {
      document.querySelectorAll('.map-card').forEach(function (card) {
        var L = KD.LEVELS[card.getAttribute('data-map')];
        card.querySelector('.map-thumb').style.backgroundImage = 'url("' + KD.assetUrl(L.thumb) + '")';
        card.classList.toggle('done', !!progress[L.id]);
      });
    },
    setGameOver: function (str) { $('gameover-text').textContent = str; },
    setVictory: function (v) {
      $('victory-title').textContent = v.title;
      $('victory-text').textContent = v.text;
      var nx = $('victory-next');
      nx.style.display = v.next ? 'block' : 'none';
      if (v.next) nx.textContent = v.nextLabel;
    },

    // Dialog antar-musuh: nama pembicara berwarna + kalimat
    dialog: function (who, text, seconds) {
      $('dialog-who').textContent = (who === 'ghost' ? 'WOWO' : 'TEDDY') + ':';
      $('dialog-who').className = who;
      $('dialog-text').textContent = text;
      $('dialog').classList.add('show');
      this.dialogTime = seconds || 2;
    },
    setStruggle: function (v) { $('struggle-fill').style.width = Math.max(0, Math.min(100, v)).toFixed(1) + '%'; },
    setStruggleLabel: function (s) { this.text('struggle-label', s); },
    setWash: function (v) {
      $('wash').classList.toggle('show', v > 0);
      $('wash-fill').style.width = (v * 100).toFixed(0) + '%';
    },

    text: function (id, value) {
      if (this.cache[id] === value) return;
      this.cache[id] = value;
      $(id).textContent = KD.tr(value);
    },

    // data: {keys, held, heldType, stamina, exhausted, prompt, area, objective, hiding, chase, locked}
    updateHUD: function (data) {
      // progres umum: {label, count, total, sub}; tanpa itu dipakai hitungan kunci Kopdes
      var P = data.progress || { label: 'KUNCI', count: data.keys, total: KD.CONFIG.KEYS_REQUIRED, sub: '' };
      if (this.slotTotal !== P.total) this.buildKeySlots(P.total);
      this.text('prog-label', P.label);
      this.text('prog-sub', P.sub || '');
      this.text('key-count', P.count + '/' + P.total);
      if (this.cache.slots !== P.count) {
        this.cache.slots = P.count;
        var slots = $('key-slots').children;
        for (var i = 0; i < slots.length; i++) slots[i].className = i < P.count ? 'on' : '';
      }
      this.text('held-name', data.held || 'Kosong');
      $('held').dataset.type = data.heldType || 'none';
      this.text('held-help', data.held ? '[G] Jatuhkan   [Q] Lempar' : '[F] Ambil');
      $('stamina-fill').style.width = data.stamina.toFixed(1) + '%';
      $('stamina').classList.toggle('exhausted', data.exhausted);
      this.text('prompt', data.prompt || '');
      $('crosshair').classList.toggle('active', !!data.prompt);
      $('crosshair').classList.toggle('hidden', data.hiding);
      this.text('area', data.area);
      this.setNav(data.nav);
      this.text('objective', data.objective);
      $('stage').classList.toggle('chase', data.chase);
      this.text('lock-hint', data.locked || KD.IS_TOUCH ? '' : 'Klik layar untuk mengunci mouse');
    },

    // Panah navigasi ke sasaran: nav = {rel (radian, 0 = lurus ke depan, + = kanan), dist, label} atau null
    setNav: function (nav) {
      var el = $('nav');
      el.classList.toggle('show', !!nav);
      if (!nav) return;
      var deg = Math.round(nav.rel * 180 / Math.PI);
      if (this.cache.navDeg !== deg) { this.cache.navDeg = deg; $('nav-arrow').style.transform = 'rotate(' + deg + 'deg)'; }
      el.classList.toggle('near', nav.dist < 2.5);
      this.text('nav-text', nav.label + ' · ' + Math.max(1, Math.round(nav.dist)) + ' m');
    },

    message: function (str, seconds) {
      var el = $('message');
      el.textContent = KD.tr(str);
      el.classList.add('show');
      this.messageTime = seconds || 3;
    },
    clearMessage: function () { this.messageTime = 0; $('message').classList.remove('show'); },

    subtitle: function (str) {
      if (this.cache.subtitle === str) return;
      this.cache.subtitle = str;
      var el = $('subtitle');
      el.textContent = str;
      el.classList.toggle('show', !!str);
    },

    update: function (dt) {
      if (this.messageTime > 0) {
        this.messageTime -= dt;
        if (this.messageTime <= 0) $('message').classList.remove('show');
      }
      if (this.dialogTime > 0) {
        this.dialogTime -= dt;
        if (this.dialogTime <= 0) $('dialog').classList.remove('show');
      }
    },

    // overlay merah dan layar gelap (0..1)
    overlay: function (red, black, white) {
      var r = U.clamp(red, 0, 1).toFixed(3), b = U.clamp(black, 0, 1).toFixed(3), w = U.clamp(white || 0, 0, 1).toFixed(3);
      if (this.cache.red !== r) { this.cache.red = r; $('red').style.opacity = r; }
      if (this.cache.black !== b) { this.cache.black = b; $('black').style.opacity = b; }
      if (this.cache.white !== w) { this.cache.white = w; $('white').style.opacity = w; }
    },

    notice: function (str) { $('menu-notice').textContent = str; }
  };
})(window.KD = window.KD || {});
