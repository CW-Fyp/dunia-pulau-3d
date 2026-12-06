# CLAUDE.md — Pulau Kristal 3D (dunia-pulau-3d)

## Ringkasan sistem
Game 3D open-world dalam pelayar, dibina sebagai **PWA** (boleh "Add to Home Screen" dari Chrome/Safari, main offline lepas dipasang, tanpa APK).
Teknologi: HTML + CSS + JavaScript ES module + **Three.js r160** (+ addon post-processing untuk bloom), semua dalam `vendor/`. Tiada CDN, tiada build step, tiada npm. `three` dipetakan melalui `<script type="importmap">` dalam `index.html`.

Gameplay: hero bermula di **kampung** (selamat, musuh tak masuk) → beli barang di Pak Dagang, ambil misi harian dari Tok Penghulu → teroka pulau, **Gua Kelawar** & **Gunung Salji**, lawan slime/kelawar/Golem Ais (combo 3 pukulan + kuasa), kutip syiling, buka **peti harta** → kumpul 12 kristal → Raja Slime muncul → kalahkan untuk menang. Muzik latar ikut kawasan.

## Struktur fail
```
index.html            Kanvas + HUD (HP/mana/XP, syiling, penjejak misi, peta mini, nama kawasan) + kawalan sentuh + kedai + dialog Tok Penghulu + menu (cip: Bunyi & Muzik, Kawalan, Pasang, Cara bermain, Tetapan) + Tetapan + panel Bunyi + tutorial + kad arahan pasang + jeda/kalah-menang
style.css             Semua UI (responsif landskap/potret, safe-area iPhone)
manifest.webmanifest  PWA: nama, ikon, fullscreen, landskap
sw.js                 Service worker (network-first, cache v3 sebagai sandaran offline) — kemas kini senarai FILES bila tambah fail. Tidak didaftar dalam pratonton Claude
js/main.js            Renderer + bloom, kamera orang-ketiga (licin, auto ke belakang, cubit-zum, had dinding/siling gua), tetapan (ST), kekunci boleh tukar, butang sentuh AUTO/ON/OFF, tutorial, pasang PWA, aliran game, tempur, kuasa/ubat, kedai, misi harian, peti harta, kawasan (nama + suasana gua/salji + tema muzik), spawn 3 jenis musuh, HUD, peta mini, simpanan
js/world.js           Noise/fbm, terrain low-poly (diratakan di kampung & gua), CAVE/SNOW + inCave/snowK/wallPush, patchMat (goyang + FADE lutsinar dither), Gua Kelawar (kubah batu berpintu, stalagmit/stalaktit, cendawan & bijih bercahaya, lampu ungu), salji turun, tempat peti harta, kampung (4 rumah bertiang, gerai, perigi, tanglung, pagar, laluan batu), air shader, langit + bintang, siang-malam, pokok/rumput/bunga bergoyang (onBeforeCompile), kunang-kunang/debu cahaya, kristal, peta mini statik
js/entities.js        Player (model bersendi, combo 3 pukulan, jejak pedang, pecut, lompat, renang, kuasa, jubah, dinding gua), Slime/boss, Golem (Gunung Salji: jalan perlahan, angkat tangan → hentak kawasan), Bat (Gua: terbang berpusing, menjunam), Chest (peti biasa/emas, penutup buka), Coins, Fireballs, NPC, Particles
js/items.js           Data: WEAPONS, SKILLS, POTIONS, OUTFITS, QUEST_POOL, COIN_DROP, START_COINS, CHEST_REWARD, DEFAULT_KEYS (14 tindakan × 2), KEY_NAMES
js/audio.js           WebAudio: bas kesan & bas muzik berasingan (setVolumes), kesan bunyi, muzik 6 tema (menu, explore, night, cave, snow, boss) dengan pudar bila tukar (setTheme)
vendor/three.module.min.js           Three.js r160 (github.com/mrdoob/three.js tag r160)
vendor/addons/postprocessing|shaders Fail addon r160 untuk bloom (EffectComposer, RenderPass, UnrealBloomPass, OutputPass + bergantung)
icons/                Ikon PWA 192/512/maskable
```

## Keputusan penting
- Tiada build tool. Perlu http/https (bukan `file://`). Importmap perlu Safari 16.4+ / Chrome 89+.
- Grafik AUTO/TINGGI/RENDAH. Tinggi = bloom + bayang (1024 phone / 2048 PC) + rumput penuh; Rendah = tiada bloom/bayang, rumput 35%. AUTO turun ke Rendah jika FPS < 24 selama 5 saat (`window.__noAuto` / `G.noAuto` untuk ujian).
- Tetapan `localStorage['pulauKristal.set']` = {quality, sound, music, musicVol, sfxVol, touchCtl ('auto'|'on'|'off'), tutSeen, keys{14 tindakan × 2 slot}}. Tetapan v2 lama (quality 'high') ditukar ke AUTO.
- Kekunci: klik butang dalam Tetapan → Kekunci, tekan kekunci baharu (kekunci sama dibuang dari tindakan lain; Esc batal kecuali untuk Jeda). Tutorial & label butang ikut kekunci semasa.
- Pasang PWA: `beforeinstallprompt` jika ada; jika tidak, arahan iPhone/Android. Dalam pratonton Claude tunjuk `PAGES_URL` = https://cw-fyp.github.io/dunia-pulau-3d/ (perlu GitHub Pages dihidupkan oleh pengguna).
- Daun/batang pokok & rumah kampung: piksel antara kamera & hero dibuang secara dither (shader `FADE`), jadi kamera tak lagi ditarik dekat oleh pokok. Bayang kekal.
- Gua: kubah R=15 di (-68,45), pintu menghadap kampung (`CAVE.gapA`). `wallPush()` halang hero/musuh menembusi dinding; kamera dihadkan dalam kubah. Dalam gua: lampu matahari/langit dimalapkan, kabus gelap, lampu ungu + obor hero.
- Gunung Salji: `snowK()` > 0 bila dekat (18,-22) r58 & tinggi > 17 m → tanah putih, pokok bersalji, salji turun, kabus putih. Golem hanya di sini.
- Musuh maksimum: slime 26, golem 5, kelawar 7 (spawn semula setiap 5 s). Golem HP 26/serang 24 (hentak 3.8 m), kelawar HP 2/serang 9.
- Peti harta: 10 (3 emas: dalam gua, puncak salji, pantai barat; 7 biasa). Biasa 40-80 syiling, emas 150-250 + 1 ubat. Dibuka semula setiap hari (`S.chests = {date, opened[]}`). Peta mini tunjuk peti dalam 30 m sahaja.
- Muzik: tema dipilih setiap 20 bingkai — menu / boss (dalam 70 m) / cave / snow / night (malam) / explore.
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

- **v3 (2026-12-06):** muzik latar 6 tema + panel "🔊 Bunyi & Muzik" di menu (ON/OFF semua, ON/OFF muzik, kelantangan muzik & kesan berasingan; juga dalam Tetapan); Tetapan penuh (grafik AUTO/TINGGI/RENDAH, butang skrin AUTO/ON/OFF, kekunci boleh tukar 2/tindakan + set semula, pasang); tutorial ikut kekunci/sentuh (auto kali pertama); butang "📲 Pasang di phone"; pokok & rumah lutsinar bila halang kamera; Gua Kelawar + kelawar; Gunung Salji + Golem Ais + salji turun; peti harta; nama kawasan; cache SW v3.
  Ujian: PC 1280×720, phone landskap 844×390 & potret 390×844 — tiada ralat; kekunci baharu (I jalan, F serang) berfungsi & kekal selepas reload; butang sentuh ON di PC; tetapan bunyi disimpan; gua (tema cave, 7 kelawar, dinding menghalang), peti emas (+syiling, kekal selepas reload), salji (tema snow, 5 golem, golem boleh dibunuh), tema night; aliran lama kristal → boss → menang → mati → bangkit kekal.
  Pembetulan semasa ujian: butang sentuh tidak muncul selepas ditukar ON dari menu jeda → `applyTouch()` bila sambung & benarkan semasa jeda; panel Cara bermain terpotong di landskap pendek → padat bila tinggi ≤ 420 px; slider kelantangan jatuh baris di potret → lebar dikecilkan.

## Isu tertunggak / idea
- Bahagian dalam gua tidak gelap sepenuhnya bila grafik Rendah (tiada bayang) — suasana bergantung pada pemalapan lampu.
- GitHub Pages belum hidup (perlu tindakan pengguna) — butang Pasang dalam pratonton Claude hanya tunjuk alamat.
- Kamera di cerun curam (gunung) boleh rapat dengan hero.
- Bloom pada phone lama mungkin berat — auto-turun akan matikannya.
- Service worker tidak aktif dalam pratonton artifact Claude (iframe sandbox) — hanya bila di-host sendiri (GitHub Pages / cPanel).
