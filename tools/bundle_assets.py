#!/usr/bin/env python3
"""Mengemas isi folder assets/ ke js/assets-bundle.js (data URL base64).

Diperlukan agar game tetap bisa dibuka dengan klik dua kali index.html (file://): di mode itu browser
memblokir fetch dan pembacaan piksel gambar dari berkas biasa. Bila game dijalankan lewat server lokal
(python3 -m http.server), bundel ini tidak dipakai dan berkas di assets/ dibaca langsung.

Jalankan ulang setiap kali ada berkas di assets/ yang ditambah atau diganti:
    python3 tools/bundle_assets.py
"""
import base64
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
MIME = {'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
        '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4'}


def main():
    files = {}
    for path in sorted((ROOT / 'assets').rglob('*')):
        if path.is_file() and path.suffix.lower() in MIME and 'icons' not in path.parts:  # ikon hanya dipakai manifest
            key = path.relative_to(ROOT).as_posix()
            data = base64.b64encode(path.read_bytes()).decode('ascii')
            files[key] = 'data:%s;base64,%s' % (MIME[path.suffix.lower()], data)
    out = ROOT / 'js' / 'assets-bundle.js'
    body = ',\n'.join('  %s: %s' % (json.dumps(k), json.dumps(v)) for k, v in files.items())
    out.write_text('/* Dihasilkan oleh tools/bundle_assets.py; jangan diedit. */\n'
                   '(function (KD) {\n  \'use strict\';\n  KD.BUNDLE = {\n' + body + '\n  };\n})(window.KD = window.KD || {});\n',
                   encoding='utf-8')
    print('%d berkas -> %s (%.1f MB)' % (len(files), out.relative_to(ROOT), out.stat().st_size / 1e6))


if __name__ == '__main__':
    main()
