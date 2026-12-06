# Pulau Kristal 3D

Game 3D open-world yang dimain terus dalam pelayar dan boleh dipasang ke skrin utama phone (PWA) — tanpa APK.

Mula di kampung, beli senjata, kuasa, ubat & pakaian di **Pak Dagang**, ambil **misi harian** dari Tok Penghulu, teroka pulau low-poly, lawan slime dengan combo 3 pukulan & kuasa sihir, kumpul syiling dan **12 kristal**, kemudian kalahkan **Raja Slime**.

**Baharu v4 — Kepulauan Kristal:** naik **bot** dari jeti dan belayar ke **Pulau Pasir Emas** (piramid, kala jengking), **Pulau Sakura** (pagoda, hantu kabus) dan **Pulau Gunung Berapi** (lahar, golem magma). Ikut **cerita utama** ★, kalahkan **5 boss kawasan** untuk senjata khas, bantu NPC dalam **misi sampingan**, tuntut **pencapaian** & **hadiah log masuk harian**, **memancing** di jeti, cuba **Batu Cabaran** (3 gelombang), pertahankan kampung waktu **serangan malam**, tunggang **kuda/harimau**, **tempa** senjata hingga +5. Cuaca hujan & ribut, rusa, burung & penduduk kampung. Kongsi gambar kemenangan.

Teroka juga **Gua Kelawar** (gelap, cendawan bercahaya, kelawar) dan **Gunung Salji** (salji turun, Golem Ais), dan cari **peti harta** tersorok (diisi semula setiap hari).

Bunyi: muzik latar ikut kawasan (menu, siang, malam, gua, salji, boss) — semua disintesis, tiada fail audio. Tetapan: bunyi & muzik berasingan, butang skrin AUTO/ON/OFF, kekunci papan kekunci boleh ditukar.

Visual: cahaya bloom, pokok jadi lutsinar bila menghalang kamera, rumput & pokok bergoyang, kunang-kunang waktu malam, tanglung kampung, air beralun, bayang masa nyata.

## Main
- **Phone:** joystick kiri = jalan, leret kanan = kamera, cubit = zum, butang serang (tekan berturut = combo), lompat, pecut, kuasa (selepas dibeli), ubat, 🐎 tunggang, 📜 jurnal, 🗺️ peta. Butang kuning = bercakap / buka peti / naik-turun bot / memancing.
- **PC:** WASD, seret tetikus = kamera, roda = zum, klik/J serang, Space lompat, Shift pecut, 1-2-3 kuasa, Q/R ubat, E bercakap/buka peti/naik bot, M tunggang, U jurnal, N peta, Esc jeda. Semua kekunci boleh ditukar di Tetapan → Kekunci.

## Jalankan
Mana-mana pelayan statik (perlu http/https, bukan `file://`):
```bash
python3 -m http.server 8080
# buka http://localhost:8080
```

## Pasang ke skrin utama
1. Host di HTTPS (contoh GitHub Pages: Settings → Pages → Branch `main` / root).
2. Android Chrome: menu ⋮ → *Install app / Add to Home screen*.
3. iPhone Safari: Share → *Add to Home Screen*.

Dibina dengan [Three.js](https://threejs.org) r160 (dibundel dalam `vendor/`).
