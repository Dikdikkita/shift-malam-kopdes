/* Efek layar: POV dalam lemari, POV kolong kasur, dan grain. */
(function (KD) {
  'use strict';
  var H = 540;   // tinggi tetap; lebar mengikuti rasio layar (960 di 16:9)

  function make(W) {
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    return c;
  }

  function wardrobeView(W) {
    var c = make(W), g = c.getContext('2d'), rnd = KD.U.rng(5);
    g.fillStyle = '#0b0604';
    g.fillRect(0, 0, W, H);
    for (var i = 0, n = Math.round(260 * W / 960); i < n; i++) {
      g.fillStyle = 'rgba(120,80,45,' + (rnd() * 0.07) + ')';
      g.fillRect(rnd() * W, 0, 1 + rnd() * 2, H);
    }
    // celah antara dua daun pintu
    g.clearRect(W / 2 - 70, 30, 140, H - 60);
    // kisi ventilasi di kedua daun pintu
    [W / 2 - 330, W / 2 + 90].forEach(function (x) {   // 150 dan 570 di lebar 960
      for (var s = 0; s < 7; s++) {
        var y = 120 + s * 42;
        g.clearRect(x, y, 240, 17);
        g.fillStyle = 'rgba(150,105,60,0.55)';
        g.fillRect(x, y + 17, 240, 3);
      }
    });
    // tepi kayu pada celah
    g.fillStyle = '#2a190d';
    g.fillRect(W / 2 - 80, 0, 10, H);
    g.fillRect(W / 2 + 70, 0, 10, H);
    g.fillStyle = 'rgba(190,150,90,0.35)';
    g.fillRect(W / 2 - 71, 0, 2, H);
    g.fillRect(W / 2 + 69, 0, 2, H);
    var gr = g.createRadialGradient(W / 2, H / 2, 80, W / 2, H / 2, 520);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.75)');
    g.fillStyle = gr;
    g.fillRect(0, 0, W, H);
    return c;
  }

  function bedView(W) {
    var c = make(W), g = c.getContext('2d'), rnd = KD.U.rng(11);
    // rangka bawah kasur di bagian atas pandangan
    var top = g.createLinearGradient(0, 0, 0, 150);
    top.addColorStop(0, 'rgba(8,5,3,0.97)'); top.addColorStop(1, 'rgba(8,5,3,0)');
    g.fillStyle = top;
    g.fillRect(0, 0, W, 150);
    // sprei menjuntai
    g.fillStyle = '#23262a';
    g.beginPath();
    g.moveTo(0, 0); g.lineTo(W, 0); g.lineTo(W, 150);
    for (var x = W; x >= 0; x -= 40) g.quadraticCurveTo(x - 10, 30 + rnd() * 55, x - 40, 42 + rnd() * 30 + (x < 160 || x > W - 120 ? 80 : 0));
    g.lineTo(0, 0);
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 6;
    for (x = 30; x < W; x += 75) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + rnd() * 20 - 10, 45 + rnd() * 20); g.stroke(); }
    // kaki ranjang di kiri dan kanan
    g.fillStyle = '#150d07';
    g.fillRect(34, 0, 46, H); g.fillRect(W - 80, 0, 46, H);
    g.fillStyle = 'rgba(160,120,70,0.18)';
    g.fillRect(72, 0, 5, H); g.fillRect(W - 80, 0, 5, H);
    var side = g.createRadialGradient(W / 2, H * 0.62, 170, W / 2, H * 0.62, 560);
    side.addColorStop(0, 'rgba(0,0,0,0)'); side.addColorStop(1, 'rgba(0,0,0,0.9)');
    g.fillStyle = side;
    g.fillRect(0, 0, W, H);
    return c;
  }

  // Kolong meja: papan dan kaki meja digambar renderer 3D (bisa dilihat 360 derajat), jadi overlay hanya vinyet gelap
  // dan lantai yang meredup; tidak ada elemen statis yang akan ikut tampak diam saat pemain menoleh.
  function tableView(W) {
    var c = make(W), g = c.getContext('2d');
    g.clearRect(0, 0, W, H);
    var v = g.createRadialGradient(W / 2, H / 2, H * 0.30, W / 2, H / 2, W * 0.62);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,0.72)');
    g.fillStyle = v; g.fillRect(0, 0, W, H);
    var floor = g.createLinearGradient(0, H - 100, 0, H);
    floor.addColorStop(0, 'rgba(5,6,7,0)'); floor.addColorStop(1, 'rgba(5,6,7,0.55)');
    g.fillStyle = floor; g.fillRect(0, H - 100, W, 100);
    return c;
  }

  KD.Overlays = function (hideCanvas, grainElement) {
    this.canvas = hideCanvas;
    this.g = hideCanvas.getContext('2d');
    this.current = null;
    this.setAspect(16 / 9);

    // tekstur grain dibuat sekali lalu digeser lewat animasi CSS
    var n = document.createElement('canvas');
    n.width = n.height = 160;
    var ng = n.getContext('2d'), img = ng.createImageData(160, 160);
    for (var i = 0; i < img.data.length; i += 4) {
      var v = Math.random() * 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ng.putImageData(img, 0, 0);
    grainElement.style.backgroundImage = 'url(' + n.toDataURL() + ')';
    this.grain = grainElement;
  };

  KD.Overlays.prototype = {
    // Dibuat ulang saat rasio layar berubah, agar memenuhi layar tanpa diregangkan
    setAspect: function (aspect) {
      var W = Math.round(H * aspect);
      if (W === this.width) return;
      this.width = W;
      this.canvas.width = W; this.canvas.height = H;
      this.views = { lemari: wardrobeView(W), kasur: bedView(W), meja: tableView(W) };
      this.draw();
    },
    draw: function () {
      this.g.clearRect(0, 0, this.width, H);
      if (this.current) this.g.drawImage(this.views[this.current], 0, 0);
      this.canvas.style.display = this.current ? 'block' : 'none';
    },
    setHiding: function (type) {
      if (type === this.current) return;
      this.current = type;
      this.draw();
    },
    setGrain: function (on) { this.grain.style.display = on ? 'block' : 'none'; }
  };
})(window.KD = window.KD || {});
