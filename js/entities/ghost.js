/* Ghost AI.
 * PATROL -> CHASE (terlihat: jarak + FOV + line of sight)
 * CHASE -> SEARCH_MOVE (menuju posisi terakhir) -> SEARCH_LOOK (3-5 dtk) -> PATROL
 * Ghost hanya tahu posisi pemain lewat penglihatan (atau bunyi barang jatuh). */
(function (KD) {
  'use strict';
  var U = KD.U, C = KD.CONFIG;

  /* opts (opsional, dipakai Asisten): {cfg, evp (awalan event), start, waypoints (nama field data)} */
  KD.Ghost = function (map, nav, events, rnd, opts) {
    opts = opts || {};
    this.map = map;
    this.nav = nav;
    this.events = events;
    this.rnd = rnd || Math.random;
    this.cfg = opts.cfg || C.GHOST;
    this.evp = opts.evp || 'ghost';
    this.waypointKey = opts.waypoints || 'waypoints';
    this.reset(opts.start || map.data.ghostStart);
  };

  KD.Ghost.prototype = {
    reset: function (start) {
      this.x = start.x;
      this.y = start.y;
      this.facing = start.yaw || 0;
      this.mode = 'PATROL';
      this.path = [];
      this.target = null;
      this.lastSeen = null;
      this.seeTimer = 0;
      this.lostTimer = 0;
      this.searchTimer = 0;
      this.searchBase = 0;
      this.moveTime = 0;
      this.repath = 0;
      this.idle = this.cfg.startDelay;
      this.boost = 1;
      this.stepDist = 0;
      this.stuckTimer = 0;
      this.stuckPos = { x: this.x, y: this.y };
      this.animTime = 0;
      this.chaseCooldown = 0;
      this.visible = false;
    },

    canSee: function (p) {
      if (p.hidden) return false;
      var G = this.cfg;
      var dx = p.x - this.x, dy = p.y - this.y;
      var d = Math.hypot(dx, dy);
      if (d > G.viewRange) return false;
      if (d > 0.05 && Math.abs(U.angleDiff(this.facing, Math.atan2(dy, dx))) > G.fov / 2) return false;
      return this.map.lineOfSight(this.x, this.y, p.x, p.y);
    },

    // range (opsional): jangkauan dengar khusus untuk suara ini (mis. suara air saat mencuci lebih pelan)
    hearNoise: function (x, y, range) {
      if (this.mode === 'CHASE') return false;
      if (U.dist(this.x, this.y, x, y) > (range || this.cfg.hearRange)) return false;
      this.idle = 0;
      this.goSearch({ x: x, y: y });
      return true;
    },

    // Dipanggil dari luar (jeritan Asisten): menuju lokasi itu sedikit lebih cepat dari biasanya
    summon: function (x, y) {
      if (this.mode === 'CHASE') return false;
      this.idle = 0;
      this.goSearch({ x: x, y: y });
      this.boost = 1.35;
      return true;
    },

    // true bila boleh menangkap pemain pada frame ini (Asisten memakai cooldown)
    canCatch: function () { return true; },

    goSearch: function (pos) {
      this.boost = 1;
      this.mode = 'SEARCH_MOVE';
      this.target = { x: pos.x, y: pos.y };
      this.path = this.nav.findPath(this.x, this.y, pos.x, pos.y);
      this.moveTime = 0;
      this.seeTimer = 0;
    },

    startLook: function () {
      var G = this.cfg;
      this.boost = 1;
      this.mode = 'SEARCH_LOOK';
      this.path = [];
      this.searchTimer = G.searchMin + this.rnd() * (G.searchMax - G.searchMin);
      this.searchBase = this.facing;
      this.events.emit(this.evp + ':searchStart', { x: this.x, y: this.y });
    },

    startPatrol: function () {
      this.mode = 'PATROL';
      this.path = [];
      this.target = null;
      this.lastSeen = null;
    },

    pickWaypoint: function () {
      var pts = this.map.data[this.waypointKey] || this.map.data.waypoints;
      var here = this.map.areaAt(this.x, this.y).id;
      for (var tries = 0; tries < 12; tries++) {
        var w = pts[Math.floor(this.rnd() * pts.length)];
        if (U.dist(this.x, this.y, w[0], w[1]) < 4) continue;
        // lebih sering pindah ke area lain
        if (this.map.areaAt(w[0], w[1]).id === here && this.rnd() < 0.75) continue;
        break;
      }
      this.target = { x: w[0], y: w[1] };
      this.path = this.nav.findPath(this.x, this.y, w[0], w[1]);
    },

    turnToward: function (angle, dt, rate) {
      var d = U.angleDiff(this.facing, angle);
      var step = rate * dt;
      this.facing += U.clamp(d, -step, step);
    },

    openDoorsAhead: function () {
      var doors = this.map.doors;
      for (var k in doors) {
        var d = doors[k];
        if (d.target === 0 && U.dist(this.x, this.y, d.x + 0.5, d.y + 0.5) < 1.0) {
          var next = this.path[0];
          if (!next) continue;
          var toDoor = Math.atan2(d.y + 0.5 - this.y, d.x + 0.5 - this.x);
          var toNext = Math.atan2(next.y - this.y, next.x - this.x);
          if (Math.abs(U.angleDiff(toDoor, toNext)) < 1.3) this.map.setDoor(d, true);
        }
      }
    },

    // Mengembalikan true bila ujung jalur sudah tercapai
    follow: function (dt, speed) {
      while (this.path.length && U.dist(this.x, this.y, this.path[0].x, this.path[0].y) < 0.12) this.path.shift();
      if (!this.path.length) return true;
      this.openDoorsAhead();
      var n = this.path[0];
      var dx = n.x - this.x, dy = n.y - this.y, d = Math.hypot(dx, dy);
      var step = Math.min(d, speed * dt);
      var ox = this.x, oy = this.y;
      this.turnToward(Math.atan2(dy, dx), dt, 9);
      this.map.move(this, dx / d * step, dy / d * step, this.cfg.radius);
      var moved = U.dist(ox, oy, this.x, this.y);
      this.stepDist += moved;
      if (this.stepDist > 0.8) {
        this.stepDist = 0;
        this.events.emit(this.evp + ':step', { x: this.x, y: this.y, chase: this.mode === 'CHASE' });
      }
      return false;
    },

    checkStuck: function (dt) {
      this.stuckTimer += dt;
      if (this.stuckTimer < 1.6) return;
      var stuck = this.path.length > 0 && U.dist(this.x, this.y, this.stuckPos.x, this.stuckPos.y) < 0.15;
      this.stuckTimer = 0;
      this.stuckPos = { x: this.x, y: this.y };
      if (!stuck) return;
      // kembali ke node navigasi terdekat lalu hitung ulang
      var node = this.nav.nearestNode(this.x, this.y);
      var p = node >= 0 ? this.nav.point(node) : null;
      if (this.target) {
        this.path = this.nav.findPath(this.x, this.y, this.target.x, this.target.y);
        if (p) this.path.unshift(p);
      }
    },

    /* Mengembalikan true bila pemain tertangkap pada frame ini. */
    update: function (dt, player) {
      var G = this.cfg;
      this.animTime += dt;
      this.chaseCooldown = Math.max(0, this.chaseCooldown - dt);
      var sees = this.canSee(player);
      this.visible = sees;

      if (!player.hidden && this.canCatch() && U.dist(this.x, this.y, player.x, player.y) < G.catchDist &&
          this.map.lineOfSight(this.x, this.y, player.x, player.y)) return true;

      if (sees) {
        this.seeTimer += dt;
        if (this.mode !== 'CHASE' && this.seeTimer >= G.reaction) {
          this.mode = 'CHASE';
          this.idle = 0;
          this.repath = 0;
          this.lostTimer = 0;
          if (this.chaseCooldown <= 0) this.events.emit(this.evp + ':chaseStart', { x: this.x, y: this.y });
        }
      } else {
        this.seeTimer = Math.max(0, this.seeTimer - dt * 2);
      }

      if (this.mode === 'CHASE') {
        if (sees) {
          this.lostTimer = 0;
          this.lastSeen = { x: player.x, y: player.y };
        } else {
          this.lostTimer += dt;
        }
        // Bersembunyi memutus pengejaran: tuju posisi terakhir terlihat
        if (player.hidden || this.lostTimer > G.loseAfter) {
          this.chaseCooldown = 4;
          this.goSearch(this.lastSeen);
        } else {
          this.repath -= dt;
          this.target = this.lastSeen;
          if (this.nav.segmentClear(this.x, this.y, this.lastSeen.x, this.lastSeen.y)) {
            this.path = [{ x: this.lastSeen.x, y: this.lastSeen.y }];
          } else if (this.repath <= 0 || !this.path.length) {
            this.path = this.nav.findPath(this.x, this.y, this.lastSeen.x, this.lastSeen.y);
            this.repath = 0.3;
          }
          this.follow(dt, G.chaseSpeed);
        }
      } else if (sees) {
        // sedang "menyadari": berhenti dan menoleh
        this.turnToward(Math.atan2(player.y - this.y, player.x - this.x), dt, 6);
      } else if (this.idle > 0) {
        this.idle -= dt;
        this.turnToward(this.facing + Math.sin(this.animTime * 1.3), dt, 0.8);
      } else if (this.mode === 'SEARCH_MOVE') {
        this.moveTime += dt;
        if (this.follow(dt, G.searchSpeed * this.boost) || this.moveTime > 14) this.startLook();
      } else if (this.mode === 'SEARCH_LOOK') {
        this.searchTimer -= dt;
        this.turnToward(this.searchBase + Math.sin(this.searchTimer * 2.4) * 1.7, dt, 4);
        if (this.searchTimer <= 0) this.startPatrol();
      } else {
        if (!this.path.length) this.pickWaypoint();
        if (this.follow(dt, G.patrolSpeed)) {
          this.target = null;
          this.idle = 0.5 + this.rnd() * 1.2;
        }
      }

      this.checkStuck(dt);
      return false;
    }
  };
})(window.KD = window.KD || {});
