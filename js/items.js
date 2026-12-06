// Data kedai & misi. Harga dalam syiling.
export const WEAPONS = [
  { id: 'kayu', name: 'Pedang Kayu', desc: 'Senjata pemula. Ringan tapi lemah.', price: 0, dmg: 1, blade: 0x9a6a3c, glow: 0x000000, trail: 0xfff1d6, len: 1.0 },
  { id: 'besi', name: 'Pedang Besi', desc: 'Bilah keluli tajam. Kuasa x1.8.', price: 150, dmg: 1.8, blade: 0xdfe8f2, glow: 0x223344, trail: 0xd8f4ff, len: 1.15 },
  { id: 'api', name: 'Pedang Api', desc: 'Bilah membara. Kuasa x2.8, percikan api.', price: 450, dmg: 2.8, blade: 0xff7a2f, glow: 0xff4a00, trail: 0xffa040, len: 1.25, fx: 0xff7a2f },
  { id: 'kristal', name: 'Pedang Kristal', desc: 'Senjata lagenda. Kuasa x4.2, cahaya kristal.', price: 1200, dmg: 4.2, blade: 0x8ff8ff, glow: 0x18c8ff, trail: 0x7ff6ff, len: 1.4, fx: 0x5ef2ff }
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

export const COIN_DROP = { green: [4, 7], blue: [8, 13], purple: [15, 22], boss: [300, 300], golem: [25, 40], bat: [5, 9] };
export const CHEST_REWARD = { normal: [40, 80], gold: [150, 250] };

// Kekunci lalai (2 slot setiap tindakan). Nama papar untuk menu Kekunci.
export const DEFAULT_KEYS = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], attack: ['KeyJ', 'KeyK'], jump: ['Space', ''], dash: ['ShiftLeft', 'KeyL'], skill1: ['Digit1', ''], skill2: ['Digit2', ''], skill3: ['Digit3', ''], potHp: ['KeyQ', ''], potMp: ['KeyR', ''], talk: ['KeyE', 'Enter'], pause: ['Escape', 'KeyP'] };
export const KEY_NAMES = { up: 'Jalan ke depan', down: 'Jalan ke belakang', left: 'Ke kiri', right: 'Ke kanan', attack: 'Serang (combo)', jump: 'Lompat', dash: 'Pecut', skill1: 'Kuasa 1: Putaran', skill2: 'Kuasa 2: Bola Api', skill3: 'Kuasa 3: Perisai', potHp: 'Ubat Nyawa', potMp: 'Ubat Mana', talk: 'Bercakap / buka peti', pause: 'Jeda' };
export const START_COINS = 50;
