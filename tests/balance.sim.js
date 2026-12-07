/* Simulasi keseimbangan: bot mengumpulkan 5 kunci dengan Ghost aktif.
 * Jalankan: node tests/balance.sim.js
 * "polos" mengabaikan Ghost; "hati-hati" kabur ke tempat sembunyi saat dikejar. */
'use strict';
const path = require('path');
global.window = global;
['core/config', 'core/utils', 'world/mapData', 'world/mapManager', 'world/navigation',
  'entities/player', 'entities/ghost', 'systems/itemManager']
  .forEach((f) => require(path.join(__dirname, '..', 'js', f + '.js')));
const KD = global.KD, C = KD.CONFIG, U = KD.U, DT = 1 / 30;
const events = KD.createEvents();
const map = new KD.MapManager(KD.MAP_DATA, events);
const ghostNav = new KD.Navigation(map, KD.MAP_DATA.playerStart, C.GHOST.radius);
const nav = new KD.Navigation(map, KD.MAP_DATA.playerStart, C.PLAYER.radius + 0.02);

function play(seed, careful) {
  map.reset();
  const rnd = U.rng(seed);
  const ghost = new KD.Ghost(map, ghostNav, events, rnd);
  const p = new KD.Player(events);
  p.reset(KD.MAP_DATA.playerStart);
  const items = new KD.ItemManager(map, ghostNav, events);
  items.spawn(rnd);
  const exit = { x: 5, y: 22.4 };
  let held = null, done = 0, route = [], goal = null, hideTime = 0, repath = 0;
  for (let t = 0; t < 900; t += DT) {
    let run = false;
    if (careful && !p.hidden && ghost.mode === 'CHASE') {
      // cari tempat sembunyi terdekat yang menjauhi Ghost
      run = true;
      const score = (s) => U.dist(p.x, p.y, s.entry.x, s.entry.y) - 0.6 * U.dist(ghost.x, ghost.y, s.entry.x, s.entry.y);
      const spot = map.hideSpots.slice().sort((a, b) => score(a) - score(b))[0];
      goal = { x: spot.entry.x, y: spot.entry.y, hide: true };
    } else if (!goal || !goal.hide) {
      const keys = items.keys().filter((k) => k.state === 'world')
        .sort((a, b) => U.dist(p.x, p.y, a.x, a.y) - U.dist(p.x, p.y, b.x, b.y));
      goal = held ? exit : keys[0];
    }
    if (p.hidden) {
      hideTime += DT;
      if (hideTime > 6 && ghost.mode === 'PATROL' && U.dist(p.x, p.y, ghost.x, ghost.y) > 5) { p.hidden = false; goal = null; }
    } else {
      const reach = goal === exit ? 0.35 : goal.hide ? 0.25 : 0.95;
      if (U.dist(p.x, p.y, goal.x, goal.y) <= reach) {
        if (goal.hide) { p.hidden = true; hideTime = 0; }
        else if (goal === exit) { done++; held = null; if (done === 5) return { win: true, t }; }
        else { goal.state = 'held'; held = goal; }
        goal = null; route = [];
      } else {
        repath -= DT;
        if (repath <= 0) { route = nav.findPath(p.x, p.y, goal.x, goal.y); repath = 0.5; }
        while (route.length && U.dist(p.x, p.y, route[0].x, route[0].y) < 0.15) route.shift();
        const n = route[0] || goal;
        p.yaw = Math.atan2(n.y - p.y, n.x - p.x);
        for (const d of Object.values(map.doors)) {
          if (U.dist(p.x, p.y, d.x + 0.5, d.y + 0.5) < 1.1) map.setDoor(d, true);
        }
        p.update(DT, { isDown: (c) => c === 'KeyW' || (run && c === 'ShiftLeft') }, map);
      }
    }
    map.update(DT);
    if (ghost.update(DT, p)) return { win: false, t, done };
  }
  return { win: false, t: 900, done, timeout: true };
}

for (const careful of [false, true]) {
  const N = 200, results = [];
  for (let s = 1; s <= N; s++) results.push(play(s, careful));
  const wins = results.filter((r) => r.win);
  console.log(`bot ${careful ? 'hati-hati' : 'polos    '}: menang ${wins.length}/${N}` +
    `, rata-rata waktu menang ${(wins.reduce((a, r) => a + r.t, 0) / (wins.length || 1)).toFixed(0)} dtk` +
    `, macet/timeout ${results.filter((r) => r.timeout).length}`);
}
