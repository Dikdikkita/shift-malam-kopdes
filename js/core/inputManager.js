/* Input Manager: keyboard, mouse, dan Pointer Lock. */
(function (KD) {
  'use strict';

  var GAME_KEYS = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyF', 'KeyG', 'KeyQ',
    'ShiftLeft', 'ShiftRight', 'Space'];

  KD.InputManager = function (target) {
    var self = this;
    this.target = target;
    this.down = {};
    this.virtual = {};  // tombol virtual dari layar sentuh (tidak ikut dihapus clear())
    this.move = null;   // sumbu analog joystick {f, s} atau null
    this.pressedKeys = {};
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.dragging = false;
    this.onLockLost = null;
    this.wasLocked = false;

    window.addEventListener('keydown', function (e) {
      if (GAME_KEYS.indexOf(e.code) >= 0 && !(e.target && e.target.tagName === 'INPUT') &&
          !(e.target && e.target.tagName === 'BUTTON' && e.code === 'Space')) e.preventDefault();
      if (!e.repeat) self.pressedKeys[e.code] = true;
      self.down[e.code] = true;
    });
    window.addEventListener('keyup', function (e) { self.down[e.code] = false; });
    window.addEventListener('blur', function () { self.clear(); });

    document.addEventListener('mousemove', function (e) {
      // Tanpa pointer lock (mis. ditolak browser) pemain tetap bisa melihat dengan drag
      if (self.locked() || self.dragging) {
        // Sebagian browser sesekali mengirim lonjakan besar, jadi dibatasi
        self.mouseDX += KD.U.clamp(e.movementX || 0, -200, 200);
        self.mouseDY += KD.U.clamp(e.movementY || 0, -200, 200);
      }
    });
    target.addEventListener('mousedown', function () { self.dragging = true; self.pressedKeys.Mouse0 = true; });   // klik juga dihitung sebagai tekanan (lepas dari cengkeraman)
    window.addEventListener('mouseup', function () { self.dragging = false; });

    document.addEventListener('pointerlockchange', function () {
      if (self.locked()) { self.wasLocked = true; return; }
      if (self.wasLocked) {
        self.wasLocked = false;
        self.clear();
        if (self.onLockLost) self.onLockLost();
      }
    });
    document.addEventListener('pointerlockerror', function () { /* fallback: drag */ });
  };

  KD.InputManager.prototype = {
    locked: function () { return document.pointerLockElement === this.target; },
    lock: function () {
      if (KD.IS_TOUCH || this.locked() || !this.target.requestPointerLock) return;
      try {
        var p = this.target.requestPointerLock();
        if (p && p.catch) p.catch(function () { /* cooldown browser: klik layar lagi */ });
      } catch (err) { /* tidak didukung */ }
    },
    unlock: function () {
      this.wasLocked = false; // lepas disengaja, jangan picu pause
      if (this.locked() && document.exitPointerLock) document.exitPointerLock();
    },
    isDown: function (code) { return !!this.down[code] || !!this.virtual[code]; },
    setVirtual: function (code, on) { this.virtual[code] = !!on; },
    tap: function (code) { this.pressedKeys[code] = true; },
    addLook: function (dx, dy) {
      this.mouseDX += KD.U.clamp(dx, -200, 200);
      this.mouseDY += KD.U.clamp(dy, -200, 200);
    },
    pressed: function (code) { return !!this.pressedKeys[code]; },
    consumeMouse: function () {
      var m = { x: this.mouseDX, y: this.mouseDY };
      this.mouseDX = 0; this.mouseDY = 0;
      return m;
    },
    endFrame: function () { this.pressedKeys = {}; this.mouseDX = 0; this.mouseDY = 0; },
    clear: function () { this.down = {}; this.endFrame(); this.dragging = false; }
  };
})(window.KD = window.KD || {});
