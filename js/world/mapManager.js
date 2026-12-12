/* Map Manager: grid, pintu, collision, line of sight, dan lightmap. */
(function (KD) {
  'use strict';
  var U = KD.U, C = KD.CONFIG;

  KD.MapManager = function (data, events) {
    this.data = data;
    this.events = events;
    this.width = data.width;
    this.height = data.height;
    this.grid = data.buildGrid();
    var f = data.buildFurniture();
    this.boxes = f.boxes;
    this.colliders = f.colliders;
    this.hideSpots = f.hideSpots;
    this.doors = {};
    this.exitOpen = false;
    this.exitLocks = 0; // jumlah gembok yang sudah dibuka

    for (var y = 0; y < this.height; y++) {
      for (var x = 0; x < this.width; x++) {
        if (this.grid[y][x] === 'D') {
          // horizontal = bidang pintu sejajar sumbu X (dilewati utara-selatan)
          this.doors[x + ',' + y] = {
            x: x, y: y, open: 0, target: 0,
            horizontal: this.cell(x - 1, y) === '#' && this.cell(x + 1, y) === '#'
          };
        }
      }
    }

    this.lamps = data.lamps;
    this.channels = [1, 1, 1, 1];
    this.bakeLight();
  };

  KD.MapManager.prototype = {
    cell: function (x, y) {
      if (x < 0 || y < 0 || x >= this.width || y >= this.height) return '#';
      return this.grid[y][x];
    },
    isWall: function (x, y) { var c = this.cell(x, y); return c === '#' || c === 'X'; },
    door: function (x, y) { return this.doors[x + ',' + y] || null; },

    areaAt: function (x, y) {
      var a = this.data.areas;
      for (var i = 0; i < a.length; i++) {
        if (x >= a[i].x0 && x < a[i].x1 && y >= a[i].y0 && y < a[i].y1) return a[i];
      }
      // Sel ambang pintu berada di antara dua area
      for (i = 0; i < a.length; i++) {
        if (x >= a[i].x0 - 0.5 && x < a[i].x1 + 1 && y >= a[i].y0 - 0.5 && y < a[i].y1 + 1) return a[i];
      }
      return a[this.data.defaultArea || 0];
    },

    reset: function () {
      for (var k in this.doors) { this.doors[k].open = 0; this.doors[k].target = 0; }
      this.exitOpen = false;
      this.exitLocks = 0;
    },

    setDoor: function (door, open) {
      var t = open ? 1 : 0;
      if (door.target === t) return false;
      door.target = t;
      this.events.emit('door:move', { x: door.x + 0.5, y: door.y + 0.5, opening: open });
      return true;
    },

    update: function (dt) {
      for (var k in this.doors) {
        var d = this.doors[k];
        if (d.open < d.target) d.open = Math.min(d.target, d.open + dt * 2.2);
        else if (d.open > d.target) d.open = Math.max(d.target, d.open - dt * 2.2);
      }
    },

    // Apakah lingkaran (x,y,r) menabrak dinding, pintu tertutup, atau objek?
    isBlocked: function (x, y, r, ignoreDoors) {
      var x0 = Math.floor(x - r), x1 = Math.floor(x + r);
      var y0 = Math.floor(y - r), y1 = Math.floor(y + r);
      for (var cy = y0; cy <= y1; cy++) {
        for (var cx = x0; cx <= x1; cx++) {
          var solid = this.isWall(cx, cy);
          if (!solid && !ignoreDoors) {
            var d = this.door(cx, cy);
            // saat menutup langsung solid, supaya tidak ada yang terjepit di ambang
            solid = !!d && (d.target === 0 || d.open < 0.85);
          }
          if (solid && circleRect(x, y, r, cx, cy, cx + 1, cy + 1)) return true;
        }
      }
      var cs = this.colliders;
      for (var i = 0; i < cs.length; i++) {
        var c = cs[i];
        if (x + r > c.x0 && x - r < c.x1 && y + r > c.y0 && y - r < c.y1 &&
            circleRect(x, y, r, c.x0, c.y0, c.x1, c.y1)) return true;
      }
      return false;
    },

    // Gerak dengan sliding; dipecah per langkah kecil supaya tidak tembus
    move: function (ent, dx, dy, r) {
      var steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.05));
      var sx = dx / steps, sy = dy / steps;
      for (var i = 0; i < steps; i++) {
        if (sx && !this.isBlocked(ent.x + sx, ent.y, r)) ent.x += sx;
        if (sy && !this.isBlocked(ent.x, ent.y + sy, r)) ent.y += sy;
      }
    },

    // Garis pandang: dinding, pintu tertutup, dan objek tinggi menghalangi
    lineOfSight: function (ax, ay, bx, by) {
      var dx = bx - ax, dy = by - ay;
      var cx = Math.floor(ax), cy = Math.floor(ay);
      var ex = Math.floor(bx), ey = Math.floor(by);
      var stepX = dx > 0 ? 1 : -1, stepY = dy > 0 ? 1 : -1;
      var tdx = dx ? Math.abs(1 / dx) : Infinity, tdy = dy ? Math.abs(1 / dy) : Infinity;
      var tx = dx ? (dx > 0 ? cx + 1 - ax : ax - cx) * tdx : Infinity;
      var ty = dy ? (dy > 0 ? cy + 1 - ay : ay - cy) * tdy : Infinity;
      for (var guard = 0; guard < 128; guard++) {
        if (this.isWall(cx, cy)) return false;
        var d = this.door(cx, cy);
        if (d && d.open < 0.6) return false;
        if ((cx === ex && cy === ey) || (tx > 1 && ty > 1)) break;
        if (tx < ty) { tx += tdx; cx += stepX; } else { ty += tdy; cy += stepY; }
      }
      var cs = this.colliders;
      for (var i = 0; i < cs.length; i++) {
        var c = cs[i];
        if (c.h >= C.TALL && segmentRect(ax, ay, dx, dy, c)) return false;
      }
      return true;
    },

    /* ---------- Pencahayaan ---------- */
    bakeLight: function () {
      var R = C.LIGHT_RES, lw = this.width * R, lh = this.height * R, n = lw * lh;
      this.lw = lw; this.lh = lh;
      this.baked = [new Float32Array(n), new Float32Array(n), new Float32Array(n), new Float32Array(n)];
      this.ao = new Float32Array(n);
      this.light = new Float32Array(n);
      var x, y, i;

      for (y = 0; y < lh; y++) {
        for (x = 0; x < lw; x++) {
          var wx = (x + 0.5) / R, wy = (y + 0.5) / R, idx = y * lw + x;
          // bayangan di sekitar dan di bawah furnitur
          var shade = 1;
          for (i = 0; i < this.colliders.length; i++) {
            var c = this.colliders[i];
            var ddx = Math.max(c.x0 - wx, 0, wx - c.x1), ddy = Math.max(c.y0 - wy, 0, wy - c.y1);
            var d = Math.hypot(ddx, ddy);
            if (d < 0.35) shade = Math.min(shade, 0.55 + d / 0.35 * 0.45);
          }
          this.ao[idx] = shade;
          if (this.isWall(Math.floor(wx), Math.floor(wy))) continue;
          for (i = 0; i < this.lamps.length; i++) {
            var l = this.lamps[i], dist = U.dist(wx, wy, l.x, l.y);
            if (dist >= l.r) continue;
            if (!this.wallClear(l.x, l.y, wx, wy)) continue;
            var f = 1 - dist / l.r;
            this.baked[l.ch][idx] += l.i * f * f * 1.35;
          }
        }
      }
      // Haluskan tepi bayangan
      for (var ch = 0; ch < 4; ch++) this.baked[ch] = this.blur(this.baked[ch]);
      this.updateLight(0);
    },

    wallClear: function (ax, ay, bx, by) {
      var dist = U.dist(ax, ay, bx, by), n = Math.ceil(dist / 0.2);
      for (var i = 1; i < n; i++) {
        var t = i / n, x = Math.floor(ax + (bx - ax) * t), y = Math.floor(ay + (by - ay) * t);
        if (this.isWall(x, y)) return false;
      }
      return true;
    },

    blur: function (src) {
      var lw = this.lw, lh = this.lh, R = C.LIGHT_RES, out = new Float32Array(src.length);
      for (var y = 0; y < lh; y++) {
        for (var x = 0; x < lw; x++) {
          if (this.isWall((x / R) | 0, (y / R) | 0)) continue;
          var sum = 0, n = 0;
          for (var j = -1; j <= 1; j++) {
            for (var i = -1; i <= 1; i++) {
              var xx = x + i, yy = y + j;
              if (xx < 0 || yy < 0 || xx >= lw || yy >= lh) continue;
              if (this.isWall((xx / R) | 0, (yy / R) | 0)) continue;
              sum += src[yy * lw + xx]; n++;
            }
          }
          out[y * lw + x] = n ? sum / n : 0;
        }
      }
      return out;
    },

    updateLight: function (time) {
      var ch = this.channels;
      ch[0] = 1;
      ch[1] = 0.86 + 0.14 * Math.sin(time * 7.3) * Math.sin(time * 2.1) - (Math.sin(time * 0.9) > 0.96 ? 0.55 : 0);
      ch[2] = (Math.sin(time * 23) + Math.sin(time * 5.7) > 1.25) ? 0.18 : 0.95;
      ch[3] = (Math.sin(time * 1.7) + Math.sin(time * 0.61) > 0.9) ? (Math.sin(time * 41) > 0 ? 0.8 : 0.1) : 0.12;
      var a = this.baked[0], b = this.baked[1], c = this.baked[2], d = this.baked[3];
      var out = this.light, ao = this.ao;
      for (var i = 0; i < out.length; i++) {
        out[i] = (0.17 + a[i] + b[i] * ch[1] + c[i] * ch[2] + d[i] * ch[3]) * ao[i];
      }
    },

    lightAt: function (x, y) {
      var R = C.LIGHT_RES;
      var lx = U.clamp((x * R) | 0, 0, this.lw - 1), ly = U.clamp((y * R) | 0, 0, this.lh - 1);
      return this.light[ly * this.lw + lx];
    }
  };

  function circleRect(x, y, r, x0, y0, x1, y1) {
    var nx = x < x0 ? x0 : x > x1 ? x1 : x;
    var ny = y < y0 ? y0 : y > y1 ? y1 : y;
    return (x - nx) * (x - nx) + (y - ny) * (y - ny) < r * r;
  }

  function segmentRect(ax, ay, dx, dy, c) {
    var tmin = 0, tmax = 1, t1, t2, t;
    if (Math.abs(dx) < 1e-9) { if (ax < c.x0 || ax > c.x1) return false; }
    else {
      t1 = (c.x0 - ax) / dx; t2 = (c.x1 - ax) / dx;
      if (t1 > t2) { t = t1; t1 = t2; t2 = t; }
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    }
    if (Math.abs(dy) < 1e-9) { if (ay < c.y0 || ay > c.y1) return false; }
    else {
      t1 = (c.y0 - ay) / dy; t2 = (c.y1 - ay) / dy;
      if (t1 > t2) { t = t1; t1 = t2; t2 = t; }
      tmin = Math.max(tmin, t1); tmax = Math.min(tmax, t2);
    }
    return tmin <= tmax;
  }
})(window.KD = window.KD || {});
