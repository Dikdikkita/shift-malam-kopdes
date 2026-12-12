/* Hiding System: lemari, kolong kasur, dan kolong meja (pandangan 360 derajat). */
(function (KD) {
  'use strict';
  var U = KD.U;

  // yaw: batas melirik ke kiri/kanan dari arah awal. Infinity = putar bebas 360 derajat (kolong meja terbuka ke segala arah,
  // di antara kaki meja, sehingga pemain bisa menoleh ke semua sisi).
  var LIMITS = { lemari: { yaw: 0.42, pitch: 0.1 }, kasur: { yaw: 0.75, pitch: 0.06 }, meja: { yaw: Infinity, pitch: 0.28 } };

  KD.Hiding = function (map, events) {
    this.map = map;
    this.events = events;
    this.reset();
  };

  KD.Hiding.prototype = {
    reset: function () {
      this.spot = null;
      this.saved = null;
      this.yawOffset = 0;
      this.pitch = 0;
      this.time = 0;
    },

    // Tempat sembunyi di depan pemain yang cukup dekat
    findSpot: function (p) {
      var best = null, bs = Infinity;
      var spots = this.map.hideSpots;
      for (var i = 0; i < spots.length; i++) {
        var s = spots[i];
        var nx = U.clamp(p.x, s.x0, s.x1), ny = U.clamp(p.y, s.y0, s.y1);
        var d = U.dist(p.x, p.y, nx, ny);
        if (d > 0.75) continue;
        var ang = Math.abs(U.angleDiff(p.yaw, Math.atan2(ny - p.y, nx - p.x)));
        if (ang > 1.15) continue;
        if (d + ang * 0.4 < bs) { bs = d + ang * 0.4; best = s; }
      }
      return best;
    },

    enter: function (spot, player) {
      if (this.spot) return false;
      this.spot = spot;
      this.saved = { x: player.x, y: player.y };
      this.yawOffset = 0;
      this.pitch = 0;
      this.time = 0;
      player.hidden = true;
      player.sprinting = false;
      player.moving = false;
      player.bobAmp = 0;
      this.events.emit('hide:enter', { type: spot.type });
      return true;
    },

    exit: function (player) {
      if (!this.spot) return false;
      var spot = this.spot;
      player.x = this.saved.x;
      player.y = this.saved.y;
      player.yaw = spot.cam.yaw;
      player.pitch = 0;
      player.hidden = false;
      this.spot = null;
      this.events.emit('hide:exit', { type: spot.type });
      return true;
    },

    // Tidak bisa bergerak, hanya melirik dalam batas tertentu; stamina pulih
    update: function (dt, player, mx, my, sensitivity) {
      if (!this.spot) return;
      this.time += dt;
      var lim = LIMITS[this.spot.type], k = 0.0018 * sensitivity;
      this.yawOffset += mx * k;
      if (lim.yaw === Infinity) {
        // putaran penuh: jaga sudut tetap dalam (-PI, PI] agar tidak membesar tanpa batas
        if (this.yawOffset > Math.PI) this.yawOffset -= Math.PI * 2;
        else if (this.yawOffset < -Math.PI) this.yawOffset += Math.PI * 2;
      } else this.yawOffset = U.clamp(this.yawOffset, -lim.yaw, lim.yaw);
      this.pitch = U.clamp(this.pitch - my * k * 0.6, -lim.pitch, lim.pitch);
      player.stamina = Math.min(KD.CONFIG.PLAYER.staminaMax, player.stamina + KD.CONFIG.PLAYER.regen * dt);
      if (player.stamina >= KD.CONFIG.PLAYER.recoverTo) player.exhausted = false;
    },

    camera: function () {
      var c = this.spot.cam;
      return {
        x: c.x, y: c.y,
        z: c.z + Math.sin(this.time * 2.2) * 0.003, // napas
        yaw: c.yaw + this.yawOffset,
        pitch: this.pitch,
        flash: 0.9, // mata menyesuaikan diri dengan gelap
        // lemari: bagian dalam tidak digambar (overlay pintu). Meja justru digambar utuh: sisi bawah papan dan kaki meja
        // terlihat dari kolong ke segala arah, jadi tidak ada overlay statis yang ikut berputar.
        skipOwner: this.spot.type === 'lemari' ? this.spot.id : null
      };
    }
  };
})(window.KD = window.KD || {});
