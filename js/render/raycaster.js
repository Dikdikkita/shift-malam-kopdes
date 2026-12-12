/* Raycasting Renderer.
 * - Dinding & pintu: DDA pada grid 2D (satu sinar per kolom layar)
 * - Lantai & plafon: floor casting per baris (jarak, kabut, dan cahaya kilat dihitung sekali per baris)
 * - Furnitur: kotak AABB (sisi, atas, bawah) dengan depth buffer per piksel
 * - Sprite: billboard dengan alpha
 * - Highlight: kotak ber-tag `hl` menyala berdenyut (penanda benda yang bisa diinteraksi); kekuatannya di this.highlights[tag]
 * Semua piksel ditulis ke ImageData berukuran sesuai kualitas grafis.
 *
 * Color grading (contrast 1,08 + saturasi 0,88): di desktop dilakukan filter CSS pada kanvas. Di ponsel filter itu
 * mahal bagi GPU, jadi kontrasnya dihitung langsung di sini (assets.bake) dan saturasinya sudah ditanam pada tekstur. */
(function (KD) {
  'use strict';
  var U = KD.U, C = KD.CONFIG;
  var TS = 64, TM = 63;
  var FOG_R = 5, FOG_G = 8, FOG_B = 13;
  var NEAR = 0.04;
  var HLC = [70, 185, 235];   // warna highlight (cyan), ditambahkan ke piksel benda yang disorot

  function fogAt(d) { return 1 / (1 + 0.035 * d + 0.017 * d * d); }

  KD.Raycaster = function (canvas, assets, map) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.tex = assets.textures;
    this.sprites = assets.sprites;
    this.map = map;
    this.gk = assets.bake ? 1.08 : 1;     // contrast(1.08): out = 1.08 * c - 10.2
    this.go = assets.bake ? -10.2 : 0;
    this.stats = { ms: 0 };
    this.highlights = {};   // {tag: 0..1}; kotak dengan b.hl = tag menyala sebesar nilai ini
    // tekstur lantai per sel dihitung sekali (dipakai ratusan ribu kali per frame)
    this.buildFloorTex();
    this.resize(C.QUALITY.medium.w, C.QUALITY.medium.h);
  };

  KD.Raycaster.prototype = {
    // Ganti peta (pindah level): lantai per sel dibangun ulang dari data area peta baru
    setMap: function (map) {
      this.map = map;
      this.buildFloorTex();
    },

    buildFloorTex: function () {
      var map = this.map;
      this.floorTex = [];
      for (var cy = 0; cy < map.height; cy++) {
        for (var cx = 0; cx < map.width; cx++) this.floorTex.push(this.tex[map.areaAt(cx + 0.5, cy + 0.5).floor]);
      }
    },

    resize: function (w, h) {
      this.w = w; this.h = h;
      this.canvas.width = w; this.canvas.height = h;
      this.image = this.ctx.createImageData(w, h);
      this.buf = new Uint32Array(this.image.data.buffer);
      this.depth = new Float32Array(w * h);
      this.colF = new Float32Array(w);
      this.rowF = new Float32Array(h);
      this.rdxCol = new Float64Array(w);
      this.rdyCol = new Float64Array(w);
      this.wallTop = new Int32Array(w);   // batas dinding per kolom: lantai mulai di wallBot, plafon berakhir di wallTop
      this.wallBot = new Int32Array(w);
      // FOV horizontal 68 derajat di 16:9. Layar lebih lebar melihat lebih luas ke samping (FOV vertikal tetap),
      // layar lebih tinggi (4:3) menampilkan lebih banyak ke atas dan bawah dengan FOV horizontal yang sama.
      this.hTan = Math.tan(C.FOV / 2) * Math.max(1, (w / h) / (16 / 9));
      this.proj = (w / 2) / this.hTan;
      for (var x = 0; x < w; x++) {
        var cx = 2 * (x + 0.5) / w - 1;
        this.colF[x] = Math.max(0, 1 - cx * cx * 0.85);
      }
      for (var y = 0; y < h; y++) {
        var cy = 2 * (y + 0.5) / h - 1;
        this.rowF[y] = Math.max(0, 1 - cy * cy * 0.6);
      }
    },

    // Tulis satu piksel teks dengan cahaya + kabut
    put: function (i, color, light, d) {
      var f = fogAt(d), l = light * f * this.gk, q = 1 - f, gk = this.gk, go = this.go;
      var r = (color & 255) * l * 1.04 + FOG_R * q * gk + go;
      var g = ((color >> 8) & 255) * l * 0.99 + FOG_G * q * gk + go;
      var b = ((color >> 16) & 255) * l * 0.94 + (FOG_B * q + 3) * gk + go;
      this.buf[i] = 0xff000000 | ((b < 0 ? 0 : b > 255 ? 255 : b) << 16) | ((g < 0 ? 0 : g > 255 ? 255 : g) << 8) | (r < 0 ? 0 : r > 255 ? 255 : r);
      this.depth[i] = d;
    },

    // Senter redup milik pemain (kuat di tengah layar, hilang karena jarak)
    flash: function (d) { return this.flashPower / (1 + d * d * 0.16); },

    render: function (cam, sprites) {
      var start = performance.now();
      var w = this.w, h = this.h, map = this.map;
      this.cam = cam;
      this.dx = Math.cos(cam.yaw); this.dy = Math.sin(cam.yaw);
      var half = this.hTan;
      this.px = -this.dy * half; this.py = this.dx * half;
      this.horizon = h / 2 + (cam.pitch || 0) * h;
      this.flashPower = cam.flash === undefined ? 0.55 : cam.flash;

      for (var x = 0; x < w; x++) {
        var camX = 2 * (x + 0.5) / w - 1;
        this.rdxCol[x] = this.dx + this.px * camX;
        this.rdyCol[x] = this.dy + this.py * camX;
        this.column(x);
      }
      this.planes();
      this.drawBoxes(cam.skipOwner);
      this.drawLampPanels();
      if (sprites) {
        for (var i = 0; i < sprites.length; i++) this.drawSprite(sprites[i]);
      }
      this.ctx.putImageData(this.image, 0, 0);
      this.stats.ms = performance.now() - start;
    },

    column: function (x) {
      var cam = this.cam, map = this.map, w = this.w, h = this.h;
      var rdx = this.rdxCol[x], rdy = this.rdyCol[x];
      var mx = Math.floor(cam.x), my = Math.floor(cam.y);
      var ddx = rdx ? Math.abs(1 / rdx) : 1e9, ddy = rdy ? Math.abs(1 / rdy) : 1e9;
      var stepX = rdx < 0 ? -1 : 1, stepY = rdy < 0 ? -1 : 1;
      var sx = (rdx < 0 ? cam.x - mx : mx + 1 - cam.x) * ddx;
      var sy = (rdy < 0 ? cam.y - my : my + 1 - cam.y) * ddy;
      var dist = 40, u = 0, texture = this.tex.wallPlaster, side = 0;

      var doorHit = this.hitDoor(mx, my, rdx, rdy);
      for (var n = 0; !doorHit && n < 64; n++) {
        if (sx < sy) { dist = sx; sx += ddx; mx += stepX; side = 0; }
        else { dist = sy; sy += ddy; my += stepY; side = 1; }
        var cell = map.cell(mx, my);
        if (cell === '#' || cell === 'X') {
          var hit = side === 0 ? cam.y + rdy * dist : cam.x + rdx * dist;
          var frac = hit - Math.floor(hit);
          var viewer; // sisi dinding tempat pengamat berada
          if (side === 0) { viewer = stepX > 0 ? 'W' : 'E'; u = stepX > 0 ? frac : 1 - frac; }
          else { viewer = stepY > 0 ? 'N' : 'S'; u = stepY > 0 ? 1 - frac : frac; }
          texture = this.wallTexture(mx, my, viewer, cell, side, stepX, stepY);
          break;
        }
        if (cell === 'D') doorHit = this.hitDoor(mx, my, rdx, rdy);
      }
      if (doorHit) { dist = doorHit.t; u = doorHit.u; texture = this.tex.door; side = doorHit.side; }
      if (dist < NEAR) dist = NEAR;

      var S = this.proj, hz = this.horizon, camZ = cam.z;
      var top = hz - (1 - camZ) * S / dist, bottom = hz + camZ * S / dist;
      var y0 = Math.max(0, Math.ceil(top - 0.5)), y1 = Math.min(h, Math.ceil(bottom - 0.5));

      // cahaya dinding diambil sedikit di depan permukaannya
      var back = Math.max(0, dist - 0.12);
      var light = map.lightAt(cam.x + rdx * back, cam.y + rdy * back) * (side ? 0.82 : 1);
      var flash = this.flash(dist) * this.colF[x];
      var tx = (u * TS) & TM, data = texture.data;
      var vStep = 1 / (bottom - top);
      var buf = this.buf, depth = this.depth, rowF = this.rowF, gk = this.gk, go = this.go;
      // kabut sama untuk seluruh kolom, jadi dihitung sekali
      var f = fogAt(dist), q = 1 - f;
      var kR = 1.04 * f * gk, kG = 0.99 * f * gk, kB = 0.94 * f * gk;
      var fR = FOG_R * q * gk + go, fG = FOG_G * q * gk + go, fB = (FOG_B * q + 3) * gk + go;
      var y, v, i = y0 * w + x;
      for (y = y0; y < y1; y++, i += w) {
        v = (y + 0.5 - top) * vStep;
        var ao = v < 0.12 ? 0.55 + v * 3.75 : v > 0.9 ? 1 - (v - 0.9) * 4 : 1;
        var lt = (light + flash * rowF[y]) * ao;
        var c = data[(((v * TS) & TM) << 6) | tx];
        var r = (c & 255) * lt * kR + fR, g = ((c >> 8) & 255) * lt * kG + fG, b = ((c >> 16) & 255) * lt * kB + fB;
        buf[i] = 0xff000000 | ((b < 0 ? 0 : b > 255 ? 255 : b) << 16) | ((g < 0 ? 0 : g > 255 ? 255 : g) << 8) | (r < 0 ? 0 : r > 255 ? 255 : r);
        depth[i] = dist;
      }
      this.wallTop[x] = Math.min(y0, h);
      this.wallBot[x] = Math.max(y1, 0);
    },

    /* Lantai dan plafon per baris. Jarak, kabut, dan kilat senter hanya bergantung pada baris, jadi dihitung sekali
     * per baris; penulisan piksel berurutan di memori. Hanya piksel di luar dinding yang digambar. */
    planes: function () {
      var cam = this.cam, map = this.map, w = this.w, h = this.h, S = this.proj, hz = this.horizon, camZ = cam.z;
      var buf = this.buf, depth = this.depth, colF = this.colF, rowF = this.rowF;
      var rdxCol = this.rdxCol, rdyCol = this.rdyCol, wallTop = this.wallTop, wallBot = this.wallBot;
      var light = map.light, lw = map.lw, lh = map.lh, R = C.LIGHT_RES, mw = map.width;
      var ftex = this.floorTex, ceilData = this.tex.ceiling.data, gk = this.gk, go = this.go;
      var cx = cam.x, cy = cam.y, lwm = lw - 1, lhm = lh - 1;

      for (var y = 0; y < h; y++) {
        var dy = y + 0.5 - hz, isFloor = dy > 0, d;
        if (isFloor) d = camZ * S / dy;
        else if (dy < 0) d = (1 - camZ) * S / -dy;
        else continue;
        var kk = isFloor ? 1 : 0.7;
        var rowFlash = this.flash(d) * rowF[y] * (isFloor ? 1 : 0.6);
        var f = fogAt(d), q = 1 - f;
        var kR = 1.04 * f * gk, kG = 0.99 * f * gk, kB = 0.94 * f * gk;
        var fR = FOG_R * q * gk + go, fG = FOG_G * q * gk + go, fB = (FOG_B * q + 3) * gk + go;
        var row = y * w;

        for (var x = 0; x < w; x++) {
          if (isFloor ? y < wallBot[x] : y >= wallTop[x]) continue;
          var wx = cx + rdxCol[x] * d, wy = cy + rdyCol[x] * d;
          var td;
          if (isFloor) { var t = ftex[(wy | 0) * mw + (wx | 0)]; td = t ? t.data : ceilData; }
          else td = ceilData;
          var c = td[((((wy * TS) | 0) & TM) << 6) | (((wx * TS) | 0) & TM)];
          var lx = (wx * R) | 0, ly = (wy * R) | 0;
          lx = lx < 0 ? 0 : lx > lwm ? lwm : lx; ly = ly < 0 ? 0 : ly > lhm ? lhm : ly;
          var lt = light[ly * lw + lx] * kk + rowFlash * colF[x];
          var r = (c & 255) * lt * kR + fR, g = ((c >> 8) & 255) * lt * kG + fG, b = ((c >> 16) & 255) * lt * kB + fB;
          var i = row + x;
          buf[i] = 0xff000000 | ((b < 0 ? 0 : b > 255 ? 255 : b) << 16) | ((g < 0 ? 0 : g > 255 ? 255 : g) << 8) | (r < 0 ? 0 : r > 255 ? 255 : r);
          depth[i] = d;
        }
      }
    },

    wallTexture: function (mx, my, viewer, cell, side, stepX, stepY) {
      var map = this.map;
      if (cell === 'X') {
        if (map.exitOpen) return this.tex.night;
        var left = mx === map.data.exit.tiles[0][0];
        return this.tex[(left ? 'exitL' : 'exitR') + map.exitLocks];
      }
      var decal = map.data.decals[mx + ',' + my + ',' + viewer];
      if (decal) return this.tex[decal];
      // material mengikuti ruangan tempat pengamat melihat dinding itu
      var ox = side === 0 ? mx - stepX : mx, oy = side === 1 ? my - stepY : my;
      return this.tex[map.areaAt(ox + 0.5, oy + 0.5).wall];
    },

    // Pintu geser: bidang tipis di tengah sel
    hitDoor: function (mx, my, rdx, rdy) {
      var door = this.map.door(mx, my);
      if (!door) return null;
      var cam = this.cam, t, along;
      if (door.horizontal) {
        if (!rdy) return null;
        t = (my + 0.5 - cam.y) / rdy;
        along = cam.x + rdx * t - mx;
      } else {
        if (!rdx) return null;
        t = (mx + 0.5 - cam.x) / rdx;
        along = cam.y + rdy * t - my;
      }
      if (t <= 0 || along < 0 || along >= 1 || along < door.open) return null;
      return { t: t, u: along - door.open, side: door.horizontal ? 1 : 0 };
    },

    drawBoxes: function (skipOwner) {
      var boxes = this.map.boxes, cam = this.cam;
      for (var i = 0; i < boxes.length; i++) {
        var b = boxes[i];
        if (skipOwner && b.owner === skipOwner) continue;
        var ex = Math.max(b.x0 - cam.x, 0, cam.x - b.x1), ey = Math.max(b.y0 - cam.y, 0, cam.y - b.y1);
        if (ex * ex + ey * ey > 196) continue;
        this.drawBox(b);
      }
    },

    // Rentang kolom layar yang mungkin tertutup kotak
    columnRange: function (b) {
      var cam = this.cam, w = this.w, S = this.proj;
      var min = Infinity, max = -Infinity, behind = 0;
      var xs = [b.x0, b.x1, b.x1, b.x0], ys = [b.y0, b.y0, b.y1, b.y1];
      for (var i = 0; i < 4; i++) {
        var rx = xs[i] - cam.x, ry = ys[i] - cam.y;
        var depth = rx * this.dx + ry * this.dy;
        if (depth < NEAR) { behind++; continue; }
        var sx = w / 2 + (ry * this.dx - rx * this.dy) / depth * S;
        if (sx < min) min = sx;
        if (sx > max) max = sx;
      }
      if (behind === 4) return null;
      if (behind) return [0, w - 1];
      var a = Math.max(0, Math.floor(min)), z = Math.min(w - 1, Math.ceil(max));
      return a <= z ? [a, z] : null;
    },

    drawBox: function (b) {
      var range = this.columnRange(b);
      if (!range) return;
      var cam = this.cam, w = this.w, h = this.h, S = this.proj, hz = this.horizon, camZ = cam.z;
      var map = this.map, depth = this.depth, tex = this.tex;
      var bw = b.x1 - b.x0, bd = b.y1 - b.y0, bh = b.z1 - b.z0;
      var hlAmt = b.hl && this.highlights ? (this.highlights[b.hl] || 0) : 0;

      for (var x = range[0]; x <= range[1]; x++) {
        var rdx = this.rdxCol[x] || 1e-9, rdy = this.rdyCol[x] || 1e-9;
        var ax = (b.x0 - cam.x) / rdx, bx = (b.x1 - cam.x) / rdx;
        var ay = (b.y0 - cam.y) / rdy, by = (b.y1 - cam.y) / rdy;
        var nx = ax < bx ? ax : bx, fx = ax < bx ? bx : ax;
        var ny = ay < by ? ay : by, fy = ay < by ? by : ay;
        var tn = nx > ny ? nx : ny, tf = fx < fy ? fx : fy;
        if (tf <= tn || tf <= NEAR) continue;
        var colF = this.colF[x];
        var y, y0, y1, d, i, light;

        // sisi tegak
        if (tn > NEAR) {
          var face, u, len;
          if (nx > ny) {
            var hy = cam.y + rdy * tn;
            face = rdx > 0 ? 'faceW' : 'faceE';
            u = rdx > 0 ? hy - b.y0 : b.y1 - hy; len = bd;
          } else {
            var hx = cam.x + rdx * tn;
            face = rdy > 0 ? 'faceN' : 'faceS';
            u = rdy > 0 ? b.x1 - hx : hx - b.x0; len = bw;
          }
          var texture = tex[b[face] || b.tex];
          u = b.rep && !b[face] ? (u % 1) : u / len;
          var uEdge = !b.rep && (u < 0.03 || u > 0.97);   // tepi kiri/kanan sisi: garis tepi highlight
          var tx = (u * TS) & TM;
          var top = hz - (b.z1 - camZ) * S / tn, bot = hz - (b.z0 - camZ) * S / tn;
          y0 = Math.max(0, Math.ceil(top - 0.5)); y1 = Math.min(h, Math.ceil(bot - 0.5));
          var back = Math.max(0, tn - 0.15);
          light = map.lightAt(cam.x + rdx * back, cam.y + rdy * back) * (nx > ny ? 1.05 : 0.85);
          var flash = this.flash(tn) * colF;
          // kabut sisi tegak sama untuk seluruh kolom
          var gk = this.gk, go = this.go, f = fogAt(tn), q = 1 - f, buf = this.buf, rowF = this.rowF, tdata = texture.data;
          var kR = 1.04 * f * gk, kG = 0.99 * f * gk, kB = 0.94 * f * gk;
          var fR = FOG_R * q * gk + go, fG = FOG_G * q * gk + go, fB = (FOG_B * q + 3) * gk + go;
          var vInv = 1 / (bot - top);
          for (y = y0; y < y1; y++) {
            i = y * w + x;
            if (tn >= depth[i]) continue;
            var v = (y + 0.5 - top) * vInv;
            var ao = (b.z0 === 0 && v > 0.8) ? 1 - (v - 0.8) * 2 : 1;
            var ty = b.rep ? ((1 - b.z1 + v * bh) * TS) & TM : (v * TS) & TM;
            if (b.rep && b.tex === 'shelf') ty = (v * TS) & TM;
            var lt = (light + flash * rowF[y]) * ao, c = tdata[(ty << 6) | tx];
            var r = (c & 255) * lt * kR + fR, g = ((c >> 8) & 255) * lt * kG + fG, bl = ((c >> 16) & 255) * lt * kB + fB;
            if (hlAmt) {
              var hk = hlAmt * ((uEdge || v < 0.07 || v > 0.93) ? 1 : 0.32);   // tepi lebih terang daripada permukaan
              r += HLC[0] * hk; g += HLC[1] * hk; bl += HLC[2] * hk;
            }
            buf[i] = 0xff000000 | ((bl < 0 ? 0 : bl > 255 ? 255 : bl) << 16) | ((g < 0 ? 0 : g > 255 ? 255 : g) << 8) | (r < 0 ? 0 : r > 255 ? 255 : r);
            depth[i] = tn;
          }
        }

        // permukaan atas atau bawah
        var surf = camZ > b.z1 ? b.z1 : camZ < b.z0 ? b.z0 : null;
        if (surf === null) continue;
        var isTop = surf === b.z1 && camZ > b.z1;
        var near = Math.max(tn, NEAR);
        var yNear = hz + (camZ - surf) * S / near, yFar = hz + (camZ - surf) * S / tf;
        y0 = Math.max(0, Math.ceil(Math.min(yNear, yFar) - 0.5));
        y1 = Math.min(h, Math.ceil(Math.max(yNear, yFar) - 0.5));
        var st = tex[isTop ? b.top : b.bottom], sdata = st.data;
        var lmap = map.light, lw = map.lw, lwm = lw - 1, lhm = map.lh - 1, LR = C.LIGHT_RES;
        var sk = isTop ? 1.1 : 0.75, gk = this.gk, go = this.go, sb = this.buf, rowF = this.rowF;
        var sh = (camZ - surf) * S;
        for (y = y0; y < y1; y++) {
          d = sh / (y + 0.5 - hz);
          i = y * w + x;
          if (d <= 0 || d >= depth[i]) continue;
          var wx = cam.x + rdx * d, wy = cam.y + rdy * d;
          var uu = ((wx - b.x0) / bw * TS) & TM, vv = ((wy - b.y0) / bd * TS) & TM;
          var lx = (wx * LR) | 0, ly = (wy * LR) | 0;
          lx = lx < 0 ? 0 : lx > lwm ? lwm : lx; ly = ly < 0 ? 0 : ly > lhm ? lhm : ly;
          light = lmap[ly * lw + lx] * sk + this.flash(d) * colF * rowF[y] * 0.8;
          var f = fogAt(d), q = 1 - f, lt = light * f * gk, c = sdata[(vv << 6) | uu];
          var r = (c & 255) * lt * 1.04 + FOG_R * q * gk + go, g = ((c >> 8) & 255) * lt * 0.99 + FOG_G * q * gk + go;
          var bl = ((c >> 16) & 255) * lt * 0.94 + (FOG_B * q + 3) * gk + go;
          if (hlAmt) {
            var hs = hlAmt * ((uu < 3 || uu > 60 || vv < 3 || vv > 60) ? 1 : 0.32);
            r += HLC[0] * hs; g += HLC[1] * hs; bl += HLC[2] * hs;
          }
          sb[i] = 0xff000000 | ((bl < 0 ? 0 : bl > 255 ? 255 : bl) << 16) | ((g < 0 ? 0 : g > 255 ? 255 : g) << 8) | (r < 0 ? 0 : r > 255 ? 255 : r);
          depth[i] = d;
        }
      }
    },

    // Panel lampu di plafon, menyala mengikuti saluran kedipnya
    drawLampPanels: function () {
      var lamps = this.map.lamps, cam = this.cam, w = this.w, h = this.h, S = this.proj, hz = this.horizon;
      var top = 0.998, camZ = cam.z, data = this.tex.lamp.data;
      for (var n = 0; n < lamps.length; n++) {
        var l = lamps[n];
        if (U.dist(cam.x, cam.y, l.x, l.y) > 12) continue;
        var b = { x0: l.x - 0.3, x1: l.x + 0.3, y0: l.y - 0.09, y1: l.y + 0.09 };
        var range = this.columnRange(b);
        if (!range) continue;
        var glow = 0.12 + this.map.channels[l.ch] * (l.ch === 3 ? 0.9 : 1.15);
        for (var x = range[0]; x <= range[1]; x++) {
          var rdx = this.rdxCol[x] || 1e-9, rdy = this.rdyCol[x] || 1e-9;
          var ax = (b.x0 - cam.x) / rdx, bx = (b.x1 - cam.x) / rdx;
          var ay = (b.y0 - cam.y) / rdy, by = (b.y1 - cam.y) / rdy;
          var tn = Math.max(Math.min(ax, bx), Math.min(ay, by), NEAR), tf = Math.min(Math.max(ax, bx), Math.max(ay, by));
          if (tf <= tn) continue;
          var yA = hz - (top - camZ) * S / tn, yB = hz - (top - camZ) * S / tf;
          var y0 = Math.max(0, Math.floor(Math.min(yA, yB))), y1 = Math.min(h, Math.ceil(Math.max(yA, yB)));
          for (var y = y0; y < y1; y++) {
            var i = y * w + x, d = (top - camZ) * S / (hz - y - 0.5);
            if (d < tn - 0.05 || d > tf + 0.05 || d > this.depth[i] + 0.02) continue;
            var c = data[((x & 15) << 6) | (y & 63)];
            var gk = this.gk, go = this.go;
            var r = (c & 255) * glow * gk + go, g = ((c >> 8) & 255) * glow * gk + go, bl = ((c >> 16) & 255) * glow * gk + go;
            r = r < 0 ? 0 : r > 255 ? 255 : r; g = g < 0 ? 0 : g > 255 ? 255 : g; bl = bl < 0 ? 0 : bl > 255 ? 255 : bl;
            this.buf[i] = 0xff000000 | (bl << 16) | (g << 8) | (r | 0);
            this.depth[i] = d;
          }
        }
      }
    },

    // sprite: {x, y, z (dasar), w, h, img, glow, alpha}
    drawSprite: function (s) {
      var cam = this.cam, w = this.w, h = this.h, S = this.proj;
      var rx = s.x - cam.x, ry = s.y - cam.y;
      var d = rx * this.dx + ry * this.dy;
      if (d < 0.12) return;
      var lat = ry * this.dx - rx * this.dy;
      var cx = w / 2 + lat / d * S;
      var sw = s.w * S / d, sh = s.h * S / d;
      var left = cx - sw / 2;
      var top = this.horizon - (s.z + s.h - cam.z) * S / d;
      var x0 = Math.max(0, Math.ceil(left - 0.5)), x1 = Math.min(w, Math.ceil(left + sw - 0.5));
      var y0 = Math.max(0, Math.ceil(top - 0.5)), y1 = Math.min(h, Math.ceil(top + sh - 0.5));
      if (x0 >= x1 || y0 >= y1) return;
      var img = s.img, data = img.data, iw = img.width, ih = img.height;
      var light = Math.max(this.map.lightAt(s.x, s.y), 0) + (s.glow || 0);
      var f = fogAt(d), q = 1 - f, extra = this.flash(d), gk = this.gk, go = this.go;
      var alphaMul = s.alpha === undefined ? 1 : s.alpha;
      var fR = FOG_R * q * gk + go, fG = FOG_G * q * gk + go, fB = FOG_B * q * gk + go;

      for (var x = x0; x < x1; x++) {
        var tx = ((x + 0.5 - left) / sw * iw) | 0;
        var l = Math.min(1.05, light + extra * this.colF[x]) * f * gk; // cegah putih menyilaukan
        for (var y = y0; y < y1; y++) {
          var i = y * w + x;
          if (d >= this.depth[i]) continue;
          var c = data[(((y + 0.5 - top) / sh * ih) | 0) * iw + tx];
          var a = (c >>> 24) / 255 * alphaMul;
          if (a < 0.05) continue;
          var r = (c & 255) * l + fR;
          var g = ((c >> 8) & 255) * l + fG;
          var b = ((c >> 16) & 255) * l + fB;
          if (a < 0.98) {
            var o = this.buf[i];
            r = r * a + (o & 255) * (1 - a);
            g = g * a + ((o >> 8) & 255) * (1 - a);
            b = b * a + ((o >> 16) & 255) * (1 - a);
          }
          this.buf[i] = 0xff000000 | ((b < 0 ? 0 : b > 255 ? 255 : b) << 16) | ((g < 0 ? 0 : g > 255 ? 255 : g) << 8) | (r < 0 ? 0 : r > 255 ? 255 : r);
          if (a > 0.6) this.depth[i] = d;
        }
      }
    }
  };
})(window.KD = window.KD || {});
