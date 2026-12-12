# Arsitektur

Script klasik (bukan ES module) dengan satu namespace `KD`, agar game bisa dibuka langsung dari
`file://`. Urutan pemuatan ada di `index.html`.

## Modul

| Modul | Berkas | Tanggung jawab |
|---|---|---|
| Game Engine | `core/engine.js` | Loop `requestAnimationFrame`, delta time (maks. 0,05 dtk) |
| Game State Manager | `core/stateManager.js` | 10 state dan tabel transisi yang sah |
| Input Manager | `core/inputManager.js` | Keyboard, mouse, Pointer Lock |
| Map Manager | `world/mapManager.js` | Grid, pintu, collision, line of sight, lightmap |
| Navigation & Pathfinding | `world/navigation.js` | Nav-grid 2 node per petak, A*, penghalusan jalur |
| Raycasting Renderer | `render/raycaster.js` | DDA, floor casting, kotak furnitur, sprite, kabut |
| Player Controller | `entities/player.js` | Gerak, stamina, camera bob, langkah |
| Ghost AI (nama di game: Wowo) | `entities/ghost.js` | Patrol, deteksi, chase, pencarian |
| Item Manager | `systems/itemManager.js` | Spawn acak, fisika lempar, pencarian item |
| Inventory System | `systems/inventory.js` | Satu slot: take, drop, throw, consume |
| Hiding System | `systems/hiding.js` | Masuk/keluar, kamera POV |
| Levels | `world/levels.js`, `Game.loadLevel` | Registry level (peta, objektif, musuh, teks, audio, grup aset); `KD.MAP_DATA` tetap alias Kopdes |
| Tray Objective | `systems/trayObjective.js` | Objektif Dapur MBG: mesin cuci, ompreng, mobil |
| Assistant | `entities/assistant.js` | Teddy, musuh kedua (turunan Ghost): grab, stun, tidak membunuh |
| Encounter | `systems/encounter.js` | Dialog saat Wowo (Ghost) dan Teddy (Asisten) berpapasan |
| Layout | `core/config.js` (`KD.viewSize`), `Game.fitView` | Panggung memenuhi layar; kanvas render, overlay, dan sinematik disesuaikan dengan rasio (jumlah piksel tetap, FOV vertikal tetap) |
| Asset Loader | `core/assetLoader.js` | Memuat gambar/audio eksternal (manifest), lewat fetch atau `assets-bundle.js` di `file://`; berkas gagal dilewati |
| Audio Manager | `audio/audioManager.js` | Berkas audio (dekode, normalisasi, loop, crossfade, klip variasi) dengan sintesis Web Audio sebagai cadangan per suara |
| UI Manager | `ui/uiManager.js` | Menu, HUD, pesan, settings |
| Touch Controls | `ui/touchControls.js` | Joystick, geser lihat, tombol layar; hanya mengisi InputManager (tombol virtual, sumbu analog, gerak lihat) |
| Cutscene Manager | `cutscene/cutsceneManager.js` | Intro, tertangkap, melarikan diri |

`game.js` merangkai modul. Komunikasi satu arah (suara, bunyi lemparan, perubahan state) lewat event bus.

## State

Nama di kode (`Ghost`, `Assistant`/`asisten`, aset `ghost_*`, `asisten_*`) tetap; nama yang tampil di game adalah **Wowo** dan **Teddy**.

```
MAIN_MENU → INTRO → PLAYING ⇄ CHASE
                    PLAYING/CHASE ⇄ HIDING   (HIDING → GRABBED: dicengkeram tepat saat keluar)
                    PLAYING/CHASE → CAUGHT → GAME_OVER → PLAYING (retry) | MAIN_MENU
                    PLAYING/CHASE → ESCAPE_CUTSCENE → VICTORY → MAIN_MENU
INTRO/PLAYING/CHASE/HIDING ⇄ PAUSED → MAIN_MENU
```

Pemain hanya diproses pada `PLAYING`, `CHASE`, `HIDING`. Ghost (Wowo), item, dan pintu tidak diperbarui
saat `PAUSED`.

## Ghost AI

```
PATROL ──terlihat 0,35 dtk──▶ CHASE ──hilang 0,4 dtk / pemain sembunyi──▶ SEARCH_MOVE
   ▲                            ▲                                             │ tiba
   └────── 3–5 dtk ────── SEARCH_LOOK ◀───────────────────────────────────────┘
```

Deteksi: jarak ≤ 8, FOV 110°, line of sight (tembok, pintu tertutup, objek setinggi ≥ 0,62).
Posisi pemain hanya disimpan selama terlihat (`lastSeen`). Bunyi barang jatuh memicu `SEARCH_MOVE`.

## Renderer

Dunia berupa grid 32×24. Dinding dan pintu geser digambar per kolom dengan DDA. Furnitur berupa
kotak sejajar sumbu dengan sisi, permukaan atas, dan bawah, memakai depth buffer per piksel; karena
itu kolong kasur benar-benar bisa dilihat dari bawah. Cahaya lampu dipanggang ke lightmap dengan
empat saluran kedip, ditambah senter redup dan kabut jarak. Adegan kabur adalah ilustrasi 2D
terpisah (bukan raycasting) agar bisa memakai sudut pandang orang ketiga.

## Menambah konten

- Furnitur, lampu, titik spawn, waypoint, dekorasi: `world/mapData.js`.
- Setelah mengubah map, jalankan `node --test tests/logic.test.js` untuk memastikan semua titik
  masih terjangkau.
