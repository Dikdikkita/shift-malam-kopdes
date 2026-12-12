/* Papasan Ghost dan Asisten: bila keduanya berpatroli dan bertemu, mereka berhenti dan saling mengomentari.
 * Ghost: "Gila kamu!"  Asisten: "Kamu yang gila!"  Dibatalkan bila salah satu mulai mengejar. */
(function (KD) {
  'use strict';
  var U = KD.U;

  var LINES = [
    { at: 0.0, who: 'ghost', text: 'Gila kamu!' },
    { at: 1.7, who: 'asisten', text: 'Kamu yang gila!' }
  ];
  var TOTAL = 3.8, MEET = 3.2, COOLDOWN = 50;

  KD.Encounter = function (ghost, asisten, map, events) {
    this.ghost = ghost; this.asisten = asisten; this.map = map; this.events = events;
    this.reset();
  };

  KD.Encounter.prototype = {
    reset: function () { this.cd = 12; this.talking = false; this.t = 0; this.said = 0; },

    // dua musuh sedang berpatroli, berdekatan, dan saling melihat
    canMeet: function () {
      var g = this.ghost, a = this.asisten;
      if (g.mode !== 'PATROL' || a.mode !== 'PATROL') return false;
      if (U.dist(g.x, g.y, a.x, a.y) > MEET) return false;
      return this.map.lineOfSight(g.x, g.y, a.x, a.y);
    },

    update: function (dt, player) {
      var g = this.ghost, a = this.asisten;
      if (this.talking) {
        if (g.mode === 'CHASE' || a.mode === 'CHASE' || a.mode === 'GRAB' || a.mode === 'STUN') { this.talking = false; this.cd = 20; return; }
        this.t += dt;
        g.idle = Math.max(g.idle, 0.3); a.idle = Math.max(a.idle, 0.3);   // tetap berhenti selama percakapan
        while (this.said < LINES.length && this.t >= LINES[this.said].at) {
          var l = LINES[this.said++], e = l.who === 'ghost' ? g : a;
          this.events.emit('dialog:line', { speaker: l.who, text: l.text, x: e.x, y: e.y });
        }
        if (this.t >= TOTAL) { this.talking = false; this.cd = COOLDOWN; this.events.emit('dialog:end', {}); }
        return;
      }
      this.cd -= dt;
      if (this.cd > 0 || !this.canMeet()) return;
      // pemain harus cukup dekat untuk mendengar
      if (U.dist(player.x, player.y, g.x, g.y) > 16) return;
      this.talking = true; this.t = 0; this.said = 0;
      g.idle = TOTAL; a.idle = TOTAL;
      g.facing = Math.atan2(a.y - g.y, a.x - g.x);
      a.facing = Math.atan2(g.y - a.y, g.x - a.x);
    }
  };
})(window.KD = window.KD || {});
