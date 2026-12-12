/* Asisten (map Dapur MBG): berpatroli dan mengejar seperti Ghost, tetapi tidak membunuh.
 * Bila menangkap pemain ia menjerit memanggil Ghost; pemain harus berontak untuk lepas, lalu Asisten pingsan sebentar.
 * Memakai ulang logika patroli/kejar/cari milik Ghost. Tidak ada tabrakan antar-musuh: Ghost dan Asisten saling menembus. */
(function (KD) {
  'use strict';
  var C = KD.CONFIG;

  KD.Assistant = function (map, nav, events, rnd) {
    KD.Ghost.call(this, map, nav, events, rnd, { cfg: C.ASISTEN, evp: 'asisten', start: map.data.assistantStart, waypoints: 'assistantWaypoints' });
  };
  KD.Assistant.prototype = Object.create(KD.Ghost.prototype);
  KD.Assistant.prototype.constructor = KD.Assistant;

  var base = KD.Ghost.prototype;

  KD.Assistant.prototype.reset = function (start) {
    base.reset.call(this, start || this.map.data.assistantStart);
    this.stun = 0;
    this.grabCooldown = 0;
  };

  /* Saat mencengkeram atau pingsan, suara (air, barang jatuh) dan jeritan tidak boleh mengubah mode:
   * sebelumnya hearNoise() menimpa mode GRAB/STUN sehingga cengkeraman putus di tengah jalan. */
  KD.Assistant.prototype.hearNoise = function (x, y, range) {
    if (this.mode === 'GRAB' || this.mode === 'STUN') return false;
    return base.hearNoise.call(this, x, y, range);
  };
  KD.Assistant.prototype.summon = function (x, y) {
    if (this.mode === 'GRAB' || this.mode === 'STUN') return false;
    return base.summon.call(this, x, y);
  };

  /* Batalkan cengkeraman yang tidak lagi punya pasangan di Game (mis. state gagal berpindah ke GRABBED).
   * Tanpa ini Asisten tertahan di mode GRAB selamanya: tidak bergerak dan tidak bisa menangkap. */
  KD.Assistant.prototype.abortGrab = function () {
    if (this.mode !== 'GRAB') return false;
    this.grabCooldown = C.ASISTEN.grabCooldown;
    this.idle = 0;
    this.seeTimer = 0;
    this.lostTimer = 0;
    this.startLook();
    return true;
  };

  KD.Assistant.prototype.canCatch = function () {
    return this.grabCooldown <= 0 && this.mode !== 'STUN' && this.mode !== 'GRAB';
  };

  /* Mengembalikan true bila pemain tertangkap (cengkeram) pada frame ini. */
  KD.Assistant.prototype.update = function (dt, player) {
    this.grabCooldown = Math.max(0, this.grabCooldown - dt);
    if (this.mode === 'STUN') {
      this.animTime += dt;
      this.visible = false;
      this.stun -= dt;
      if (this.stun <= 0) {            // pulih: melihat sekeliling dulu sebelum berpatroli lagi
        this.grabCooldown = C.ASISTEN.grabCooldown;
        this.idle = 0;
        this.startLook();
      }
      return false;
    }
    if (this.mode === 'GRAB') { this.animTime += dt; return false; }
    return base.update.call(this, dt, player);
  };

  // Mencengkeram pemain: berdiri tepat di depannya (menembus jarak yang tersedia)
  KD.Assistant.prototype.grab = function (player) {
    this.mode = 'GRAB';
    this.path = [];
    this.target = null;
    var ang = Math.atan2(this.y - player.y, this.x - player.x);
    for (var r = 0.62; r >= 0.3; r -= 0.04) {
      var x = player.x + Math.cos(ang) * r, y = player.y + Math.sin(ang) * r;
      if (!this.map.isBlocked(x, y, 0.1)) { this.x = x; this.y = y; break; }
    }
    this.facing = Math.atan2(player.y - this.y, player.x - this.x);
  };

  // Pemain berhasil lepas: pingsan beberapa detik dan berhenti menjerit
  KD.Assistant.prototype.release = function () {
    this.mode = 'STUN';
    this.stun = C.ASISTEN.stunTime;
    this.seeTimer = 0;
    this.lostTimer = 0;
    this.events.emit('asisten:stun', { x: this.x, y: this.y });
  };
})(window.KD = window.KD || {});
