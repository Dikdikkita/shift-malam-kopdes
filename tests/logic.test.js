/* Tes logika tanpa browser: node --test tests/ */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');

global.window = global;
['core/config', 'core/utils', 'core/stateManager', 'world/mapData', 'world/mapManager', 'world/navigation',
  'entities/player', 'entities/ghost', 'systems/itemManager', 'systems/inventory', 'systems/hiding']
  .forEach((f) => require(path.join(__dirname, '..', 'js', f + '.js')));

const KD = global.KD, C = KD.CONFIG, U = KD.U, DATA = KD.MAP_DATA, DT = 1 / 60;

const baseEvents = KD.createEvents();
const baseMap = new KD.MapManager(DATA, baseEvents);
const ghostNav = new KD.Navigation(baseMap, DATA.playerStart, C.GHOST.radius);
const playerNav = new KD.Navigation(baseMap, DATA.playerStart, C.PLAYER.radius);

function world(seed = 1) {
  const events = KD.createEvents(), log = [];
  const emit = events.emit;
  events.emit = (n, d) => { log.push(n); emit(n, d); };
  baseMap.reset();
  baseMap.events = events;
  const nav = ghostNav;
  const ghost = new KD.Ghost(baseMap, nav, events, U.rng(seed));
  ghost.idle = 0;
  const player = new KD.Player(events);
  player.reset(DATA.playerStart);
  const items = new KD.ItemManager(baseMap, nav, events);
  items.spawn(U.rng(seed));
  return { events, log, map: baseMap, nav, ghost, player, items, inv: new KD.Inventory(items, events), hiding: new KD.Hiding(baseMap, events) };
}
const reachable = (nav, x, y) => {
  const i = nav.nearestNode(x, y), p = nav.point(i);
  return i >= 0 && U.dist(x, y, p.x, p.y) < 0.5;
};
// benar-benar bisa diambil: ada posisi terjangkau yang membuat findPickup memilih item ini
function retrievable(items, item) {
  const all = items.items;
  items.items = [item];
  let ok = false;
  for (let i = 0; i < playerNav.reach.length && !ok; i++) {
    if (!playerNav.reach[i]) continue;
    const p = playerNav.point(i);
    if (U.dist(p.x, p.y, item.x, item.y) > C.ITEM.pickupRange) continue;
    ok = items.findPickup({ x: p.x, y: p.y, yaw: Math.atan2(item.y - p.y, item.x - p.x) }) === item;
  }
  items.items = all;
  return ok;
}
const input = (keys) => ({ isDown: (c) => keys.includes(c) });

test('semua delapan area dan semua titik penting terjangkau', () => {
  const seen = new Set();
  for (let i = 0; i < ghostNav.reach.length; i++) {
    if (ghostNav.reach[i]) { const p = ghostNav.point(i); seen.add(baseMap.areaAt(p.x, p.y).id); }
  }
  assert.strictEqual(seen.size, 8);
  const points = [DATA.playerStart, DATA.ghostStart, ...DATA.junkSpawns, ...DATA.waypoints.map(([x, y]) => ({ x, y }))];
  for (const p of points) {
    assert.ok(!baseMap.isBlocked(p.x, p.y, C.GHOST.radius, true), 'terblokir ' + JSON.stringify(p));
    assert.ok(reachable(ghostNav, p.x, p.y), 'tak terjangkau ' + JSON.stringify(p));
  }
  for (const [x, y] of DATA.waypoints) {
    assert.ok(ghostNav.findPath(DATA.ghostStart.x, DATA.ghostStart.y, x, y).length > 0, `tak ada jalur ke ${x},${y}`);
  }
});

test('setiap titik spawn kunci bisa diambil dari posisi yang bisa ditempati pemain', () => {
  const w = world();
  for (const s of DATA.keySpawns) {
    assert.ok(!baseMap.isWall(Math.floor(s.x), Math.floor(s.y)), 'di dalam tembok ' + JSON.stringify(s));
    const inside = baseMap.colliders.filter((c) => s.x > c.x0 && s.x < c.x1 && s.y > c.y0 && s.y < c.y1);
    if (!s.z) assert.strictEqual(inside.length, 0, 'di dalam objek ' + JSON.stringify(s));
    else assert.ok(inside.some((c) => Math.abs(c.h - s.z) < 0.02), 'tidak di atas permukaan ' + JSON.stringify(s));
    const key = { id: 1, type: 'key', x: s.x, y: s.y, z: s.z || 0, state: 'world' };
    assert.ok(retrievable(w.items, key), 'tak bisa diambil ' + JSON.stringify(s));
  }
});

test('spawn acak: selalu lima kunci di area berbeda, berubah tiap permainan', () => {
  const w = world(), layouts = new Set();
  for (let seed = 1; seed <= 500; seed++) {
    w.items.spawn(U.rng(seed));
    const keys = w.items.keys();
    assert.strictEqual(keys.length, C.KEYS_REQUIRED);
    assert.strictEqual(new Set(keys.map((k) => baseMap.areaAt(k.x, k.y).id)).size, 5);
    layouts.add(keys.map((k) => k.x + ':' + k.y).sort().join('|'));
  }
  assert.ok(layouts.size > 400);
});

test('semua tempat sembunyi bisa dipakai (7 lemari, 4 kasur)', () => {
  const w = world();
  assert.strictEqual(baseMap.hideSpots.filter((s) => s.type === 'lemari').length, 7);
  assert.strictEqual(baseMap.hideSpots.filter((s) => s.type === 'kasur').length, 4);
  for (const s of baseMap.hideSpots) {
    const { x, y } = s.entry;
    assert.ok(!baseMap.isBlocked(x, y, C.PLAYER.radius), 'pintu masuk terblokir ' + s.id);
    assert.ok(reachable(playerNav, x, y), 'tak terjangkau ' + s.id);
    const yaw = Math.atan2((s.y0 + s.y1) / 2 - y, (s.x0 + s.x1) / 2 - x);
    assert.strictEqual(w.hiding.findSpot({ x, y, yaw })?.id, s.id);
    w.player.x = x; w.player.y = y;
    assert.ok(w.hiding.enter(s, w.player));
    assert.ok(w.player.hidden);
    w.hiding.update(1, w.player, 99999, 99999, 1);
    assert.ok(Math.abs(w.hiding.yawOffset) <= 0.76, 'pandangan harus terbatas');
    assert.ok(w.hiding.exit(w.player));
    assert.ok(!w.player.hidden && w.player.x === x && w.player.y === y);
  }
});

test('collision: pemain yang bergerak acak sambil sprint tidak pernah menembus', () => {
  const w = world(), rnd = U.rng(9);
  const combos = [['KeyW'], ['KeyW', 'ShiftLeft'], ['KeyS'], ['KeyA', 'KeyW', 'ShiftLeft'], ['KeyD']];
  let keys = combos[0];
  for (let i = 0; i < 60000; i++) {
    if (i % 40 === 0) { keys = combos[Math.floor(rnd() * combos.length)]; w.player.yaw = rnd() * 7; }
    if (i % 600 === 0) for (const k in baseMap.doors) { baseMap.doors[k].open = baseMap.doors[k].target = 1; }
    w.player.update(0.05, input(keys), baseMap);
    assert.ok(!baseMap.isBlocked(w.player.x, w.player.y, C.PLAYER.radius - 1e-6), `tembus di ${w.player.x},${w.player.y}`);
  }
});

test('pintu yang sedang menutup tidak bisa dimasuki sehingga pemain tidak terjebak', () => {
  const w = world(), d = baseMap.door(28, 15), p = w.player;
  d.open = d.target = 1;
  p.reset({ x: 28.5, y: 14.75, yaw: Math.PI / 2 });
  baseMap.setDoor(d, false);
  for (let i = 0; i < 60; i++) { baseMap.update(DT); p.update(DT, input(['KeyW']), baseMap); }
  assert.ok(!baseMap.isBlocked(p.x, p.y, C.PLAYER.radius - 1e-6), 'terjepit');
  const y = p.y;
  for (let i = 0; i < 30; i++) p.update(DT, input(['KeyS']), baseMap);
  assert.ok(p.y < y - 0.5, 'masih bisa menjauh');
});

test('kecepatan konsisten pada frame rate berbeda, stamina habis dan pulih', () => {
  const run = (dt) => {
    const w = world();
    w.player.reset({ x: 13.3, y: 11.2, yaw: -Math.PI / 2 });
    for (let t = 0; t < 2 - 1e-9; t += dt) w.player.update(dt, input(['KeyW']), baseMap);
    return 11.2 - w.player.y;
  };
  assert.ok(Math.abs(run(1 / 30) - run(1 / 144)) < 0.08);
  const w = world();
  let exhausted = false;
  for (let i = 0; i < 600; i++) {
    w.player.x = 13.3; w.player.y = 11.2; w.player.yaw = -Math.PI / 2;
    w.player.update(DT, input(['KeyW', 'ShiftLeft']), baseMap);
    exhausted = exhausted || w.player.exhausted;
  }
  assert.ok(exhausted);
  for (let i = 0; i < 900; i++) w.player.update(DT, input([]), baseMap);
  assert.strictEqual(w.player.stamina, 100);
  assert.ok(!w.player.exhausted);
});

test('PATROL: Ghost menjelajah semua area, membuka pintu, tidak menembus, tidak macet', () => {
  for (const seed of [1, 2, 3]) {
    const w = world(seed), g = w.ghost, areas = new Set();
    const hidden = { x: 1.5, y: 1.5, hidden: true };
    let last = { x: g.x, y: g.y };
    for (let i = 1; i <= 60 * 600; i++) {
      assert.strictEqual(g.update(DT, hidden), false);
      baseMap.update(DT);
      assert.ok(!baseMap.isBlocked(g.x, g.y, C.GHOST.radius - 1e-6, true), 'Ghost tembus dinding');
      areas.add(baseMap.areaAt(g.x, g.y).id);
      if (i % (60 * 8) === 0) {
        assert.ok(U.dist(g.x, g.y, last.x, last.y) > 0.05, `macet di ${g.x.toFixed(2)},${g.y.toFixed(2)} (seed ${seed})`);
        last = { x: g.x, y: g.y };
      }
    }
    assert.strictEqual(g.mode, 'PATROL');
    assert.strictEqual(areas.size, 8, 'area dikunjungi: ' + [...areas]);
    assert.ok(w.log.includes('door:move'));
  }
});

test('deteksi: jarak, field of view, dan line of sight', () => {
  const w = world(), g = w.ghost;
  g.x = 13.3; g.y = 11.2; g.facing = -Math.PI / 2;
  assert.ok(g.canSee({ x: 13.3, y: 7 }));
  assert.ok(!g.canSee({ x: 13.3, y: 7, hidden: true }), 'pemain tersembunyi tak terlihat');
  assert.ok(!g.canSee({ x: 13.3, y: 2.0 }), 'di luar jarak');
  g.facing = Math.PI / 2;
  assert.ok(!g.canSee({ x: 13.3, y: 9 }), 'di belakang Ghost');
  g.facing = 0;
  assert.ok(!g.canSee({ x: 16.1, y: 11.2 - 3 }), 'terhalang rak tinggi');
  g.x = 8.0; g.y = 4.5; g.facing = 0;
  assert.ok(!g.canSee({ x: 10.5, y: 4.5 }), 'pintu tertutup menghalangi');
  baseMap.door(9, 4).open = 1;
  assert.ok(g.canSee({ x: 10.5, y: 4.5 }), 'pintu terbuka');
  g.x = 13.0; g.y = 14.5; g.facing = Math.PI / 2;
  assert.ok(g.canSee({ x: 13.0, y: 17.8 }), 'meja rendah tidak menghalangi');
  g.x = 6; g.y = 8; g.facing = -Math.PI / 2;
  assert.ok(!g.canSee({ x: 6, y: 10.8 }), 'tembok menghalangi');
});

test('CHASE lalu kehilangan jejak: ke posisi terakhir, mencari 3-5 detik, kembali PATROL', () => {
  const w = world(4), g = w.ghost;
  g.x = 13.3; g.y = 11.2; g.facing = -Math.PI / 2;
  const p = { x: 13.3, y: 7.5, hidden: false };
  for (let i = 0; i < 40; i++) g.update(DT, p);
  assert.strictEqual(g.mode, 'CHASE');
  assert.ok(w.log.includes('ghost:chaseStart'));
  const seen = { x: p.x, y: p.y };
  p.x = 27; p.y = 20; // menghilang jauh di balik tembok
  let reached = Infinity, lookTime = 0, i = 0;
  for (; i < 60 * 40 && g.mode !== 'PATROL'; i++) {
    g.update(DT, p);
    baseMap.update(DT);
    reached = Math.min(reached, U.dist(g.x, g.y, seen.x, seen.y));
    if (g.mode === 'SEARCH_LOOK') lookTime += DT;
    assert.deepStrictEqual(g.lastSeen && { x: g.lastSeen.x, y: g.lastSeen.y }, g.mode === 'PATROL' ? null : seen, 'Ghost tidak boleh tahu posisi baru');
  }
  assert.strictEqual(g.mode, 'PATROL');
  assert.ok(reached < 0.4, 'tidak sampai ke posisi terakhir: ' + reached);
  assert.ok(lookTime >= 2.95 && lookTime <= 5.05, 'lama mencari ' + lookTime);
});

test('bersembunyi saat dikejar: Ghost memeriksa lalu pergi, tidak menangkap', () => {
  for (const spot of baseMap.hideSpots) {
    const w = world(5), g = w.ghost, p = w.player;
    const { x, y } = spot.entry;
    p.x = x; p.y = y;
    // Ghost berada 2.2 satuan dari pemain dengan garis pandang bebas
    let placed = false;
    for (let a = 0; a < 6.3 && !placed; a += 0.1) {
      for (let r = 2.4; r >= 1.2 && !placed; r -= 0.2) {
        const gx = x + Math.cos(a) * r, gy = y + Math.sin(a) * r;
        if (!baseMap.isBlocked(gx, gy, C.GHOST.radius) && baseMap.lineOfSight(gx, gy, x, y)) {
          g.x = gx; g.y = gy; g.facing = Math.atan2(y - gy, x - gx); placed = true;
        }
      }
    }
    assert.ok(placed, spot.id);
    for (let i = 0; i < 24; i++) g.update(DT, p);
    assert.strictEqual(g.mode, 'CHASE', spot.id);
    w.hiding.enter(spot, p);
    g.update(DT, p);
    assert.strictEqual(g.mode, 'SEARCH_MOVE', spot.id);
    assert.ok(U.dist(g.target.x, g.target.y, x, y) < 1e-6, 'tujuan = posisi terakhir terlihat');
    let looked = false;
    for (let i = 0; i < 60 * 30 && g.mode !== 'PATROL'; i++) {
      assert.strictEqual(g.update(DT, p), false);
      looked = looked || g.mode === 'SEARCH_LOOK';
      assert.notStrictEqual(g.mode, 'CHASE');
    }
    assert.ok(looked && g.mode === 'PATROL', spot.id);
  }
});

test('Ghost mengejar lewat jalur memutar dan bisa menangkap', () => {
  const w = world(6), g = w.ghost, p = { x: 13.3, y: 3, hidden: false };
  g.x = 13.3; g.y = 8; g.facing = -Math.PI / 2;
  let caught = false;
  for (let i = 0; i < 600 && !caught; i++) caught = g.update(DT, p);
  assert.ok(caught);
});

test('inventory hanya satu item; drop dan throw tetap bisa diambil lagi', () => {
  const w = world(7), [a, b] = w.items.keys();
  assert.ok(w.inv.take(a));
  assert.ok(!w.inv.take(b), 'tidak boleh dua item');
  assert.ok(w.inv.drop(w.player));
  assert.strictEqual(w.inv.held, null);
  for (let i = 0; i < 120; i++) w.items.update(DT);
  assert.ok(U.dist(a.x, a.y, w.player.x, w.player.y) < 0.6);
  assert.ok(w.inv.take(a));

  const rnd = U.rng(12);
  const nodes = [];
  playerNav.reach.forEach((v, i) => { if (v) nodes.push(i); });
  for (let n = 0; n < 3000; n++) {
    const p = playerNav.point(nodes[Math.floor(rnd() * nodes.length)]);
    w.player.x = p.x; w.player.y = p.y; w.player.yaw = rnd() * 7; w.player.pitch = rnd() * 0.64 - 0.32;
    if (!w.inv.held) assert.ok(w.inv.take(a));
    assert.ok(w.inv.throwItem(w.player));
    for (let i = 0; i < 400 && a.flying; i++) w.items.update(i % 2 ? 0.05 : DT);
    assert.ok(!a.flying, 'item tidak pernah mendarat');
    assert.ok(!baseMap.isWall(Math.floor(a.x), Math.floor(a.y)));
    assert.ok(retrievable(w.items, a), `item tak bisa diambil di ${a.x},${a.y}`);
  }
});

test('item yang jatuh di ambang pintu tetap bisa diambil saat pintu tertutup', () => {
  const w = world(11), key = w.items.keys()[0];
  for (const d of Object.values(baseMap.doors)) {
    for (const off of [0.25, 0.5, 0.75]) {
      d.open = d.target = 1;
      w.player.x = d.x + (d.horizontal ? 0.5 : off);
      w.player.y = d.y + (d.horizontal ? off : 0.5);
      assert.ok(w.inv.take(key));
      w.inv.drop(w.player);
      for (let i = 0; i < 120; i++) w.items.update(DT);
      d.open = d.target = 0;
      assert.strictEqual(baseMap.door(Math.floor(key.x), Math.floor(key.y)), null);
      assert.ok(retrievable(w.items, key), `pintu ${d.x},${d.y}`);
    }
  }
});

test('barang yang mendarat memicu bunyi sehingga Ghost memeriksa titik jatuh', () => {
  const w = world(8);
  let noise = null;
  w.events.on('item:impact', (d) => { if (d.first) noise = d; });
  const key = w.items.keys()[0];
  w.player.x = 13.3; w.player.y = 11; w.player.yaw = -Math.PI / 2;
  w.inv.take(key);
  w.inv.throwItem(w.player);
  for (let i = 0; i < 200; i++) w.items.update(DT);
  assert.ok(noise);
  w.ghost.x = 13.3; w.ghost.y = 3;
  assert.ok(w.ghost.hearNoise(noise.x, noise.y));
  assert.strictEqual(w.ghost.mode, 'SEARCH_MOVE');
});

test('state manager: transisi tidak sah ditolak', () => {
  const sm = new KD.StateManager(KD.createEvents()), S = KD.STATES;
  assert.strictEqual(Object.keys(S).length, 12);   // + MAP_SELECT dan GRABBED
  assert.ok(!sm.set(S.PLAYING));
  assert.ok(!sm.pause(), 'menu tidak bisa dijeda');
  assert.ok(sm.set(S.INTRO) && sm.set(S.PLAYING) && sm.set(S.CHASE) && sm.set(S.HIDING));
  assert.ok(sm.pause() && sm.current === S.PAUSED && !sm.isGameplay());
  assert.ok(sm.resume() && sm.current === S.HIDING);
  assert.ok(!sm.set(S.CAUGHT), 'tidak bisa tertangkap saat sembunyi');
  assert.ok(sm.set(S.PLAYING) && sm.set(S.CAUGHT));
  assert.ok(!sm.pause() && !sm.set(S.PLAYING));
  assert.ok(sm.set(S.GAME_OVER) && !sm.isGameplay() && sm.set(S.PLAYING));
  assert.ok(sm.set(S.ESCAPE_CUTSCENE) && !sm.set(S.CAUGHT) && sm.set(S.VICTORY) && sm.set(S.MAIN_MENU));
});
