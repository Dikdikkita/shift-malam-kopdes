/* Asset Loader: memuat gambar dan audio eksternal dari folder assets/.
 * - Berkas yang gagal dimuat dilewati; game memakai cadangan prosedural untuk aset itu.
 * - Lewat http(s): berkas dibaca langsung. Lewat file:// (klik dua kali index.html) browser memblokir
 *   fetch dan pembacaan piksel, sehingga dipakai js/assets-bundle.js (dibuat oleh tools/bundle_assets.py). */
(function (KD) {
  'use strict';

  function seq(prefix, count) {
    var list = [];
    for (var i = 1; i <= count; i++) list.push(prefix + (i < 10 ? '0' : '') + i + '.ogg');
    return list;
  }

  // Menambah variasi: letakkan berkas bernomor berikutnya di folder lalu naikkan jumlahnya di sini.
  // Aset dibagi per grup agar ponsel hanya menyimpan aset map yang sedang dimainkan:
  //   shared  : dimuat saat game dibuka (menu, Ghost, suara pemain)
  //   kopdes / dapur : dimuat saat map dipilih; grup map lain dibuang dari memori
  // images: sprite yang dibaca pikselnya; pics: gambar biasa untuk kanvas sinematik.
  KD.ASSET_MANIFEST = {
    groups: {
      shared: {
        images: {
          ghost_float_a: 'assets/images/ghost/ghost_float_a.png',
          ghost_float_b: 'assets/images/ghost/ghost_float_b.png',
          ghost_chase: 'assets/images/ghost/ghost_chase.png',
          player_run: 'assets/images/player/player_run.png'
        },
        audio: {
          bgm_menu: 'assets/audio/music/bgm_menu.ogg',
          bgm_chase: 'assets/audio/music/bgm_chase.ogg',
          amb_lamp: 'assets/audio/ambient/amb_lamp_hum_loop.ogg',
          ghost_chase_far: 'assets/audio/ghost/ghost_chase_far_loop.ogg',
          ghost_chase_near: 'assets/audio/ghost/ghost_chase_near_loop.ogg',
          ghost_catch: 'assets/audio/ghost/ghost_catch.ogg',
          ghost_voice: seq('assets/audio/ghost/ghost_voice_', 4),
          ghost_detect: seq('assets/audio/ghost/ghost_detect_', 3),
          step_walk: seq('assets/audio/player/player_step_walk_', 8),
          step_run: seq('assets/audio/player/player_step_run_', 8),
          breath_tired: seq('assets/audio/player/player_breath_tired_', 4),
          breath_hide: seq('assets/audio/player/player_breath_hide_', 2)
        }
      },
      kopdes: {
        pics: { cut_lowongan: 'assets/images/cutscene/cut_lowongan.jpg' },
        audio: {
          bgm_game: 'assets/audio/music/bgm_game.ogg',
          amb_room: 'assets/audio/ambient/amb_room_tone_loop.ogg',
          amb_wind: 'assets/audio/ambient/amb_wind_loop.ogg',
          amb_night: 'assets/audio/ambient/amb_night_loop.ogg'
        }
      },
      dapur: {
        images: {
          asisten_walk_a: 'assets/images/asisten/asisten_walk_a.png',
          asisten_walk_b: 'assets/images/asisten/asisten_walk_b.png',
          asisten_chase: 'assets/images/asisten/asisten_chase.png',
          asisten_stun: 'assets/images/asisten/asisten_stun.png',
          tray_dirty: 'assets/images/items/tray_dirty.png',
          tray_clean: 'assets/images/items/tray_clean.png'
        },
        audio: {
          bgm_game_dapur: 'assets/audio/dapur/bgm_game_dapur.ogg',
          amb_kitchen: 'assets/audio/dapur/amb_kitchen_room_loop.ogg',
          wash: 'assets/audio/dapur/wash_loop.ogg',
          asisten_voice: seq('assets/audio/asisten/asisten_voice_', 2),
          asisten_detect: 'assets/audio/asisten/asisten_detect_01.ogg',
          asisten_grab: 'assets/audio/asisten/asisten_grab_01.ogg',
          asisten_scream: 'assets/audio/asisten/asisten_grab_scream_loop.ogg',
          asisten_stun: 'assets/audio/asisten/asisten_stun_01.ogg',
          dialog_ghost: 'assets/audio/dialog/dialog_ghost_gila_kamu_01.ogg',
          dialog_asisten: 'assets/audio/dialog/dialog_asisten_kamu_yang_gila_01.ogg',
          carry_start: 'assets/audio/car/carry_engine_start.ogg',
          carry_loop: 'assets/audio/car/carry_engine_loop.ogg',
          carry_away: 'assets/audio/car/carry_drive_away.ogg'
        }
      }
    }
  };

  // Semua path pada manifest (dipakai tes dan pembuat bundel)
  KD.manifestPaths = function () {
    var list = [];
    Object.keys(KD.ASSET_MANIFEST.groups).forEach(function (g) {
      var G = KD.ASSET_MANIFEST.groups[g];
      ['images', 'pics', 'audio'].forEach(function (kind) {
        Object.keys(G[kind] || {}).forEach(function (k) {
          var v = G[kind][k];
          (Array.isArray(v) ? v : [v]).forEach(function (p) { list.push(p); });
        });
      });
    });
    return list;
  };

  function bundleUrl(path) { return (KD.BUNDLE && KD.BUNDLE[path]) || null; }
  KD.assetUrl = function (path) { return bundleUrl(path) || path; };

  function dataUrlToBuffer(url) {
    var bin = atob(url.slice(url.indexOf(',') + 1)), bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  function fetchBuffer(path) {
    var url = bundleUrl(path);
    if (url) return Promise.resolve(dataUrlToBuffer(url));
    return fetch(path).then(function (r) {
      if (!r.ok) throw new Error(path + ' (' + r.status + ')');
      return r.arrayBuffer();
    });
  }

  // Hasil sama dengan sprite prosedural: {data: Uint32Array RGBA, width, height, canvas}
  function loadImage(path) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        try {
          var c = document.createElement('canvas');
          c.width = img.naturalWidth; c.height = img.naturalHeight;
          var g = c.getContext('2d', { willReadFrequently: true });
          g.drawImage(img, 0, 0);
          var d = g.getImageData(0, 0, c.width, c.height); // gagal (SecurityError) bila dibuka lewat file:// tanpa bundle
          resolve({ data: new Uint32Array(d.data.buffer), width: c.width, height: c.height, canvas: c });
        } catch (e) { reject(e); }
      };
      img.onerror = function () { reject(new Error('gagal memuat ' + path)); };
      img.src = bundleUrl(path) || path;
    });
  }

  function loadBundle() {
    if (KD.BUNDLE || window.location.protocol !== 'file:') return Promise.resolve();
    return new Promise(function (resolve) {
      var s = document.createElement('script');
      s.src = 'js/assets-bundle.js';
      s.onload = resolve;
      s.onerror = function () { resolve(); };
      document.head.appendChild(s);
    });
  }

  function loadPic(path) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () { resolve(img); };
      img.onerror = function () { reject(new Error('gagal memuat ' + path)); };
      img.src = bundleUrl(path) || path;
    });
  }

  /* Memuat grup aset (default: shared). Mengembalikan Promise<{images, pics, audio, missing}>; tidak pernah ditolak.
   * images: {kunci: sprite}; pics: {kunci: HTMLImageElement}; audio: {kunci: ArrayBuffer | [ArrayBuffer]}
   * (didekode oleh AudioManager). */
  KD.loadAssets = function (onProgress, groups) {
    var out = { images: {}, pics: {}, audio: {}, missing: [] };
    var total = 0, done = 0;
    function tick() { done++; if (onProgress) onProgress(done, total); }
    function fail(path, err) {
      out.missing.push(path);
      if (window.console) console.warn('Aset dilewati:', path, err && err.message ? err.message : err);
    }

    return loadBundle().then(function () {
      var jobs = [];
      (groups || ['shared']).forEach(function (name) {
        var M = KD.ASSET_MANIFEST.groups[name] || {};
        Object.keys(M.images || {}).forEach(function (key) {
          total++;
          jobs.push(loadImage(M.images[key]).then(function (s) { out.images[key] = s; }, function (e) { fail(M.images[key], e); }).then(tick));
        });
        Object.keys(M.pics || {}).forEach(function (key) {
          total++;
          jobs.push(loadPic(M.pics[key]).then(function (img) { out.pics[key] = img; }, function (e) { fail(M.pics[key], e); }).then(tick));
        });
        Object.keys(M.audio || {}).forEach(function (key) {
          var item = M.audio[key];
          if (Array.isArray(item)) {
            var list = new Array(item.length);
            item.forEach(function (path, i) {
              total++;
              jobs.push(fetchBuffer(path).then(function (b) { list[i] = b; }, function (e) { fail(path, e); }).then(tick));
            });
            out.audio[key] = list;
          } else {
            total++;
            jobs.push(fetchBuffer(item).then(function (b) { out.audio[key] = b; }, function (e) { fail(item, e); }).then(tick));
          }
        });
      });
      return Promise.all(jobs);
    }).then(function () {
      // buang slot variasi yang gagal dimuat
      Object.keys(out.audio).forEach(function (key) {
        if (Array.isArray(out.audio[key])) {
          out.audio[key] = out.audio[key].filter(Boolean);
          if (!out.audio[key].length) delete out.audio[key];
        }
      });
      return out;
    }, function (e) {
      if (window.console) console.warn('Pemuatan aset dibatalkan:', e);
      return out;
    });
  };
})(window.KD = window.KD || {});
