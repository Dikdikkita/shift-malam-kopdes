/* Player Controller: gerak WASD, sprint + stamina, collision, camera bob. */
(function (KD) {
  'use strict';
  var U = KD.U, C = KD.CONFIG;

  KD.Player = function (events) {
    this.events = events;
    this.reset({ x: 1.5, y: 1.5, yaw: 0 });
  };

  KD.Player.prototype = {
    reset: function (start) {
      this.x = start.x;
      this.y = start.y;
      this.yaw = start.yaw;
      this.pitch = 0;
      this.stamina = C.PLAYER.staminaMax;
      this.exhausted = false;
      this.sprinting = false;
      this.moving = false;
      this.regenWait = 0;
      this.bobPhase = 0;
      this.bobAmp = 0;
      this.stepCount = 0;
      this.hidden = false;
    },

    look: function (mx, my, sensitivity) {
      var k = 0.0022 * sensitivity;
      this.yaw += mx * k;
      this.pitch = U.clamp(this.pitch - my * k * 0.7, -C.PLAYER.maxPitch, C.PLAYER.maxPitch);
    },

    update: function (dt, input, map) {
      var P = C.PLAYER;
      var f = (input.isDown('KeyW') ? 1 : 0) - (input.isDown('KeyS') ? 1 : 0);
      var s = (input.isDown('KeyD') ? 1 : 0) - (input.isDown('KeyA') ? 1 : 0);
      var analog = input.move && (input.move.f || input.move.s) ? input.move : null; // joystick layar sentuh
      if (analog) { f = analog.f; s = analog.s; }  // hanya arah yang dipakai; kecepatan tetap seperti keyboard
      var len = Math.hypot(f, s);
      var wantSprint = (input.isDown('ShiftLeft') || input.isDown('ShiftRight')) && len > 0;
      this.sprinting = wantSprint && !this.exhausted && this.stamina > 0;

      var ox = this.x, oy = this.y;
      if (len > 0) {
        var speed = this.sprinting ? P.sprint : P.walk;
        f /= len; s /= len;
        var cos = Math.cos(this.yaw), sin = Math.sin(this.yaw);
        map.move(this, (cos * f - sin * s) * speed * dt, (sin * f + cos * s) * speed * dt, P.radius);
      }
      var moved = U.dist(ox, oy, this.x, this.y);
      this.moving = moved > 0.0005;

      if (this.sprinting && this.moving) {
        this.stamina = Math.max(0, this.stamina - P.drain * dt);
        this.regenWait = P.regenDelay;
        if (this.stamina <= 0) { this.exhausted = true; this.events.emit('player:exhausted'); }
      } else {
        this.regenWait -= dt;
        if (this.regenWait <= 0) this.stamina = Math.min(P.staminaMax, this.stamina + P.regen * dt);
        if (this.exhausted && this.stamina >= P.recoverTo) this.exhausted = false;
      }

      // camera bob dan suara langkah mengikuti jarak tempuh
      this.bobPhase += moved * 4.2;
      this.bobAmp += ((this.moving ? (this.sprinting ? 1.5 : 1) : 0) - this.bobAmp) * Math.min(1, dt * 8);
      var step = Math.floor(this.bobPhase / Math.PI);
      if (step !== this.stepCount) {
        this.stepCount = step;
        this.events.emit('player:step', { sprint: this.sprinting });
      }
    },

    camera: function () {
      var bob = Math.abs(Math.sin(this.bobPhase)) * 0.028 * this.bobAmp;
      var sway = Math.sin(this.bobPhase) * 0.012 * this.bobAmp;
      return {
        x: this.x - Math.sin(this.yaw) * sway,
        y: this.y + Math.cos(this.yaw) * sway,
        z: C.EYE - 0.012 + bob,
        yaw: this.yaw,
        pitch: this.pitch
      };
    }
  };
})(window.KD = window.KD || {});
