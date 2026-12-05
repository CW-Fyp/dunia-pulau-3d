# Pulau Kristal 3D

Game 3D open-world yang dimain terus dalam pelayar dan boleh dipasang ke skrin utama phone (PWA) — tanpa APK.

Mula di kampung, beli senjata, kuasa, ubat & pakaian di **Pak Dagang**, ambil **misi harian** dari Tok Penghulu, teroka pulau low-poly, lawan slime dengan combo 3 pukulan & kuasa sihir, kumpul syiling dan **12 kristal**, kemudian kalahkan **Raja Slime**.

Visual: cahaya bloom, rumput & pokok bergoyang, kunang-kunang waktu malam, tanglung kampung, air beralun, bayang masa nyata.

## Main
- **Phone:** joystick kiri = jalan, leret kanan = kamera, cubit = zum, butang serang (tekan berturut = combo), lompat, pecut, kuasa (selepas dibeli), ubat.
- **PC:** WASD, seret tetikus = kamera, roda = zum, klik/J serang, Space lompat, Shift pecut, 1-2-3 kuasa, Q/R ubat, E bercakap, Esc jeda.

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
