/* Titik masuk aplikasi. */
(function (KD) {
  'use strict';

  function boot(loaded) {
    var game = new KD.Game({
      view: document.getElementById('view'),
      hideView: document.getElementById('hide-view'),
      cine: document.getElementById('cine'),
      grain: document.getElementById('grain'),
      images: loaded.images,
      audio: loaded.audio
    });
    var engine = new KD.Engine(
      function (dt) { game.update(dt); },
      function () { game.render(); }
    );
    engine.start();
    KD.game = game; // dipakai untuk debugging dan pengujian otomatis
    KD.engine = engine;
    KD.loaded = loaded;
    document.getElementById('loading').remove();
  }

  window.addEventListener('load', function () {
    var label = document.getElementById('loading');
    var empty = { images: {}, audio: {}, missing: [] };
    KD.loadAssets(function (done, total) {
      label.textContent = 'Membuka koperasi… ' + Math.round(done / total * 100) + '%';
    }).catch(function () { return empty; }).then(function (loaded) {
      // beri satu frame agar layar memuat sempat tampil
      requestAnimationFrame(function () { setTimeout(function () { boot(loaded); }, 0); });
    });
  });
})(window.KD = window.KD || {});
