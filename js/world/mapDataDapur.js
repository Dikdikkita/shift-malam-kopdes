/* Data level Dapur MBG (Makan Bergizi Gratis): grid, furnitur, lampu, titik spawn ompreng, dan titik interaksi. */
(function (KD) {
  'use strict';

  var W = 34, H = 24;
  var DIR = { E: 0, S: Math.PI / 2, W: Math.PI, N: -Math.PI / 2 };
  var VEC = { E: [1, 0], S: [0, 1], W: [-1, 0], N: [0, -1] };

  function buildGrid() {
    var g = [], x, y;
    for (y = 0; y < H; y++) {
      g.push([]);
      for (x = 0; x < W; x++) g[y].push((x === 0 || y === 0 || x === W - 1 || y === H - 1) ? '#' : '.');
    }
    function vline(cx, a, b) { for (var i = a; i <= b; i++) g[i][cx] = '#'; }
    function hline(cy, a, b) { for (var i = a; i <= b; i++) g[cy][i] = '#'; }
    function set(cx, cy, c) { g[cy][cx] = c; }

    vline(11, 1, 22); vline(22, 1, 22);
    hline(9, 1, 10); hline(16, 1, 10);      // gudang | loker | toilet
    hline(12, 12, 21);                      // area masak | pengemasan
    hline(10, 23, 32); hline(15, 23, 32);   // cuci ompreng | pendingin | dock

    // Bukaan lebar (tanpa pintu)
    [[11, 13], [11, 14], [15, 12], [16, 12], [22, 5], [22, 6], [22, 18], [22, 19]].forEach(function (c) { set(c[0], c[1], '.'); });
    // Pintu geser
    [[4, 9], [4, 16], [11, 4], [20, 12], [22, 13], [27, 10], [27, 15]].forEach(function (c) { set(c[0], c[1], 'D'); });

    return g.map(function (r) { return r.join(''); });
  }

  var AREAS = [
    { id: 'gudang', name: 'Gudang Bahan', x0: 1, y0: 1, x1: 11, y1: 9, wall: 'wallConcrete', floor: 'floorConcrete' },
    { id: 'loker', name: 'Ruang Loker', x0: 1, y0: 10, x1: 11, y1: 16, wall: 'wallPlaster', floor: 'floorCeramic' },
    { id: 'toilet', name: 'Toilet Karyawan', x0: 1, y0: 17, x1: 11, y1: 23, wall: 'wallTile', floor: 'floorTile' },
    { id: 'masak', name: 'Area Masak', x0: 12, y0: 1, x1: 22, y1: 12, wall: 'wallKTile', floor: 'floorEpoxy' },
    { id: 'prep', name: 'Area Pengemasan', x0: 12, y0: 13, x1: 22, y1: 23, wall: 'wallKTile', floor: 'floorEpoxy' },
    { id: 'cuci', name: 'Ruang Cuci Ompreng', x0: 23, y0: 1, x1: 33, y1: 10, wall: 'wallKTile', floor: 'floorEpoxy' },
    { id: 'pendingin', name: 'Ruang Pendingin', x0: 23, y0: 11, x1: 33, y1: 15, wall: 'wallSteelPanel', floor: 'floorEpoxy' },
    { id: 'dock', name: 'Dock Pengiriman', x0: 23, y0: 16, x1: 33, y1: 23, wall: 'wallConcrete', floor: 'floorConcrete' }
  ];

  function buildFurniture() {
    var boxes = [], colliders = [], hideSpots = [];

    function box(x0, y0, x1, y1, z0, z1, tex, opt) {
      var b = { x0: x0, y0: y0, x1: x1, y1: y1, z0: z0, z1: z1, tex: tex, top: tex, bottom: tex };
      if (opt) for (var k in opt) b[k] = opt[k];
      boxes.push(b);
      return b;
    }
    function collide(x0, y0, x1, y1, h, owner) {
      colliders.push({ x0: x0, y0: y0, x1: x1, y1: y1, h: h, owner: owner || null });
    }
    function solid(x0, y0, x1, y1, h, tex, opt) { box(x0, y0, x1, y1, 0, h, tex, opt); collide(x0, y0, x1, y1, h); }
    function carton(x0, y0, x1, y1, h) { solid(x0, y0, x1, y1, h, 'carton', { top: 'cartonTop' }); }
    function sack(x0, y0, x1, y1, h) { solid(x0, y0, x1, y1, h, 'sack', { rep: true }); }
    function shelf(x0, y0, x1, y1, h) { solid(x0, y0, x1, y1, h, 'steelShelf', { top: 'steelTop', rep: true }); }

    /* Skala (sama dengan map Kopdes): plafon = 1,0, tinggi mata = 0,55. Meja ~0,38, lemari es ~0,78, lemari/loker ~0,88,
     * rak ~0,82, kotak 0,3-0,6, mobil ~0,72. Benda yang menempel ke dinding dibuat rapat dengan sisi dalam dinding. */

    // Meja stainless sederhana (papan + 4 kaki) yang juga tempat sembunyi: kolong meja. Dari kolong pemain bisa menoleh 360 derajat.
    function steelTable(id, x0, y0, x1, y1, h, open) {
      box(x0, y0, x1, y1, h - 0.05, h, 'steel', { top: 'steelTop', owner: id });
      [[x0, y0], [x1 - 0.07, y0], [x0, y1 - 0.07], [x1 - 0.07, y1 - 0.07]].forEach(function (p) {
        box(p[0], p[1], p[0] + 0.07, p[1] + 0.07, 0, h - 0.05, 'steel', { owner: id });
      });
      collide(x0, y0, x1, y1, h, id);
      var v = VEC[open], cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hx = (x1 - x0) / 2, hy = (y1 - y0) / 2;
      hideSpots.push({
        id: id, type: 'meja', x0: x0, y0: y0, x1: x1, y1: y1,
        entry: { x: cx + v[0] * (hx + 0.45), y: cy + v[1] * (hy + 0.45) },
        cam: { x: cx, y: cy, z: 0.2, yaw: DIR[open] }   // tepat di tengah kolong, mata di bawah papan (z 0,35 - 0,40): papan terlihat sama di semua arah
      });
    }
    // Lemari loker (tempat sembunyi seperti di Kopdes)
    function locker(id, x0, y0, x1, y1, front) {
      var opt = { top: 'steelTop', owner: id };
      opt[{ W: 'faceW', E: 'faceE', N: 'faceN', S: 'faceS' }[front]] = 'wardrobeFront';
      box(x0, y0, x1, y1, 0, 0.88, 'wardrobeSide', opt);
      collide(x0, y0, x1, y1, 0.88, id);
      var v = VEC[front], cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hx = (x1 - x0) / 2, hy = (y1 - y0) / 2;
      hideSpots.push({
        id: id, type: 'lemari', x0: x0, y0: y0, x1: x1, y1: y1,
        entry: { x: cx + v[0] * (hx + 0.42), y: cy + v[1] * (hy + 0.42) },
        cam: { x: cx + v[0] * hx * 0.9, y: cy + v[1] * hy * 0.9, z: 0.57, yaw: DIR[front] }
      });
    }

    // Gudang Bahan
    shelf(1.0, 1.0, 5.2, 1.5, 0.82); shelf(1.0, 3.6, 1.5, 7.2, 0.82);
    carton(7.2, 1.0, 8.0, 1.7, 0.5); carton(8.0, 1.0, 8.6, 1.5, 0.32);
    sack(3.2, 5.6, 4.2, 6.3, 0.32); carton(6.4, 6.8, 7.2, 7.5, 0.42);
    // Ruang Loker
    locker('L-loker1', 1.0, 10.6, 1.6, 11.7, 'E'); locker('L-loker2', 1.0, 12.4, 1.6, 13.5, 'E');
    solid(4.2, 13.0, 6.4, 13.45, 0.28, 'wood');                                       // bangku panjang
    // Toilet karyawan: sekat menempel ke dinding selatan, lemari menempel ke dinding timur
    solid(3.4, 20.8, 3.5, 23.0, 0.86, 'partition', { rep: true }); solid(5.9, 20.8, 6.0, 23.0, 0.86, 'partition', { rep: true });
    solid(1.0, 17.0, 2.6, 17.5, 0.40, 'steel', { top: 'steelTop' });                  // meja wastafel di dinding utara
    locker('L-toilet', 10.4, 20.6, 11.0, 21.7, 'W');
    // Area Masak
    solid(12.0, 1.0, 15.4, 1.8, 0.40, 'stove', { top: 'stoveTop' });
    solid(18.8, 1.0, 20.0, 2.0, 0.46, 'pot', { top: 'steelTop' });
    steelTable('M-masak', 14.6, 5.4, 16.8, 6.4, 0.40, 'S');
    shelf(12.0, 11.2, 14.2, 12.0, 0.82);
    solid(21.2, 8.6, 22.0, 10.4, 0.40, 'steel', { top: 'steelTop' });
    // Area Pengemasan
    steelTable('M-prep1', 13.8, 15.6, 16.4, 16.6, 0.40, 'N');
    steelTable('M-prep2', 13.8, 19.4, 16.2, 20.4, 0.40, 'S');
    shelf(21.2, 14.0, 22.0, 16.2, 0.82); shelf(21.2, 20.6, 22.0, 23.0, 0.82);
    carton(12.0, 22.2, 12.8, 23.0, 0.42);
    // Ruang Cuci Ompreng: mesin cuci di dinding utara (diberi penanda 'sink' agar bisa disorot), rak pengering di dinding timur
    solid(23.0, 1.0, 25.4, 1.8, 0.40, 'steel', { top: 'steelTop' });                  // meja masuk ompreng kotor
    solid(27.0, 1.0, 28.6, 1.8, 0.40, 'sink', { top: 'sinkTop' });                    // bak bilas
    solid(25.4, 1.0, 27.0, 2.0, 0.56, 'dishMachine', { top: 'dishTop', faceS: 'dishPanel', hl: 'sink' });
    box(25.55, 1.35, 25.95, 1.75, 0.56, 0.63, 'dishLamp', { top: 'dishLamp', hl: 'sink' });   // lampu indikator di atas mesin
    solid(32.4, 1.8, 33.0, 6.2, 0.82, 'rackSteel', { top: 'steelTop', rep: true });
    solid(23.0, 7.2, 24.8, 8.2, 0.40, 'steel', { top: 'steelTop' });
    steelTable('M-cuci', 26.6, 5.2, 28.6, 6.2, 0.40, 'S');
    // Ruang Pendingin: dua lemari es menempel ke dinding utara, kotak di sudut selatan
    solid(23.0, 11.0, 24.0, 11.7, 0.78, 'fridge', { top: 'steelTop' }); solid(24.0, 11.0, 25.0, 11.7, 0.78, 'fridge', { top: 'steelTop' });
    carton(29.2, 14.2, 30.0, 15.0, 0.5); carton(30.0, 14.4, 30.6, 15.0, 0.32);
    // Dock Pengiriman: Suzuki Carry menghadap timur, bak terbuka di sisi barat
    // (lantai bak 0,10-0,28, pagar bak sampai 0,44, kabin sampai 0,72, ban setinggi 0,18)
    box(27.6, 18.35, 31.0, 19.75, 0.10, 0.28, 'carBody', { faceW: 'carRear', top: 'carBak', bottom: 'tire', owner: 'car', hl: 'car' });
    box(27.6, 18.3, 29.7, 18.42, 0.28, 0.44, 'carBak', { top: 'carBak', owner: 'car', hl: 'car' });
    box(27.6, 19.68, 29.7, 19.8, 0.28, 0.44, 'carBak', { top: 'carBak', owner: 'car', hl: 'car' });
    box(29.6, 18.3, 29.75, 19.8, 0.28, 0.5, 'carBak', { top: 'carBak', owner: 'car', hl: 'car' });
    box(29.7, 18.3, 31.0, 19.8, 0.28, 0.72, 'carCab', { faceE: 'carFront', top: 'carRoof', owner: 'car', hl: 'car' });
    [[28.1, 18.2], [28.1, 19.8], [30.2, 18.2], [30.2, 19.8]].forEach(function (p) { box(p[0], p[1], p[0] + 0.45, p[1] + 0.12, 0, 0.18, 'tire', { owner: 'car' }); });
    collide(27.6, 18.2, 31.0, 19.9, 0.72, 'car');
    carton(23.0, 22.2, 23.9, 23.0, 0.5); carton(23.9, 22.4, 24.5, 23.0, 0.32);
    steelTable('M-dock', 23.8, 17.2, 25.6, 18.2, 0.38, 'S');
    locker('L-dock', 32.2, 21.2, 33.0, 22.0, 'W');

    return { boxes: boxes, colliders: colliders, hideSpots: hideSpots };
  }

  KD.MAP_DAPUR = {
    width: W,
    height: H,
    areas: AREAS,
    defaultArea: 3,
    buildGrid: buildGrid,
    buildFurniture: buildFurniture,

    playerStart: { x: 25.6, y: 3.8, yaw: Math.PI / 2 },
    ghostStart: { x: 5.0, y: 4.5, yaw: Math.PI / 2 },
    assistantStart: { x: 15.5, y: 18.2, yaw: 0 },
    exit: null,

    // Objektif ompreng
    trayCount: 10,
    sink: { x: 26.2, y: 2.55, r: 1.5 },                  // titik berdiri di depan mesin cuci ompreng
    carLoad: { x: 26.7, y: 19.05, r: 1.5 },              // di belakang bak Suzuki Carry (sisi barat)
    carDrive: { x: 30.4, y: 17.55, r: 1.35 },            // di samping pintu pengemudi

    lamps: [
      { x: 5.0, y: 4.5, ch: 1, i: 0.7, r: 5.5 },
      { x: 5.0, y: 13.0, ch: 0, i: 0.55, r: 5 },
      { x: 5.6, y: 19.5, ch: 2, i: 0.6, r: 4.5 },
      { x: 16.0, y: 4.0, ch: 0, i: 0.7, r: 5.5 },
      { x: 17.5, y: 9.5, ch: 1, i: 0.65, r: 5.5 },
      { x: 16.0, y: 17.5, ch: 0, i: 0.7, r: 5.5 },
      { x: 18.5, y: 21.0, ch: 2, i: 0.6, r: 4.5 },
      { x: 26.0, y: 4.5, ch: 0, i: 0.75, r: 5.5 },
      { x: 30.0, y: 8.0, ch: 3, i: 0.65, r: 5 },
      { x: 27.5, y: 12.8, ch: 1, i: 0.6, r: 4.5 },
      { x: 25.5, y: 19.0, ch: 0, i: 0.65, r: 5.5 },
      { x: 30.0, y: 21.5, ch: 3, i: 0.7, r: 5 }
    ],

    // Titik spawn ompreng kotor (z > 0: di atas meja/troli). 10 dipilih acak, maksimal 2 per area.
    traySpawns: [
      { x: 24.65, y: 7.6, z: 0.41 }, { x: 28.0, y: 5.8, z: 0.41 }, { x: 30.4, y: 9.0 }, { x: 29.3, y: 3.2 },
      { x: 13.0, y: 3.6 }, { x: 15.4, y: 5.9, z: 0.41 }, { x: 19.4, y: 7.0 }, { x: 13.2, y: 10.6 },
      { x: 14.2, y: 16.1, z: 0.41 }, { x: 15.5, y: 17.9 }, { x: 14.5, y: 19.9, z: 0.41 }, { x: 19.0, y: 21.2 },
      { x: 3.0, y: 3.2 }, { x: 8.0, y: 6.0 }, { x: 6.0, y: 11.5 }, { x: 5.0, y: 13.22, z: 0.29 },
      { x: 7.5, y: 19.0 }, { x: 4.5, y: 18.6 }, { x: 24.6, y: 13.5 }, { x: 29.8, y: 12.0 },
      { x: 24.6, y: 19.8 }, { x: 26.5, y: 21.4 }, { x: 24.8, y: 17.7, z: 0.39 }
    ],
    junkSpawns: [
      { x: 28.5, y: 14.0, type: 'can' }, { x: 13.5, y: 13.6, type: 'bottle' },
      { x: 5.5, y: 19.5, type: 'can' }, { x: 19.5, y: 21.6, type: 'bottle' }, { x: 7.6, y: 3.0, type: 'can' }
    ],

    waypoints: [
      [3, 4.5], [8, 5], [5.5, 7.6], [3.5, 11.5], [7.5, 14.5], [5, 18.5], [8, 21],
      [14, 3.5], [17, 7.5], [19.5, 11], [16.5, 10.6], [16, 14], [12.5, 18], [19, 18], [16, 21.5],
      [25, 4], [29, 3.5], [30, 9], [27, 12.5], [30.5, 12.8], [25, 20], [29.5, 21.5], [27.6, 17.0]
    ],
    assistantWaypoints: [
      [14, 17.5], [18.5, 14.3], [12.8, 18.6], [17.5, 13.5], [14, 8], [18, 3.5], [24.5, 6], [28.5, 8.5], [25, 20.5], [28, 21.5], [26, 12.5]
    ],

    // Dekorasi dinding: "x,y,sisiPengamat"
    decals: {
      '22,2,W': 'signCuci', '26,0,S': 'signMesin', '17,12,N': 'signMasak', '17,12,S': 'signPrep', '26,23,N': 'signDock',
      '25,15,N': 'signPendingin', '0,10,E': 'signLoker', '3,9,S': 'signGudang',
      '15,0,S': 'posterMBG', '30,10,S': 'posterMBG', '0,2,E': 'posterMBG', '24,23,N': 'posterCuciTangan',
      '33,17,W': 'rollerDoor', '33,18,W': 'rollerDoor', '33,19,W': 'rollerDoor', '33,20,W': 'rollerDoor', '33,21,W': 'rollerDoor'
    }
  };
})(window.KD = window.KD || {});
