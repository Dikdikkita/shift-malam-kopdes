/* Tekstur prosedural untuk map Dapur MBG (didaftarkan ke KD.extraTextures; dipanggil dari textures.js). */
(function (KD) {
  'use strict';
  KD.extraTextures = KD.extraTextures || [];
  KD.extraTextures.push(function (T, H) {
    var TS = H.TS, rnd = H.rnd, rect = H.rect, noise = H.noise, stains = H.stains, tex = H.tex, text = H.text;

    // ---- dinding dan lantai ----
    T.wallKTile = tex(function (g) {            // keramik putih setinggi dinding, hijau di bawah
      rect(g, '#cfd6d2', 0, 0, TS, TS);
      for (var i = 0; i < TS; i += 16) { rect(g, '#9aa59f', i, 0, 1, TS); rect(g, '#9aa59f', 0, i, TS, 1); }
      rect(g, '#3f6b57', 0, 44, TS, 20); rect(g, '#2b4b3d', 0, 44, TS, 2);
      stains(g, 5, 'rgba(110,90,40,0.12)'); noise(g, 14);
    });
    T.wallSteelPanel = tex(function (g) {       // panel ruang pendingin
      rect(g, '#aeb7bb', 0, 0, TS, TS);
      for (var i = 0; i < TS; i += 32) { rect(g, '#6f797d', i, 0, 2, TS); rect(g, '#d3dadc', i + 2, 0, 1, TS); }
      rect(g, '#6f797d', 0, 30, TS, 2);
      noise(g, 12);
    });
    T.floorEpoxy = tex(function (g) {
      rect(g, '#5c6e63', 0, 0, TS, TS);
      for (var i = 0; i < TS; i += 32) { rect(g, '#3f4d45', i, 0, 1, TS); rect(g, '#3f4d45', 0, i, TS, 1); }
      stains(g, 9, 'rgba(15,20,15,0.22)'); noise(g, 22);
    });

    // ---- stainless dan peralatan ----
    T.steel = tex(function (g) {
      rect(g, '#9ea7aa', 0, 0, TS, TS);
      for (var y = 0; y < TS; y += 2) rect(g, 'rgba(255,255,255,' + (rnd() * 0.12) + ')', 0, y, TS, 1);
      rect(g, '#6c767a', 0, 0, TS, 2); rect(g, '#6c767a', 0, TS - 2, TS, 2);
      noise(g, 14);
    });
    T.steelTop = tex(function (g) { rect(g, '#b3bbbe', 0, 0, TS, TS); stains(g, 4, 'rgba(60,70,70,0.18)'); noise(g, 12); });
    T.sink = tex(function (g) {
      rect(g, '#9ea7aa', 0, 0, TS, TS); rect(g, '#6c767a', 0, 0, TS, 2);
      rect(g, '#7f898c', 6, 14, 24, 40); rect(g, '#7f898c', 34, 14, 24, 40);        // pintu lemari bawah bak
      rect(g, '#40494c', 27, 30, 2, 8); rect(g, '#40494c', 35, 30, 2, 8);
      noise(g, 14);
    });
    T.sinkTop = tex(function (g) {
      rect(g, '#b3bbbe', 0, 0, TS, TS);
      rect(g, '#5f696c', 4, 8, 26, 48); rect(g, '#5f696c', 34, 8, 26, 48);          // dua bak
      rect(g, '#7e888b', 7, 11, 20, 42); rect(g, '#7e888b', 37, 11, 20, 42);
      rect(g, '#d8dee0', 30, 4, 4, 8); noise(g, 12);
    });
    // ---- mesin pencuci ompreng: badan stainless, panel kontrol menyala, pintu berjendela, lampu indikator ----
    T.dishMachine = tex(function (g) {          // sisi dan belakang mesin
      rect(g, '#8f989b', 0, 0, TS, TS); rect(g, '#5f696c', 0, 0, TS, 3); rect(g, '#5f696c', 0, TS - 3, TS, 3);
      for (var i = 0; i < 6; i++) rect(g, '#4e5759', 10, 14 + i * 7, 44, 2);        // kisi ventilasi
      noise(g, 14);
    });
    T.dishPanel = tex(function (g) {            // sisi depan (diregangkan melebar, jadi bentuk digambar sempit)
      rect(g, '#9aa3a6', 0, 0, TS, TS); rect(g, '#5f696c', 0, 0, TS, 2);
      rect(g, '#1d2427', 2, 3, 60, 21);                                              // panel kontrol
      rect(g, '#0b2a1a', 6, 6, 22, 14); rect(g, '#1c5d3a', 6, 6, 22, 2);
      text(g, 'CUCI', 17, 14, 8, '#6dffa8');                                         // layar LCD
      rect(g, '#3ddc84', 33, 7, 3, 7); rect(g, '#ffb02e', 39, 7, 3, 7); rect(g, '#4aa8ff', 45, 7, 3, 7);   // tombol berlampu
      rect(g, '#d23a2f', 54, 6, 5, 10); rect(g, '#ff9a8f', 55, 7, 2, 3);             // tombol darurat
      rect(g, '#4be0ff', 6, 21, 52, 2);                                              // garis indikator biru
      rect(g, '#3b4548', 3, 27, 58, 34); rect(g, '#262e31', 5, 29, 54, 30);          // pintu mesin
      rect(g, '#7fc6dc', 9, 33, 46, 17); rect(g, '#bfeaf5', 9, 33, 46, 3);           // jendela
      for (var i = 0; i < 7; i++) rect(g, 'rgba(255,255,255,0.22)', 11 + i * 6, 38 + (i % 3) * 3, 2, 9);   // uap
      rect(g, '#dfe3e4', 18, 54, 28, 3);                                             // gagang
      noise(g, 10);
    });
    T.dishTop = tex(function (g) {
      rect(g, '#b3bbbe', 0, 0, TS, TS); rect(g, '#4e5759', 6, 8, 52, 48);
      for (var i = 0; i < 5; i++) rect(g, '#7e888b', 9, 12 + i * 9, 46, 4);
      noise(g, 10);
    });
    T.dishLamp = tex(function (g) { rect(g, '#2fc8e6', 0, 0, TS, TS); rect(g, '#bff6ff', 10, 10, 44, 44); rect(g, '#ffffff', 22, 22, 20, 20); });

    T.stove = tex(function (g) {
      rect(g, '#82898b', 0, 0, TS, TS); rect(g, '#2a2f31', 4, 10, 56, 24);
      for (var i = 0; i < 4; i++) { rect(g, '#d9dcdc', 8 + i * 14, 40, 6, 6); rect(g, '#1c2022', 6 + i * 14, 14, 10, 10); }
      rect(g, '#5a6264', 0, 52, TS, 4); noise(g, 14);
    });
    T.stoveTop = tex(function (g) {
      rect(g, '#2a2f31', 0, 0, TS, TS);
      [[16, 16], [48, 16], [16, 48], [48, 48]].forEach(function (p) { g.strokeStyle = '#7d8587'; g.lineWidth = 3; g.beginPath(); g.arc(p[0], p[1], 10, 0, 7); g.stroke(); });
      stains(g, 5, 'rgba(120,70,20,0.25)'); noise(g, 10);
    });
    T.pot = tex(function (g) {
      rect(g, '#8f989b', 0, 0, TS, TS); rect(g, '#5f686b', 0, 8, TS, 3); rect(g, '#5f686b', 0, 50, TS, 3);
      rect(g, '#262b2d', 26, 22, 12, 6); noise(g, 16);
    });
    T.steelShelf = tex(function (g) {           // rak stainless berisi kotak dan baskom
      rect(g, '#2d3335', 0, 0, TS, TS);
      for (var row = 0; row < 3; row++) {
        var base = 20 + row * 21;
        rect(g, '#aeb6b9', 0, base, TS, 3);
        for (var x = 2; x < TS - 8; x += 14) { rect(g, rnd() < 0.5 ? '#c8c2ae' : '#7d8a93', x, base - 12 - (rnd() * 4 | 0), 11, 12); }
      }
      rect(g, '#aeb6b9', 0, 0, 2, TS); rect(g, '#aeb6b9', TS - 2, 0, 2, TS); noise(g, 14);
    });
    T.rackSteel = tex(function (g) {            // rak pengering ompreng
      rect(g, '#262b2d', 0, 0, TS, TS);
      for (var i = 0; i < 3; i++) rect(g, '#aab2b5', 0, 14 + i * 20, TS, 3);
      for (var x = 0; x < TS; x += 8) { rect(g, '#7f888b', x, 0, 1, TS); }
      rect(g, '#aab2b5', 0, 0, 3, TS); rect(g, '#aab2b5', TS - 3, 0, 3, TS); noise(g, 12);
    });

    // ---- mobil Suzuki Carry (kotak-kotak sederhana) ----
    T.carBody = tex(function (g) { rect(g, '#e7e9ea', 0, 0, TS, TS); rect(g, '#2f6b4a', 0, 40, TS, 6); rect(g, '#9aa0a2', 0, 58, TS, 6); stains(g, 4, 'rgba(60,60,50,0.14)'); noise(g, 10); });
    T.carBak = tex(function (g) { rect(g, '#d9dcdd', 0, 0, TS, TS); rect(g, '#8d9395', 0, 0, TS, 4); rect(g, '#b4b9ba', 0, 20, TS, 2); rect(g, '#b4b9ba', 0, 42, TS, 2); noise(g, 12); });
    T.carCab = tex(function (g) {               // sisi kabin: kaca, pegangan pintu
      rect(g, '#e7e9ea', 0, 0, TS, TS); rect(g, '#223038', 6, 6, 52, 22); rect(g, '#3a4a54', 6, 6, 52, 3);
      rect(g, '#2f6b4a', 0, 40, TS, 6); rect(g, '#6a7072', 40, 33, 10, 3); rect(g, '#9aa0a2', 0, 58, TS, 6); noise(g, 10);
    });
    T.carFront = tex(function (g) {
      rect(g, '#e7e9ea', 0, 0, TS, TS); rect(g, '#223038', 6, 4, 52, 24);
      rect(g, '#f0eccc', 6, 40, 12, 7); rect(g, '#f0eccc', 46, 40, 12, 7); rect(g, '#6a7072', 20, 44, 24, 8); noise(g, 10);
    });
    T.carRear = tex(function (g) { rect(g, '#d9dcdd', 0, 0, TS, TS); rect(g, '#8d9395', 0, 0, TS, 4); rect(g, '#b02a24', 6, 40, 8, 7); rect(g, '#b02a24', 50, 40, 8, 7); text(g, 'CARRY', 32, 24, 9, '#4d5557'); noise(g, 12); });
    T.carRoof = tex(function (g) { rect(g, '#dfe2e3', 0, 0, TS, TS); noise(g, 10); });
    T.tire = tex(function (g) { rect(g, '#1b1c1c', 0, 0, TS, TS); rect(g, '#34383a', 20, 20, 24, 24); noise(g, 12); });

    // ---- dekal dinding ----
    T.rollerDoor = tex(function (g) {
      rect(g, '#9ea4a6', 0, 0, TS, TS);
      for (var y = 0; y < TS; y += 5) { rect(g, '#6f7679', 0, y, TS, 1); rect(g, '#c1c6c8', 0, y + 1, TS, 1); }
      stains(g, 4, 'rgba(60,50,30,0.14)'); noise(g, 12);
    });
    function sign(label, bg, fg) { return tex(function (g) { H.plaster(g); rect(g, '#222', 2, 14, 60, 18); rect(g, bg, 4, 16, 56, 14); text(g, label, 32, 23.5, label.length > 8 ? 7 : 9, fg); }); }
    T.signCuci = sign('CUCI OMPRENG', '#cfe0e6', '#1b1b1b');
    T.signMesin = sign('MESIN CUCI', '#bfe8f5', '#0c2e44');   // papan di dinding tepat di atas mesin cuci
    T.signMasak = sign('AREA MASAK', '#e5d9b8', '#3a2a10');
    T.signPrep = sign('PENGEMASAN', '#d8e6d2', '#16301b');
    T.signDock = sign('DOCK KIRIM', '#f0d35a', '#2a2208');
    T.signPendingin = sign('PENDINGIN', '#bfe1ef', '#0c2e44');
    T.signLoker = sign('LOKER', '#d9d2c2', '#2a2a2a');
    T.posterMBG = tex(function (g) {
      rect(g, '#cfd6d2', 0, 0, TS, TS); rect(g, '#f1ead2', 12, 5, 40, 52); rect(g, '#2f6b4a', 12, 5, 40, 12);
      text(g, 'MAKAN', 32, 11, 8, '#fff'); text(g, 'BERGIZI', 32, 27, 8, '#2f6b4a'); text(g, 'GRATIS', 32, 38, 8, '#a3241f');
      rect(g, '#e0a62e', 26, 44, 12, 8); noise(g, 10);
    });
    T.posterCuciTangan = tex(function (g) {
      rect(g, '#cfd6d2', 0, 0, TS, TS); rect(g, '#e8f1f5', 12, 5, 40, 52); rect(g, '#2f77a8', 12, 5, 40, 10);
      text(g, 'CUCI', 32, 10, 8, '#fff'); text(g, 'TANGAN', 32, 28, 8, '#1f5a82');
      g.fillStyle = '#e7b79a'; g.beginPath(); g.arc(32, 44, 7, 0, 7); g.fill(); noise(g, 10);
    });
  });
})(window.KD = window.KD || {});
