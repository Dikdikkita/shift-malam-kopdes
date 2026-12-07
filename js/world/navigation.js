/* Navigation & Pathfinding: nav-grid halus (2 node per tile) dengan A*. */
(function (KD) {
  'use strict';
  var U = KD.U;
  var RES = 2;

  KD.Navigation = function (map, start, radius) {
    this.map = map;
    this.radius = radius;
    this.w = map.width * RES;
    this.h = map.height * RES;
    var n = this.w * this.h;
    this.walk = new Uint8Array(n);
    this.reach = new Uint8Array(n);

    for (var y = 0; y < this.h; y++) {
      for (var x = 0; x < this.w; x++) {
        // pintu dianggap bisa dilewati karena Ghost mampu membukanya
        this.walk[y * this.w + x] = map.isBlocked((x + 0.5) / RES, (y + 0.5) / RES, radius, true) ? 0 : 1;
      }
    }
    // Flood fill dari titik awal: hanya node terjangkau yang dipakai
    var s = Math.floor(start.y * RES) * this.w + Math.floor(start.x * RES);
    var stack = [s];
    this.reach[s] = 1;
    while (stack.length) {
      var cur = stack.pop();
      this.neighbors(cur, function (nb) {
        if (!this.reach[nb]) { this.reach[nb] = 1; stack.push(nb); }
      });
    }
  };

  KD.Navigation.prototype = {
    point: function (i) { return { x: (i % this.w + 0.5) / RES, y: (((i / this.w) | 0) + 0.5) / RES }; },

    neighbors: function (i, fn) {
      var w = this.w, x = i % w, y = (i / w) | 0;
      for (var dy = -1; dy <= 1; dy++) {
        for (var dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          var nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= this.h) continue;
          var j = ny * w + nx;
          if (!this.walk[j]) continue;
          // jangan memotong sudut
          if (dx && dy && (!this.walk[y * w + nx] || !this.walk[ny * w + x])) continue;
          fn.call(this, j, dx && dy ? 1.4142 : 1);
        }
      }
    },

    nearestNode: function (x, y) {
      var cx = Math.floor(x * RES), cy = Math.floor(y * RES);
      for (var r = 0; r < 12; r++) {
        var best = -1, bd = Infinity;
        for (var dy = -r; dy <= r; dy++) {
          for (var dx = -r; dx <= r; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            var nx = cx + dx, ny = cy + dy;
            if (nx < 0 || ny < 0 || nx >= this.w || ny >= this.h) continue;
            var i = ny * this.w + nx;
            if (!this.reach[i]) continue;
            var p = this.point(i), d = U.dist(x, y, p.x, p.y);
            if (d < bd) { bd = d; best = i; }
          }
        }
        if (best >= 0) return best;
      }
      return -1;
    },

    // Apakah garis lurus a->b bisa dilalui lingkaran selebar Ghost?
    segmentClear: function (ax, ay, bx, by, ignoreDoors) {
      var n = Math.max(1, Math.ceil(U.dist(ax, ay, bx, by) / 0.12));
      for (var i = 1; i <= n; i++) {
        var t = i / n;
        if (this.map.isBlocked(ax + (bx - ax) * t, ay + (by - ay) * t, this.radius, ignoreDoors)) return false;
      }
      return true;
    },

    findPath: function (sx, sy, tx, ty) {
      var start = this.nearestNode(sx, sy), goal = this.nearestNode(tx, ty);
      if (start < 0 || goal < 0) return [];
      var n = this.w * this.h;
      var g = new Float32Array(n).fill(Infinity);
      var came = new Int32Array(n).fill(-1);
      var closed = new Uint8Array(n);
      var heap = [];
      var gp = this.point(goal);
      var self = this;
      function h(i) { var p = self.point(i); return U.dist(p.x, p.y, gp.x, gp.y) * RES; }
      function push(i, f) {
        heap.push([f, i]);
        var c = heap.length - 1;
        while (c > 0) {
          var p = (c - 1) >> 1;
          if (heap[p][0] <= heap[c][0]) break;
          var t = heap[p]; heap[p] = heap[c]; heap[c] = t; c = p;
        }
      }
      function pop() {
        var top = heap[0], last = heap.pop();
        if (heap.length) {
          heap[0] = last;
          var c = 0;
          for (;;) {
            var l = c * 2 + 1, r = l + 1, m = c;
            if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
            if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
            if (m === c) break;
            var t = heap[m]; heap[m] = heap[c]; heap[c] = t; c = m;
          }
        }
        return top[1];
      }

      g[start] = 0;
      push(start, h(start));
      while (heap.length) {
        var cur = pop();
        if (cur === goal) break;
        if (closed[cur]) continue;
        closed[cur] = 1;
        this.neighbors(cur, function (nb, cost) {
          var ng = g[cur] + cost;
          if (ng < g[nb]) { g[nb] = ng; came[nb] = cur; push(nb, ng + h(nb)); }
        });
      }
      if (goal !== start && came[goal] < 0) return [];

      var raw = [];
      for (var i = goal; i >= 0; i = came[i]) { raw.push(this.point(i)); if (i === start) break; }
      raw.reverse();

      // Path smoothing: lompati node bila garis lurusnya aman
      var out = [], from = { x: sx, y: sy }, k = 0;
      while (k < raw.length) {
        var far = k;
        for (var j = Math.min(raw.length - 1, k + 14); j > k; j--) {
          if (this.segmentClear(from.x, from.y, raw[j].x, raw[j].y, true)) { far = j; break; }
        }
        out.push(raw[far]);
        from = raw[far];
        k = far + 1;
      }
      return out;
    }
  };
})(window.KD = window.KD || {});
