/* Konfigurasi global. Semua angka keseimbangan game ada di sini. */
(function (KD) {
  'use strict';
  var DEG = Math.PI / 180;

  KD.CONFIG = {
    FOV: 68 * DEG,
    EYE: 0.55,
    LIGHT_RES: 4,
    TALL: 0.62, // objek setinggi ini atau lebih menghalangi pandangan Ghost

    PLAYER: {
      radius: 0.2, walk: 2.0, sprint: 3.5,
      staminaMax: 100, drain: 22, regen: 15, regenDelay: 0.8, recoverTo: 25,
      maxPitch: 0.32
    },

    GHOST: {
      radius: 0.22,
      patrolSpeed: 1.05, chaseSpeed: 2.6, searchSpeed: 1.8,
      viewRange: 8.0, fov: 110 * DEG,
      reaction: 0.35,   // detik harus terlihat sebelum mengejar
      loseAfter: 0.4,   // detik tanpa pandangan sebelum dianggap kehilangan jejak
      catchDist: 0.55,
      searchMin: 3, searchMax: 5,
      hearRange: 9,
      startDelay: 6     // Ghost diam sebentar di awal permainan
    },

    ITEM: { pickupRange: 1.15, throwSpeed: 6.0, gravity: 7.0 },

    KEYS_REQUIRED: 5,

    QUALITY: {
      low: { w: 384, h: 216 },
      medium: { w: 512, h: 288 },
      high: { w: 720, h: 405 }
    }
  };
})(window.KD = window.KD || {});
