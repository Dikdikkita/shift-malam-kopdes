/* Orkestrasi permainan: merangkai semua sistem berdasarkan state. */
(function (KD) {
  'use strict';
  var U = KD.U, C = KD.CONFIG, S = KD.STATES;

  KD.Game = function (dom) {
    var self = this;
    this.dom = dom;
    this.events = KD.createEvents();
    this.settings = KD.Settings.load();
    this.state = new KD.StateManager(this.events);
    this.assets = KD.createAssets(dom.images, { bake: KD.IS_TOUCH });
    this.levelId = 'kopdes';
    this.level = KD.LEVELS.kopdes;
    this.loadedGroup = null;            // grup aset map yang sedang dimuat (kopdes / dapur)
    this.map = new KD.MapManager(this.level.map, this.events);
    this.nav = new KD.Navigation(this.map, this.level.map.playerStart, C.GHOST.radius);
    this.renderer = new KD.Raycaster(dom.view, this.assets, this.map);
    this.input = new KD.InputManager(dom.view);
    this.touch = KD.IS_TOUCH && KD.TouchControls ? new KD.TouchControls(this.input, this) : null;
    this.audio = new KD.AudioManager(dom.audio);
    this.player = new KD.Player(this.events);
    this.ghost = new KD.Ghost(this.map, this.nav, this.events);
    this.assistant = null;              // hanya ada di map Dapur MBG
    this.encounter = null;
    this.objective = null;              // objektif ompreng (map Dapur MBG)
    this.grab = null;
    this.items = new KD.ItemManager(this.map, this.nav, this.events);
    this.inventory = new KD.Inventory(this.items, this.events);
    this.hiding = new KD.Hiding(this.map, this.events);
    this.overlays = new KD.Overlays(dom.hideView, dom.grain);
    this.ui = new KD.UIManager(this.settings, {
      action: function (name) { self.action(name); },
      sound: function (type) { if (type === 'click') { self.audio.init(); self.audio.uiClick(); } else self.audio.uiHover(); },
      settingsChanged: function () { self.applySettings(); },
      fullscreen: function (on) { self.setFullscreen(on); }
    });
    this.cutscene = new KD.CutsceneManager({
      map: this.map, assets: this.assets, audio: this.audio, ui: this.ui, cine: dom.cine, pics: {}
    });
    this.time = 0;
    this.stateTime = 0;
    this.fade = 0;

    this.bindEvents();
    this.applySettings();
    var fit = function () { if (!self.fitPending) { self.fitPending = true; requestAnimationFrame(function () { self.fitPending = false; self.fitView(); }); } };
    window.addEventListener('resize', fit);
    window.addEventListener('orientationchange', fit);
    document.addEventListener('fullscreenchange', fit);
    this.resetWorld();
    this.ui.setMapCards(KD.Progress.get());
    this.ui.showState(this.state.current);
  };

  KD.Game.prototype = {
    bindEvents: function () {
      var self = this, e = this.events, a = this.audio;

      e.on('state:change', function (d) {
        self.stateTime = 0;
        if (self.touch) self.touch.setState(d.to);
        self.ui.showState(d.to);
        if (d.to !== S.HIDING && d.to !== S.PAUSED) self.overlays.setHiding(null);
        if (d.to === S.CAUGHT || d.to === S.GAME_OVER || d.to === S.MAIN_MENU ||
            d.to === S.ESCAPE_CUTSCENE || d.to === S.VICTORY) {
          self.input.unlock();
          self.ui.clearMessage();
        }
      });

      this.input.onLockLost = function () { self.pause(); };
      this.dom.view.addEventListener('click', function () {
        if (self.state.isGameplay() || self.state.is(S.INTRO)) self.input.lock();
      });
      // suara menu baru bisa hidup setelah interaksi pertama
      var wake = function () { a.init(); };
      window.addEventListener('pointerdown', wake);
      window.addEventListener('keydown', wake);
      // iOS hanya membuka audio setelah touchend atau click
      window.addEventListener('touchend', wake);
      window.addEventListener('click', wake);
      document.addEventListener('visibilitychange', function () { if (document.hidden) self.pause(); });

      e.on('player:step', function (d) { a.footstep(d.sprint); });
      e.on('ghost:step', function (d) {
        var s = self.spatial(d.x, d.y, 10);
        a.ghostStep(s.vol * (d.chase ? 1 : 0.75), s.pan, s.occluded);
      });
      e.on('ghost:chaseStart', function (d) {
        a.ghostDetect(self.spatial(d.x, d.y, 18));
        self.ui.message('Wowo melihatmu! LARI!', 2.2);
      });
      e.on('asisten:step', function (d) {
        var s = self.spatial(d.x, d.y, 10);
        a.ghostStep(s.vol * 0.7, s.pan, s.occluded);
      });
      e.on('asisten:chaseStart', function (d) {
        var s = self.spatial(d.x, d.y, 16), L = KD.AUDIO_LEVELS.asisten;
        a.play('asisten_detect', { vol: L.detect * Math.max(0.6, s.vol), pan: s.pan, jitter: 0.04 });
        self.ui.message('Teddy melihatmu! Jangan sampai tertangkap!', 2.2);
      });
      e.on('asisten:stun', function (d) {
        var s = self.spatial(d.x, d.y, 14);
        a.play('asisten_stun', { vol: KD.AUDIO_LEVELS.asisten.stun * Math.max(0.5, s.vol), pan: s.pan, jitter: 0.03 });
      });
      e.on('dialog:line', function (d) {
        if (U.dist(self.player.x, self.player.y, d.x, d.y) > 18) return;
        var s = self.spatial(d.x, d.y, 18), L = KD.AUDIO_LEVELS.dialog;
        self.ui.dialog(d.speaker, d.text, 2.2);
        a.play(d.speaker === 'ghost' ? 'dialog_ghost' : 'dialog_asisten', {
          vol: L[d.speaker] * Math.max(0.45, s.vol), pan: s.pan, lowpass: s.occluded ? 900 : 0, jitter: 0
        });
      });
      e.on('tray:deposit', function () { a.drop(); self.ui.message('Ompreng masuk ke mesin cuci.', 1.6); });
      e.on('tray:washed', function (d) { a.interact(); self.ui.message('Ompreng bersih (' + d.washed + '/10) sudah di tanganmu. Bawa ke mobil di dock.', 2.6); });
      e.on('tray:load', function (d) {
        a.drop();
        self.ui.message(d.loaded >= d.total ? 'Semua ompreng termuat! Naik ke mobil dan kabur.' : 'Ompreng dimuat: ' + d.loaded + '/' + d.total, 2.6);
      });
      e.on('tray:noise', function (d) {
        self.ghost.hearNoise(d.x, d.y, C.TRAY.noiseRange);
        if (self.assistant) self.assistant.hearNoise(d.x, d.y, C.TRAY.noiseRange);
      });
      e.on('door:move', function (d) { a.door(self.spatial(d.x, d.y, 12).vol, d.opening); });
      e.on('item:take', function (d) { a.pickup(d.type); });
      e.on('item:drop', function () { a.drop(); });
      e.on('item:throw', function () { a.throwItem(); });
      e.on('item:impact', function (d) {
        var s = self.spatial(d.x, d.y, 14);
        a.impact(d.type, d.first ? Math.max(0.15, s.vol) : s.vol * 0.4, s.pan);
        if (d.first) { self.ghost.hearNoise(d.x, d.y); if (self.assistant) self.assistant.hearNoise(d.x, d.y); }
      });
      e.on('hide:enter', function (d) { a.hide(d.type); });
      e.on('hide:exit', function (d) { a.hide(d.type); });
    },

    // volume, panning, dan peredaman suara berdasarkan posisi sumber
    spatial: function (x, y, range) {
      var p = this.player, d = U.dist(p.x, p.y, x, y);
      var vol = U.clamp(1 - d / range, 0, 1);
      var occluded = !this.map.lineOfSight(p.x, p.y, x, y);
      var pan = d > 0.3 ? Math.sin(U.angleDiff(p.yaw, Math.atan2(y - p.y, x - p.x))) * 0.85 : 0;
      return { vol: vol * vol * (occluded ? 0.65 : 1), pan: pan, occluded: occluded };
    },

    /* Panggung memenuhi seluruh layar (tanpa pita hitam). Kanvas render, overlay, dan sinematik dibuat sesuai
     * rasionya; perubahan kecil (<2%, mis. bilah browser) diabaikan agar buffer tidak dialokasi ulang terus. */
    fitView: function (force) {
      var stage = this.dom.view.parentNode, cw = stage.clientWidth, ch = stage.clientHeight;
      if (!cw || !ch) return;
      var aspect = U.clamp(cw / ch, C.ASPECT_MIN, C.ASPECT_MAX), quality = this.settings.quality;
      if (!force && this.fitAspect && this.fitQuality === quality && Math.abs(aspect / this.fitAspect - 1) < 0.02) return;
      var size = KD.viewSize(quality, aspect);
      if (this.renderer.w !== size.w || this.renderer.h !== size.h) this.renderer.resize(size.w, size.h);
      this.fitAspect = aspect;
      this.fitQuality = quality;
      this.overlays.setAspect(aspect);
      this.cutscene.setAspect(aspect);
    },

    applySettings: function () {
      var s = this.settings;
      this.fitView(true);
      this.audio.setVolumes(s.master / 100, s.ambient / 100);
      this.overlays.setGrain(s.quality !== 'low');
      KD.Settings.save(s);
    },

    setFullscreen: function (on) {
      var el = document.documentElement;
      var p = null;
      if (on && !document.fullscreenElement && el.requestFullscreen) p = el.requestFullscreen();
      else if (!on && document.fullscreenElement) p = document.exitFullscreen();
      if (p && p.catch) p.catch(function () { document.getElementById('set-fullscreen').checked = !!document.fullscreenElement; });
    },

    action: function (name) {
      if (this.touch && (name.indexOf('map:') === 0 || name === 'next-map' || name === 'retry')) this.touch.immersive();
      if (name === 'map-select' || name === 'new-game') this.openMapSelect();
      else if (name.indexOf('map:') === 0) this.startLevel(name.slice(4));
      else if (name === 'next-map') this.startLevel(this.level.victory.next);
      else if (name === 'retry') this.retry();
      else if (name === 'main-menu') this.toMenu();
      else if (name === 'resume') this.resume();
      else if (name === 'exit') this.exitGame();
    },

    exitGame: function () {
      var ui = this.ui;
      if (window.opener || window.history.length <= 1) window.close();
      setTimeout(function () {
        ui.notice('Browser tidak mengizinkan game menutup tab sendiri. Tutup tab ini (Ctrl+W) untuk keluar.');
      }, 250);
    },

    /* Muat aset map (gambar + audio) bila belum; aset map sebelumnya dibuang dari memori. */
    ensureLevelAssets: function (id) {
      var self = this, group = KD.LEVELS[id].assets;
      if (this.loadedGroup === group) return Promise.resolve();
      var drop = [];
      if (this.loadedGroup) drop = Object.keys(KD.ASSET_MANIFEST.groups[this.loadedGroup].audio || {});
      return KD.loadAssets(null, [group]).then(function (loaded) {
        self.audio.dropKeys(drop);
        self.audio.addRaw(loaded.audio);
        var names = { asisten_walk_a: 'asistenA', asisten_walk_b: 'asistenB', asisten_chase: 'asistenChase', asisten_stun: 'asistenStun', tray_dirty: 'trayDirty', tray_clean: 'trayClean' };
        Object.keys(loaded.images).forEach(function (k) {
          if (self.assets.bake) KD.gradeSprite(loaded.images[k]);
          if (names[k]) self.assets.sprites[names[k]] = loaded.images[k];
        });
        Object.keys(loaded.pics).forEach(function (k) { self.cutscene.ctx.pics[k] = loaded.pics[k]; });
        self.loadedGroup = group;
      });
    },

    /* Bangun ulang semua objek yang bergantung pada peta untuk level `id`. */
    loadLevel: function (id) {
      var L = KD.LEVELS[id];
      this.levelId = id;
      this.level = L;
      this.map = new KD.MapManager(L.map, this.events);
      this.nav = new KD.Navigation(this.map, L.map.playerStart, C.GHOST.radius);
      this.renderer.setMap(this.map);
      this.renderer.highlights = {};
      this.ghost = new KD.Ghost(this.map, this.nav, this.events);
      this.assistant = L.enemies.indexOf('asisten') >= 0 ? new KD.Assistant(this.map, this.nav, this.events) : null;
      this.items = new KD.ItemManager(this.map, this.nav, this.events);
      this.inventory = new KD.Inventory(this.items, this.events);
      this.hiding = new KD.Hiding(this.map, this.events);
      this.objective = L.objective === 'trays' ? new KD.TrayObjective(this.map, this.items, this.inventory, this.events) : null;
      this.encounter = this.assistant ? new KD.Encounter(this.ghost, this.assistant, this.map, this.events) : null;
      this.cutscene.ctx.map = this.map;
      this.audio.setProfile(L.audio);
      this.ui.setGameOver(L.gameOver);
      this.ui.setVictory(L.victory);
      this.resetWorld();
    },

    resetWorld: function () {
      var data = this.map.data;
      this.map.reset();
      this.player.reset(data.playerStart);
      this.ghost.reset(data.ghostStart);
      if (this.assistant) this.assistant.reset(data.assistantStart);
      if (this.encounter) this.encounter.reset();
      if (this.objective) this.objective.reset();
      this.grab = null;
      this.inventory.reset();
      this.hiding.reset();
      this.items.spawn(Math.random);
      this.input.clear();
      this.cutscene.stop();
      this.ui.clearMessage();
      this.ui.setWash(0);
      this.ui.setStruggle(0);
      this.overlays.setHiding(null);
      this.interaction = null;
      this.fade = 0;
    },


    openMapSelect: function () {
      if (!this.state.is(S.MAIN_MENU)) return;
      this.audio.init();
      this.ui.setMapCards(KD.Progress.get());
      this.state.set(S.MAP_SELECT);
    },

    /* Pilih map: muat asetnya, bangun level, lalu cutscene awal. */
    startLevel: function (id) {
      var self = this;
      if (!KD.LEVELS[id] || this.loadingLevel) return;
      if (!this.state.is(S.MAP_SELECT) && !this.state.is(S.VICTORY)) return;
      this.loadingLevel = true;
      this.audio.init();
      this.input.lock();   // dikunci saat klik pengguna; setelah pemuatan async, izin gestur bisa hilang
      this.ui.message('Memuat map…', 30);
      this.ensureLevelAssets(id).then(function () {
        self.loadingLevel = false;
        self.ui.clearMessage();
        self.loadLevel(id);
        self.state.set(S.INTRO);
        self.cutscene.startIntro(id);
      }, function () { self.loadingLevel = false; self.ui.message('Gagal memuat map.', 3); });
    },

    startPlaying: function () {
      this.cutscene.stop();
      this.state.set(S.PLAYING);
      this.fade = 1;
      this.ui.message(this.level.startMessage, 6);
    },

    retry: function () {
      if (!this.state.is(S.GAME_OVER)) return;
      this.resetWorld();
      this.startPlaying();
      this.input.lock();
    },

    toMenu: function () {
      if (this.state.set(S.MAIN_MENU)) this.resetWorld();
    },

    pause: function () {
      if (this.state.pause()) {
        this.input.unlock();
        this.input.clear();
      }
    },

    resume: function () {
      if (this.state.resume()) {
        this.input.clear();
        this.input.lock();
      }
    },

    /* ---------- Interaksi ---------- */
    findInteraction: function () {
      var p = this.player, map = this.map, exit = map.data.exit;
      if (this.objective) {
        var oi = this.objective.findInteraction(p);
        if (oi) return oi;
      }
      // pintu keluar (map dengan gembok)
      var ex = exit ? U.clamp(p.x, 4.0, 6.0) : 0, ed = exit ? U.dist(p.x, p.y, ex, exit.y) : 99;
      if (exit && ed < 1.15 && Math.abs(U.angleDiff(p.yaw, Math.atan2(exit.y + 0.2 - p.y, ex - p.x))) < 1.1) {
        var holdingKey = this.inventory.held && this.inventory.held.type === 'key';
        var text = map.exitOpen ? '[E] Keluar dari koperasi' :
          map.exitLocks >= C.KEYS_REQUIRED ? '[E] Buka pintu keluar' :
            holdingKey ? '[E] Pasang kunci ke gembok' : '[E] Buka pintu keluar';
        return { type: 'exit', prompt: text };
      }
      var spot = this.hiding.findSpot(p);
      if (spot) {
        return { type: 'hide', spot: spot, prompt: spot.type === 'lemari' ? '[E] Sembunyi di lemari' : spot.type === 'meja' ? '[E] Sembunyi di kolong meja' : '[E] Sembunyi di kolong kasur' };
      }
      var best = null, bs = Infinity;
      for (var k in map.doors) {
        var d = map.doors[k], dist = U.dist(p.x, p.y, d.x + 0.5, d.y + 0.5);
        if (dist > 1.35) continue;
        var ang = Math.abs(U.angleDiff(p.yaw, Math.atan2(d.y + 0.5 - p.y, d.x + 0.5 - p.x)));
        if (ang < 0.85 && dist + ang < bs) { bs = dist + ang; best = d; }
      }
      if (best) return { type: 'door', door: best, prompt: best.target ? '[E] Tutup pintu' : '[E] Buka pintu' };
      return null;
    },

    useInteraction: function (it) {
      if (!it || it.disabled) return;
      var map = this.map, p = this.player;
      if (it.type === 'sink' || it.type === 'car-load' || it.type === 'car-drive') {
        if (this.objective.use(it) === 'drive') this.startDrive();
        return;
      }
      if (it.type === 'hide') {
        if (this.hiding.enter(it.spot, p)) {
          this.fade = 1;
          this.overlays.setHiding(it.spot.type);
          this.state.set(S.HIDING);
        }
      } else if (it.type === 'door') {
        var d = it.door;
        // jangan menutup pintu di atas seseorang
        var occupied = function (e, r) {
          return e.x + r > d.x && e.x - r < d.x + 1 && e.y + r > d.y && e.y - r < d.y + 1;
        };
        if (d.target === 1 && (occupied(p, C.PLAYER.radius) || occupied(this.ghost, C.GHOST.radius) || (this.assistant && occupied(this.assistant, C.ASISTEN.radius)) ||
          this.items.items.some(function (i) { return i.state === 'world' && occupied(i, 0.05); }))) {
          this.ui.message('Pintunya terganjal.', 1.5);
          return;
        }
        map.setDoor(d, d.target === 0);
      } else if (it.type === 'exit') {
        this.useExit();
      }
    },

    useExit: function () {
      var map = this.map, total = C.KEYS_REQUIRED, held = this.inventory.held;
      if (map.exitOpen) { this.startEscape(); return; }
      if (map.exitLocks >= total) {
        map.exitOpen = true;
        this.audio.door(1, true);
        this.ui.message('Pintu terbuka! Tekan [E] lagi untuk keluar.', 4);
        return;
      }
      if (held && held.type === 'key') {
        this.inventory.consume();
        map.exitLocks++;
        this.audio.unlock();
        this.events.emit('exit:unlock', { count: map.exitLocks });
        this.ui.message(map.exitLocks >= total ?
          'Semua gembok terbuka (5/5). Tekan [E] untuk membuka pintu.' :
          'Gembok terbuka: ' + map.exitLocks + '/' + total + '. Cari kunci berikutnya.', 4);
        return;
      }
      this.audio.locked();
      this.ui.message('Pintu masih terkunci. Masih ada ' + (total - map.exitLocks) + ' kunci yang belum ditemukan.', 3.5);
    },

    startEscape: function () {
      this.cutscene.startEscape(this.player.camera(), this.level.id === 'kopdes');   // epilog Kopdes menyambung ke Bagian 2
      this.state.set(S.ESCAPE_CUTSCENE);
    },

    // Dapur MBG: naik Suzuki Carry dan kabur
    startDrive: function () {
      this.cutscene.startDrive(this.player.camera());
      this.state.set(S.ESCAPE_CUTSCENE);
    },

    startCaught: function () {
      var cam = this.player.camera();
      this.cutscene.startCaught(cam, this.ghost);
      this.audio.interact();
      // tertangkap tepat saat keluar dari persembunyian: state masih HIDING
      if (this.state.is(S.HIDING)) this.state.set(S.PLAYING);
      if (this.state.is(S.GRABBED)) this.endGrab();
      this.state.set(S.CAUGHT);
    },

    /* ---------- Dicengkeram Asisten ---------- */
    startGrab: function () {
      var a = this.assistant, p = this.player, L = KD.AUDIO_LEVELS.asisten;
      // Pemain keluar dari persembunyian tepat saat Asisten menunggu di depannya: state masih HIDING pada frame ini.
      // Dulu perpindahan HIDING -> GRABBED ditolak, sehingga Asisten terkunci di mode GRAB (diam, tidak menangkap).
      if (this.state.is(S.HIDING)) this.state.set(S.PLAYING);
      if (!this.state.set(S.GRABBED)) { a.abortGrab(); return false; }
      a.grab(p);
      p.sprinting = false;
      this.input.setVirtual('ShiftLeft', false);
      this.input.move = null;
      this.grab = { meter: 15, noPress: 0, summon: 0 };
      this.ui.setStruggleLabel(KD.IS_TOUCH ? 'LEPASKAN DIRI! Ketuk LEPAS berulang' : 'LEPASKAN DIRI! Tekan [E] / Spasi / klik berulang');
      this.ghost.summon(a.x, a.y);                        // jeritan memanggil Ghost
      this.audio.play('asisten_grab', { vol: L.grab, jitter: 0 });
      this.audio.interact();
      return true;
    },

    endGrab: function () {
      this.grab = null;
      this.ui.setStruggle(0);
      this.audio.setSfx('asisten_scream', 0, 0.1);
    },

    updateGrab: function (dt) {
      var g = this.grab, a = this.assistant, p = this.player, G = C.STRUGGLE, input = this.input, map = this.map;
      if (this.touch) this.touch.update(dt);
      input.consumeMouse();
      // kamera terkunci menatap Asisten; tidak bisa bergerak
      p.yaw += U.angleDiff(p.yaw, Math.atan2(a.y - p.y, a.x - p.x)) * Math.min(1, dt * 9);
      p.pitch *= 0.9;
      var presses = (input.pressed('KeyE') ? 1 : 0) + (input.pressed('Space') ? 1 : 0) + (input.pressed('Mouse0') ? 1 : 0);
      if (presses) { g.meter += G.perPress * presses; g.noPress = 0; if (navigator.vibrate && this.touch) navigator.vibrate(8); }
      else { g.noPress += dt; if (g.noPress > G.decayDelay) g.meter -= G.decay * dt; }
      g.meter = U.clamp(g.meter, 0, G.max);
      this.ui.setStruggle(g.meter);
      this.ui.overlay(0.12 + 0.1 * Math.sin(this.time * 14), 0, 0);

      // jeritan terus memanggil Ghost ke lokasi ini
      g.summon -= dt;
      if (g.summon <= 0) { g.summon = 2.5; this.ghost.summon(a.x, a.y); }

      map.update(dt);
      this.items.update(dt);
      a.update(dt, p);
      if (this.ghost.update(dt, p)) { this.startCaught(); return; }   // Ghost tiba lebih dulu: tertangkap

      if (g.meter >= G.max) {
        a.release();                      // Asisten pingsan 4 detik dan berhenti menjerit
        this.endGrab();
        this.ui.overlay(0, 0, 0);
        this.fade = 0.6;
        this.state.set(this.ghost.mode === 'CHASE' ? S.CHASE : S.PLAYING);
        this.ui.message('Lepas! Teddy pingsan sebentar. Wowo menuju ke sini, lari atau sembunyi!', 3.5);
        this.updateHUD();
        return;
      }
      this.updateHUD();
    },

    /* ---------- Update ---------- */
    update: function (dt) {
      var st = this.state, input = this.input;
      this.stateTime += dt;
      if (!st.is(S.PAUSED)) {
        this.time += dt;
        this.map.updateLight(this.time);
      }

      // Esc / P
      if (input.pressed('Escape') || input.pressed('KeyP')) {
        if (!this.ui.closePanel()) {
          // jeda singkat: sebagian browser mengirim Esc setelah pointer lock lepas
          if (st.is(S.PAUSED)) { if (this.stateTime > 0.3) this.resume(); }
          else this.pause();
        }
      }

      switch (st.current) {
        case S.INTRO: this.updateIntro(dt); break;
        case S.PLAYING:
        case S.CHASE:
        case S.HIDING: this.updateGameplay(dt); break;
        case S.GRABBED: this.updateGrab(dt); break;
        case S.CAUGHT:
          if (this.cutscene.updateCaught(dt)) {
            this.ui.overlay(0, 0, 0);
            st.set(S.GAME_OVER);
          }
          break;
        case S.ESCAPE_CUTSCENE:
          this.map.update(dt);
          if (this.cutscene.type === 'drive' ? this.cutscene.updateDrive(dt) : this.cutscene.updateEscape(dt)) {
            this.ui.overlay(0, 0, 0);
            this.ui.subtitle('');
            KD.Progress.mark(this.level.id);
            this.audio.setSfx('carry_loop', 0, 0.2);
            st.set(S.VICTORY);
          }
          break;
        case S.VICTORY:
          // otomatis kembali ke Main Menu
          if (this.stateTime > 120) this.toMenu();
          break;
      }

      this.ui.update(st.is(S.PAUSED) ? 0 : dt);
      this.updateAudio(dt);
      input.endFrame();
    },

    updateIntro: function (dt) {
      var skip = this.stateTime > 0.6 && (this.input.pressed('Space') || this.input.pressed('Enter') || this.input.pressed('KeyE'));
      // cutscene punya waktu sendiri sehingga lanjut dengan benar setelah pause
      if (this.cutscene.updateIntro(dt) || skip) this.startPlaying();
    },

    updateGameplay: function (dt) {
      var st = this.state, input = this.input, p = this.player, map = this.map;
      if (this.touch) this.touch.update(dt);
      var mouse = input.consumeMouse(), sens = this.settings.sensitivity / 100;

      if (this.fade > 0) {
        this.fade = Math.max(0, this.fade - dt * 2);
        this.ui.overlay(0, this.fade, 0);
      }

      if (p.hidden) {
        this.hiding.update(dt, p, mouse.x, mouse.y, sens);
        this.interaction = { type: 'unhide', prompt: '[E] Keluar' };
        if (input.pressed('KeyE')) {
          this.hiding.exit(p);
          this.overlays.setHiding(null);
          this.fade = 1;
          this.interaction = null;
        }
      } else {
        p.look(mouse.x, mouse.y, sens);
        p.update(dt, input, map);
        this.interaction = this.findInteraction();

        if (input.pressed('KeyF')) {
          var item = this.items.findPickup(p);
          if (this.inventory.held) this.ui.message('Hanya bisa membawa satu item. [G] untuk menjatuhkan.', 2.5);
          else if (item) {
            this.inventory.take(item);
            if (item.type === 'key') this.ui.message('Kunci diambil. Bawa ke pintu keluar.', 3);
          }
        }
        if (input.pressed('KeyG')) this.inventory.drop(p);
        if (input.pressed('KeyQ')) this.inventory.throwItem(p);
        if (input.pressed('KeyE')) {
          this.useInteraction(this.interaction);
          if (!st.isGameplay()) return;
        }
        // berjalan menembus pintu keluar yang sudah terbuka
        if (map.data.exit && map.exitOpen && p.y > map.data.exit.y - C.PLAYER.radius - 0.08 && p.x > 4 && p.x < 6 && input.isDown('KeyW')) {
          this.startEscape();
          return;
        }
      }

      map.update(dt);
      this.items.update(dt);
      if (this.objective) this.objective.update(dt, input.isDown('KeyE'), p);

      if (this.ghost.update(dt, p)) { this.startCaught(); return; }
      if (this.assistant) {
        var grabbed = this.assistant.update(dt, p);
        this.encounter.update(dt, p);
        if (grabbed) { if (this.startGrab()) return; }
        // jaring pengaman: mode GRAB tanpa state GRABBED tidak boleh bertahan (Asisten akan membeku)
        else if (this.assistant.mode === 'GRAB' && !this.state.is(S.GRABBED)) this.assistant.abortGrab();
      }

      // state mengikuti kondisi pemain dan musuh yang mengejar
      var chasing = this.ghost.mode === 'CHASE' || (this.assistant && this.assistant.mode === 'CHASE');
      st.set(p.hidden ? S.HIDING : chasing ? S.CHASE : S.PLAYING);
      this.updateHUD();
    },

    /* ---------- Penanda benda yang bisa diinteraksi (mesin cuci, mobil) ---------- */
    // Sasaran saat ini dari objektif ompreng; null di map tanpa objektif atau saat bersembunyi
    guide: function () {
      return this.objective && !this.player.hidden ? this.objective.guide(this.player) : null;
    },

    // Data panah navigasi HUD: arah relatif terhadap pandangan pemain dan jarak (petak ~ meter)
    navTarget: function () {
      var g = this.guide(), p = this.player;
      if (!g) return null;
      return { rel: U.angleDiff(p.yaw, Math.atan2(g.y - p.y, g.x - p.x)), dist: U.dist(p.x, p.y, g.x, g.y), label: g.label };
    },

    // Kekuatan highlight per tag: berdenyut; paling terang saat pemain sudah di jangkauan interaksi
    updateHighlights: function () {
      var g = this.guide(), hl = this.renderer.highlights;
      hl.sink = 0; hl.car = 0;
      if (!g) return;
      var pulse = 0.5 + 0.5 * Math.sin(this.time * 5);
      var ready = this.interaction && !this.interaction.disabled && (this.interaction.type === 'sink' || this.interaction.type === 'car-load' || this.interaction.type === 'car-drive');
      hl[g.id] = ready ? 0.85 + 0.15 * pulse : 0.3 + 0.35 * pulse;
    },

    updateHUD: function () {
      var p = this.player, held = this.inventory.held, map = this.map;
      var prompt = this.interaction ? this.interaction.prompt : '';
      if (!p.hidden) {
        var item = this.items.findPickup(p);
        if (item) {
          var take = held ? 'Tangan penuh: ' + this.items.name(item) : '[F] Ambil ' + this.items.name(item);
          prompt = prompt ? prompt + '   ·   ' + take : take;
        }
      }
      var objective = this.objective ? this.objective.objective() :
        map.exitLocks >= C.KEYS_REQUIRED ? 'Keluar lewat pintu utama!' :
          held && held.type === 'key' ? 'Bawa kunci ke pintu keluar (Area Kasir)' : 'Temukan kunci';
      if (this.objective) this.ui.setWash(this.objective.washing ? this.objective.washTimer / C.TRAY.washTime : 0);
      if (this.touch) {
        this.touch.setContext({
          hiding: p.hidden, held: !!held,
          nearItem: !p.hidden && !held && !!this.items.findPickup(p),
          interact: !!this.interaction
        });
      }
      this.ui.updateHUD({
        keys: map.exitLocks,
        progress: this.objective ? this.objective.hud() : undefined,
        held: held ? this.items.name(held) : null,
        heldType: held ? held.type : null,
        stamina: p.stamina,
        exhausted: p.exhausted,
        prompt: prompt,
        area: map.areaAt(p.x, p.y).name,
        objective: objective,
        hiding: p.hidden,
        nav: this.navTarget(),
        chase: this.ghost.mode === 'CHASE' || (this.assistant && this.assistant.mode === 'CHASE') || this.state.is(S.GRABBED),
        locked: this.input.locked()
      });
    },

    updateAudio: function (dt) {
      var st = this.state, p = this.player, g = this.ghost;
      var params = { scene: 'silent', proximity: 0, buzz: 0 };
      if (st.is(S.MAIN_MENU, S.MAP_SELECT, S.GAME_OVER)) { params.scene = 'menu'; params.buzz = 0.4; }
      else if (st.is(S.PAUSED)) params.scene = 'paused';
      else if (st.is(S.INTRO)) { params.scene = 'menu'; params.buzz = 0.6; }
      else if (st.isGameplay()) {
        params.scene = 'game';
        params.proximity = U.clamp(1 - U.dist(p.x, p.y, g.x, g.y) / 9, 0, 1);
        var lamps = this.map.lamps, buzz = 0;
        for (var i = 0; i < lamps.length; i++) {
          var near = 1 - U.dist(p.x, p.y, lamps[i].x, lamps[i].y) / 4;
          if (near > 0) buzz = Math.max(buzz, near * this.map.channels[lamps[i].ch]);
        }
        params.buzz = buzz;
        params.hiding = p.hidden;
        var aChase = !!this.assistant && (this.assistant.mode === 'CHASE' || this.assistant.mode === 'GRAB');
        params.chasing = g.mode === 'CHASE' || aChase;       // musik pengejaran untuk kedua musuh
        params.ghostChase = g.mode === 'CHASE';              // loop suara Ghost hanya untuk Ghost
        params.exhausted = p.exhausted;
        if (this.assistant) {
          var as = this.spatial(this.assistant.x, this.assistant.y, 14);
          params.asistenVol = as.vol; params.asistenPan = as.pan; params.asistenOccluded = as.occluded;
          params.asistenPatrol = this.assistant.mode === 'PATROL' || this.assistant.mode === 'SEARCH_LOOK';
        }
        var gs = this.spatial(g.x, g.y, 16);
        params.ghostVol = gs.vol;
        params.ghostPan = gs.pan;
        params.ghostOccluded = gs.occluded;
      }
      // loop efek: cuci ompreng di bak, dan jeritan Asisten saat mencengkeram
      var AL = KD.AUDIO_LEVELS, washing = this.objective && st.isGameplay() && this.objective.washing;
      var sk = this.map.data.sink ? this.spatial(this.map.data.sink.x, this.map.data.sink.y, 12) : null;
      this.audio.setSfx('wash', washing ? AL.dapur.wash * Math.max(0.5, sk ? sk.vol * 1.6 : 1) : 0, 0.15, sk ? sk.pan : 0);
      this.audio.setSfx('asisten_scream', st.is(S.GRABBED) ? AL.asisten.scream : 0, 0.12, 0);
      this.audio.update(dt, params);
    },

    /* ---------- Render ---------- */
    assistantSprite: function () {
      var as = this.assistant, sp = this.assets.sprites, m = as.mode;
      // tanpa gambar Asisten, sprite Ghost dipakai sebagai placeholder
      var A = sp.asistenA || sp.ghost0, B = sp.asistenB || sp.ghost1, CH = sp.asistenChase || sp.ghostFace, ST = sp.asistenStun || sp.ghost1;
      var img = m === 'STUN' ? ST : (m === 'CHASE' || m === 'GRAB') ? CH : Math.sin(as.animTime * 4) > 0 ? A : B;
      var sway = m === 'GRAB' ? Math.sin(as.animTime * 55) * 0.02 : m === 'CHASE' ? Math.sin(as.animTime * 41) * 0.012 : 0;
      return {
        x: as.x - Math.sin(as.facing) * sway, y: as.y + Math.cos(as.facing) * sway,
        z: m === 'STUN' ? 0 : Math.abs(Math.sin(as.animTime * 5)) * 0.012, w: 0.44, h: 0.88,
        img: img, glow: m === 'CHASE' || m === 'GRAB' ? 0.2 : 0.08, alpha: 1
      };
    },

    worldSprites: function () {
      var out = [], items = this.items.items, a = this.assets.sprites;
      var pulse = 0.55 + Math.sin(this.time * 4) * 0.25;
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        if (it.state !== 'world') continue;
        if (it.type === 'key') out.push({ x: it.x, y: it.y, z: it.z + 0.01, w: 0.18, h: 0.18, img: a.key, glow: pulse });
        else if (it.type === 'tray_dirty' || it.type === 'tray_clean') out.push({ x: it.x, y: it.y, z: it.z, w: 0.36, h: 0.27, img: it.type === 'tray_dirty' ? a.trayDirty : a.trayClean, glow: it.type === 'tray_clean' ? 0.2 : 0.1 });
        else if (it.type === 'can') out.push({ x: it.x, y: it.y, z: it.z, w: 0.09, h: 0.14, img: a.can, glow: 0.12 });
        else out.push({ x: it.x, y: it.y, z: it.z, w: 0.1, h: 0.2, img: a.bottle, glow: 0.12 });
      }
      return out;
    },

    // Panah cyan yang melayang dan naik-turun di atas sasaran (selalu terlihat dari jauh, tidak tertutup furnitur rendah)
    guideMarker: function () {
      var g = this.guide(), img = this.assets.sprites.marker;
      if (!g || !img) return null;
      return { x: g.x, y: g.y, z: g.z + Math.sin(this.time * 3.2) * 0.025, w: 0.22, h: 0.3, img: img, glow: 1.1, alpha: 0.95 };
    },

    ghostSprite: function () {
      var g = this.ghost;
      var frame = Math.sin(g.animTime * (g.mode === 'CHASE' ? 11 : 4)) > 0 ? 'ghost0' : 'ghost1';
      // saat mengejar, sosok bergetar tipis agar gambar diam terasa menerjang
      var sway = g.mode === 'SEARCH_LOOK' ? Math.sin(g.animTime * 3) * 0.07 :
        g.mode === 'CHASE' ? Math.sin(g.animTime * 41) * 0.012 : 0;
      return {
        x: g.x - Math.sin(g.facing) * sway, y: g.y + Math.cos(g.facing) * sway,
        z: 0.015 + Math.sin(g.animTime * 2.6) * 0.012, w: 0.44, h: 0.88,
        img: this.assets.sprites[g.mode === 'CHASE' ? 'ghostFace' : frame],
        glow: g.mode === 'CHASE' ? 0.28 : 0.1, alpha: 0.96
      };
    },

    menuCamera: function () {
      var t = this.time, c = this.level.menu.cam;
      return {
        x: c.x + Math.sin(t * 0.11) * 0.5, y: c.y, z: 0.55,
        yaw: c.yaw + Math.sin(t * 0.17) * 0.28, pitch: 0, flash: 0.15
      };
    },

    render: function () {
      var st = this.state.current, cam, sprites;
      var view = st === S.PAUSED ? this.state.resumeTo : st;
      if (st === S.GAME_OVER || st === S.VICTORY) return;
      this.renderer.highlights.sink = 0; this.renderer.highlights.car = 0;   // hanya menyala saat bermain

      if (view === S.MAIN_MENU || view === S.MAP_SELECT) {
        cam = this.menuCamera();
        sprites = [];
        // sesekali sosok muncul di ujung lorong saat lampu berkedip
        var ap = this.level.menu.apparition;
        if (this.time % 13 > 11.8 && this.map.channels[2] < 0.5) {
          sprites.push({ x: ap.x, y: ap.y, z: 0, w: 0.45, h: 0.9, img: this.assets.sprites.ghost0, glow: 0.25 });
        }
      } else if (view === S.INTRO) {
        cam = this.cutscene.introCam;
        if (!cam) return;
        sprites = this.cutscene.introSprites();
      } else if (view === S.CAUGHT) {
        cam = this.cutscene.caughtCam;
        if (!cam) return;
        sprites = [this.cutscene.ghostSprite];
      } else if (view === S.ESCAPE_CUTSCENE) {
        cam = this.cutscene.escapeCam;
        if (!cam) return;
        sprites = [];
      } else {
        cam = this.player.hidden ? this.hiding.camera() : this.player.camera();
        if (view === S.GRABBED) {                       // kamera bergetar saat dicengkeram
          var gs = 0.012 + (this.grab ? (100 - this.grab.meter) / 100 : 0) * 0.02;
          cam = { x: cam.x + (Math.random() - 0.5) * gs, y: cam.y + (Math.random() - 0.5) * gs, z: cam.z + (Math.random() - 0.5) * gs, yaw: cam.yaw, pitch: cam.pitch, flash: cam.flash };
        }
        sprites = this.worldSprites();
        this.updateHighlights();
        var mk = this.guideMarker();
        if (mk) sprites.push(mk);
        sprites.push(this.ghostSprite());
        if (this.assistant) sprites.push(this.assistantSprite());
      }
      this.renderer.render(cam, sprites);

      var shake = view === S.CAUGHT ? this.cutscene.shake : 0;
      this.dom.view.style.transform = shake ?
        'translate(' + ((Math.random() - 0.5) * shake * 2.4).toFixed(2) + '%,' + ((Math.random() - 0.5) * shake * 2.4).toFixed(2) + '%) scale(1.04)' : '';
    }
  };
})(window.KD = window.KD || {});
