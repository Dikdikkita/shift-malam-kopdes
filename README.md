# SHIFT MALAM KOPDES

Game horor survival first-person (raycasting) untuk browser desktop. Kamu karyawan Koperasi Desa
Merah Putih yang tertinggal setelah toko tutup. Pintu depan digembok lima kali, dan kamu tidak sendirian.

## Instalasi & menjalankan

Tidak ada dependensi atau build. Gambar dan audio ada di folder `assets/`.

1. Ekstrak folder `shift-malam-kopdes`.
2. Klik dua kali `index.html` (Chrome atau Edge disarankan).

Dengan klik dua kali, aset dibaca dari `js/assets-bundle.js` (browser memblokir pembacaan berkas biasa dari
`file://`). Bundel itu sudah disertakan; **jalankan ulang bila ada berkas di `assets/` yang diganti atau ditambah**:

```bash
python3 tools/bundle_assets.py
```

Atau lewat server lokal (berkas `assets/` dibaca langsung, bundel tidak dipakai):

```bash
cd shift-malam-kopdes
python3 -m http.server 8000
# buka http://localhost:8000
```

Gunakan headphone. Browser baru menyalakan suara setelah klik atau tombol pertama.

## Cara bermain

1. Cari 5 kunci. Posisinya diacak setiap permainan, paling banyak satu per area.
2. Kamu hanya bisa membawa **satu** item. Bawa kunci ke pintu keluar di **Area Kasir**, lalu tekan `E`
   untuk memasangnya pada satu gembok. Angka `KUNCI 0/5` menghitung gembok yang sudah terbuka.
3. Setelah 5/5, tekan `E` untuk membuka pintu, lalu `E` lagi (atau berjalan maju) untuk keluar.

### Menghadapi Ghost

- Ghost hanya mengejar bila kamu berada dalam jarak, di depan pandangannya, dan tidak terhalang.
- Tembok, pintu tertutup, rak, dan lemari menghalangi pandangannya. Meja rendah tidak.
- Bersembunyilah di lemari atau kolong kasur. Ia akan memeriksa tempat terakhir ia melihatmu selama 3–5 detik.
- Barang yang jatuh berbunyi. Lempar kaleng atau botol untuk memancingnya ke tempat lain.
- Bersentuhan dengannya berarti tertangkap, dari arah mana pun.

## Kontrol

| Tombol | Aksi |
|---|---|
| `W` `A` `S` `D` | Bergerak |
| Mouse | Melihat (klik layar untuk mengunci pointer) |
| `Shift` | Sprint (memakai stamina) |
| `E` | Interaksi: pintu, sembunyi/keluar, gembok pintu keluar |
| `F` | Ambil item |
| `G` | Jatuhkan item |
| `Q` | Lempar item ke arah pandangan |
| `Esc` / `P` | Jeda |
| `Spasi` / `Enter` / `E` | Lewati intro |

Bila browser menolak pointer lock, tahan tombol mouse dan geser untuk melihat.

## Pengaturan

Master Volume, Ambient Volume, Mouse Sensitivity, Graphics Quality (Low 384×216 tanpa grain,
Medium 512×288, High 720×405), dan Fullscreen. Tersimpan di browser, kecuali Fullscreen.

`EXIT` hanya bisa menutup tab bila browser mengizinkan. Selain itu muncul petunjuk untuk menutupnya sendiri.

## Bermain di ponsel

Game mendeteksi layar sentuh otomatis (tambahkan `?touch=1` ke URL untuk memaksa, `?touch=0` untuk mematikan).
Di ponsel, game harus disajikan lewat server (hosting statis, atau `python3 -m http.server` lalu buka alamat IP
komputer dari ponsel); klik dua kali `index.html` hanya cocok untuk desktop.

| Kontrol | Fungsi |
|---|---|
| Joystick melayang (sentuh bagian kiri layar) | Bergerak; kecepatan tetap, joystick hanya menentukan arah |
| Tombol **LARI** (muncul di atas joystick) | Seperti PUBG: geser jari ke tombol itu, lari bertahan sampai joystick dilepas |
| Geser di bagian kanan layar | Melihat sekeliling (halus, usapan cepat sedikit lebih jauh) |
| **AKSI** | Pintu, sembunyi, gembok, keluar dari persembunyian (menyala saat ada yang bisa diinteraksi) |
| **AMBIL** | Muncul saat dekat item |
| **JATUH** / **LEMPAR** | Muncul saat membawa item |
| **II** | Jeda |

Penyesuaian untuk ponsel: layar penuh dan kunci landscape dicoba saat NEW GAME (iPhone tidak mendukung layar
penuh di Safari; pakai *Tambah ke Layar Utama* agar tampil tanpa bilah browser), game dijeda dan muncul petunjuk bila
perangkat diputar ke potret, grafis awal diset **Low**, color grading (contrast dan saturasi) dihitung di renderer, bukan filter CSS yang berat bagi GPU ponsel, render dibatasi ~60 fps di layar 120 Hz, dan sample rate audio diturunkan ke 24 kHz agar musik hasil dekode
memakai memori setengahnya. Bila game terasa berat, tetap pakai Low.

## Struktur folder

```
shift-malam-kopdes/
├── index.html
├── assets/         images/{ghost,player}, audio/{music,ambient,ghost,player}
├── tools/          bundle_assets.py
├── manifest.webmanifest   (layar penuh landscape saat ditambahkan ke layar utama)
├── css/            style.css, effects.css, touch.css
├── js/
│   ├── core/       config, utils, platform, assetLoader, stateManager, inputManager, engine
│   ├── world/      mapData, mapManager, navigation
│   ├── render/     textures, raycaster, overlays
│   ├── entities/   player, ghost
│   ├── systems/    itemManager, inventory, hiding
│   ├── audio/      audioManager
│   ├── ui/         uiManager, settings, touchControls
│   ├── cutscene/   cutsceneManager
│   ├── game.js     perangkai semua sistem
│   └── main.js     titik masuk
├── docs/ARCHITECTURE.md
└── tests/          logic.test.js, e2e.py, balance.sim.js
```

Tekstur dinding dan efek tetap prosedural. Sprite Ghost, gambar pelari, musik, dan sebagian efek suara
memakai berkas di `assets/`. **Setiap aset eksternal punya cadangan prosedural**: berkas yang hilang atau gagal
dimuat tidak merusak game, suara atau gambar sintetis lama yang dipakai.

## Aset eksternal

Semua berkas yang dikenali didaftar di `KD.ASSET_MANIFEST` (`js/core/assetLoader.js`).

| Aset | Berkas | Menggantikan |
|---|---|---|
| Ghost melayang (2 bingkai) | `images/ghost/ghost_float_a/b.png` (256×512) | sprite `ghost0/1` |
| Ghost mengejar dan menerjang | `images/ghost/ghost_chase.png` (256×512) | sprite `ghostFace` |
| Pelari di cutscene kabur | `images/player/player_run.png` | `drawRunner` (vektor) |
| Musik menu, gameplay, pengejaran | `audio/music/bgm_*.ogg` | tidak ada sebelumnya (denyut sintetis saat chase dimatikan bila `bgm_chase` ada) |
| Ambience: ruang, angin, lampu, malam | `audio/ambient/amb_*_loop.ogg` | drone, angin, dengung lampu, jangkrik sintetis |
| Suara Ghost: acak, deteksi, loop kejar jauh/dekat, tertangkap | `audio/ghost/*` | stinger dan jumpscare sintetis; suara acak baru |
| Langkah jalan/lari, napas lelah/sembunyi | `audio/player/*` | langkah dan napas sintetis |

Menambah variasi suara: letakkan `nama_09.ogg` di folder yang sama, naikkan jumlahnya di manifest, lalu jalankan
`python3 tools/bundle_assets.py`. Level campuran diatur di `KD.AUDIO_LEVELS` (`js/audio/audioManager.js`).
Setiap berkas dinormalisasi otomatis saat dimuat, jadi level asli berkas tidak perlu disamakan.

Yang masih sintetis: pintu, gembok, benturan item, detak jantung, langkah Ghost, UI, kemenangan, derit dan kehadiran Ghost.

## Pengujian (opsional, untuk pengembang)

```bash
node --test tests/logic.test.js   # logika: collision, AI, hiding, item, state (Node 18+)
node --test tests/assets.test.js  # semua berkas di manifest ada dan bundel sinkron
node --test tests/touch.test.js   # input virtual, gerak analog joystick, teks tombol sentuh
node tests/balance.sim.js         # simulasi bot untuk mengukur tingkat kesulitan
python3 tests/e2e.py              # uji di Chromium (perlu Playwright), beberapa menit
```

## Menyetel kesulitan

Ubah `js/core/config.js`: `GHOST.chaseSpeed`, `viewRange`, `fov`, `reaction`, `startDelay`,
atau `PLAYER.drain` / `regen`.
