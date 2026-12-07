/* Pengaturan: disimpan di localStorage bila tersedia. */
(function (KD) {
  'use strict';
  var KEY = 'kopdes-settings';
  var VERSION = 2; // v2: default sensitivitas layar sentuh dinaikkan (geser terasa lebih ringan)
  var DEFAULTS = { master: 80, ambient: 70, sensitivity: KD.IS_TOUCH ? 130 : 100, quality: KD.IS_TOUCH ? 'low' : 'medium' };

  KD.Settings = {
    load: function () {
      var s = {}, saved = {};
      try { saved = JSON.parse(window.localStorage.getItem(KEY)) || {}; } catch (e) { /* abaikan */ }
      for (var k in DEFAULTS) s[k] = saved[k] !== undefined ? saved[k] : DEFAULTS[k];
      // pengaturan lama (sebelum v2) menyimpan sensitivitas default lama; di ponsel diganti default baru
      if (KD.IS_TOUCH && (saved.v || 1) < VERSION) s.sensitivity = DEFAULTS.sensitivity;
      if (!KD.CONFIG.QUALITY[s.quality]) s.quality = DEFAULTS.quality;
      return s;
    },
    save: function (s) {
      try { window.localStorage.setItem(KEY, JSON.stringify(Object.assign({ v: VERSION }, s))); } catch (e) { /* abaikan */ }
    }
  };
})(window.KD = window.KD || {});
