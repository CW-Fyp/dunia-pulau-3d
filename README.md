# Pulau Kristal 3D

Game 3D open-world yang dimain terus dalam pelayar dan boleh dipasang ke skrin utama phone (PWA) — tanpa APK.

Teroka pulau low-poly, kumpul **12 kristal**, lawan slime, naik level, dan kalahkan **Raja Slime**. Ada kitaran siang-malam, air beralun, bayang masa nyata, peta mini, bunyi, dan simpanan automatik.

## Main
- **Phone:** joystick kiri = jalan, leret sebelah kanan = pusing kamera, ⚔ serang, ⤒ lompat, » pecut.
- **PC:** WASD jalan, seret tetikus = kamera, klik/J serang, Space lompat, Shift pecut, Esc jeda.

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
