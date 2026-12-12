/* Aset visual prosedural: seluruh tekstur dan sprite digambar saat game dimuat. */
(function (KD) {
  'use strict';
  var TS = 64;
  var rnd = KD.U.rng(1945);

  function canvas(w, h) {
    var c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }
  function pixels(c) {
    var d = c.getContext('2d').getImageData(0, 0, c.width, c.height);
    return { data: new Uint32Array(d.data.buffer), width: c.width, height: c.height, canvas: c };
  }
  function rect(g, color, x, y, w, h) { g.fillStyle = color; g.fillRect(x, y, w, h); }
  function noise(g, amount, w, h) {
    var d = g.getImageData(0, 0, w || TS, h || TS), p = d.data;
    for (var i = 0; i < p.length; i += 4) {
      var n = (rnd() - 0.5) * amount;
      p[i] += n; p[i + 1] += n; p[i + 2] += n;
    }
    g.putImageData(d, 0, 0);
  }
  function stains(g, n, color) {
    g.fillStyle = color;
    for (var i = 0; i < n; i++) {
      g.beginPath();
      g.ellipse(rnd() * TS, rnd() * TS, 2 + rnd() * 9, 2 + rnd() * 6, rnd() * 3, 0, 7);
      g.fill();
    }
  }
  function tex(draw) {
    var c = canvas(TS, TS), g = c.getContext('2d', { willReadFrequently: true });
    draw(g);
    return pixels(c);
  }
  function text(g, str, x, y, size, color) {
    g.fillStyle = color;
    g.font = 'bold ' + size + 'px Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(str, x, y);
  }

  function plaster(g) {
    rect(g, '#b9b2a0', 0, 0, TS, TS);
    stains(g, 7, 'rgba(90,75,50,0.10)');
    rect(g, '#8e2a24', 0, 42, TS, 22);      // lis merah khas koperasi
    rect(g, '#d8d2c2', 0, 40, TS, 2);
    rect(g, '#4a1612', 0, 60, TS, 4);
    noise(g, 22);
  }
  function wood(g) {
    rect(g, '#6b4a2f', 0, 0, TS, TS);
    for (var y = 0; y < TS; y += 2) rect(g, 'rgba(30,15,5,' + (rnd() * 0.3) + ')', 0, y, TS, 1);
    noise(g, 18);
  }
  function brick(color, mortar, bw, bh) {
    return function (g) {
      rect(g, mortar, 0, 0, TS, TS);
      for (var row = 0; row * bh < TS; row++) {
        for (var col = -1; col * bw < TS; col++) rect(g, color, col * bw + (row % 2 ? bw / 2 : 0) + 1, row * bh + 1, bw - 2, bh - 2);
      }
      noise(g, 26);
      stains(g, 5, 'rgba(20,25,15,0.18)');
    };
  }
  function tiles(base, line, step, checker) {
    return function (g) {
      rect(g, base, 0, 0, TS, TS);
      if (checker) for (var y = 0; y < TS; y += step) for (var x = 0; x < TS; x += step) {
        if (((x + y) / step) % 2) rect(g, checker, x, y, step, step);
      }
      for (var i = 0; i < TS; i += step) { rect(g, line, i, 0, 1, TS); rect(g, line, 0, i, TS, 1); }
      noise(g, 16);
      stains(g, 3, 'rgba(60,45,25,0.15)');
    };
  }

  function signTex(label, bg, fg) {
    return function (g) {
      plaster(g);
      rect(g, '#222', 4, 14, 56, 18);
      rect(g, bg, 6, 16, 52, 14);
      text(g, label, 32, 23.5, label.length > 7 ? 8 : 10, fg);
    };
  }

  function exitTex(locks, half) {
    return function (g) {
      rect(g, '#3a1512', 0, 0, TS, TS);
      rect(g, '#6a231c', 4, 4, 56, 60);
      rect(g, '#481813', 10, 36, 44, 22);
      rect(g, '#1d2a35', 14, 8, 36, 22);               // kaca
      rect(g, 'rgba(160,190,220,0.25)', 18, 10, 6, 18);
      rect(g, '#888', half ? 4 : 56, 34, 4, 10);       // gagang
      rect(g, '#000', half ? 0 : 63, 0, 1, TS);
      // Gembok: kiri 3, kanan 2. Yang sudah dibuka menjadi hijau.
      var count = half ? 2 : 3, first = half ? 3 : 0;
      for (var i = 0; i < count; i++) {
        var x = 12 + i * 15 + (half ? 8 : 0), open = first + i < locks;
        rect(g, '#777', 4, 34, 56, 2);
        g.strokeStyle = '#999'; g.lineWidth = 2;
        g.beginPath(); g.arc(x + 4, open ? 37 : 40, 3.5, Math.PI, 0); g.stroke();
        rect(g, open ? '#3fae5a' : '#c9a227', x, 40, 9, 8);
        rect(g, '#222', x + 3.5, 42, 2, 4);
      }
      noise(g, 14);
    };
  }

  function buildTextures() {
    var T = {};
    T.wallPlaster = tex(plaster);
    T.wallConcrete = tex(brick('#7c7d76', '#4c4d48', 32, 16));
    T.wallWood = tex(function (g) {
      wood(g);
      for (var x = 0; x < TS; x += 11) rect(g, 'rgba(20,10,0,0.55)', x, 0, 1, TS);
    });
    T.wallAdmin = tex(function (g) {
      rect(g, '#8f9a8a', 0, 0, TS, TS);
      rect(g, '#5b4330', 0, 44, TS, 20); rect(g, '#7a5c42', 0, 43, TS, 2);
      stains(g, 5, 'rgba(60,55,35,0.14)');
      noise(g, 18);
    });
    T.wallTile = tex(tiles('#9fb5b2', '#5d6d6b', 16));
    T.floorCeramic = tex(tiles('#a39a86', '#4f4a3f', 32, '#8b8372'));
    T.floorConcrete = tex(function (g) {
      rect(g, '#6e6c66', 0, 0, TS, TS); stains(g, 14, 'rgba(20,18,14,0.2)'); noise(g, 34);
    });
    T.floorWood = tex(function (g) {
      wood(g);
      for (var y = 0; y < TS; y += 16) {
        rect(g, '#2a1a0e', 0, y, TS, 1);
        rect(g, '#2a1a0e', (y * 3) % 50 + 6, y, 1, 16);
      }
    });
    T.floorTile = tex(tiles('#6f8581', '#33403e', 16, '#62756f'));
    T.ceiling = tex(function (g) {
      rect(g, '#6a665c', 0, 0, TS, TS);
      rect(g, '#3d3a33', 0, 0, TS, 2); rect(g, '#3d3a33', 0, 0, 2, TS);
      stains(g, 5, 'rgba(70,45,15,0.28)'); noise(g, 20);
    });

    T.door = tex(function (g) {
      wood(g);
      g.strokeStyle = '#2c1a0c'; g.lineWidth = 3;
      g.strokeRect(2, 2, 60, 62); g.strokeRect(11, 9, 42, 18); g.strokeRect(11, 36, 42, 22);
      rect(g, '#c8b25a', 49, 31, 6, 4);
    });
    T.night = tex(function (g) {
      var gr = g.createLinearGradient(0, 0, 0, TS);
      gr.addColorStop(0, '#16263f'); gr.addColorStop(0.7, '#2b3f57'); gr.addColorStop(1, '#10150f');
      g.fillStyle = gr; g.fillRect(0, 0, TS, TS);
      g.fillStyle = '#080c08';
      for (var x = 0; x < TS; x += 7) { g.beginPath(); g.arc(x, 48, 5 + rnd() * 6, 0, 7); g.fill(); }
      rect(g, '#0b0f0b', 0, 48, TS, 16);
    });
    for (var n = 0; n <= 5; n++) { T['exitL' + n] = tex(exitTex(n, 0)); T['exitR' + n] = tex(exitTex(n, 1)); }

    // Spanduk koperasi, terbagi dua ubin
    var bc = canvas(TS * 2, TS), bg = bc.getContext('2d');
    var base = tex(plaster).canvas;
    bg.drawImage(base, 0, 0); bg.drawImage(base, TS, 0);
    rect(bg, '#b3201c', 6, 8, 116, 15); rect(bg, '#e9e4d8', 6, 23, 116, 15);
    text(bg, 'KOPERASI DESA', 64, 16, 11, '#f4efe2');
    text(bg, 'MERAH PUTIH', 64, 31, 11, '#a01a16');
    ['bannerL', 'bannerR'].forEach(function (name, i) {
      var c = canvas(TS, TS), g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(bc, -i * TS, 0);
      noise(g, 14);
      T[name] = pixels(c);
    });

    T.signGudang = tex(signTex('GUDANG', '#d9c77a', '#1b1b1b'));
    T.signAdmin = tex(signTex('ADMIN', '#d8e0d0', '#1b1b1b'));
    T.signRest = tex(signTex('ISTIRAHAT', '#d8e0d0', '#1b1b1b'));
    T.signToilet = tex(signTex('TOILET', '#cfe0e6', '#1b1b1b'));
    T.signExit = tex(signTex('KELUAR', '#1f6b3a', '#e9ffe9'));
    T.flag = tex(function (g) {
      plaster(g);
      rect(g, '#555', 14, 8, 2, 40); rect(g, '#c01f1c', 16, 10, 34, 11); rect(g, '#e8e8e0', 16, 21, 34, 11);
    });
    T.poster = tex(function (g) {
      plaster(g);
      rect(g, '#e3dcc2', 14, 6, 36, 34);
      text(g, 'SIMPAN', 32, 13, 8, '#7a1815'); text(g, 'PINJAM', 32, 22, 8, '#7a1815');
      for (var i = 0; i < 4; i++) rect(g, '#6d6a5c', 19, 28 + i * 3, 26, 1);
    });
    T.calendar = tex(function (g) {
      plaster(g);
      rect(g, '#eee9da', 20, 10, 24, 28); rect(g, '#a3241f', 20, 10, 24, 7);
      for (var y = 0; y < 4; y++) for (var x = 0; x < 5; x++) rect(g, '#555', 22 + x * 4.4, 20 + y * 4.4, 2, 2);
    });
    T.mirror = tex(function (g) {
      tiles('#9fb5b2', '#5d6d6b', 16)(g);
      rect(g, '#33383a', 8, 6, 48, 34); rect(g, '#5b6d76', 11, 9, 42, 28);
      g.strokeStyle = '#b8c6cc'; g.beginPath(); g.moveTo(15, 34); g.lineTo(30, 11); g.lineTo(24, 24); g.lineTo(38, 36); g.stroke();
    });

    /* Furnitur */
    T.wood = tex(wood);
    T.shelf = tex(function (g) {
      rect(g, '#1c140d', 0, 0, TS, TS);
      var colors = ['#b43a2c', '#d1a13a', '#3f7a52', '#35628c', '#d9d3c0', '#8a4a86', '#c96a2a'];
      for (var row = 0; row < 3; row++) {
        var base = 20 + row * 21;
        var x = 1;
        while (x < TS - 5) {
          var w = 4 + (rnd() * 7 | 0), h = 7 + (rnd() * 10 | 0);
          if (rnd() < 0.85) {
            rect(g, colors[rnd() * colors.length | 0], x, base - h, w, h);
            rect(g, 'rgba(240,235,220,0.7)', x, base - h * 0.6, w, 3);
          }
          x += w + 1;
        }
        rect(g, '#7a5635', 0, base, TS, 3);
      }
      rect(g, '#5d4128', 0, 0, 2, TS); rect(g, '#5d4128', 0, 0, TS, 2);
      noise(g, 16);
    });
    T.carton = tex(function (g) {
      rect(g, '#9a7448', 0, 0, TS, TS);
      g.strokeStyle = '#5a3f22'; g.lineWidth = 3; g.strokeRect(1, 1, 62, 62);
      rect(g, '#c2a06b', 26, 0, 12, TS);
      rect(g, '#ded6c0', 8, 38, 24, 14); text(g, 'KOPDES', 20, 45, 6, '#7a1a15');
      noise(g, 24);
    });
    T.cartonTop = tex(function (g) {
      rect(g, '#a47d4f', 0, 0, TS, TS); rect(g, '#c2a06b', 26, 0, 12, TS); rect(g, '#4d361d', 31, 0, 2, TS); noise(g, 22);
    });
    T.sack = tex(function (g) {
      rect(g, '#bdb293', 0, 0, TS, TS);
      for (var i = 0; i < TS; i += 3) rect(g, 'rgba(80,70,45,0.18)', i, 0, 1, TS);
      rect(g, '#9b2b24', 8, 22, 48, 3); text(g, 'BERAS 25KG', 32, 35, 8, '#5b241d');
      stains(g, 5, 'rgba(70,55,30,0.2)'); noise(g, 26);
    });
    T.counter = tex(function (g) {
      wood(g);
      rect(g, '#d6cfbd', 0, 0, TS, 7); rect(g, '#8e2a24', 0, 12, TS, 14);
      rect(g, '#2c1a0c', 0, 56, TS, 8); rect(g, '#2c1a0c', 31, 28, 2, 28);
    });
    T.wardrobeSide = tex(function (g) {
      wood(g);
      g.strokeStyle = '#2c1a0c'; g.lineWidth = 3; g.strokeRect(1, 1, 62, 62);
    });
    T.wardrobeFront = tex(function (g) {
      wood(g);
      rect(g, '#1c1008', 0, 0, TS, 3); rect(g, '#1c1008', 31, 0, 3, TS); rect(g, '#1c1008', 0, 0, 3, TS); rect(g, '#1c1008', 61, 0, 3, TS);
      for (var i = 0; i < 5; i++) { rect(g, '#120a04', 7, 9 + i * 5, 20, 2); rect(g, '#120a04', 37, 9 + i * 5, 20, 2); }
      rect(g, '#d2bd68', 26, 36, 3, 8); rect(g, '#d2bd68', 36, 36, 3, 8);
    });
    T.mattress = tex(function (g) {
      rect(g, '#8d8f86', 0, 0, TS, TS);
      for (var i = 0; i < TS; i += 8) rect(g, '#566a77', i, 0, 3, TS);
      stains(g, 8, 'rgba(80,55,20,0.22)'); noise(g, 20);
    });
    T.pillow = tex(function (g) { rect(g, '#c4c1b4', 0, 0, TS, TS); stains(g, 6, 'rgba(90,70,40,0.2)'); noise(g, 16); });
    T.bedUnder = tex(function (g) {
      rect(g, '#17100a', 0, 0, TS, TS);
      for (var i = 2; i < TS; i += 12) { rect(g, '#6e5034', 0, i, TS, 7); rect(g, '#3b2a1a', 0, i + 6, TS, 1); }
      noise(g, 22);
    });
    T.cabinet = tex(function (g) {
      rect(g, '#64706a', 0, 0, TS, TS);
      for (var i = 0; i < 3; i++) {
        g.strokeStyle = '#2c342f'; g.lineWidth = 2; g.strokeRect(3, 3 + i * 20, 58, 18);
        rect(g, '#c9ccc4', 25, 9 + i * 20, 14, 3);
      }
      noise(g, 18);
    });
    T.metal = tex(function (g) { rect(g, '#767b7d', 0, 0, TS, TS); stains(g, 9, 'rgba(100,50,15,0.25)'); noise(g, 22); });
    T.fridge = tex(function (g) {
      rect(g, '#c3c8c4', 0, 0, TS, TS);
      rect(g, '#243038', 8, 10, 48, 44); rect(g, '#8f9a9c', 31, 10, 2, 44);
      for (var i = 0; i < 6; i++) { rect(g, '#a5372b', 12 + i * 7, 24, 4, 10); rect(g, '#3d7b55', 12 + i * 7, 40, 4, 10); }
      rect(g, '#a3231e', 8, 2, 48, 6); noise(g, 12);
    });
    T.screen = tex(function (g) {
      rect(g, '#1b1d1e', 0, 0, TS, TS); rect(g, '#2e6b57', 6, 8, 52, 40);
      for (var i = 0; i < 7; i++) rect(g, '#9ee8c0', 11, 13 + i * 5, 10 + rnd() * 30, 2);
    });
    T.porcelain = tex(function (g) { rect(g, '#c9d1cc', 0, 0, TS, TS); stains(g, 10, 'rgba(110,90,30,0.2)'); noise(g, 14); });
    T.partition = tex(function (g) {
      rect(g, '#58736c', 0, 0, TS, TS); rect(g, '#2d3b37', 0, 58, TS, 6);
      stains(g, 9, 'rgba(20,20,10,0.22)'); noise(g, 20);
    });
    T.lamp = tex(function (g) { rect(g, '#fff4d0', 0, 0, TS, TS); rect(g, '#c9bd92', 0, 0, TS, 4); rect(g, '#c9bd92', 0, 60, TS, 4); });
    // tekstur tambahan dari modul map lain (mis. dapur)
    KD.TexHelpers = { TS: TS, rnd: rnd, rect: rect, noise: noise, stains: stains, tex: tex, text: text, tiles: tiles, signTex: signTex, canvas: canvas, plaster: plaster };
    (KD.extraTextures || []).forEach(function (fn) { fn(T, KD.TexHelpers); });
    return T;
  }

  /* ---------- Sprite ---------- */

  // Ghost: sosok pucat berambut panjang. pose: 0/1 melayang, 2 wajah menerjang
  function drawGhost(pose) {
    var W = 192, H = 384, c = canvas(W, H), g = c.getContext('2d', { willReadFrequently: true });
    var sway = pose === 1 ? 5 : pose === 0 ? -5 : 0;
    var r = KD.U.rng(77);

    // rambut belakang
    g.fillStyle = '#060507';
    g.beginPath();
    g.moveTo(96, 14);
    g.bezierCurveTo(40, 16, 42, 100, 30 - sway, 222);
    g.lineTo(60, 196); g.lineTo(70, 130); g.lineTo(122, 130); g.lineTo(132, 196);
    g.lineTo(162 - sway, 222);
    g.bezierCurveTo(150, 100, 152, 16, 96, 14);
    g.fill();

    // gaun
    var gr = g.createLinearGradient(0, 110, 0, H);
    gr.addColorStop(0, '#cfcdc2'); gr.addColorStop(0.55, '#97958a'); gr.addColorStop(1, 'rgba(60,60,55,0.15)');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(72, 112);
    g.lineTo(120, 112);
    g.bezierCurveTo(140, 190, 140, 270, 158 + sway, 362);
    for (var i = 0; i <= 8; i++) g.lineTo(158 + sway - i * 15.5, i % 2 ? 378 : 344);
    g.bezierCurveTo(52, 270, 52, 190, 72, 112);
    g.fill();
    // lipatan dan noda
    g.strokeStyle = 'rgba(45,42,36,0.45)'; g.lineWidth = 3;
    for (i = 0; i < 7; i++) {
      var x = 70 + i * 9;
      g.beginPath(); g.moveTo(x, 150 + r() * 40); g.quadraticCurveTo(x + sway, 260, x + (i - 3) * 8 + sway, 340); g.stroke();
    }
    g.fillStyle = 'rgba(70,12,8,0.45)';
    for (i = 0; i < 14; i++) { g.beginPath(); g.ellipse(70 + r() * 55, 120 + r() * 130, 1 + r() * 5, 2 + r() * 10, 0, 0, 7); g.fill(); }

    // lengan kurus; saat menerjang, terangkat
    g.strokeStyle = '#b9bcae'; g.lineCap = 'round'; g.lineJoin = 'round';
    [-1, 1].forEach(function (s) {
      var sx = 96 + s * 26;
      g.lineWidth = 11;
      g.beginPath(); g.moveTo(sx, 122);
      if (pose === 2) g.lineTo(96 + s * 70, 170), g.lineTo(96 + s * 62, 106);
      else g.lineTo(96 + s * 42 + sway * 0.4, 192), g.lineTo(96 + s * 40 + sway, 252);
      g.stroke();
      var hx = pose === 2 ? 96 + s * 62 : 96 + s * 40 + sway, hy = pose === 2 ? 106 : 252;
      g.lineWidth = 3;
      for (var f = -2; f <= 2; f++) {
        g.beginPath(); g.moveTo(hx, hy);
        g.lineTo(hx + f * 6, hy + (pose === 2 ? -22 : 26) + Math.abs(f) * (pose === 2 ? 4 : -4));
        g.stroke();
      }
    });

    // wajah
    var face = g.createRadialGradient(96, 66, 6, 96, 74, 46);
    face.addColorStop(0, '#e4e6d8'); face.addColorStop(0.7, '#b4b9aa'); face.addColorStop(1, '#646a60');
    g.fillStyle = face;
    g.beginPath(); g.ellipse(96, 74, 30, 43, 0, 0, 7); g.fill();
    // rongga mata
    [-1, 1].forEach(function (s) {
      g.fillStyle = '#050304';
      g.beginPath(); g.ellipse(96 + s * 13, 64, 9, pose === 2 ? 12 : 8, s * 0.2, 0, 7); g.fill();
      g.fillStyle = pose === 2 ? '#ff3b24' : '#e8e2d0';
      g.beginPath(); g.arc(96 + s * 12, 65, 1.8, 0, 7); g.fill();
      g.strokeStyle = 'rgba(25,5,5,0.7)'; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(96 + s * 13, 71); g.lineTo(96 + s * 15, 86); g.lineTo(96 + s * 13, 94); g.stroke();
    });
    // mulut
    g.fillStyle = '#0a0203';
    g.beginPath(); g.ellipse(96, pose === 2 ? 98 : 96, pose === 2 ? 14 : 9, pose === 2 ? 20 : 4, 0, 0, 7); g.fill();
    if (pose === 2) {
      g.fillStyle = '#b9b49a';
      for (i = -2; i <= 2; i++) { g.fillRect(96 + i * 5 - 1.5, 80, 3, 7 - Math.abs(i)); g.fillRect(96 + i * 5 - 1.5, 111 - Math.abs(i), 3, 6); }
    }
    // helai rambut depan
    g.strokeStyle = '#060507';
    for (i = 0; i < 26; i++) {
      var side = i % 2 ? 1 : -1, off = 14 + r() * 20;
      g.lineWidth = 1 + r() * 3.5;
      g.beginPath();
      g.moveTo(96 + side * r() * 16, 28 + r() * 8);
      g.quadraticCurveTo(96 + side * (off + 10), 50, 96 + side * off + (r() - 0.5) * 10 - sway * 0.5, 120 + r() * 90);
      g.stroke();
    }
    return pixels(c);
  }

  // ompreng stainless (cadangan bila gambar tidak ada): dari atas, 5 sekat
  function drawTray(clean) {
    var c = canvas(48, 36), g = c.getContext('2d', { willReadFrequently: true });
    rect(g, clean ? '#b9c0c4' : '#8d8a7c', 1, 1, 46, 34);
    [[4, 4, 12, 12], [18, 4, 12, 12], [32, 4, 12, 12], [4, 18, 14, 14], [20, 18, 24, 14]].forEach(function (r) {
      rect(g, clean ? '#d6dcdf' : '#6d5a3c', r[0], r[1], r[2], r[3]);
    });
    if (!clean) { rect(g, '#b4502b', 6, 6, 5, 4); rect(g, '#e8e0c4', 24, 24, 8, 5); }
    return pixels(c);
  }
  // Penanda melayang di atas benda yang harus diinteraksi (mesin cuci, mobil): panah cyan menunjuk ke bawah
  function drawMarker() {
    var c = canvas(48, 64), g = c.getContext('2d', { willReadFrequently: true });
    function arrow() { g.beginPath(); g.moveTo(17, 4); g.lineTo(31, 4); g.lineTo(31, 26); g.lineTo(44, 26); g.lineTo(24, 58); g.lineTo(4, 26); g.lineTo(17, 26); g.closePath(); }
    g.lineJoin = 'round';
    arrow(); g.lineWidth = 7; g.strokeStyle = '#03171d'; g.stroke();
    arrow(); g.fillStyle = '#4be0ff'; g.fill();
    g.fillStyle = '#c9faff'; g.fillRect(19, 7, 4, 18);                // kilau
    return pixels(c);
  }
  function drawKey() {
    var c = canvas(48, 48), g = c.getContext('2d', { willReadFrequently: true });
    g.strokeStyle = '#ffd34d'; g.lineWidth = 6;
    g.beginPath(); g.arc(14, 32, 8, 0, 7); g.stroke();
    g.lineWidth = 5; g.beginPath(); g.moveTo(21, 32); g.lineTo(45, 32); g.moveTo(37, 32); g.lineTo(37, 42); g.moveTo(44, 32); g.lineTo(44, 40); g.stroke();
    rect(g, '#c0231d', 4, 15, 10, 10); rect(g, '#f0ece0', 4, 20, 10, 5);
    rect(g, '#fff6c8', 11, 22, 3, 3);
    return pixels(c);
  }
  function drawCan() {
    var c = canvas(32, 48), g = c.getContext('2d', { willReadFrequently: true });
    rect(g, '#8d9396', 8, 12, 16, 34); rect(g, '#a83226', 8, 20, 16, 18);
    rect(g, '#d8d8d0', 8, 27, 16, 4); rect(g, '#c5cacd', 8, 10, 16, 3);
    return pixels(c);
  }
  function drawBottle() {
    var c = canvas(32, 64), g = c.getContext('2d', { willReadFrequently: true });
    rect(g, '#3f7656', 9, 24, 14, 38); rect(g, '#3f7656', 13, 8, 6, 18); rect(g, '#c2a640', 12, 4, 8, 5);
    rect(g, '#d9d4bc', 9, 36, 14, 13); rect(g, 'rgba(230,255,240,0.45)', 11, 25, 3, 35);
    return pixels(c);
  }

  // Saturasi 0,88 (bagian dari color grading) ditanam langsung pada warna tekstur dan sprite; hanya data piksel,
  // kanvas aslinya (dipakai cutscene) tidak diubah. Padanan matriks saturate() CSS.
  var graded = [];   // data yang sudah dikenai saturasi (hindari dua kali)
  function gradeSprite(spr) {
    var s = 0.88;
    var a0 = 0.213 + 0.787 * s, a1 = 0.715 - 0.715 * s, a2 = 0.072 - 0.072 * s;
    var b0 = 0.213 - 0.213 * s, b1 = 0.715 + 0.285 * s;
    var c2 = 0.072 + 0.928 * s;
    if (!spr || !spr.data || graded.indexOf(spr.data) >= 0) return;
    graded.push(spr.data);
    var d = spr.data;
    for (var i = 0; i < d.length; i++) {
      var c = d[i], r = c & 255, g = (c >> 8) & 255, b = (c >> 16) & 255;
      var nr = a0 * r + a1 * g + a2 * b, ng = b0 * r + b1 * g + a2 * b, nb = b0 * r + a1 * g + c2 * b;
      d[i] = ((c >>> 24) << 24 | (nb > 255 ? 255 : nb + 0.5 | 0) << 16 | (ng > 255 ? 255 : ng + 0.5 | 0) << 8 | (nr > 255 ? 255 : nr + 0.5 | 0)) >>> 0;
    }
  }
  KD.gradeSprite = gradeSprite;
  function bakeSaturation(assets) {
    Object.keys(assets.textures).forEach(function (k) { gradeSprite(assets.textures[k]); });
    Object.keys(assets.sprites).forEach(function (k) { gradeSprite(assets.sprites[k]); });
  }

  /* external: sprite dari KD.loadAssets (opsional). Kunci yang tidak ada memakai gambar prosedural.
   * opts.bake: tanam color grading ke renderer dan tekstur (ponsel), sehingga filter CSS pada kanvas tidak diperlukan. */
  KD.createAssets = function (external, opts) {
    var ext = external || {};
    var assets = {
      TS: TS,
      textures: buildTextures(),
      custom: { ghost: !!(ext.ghost_float_a && ext.ghost_float_b && ext.ghost_chase), runner: !!ext.player_run },
      sprites: {
        ghost0: ext.ghost_float_a || drawGhost(0),
        ghost1: ext.ghost_float_b || drawGhost(1),
        ghostFace: ext.ghost_chase || drawGhost(2),
        runner: ext.player_run || null, // hanya dipakai di cutscene kabur
        key: drawKey(), can: drawCan(), bottle: drawBottle(),
        trayDirty: ext.tray_dirty || drawTray(false), trayClean: ext.tray_clean || drawTray(true), marker: drawMarker(),
        // musuh kedua (map dapur): tanpa gambar, memakai sprite Ghost sebagai placeholder
        asistenA: ext.asisten_walk_a || null, asistenB: ext.asisten_walk_b || null,
        asistenChase: ext.asisten_chase || null, asistenStun: ext.asisten_stun || null
      }
    };
    assets.bake = !!(opts && opts.bake);
    if (assets.bake) bakeSaturation(assets);
    return assets;
  };
})(window.KD = window.KD || {});
