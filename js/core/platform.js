/* Deteksi perangkat sentuh. Paksa dengan ?touch=1 (atau ?touch=0) di URL untuk menguji di desktop. */
(function (KD) {
  'use strict';
  var m = window.location.search.match(/[?&]touch=([01])/);
  var ua = navigator.userAgent || '';
  var auto = (window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches) ||
    /Android|iPhone|iPad|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  KD.IS_TOUCH = m ? m[1] === '1' : !!auto;
  if (KD.IS_TOUCH) document.documentElement.classList.add('touch');

  // Teks petunjuk memakai nama tombol keyboard; di layar sentuh diganti nama tombol di layar.
  var MAP = { E: 'AKSI', F: 'AMBIL', G: 'JATUH', Q: 'LEMPAR' };
  KD.tr = function (s) {
    if (!KD.IS_TOUCH || !s) return s;
    return s.replace(/\[([EFGQ])\]/g, function (all, k) { return '[' + MAP[k] + ']'; });
  };
})(window.KD = window.KD || {});
