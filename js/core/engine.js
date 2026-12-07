/* Game Engine: loop requestAnimationFrame dengan delta time. */
(function (KD) {
  'use strict';

  KD.Engine = function (update, render) {
    this.update = update;
    this.render = render;
    this.last = 0;
    this.fps = 60;
    this.running = false;
    this.acc = 0;            // waktu yang terkumpul sejak frame terakhir yang diproses
    this.recent = [];        // selang antar-rAF terbaru, untuk memperkirakan refresh rate layar
    this.vsync = 1 / 60;
  };

  KD.Engine.prototype = {
    start: function () {
      if (this.running) return;
      this.running = true;
      var self = this;
      var frame = function (now) {
        if (!self.running) return;
        var raw = self.last ? (now - self.last) / 1000 : 0.016;
        self.last = now;
        if (raw > 0) {
          self.recent.push(raw);
          if (self.recent.length > 30) self.recent.shift();
          self.vsync = Math.min.apply(null, self.recent);
        }
        // Layar 90 Hz ke atas (banyak ponsel 120 Hz) tidak perlu dirender lebih dari ~60 kali per detik:
        // game ini berbasis waktu, jadi melewati frame menghemat CPU/baterai tanpa mengubah kecepatan gerak.
        self.acc += Math.max(0, raw);
        if (self.vsync < 0.0095 && self.acc < 0.0115) { requestAnimationFrame(frame); return; }
        var step = self.acc;
        self.acc = 0;
        if (step > 0) self.fps += (1 / step - self.fps) * 0.05;
        // dt dibatasi agar collision tetap aman saat tab sempat tidak aktif
        var dt = Math.min(0.05, step);
        self.update(dt);
        self.render(dt);
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    },
    stop: function () { this.running = false; }
  };
})(window.KD = window.KD || {});
