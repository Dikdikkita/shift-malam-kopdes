/* Memastikan semua berkas yang dirujuk manifest aset ada, dan bundel (bila ada) sinkron. */
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

global.window = global;
const root = path.join(__dirname, '..');
require(path.join(root, 'js', 'core', 'assetLoader.js'));
const KD = global.KD;

function allPaths() {
  const list = [];
  const M = KD.ASSET_MANIFEST;
  Object.values(M.images).forEach((p) => list.push(p));
  Object.values(M.audio).forEach((v) => (Array.isArray(v) ? v : [v]).forEach((p) => list.push(p)));
  return list;
}

test('semua berkas di manifest ada di folder assets', () => {
  const missing = allPaths().filter((p) => !fs.existsSync(path.join(root, p)));
  assert.deepStrictEqual(missing, []);
});

test('bundel file:// memuat semua berkas manifest', () => {
  const file = path.join(root, 'js', 'assets-bundle.js');
  if (!fs.existsSync(file)) return;
  require(file);
  const missing = allPaths().filter((p) => !KD.BUNDLE[p]);
  assert.deepStrictEqual(missing, [], 'jalankan: python3 tools/bundle_assets.py');
});
