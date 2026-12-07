/* Fungsi bantu dan event bus kecil agar modul tidak saling bergantung langsung. */
(function (KD) {
  'use strict';

  var U = KD.U = {
    clamp: function (v, a, b) { return v < a ? a : v > b ? b : v; },
    lerp: function (a, b, t) { return a + (b - a) * t; },
    smooth: function (t) { t = U.clamp(t, 0, 1); return t * t * (3 - 2 * t); },
    dist: function (ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); },
    angleDiff: function (from, to) {
      var d = (to - from) % (Math.PI * 2);
      if (d > Math.PI) d -= Math.PI * 2;
      if (d < -Math.PI) d += Math.PI * 2;
      return d;
    },
    // RNG deterministik (mulberry32) untuk tekstur dan pengujian
    rng: function (seed) {
      var s = seed >>> 0;
      return function () {
        s = (s + 0x6D2B79F5) >>> 0;
        var t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    },
    shuffle: function (arr, rnd) {
      var a = arr.slice();
      for (var i = a.length - 1; i > 0; i--) {
        var j = Math.floor(rnd() * (i + 1));
        var t = a[i]; a[i] = a[j]; a[j] = t;
      }
      return a;
    }
  };

  KD.createEvents = function () {
    var map = {};
    return {
      on: function (name, fn) { (map[name] = map[name] || []).push(fn); },
      emit: function (name, data) {
        var list = map[name];
        if (list) for (var i = 0; i < list.length; i++) list[i](data || {});
      }
    };
  };
})(window.KD = window.KD || {});
