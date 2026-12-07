/* Efek layar: POV dalam lemari, POV kolong kasur, dan grain. */
(function (KD) {
  'use strict';
  var W = 960, H = 540;

  function make() {
    var c = document.createElement('canvas');
    c.width = W; c.height = H;
    return c;
  }

  function wardrobeView() {
    var c = make(), g = c.getContext('2d'), rnd = KD.U.rng(5);
    g.fillStyle = '#0b0604';
    g.fillRect(0, 0, W, H);
    for (var i = 0; i < 260; i++) {
      g.fillStyle = 'rgba(120,80,45,' + (rnd() * 0.07) + ')';
      g.fillRect(rnd() * W, 0, 1 + rnd() * 2, H);
    }
    // celah antara dua daun pintu
    g.clearRect(W / 2 - 70, 30, 140, H - 60);
    // kisi ventilasi di kedua daun pintu
    [150, W - 390].forEach(function (x) {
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

  function bedView() {
    var c = make(), g = c.getContext('2d'), rnd = KD.U.rng(11);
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

  KD.Overlays = function (hideCanvas, grainElement) {
    this.canvas = hideCanvas;
    hideCanvas.width = W; hideCanvas.height = H;
    this.g = hideCanvas.getContext('2d');
    this.views = { lemari: wardrobeView(), kasur: bedView() };
    this.current = null;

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
    setHiding: function (type) {
      if (type === this.current) return;
      this.current = type;
      this.g.clearRect(0, 0, W, H);
      if (type) this.g.drawImage(this.views[type], 0, 0);
      this.canvas.style.display = type ? 'block' : 'none';
    },
    setGrain: function (on) { this.grain.style.display = on ? 'block' : 'none'; }
  };
})(window.KD = window.KD || {});
