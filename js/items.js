// Data kedai & misi. Harga dalam syiling.
export const WEAPONS = [
  { id: 'kayu', name: 'Pedang Kayu', desc: 'Senjata pemula. Ringan tapi lemah.', price: 0, dmg: 1, blade: 0x9a6a3c, glow: 0x000000, trail: 0xfff1d6, len: 1.0 },
  { id: 'besi', name: 'Pedang Besi', desc: 'Bilah keluli tajam. Kuasa x1.8.', price: 150, dmg: 1.8, blade: 0xdfe8f2, glow: 0x223344, trail: 0xd8f4ff, len: 1.15 },
  { id: 'api', name: 'Pedang Api', desc: 'Bilah membara. Kuasa x2.8, percikan api.', price: 450, dmg: 2.8, blade: 0xff7a2f, glow: 0xff4a00, trail: 0xffa040, len: 1.25, fx: 0xff7a2f },
  { id: 'kristal', name: 'Pedang Kristal', desc: 'Senjata lagenda. Kuasa x4.2, cahaya kristal.', price: 1200, dmg: 4.2, blade: 0x8ff8ff, glow: 0x18c8ff, trail: 0x7ff6ff, len: 1.4, fx: 0x5ef2ff },
  // senjata boss (tidak dijual — ganjaran boss kawasan)
  { id: 'bayang', name: 'Pedang Bayang', desc: 'Dari Ratu Kelawar. Kuasa x4.8.', boss: 'batqueen', dmg: 4.8, blade: 0x9a5bff, glow: 0x6a1bff, trail: 0xc49bff, len: 1.35, fx: 0xa06bff },
  { id: 'ais', name: 'Pedang Ais Abadi', desc: 'Dari Raja Ais. Kuasa x5.3.', boss: 'iceking', dmg: 5.3, blade: 0xe6fbff, glow: 0x6fd6ff, trail: 0xbff2ff, len: 1.45, fx: 0xdff6ff },
  { id: 'pasir', name: 'Khanjar Firaun', desc: 'Dari Raja Kala. Kuasa x5.8.', boss: 'scorpking', dmg: 5.8, blade: 0xffd23f, glow: 0xc98a00, trail: 0xffe28a, len: 1.3, fx: 0xffd166 },
  { id: 'sakura', name: 'Pedang Sakura', desc: 'Dari Ratu Kabut. Kuasa x6.4.', boss: 'ghostqueen', dmg: 6.4, blade: 0xffb3d1, glow: 0xff4fa0, trail: 0xffc2dc, len: 1.5, fx: 0xff8fc8 },
  { id: 'lava', name: 'Pedang Lahar', desc: 'Dari Golem Magma. Kuasa x7.2 — terkuat!', boss: 'magmaboss', dmg: 7.2, blade: 0xff6a1f, glow: 0xff3300, trail: 0xffa040, len: 1.55, fx: 0xff7a2f }
];
export const MOUNTS = [
  { id: 'kuda', name: 'Kuda Padi', desc: 'Laju 15 m/s. Tekan butang tunggang untuk naik/turun.', price: 600, color: '#8a5a33' },
  { id: 'harimau', name: 'Harimau Belang', desc: 'Laju 19 m/s — tunggangan terpantas!', price: 1500, color: '#e08a2e' }
];
export const UPGRADE_MAX = 5;
export const upgradeCost = (w, lv) => Math.round(Math.max(80, (w.price || 900) * .45) * (lv + 1));

// Cerita utama (rantaian). type: talk (npc id), reach (lokasi), kill (boss), sail (pulau)
export const STORY = [
  { text: 'Bercakap dengan Tok Penghulu', type: 'talk', npc: 'elder', reward: 0, say: 'Wira! Cucu saya Adik Mail hilang di Gua Kelawar di barat laut. Tolong selamatkan dia!' },
  { text: 'Cari Adik Mail di Gua Kelawar', type: 'talk', npc: 'mail', reward: 100, say: 'Abang! Ratu Kelawar kurung saya di sini... Tolong kalahkan dia!' },
  { text: 'Kalahkan Ratu Kelawar', type: 'kill', boss: 'batqueen', reward: 300 },
  { text: 'Lapor kepada Tok Penghulu', type: 'talk', npc: 'elder', reward: 150, say: 'Terima kasih wira! Ambil bot di jeti selatan dan belayar ke timur — Nakhoda Hassan di Pulau Pasir Emas perlukan bantuan.' },
  { text: 'Belayar ke Pulau Pasir Emas & jumpa Nakhoda Hassan', type: 'talk', npc: 'hassan', reward: 200, say: 'Raja Kala menjaga piramid purba dan menakutkan pedagang. Kalahkan dia!' },
  { text: 'Kalahkan Raja Kala di piramid', type: 'kill', boss: 'scorpking', reward: 400 },
  { text: 'Belayar ke Pulau Sakura & jumpa Puteri Sakura', type: 'talk', npc: 'puteri', reward: 200, say: 'Ratu Kabut menyelubungi kuil kami. Hanya pahlawan berani boleh menghalaunya.' },
  { text: 'Kalahkan Ratu Kabut di kuil', type: 'kill', boss: 'ghostqueen', reward: 500 },
  { text: 'Belayar ke Pulau Gunung Berapi & jumpa Pak Tempa', type: 'talk', npc: 'tempa', reward: 200, say: 'Golem Magma bangun di kawah! Kalau dia tak dihentikan, gunung akan meletus!' },
  { text: 'Kalahkan Golem Magma di kawah', type: 'kill', boss: 'magmaboss', reward: 700 },
  { text: 'Kalahkan Raja Ais di puncak Gunung Salji', type: 'kill', boss: 'iceking', reward: 800 },
  { text: 'Pulang kepada Tok Penghulu', type: 'talk', npc: 'elder', reward: 1500, say: 'Semua pulau aman! Kamu wira sejati Kepulauan Kristal. Ambil ganjaran ini.' }
];
// Misi sampingan (sekali)
export const SIDE = [
  { id: 'eggs', npc: 'mail', name: 'Telur Penyu', text: 'Kutip 5 telur penyu di pantai Pulau Kristal', kind: 'egg', n: 5, reward: 300, needStory: 4 },
  { id: 'fish', npc: 'hassan', name: 'Nelayan Muda', text: 'Pancing 5 ekor ikan di mana-mana jeti', kind: 'fish', n: 5, reward: 350 },
  { id: 'petal', npc: 'puteri', name: 'Kelopak Bercahaya', text: 'Kutip 6 kelopak sakura bercahaya di Pulau Sakura', kind: 'petal', n: 6, reward: 450 },
  { id: 'lava', npc: 'tempa', name: 'Batu Lahar', text: 'Kutip 4 batu lahar di Pulau Gunung Berapi', kind: 'lava', n: 4, reward: 500 }
];
// Cabaran / pencapaian
export const ACH = [
  { id: 'k50', text: 'Bunuh 50 musuh', stat: 'kills', n: 50, reward: 150 },
  { id: 'k300', text: 'Bunuh 300 musuh', stat: 'kills', n: 300, reward: 600 },
  { id: 'chest10', text: 'Buka 10 peti harta', stat: 'chests', n: 10, reward: 300 },
  { id: 'fish10', text: 'Pancing 10 ikan', stat: 'fish', n: 10, reward: 250 },
  { id: 'fishgold', text: 'Pancing Ikan Emas', stat: 'goldfish', n: 1, reward: 300 },
  { id: 'isl', text: 'Jejaki semua 4 pulau', stat: 'islands', n: 4, reward: 400 },
  { id: 'boss5', text: 'Kalahkan 5 boss kawasan', stat: 'bosses', n: 5, reward: 1000 },
  { id: 'arena', text: 'Menang Batu Cabaran', stat: 'arena', n: 1, reward: 300 },
  { id: 'raid', text: 'Pertahankan kampung waktu malam', stat: 'raid', n: 1, reward: 300 },
  { id: 'lv10', text: 'Capai Level 10', stat: 'lvl', n: 10, reward: 500 },
  { id: 'mount', text: 'Miliki tunggangan', stat: 'mounts', n: 1, reward: 200 },
  { id: 'up5', text: 'Tempa senjata ke +5', stat: 'upmax', n: 5, reward: 500 },
  { id: 'crys', text: 'Kumpul 12 kristal', stat: 'crystals', n: 12, reward: 400 },
  { id: 'story', text: 'Tamatkan cerita utama', stat: 'story', n: 1, reward: 2000 }
];
export const LOGIN = [{ coins: 50 }, { hp: 1 }, { coins: 100 }, { mp: 2 }, { coins: 200 }, { hp: 2, mp: 1 }, { coins: 500 }];
export const FISH = [
  { name: 'Ikan Bilis', w: 40, coins: 8, color: '#b9c7d1' }, { name: 'Ikan Kembung', w: 30, coins: 18, color: '#7fb3d5' },
  { name: 'Ikan Kerapu', w: 18, coins: 35, color: '#d4704a' }, { name: 'Ikan Pari', w: 9, coins: 60, color: '#8e7c6a' },
  { name: 'Ikan Emas', w: 3, coins: 150, color: '#ffcf3a', gold: true }
];

export const SKILLS = [
  { id: 'spin', key: '1', name: 'Putaran Pedang', desc: 'Berpusing & tetak semua musuh sekeliling (4 m). Kuasa x2.', price: 200, mana: 25, cd: 3, icon: 'spin' },
  { id: 'fire', key: '2', name: 'Bola Api', desc: 'Lontar bola api ke hadapan, meletup kawasan. Kuasa x3.', price: 350, mana: 20, cd: 1.5, icon: 'fire' },
  { id: 'shield', key: '3', name: 'Perisai Kristal', desc: 'Kebal 5 saat & tolak musuh yang dekat.', price: 500, mana: 40, cd: 12, icon: 'shield' }
];

export const POTIONS = [
  { id: 'hp', name: 'Ubat Nyawa', desc: 'Pulihkan 60% HP. Simpan maksimum 9.', price: 30, color: '#ff4d6d' },
  { id: 'mp', name: 'Ubat Mana', desc: 'Pulihkan 100% mana. Simpan maksimum 9.', price: 25, color: '#4d8dff' }
];

export const OUTFITS = [
  { id: 'merah', name: 'Wira Merah', desc: 'Pakaian asal hero.', price: 0, tunic: 0x2b6cb0, cape: 0xc0392b, pants: 0x2d3748 },
  { id: 'hutan', name: 'Penjaga Hutan', desc: 'Hijau lumut & jubah daun.', price: 80, tunic: 0x3d6b35, cape: 0x6aa84f, pants: 0x4a3b2a },
  { id: 'ninja', name: 'Ninja Malam', desc: 'Hitam pekat, jubah ungu.', price: 150, tunic: 0x22232b, cape: 0x6c3bd1, pants: 0x15161c },
  { id: 'ais', name: 'Pahlawan Ais', desc: 'Biru ais & putih salji.', price: 200, tunic: 0x9fd8ff, cape: 0xf2fbff, pants: 0x3a6f9a },
  { id: 'emas', name: 'Diraja Emas', desc: 'Emas berkilat untuk wira sejati.', price: 400, tunic: 0xd4a017, cape: 0x8b1e3f, pants: 0x3b2a12 }
];

// Kolam misi harian. type: kill (jenis musuh / any), coins, skill, crystal
export const QUEST_POOL = [
  { id: 'k_green', text: 'Bunuh 8 slime hijau', type: 'kill', what: 'green', n: 8, reward: 60 },
  { id: 'k_blue', text: 'Bunuh 5 slime biru', type: 'kill', what: 'blue', n: 5, reward: 90 },
  { id: 'k_purple', text: 'Bunuh 3 slime ungu', type: 'kill', what: 'purple', n: 3, reward: 150 },
  { id: 'k_any', text: 'Bunuh 15 slime', type: 'kill', what: 'any', n: 15, reward: 120 },
  { id: 'coins', text: 'Kutip 150 syiling dari musuh', type: 'coins', n: 150, reward: 80 },
  { id: 'skill', text: 'Guna kuasa 8 kali', type: 'skill', n: 8, reward: 100, needSkill: true },
  { id: 'crystal', text: 'Kutip 2 kristal', type: 'crystal', n: 2, reward: 100, needCrystal: 2 }
];

export const COIN_DROP = { green: [4, 7], blue: [8, 13], purple: [15, 22], boss: [300, 300], golem: [25, 40], bat: [5, 9], sand: [10, 16], pink: [12, 18], lava: [16, 24], magma: [30, 48], scorpion: [14, 22], ghost: [12, 18], batqueen: [250, 250], iceking: [350, 350], scorpking: [400, 400], ghostqueen: [450, 450], magmaboss: [600, 600] };
export const CHEST_REWARD = { normal: [40, 80], gold: [150, 250] };

// Kekunci lalai (2 slot setiap tindakan). Nama papar untuk menu Kekunci.
export const DEFAULT_KEYS = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], attack: ['KeyJ', 'KeyK'], jump: ['Space', ''], dash: ['ShiftLeft', 'KeyL'], skill1: ['Digit1', ''], skill2: ['Digit2', ''], skill3: ['Digit3', ''], potHp: ['KeyQ', ''], potMp: ['KeyR', ''], talk: ['KeyE', 'Enter'], mount: ['KeyM', ''], journal: ['KeyU', 'Tab'], map: ['KeyN', ''], pause: ['Escape', 'KeyP'] };
export const KEY_NAMES = { up: 'Jalan ke depan', down: 'Jalan ke belakang', left: 'Ke kiri', right: 'Ke kanan', attack: 'Serang (combo)', jump: 'Lompat', dash: 'Pecut', skill1: 'Kuasa 1: Putaran', skill2: 'Kuasa 2: Bola Api', skill3: 'Kuasa 3: Perisai', potHp: 'Ubat Nyawa', potMp: 'Ubat Mana', talk: 'Bercakap / buka / naik bot', mount: 'Naik/turun tunggangan', journal: 'Jurnal misi', map: 'Peta dunia', pause: 'Jeda' };
export const START_COINS = 50;
