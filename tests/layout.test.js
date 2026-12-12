/* Rasio layar: ukuran kanvas render, FOV, dan overlay mengikuti rasio dengan beban piksel yang tetap. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');

global.window = global;
const js = (f) => require(path.join(__dirname, '..', 'js', f));
['core/config.js', 'core/utils.js', 'world/mapData.js', 'world/mapManager.js', 'render/raycaster.js'].forEach(js);
const KD = global.KD, C = KD.CONFIG;

test('viewSize: 16:9 sama persis dengan ukuran lama, rasio lain menjaga jumlah piksel', () => {
  assert.deepStrictEqual(KD.viewSize('low', 16 / 9), { w: 384, h: 216 });
  assert.deepStrictEqual(KD.viewSize('medium', 16 / 9), { w: 512, h: 288 });
  assert.deepStrictEqual(KD.viewSize('high', 16 / 9), { w: 720, h: 405 });
  [4 / 3, 16 / 10, 18 / 9, 19.5 / 9, 20 / 9, 21 / 9, 2.4].forEach((a) => {
    ['low', 'medium', 'high'].forEach((q) => {
      const s = KD.viewSize(q, a), base = C.QUALITY[q];
      assert.ok(Math.abs(s.w / s.h / a - 1) < 0.01, q + ' ' + a + ' rasio ' + (s.w / s.h));
      assert.ok(Math.abs(s.w * s.h / (base.w * base.h) - 1) < 0.01, q + ' ' + a + ' jumlah piksel');
    });
  });
});

test('viewSize: rasio ekstrem dijepit, tidak menghasilkan kanvas aneh', () => {
  const wide = KD.viewSize('medium', 5), tall = KD.viewSize('medium', 0.5);
  assert.ok(Math.abs(wide.w / wide.h - C.ASPECT_MAX) < 0.02);
  assert.ok(Math.abs(tall.w / tall.h - C.ASPECT_MIN) < 0.02);
});

function canvas() { return { width: 0, height: 0, getContext: () => ({ createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), putImageData() {} }) }; }
function renderer(w, h) {
  const tex = new Proxy({}, { get: () => ({ data: new Uint32Array(4096).fill(0xff808080), width: 64, height: 64 }) });
  const map = new KD.MapManager(KD.MAP_DATA, KD.createEvents());
  const r = new KD.Raycaster(canvas(), { textures: tex, sprites: {} }, map);
  r.resize(w, h);
  return r;
}

test('FOV: horizontal 68 derajat di 16:9, makin lebar di layar lebar, tetap di layar yang lebih tinggi', () => {
  const base = Math.tan(C.FOV / 2);
  const s169 = KD.viewSize('medium', 16 / 9), s43 = KD.viewSize('medium', 4 / 3), s219 = KD.viewSize('medium', 21 / 9);
  assert.ok(Math.abs(renderer(s169.w, s169.h).hTan - base) < 1e-9);
  assert.ok(Math.abs(renderer(s43.w, s43.h).hTan - base) < 1e-9, '4:3 tidak menyempitkan FOV horizontal');
  const r = renderer(s219.w, s219.h);
  assert.ok(r.hTan > base * 1.25, '21:9 melebar');
  // FOV vertikal sama dengan 16:9 (tinggi setengah layar / jarak proyeksi)
  const vTan = (s169.h / 2) / renderer(s169.w, s169.h).proj, vTanWide = (s219.h / 2) / r.proj;
  assert.ok(Math.abs(vTan - vTanWide) < 0.01, 'FOV vertikal tetap: ' + vTan + ' vs ' + vTanWide);
});

test('render di berbagai rasio tanpa error dan seluruh piksel terisi', () => {
  [4 / 3, 16 / 10, 16 / 9, 20 / 9, 21 / 9, 2.7].forEach((a) => {
    const s = KD.viewSize('low', a), r = renderer(s.w, s.h);
    r.render({ x: 3, y: 5, z: 0.55, yaw: 0.87, pitch: 0 }, []);
    const px = new Uint32Array(r.image.data.buffer);
    let empty = 0;
    for (let i = 0; i < px.length; i++) if (px[i] === 0) empty++;
    assert.strictEqual(empty, 0, 'rasio ' + a.toFixed(2) + ' ada piksel kosong');
  });
});
