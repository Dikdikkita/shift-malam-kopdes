/* Cutscene Manager: intro, tertangkap, dan melarikan diri. */
(function (KD) {
  'use strict';
  var U = KD.U, C = KD.CONFIG;

  var INTRO_SHOTS = [
    {
      dur: 4.2, from: { x: 7.6, y: 16.2, yaw: 2.25 }, to: { x: 7.0, y: 18.3, yaw: 1.88 },
      text: 'Koperasi Desa Merah Putih. Pukul 23.40.'
    },
    {
      dur: 4.6, from: { x: 13.3, y: 11.6, yaw: -Math.PI / 2 }, to: { x: 13.3, y: 8.4, yaw: -Math.PI / 2 },
      text: 'Toko sudah lama tutup. Semua orang sudah pulang... kecuali kamu.',
      apparition: { x: 13.3, y: 3.2, from: 2.7, to: 3.15 }
    },
    {
      dur: 5.2, from: { x: 28.9, y: 9.3, yaw: Math.PI + 0.9 }, to: { x: 28.6, y: 9.3, yaw: Math.PI },
      text: 'Pintu depan digembok lima kali. Temukan lima kunci, bawa satu per satu ke pintu keluar.'
    }
  ];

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
    stop: function () {
      this.type = null;
      this.cine.style.display = 'none';
      this.ctx.ui.overlay(0, 0, 0);
      this.ctx.ui.subtitle('');
    },

    /* ---------- INTRO ---------- */
    startIntro: function () {
      this.type = 'intro';
      this.t = 0;
      this.shot = -1;
    },

    updateIntro: function (dt) {
      this.t += dt;
      var t = this.t, i = 0;
      while (i < INTRO_SHOTS.length && t >= INTRO_SHOTS[i].dur) t -= INTRO_SHOTS[i++].dur;
      if (i >= INTRO_SHOTS.length) return true;
      var s = INTRO_SHOTS[i], k = U.smooth(t / s.dur);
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
      var s = INTRO_SHOTS[this.shot];
      if (!s || !s.apparition) return [];
      var a = s.apparition;
      if (this.shotTime < a.from || this.shotTime > a.to) return [];
      return [{ x: a.x, y: a.y, z: 0, w: 0.45, h: 0.9, img: this.ctx.assets.sprites.ghost0, glow: 0.35 }];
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
    startEscape: function (camera) {
      this.type = 'escape';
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
      return t >= ESCAPE_TOTAL;
    },

    // Adegan sinematik sudut pandang orang ketiga (digambar 2D)
    drawEscape: function (t) {
      var g = this.g, W = 1280, H = 720, rnd = KD.U.rng(31), i, x;
      var zoom = U.smooth((t - 5.2) / 3.2);       // kamera mendekati ambang pintu
      var scale = 1.06 - Math.min(t, 5.2) * 0.012 + zoom * 1.55;
      var fx = 640, fy = 400;

      var sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#050914'); sky.addColorStop(0.65, '#17233a'); sky.addColorStop(1, '#07090a');
      g.fillStyle = sky;
      g.fillRect(0, 0, W, H);

      g.save();
      g.translate(W / 2, H / 2);
      g.scale(scale, scale);
      g.translate(-U.lerp(640, fx, zoom), -U.lerp(360, fy, zoom));

      g.fillStyle = '#c9d2dd';
      for (i = 0; i < 90; i++) g.fillRect(rnd() * W, rnd() * 260, 1.5, 1.5);
      g.beginPath(); g.arc(1070, 105, 38, 0, 7); g.fill();
      g.fillStyle = '#0b1424';
      g.beginPath(); g.arc(1086, 95, 33, 0, 7); g.fill();

      // pepohonan
      g.fillStyle = '#050807';
      for (x = -80; x < W + 80; x += 46) {
        g.beginPath(); g.arc(x, 392 + rnd() * 40, 36 + rnd() * 50, 0, 7); g.fill();
      }
      // tanah dan jalan setapak
      g.fillStyle = '#0c100d';
      g.fillRect(-200, 440, W + 400, 500);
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
        g.beginPath(); g.ellipse((i * 337 + t * (14 + i * 4)) % 1600 - 150, 520 + i * 32, 330, 40, 0, 0, 7); g.fill();
      }
      var v = g.createRadialGradient(640, 380, 200, 640, 380, 780);
      v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.85)');
      g.fillStyle = v;
      g.fillRect(0, 0, W, H);

      // 7. teks
      var a = U.clamp((t - 7.4) / 1.2, 0, 1);
      if (a > 0) {
        g.fillStyle = 'rgba(0,0,0,' + a * 0.45 + ')';
        g.fillRect(0, 0, W, H);
        g.fillStyle = 'rgba(232,226,210,' + a + ')';
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = 'bold 84px Georgia, serif';
        g.fillText('YOU ESCAPED', 640, 630);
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
