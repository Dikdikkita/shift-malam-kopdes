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
      $('pause').classList.toggle('show', state === S.PAUSED);
      $('gameover').classList.toggle('show', state === S.GAME_OVER);
      $('victory').classList.toggle('show', state === S.VICTORY);
      $('hud').classList.toggle('show', state === S.PLAYING || state === S.CHASE || state === S.HIDING);
      $('stage').dataset.state = state;
      if (state !== S.INTRO) this.subtitle('');
      $('skip-hint').classList.toggle('show', state === S.INTRO);
    },

    buildKeySlots: function () {
      var box = $('key-slots');
      box.innerHTML = '';
      for (var i = 0; i < KD.CONFIG.KEYS_REQUIRED; i++) box.appendChild(document.createElement('i'));
    },

    text: function (id, value) {
      if (this.cache[id] === value) return;
      this.cache[id] = value;
      $(id).textContent = KD.tr(value);
    },

    // data: {keys, held, heldType, stamina, exhausted, prompt, area, objective, hiding, chase, locked}
    updateHUD: function (data) {
      var total = KD.CONFIG.KEYS_REQUIRED;
      this.text('key-count', data.keys + '/' + total);
      if (this.cache.slots !== data.keys) {
        this.cache.slots = data.keys;
        var slots = $('key-slots').children;
        for (var i = 0; i < slots.length; i++) slots[i].className = i < data.keys ? 'on' : '';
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
      this.text('objective', data.objective);
      $('stage').classList.toggle('chase', data.chase);
      this.text('lock-hint', data.locked || KD.IS_TOUCH ? '' : 'Klik layar untuk mengunci mouse');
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
