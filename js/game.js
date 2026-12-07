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
    this.map = new KD.MapManager(KD.MAP_DATA, this.events);
    this.nav = new KD.Navigation(this.map, KD.MAP_DATA.playerStart, C.GHOST.radius);
    this.renderer = new KD.Raycaster(dom.view, this.assets, this.map);
    this.input = new KD.InputManager(dom.view);
    this.touch = KD.IS_TOUCH && KD.TouchControls ? new KD.TouchControls(this.input, this) : null;
    this.audio = new KD.AudioManager(dom.audio);
    this.player = new KD.Player(this.events);
    this.ghost = new KD.Ghost(this.map, this.nav, this.events);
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
      map: this.map, assets: this.assets, audio: this.audio, ui: this.ui, cine: dom.cine
    });
    this.time = 0;
    this.stateTime = 0;
    this.fade = 0;

    this.bindEvents();
    this.applySettings();
    this.resetWorld();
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
        self.ui.message('Dia melihatmu! LARI!', 2.2);
      });
      e.on('door:move', function (d) { a.door(self.spatial(d.x, d.y, 12).vol, d.opening); });
      e.on('item:take', function (d) { a.pickup(d.type); });
      e.on('item:drop', function () { a.drop(); });
      e.on('item:throw', function () { a.throwItem(); });
      e.on('item:impact', function (d) {
        var s = self.spatial(d.x, d.y, 14);
        a.impact(d.type, d.first ? Math.max(0.15, s.vol) : s.vol * 0.4, s.pan);
        if (d.first) self.ghost.hearNoise(d.x, d.y);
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

    applySettings: function () {
      var s = this.settings, q = C.QUALITY[s.quality];
      if (this.renderer.w !== q.w) this.renderer.resize(q.w, q.h);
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
      if (this.touch && (name === 'new-game' || name === 'retry')) this.touch.immersive();
      if (name === 'new-game') this.newGame();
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

    resetWorld: function () {
      var data = this.map.data;
      this.map.reset();
      this.player.reset(data.playerStart);
      this.ghost.reset(data.ghostStart);
      this.inventory.reset();
      this.hiding.reset();
      this.items.spawn(Math.random);
      this.input.clear();
      this.cutscene.stop();
      this.ui.clearMessage();
      this.overlays.setHiding(null);
      this.interaction = null;
      this.fade = 0;
    },

    newGame: function () {
      if (!this.state.is(S.MAIN_MENU)) return;
      this.audio.init();
      this.resetWorld();
      this.state.set(S.INTRO);
      this.cutscene.startIntro();
      this.input.lock();
    },

    startPlaying: function () {
      this.cutscene.stop();
      this.state.set(S.PLAYING);
      this.fade = 1;
      this.ui.message('Cari 5 kunci. Bawa satu per satu ke pintu keluar di Area Kasir.', 6);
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
      // pintu keluar
      var ex = U.clamp(p.x, 4.0, 6.0), ed = U.dist(p.x, p.y, ex, exit.y);
      if (ed < 1.15 && Math.abs(U.angleDiff(p.yaw, Math.atan2(exit.y + 0.2 - p.y, ex - p.x))) < 1.1) {
        var holdingKey = this.inventory.held && this.inventory.held.type === 'key';
        var text = map.exitOpen ? '[E] Keluar dari koperasi' :
          map.exitLocks >= C.KEYS_REQUIRED ? '[E] Buka pintu keluar' :
            holdingKey ? '[E] Pasang kunci ke gembok' : '[E] Buka pintu keluar';
        return { type: 'exit', prompt: text };
      }
      var spot = this.hiding.findSpot(p);
      if (spot) {
        return { type: 'hide', spot: spot, prompt: spot.type === 'lemari' ? '[E] Sembunyi di lemari' : '[E] Sembunyi di kolong kasur' };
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
      if (!it) return;
      var map = this.map, p = this.player;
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
        if (d.target === 1 && (occupied(p, C.PLAYER.radius) || occupied(this.ghost, C.GHOST.radius) ||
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
      this.cutscene.startEscape(this.player.camera());
      this.state.set(S.ESCAPE_CUTSCENE);
    },

    startCaught: function () {
      var cam = this.player.camera();
      this.cutscene.startCaught(cam, this.ghost);
      this.audio.interact();
      // tertangkap tepat saat keluar dari persembunyian: state masih HIDING
      if (this.state.is(S.HIDING)) this.state.set(S.PLAYING);
      this.state.set(S.CAUGHT);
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
        case S.CAUGHT:
          if (this.cutscene.updateCaught(dt)) {
            this.ui.overlay(0, 0, 0);
            st.set(S.GAME_OVER);
          }
          break;
        case S.ESCAPE_CUTSCENE:
          this.map.update(dt);
          if (this.cutscene.updateEscape(dt)) {
            this.ui.overlay(0, 0, 0);
            st.set(S.VICTORY);
          }
          break;
        case S.VICTORY:
          // otomatis kembali ke Main Menu
          if (this.stateTime > 5) this.toMenu();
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
        if (map.exitOpen && p.y > map.data.exit.y - C.PLAYER.radius - 0.08 && p.x > 4 && p.x < 6 && input.isDown('KeyW')) {
          this.startEscape();
          return;
        }
      }

      map.update(dt);
      this.items.update(dt);

      if (this.ghost.update(dt, p)) { this.startCaught(); return; }

      // state mengikuti kondisi pemain dan Ghost
      st.set(p.hidden ? S.HIDING : this.ghost.mode === 'CHASE' ? S.CHASE : S.PLAYING);
      this.updateHUD();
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
      var objective = map.exitLocks >= C.KEYS_REQUIRED ? 'Keluar lewat pintu utama!' :
        held && held.type === 'key' ? 'Bawa kunci ke pintu keluar (Area Kasir)' : 'Temukan kunci';
      if (this.touch) {
        this.touch.setContext({
          hiding: p.hidden, held: !!held,
          nearItem: !p.hidden && !held && !!this.items.findPickup(p),
          interact: !!this.interaction
        });
      }
      this.ui.updateHUD({
        keys: map.exitLocks,
        held: held ? this.items.name(held) : null,
        heldType: held ? held.type : null,
        stamina: p.stamina,
        exhausted: p.exhausted,
        prompt: prompt,
        area: map.areaAt(p.x, p.y).name,
        objective: objective,
        hiding: p.hidden,
        chase: this.ghost.mode === 'CHASE',
        locked: this.input.locked()
      });
    },

    updateAudio: function (dt) {
      var st = this.state, p = this.player, g = this.ghost;
      var params = { scene: 'silent', proximity: 0, buzz: 0 };
      if (st.is(S.MAIN_MENU, S.GAME_OVER)) { params.scene = 'menu'; params.buzz = 0.4; }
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
        params.chasing = g.mode === 'CHASE';
        params.exhausted = p.exhausted;
        var gs = this.spatial(g.x, g.y, 16);
        params.ghostVol = gs.vol;
        params.ghostPan = gs.pan;
        params.ghostOccluded = gs.occluded;
      }
      this.audio.update(dt, params);
    },

    /* ---------- Render ---------- */
    worldSprites: function () {
      var out = [], items = this.items.items, a = this.assets.sprites;
      var pulse = 0.55 + Math.sin(this.time * 4) * 0.25;
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        if (it.state !== 'world') continue;
        if (it.type === 'key') out.push({ x: it.x, y: it.y, z: it.z + 0.01, w: 0.18, h: 0.18, img: a.key, glow: pulse });
        else if (it.type === 'can') out.push({ x: it.x, y: it.y, z: it.z, w: 0.09, h: 0.14, img: a.can, glow: 0.12 });
        else out.push({ x: it.x, y: it.y, z: it.z, w: 0.1, h: 0.2, img: a.bottle, glow: 0.12 });
      }
      return out;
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
      var t = this.time;
      return {
        x: 16.1 + Math.sin(t * 0.11) * 0.5, y: 11.3, z: 0.55,
        yaw: -Math.PI / 2 - 0.35 + Math.sin(t * 0.17) * 0.28, pitch: 0, flash: 0.15
      };
    },

    render: function () {
      var st = this.state.current, cam, sprites;
      var view = st === S.PAUSED ? this.state.resumeTo : st;
      if (st === S.GAME_OVER || st === S.VICTORY) return;

      if (view === S.MAIN_MENU) {
        cam = this.menuCamera();
        sprites = [];
        // sesekali sosok muncul di ujung lorong saat lampu berkedip
        if (this.time % 13 > 11.8 && this.map.channels[2] < 0.5) {
          sprites.push({ x: 16.1, y: 3.4, z: 0, w: 0.45, h: 0.9, img: this.assets.sprites.ghost0, glow: 0.25 });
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
        sprites = this.worldSprites();
        sprites.push(this.ghostSprite());
      }
      this.renderer.render(cam, sprites);

      var shake = view === S.CAUGHT ? this.cutscene.shake : 0;
      this.dom.view.style.transform = shake ?
        'translate(' + ((Math.random() - 0.5) * shake * 2.4).toFixed(2) + '%,' + ((Math.random() - 0.5) * shake * 2.4).toFixed(2) + '%) scale(1.04)' : '';
    }
  };
})(window.KD = window.KD || {});
