/* Game State Manager: satu-satunya sumber kebenaran status permainan. */
(function (KD) {
  'use strict';

  var S = KD.STATES = {
    MAIN_MENU: 'MAIN_MENU', MAP_SELECT: 'MAP_SELECT', GRABBED: 'GRABBED', INTRO: 'INTRO', PLAYING: 'PLAYING', HIDING: 'HIDING',
    CHASE: 'CHASE', CAUGHT: 'CAUGHT', GAME_OVER: 'GAME_OVER',
    ESCAPE_CUTSCENE: 'ESCAPE_CUTSCENE', VICTORY: 'VICTORY', PAUSED: 'PAUSED'
  };

  var ALLOWED = {
    MAIN_MENU: ['MAP_SELECT', 'INTRO'],
    MAP_SELECT: ['MAIN_MENU', 'INTRO'],
    INTRO: ['PLAYING', 'PAUSED', 'MAIN_MENU'],
    PLAYING: ['HIDING', 'CHASE', 'GRABBED', 'CAUGHT', 'ESCAPE_CUTSCENE', 'PAUSED', 'MAIN_MENU'],
    CHASE: ['PLAYING', 'HIDING', 'GRABBED', 'CAUGHT', 'ESCAPE_CUTSCENE', 'PAUSED', 'MAIN_MENU'],
    HIDING: ['PLAYING', 'CHASE', 'GRABBED', 'PAUSED', 'MAIN_MENU'],   // GRABBED: dicengkeram Teddy tepat saat keluar dari persembunyian
    GRABBED: ['PLAYING', 'CHASE', 'CAUGHT', 'PAUSED', 'MAIN_MENU'],
    CAUGHT: ['GAME_OVER'],
    GAME_OVER: ['PLAYING', 'MAIN_MENU'],
    ESCAPE_CUTSCENE: ['VICTORY'],
    VICTORY: ['MAIN_MENU', 'MAP_SELECT', 'INTRO'],
    PAUSED: ['PLAYING', 'CHASE', 'HIDING', 'GRABBED', 'INTRO', 'MAIN_MENU']
  };

  KD.StateManager = function (events) {
    this.events = events;
    this.current = S.MAIN_MENU;
    this.resumeTo = null;
  };

  KD.StateManager.prototype = {
    is: function () {
      for (var i = 0; i < arguments.length; i++) if (this.current === arguments[i]) return true;
      return false;
    },
    // true bila pemain sedang memegang kendali (termasuk saat bersembunyi)
    isGameplay: function () { return this.is(S.PLAYING, S.CHASE, S.HIDING, S.GRABBED); },
    set: function (next) {
      if (next === this.current) return false;
      if (ALLOWED[this.current].indexOf(next) < 0) return false;
      var from = this.current;
      this.current = next;
      this.events.emit('state:change', { from: from, to: next });
      return true;
    },
    pause: function () {
      if (!this.isGameplay() && !this.is(S.INTRO)) return false;
      this.resumeTo = this.current;
      return this.set(S.PAUSED);
    },
    resume: function () {
      if (!this.is(S.PAUSED)) return false;
      return this.set(this.resumeTo || S.PLAYING);
    }
  };
})(window.KD = window.KD || {});
