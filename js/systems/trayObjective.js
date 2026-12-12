/* Objektif map Dapur MBG: kumpulkan 10 ompreng kotor -> masukkan ke mesin cuci -> cuci -> muat ke Suzuki Carry -> kabur.
 * Hanya menyimpan keadaan dan aturan; tampilan dan suara ditangani Game lewat event. */
(function (KD) {
  'use strict';
  var U = KD.U, C = KD.CONFIG;

  KD.TrayObjective = function (map, items, inventory, events) {
    this.map = map; this.items = items; this.inventory = inventory; this.events = events;
    this.data = map.data;
    this.total = this.data.trayCount;
    this.reset();
  };

  KD.TrayObjective.prototype = {
    reset: function () {
      this.basin = 0;      // ompreng kotor di mesin cuci
      this.washed = 0;     // ompreng yang sudah selesai dicuci (langsung berpindah ke tangan pemain)
      this.loaded = 0;     // ompreng bersih yang sudah di mobil
      this.washTimer = 0;
      this.washing = false;
      this.noiseT = 0;
    },

    done: function () { return this.loaded >= this.total; },

    // ompreng kotor yang masih di dunia atau dibawa
    dirtyLeft: function () {
      var n = 0;
      this.items.items.forEach(function (i) { if (i.type === 'tray_dirty' && (i.state === 'world' || i.state === 'held')) n++; });
      return n;
    },
    cleanAvailable: function () {
      var n = 0;
      this.items.items.forEach(function (i) { if (i.type === 'tray_clean' && (i.state === 'world' || i.state === 'held')) n++; });
      return n;
    },

    facing: function (p, x, y, tol) { return Math.abs(U.angleDiff(p.yaw, Math.atan2(y - p.y, x - p.x))) < (tol || 1.15); },
    atSink: function (p) { var s = this.data.sink; return U.dist(p.x, p.y, s.x, s.y) < s.r && this.facing(p, s.x, 1.5); },
    atCarRear: function (p) { var c = this.data.carLoad; return U.dist(p.x, p.y, c.x, c.y) < c.r && this.facing(p, 27.6, 19.05); },
    atCarDoor: function (p) { var c = this.data.carDrive; return U.dist(p.x, p.y, c.x, c.y) < c.r && this.facing(p, 30.4, 18.3); },

    /* Sasaran berikutnya untuk pemain (penanda melayang, panah navigasi, dan highlight benda yang bisa diinteraksi).
     * null bila pemain masih harus mencari ompreng kotor. {id: 'sink'|'car', x, y, z, label} */
    guide: function (p) {
      var held = this.inventory.held, D = this.data;
      if (this.done()) return { id: 'car', x: D.carDrive.x, y: 18.3, z: 0.8, label: 'Pintu mobil' };
      if (held && held.type === 'tray_clean') return { id: 'car', x: 27.6, y: D.carLoad.y, z: 0.55, label: 'Bak Suzuki Carry' };
      if (held && held.type === 'tray_dirty') return { id: 'sink', x: D.sink.x, y: 1.6, z: 0.66, label: 'Mesin cuci ompreng' };
      if (!held && this.basin > 0) return { id: 'sink', x: D.sink.x, y: 1.6, z: 0.66, label: 'Mesin cuci ompreng' };
      return null;
    },

    /* Interaksi di dekat mesin cuci / mobil; null bila tidak ada. */
    findInteraction: function (p) {
      var held = this.inventory.held;
      if (this.atSink(p)) {
        if (held && held.type === 'tray_dirty') return { type: 'sink', prompt: '[E] Masukkan ompreng ke mesin cuci' };
        if (held && held.type === 'tray_clean') return { type: 'sink', prompt: 'Ompreng bersih di tangan. Bawa ke mobil di dock.', disabled: true };
        if (held) return { type: 'sink', prompt: 'Tangan penuh', disabled: true };
        if (this.basin > 0) return { type: 'sink', prompt: 'Tahan [E] untuk mencuci (' + this.basin + ' ompreng di mesin)', hold: true };
        return { type: 'sink', prompt: 'Mesin cuci kosong. Bawa ompreng kotor ke sini.', disabled: true };
      }
      if (this.atCarRear(p)) {
        if (held && held.type === 'tray_clean') return { type: 'car-load', prompt: '[E] Muat ompreng ke mobil (' + this.loaded + '/' + this.total + ')' };
        if (held && held.type === 'tray_dirty') return { type: 'car-load', prompt: 'Ompreng ini masih kotor. Cuci dulu.', disabled: true };
        return { type: 'car-load', prompt: 'Bak mobil: ' + this.loaded + '/' + this.total + ' ompreng', disabled: true };
      }
      if (this.atCarDoor(p)) {
        if (this.done()) return { type: 'car-drive', prompt: '[E] Naik Suzuki Carry dan kabur!' };
        return { type: 'car-drive', prompt: 'Muat dulu semua ompreng bersih (' + this.loaded + '/' + this.total + ')', disabled: true };
      }
      return null;
    },

    /* Dipanggil saat E ditekan. Mengembalikan 'drive' bila pemain naik mobil. */
    use: function (it) {
      if (!it || it.disabled) return null;
      var held = this.inventory.held;
      if (it.type === 'sink' && held && held.type === 'tray_dirty') {
        this.inventory.consume();
        this.basin++;
        this.events.emit('tray:deposit', { basin: this.basin });
      } else if (it.type === 'car-load' && held && held.type === 'tray_clean') {
        this.inventory.consume();
        this.loaded++;
        this.events.emit('tray:load', { loaded: this.loaded, total: this.total });
      } else if (it.type === 'car-drive' && this.done()) {
        return 'drive';
      }
      return null;
    },

    /* Mencuci selama E ditahan di bak cuci dengan tangan kosong. */
    update: function (dt, holdE, p) {
      var can = holdE && this.basin > 0 && !this.inventory.held && this.atSink(p) && !p.hidden;
      this.washing = can;
      if (!can) { this.washTimer = Math.max(0, this.washTimer - dt * 0.5); return; }
      this.washTimer += dt;
      this.noiseT -= dt;
      if (this.noiseT <= 0) {            // air mengalir cukup berisik untuk memancing Ghost
        this.noiseT = C.TRAY.noiseEvery;
        this.events.emit('tray:noise', { x: this.data.sink.x, y: this.data.sink.y });
      }
      if (this.washTimer >= C.TRAY.washTime) {
        this.washTimer = 0;
        this.basin--;
        this.washed++;
        // Ompreng bersih langsung berada di tangan (tidak ditaruh di rak). Tangan dijamin kosong karena mencuci
        // hanya berjalan saat tidak membawa apa pun, jadi tidak ada ompreng yang menumpuk di dunia.
        var tray = this.items.add('tray_clean', { x: this.data.sink.x, y: this.data.sink.y, z: 0 });
        this.inventory.take(tray);
        this.events.emit('tray:washed', { washed: this.washed, basin: this.basin });
      }
    },

    objective: function () {
      if (this.done()) return 'Naik ke Suzuki Carry di dock dan kabur!';
      var dirty = this.dirtyLeft(), clean = this.cleanAvailable();
      if (this.basin > 0 && !this.inventory.held) return 'Cuci ompreng di mesin cuci (tahan [E]), ' + this.basin + ' menunggu';
      if (clean > 0) return 'Bawa ompreng bersih ke mobil di dock (' + this.loaded + '/' + this.total + ')';
      if (dirty > 0) return 'Kumpulkan ompreng kotor ke mesin cuci (' + dirty + ' tersisa)';
      if (this.basin > 0) return 'Cuci ompreng di mesin cuci (tahan [E])';
      return 'Cari ompreng kotor yang tersisa';
    },

    hud: function () {
      return {
        label: 'OMPRENG', count: this.loaded, total: this.total,
        sub: 'Kotor ' + this.dirtyLeft() + ' · Di mesin ' + this.basin + ' · Bersih ' + this.cleanAvailable()
      };
    }
  };
})(window.KD = window.KD || {});
