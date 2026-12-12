/* Cutscene Manager: intro, tertangkap, dan melarikan diri. */
(function (KD) {
  'use strict';
  var U = KD.U, C = KD.CONFIG;

  // Pengantar tiap map: kamera bergerak (from -> to) dengan teks; apparition = sosok yang muncul sesaat
  var INTRO = {
    kopdes: [
      {
        dur: 4.2, from: { x: 7.6, y: 16.2, yaw: 2.25 }, to: { x: 7.0, y: 18.3, yaw: 1.88 },
        text: 'Koperasi Desa Merah Putih. Pukul 23.40.'
      },
      {
        dur: 4.6, from: { x: 13.3, y: 11.6, yaw: -Math.PI / 2 }, to: { x: 13.3, y: 8.4, yaw: -Math.PI / 2 },
        text: 'Toko sudah lama tutup. Semua orang sudah pulang... kecuali kamu.',
        apparition: [{ x: 13.3, y: 3.2, from: 2.7, to: 3.15 }]
      },
      {
        dur: 5.2, from: { x: 28.9, y: 9.3, yaw: Math.PI + 0.9 }, to: { x: 28.6, y: 9.3, yaw: Math.PI },
        text: 'Pintu depan digembok lima kali. Temukan lima kunci, bawa satu per satu ke pintu keluar.'
      }
    ],
    dapur: [
      {
        dur: 4.4, from: { x: 28.0, y: 21.4, yaw: -1.45 }, to: { x: 29.8, y: 21.4, yaw: -1.65 },
        text: 'Tiga hari kemudian. Dapur Makan Bergizi Gratis. Pukul 22.15.'
      },
      {
        dur: 5.6, from: { x: 30.5, y: 8.6, yaw: -2.35 }, to: { x: 27.8, y: 7.4, yaw: -2.75 },
        text: 'Pekerjaan baru: tukang cuci ompreng. "Cuci semuanya sebelum subuh. Pintu saya kunci dari luar, ya."'
      },
      {
        dur: 5.2, from: { x: 19.4, y: 10.8, yaw: -1.9 }, to: { x: 18.6, y: 9.0, yaw: -1.75 },
        text: 'Wowo yang sama. Dan sekarang... ia membawa teman: Teddy.',
        apparition: [{ x: 16.0, y: 3.2, from: 1.2, to: 3.6 }, { x: 17.4, y: 3.5, from: 2.0, to: 3.9, sprite: 'asistenA' }]
      },
      {
        dur: 4.6, from: { x: 24.5, y: 20.2, yaw: 0.15 }, to: { x: 25.6, y: 19.6, yaw: 0.0 },
        text: 'Kumpulkan 10 ompreng kotor, cuci, muat ke Suzuki Carry, lalu kabur.'
      }
    ]
  };


  var CAUGHT_TOTAL = 4.6;
  var ESCAPE_DOOR = 1.8, ESCAPE_TOTAL = 12.5;

  KD.CutsceneManager = function (ctx) {
    this.ctx = ctx; // {map, assets, audio, ui, cine}
    this.cine = ctx.cine;
    this.cine.width = 1280; this.cine.height = 720;
    this.g = this.cine.getContext('2d');
    this.t = 0;
    this.type = null;
  };

  KD.CutsceneManager.prototype = {
    // kanvas sinematik setinggi 720 dan selebar rasio layar; adegan (disusun di 1280x720) tetap di tengah
    setAspect: function (aspect) { this.cine.width = Math.round(720 * aspect); },

    stop: function () {
      this.type = null;
      this.cine.style.display = 'none';
      this.ctx.ui.overlay(0, 0, 0);
      this.ctx.ui.subtitle('');
    },

    /* ---------- INTRO ---------- */
    startIntro: function (levelId) {
      this.type = 'intro';
      this.t = 0;
      this.shot = -1;
      this.shots = INTRO[levelId] || INTRO.kopdes;
    },

    updateIntro: function (dt) {
      this.t += dt;
      var t = this.t, i = 0;
      var shots = this.shots;
      while (i < shots.length && t >= shots[i].dur) t -= shots[i++].dur;
      if (i >= shots.length) return true;
      var s = shots[i], k = U.smooth(t / s.dur);
      this.shot = i;
      this.shotTime = t;
      this.introCam = {
        x: U.lerp(s.from.x, s.to.x, k), y: U.lerp(s.from.y, s.to.y, k), z: C.EYE,
        yaw: s.from.yaw + U.angleDiff(s.from.yaw, s.to.yaw) * k, pitch: 0, flash: 0.45
      };
      this.ctx.ui.subtitle(s.text);
      this.ctx.ui.overlay(0, Math.max(1 - t / 0.8, 1 - (s.dur - t) / 0.7), 0);
      return false;
    },

    introSprites: function () {
      var s = this.shots[this.shot], out = [], sp = this.ctx.assets.sprites;
      if (!s || !s.apparition) return out;
      var list = s.apparition, self = this;
      list.forEach(function (a) {
        if (self.shotTime < a.from || self.shotTime > a.to) return;
        var img = (a.sprite && sp[a.sprite]) || sp.ghost0;
        out.push({ x: a.x, y: a.y, z: 0, w: 0.45, h: 0.9, img: img, glow: 0.35 });
      });
      return out;
    },

    /* ---------- TERTANGKAP ---------- */
    startCaught: function (camera, ghost) {
      this.type = 'caught';
      this.t = 0;
      this.screamed = false;
      var dx = ghost.x - camera.x, dy = ghost.y - camera.y, d = Math.hypot(dx, dy);
      var angle = d > 0.01 ? Math.atan2(dy, dx) : camera.yaw + Math.PI;
      var ux = Math.cos(angle), uy = Math.sin(angle);

      // Ghost mundur sebentar (sejauh ruang yang tersedia) sebelum menerjang
      var back = Math.max(d, 0.5);
      for (var r = back; r <= 1.35; r += 0.05) {
        if (this.ctx.map.isBlocked(camera.x + ux * r, camera.y + uy * r, 0.08)) break;
        back = r;
      }
      this.cam0 = { x: camera.x, y: camera.y, z: camera.z, yaw: camera.yaw, pitch: camera.pitch };
      this.targetYaw = angle;
      this.dir = { x: ux, y: uy };
      this.g0 = { x: ghost.x, y: ghost.y };
      this.back = back;
    },

    updateCaught: function (dt) {
      this.t += dt;
      var t = this.t, c0 = this.cam0, ui = this.ctx.ui;
      var turn = U.smooth(t / 1.5);
      var rear = U.smooth(t / 1.2);
      var lunge = U.smooth((t - 1.6) / 1.2);
      var shake = U.clamp((t - 0.5) / 2.4, 0, 1);

      var dist = U.lerp(this.back, 0.4, lunge);
      var gx = U.lerp(this.g0.x, c0.x + this.dir.x * dist, rear);
      var gy = U.lerp(this.g0.y, c0.y + this.dir.y * dist, rear);

      var amp = shake * shake;
      this.caughtCam = {
        x: c0.x, y: c0.y,
        z: U.lerp(c0.z, 0.69, turn) + (Math.random() - 0.5) * 0.035 * amp,
        yaw: c0.yaw + U.angleDiff(c0.yaw, this.targetYaw) * turn + (Math.random() - 0.5) * 0.13 * amp,
        pitch: U.lerp(c0.pitch, 0, turn) + (Math.random() - 0.5) * 0.07 * amp,
        flash: 0.8
      };
      this.ghostSprite = {
        x: gx, y: gy, z: 0, w: 0.45, h: 0.9,
        img: this.ctx.assets.sprites[t > 1.7 ? 'ghostFace' : (Math.sin(t * 5) > 0 ? 'ghost0' : 'ghost1')],
        glow: 0.3 + lunge * 0.35
      };
      this.shake = amp;

      // jeritan dari berkas punya jeda awal; dimulai lebih dulu agar bagian kerasnya jatuh tepat di t = 1,9 dtk
      var lead = this.ctx.audio.catchLead ? this.ctx.audio.catchLead() : 0;
      if (!this.screamed && t >= 1.9 - lead) { this.screamed = true; this.ctx.audio.jumpscare(); }
      var red = U.clamp((t - 0.6) / 2.4, 0, 1) * 0.9;
      var black = U.clamp((t - 3.2) / 1.2, 0, 1);
      ui.overlay(red, black, 0);
      return t >= CAUGHT_TOTAL;
    },

    /* ---------- MELARIKAN DIRI ---------- */
    startEscape: function (camera, epilogue) {
      this.type = 'escape';
      this.epilogue = !!epilogue;
      this.t = 0;
      this.cam0 = { x: camera.x, y: camera.y, z: camera.z, yaw: camera.yaw, pitch: camera.pitch };
      this.stepTimer = 0;
      this.toned = false;
    },

    updateEscape: function (dt) {
      this.t += dt;
      var t = this.t, ui = this.ctx.ui;

      if (t < ESCAPE_DOOR) {
        // 1. pemain melangkah melewati pintu
        var k = U.smooth(t / ESCAPE_DOOR), c0 = this.cam0, exit = this.ctx.map.data.exit;
        this.escapeCam = {
          x: U.lerp(c0.x, exit.x, k), y: U.lerp(c0.y, exit.y - 0.15, k), z: c0.z + Math.abs(Math.sin(t * 8)) * 0.02,
          yaw: c0.yaw + U.angleDiff(c0.yaw, Math.PI / 2) * U.smooth(t / 0.8), pitch: U.lerp(c0.pitch, 0, k), flash: 0.55
        };
        ui.overlay(0, 0, (t - 0.9) / 0.9);
      } else {
        this.escapeCam = null;
        this.cine.style.display = 'block';
        this.drawEscape(t - ESCAPE_DOOR);
        ui.overlay(0, (t - (ESCAPE_TOTAL - 1)) / 1, 1 - (t - ESCAPE_DOOR) / 0.8);
      }

      // langkah lari, lalu sunyi
      this.stepTimer -= dt;
      if (t < 6.8 && this.stepTimer <= 0) {
        this.stepTimer = 0.29;
        this.ctx.audio.footstep(t < 4.5);
      }
      if (!this.toned && t > 9) { this.toned = true; this.ctx.audio.victoryTone(); }
      if (this.epilogue && t >= ESCAPE_TOTAL) return this.updateEpilogue(t - ESCAPE_TOTAL);
      return t >= ESCAPE_TOTAL;
    },

    /* Epilog Kopdes yang menyambung ke Dapur MBG: fajar, selebaran lowongan, kartu judul Bagian 2 */
    updateEpilogue: function (te) {
      var ui = this.ctx.ui, A = 6.5, B = 7.0, Cc = 5.0, total = A + B + Cc;
      var slide = te < A ? 0 : te < A + B ? 1 : 2, local = slide === 0 ? te : slide === 1 ? te - A : te - A - B;
      var dur = slide === 0 ? A : slide === 1 ? B : Cc;
      this.drawEpilogue(slide, local, dur);
      var caption = ['', '', ''];
      if (slide === 0) caption = [local < 3.4 ? 'Fajar. Aku keluar dari koperasi itu... hidup-hidup.' : 'Tapi tabunganku habis, dan Wowo itu masih berdiri di ambang pintu.'];
      if (slide === 1) caption = [local < 3.4 ? 'Dicari: Tukang Cuci Ompreng. Dapur MBG. Shift malam. Langsung kerja.' : 'Apa pun, asal bukan koperasi itu lagi.'];
      ui.subtitle(slide === 2 ? '' : caption[0]);
      var fade = Math.max(1 - local / 0.9, 1 - (dur - local) / 0.9);
      ui.overlay(0, U.clamp(fade, 0, 1), 0);
      return te >= total;
    },

    drawEpilogue: function (slide, t, dur) {
      var g = this.g, CW = this.cine.width, H = 720, i;
      g.clearRect(0, 0, CW, H);
      if (slide === 0) {
        var sky = g.createLinearGradient(0, 0, 0, H);
        sky.addColorStop(0, '#141d38'); sky.addColorStop(0.55, '#5a4a6a'); sky.addColorStop(0.85, '#d98a5a'); sky.addColorStop(1, '#f1b26b');
        g.fillStyle = sky; g.fillRect(0, 0, CW, H);
        g.fillStyle = '#0b0b10'; g.fillRect(0, 520, CW, 200);                       // jalan
        g.fillStyle = '#15151c'; g.fillRect(CW * 0.12, 330, 360, 190);              // bangunan koperasi
        g.fillStyle = '#0b0b10'; g.fillRect(CW * 0.12 - 10, 318, 380, 16);
        g.fillStyle = '#2a2a33'; g.fillRect(CW * 0.12 + 150, 410, 60, 110);         // pintu
        // sosok pemain duduk di pinggir jalan
        g.fillStyle = '#05050a'; g.beginPath(); g.arc(CW * 0.62, 470, 22, 0, 7); g.fill();
        g.fillRect(CW * 0.62 - 28, 490, 56, 60); g.fillRect(CW * 0.62 - 40, 540, 90, 14);
        // Ghost memudar di ambang pintu
        var gh = this.ctx.assets.sprites.ghost0;
        if (gh && gh.canvas) { g.globalAlpha = 0.55 * Math.max(0, 1 - t / 6.2); g.drawImage(gh.canvas, CW * 0.12 + 153, 400, 54, 108); g.globalAlpha = 1; }
        g.fillStyle = 'rgba(255,200,140,' + Math.min(0.35, t * 0.06) + ')'; g.fillRect(0, 0, CW, H);
      } else if (slide === 1) {
        g.fillStyle = '#000'; g.fillRect(0, 0, CW, H);
        var img = this.ctx.pics && this.ctx.pics.cut_lowongan;
        if (img) {
          var zoom = 1 + t * 0.012, sc = Math.max(CW / 1280, 1) * zoom, w = 1280 * sc, h = 720 * sc;
          g.drawImage(img, (CW - w) / 2, (H - h) / 2, w, h);
        } else {
          g.fillStyle = '#e8e2cf'; g.fillRect(CW / 2 - 300, 100, 600, 520);
          g.fillStyle = '#1b1b1b'; g.font = 'bold 54px "Courier New", monospace'; g.textAlign = 'center';
          g.fillText('DICARI', CW / 2, 200); g.font = 'bold 36px "Courier New", monospace';
          g.fillText('TUKANG CUCI OMPRENG', CW / 2, 280); g.fillText('DAPUR MBG', CW / 2, 330);
          g.fillText('SHIFT MALAM', CW / 2, 400); g.fillText('LANGSUNG KERJA', CW / 2, 450);
        }
      } else {
        g.fillStyle = '#000'; g.fillRect(0, 0, CW, H);
        g.textAlign = 'center';
        g.fillStyle = '#d23a2f'; g.font = 'bold 40px "Courier New", monospace'; g.fillText('BAGIAN 2', CW / 2, 330);
        g.fillStyle = '#d9d2c1'; g.font = 'bold 66px "Courier New", monospace'; g.fillText('SHIFT MALAM', CW / 2, 410);
        g.fillStyle = '#d23a2f'; g.fillText('DAPUR MBG', CW / 2, 490);
      }
    },

    /* ---------- Akhir Dapur MBG: naik Suzuki Carry dan kabur ---------- */
    startDrive: function (camera) {
      this.type = 'drive';
      this.t = 0;
      this.cam0 = camera;
      this.engineLoop = false;
      this.awayPlayed = false;
      var A = this.ctx.audio, L = KD.AUDIO_LEVELS.dapur;
      A.play('carry_start', { vol: L.carStart, jitter: 0 });
    },

    updateDrive: function (dt) {
      this.t += dt;
      var t = this.t, ui = this.ctx.ui, A = this.ctx.audio, L = KD.AUDIO_LEVELS.dapur, D3 = 6.2, TOTAL = 21.0;
      if (t < D3) {
        // 3D: duduk di kabin, mesin menyala, kamera bergetar; pintu rolling di depan
        var sh = 0.004 + (t > 2.5 ? 0.006 : 0);
        this.escapeCam = {
          x: 30.2 + (Math.random() - 0.5) * sh, y: 19.05 + (Math.random() - 0.5) * sh, z: 0.98 + (Math.random() - 0.5) * sh,
          yaw: Math.sin(t * 0.6) * 0.05, pitch: 0, flash: 0.5, skipOwner: 'car'
        };
        ui.subtitle(t < 3.2 ? 'Kunci masih menggantung di dashboard.' : 'Mesin menyala. Pintu rolling itu... harus ditabrak.');
        ui.overlay(0, Math.max(1 - t / 0.8, 0), Math.max(0, (t - (D3 - 0.8)) / 0.8));
        if (t > 4.6 && !this.engineLoop) { this.engineLoop = true; }
        if (this.engineLoop) A.setSfx('carry_loop', L.carLoop, 0.6);
      } else {
        this.escapeCam = null;
        this.cine.style.display = 'block';
        var te = t - D3;
        if (!this.awayPlayed) { this.awayPlayed = true; A.play('carry_away', { vol: L.carAway, jitter: 0 }); }
        A.setSfx('carry_loop', te < 1.5 ? L.carLoop : 0, 2.5);
        this.drawDrive(te);
        ui.subtitle(te < 6 ? '' : te < 11 ? 'Di spion, dua sosok itu hanya berdiri di dock. Wowo mengangkat satu tangan, seolah melambai.' : '');
        ui.overlay(0, Math.max(1 - te / 0.8, (te - (TOTAL - D3 - 1.2)) / 1.2), Math.max(0, 1 - te / 0.5));
      }
      return t >= TOTAL;
    },

    drawDrive: function (te) {
      var g = this.g, CW = this.cine.width, H = 720, i;
      g.clearRect(0, 0, CW, H);
      var dawn = Math.min(1, te / 10);
      var sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, 'rgb(' + (20 + dawn * 70 | 0) + ',' + (28 + dawn * 60 | 0) + ',' + (56 + dawn * 70 | 0) + ')');
      sky.addColorStop(0.7, 'rgb(' + (110 + dawn * 120 | 0) + ',' + (80 + dawn * 70 | 0) + ',' + (90 + dawn * 10 | 0) + ')');
      sky.addColorStop(1, '#f1b26b');
      g.fillStyle = sky; g.fillRect(0, 0, CW, H);
      if (te < 6.5) {
        // mobil lewat dari kiri ke kanan; pohon dan tiang bergeser (paralaks)
        var carX = -320 + te / 6.5 * (CW + 640);
        g.fillStyle = '#0d1014';
        for (i = 0; i < 12; i++) { var tx = ((i * 190 - te * 300) % (CW + 300) + CW + 300) % (CW + 300) - 150; g.beginPath(); g.arc(tx, 470, 50 + (i % 3) * 14, 0, 7); g.fill(); g.fillRect(tx - 6, 470, 12, 100); }
        g.fillStyle = '#1b1d22'; g.fillRect(0, 560, CW, 160);
        g.fillStyle = '#3a3c42'; for (i = 0; i < 10; i++) g.fillRect(((i * 170 - te * 700) % (CW + 170) + CW + 170) % (CW + 170) - 85, 640, 90, 8);
        // Suzuki Carry dari samping (menghadap kanan)
        g.save(); g.translate(carX, 556 + Math.sin(te * 40) * 1.5);
        g.fillStyle = '#e7e9ea'; g.fillRect(-150, -92, 190, 62);                      // bak
        g.fillStyle = '#cfd3d4'; g.fillRect(-150, -92, 190, 10);
        g.fillStyle = '#e7e9ea'; g.fillRect(40, -130, 100, 100);                      // kabin
        g.fillStyle = '#223038'; g.fillRect(52, -118, 66, 46);                        // kaca
        g.fillStyle = '#2f6b4a'; g.fillRect(-150, -48, 290, 8);
        g.fillStyle = '#9aa0a2'; g.fillRect(-150, -30, 290, 10);
        [[-90, 0], [80, 0]].forEach(function (p) { g.fillStyle = '#111'; g.beginPath(); g.arc(p[0], p[1] - 14, 28, 0, 7); g.fill(); g.fillStyle = '#555'; g.beginPath(); g.arc(p[0], p[1] - 14, 12, 0, 7); g.fill(); });
        g.restore();
        g.fillStyle = 'rgba(200,190,170,0.18)';
        for (i = 0; i < 6; i++) { g.beginPath(); g.arc(carX - 190 - i * 38, 560 - i * 5, 16 + i * 8, 0, 7); g.fill(); }
      } else {
        // spion: dock di kejauhan dengan dua sosok
        var t2 = te - 6.5, cx = CW / 2, cy = 330;
        g.fillStyle = '#05060a'; g.fillRect(0, 0, CW, H);
        g.save(); g.beginPath(); g.ellipse(cx, cy, 330, 190, 0, 0, 7); g.clip();
        var grad = g.createLinearGradient(0, cy - 190, 0, cy + 190);
        grad.addColorStop(0, '#3a3f5a'); grad.addColorStop(0.6, '#d29a6a'); grad.addColorStop(1, '#2a2a33');
        g.fillStyle = grad; g.fillRect(cx - 330, cy - 190, 660, 380);
        g.fillStyle = '#16161c'; g.fillRect(cx - 330, cy + 60, 660, 130);
        g.fillStyle = '#23252c'; g.fillRect(cx - 120, cy - 40, 240, 110);              // dock
        g.fillStyle = '#0c0d11'; g.fillRect(cx - 100, cy - 20, 200, 90);
        var sc = Math.max(0.35, 1 - t2 * 0.07), spr = this.ctx.assets.sprites;
        var A1 = spr.ghost0, A2 = spr.asistenA || spr.ghost1;
        g.globalAlpha = 0.9;
        if (A1 && A1.canvas) g.drawImage(A1.canvas, cx - 70, cy + 70 - 100 * sc, 50 * sc, 100 * sc);
        if (A2 && A2.canvas) g.drawImage(A2.canvas, cx + 20, cy + 70 - 100 * sc, 50 * sc, 100 * sc);
        g.globalAlpha = 1;
        g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(cx - 330, cy - 190, 660, 380);
        g.restore();
        g.strokeStyle = '#2a2d33'; g.lineWidth = 18; g.beginPath(); g.ellipse(cx, cy, 330, 190, 0, 0, 7); g.stroke();
        g.strokeStyle = '#6a6e76'; g.lineWidth = 3; g.beginPath(); g.ellipse(cx, cy, 340, 200, 0, 0, 7); g.stroke();
        if (t2 > 4) { g.fillStyle = '#d9d2c1'; g.font = 'bold 64px "Courier New", monospace'; g.textAlign = 'center'; g.globalAlpha = Math.min(1, (t2 - 4) / 1.2); g.fillText('TAMAT', cx, 620); g.globalAlpha = 1; }
      }
    },

    // Adegan sinematik sudut pandang orang ketiga (digambar 2D)
    drawEscape: function (t) {
      var g = this.g, W = 1280, H = 720, CW = this.cine.width, rnd = KD.U.rng(31), i, x;
      var ext = CW > W ? (CW - W) / 2 + 24 : 0;   // dunia digambar lebih lebar di layar yang lebih lebar dari 16:9
      var zoom = U.smooth((t - 5.2) / 3.2);       // kamera mendekati ambang pintu
      var scale = 1.06 - Math.min(t, 5.2) * 0.012 + zoom * 1.55;
      var fx = 640, fy = 400;

      var sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#050914'); sky.addColorStop(0.65, '#17233a'); sky.addColorStop(1, '#07090a');
      g.fillStyle = sky;
      g.fillRect(0, 0, CW, H);

      g.save();
      g.translate(CW / 2, H / 2);
      g.scale(scale, scale);
      g.translate(-U.lerp(640, fx, zoom), -U.lerp(360, fy, zoom));

      g.fillStyle = '#c9d2dd';
      for (i = 0; i < Math.round(90 * (W + 2 * ext) / W); i++) g.fillRect(rnd() * (W + 2 * ext) - ext, rnd() * 260, 1.5, 1.5);
      g.beginPath(); g.arc(1070, 105, 38, 0, 7); g.fill();
      g.fillStyle = '#0b1424';
      g.beginPath(); g.arc(1086, 95, 33, 0, 7); g.fill();

      // pepohonan
      g.fillStyle = '#050807';
      for (x = -80 - ext; x < W + 80 + ext; x += 46) {
        g.beginPath(); g.arc(x, 392 + rnd() * 40, 36 + rnd() * 50, 0, 7); g.fill();
      }
      // tanah dan jalan setapak
      g.fillStyle = '#0c100d';
      g.fillRect(-200 - ext, 440, W + 400 + 2 * ext, 500);
      g.fillStyle = '#1b1c18';
      g.beginPath(); g.moveTo(600, 470); g.lineTo(680, 470); g.lineTo(1010, 760); g.lineTo(430, 760); g.fill();

      // bangunan koperasi
      g.fillStyle = '#3a1a15';
      g.beginPath(); g.moveTo(285, 275); g.lineTo(400, 180); g.lineTo(880, 180); g.lineTo(995, 275); g.fill();
      g.fillStyle = '#4b4a45';
      g.fillRect(320, 275, 640, 195);
      g.fillStyle = '#5a1b17';
      g.fillRect(320, 420, 640, 50);
      g.fillStyle = '#8f1f1a'; g.fillRect(440, 284, 400, 25);
      g.fillStyle = '#d9d5c8'; g.fillRect(440, 309, 400, 25);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = 'bold 20px Arial, sans-serif';
      g.fillStyle = '#e9e4d6'; g.fillText('KOPERASI DESA', 640, 297);
      g.fillStyle = '#8f1f1a'; g.fillText('MERAH PUTIH', 640, 322);
      [365, 465, 755, 855].forEach(function (wx, n) {
        g.fillStyle = n === 3 && Math.sin(t * 13) > 0.6 ? '#74734a' : '#0b1016';
        g.fillRect(wx, 350, 60, 55);
        g.strokeStyle = '#23231f'; g.lineWidth = 4;
        g.strokeRect(wx, 350, 60, 55);
        g.beginPath(); g.moveTo(wx + 30, 350); g.lineTo(wx + 30, 405); g.stroke();
      });
      // bendera
      g.fillStyle = '#777'; g.fillRect(262, 230, 5, 240);
      g.fillStyle = '#9d2420'; g.fillRect(267, 233, 48 + Math.sin(t * 2) * 3, 17);
      g.fillStyle = '#c9c7bd'; g.fillRect(267, 250, 48 + Math.sin(t * 2 + 1) * 3, 17);

      // 4-5. ambang pintu dengan Ghost yang diam menatap
      var flick = 0.8 + 0.2 * Math.sin(t * 9) * Math.sin(t * 3.1);
      var door = g.createLinearGradient(0, 345, 0, 470);
      door.addColorStop(0, 'rgba(150,160,105,' + flick + ')'); door.addColorStop(1, 'rgba(70,80,55,' + flick + ')');
      g.fillStyle = '#050505'; g.fillRect(594, 345, 92, 125);
      g.fillStyle = door; g.fillRect(600, 350, 80, 120);
      g.drawImage(this.ctx.assets.sprites.ghost0.canvas, 610, 355, 60, 120);
      if (zoom > 0.3) {
        g.fillStyle = 'rgba(255,60,40,' + (zoom - 0.3) + ')';
        g.fillRect(635, 375.5, 2, 2); g.fillRect(643, 375.5, 2, 2); // posisi mata pada sprite float
      }

      // 2-3. pemain berlari menjauh dari koperasi
      var run = U.clamp(t / 5.8, 0, 1);
      var px = U.lerp(648, 890, run * run * 0.7 + run * 0.3);
      var py = U.lerp(485, 760, run * run * 0.6 + run * 0.4);
      var runner = this.runnerImage();
      if (runner) drawRunnerImage(g, runner, px, py, U.lerp(0.42, 1.7, run), t * 11);
      else drawRunner(g, px, py, U.lerp(0.42, 1.7, run), t * 11);
      g.restore();

      // kabut tipis dan vinyet
      for (i = 0; i < 5; i++) {
        g.fillStyle = 'rgba(130,150,170,0.035)';
        g.beginPath(); g.ellipse((i * 337 + t * (14 + i * 4)) % (CW + 320) - 150, 520 + i * 32, 330, 40, 0, 0, 7); g.fill();
      }
      var v = g.createRadialGradient(CW / 2, 380, 200, CW / 2, 380, 780 * Math.max(1, CW / W));
      v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.85)');
      g.fillStyle = v;
      g.fillRect(0, 0, CW, H);

      // 7. teks
      var a = U.clamp((t - 7.4) / 1.2, 0, 1);
      if (a > 0) {
        g.fillStyle = 'rgba(0,0,0,' + a * 0.45 + ')';
        g.fillRect(0, 0, CW, H);
        g.fillStyle = 'rgba(232,226,210,' + a + ')';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = 'bold 84px Georgia, serif';
        g.fillText('YOU ESCAPED', CW / 2, 630);
      }
    }
  };

  // Pelari dari gambar eksternal: tubuh digelapkan sekali agar menyatu dengan adegan malam
  KD.CutsceneManager.prototype.runnerImage = function () {
    var spr = this.ctx.assets.sprites.runner;
    if (!spr) return null;
    if (!this.runnerTinted) {
      var c = document.createElement('canvas');
      c.width = spr.canvas.width; c.height = spr.canvas.height;
      var g = c.getContext('2d');
      g.drawImage(spr.canvas, 0, 0);
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = 'rgba(8,16,38,0.5)';
      g.fillRect(0, 0, c.width, c.height);
      this.runnerTinted = c;
    }
    return this.runnerTinted;
  };

  // Satu gambar pelari: gerak lari ditiru dengan loncatan dan miring sedikit mengikuti fase langkah
  function drawRunnerImage(g, img, x, y, s, phase) {
    var h = 142 * s, w = h * img.width / img.height;
    g.save();
    g.fillStyle = 'rgba(0,0,0,0.38)';
    g.beginPath(); g.ellipse(x, y + 3 * s, w * 0.4, 9 * s, 0, 0, 7); g.fill();
    g.translate(x, y - Math.abs(Math.sin(phase)) * 8 * s);
    g.rotate(Math.sin(phase) * 0.035);
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, -w / 2, -h, w, h);
    g.restore();
  }

  function drawRunner(g, x, y, s, phase) {
    g.save();
    g.translate(x, y - Math.abs(Math.sin(phase)) * 7 * s);
    g.scale(s, s);
    g.lineCap = 'round';
    function limb(color, w, x0, y0, x1, y1, x2, y2) {
      g.strokeStyle = color; g.lineWidth = w;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.lineTo(x2, y2); g.stroke();
    }
    var a = Math.sin(phase), b = Math.sin(phase + Math.PI);
    [[a, -1], [b, 1]].forEach(function (leg) {
      var lift = Math.max(0, leg[0]) * 26;
      limb('#1c2430', 13, leg[1] * 8, -58, leg[1] * 11 + leg[0] * 6, -30 - lift * 0.4, leg[1] * 11 + leg[0] * 4, -4 - lift);
    });
    [[b, -1], [a, 1]].forEach(function (arm) {
      limb('#6d221d', 9, arm[1] * 17, -102, arm[1] * 30, -80 - arm[0] * 8, arm[1] * 26, -66 - arm[0] * 26);
    });
    // badan berseragam merah dan kepala
    g.fillStyle = '#8b2b24';
    g.beginPath(); g.moveTo(-19, -108); g.lineTo(19, -108); g.lineTo(13, -56); g.lineTo(-13, -56); g.fill();
    g.fillStyle = '#b07d5c';
    g.beginPath(); g.arc(0, -122, 13, 0, 7); g.fill();
    g.fillStyle = '#14100e';
    g.beginPath(); g.arc(0, -127, 13, Math.PI * 0.85, Math.PI * 2.15); g.fill();
    // tepi cahaya bulan
    g.strokeStyle = 'rgba(170,195,230,0.5)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(19, -108); g.lineTo(13, -56); g.stroke();
    g.restore();
  }
})(window.KD = window.KD || {});
