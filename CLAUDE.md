# CLAUDE.md — Pulau Kristal 3D (dunia-pulau-3d)

## Ringkasan sistem
Game 3D open-world dalam pelayar, dibina sebagai **PWA** (boleh "Add to Home Screen" dari Chrome/Safari, main offline lepas dipasang, tanpa APK).
Teknologi: HTML + CSS + JavaScript ES module + **Three.js r160** (+ addon post-processing untuk bloom), semua dalam `vendor/`. Tiada CDN, tiada build step, tiada npm. `three` dipetakan melalui `<script type="importmap">` dalam `index.html`.

Gameplay: hero bermula di **kampung** (selamat, slime tak masuk) → beli barang di Pak Dagang, ambil misi harian dari Tok Penghulu → teroka pulau, lawan slime (combo 3 pukulan + kuasa), kutip syiling → kumpul 12 kristal → Raja Slime muncul → kalahkan untuk menang.

## Struktur fail
```
index.html            Kanvas + HUD (HP/mana/XP, syiling, penjejak misi, peta mini) + kawalan sentuh + kedai + dialog Tok Penghulu + menu/jeda/kalah-menang
style.css             Semua UI (responsif landskap/potret, safe-area iPhone)
manifest.webmanifest  PWA: nama, ikon, fullscreen, landskap
sw.js                 Service worker (network-first, cache v2 sebagai sandaran offline) — kemas kini senarai FILES bila tambah fail
js/main.js            Renderer + bloom (EffectComposer), kamera orang-ketiga (licin, auto ke belakang, elak pokok, cubit-zum), input, aliran game, tempur (event dari Player), kuasa/ubat, kedai, misi harian, HUD, peta mini, simpanan
js/world.js           Noise/fbm, terrain low-poly (diratakan di kampung), kampung (4 rumah bertiang, gerai, perigi, tanglung, pagar, laluan batu), air shader, langit + bintang, siang-malam, pokok/rumput/bunga bergoyang (onBeforeCompile), kunang-kunang/debu cahaya, kristal, peta mini statik
js/entities.js        Player (model bersendi lutut/siku, pecutan licin, condong, combo 3 pukulan, jejak pedang reben, pecut, lompat, renang, putaran, lontar, perisai, jubah melengkung), Slime/boss, Coins (melantun + magnet), Fireballs, NPC (tag nama, tanda "!"), Particles
js/items.js           Data: WEAPONS, SKILLS, POTIONS, OUTFITS, QUEST_POOL, COIN_DROP, START_COINS
js/audio.js           Bunyi disintesis WebAudio (tiada fail audio)
vendor/three.module.min.js           Three.js r160 (github.com/mrdoob/three.js tag r160)
vendor/addons/postprocessing|shaders Fail addon r160 untuk bloom (EffectComposer, RenderPass, UnrealBloomPass, OutputPass + bergantung)
icons/                Ikon PWA 192/512/maskable
```

## Keputusan penting
- Tiada build tool. Perlu http/https (bukan `file://`). Importmap perlu Safari 16.4+ / Chrome 89+.
- Grafik "Tinggi" = bloom + bayang (1024 phone / 2048 PC) + rumput penuh; "Rendah" = tiada bloom/bayang, rumput 35%. Auto tukar ke Rendah jika FPS < 24 selama 5 saat (`G.noAuto` untuk ujian).
- Simpanan `localStorage['pulauKristal.v2']` = {lvl, xp, crystals[], bossDone, coins, weapons[], weapon, skills[], potions{hp,mp}, outfits[], outfit, daily{date, ids[], prog{}, claimed[]}}. Simpanan v1 dimigrasi automatik. Disimpan setiap 3 s jika berubah + pada peristiwa penting.
- Misi harian: 3 misi dipilih ikut tarikh tempatan (seed dari tarikh), ganjaran dituntut di Tok Penghulu.
- Ekonomi: syiling mula 50; jatuhan hijau 4-7, biru 8-13, ungu 15-22, boss 300. Kerosakan = senjata.dmg × (1 + 0.15 × (lvl-1)); kritikal 12% ×2.
- Slime tidak boleh masuk kampung; tidak mengejar bila pemain dalam kampung.
- Kampung di hujung selatan (VILLAGE dikira dari rawHeight), pemain mula di VILLAGE.z + 6.
- `window.__game` didedahkan untuk ujian Playwright (startGame, buy, useSkill, usePotion, openNpc, G, S, player, world, npcs).

## Sejarah
- **v1 (2026-12-05):** dunia, hero, slime, boss, kristal, siang-malam, HUD, PWA.
- **v2 (2026-12-05):** atas maklum balas "kaku": hero bersendi & animasi licin + combo 3 pukulan + jejak pedang; kamera licin/auto-ikut/elak pokok/cubit-zum; bloom, rumput & pokok bergoyang, kunang-kunang, tanglung; kampung + 2 NPC; syiling; kedai (4 senjata, 3 kuasa, 2 ubat, 5 pakaian); bar mana; misi harian.
  Ujian: Chrome headless phone landskap/potret — tiada ralat; beli/guna/pakai, combo, 3 kuasa, ubat, misi (kemajuan + tuntut), kristal → boss → menang, mati → bangkit, simpanan, manifest & SW disahkan.
  Pembetulan semasa ujian: kamera terlalu rapat bila terhalang pokok (min 3.6 m, kawasan daun dikecilkan); butang ubat bertindih joystick dalam potret (dialih ke atas).

## Isu tertunggak / idea
- Daun pokok yang jauh dari garisan kamera masih boleh menutup sebahagian skrin (tiada fade lutsinar).
- Tiada muzik latar (hanya kesan bunyi).
- Bloom pada phone lama mungkin berat — auto-turun akan matikannya.
- Service worker tidak aktif dalam pratonton artifact Claude (iframe sandbox) — hanya bila di-host sendiri (GitHub Pages / cPanel).
