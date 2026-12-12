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

    // Asisten: tidak membunuh, hanya menangkap dan menjerit memanggil Ghost
    ASISTEN: {
      radius: 0.22,
      patrolSpeed: 0.95, chaseSpeed: 2.9, searchSpeed: 1.7,
      viewRange: 7.0, fov: 100 * DEG,
      reaction: 0.45, loseAfter: 0.5,
      catchDist: 0.62,
      searchMin: 2.5, searchMax: 4,
      hearRange: 6,
      startDelay: 3,
      stunTime: 4,          // detik pingsan setelah pemain lolos dari cengkeraman
      grabCooldown: 3       // jeda sebelum bisa menangkap lagi setelah pulih
    },
    // Minigame lepas dari cengkeraman: tiap tekan menambah, meter turun terus
    STRUGGLE: { perPress: 10, decay: 22, decayDelay: 0.35, max: 100 },

    // Objektif ompreng (map Dapur MBG)
    TRAY: { washTime: 1.2, noiseEvery: 2.5, noiseRange: 7.5, interactRange: 1.5 },

    ITEM: { pickupRange: 1.15, throwSpeed: 6.0, gravity: 7.0 },

    KEYS_REQUIRED: 5,

    QUALITY: {
      low: { w: 384, h: 216 },
      medium: { w: 512, h: 288 },
      high: { w: 720, h: 405 }
    },
    ASPECT_MIN: 1.2,   // rasio layar yang didukung penuh (lebar / tinggi); di luarnya gambar dipotong, bukan diregangkan
    ASPECT_MAX: 2.7
  };

  /* Ukuran kanvas render untuk satu kualitas pada rasio layar tertentu. Jumlah piksel dijaga sama dengan 16:9
   * (beban render tidak naik di layar lebar); di 16:9 hasilnya persis 384x216, 512x288, dan 720x405. */
  KD.viewSize = function (quality, aspect) {
    var q = KD.CONFIG.QUALITY[quality] || KD.CONFIG.QUALITY.medium;
    var a = Math.min(KD.CONFIG.ASPECT_MAX, Math.max(KD.CONFIG.ASPECT_MIN, aspect || 16 / 9));
    var h = Math.round(Math.sqrt(q.w * q.h / a));
    return { w: Math.round(h * a), h: h };
  };
})(window.KD = window.KD || {});
