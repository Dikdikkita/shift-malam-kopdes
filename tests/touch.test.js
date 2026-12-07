/* Logika kontrol sentuh yang tidak butuh DOM: input virtual, gerak analog, dan teks petunjuk. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');

global.window = global;
global.addEventListener = () => {};
global.document = { addEventListener() {}, documentElement: { classList: { add() {} } } };
Object.defineProperty(global, 'navigator', { value: { userAgent: 'Android', maxTouchPoints: 5, platform: 'Linux' }, configurable: true });
global.location = { search: '?touch=1' };
global.window.location = global.location;
const js = (f) => require(path.join(__dirname, '..', 'js', f));
['core/config.js', 'core/utils.js', 'core/platform.js', 'core/inputManager.js', 'world/mapData.js', 'world/mapManager.js', 'entities/player.js'].forEach(js);
const KD = global.KD;

function makeInput() { return new KD.InputManager({ addEventListener() {} }); }

test('?touch=1 memaksa mode sentuh dan mengganti nama tombol di teks', () => {
  assert.strictEqual(KD.IS_TOUCH, true);
  assert.strictEqual(KD.tr('[E] Buka pintu   ·   [F] Ambil kunci'), '[AKSI] Buka pintu   ·   [AMBIL] Ambil kunci');
  assert.strictEqual(KD.tr('Tekan [G] atau [Q]'), 'Tekan [JATUH] atau [LEMPAR]');
});

test('tombol virtual dan tap terbaca seperti keyboard, dan tidak hilang oleh clear()', () => {
  const i = makeInput();
  i.setVirtual('ShiftLeft', true);
  i.tap('KeyE');
  assert.ok(i.isDown('ShiftLeft'));
  assert.ok(i.pressed('KeyE'));
  i.endFrame();
  assert.ok(!i.pressed('KeyE'), 'tap hanya berlaku satu frame');
  i.clear();
  assert.ok(i.isDown('ShiftLeft'), 'joystick yang masih ditekan tidak ikut terhapus');
  i.setVirtual('ShiftLeft', false);
  assert.ok(!i.isDown('ShiftLeft'));
});

test('gerak lihat dari sentuhan diteruskan dan dibatasi', () => {
  const i = makeInput();
  i.addLook(30, -10);
  i.addLook(1000, 0);
  const m = i.consumeMouse();
  assert.strictEqual(m.x, 230); // 30 + 1000 yang dibatasi 200 per panggilan
  assert.strictEqual(m.y, -10);
});

function playerOn(input) {
  const D = KD.MAP_DATA, map = new KD.MapManager(D, KD.createEvents());
  const p = new KD.Player(KD.createEvents());
  p.reset({ x: D.playerStart.x, y: D.playerStart.y, yaw: D.playerStart.yaw });
  const sx = p.x, sy = p.y;
  for (let k = 0; k < 20; k++) p.update(1 / 60, input, map);
  return { p, dist: Math.hypot(p.x - sx, p.y - sy) };
}

test('joystick: kecepatan jalan konstan, tidak bergantung pada besar dorongan', () => {
  const key = makeInput(); key.down.KeyW = true;
  const full = makeInput(); full.move = { f: 1, s: 0 };
  const diag = makeInput(); diag.move = { f: Math.SQRT1_2, s: Math.SQRT1_2 };
  const weak = makeInput(); weak.move = { f: 0.2, s: 0 };   // arah sama, besar kecil: tetap kecepatan penuh
  const a = playerOn(key).dist;
  assert.ok(a > 0.2, 'pemain bergerak');
  assert.ok(Math.abs(playerOn(full).dist - a) < 1e-6, 'joystick = kecepatan keyboard');
  assert.ok(Math.abs(playerOn(weak).dist - a) < 1e-6, 'dorongan kecil tetap kecepatan penuh');
  assert.ok(Math.abs(playerOn(diag).dist - a) < a * 0.35, 'diagonal tidak lebih cepat dari lurus (ada tabrakan dinding)');
});

test('sprint lewat tombol virtual menguras stamina', () => {
  const i = makeInput(); i.move = { f: 1, s: 0 }; i.setVirtual('ShiftLeft', true);
  const r = playerOn(i);
  assert.ok(r.p.sprinting);
  assert.ok(r.p.stamina < KD.CONFIG.PLAYER.staminaMax);
});

test('pengaturan lama dimigrasi: sensitivitas default baru di ponsel, pilihan lain dipertahankan', () => {
  const store = { 'kopdes-settings': JSON.stringify({ master: 55, ambient: 70, sensitivity: 100, quality: 'medium' }) };
  global.localStorage = { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; } };
  require(path.join(__dirname, '..', 'js', 'ui', 'settings.js'));
  const s = KD.Settings.load();
  assert.strictEqual(s.sensitivity, 130);
  assert.strictEqual(s.master, 55);
  assert.strictEqual(s.quality, 'medium');
  KD.Settings.save(Object.assign({}, s, { sensitivity: 90 }));
  assert.strictEqual(KD.Settings.load().sensitivity, 90, 'setelah v2 pilihan pengguna dihormati');
});

test('engine: layar 120 Hz dirender ~60 fps, layar 60 dan 90 Hz tidak dibatasi', () => {
  require(path.join(__dirname, '..', 'js', 'core', 'engine.js'));
  function run(intervalMs, frames) {
    let t = 0, cb = null, updates = 0, total = 0;
    global.requestAnimationFrame = (f) => { cb = f; };
    const e = new KD.Engine((dt) => { updates++; total += dt; }, () => {});
    e.start();
    for (let i = 0; i < frames; i++) { t += intervalMs; const f = cb; cb = null; f(t); }
    return { updates, total };
  }
  const r60 = run(16.67, 120), r90 = run(11.11, 180), r120 = run(8.33, 240), r144 = run(6.94, 288);
  assert.ok(r60.updates >= 118, '60 Hz: setiap frame (' + r60.updates + ')');
  assert.ok(r90.updates >= 175, '90 Hz: setiap frame (' + r90.updates + ')');
  assert.ok(r120.updates >= 118 && r120.updates <= 125, '120 Hz: ~60 fps (' + r120.updates + ')');
  assert.ok(r144.updates >= 135 && r144.updates <= 150, '144 Hz: ~72 fps (' + r144.updates + ')');
  assert.ok(Math.abs(r120.total - 240 * 0.00833) < 0.1, 'total waktu game tetap sama (kecepatan gerak tidak berubah)');
});
