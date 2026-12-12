/* Daftar level: data peta, objektif, musuh, teks, dan cutscene tiap map. Game memuat level lewat Game.loadLevel(id). */
(function (KD) {
  'use strict';

  KD.LEVELS = {
    kopdes: {
      id: 'kopdes', part: 1, name: 'Shift Malam Kopdes', place: 'Koperasi Desa Merah Putih',
      blurb: 'Pintu digembok lima kali. Temukan lima kunci dan kabur dari Ghost.',
      thumb: 'assets/images/ui/ui_map_kopdes.jpg',
      map: KD.MAP_DATA, objective: 'keys', enemies: ['ghost'], audio: 'kopdes', assets: 'kopdes',
      startMessage: 'Cari 5 kunci. Bawa satu per satu ke pintu keluar di Area Kasir.',
      gameOver: 'Shift malammu tidak pernah selesai.',
      victory: { title: 'YOU ESCAPED', text: 'Kamu tidak akan mengambil shift malam lagi.', next: 'dapur', nextLabel: 'LANJUT: BAGIAN 2' },
      menu: { cam: { x: 16.1, y: 11.3, yaw: -Math.PI / 2 - 0.35 }, apparition: { x: 16.1, y: 3.4, lamp: 2 } }
    },
    dapur: {
      id: 'dapur', part: 2, name: 'Shift Malam Dapur MBG', place: 'Dapur Makan Bergizi Gratis',
      blurb: 'Cuci 10 ompreng kotor, muat ke Suzuki Carry, lalu kabur. Ada Ghost, dan kini ia punya Asisten.',
      thumb: 'assets/images/ui/ui_map_dapur.jpg',
      map: KD.MAP_DAPUR, objective: 'trays', enemies: ['ghost', 'asisten'], audio: 'dapur', assets: 'dapur',
      startMessage: 'Kumpulkan 10 ompreng kotor, cuci di mesin cuci, muat ke Suzuki Carry di dock, lalu kabur.',
      gameOver: 'Ompreng-ompreng itu tidak akan pernah selesai dicuci.',
      victory: { title: 'TAMAT', text: 'Ompreng sampai tepat waktu. Gajinya, belum cair.', next: null },
      menu: { cam: { x: 16.5, y: 8.4, yaw: -Math.PI / 2 - 0.25 }, apparition: { x: 16.5, y: 2.6, lamp: 2 } }
    }
  };
  KD.LEVEL_ORDER = ['kopdes', 'dapur'];

  // Kemajuan pemain (map yang sudah diselesaikan), disimpan di perangkat
  var KEY = 'kopdes-progress';
  KD.Progress = {
    get: function () {
      try { return JSON.parse(window.localStorage.getItem(KEY)) || {}; } catch (e) { return {}; }
    },
    mark: function (id) {
      var p = KD.Progress.get();
      p[id] = true;
      try { window.localStorage.setItem(KEY, JSON.stringify(p)); } catch (e) { /* penyimpanan tidak tersedia */ }
    }
  };
})(window.KD = window.KD || {});
