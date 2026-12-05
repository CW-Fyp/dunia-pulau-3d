# CLAUDE.md — Pulau Kristal 3D (dunia-pulau-3d)

## Ringkasan sistem
Game 3D open-world dalam pelayar, dibina sebagai **PWA** (boleh "Add to Home Screen" dari Chrome/Safari, main offline lepas dipasang, tanpa APK).
Teknologi: HTML + CSS + JavaScript ES module + **Three.js r160** (disimpan dalam `vendor/`, tiada CDN, tiada build step, tiada npm).

Gameplay: hero bersenjata pedang meneroka pulau prosedural → kumpul 12 kristal (ada pancaran cahaya + titik di peta mini) → Raja Slime muncul → kalahkan untuk menang. Slime hijau/biru/ungu merayau & mengejar. XP, level, HP regen, simpanan automatik (localStorage).

## Struktur fail
```
index.html            Kanvas + HUD + skrin menu/jeda/kalah-menang + kawalan sentuh
style.css             Semua UI (responsif landskap/potret, safe-area iPhone)
manifest.webmanifest  PWA: nama, ikon, fullscreen, landskap
sw.js                 Service worker (network-first, cache sebagai sandaran offline)
js/main.js            Renderer, kamera orang-ketiga, input (joystick, butang, WASD, tetikus), aliran game, tempur, kutip, HUD, peta mini, simpanan, auto-turun grafik
js/world.js           Noise/fbm, terrain low-poly (grid 140, warna per-segitiga), air shader, langit + bintang, kitaran siang-malam, pokok/batu/rumput/bunga (InstancedMesh), awan, kristal, peta mini statik, helper ground()/landPoint()
js/entities.js        Player (model hero dari kotak, animasi jalan/serang/pecut/renang), Slime (+ boss: lompat hentak, panggil anak slime), Particles (satu InstancedMesh)
js/audio.js           Bunyi disintesis WebAudio (tiada fail audio)
vendor/three.module.min.js  Three.js r160 (diambil dari github.com/mrdoob/three.js tag r160)
icons/                Ikon PWA 192/512/maskable (dijana dari SVG dengan sharp)
```

## Keputusan penting
- Tiada build tool: buka terus `index.html` melalui mana-mana pelayan statik (cPanel, GitHub Pages, Netlify, `python3 -m http.server`). **Tidak boleh dibuka sebagai `file://`** (ES module perlukan http/https).
- Three.js dibundel dalam repo supaya PWA boleh offline dan tak bergantung CDN.
- Ketinggian tanah dikira dari grid yang sama dengan mesh (`ground()` interpolasi segitiga) supaya kaki watak tepat atas tanah.
- Grafik: "Tinggi" (bayang 1024/2048, pixel ratio ≤1.5 phone) & "Rendah" (tiada bayang, rumput 35%). Auto tukar ke Rendah jika FPS < 24 selama 5 saat.
- Simpanan: `localStorage['pulauKristal.v1']` = {lvl, xp, crystals[id], bossDone}; tetapan di `pulauKristal.set`.
- Seed dunia tetap (1337) → pulau sama setiap kali; kedudukan kristal tetap (seed 4242).
- `window.__game` didedahkan untuk ujian automatik (Playwright).

## Apa yang dah dibuat (2026-12-05)
- Versi pertama penuh: dunia, hero, 3 jenis slime, boss, 12 kristal, siang-malam (5 min/kitaran), obor malam, HUD, peta mini, menu/jeda/kalah/menang, bunyi, PWA.
- Diuji dalam Chrome headless (viewport phone 844×390 & 390×844): tiada ralat konsol; aliran tempur → kutip → boss → menang → mati → bangkit → jeda → simpan disahkan.
- Pembetulan semasa ujian: `G.world` tidak diset (slime crash) — dibetulkan; batu terlalu gelap, hero gelap waktu malam, label misi bertindih peta mini (potret), kamera terlalu tunduk — dibetulkan.

## Isu tertunggak / idea
- Kamera boleh terlindung daun pokok besar (tiada collision kamera dengan pokok).
- Tiada pinch-zoom kamera pada phone (desktop guna roda tetikus).
- Service worker tidak aktif dalam pratonton artifact Claude (iframe sandbox) — hanya bila di-host sendiri.
- Untuk "Install app" sebenar perlu host HTTPS sendiri (GitHub Pages / cPanel).
