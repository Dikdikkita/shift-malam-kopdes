/* Data level Koperasi Desa Merah Putih: grid 2D, furnitur, lampu, dan titik spawn. */
(function (KD) {
  'use strict';

  var W = 32, H = 24;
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

    vline(9, 1, 22); vline(22, 1, 22);
    hline(9, 1, 8); hline(14, 1, 8); hline(12, 10, 21); hline(7, 23, 30); hline(15, 23, 30);

    // Bukaan lebar (tanpa pintu)
    [[9, 11], [9, 12], [9, 17], [9, 18], [2, 14], [3, 14], [6, 14], [7, 14],
      [10, 12], [11, 12], [15, 12], [16, 12], [20, 12], [21, 12]].forEach(function (c) { set(c[0], c[1], '.'); });
    // Pintu geser
    [[9, 4], [4, 9], [22, 3], [22, 10], [22, 13], [22, 19], [26, 7], [28, 15]].forEach(function (c) { set(c[0], c[1], 'D'); });
    // Pintu keluar utama
    set(4, 23, 'X'); set(5, 23, 'X');

    return g.map(function (r) { return r.join(''); });
  }

  var AREAS = [
    { id: 'gudang', name: 'Gudang Penyimpanan', x0: 1, y0: 1, x1: 9, y1: 9, wall: 'wallConcrete', floor: 'floorConcrete' },
    { id: 'lorong', name: 'Lorong Barat', x0: 1, y0: 10, x1: 9, y1: 14, wall: 'wallPlaster', floor: 'floorCeramic' },
    { id: 'kasir', name: 'Area Kasir', x0: 1, y0: 15, x1: 9, y1: 23, wall: 'wallPlaster', floor: 'floorCeramic' },
    { id: 'rak', name: 'Lorong Rak Barang', x0: 10, y0: 1, x1: 22, y1: 12, wall: 'wallPlaster', floor: 'floorCeramic' },
    { id: 'utama', name: 'Area Utama Koperasi', x0: 10, y0: 13, x1: 22, y1: 23, wall: 'wallPlaster', floor: 'floorCeramic' },
    { id: 'admin', name: 'Ruang Administrasi', x0: 23, y0: 1, x1: 31, y1: 7, wall: 'wallAdmin', floor: 'floorWood' },
    { id: 'istirahat', name: 'Ruang Istirahat', x0: 23, y0: 8, x1: 31, y1: 15, wall: 'wallWood', floor: 'floorWood' },
    { id: 'toilet', name: 'Toilet', x0: 23, y0: 16, x1: 31, y1: 23, wall: 'wallTile', floor: 'floorTile' }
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

    function shelf(x0, y0, x1, y1) { solid(x0, y0, x1, y1, 0.82, 'shelf', { top: 'wood', rep: true }); }
    function carton(x0, y0, x1, y1, h) { solid(x0, y0, x1, y1, h, 'carton', { top: 'cartonTop' }); }
    function sack(x0, y0, x1, y1, h) { solid(x0, y0, x1, y1, h, 'sack', { rep: true }); }
    function table(x0, y0, x1, y1, h, goods) {
      box(x0, y0, x1, y1, h - 0.05, h, 'wood');
      [[x0, y0], [x1 - 0.07, y0], [x0, y1 - 0.07], [x1 - 0.07, y1 - 0.07]].forEach(function (p) {
        box(p[0], p[1], p[0] + 0.07, p[1] + 0.07, 0, h - 0.05, 'wood');
      });
      collide(x0, y0, x1, y1, h);
      if (goods) {
        box(x0 + 0.12, y0 + 0.12, x0 + 0.42, y0 + 0.42, h, h + 0.13, 'carton', { top: 'cartonTop' });
        box(x1 - 0.4, y1 - 0.36, x1 - 0.14, y1 - 0.14, h, h + 0.09, 'sack');
      }
    }
    function chair(cx, cy, facing) {
      var s = 0.17, v = VEC[facing];
      box(cx - s, cy - s, cx + s, cy + s, 0.2, 0.24, 'wood');
      [[-s, -s], [s - 0.05, -s], [-s, s - 0.05], [s - 0.05, s - 0.05]].forEach(function (p) {
        box(cx + p[0], cy + p[1], cx + p[0] + 0.05, cy + p[1] + 0.05, 0, 0.2, 'wood');
      });
      // sandaran di sisi belakang
      var bx = -v[0] * (s - 0.025), by = -v[1] * (s - 0.025);
      var hw = v[0] ? 0.025 : s, hd = v[1] ? 0.025 : s;
      box(cx + bx - hw, cy + by - hd, cx + bx + hw, cy + by + hd, 0.24, 0.5, 'wood');
      collide(cx - s, cy - s, cx + s, cy + s, 0.5);
    }
    function wardrobe(id, x0, y0, x1, y1, front) {
      var face = { W: 'faceW', E: 'faceE', N: 'faceN', S: 'faceS' }[front];
      var opt = { top: 'wood', owner: id };
      opt[face] = 'wardrobeFront';
      box(x0, y0, x1, y1, 0, 0.88, 'wardrobeSide', opt);
      collide(x0, y0, x1, y1, 0.88, id);
      var v = VEC[front], cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      var hx = (x1 - x0) / 2, hy = (y1 - y0) / 2;
      var ex = cx + v[0] * (hx + 0.42), ey = cy + v[1] * (hy + 0.42);
      hideSpots.push({
        id: id, type: 'lemari', x0: x0, y0: y0, x1: x1, y1: y1,
        entry: { x: ex, y: ey },
        cam: { x: cx + v[0] * hx * 0.9, y: cy + v[1] * hy * 0.9, z: 0.57, yaw: DIR[front] }
      });
    }
    function bed(id, x0, y0, x1, y1, open) {
      var L = 0.09;
      [[x0, y0], [x1 - L, y0], [x0, y1 - L], [x1 - L, y1 - L]].forEach(function (p) {
        box(p[0], p[1], p[0] + L, p[1] + L, 0, 0.19, 'wood', { owner: id });
      });
      box(x0, y0, x1, y1, 0.19, 0.24, 'wood', { bottom: 'bedUnder', owner: id });
      box(x0 + 0.03, y0 + 0.03, x1 - 0.03, y1 - 0.03, 0.24, 0.33, 'mattress', { owner: id });
      box(x0 + 0.15, y0 + 0.1, x1 - 0.15, y0 + 0.45, 0.33, 0.39, 'pillow', { owner: id });
      collide(x0, y0, x1, y1, 0.39, id);
      var v = VEC[open], cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      var hx = (x1 - x0) / 2, hy = (y1 - y0) / 2;
      hideSpots.push({
        id: id, type: 'kasur', x0: x0, y0: y0, x1: x1, y1: y1,
        entry: { x: cx + v[0] * (hx + 0.42), y: cy + v[1] * (hy + 0.42) },
        cam: { x: cx - v[0] * hx * 0.3, y: cy - v[1] * hy * 0.3, z: 0.11, yaw: DIR[open] }
      });
    }

    // Gudang
    shelf(1.0, 1.0, 4.0, 1.45);
    shelf(8.55, 1.6, 9.0, 3.4);
    wardrobe('L-gudang', 6.4, 1.0, 7.3, 1.55, 'S');
    carton(1.0, 3.0, 1.8, 3.8, 0.55); carton(1.0, 3.8, 1.7, 4.5, 0.35);
    carton(3.2, 3.2, 4.2, 4.2, 0.72); carton(4.2, 3.4, 4.8, 4.0, 0.4);
    carton(3.0, 6.0, 3.7, 6.7, 0.45);
    carton(6.2, 5.6, 7.2, 6.6, 0.76); carton(7.2, 5.8, 7.8, 6.4, 0.35);
    sack(1.0, 7.9, 2.4, 9.0, 0.35);
    bed('K-gudang', 7.9, 7.2, 9.0, 8.9, 'W');

    // Lorong barat
    wardrobe('L-lorong', 1.0, 11.0, 1.55, 11.9, 'E');
    bed('K-lorong', 1.0, 12.35, 1.95, 14.0, 'E');
    solid(5.6, 10.0, 6.6, 10.55, 0.78, 'fridge', { top: 'metal' });
    carton(7.8, 10.0, 8.5, 10.7, 0.5); carton(8.5, 10.0, 9.0, 10.5, 0.7);
    solid(4.0, 13.6, 5.9, 14.0, 0.24, 'wood');

    // Kasir
    solid(1.0, 18.6, 4.2, 19.2, 0.44, 'counter', { top: 'wood', rep: true });
    box(2.6, 18.72, 3.1, 19.08, 0.44, 0.57, 'metal', { faceS: 'screen' });
    chair(2.8, 19.8, 'N');
    shelf(1.0, 20.3, 1.45, 22.6);
    shelf(4.0, 15.0, 5.9, 15.4);
    carton(1.0, 15.0, 1.7, 15.7, 0.4);
    wardrobe('L-kasir', 8.35, 20.6, 9.0, 21.5, 'W');

    // Lorong rak
    [11.6, 14.4, 17.2, 19.9].forEach(function (x) {
      shelf(x, 2.0, x + 0.6, 5.2);
      shelf(x, 6.8, x + 0.6, 10.0);
    });
    carton(15.8, 1.0, 16.6, 1.5, 0.4); carton(16.6, 1.0, 17.1, 1.45, 0.25);

    // Area utama
    table(12.0, 15.5, 14.0, 16.5, 0.36, true);
    table(17.5, 15.5, 19.5, 16.5, 0.36, true);
    shelf(12.2, 19.0, 15.0, 19.6);
    shelf(17.0, 19.0, 19.8, 19.6);
    sack(10.0, 21.4, 11.8, 23.0, 0.5);
    carton(21.3, 16.8, 22.0, 17.6, 0.6);
    carton(12.6, 13.0, 13.4, 13.6, 0.45);
    table(20.0, 20.8, 21.4, 21.6, 0.38, false);
    chair(18.0, 22.5, 'N'); chair(18.8, 22.5, 'N');
    wardrobe('L-utama', 15.2, 22.45, 16.1, 23.0, 'N');

    // Administrasi
    solid(23.0, 1.0, 25.0, 1.5, 0.7, 'cabinet', { top: 'metal', rep: true });
    solid(29.4, 1.0, 30.2, 1.6, 0.45, 'metal');
    table(26.6, 2.4, 28.4, 3.2, 0.38, false);
    box(27.25, 2.55, 27.75, 2.65, 0.38, 0.62, 'metal', { faceN: 'screen' });
    chair(27.5, 1.9, 'S');
    table(23.0, 5.8, 24.4, 7.0, 0.38, true);
    chair(24.9, 6.4, 'W');
    carton(30.2, 6.2, 31.0, 7.0, 0.45);
    wardrobe('L-admin', 30.4, 3.8, 31.0, 4.7, 'W');

    // Ruang istirahat
    bed('K-istirahat1', 29.9, 8.4, 31.0, 10.2, 'W');
    bed('K-istirahat2', 29.9, 12.4, 31.0, 14.2, 'W');
    table(25.6, 10.8, 26.8, 11.6, 0.34, false);
    chair(25.2, 11.2, 'E'); chair(27.2, 11.2, 'W');
    solid(27.6, 8.0, 28.8, 8.45, 0.65, 'cabinet', { top: 'wood', rep: true });
    wardrobe('L-istirahat', 23.4, 14.45, 24.3, 15.0, 'N');

    // Toilet
    solid(23.0, 16.0, 25.5, 16.45, 0.4, 'porcelain');
    [25.4, 27.4, 29.4].forEach(function (x) { solid(x, 20.7, x + 0.1, 23.0, 0.86, 'partition', { rep: true }); });
    [23.9, 26.2, 28.2].forEach(function (x) {
      solid(x, 22.45, x + 0.5, 23.0, 0.22, 'porcelain');
      box(x + 0.05, 22.85, x + 0.45, 23.0, 0.22, 0.45, 'porcelain');
    });
    carton(23.0, 22.4, 23.45, 23.0, 0.25);
    wardrobe('L-toilet', 30.4, 17.2, 31.0, 18.1, 'W');

    return { boxes: boxes, colliders: colliders, hideSpots: hideSpots };
  }

  KD.MAP_DATA = {
    width: W,
    height: H,
    areas: AREAS,
    defaultArea: 4,
    buildGrid: buildGrid,
    buildFurniture: buildFurniture,

    playerStart: { x: 28.6, y: 9.3, yaw: Math.PI },
    ghostStart: { x: 5.2, y: 5.0, yaw: Math.PI / 2 },
    exit: { x: 5.0, y: 23.0, tiles: [[4, 23], [5, 23]] },

    // channel: 0 stabil, 1 berkedip pelan, 2 berkedip cepat, 3 rusak
    lamps: [
      { x: 4.6, y: 5.0, ch: 2, i: 0.75, r: 5 },
      { x: 4.8, y: 12.0, ch: 0, i: 0.45, r: 4.5 },
      { x: 4.5, y: 17.0, ch: 1, i: 0.75, r: 5 },
      { x: 6.0, y: 21.5, ch: 0, i: 0.55, r: 4.5 },
      { x: 13.3, y: 4.0, ch: 0, i: 0.6, r: 5 },
      { x: 18.8, y: 8.4, ch: 1, i: 0.65, r: 5 },
      { x: 16.0, y: 11.0, ch: 3, i: 0.6, r: 4.5 },
      { x: 13.2, y: 17.6, ch: 0, i: 0.6, r: 5.5 },
      { x: 19.2, y: 17.6, ch: 2, i: 0.65, r: 5.5 },
      { x: 16.0, y: 21.4, ch: 0, i: 0.45, r: 4 },
      { x: 27.0, y: 4.0, ch: 0, i: 0.7, r: 5.5 },
      { x: 26.8, y: 11.4, ch: 1, i: 0.75, r: 5.5 },
      { x: 27.0, y: 18.6, ch: 3, i: 0.8, r: 5.5 }
    ],

    // Titik spawn kunci (z > 0 berarti tergeletak di atas meja)
    keySpawns: [
      { x: 2.2, y: 2.2 }, { x: 8.2, y: 4.2 }, { x: 5.2, y: 7.9 }, { x: 2.2, y: 5.8 },
      { x: 8.4, y: 13.4 }, { x: 6.9, y: 10.5 },
      { x: 1.6, y: 17.6 }, { x: 1.8, y: 18.9, z: 0.44 }, { x: 7.9, y: 22.4 }, { x: 1.9, y: 22.5 },
      { x: 13.3, y: 2.4 }, { x: 16.1, y: 8.4 }, { x: 18.9, y: 3.6 }, { x: 21.3, y: 8.0 }, { x: 10.5, y: 1.5 },
      { x: 13.0, y: 16.0, z: 0.36 }, { x: 21.5, y: 22.5 }, { x: 13.6, y: 20.8 }, { x: 19.0, y: 14.0 },
      { x: 27.0, y: 2.8, z: 0.38 }, { x: 28.6, y: 6.2 }, { x: 23.6, y: 2.2 },
      { x: 26.2, y: 11.2, z: 0.34 }, { x: 24.0, y: 8.6 }, { x: 28.2, y: 14.4 },
      { x: 24.5, y: 21.5 }, { x: 28.4, y: 21.5 }, { x: 30.4, y: 22.3 }, { x: 26.0, y: 17.4 }
    ],

    // Barang yang bisa dilempar untuk mengalihkan perhatian
    junkSpawns: [
      { x: 26.8, y: 12.4, type: 'can' }, { x: 13.4, y: 9.0, type: 'bottle' },
      { x: 5.4, y: 17.2, type: 'can' }, { x: 20.8, y: 14.8, type: 'bottle' },
      { x: 5.6, y: 6.8, type: 'can' }
    ],

    waypoints: [
      [3, 5], [5.2, 7.6], [5.8, 2.6], [3.5, 11.5], [7, 12.5], [6.8, 17], [6.8, 21], [3, 16.5],
      [13.3, 3], [16, 6], [18.8, 9], [13.3, 11], [21.2, 1.8], [16, 14], [11, 17.5], [16, 21],
      [21, 18], [24.5, 4], [28.8, 5.4], [26, 9.3], [25, 13], [26, 18.5], [29.6, 19.6]
    ],

    // Dekorasi dinding: "x,y,sisiPengamat"
    decals: {
      '13,12,S': 'bannerL', '14,12,S': 'bannerR', '18,12,S': 'poster',
      '3,9,S': 'signGudang', '22,2,W': 'signAdmin', '22,9,W': 'signRest', '22,18,W': 'signToilet',
      '3,23,N': 'signExit', '6,23,N': 'signExit',
      '25,0,S': 'flag', '29,0,S': 'calendar', '25,7,S': 'calendar',
      '1,23,N': 'poster', '16,0,S': 'poster', '24,23,N': 'mirror'
    }
  };
})(window.KD = window.KD || {});
