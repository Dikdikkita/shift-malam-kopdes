/* Item Manager: spawn acak, fisika jatuh/lempar, dan pencarian item yang bisa diambil. */
(function (KD) {
  'use strict';
  var U = KD.U, C = KD.CONFIG;

  var NAMES = { key: 'Kunci', can: 'Kaleng Kosong', bottle: 'Botol Kaca', tray_dirty: 'Ompreng Kotor', tray_clean: 'Ompreng Bersih' };

  KD.ItemManager = function (map, nav, events) {
    this.map = map;
    this.nav = nav;
    this.events = events;
    this.items = [];
  };

  KD.ItemManager.prototype = {
    spawn: function (rnd) {
      var data = this.map.data, map = this.map, id = 1;
      this.items = [];
      this.nextId = 1;
      // Acak daftar spawn, maksimal 1 kunci per area agar tersebar
      var pool = U.shuffle(data.traySpawns || data.keySpawns, rnd), chosen = [], used = {}, count = [];
      var want = data.traySpawns ? data.trayCount : C.KEYS_REQUIRED, per = data.traySpawns ? 2 : 1;
      for (var i = 0; i < pool.length && chosen.length < want; i++) {
        var area = map.areaAt(pool[i].x, pool[i].y).id;
        if ((used[area] || 0) >= per) continue;
        used[area] = (used[area] || 0) + 1;
        chosen.push(pool[i]);
      }
      for (var k = 0; k < chosen.length; k++) this.items.push(make(id++, data.traySpawns ? 'tray_dirty' : 'key', chosen[k]));
      data.junkSpawns.forEach(function (j) { this.items.push(make(id++, j.type, j)); }, this);
      this.nextId = id;
    },

    // item baru di tengah permainan (mis. ompreng bersih di rak)
    add: function (type, pos) {
      var it = make(this.nextId++, type, pos);
      this.items.push(it);
      return it;
    },

    keys: function () { return this.items.filter(function (i) { return i.type === 'key'; }); },
    name: function (item) { return NAMES[item.type]; },

    findPickup: function (p) {
      var best = null, bs = Infinity;
      for (var i = 0; i < this.items.length; i++) {
        var it = this.items[i];
        if (it.state !== 'world') continue;
        var d = U.dist(p.x, p.y, it.x, it.y);
        if (d > C.ITEM.pickupRange) continue;
        var ang = Math.abs(U.angleDiff(p.yaw, Math.atan2(it.y - p.y, it.x - p.x)));
        if (d > 0.55 && ang > 0.75) continue;
        if (!this.wallFree(p.x, p.y, it.x, it.y)) continue;
        var score = d + (d > 0.55 ? ang * 0.6 : 0);
        if (score < bs) { bs = score; best = it; }
      }
      return best;
    },

    // tidak bisa mengambil menembus dinding / pintu tertutup
    wallFree: function (ax, ay, bx, by) {
      for (var i = 1; i <= 10; i++) {
        var x = Math.floor(ax + (bx - ax) * i / 10), y = Math.floor(ay + (by - ay) * i / 10);
        var d = this.map.door(x, y);
        if (this.map.isWall(x, y) || (d && d.open < 0.6)) return false;
      }
      return true;
    },

    drop: function (item, p) {
      item.state = 'world';
      item.x = p.x; item.y = p.y; item.z = 0.3;
      item.vx = 0; item.vy = 0; item.vz = 0;
      item.flying = true;
      item.noisy = true;
    },

    launch: function (item, p) {
      var s = C.ITEM.throwSpeed;
      item.state = 'world';
      item.x = p.x; item.y = p.y; item.z = 0.48;
      item.vx = Math.cos(p.yaw) * s;
      item.vy = Math.sin(p.yaw) * s;
      item.vz = 0.9 + p.pitch * 5;
      item.flying = true;
      item.noisy = true;
    },

    update: function (dt) {
      for (var i = 0; i < this.items.length; i++) {
        var it = this.items[i];
        if (it.state !== 'world' || !it.flying) continue;
        var steps = Math.max(1, Math.ceil(Math.hypot(it.vx, it.vy) * dt / 0.05)), h = dt / steps;
        for (var s = 0; s < steps && it.flying; s++) this.integrate(it, h);
      }
    },

    integrate: function (it, h) {
      var map = this.map;
      var nx = it.x + it.vx * h;
      if (map.isBlocked(nx, it.y, 0.07)) { this.impact(it, Math.abs(it.vx)); it.vx *= -0.3; } else it.x = nx;
      var ny = it.y + it.vy * h;
      if (map.isBlocked(it.x, ny, 0.07)) { this.impact(it, Math.abs(it.vy)); it.vy *= -0.3; } else it.y = ny;
      it.vz -= C.ITEM.gravity * h;
      it.z = Math.min(0.9, it.z + it.vz * h);
      if (it.z <= 0) {
        it.z = 0;
        this.impact(it, Math.abs(it.vz) + 1);
        if (Math.abs(it.vz) < 0.9) this.settle(it);
        else { it.vz = -it.vz * 0.3; it.vx *= 0.5; it.vy *= 0.5; }
      }
    },

    impact: function (it, strength) {
      if (strength < 0.8) return;
      var first = it.noisy;
      it.noisy = false;
      this.events.emit('item:impact', { x: it.x, y: it.y, type: it.type, first: first });
    },

    // Jamin item selalu bisa diambil lagi
    settle: function (it) {
      it.flying = false;
      it.vx = it.vy = it.vz = 0;
      var node = this.nav.nearestNode(it.x, it.y);
      if (node >= 0) {
        var p = this.nav.point(node);
        if (U.dist(p.x, p.y, it.x, it.y) > 0.6) { it.x = p.x; it.y = p.y; }
      }
      // jangan tertinggal di ambang pintu: daun pintu bisa menutupinya
      var door = this.map.door(Math.floor(it.x), Math.floor(it.y));
      if (!door) return;
      if (door.horizontal) it.y = it.y < door.y + 0.5 ? door.y - 0.12 : door.y + 1.12;
      else it.x = it.x < door.x + 0.5 ? door.x - 0.12 : door.x + 1.12;
    }
  };

  function make(id, type, pos) {
    return { id: id, type: type, x: pos.x, y: pos.y, z: pos.z || 0, vx: 0, vy: 0, vz: 0, state: 'world', flying: false, noisy: false };
  }
})(window.KD = window.KD || {});
