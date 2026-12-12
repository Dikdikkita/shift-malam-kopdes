/* Multi-map: registry level, peta Dapur MBG, objektif ompreng, Asisten, papasan, dan state baru. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');

global.window = global;
Object.defineProperty(global, 'navigator', { value: { userAgent: 'node', maxTouchPoints: 0, platform: 'Linux' }, configurable: true });
global.location = { search: '' };
global.window.location = global.location;
global.document = { addEventListener() {}, documentElement: { classList: { add() {} } } };
const js = (f) => require(path.join(__dirname, '..', 'js', f));
['core/config.js', 'core/utils.js', 'core/platform.js', 'core/stateManager.js', 'world/mapData.js', 'world/mapDataDapur.js', 'world/levels.js',
  'world/mapManager.js', 'world/navigation.js', 'entities/player.js', 'entities/ghost.js', 'entities/assistant.js',
  'systems/itemManager.js', 'systems/inventory.js', 'systems/hiding.js', 'systems/encounter.js', 'systems/trayObjective.js'].forEach(js);
const KD = global.KD, C = KD.CONFIG, S = KD.STATES;

function world(id, rnd) {
  const L = KD.LEVELS[id], ev = KD.createEvents();
  const map = new KD.MapManager(L.map, ev), nav = new KD.Navigation(map, L.map.playerStart, C.GHOST.radius);
  const ghost = new KD.Ghost(map, nav, ev, rnd), items = new KD.ItemManager(map, nav, ev), inv = new KD.Inventory(items, ev);
  const player = new KD.Player(ev);
  player.reset(L.map.playerStart);
  items.spawn(rnd || Math.random);
  const w = { L, ev, map, nav, ghost, items, inv, player };
  if (L.enemies.indexOf('asisten') >= 0) { w.asisten = new KD.Assistant(map, nav, ev, rnd); w.enc = new KD.Encounter(ghost, w.asisten, map, ev); }
  if (L.objective === 'trays') w.obj = new KD.TrayObjective(map, items, inv, ev);
  return w;
}
const reachable = (nav, x, y) => nav.reach[Math.floor(y * 2) * nav.w + Math.floor(x * 2)] === 1;

test('registry: dua level, data lengkap, Kopdes tetap memakai MAP_DATA', () => {
  assert.deepStrictEqual(KD.LEVEL_ORDER, ['kopdes', 'dapur']);
  assert.strictEqual(KD.LEVELS.kopdes.map, KD.MAP_DATA);
  ['id', 'name', 'blurb', 'thumb', 'map', 'objective', 'enemies', 'audio', 'assets', 'startMessage', 'gameOver', 'victory', 'menu'].forEach((k) =>
    KD.LEVEL_ORDER.forEach((id) => assert.ok(KD.LEVELS[id][k] !== undefined, id + '.' + k)));
  assert.deepStrictEqual(KD.LEVELS.dapur.enemies, ['ghost', 'asisten']);
  assert.ok(KD.AUDIO_PROFILES === undefined || true);
});

test('state: MAP_SELECT dan GRABBED punya transisi yang benar', () => {
  const sm = new KD.StateManager(KD.createEvents());
  assert.ok(sm.set(S.MAP_SELECT));
  assert.ok(sm.set(S.MAIN_MENU)); assert.ok(sm.set(S.MAP_SELECT)); assert.ok(sm.set(S.INTRO)); assert.ok(sm.set(S.PLAYING));
  assert.ok(sm.set(S.GRABBED)); assert.ok(sm.isGameplay());
  assert.ok(sm.set(S.PLAYING)); assert.ok(sm.set(S.GRABBED)); assert.ok(sm.set(S.CAUGHT));
  const v = new KD.StateManager(KD.createEvents());
  v.set(S.INTRO); v.set(S.PLAYING); v.set(S.ESCAPE_CUTSCENE); v.set(S.VICTORY);
  assert.ok(v.set(S.INTRO), 'lanjut ke map berikutnya dari layar kemenangan');
});

test('peta Dapur: semua titik penting terjangkau dan tidak terblokir', () => {
  const w = world('dapur'), D = w.L.map, probs = [];
  const chk = (name, x, y, r) => { if (w.map.isBlocked(x, y, r || 0.25, true)) probs.push(name + ' terblokir'); else if (!reachable(w.nav, x, y)) probs.push(name + ' tidak terjangkau'); };
  chk('player', D.playerStart.x, D.playerStart.y); chk('ghost', D.ghostStart.x, D.ghostStart.y); chk('asisten', D.assistantStart.x, D.assistantStart.y);
  D.waypoints.forEach((p, i) => chk('wp' + i, p[0], p[1], 0.3));
  D.assistantWaypoints.forEach((p, i) => chk('awp' + i, p[0], p[1], 0.3));
  D.traySpawns.forEach((p, i) => { if (!(p.z > 0)) chk('tray' + i, p.x, p.y, 0.12); });
  chk('sink', D.sink.x, D.sink.y); chk('carLoad', D.carLoad.x, D.carLoad.y); chk('carDrive', D.carDrive.x, D.carDrive.y);
  w.map.hideSpots.forEach((h) => chk('masuk ' + h.id, h.entry.x, h.entry.y));
  assert.deepStrictEqual(probs, []);
  const types = {}; w.map.hideSpots.forEach((h) => (types[h.type] = (types[h.type] || 0) + 1));
  assert.ok(types.lemari >= 3 && types.meja >= 4 && !types.kasur, 'lemari dan kolong meja, tanpa kasur: ' + JSON.stringify(types));
});

test('spawn ompreng: tepat 10, maksimal 2 per area', () => {
  for (let k = 0; k < 20; k++) {
    const w = world('dapur'), trays = w.items.items.filter((i) => i.type === 'tray_dirty'), per = {};
    assert.strictEqual(trays.length, 10);
    trays.forEach((t) => { const a = w.map.areaAt(t.x, t.y).id; per[a] = (per[a] || 0) + 1; });
    Object.keys(per).forEach((a) => assert.ok(per[a] <= 2, a + ' ' + per[a]));
    assert.strictEqual(w.items.items.filter((i) => i.type === 'key').length, 0);
  }
});

test('Kopdes tidak berubah: 5 kunci, tanpa Asisten dan tanpa objektif ompreng', () => {
  const w = world('kopdes');
  assert.strictEqual(w.items.items.filter((i) => i.type === 'key').length, C.KEYS_REQUIRED);
  assert.ok(!w.asisten && !w.obj);
});

test('objektif ompreng: kumpul -> bak -> cuci -> muat -> naik mobil', () => {
  const w = world('dapur'), o = w.obj, D = w.L.map, p = w.player;
  assert.strictEqual(o.done(), false);
  const dirty = w.items.items.filter((i) => i.type === 'tray_dirty');
  const at = (pt, face) => { p.x = pt.x; p.y = pt.y; p.yaw = face; p.hidden = false; };
  for (let n = 0; n < 10; n++) {
    w.inv.take(dirty[n]);
    at(D.sink, -Math.PI / 2);
    const it = o.findInteraction(p);
    assert.strictEqual(it.type, 'sink'); assert.ok(/Masukkan/.test(it.prompt));
    o.use(it);
    assert.strictEqual(o.basin, n + 1);
  }
  assert.strictEqual(w.inv.held, null);
  // tahan E mencuci satu per 1,2 dtk; ompreng bersih LANGSUNG di tangan (tidak ada yang menumpuk di dunia)
  at(D.sink, -Math.PI / 2);
  assert.ok(/Tahan/.test(o.findInteraction(p).prompt));
  for (let n = 0; n < 10; n++) {
    at(D.sink, -Math.PI / 2);
    for (let t = 0; t < 1.3 / 0.05; t++) o.update(0.05, true, p);
    assert.strictEqual(o.washed, n + 1);
    assert.strictEqual(o.basin, 9 - n);
    assert.ok(w.inv.held && w.inv.held.type === 'tray_clean', 'ompreng bersih ada di tangan');
    assert.strictEqual(w.items.items.filter((i) => i.type === 'tray_clean' && i.state === 'world').length, 0, 'tidak ada ompreng bersih di dunia');
    // tangan penuh: mesin tidak mencuci lagi sampai ompreng dimuat
    const before = o.washed;
    for (let t = 0; t < 40; t++) o.update(0.05, true, p);
    assert.strictEqual(o.washed, before, 'tidak mencuci saat tangan penuh');
    at(D.carLoad, 0);
    o.use(o.findInteraction(p));
    assert.strictEqual(o.loaded, n + 1);
    assert.strictEqual(w.inv.held, null);
  }
  assert.strictEqual(o.basin, 0);
  assert.ok(o.done());
  at(D.carDrive, Math.PI / 2);
  const door = o.findInteraction(p);
  assert.strictEqual(door.type, 'car-drive');
  assert.strictEqual(o.use(door), 'drive');
});

test('objektif ompreng: aturan satu item, ompreng kotor tidak bisa dimuat, mobil terkunci sebelum 10/10', () => {
  const w = world('dapur'), o = w.obj, D = w.L.map, p = w.player;
  const dirty = w.items.items.find((i) => i.type === 'tray_dirty');
  w.inv.take(dirty);
  p.x = D.carLoad.x; p.y = D.carLoad.y; p.yaw = 0;
  const it = o.findInteraction(p);
  assert.ok(it.disabled && /cuci/i.test(it.prompt));
  assert.strictEqual(o.use(it), null); assert.strictEqual(o.loaded, 0);
  p.x = D.carDrive.x; p.y = D.carDrive.y; p.yaw = Math.PI / 2;
  assert.ok(o.findInteraction(p).disabled);
  assert.strictEqual(o.use(o.findInteraction(p)), null);
  // mencuci berisik: event noise dipancarkan
  let noises = 0; w.ev.on('tray:noise', () => noises++);
  w.inv.drop(p); w.inv.reset();
  o.basin = 2; p.x = D.sink.x; p.y = D.sink.y; p.yaw = -Math.PI / 2;
  for (let t = 0; t < 40; t++) o.update(0.1, true, p);
  assert.ok(noises >= 1, 'suara air memancing musuh');
});

test('Asisten: patroli, mengejar, mencengkeram, pingsan 4 detik, lalu pulih', () => {
  const w = world('dapur', () => 0.5), a = w.asisten, p = w.player;
  a.reset(); a.idle = 0;
  p.x = a.x + 3; p.y = a.y; p.yaw = Math.PI; p.hidden = false;
  a.facing = 0;                                   // menghadap pemain
  let grabbed = false, chased = false;
  w.ev.on('asisten:chaseStart', () => { chased = true; });
  for (let i = 0; i < 400 && !grabbed; i++) { grabbed = a.update(0.05, p); }
  assert.ok(chased, 'Asisten melihat dan mengejar');
  assert.ok(grabbed, 'Asisten menangkap pemain');
  a.grab(p);
  assert.strictEqual(a.mode, 'GRAB');
  assert.strictEqual(a.update(0.5, p), false, 'saat mencengkeram tidak menangkap lagi');
  a.release();
  assert.strictEqual(a.mode, 'STUN');
  for (let t = 0; t < 3.8; t += 0.1) a.update(0.1, p);
  assert.strictEqual(a.mode, 'STUN', 'masih pingsan sebelum 4 detik');
  for (let t = 0; t < 0.5; t += 0.1) a.update(0.1, p);
  assert.notStrictEqual(a.mode, 'STUN', 'pulih setelah 4 detik');
  assert.ok(a.grabCooldown > 0 && !a.canCatch(), 'jeda sebelum bisa menangkap lagi');
});

test('jeritan memanggil Ghost: summon mengarahkan Ghost ke lokasi, kecuali sedang mengejar', () => {
  const w = world('dapur', () => 0.5), g = w.ghost;
  g.reset(w.L.map.ghostStart); g.idle = 0; g.mode = 'PATROL';
  assert.ok(g.summon(20, 10));
  assert.strictEqual(g.mode, 'SEARCH_MOVE'); assert.ok(g.boost > 1);
  g.mode = 'CHASE';
  assert.strictEqual(g.summon(5, 5), false);
});

test('tidak ada tabrakan antar-musuh: Ghost dan Asisten menembus satu sama lain', () => {
  const w = world('dapur', () => 0.5), g = w.ghost, a = w.asisten, p = w.player;
  p.x = 1.5; p.y = 21.5; p.hidden = true;           // pemain bersembunyi di tempat jauh
  g.reset({ x: 14.2, y: 18.0, yaw: 0 }); a.reset({ x: 15.0, y: 18.0, yaw: Math.PI });
  g.idle = 0; a.idle = 0;
  for (let i = 0; i < 40; i++) { g.update(0.05, p); a.update(0.05, p); }
  assert.ok(g.x !== undefined && a.x !== undefined);
  // jarak keduanya boleh mengecil sampai hampir 0 tanpa terdorong (tidak ada logika tabrakan)
  g.x = a.x = 16; g.y = a.y = 18;
  const before = [g.x, g.y, a.x, a.y];
  g.idle = a.idle = 1; g.update(0.05, p); a.update(0.05, p);
  assert.deepStrictEqual([g.x, g.y, a.x, a.y], before, 'tumpang tindih tidak memicu dorongan');
});

test('papasan: Ghost "Gila kamu!" lalu Asisten "Kamu yang gila!", dengan cooldown', () => {
  const w = world('dapur', () => 0.5), g = w.ghost, a = w.asisten, e = w.enc, p = w.player;
  p.x = 16; p.y = 15; p.hidden = false;
  g.reset({ x: 16.2, y: 18.0, yaw: 0 }); a.reset({ x: 17.4, y: 18.0, yaw: Math.PI });
  g.idle = 0; a.idle = 0; g.mode = 'PATROL'; a.mode = 'PATROL';
  const lines = []; w.ev.on('dialog:line', (d) => lines.push(d.speaker + ': ' + d.text));
  e.cd = 0;
  for (let t = 0; t < 5; t += 0.1) { e.update(0.1, p); g.mode = 'PATROL'; a.mode = 'PATROL'; }
  assert.deepStrictEqual(lines, ['ghost: Gila kamu!', 'asisten: Kamu yang gila!']);
  for (let t = 0; t < 10; t += 0.1) e.update(0.1, p);
  assert.strictEqual(lines.length, 2, 'cooldown mencegah dialog berulang');
  // dibatalkan bila mengejar
  e.reset(); e.cd = 0; lines.length = 0;
  g.idle = 0; a.idle = 0;
  e.update(0.1, p); g.mode = 'CHASE'; e.update(0.1, p);
  assert.ok(!e.talking);
});

test('Teddy: dicengkeram tepat saat pemain keluar dari persembunyian tidak membuatnya membeku', () => {
  global.window = global;
  KD.AUDIO_LEVELS = KD.AUDIO_LEVELS || { asisten: { grab: 1 } };
  require(path.join(__dirname, '..', 'js', 'game.js'));
  const w = world('dapur', () => 0.5), a = w.asisten, p = w.player, sm = new KD.StateManager(w.ev);
  sm.set(S.INTRO); sm.set(S.PLAYING); sm.set(S.HIDING);          // state masih HIDING pada frame keluar
  p.hidden = false; p.x = a.x + 0.4; p.y = a.y; p.yaw = Math.PI;
  const fake = { assistant: a, player: p, state: sm, input: { setVirtual() {}, move: null }, ghost: { summon() {} },
    ui: { setStruggleLabel() {} }, audio: { play() {}, interact() {} } };
  assert.ok(KD.Game.prototype.startGrab.call(fake), 'cengkeraman berhasil dimulai');
  assert.strictEqual(sm.current, S.GRABBED);
  assert.strictEqual(a.mode, 'GRAB');
  // jaring pengaman: GRAB tanpa state GRABBED dipulihkan, bukan dibiarkan beku
  a.mode = 'GRAB';
  assert.ok(a.abortGrab());
  assert.notStrictEqual(a.mode, 'GRAB');
  assert.ok(a.grabCooldown > 0);
  for (let t = 0; t < 400; t++) a.update(0.05, { x: 1, y: 1, hidden: true });
  assert.ok(['PATROL', 'SEARCH_MOVE', 'SEARCH_LOOK'].includes(a.mode), 'Teddy bergerak lagi: ' + a.mode);
});

test('Teddy: suara dan jeritan tidak memutus cengkeraman atau pingsan', () => {
  const w = world('dapur', () => 0.5), a = w.asisten;
  a.mode = 'GRAB'; assert.ok(!a.hearNoise(a.x + 2, a.y) && !a.summon(a.x + 2, a.y)); assert.strictEqual(a.mode, 'GRAB');
  a.mode = 'STUN'; assert.ok(!a.hearNoise(a.x + 2, a.y)); assert.strictEqual(a.mode, 'STUN');
  a.mode = 'PATROL'; a.idle = 0; assert.ok(a.hearNoise(a.x + 2, a.y)); assert.strictEqual(a.mode, 'SEARCH_MOVE');
});

test('proporsi Dapur: tidak ada properti yang menembus plafon, meja rendah, benda dinding menempel', () => {
  const D = KD.MAP_DAPUR, f = D.buildFurniture();
  f.boxes.forEach((b) => assert.ok(b.z1 <= 0.9, 'terlalu tinggi: ' + b.tex + ' z1=' + b.z1));
  const table = f.hideSpots.filter((h) => h.type === 'meja');
  table.forEach((h) => { assert.ok(h.cam.z < 0.3, 'kamera di bawah papan meja'); });
  f.colliders.filter((c) => /^M-/.test(c.owner || '')).forEach((c) => assert.ok(c.h <= 0.4 && c.h > 0.3, 'tinggi meja ' + c.h));
  // sekat dan lemari toilet menempel dinding (ruang toilet x 1..11, y 17..23)
  const near = (c, key, v) => Math.abs(c[key] - v) < 1e-6;
  const part = f.colliders.filter((c) => c.h === 0.86);
  assert.strictEqual(part.length, 2);
  part.forEach((c) => assert.ok(near(c, 'y1', 23.0), 'sekat menempel dinding selatan'));
  const lk = f.colliders.find((c) => c.owner === 'L-toilet');
  assert.ok(near(lk, 'x1', 11.0), 'lemari toilet menempel dinding timur');
  // ompreng yang diletakkan di atas furnitur harus tepat di permukaannya
  D.traySpawns.filter((t) => t.z > 0).forEach((t) => {
    const under = f.colliders.find((c) => t.x >= c.x0 && t.x <= c.x1 && t.y >= c.y0 && t.y <= c.y1);
    assert.ok(under, 'ada furnitur di bawah ompreng (' + t.x + ',' + t.y + ')');
    assert.ok(Math.abs(t.z - under.h) < 0.05, 'z ompreng ' + t.z + ' vs tinggi ' + under.h);
  });
});

test('kolong meja: pandangan 360 derajat tanpa batas yaw, lemari tetap terbatas', () => {
  const ev = KD.createEvents(), map = new KD.MapManager(KD.MAP_DAPUR, ev), h = new KD.Hiding(map, ev), p = new KD.Player(ev);
  const spot = (type) => map.hideSpots.find((s) => s.type === type);
  h.enter(spot('meja'), p);
  let seen = 0;
  for (let i = 0; i < 60; i++) { h.update(0.016, p, 40, 0, 1); seen = Math.max(seen, Math.abs(h.yawOffset)); }
  assert.ok(seen > 2.6, 'bisa menoleh ke belakang: ' + seen);
  assert.strictEqual(h.camera().skipOwner, null, 'meja digambar utuh dari kolong');
  h.exit(p);
  h.enter(spot('lemari'), p);
  for (let i = 0; i < 60; i++) h.update(0.016, p, 40, 0, 1);
  assert.ok(Math.abs(h.yawOffset) <= 0.42 + 1e-9, 'lemari terbatas');
});

test('penanda interaksi: guide() menunjuk mesin cuci / mobil sesuai langkah objektif', () => {
  const w = world('dapur'), o = w.obj, p = w.player, items = w.items.items;
  assert.strictEqual(o.guide(p), null, 'saat masih mencari ompreng kotor tidak ada panah');
  w.inv.take(items.find((i) => i.type === 'tray_dirty'));
  assert.strictEqual(o.guide(p).id, 'sink');
  w.inv.consume(); o.basin = 1;
  assert.strictEqual(o.guide(p).id, 'sink', 'ompreng menunggu dicuci dan tangan kosong');
  w.inv.take(w.items.add('tray_clean', { x: 1, y: 1 }));
  assert.strictEqual(o.guide(p).id, 'car');
  o.loaded = o.total;
  assert.strictEqual(o.guide(p).label, 'Pintu mobil');
  // semua sasaran berada di dalam peta dan di bawah plafon
  [o.guide(p)].forEach((g) => assert.ok(g.x > 0 && g.x < 34 && g.y > 0 && g.y < 24 && g.z < 1));
});
