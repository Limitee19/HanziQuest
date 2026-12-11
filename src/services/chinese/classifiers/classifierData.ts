// ============================================================================
// Kurikulum Klasifier / Measure Word Mandarin (量词) — HSK 1 s.d. HSK 4
// ────────────────────────────────────────────────────────────────────────────
// Dikelompokkan berdasarkan 5 Rumpun Visual (Bentuk, Makhluk, Benda/Kendaraan,
// Wadah/Alam, Tempat/Karya/Frekuensi) agar selaras dengan cara penutur asli
// memetakan bentuk benda ke kata bantu bilangannya.
// ============================================================================

export type ClassifierCategoryId =
  | 'shape'
  | 'living'
  | 'objects'
  | 'containers'
  | 'places_actions';

export interface ClassifierCategoryMeta {
  id: ClassifierCategoryId;
  name: string;
  zh: string;
  subtitle: string;
  accentClass: string;
  badgeClass: string;
}

export interface ClassifierVisualItem {
  id: string;
  classifierId: string;
  /** Nama file di public/images/classifiers/<slug>.webp */
  imagePath: string;
  /** Angka di depan klasifier, mis. "一", "两", "四" (kosong jika pola verba seperti 读一遍) */
  countZh: string;
  countPinyin: string;
  /** Pola frasa rumpang untuk soal, mis. "两 ___ 猫" atau "读一 ___" */
  promptZh: string;
  /** Frasa lengkap yang benar */
  fullZh: string;
  fullPinyin: string;
  /** Kata benda inti (untuk deep-link ke tab Kosakata) */
  nounZh: string;
  nounPinyin: string;
  /** Label benda dalam Bahasa Indonesia (juga jadi alt-text & petunjuk) */
  meaningId: string;
  /** Penjelasan singkat 1 kalimat kenapa klasifier ini dipakai untuk gambar ini */
  whyId: string;
  /** Fallback emoji halus bila gambar gagal muat */
  fallbackGlyph: string;
}

export interface ClassifierExtraExample {
  zh: string;
  pinyin: string;
  meaningId: string;
  nounZh?: string;
}

export interface ClassifierItem {
  id: string;
  hanzi: string;
  pinyin: string;
  hsk: 1 | 2 | 3 | 4;
  category: ClassifierCategoryId;
  /** Tag visual singkat, mis. "Pipih & Datar" */
  visualTag: string;
  /** Aturan 1 kalimat yang mudah diingat */
  coreRule: string;
  /** Trik mnemonik / asal radikal */
  mnemonic: string;
  /** Daftar ID klasifier yang paling sering tertukar (untuk distraktor cerdas) */
  confusables: string[];
  /** Contoh kalimat nyata */
  sentence: {
    zh: string;
    pinyin: string;
    meaningId: string;
  };
  /** Contoh tambahan (teks + audio) di luar kartu bergambar */
  extraExamples: ClassifierExtraExample[];
}

export interface ContrastDuelPair {
  id: string;
  title: string;
  classifierIds: [string, string];
  summary: string;
  tip: string;
}

export const CLASSIFIER_CATEGORIES: ClassifierCategoryMeta[] = [
  {
    id: 'shape',
    name: 'Bentuk & Geometri',
    zh: '形状',
    subtitle: 'Pipih, panjang lentur, batang kaku, bergagang, berjilid, butir',
    accentClass: 'from-rose-500 to-orange-500',
    badgeClass: 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60',
  },
  {
    id: 'living',
    name: 'Makhluk Hidup & Orang',
    zh: '人与动物',
    subtitle: 'Umum, sopan, keluarga, hewan kecil–besar, dan kuda',
    accentClass: 'from-emerald-500 to-teal-500',
    badgeClass: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60',
  },
  {
    id: 'objects',
    name: 'Pakaian, Kendaraan & Mesin',
    zh: '衣物与器物',
    subtitle: 'Atasan, sepasang kembar, kendaraan beroda, elektronik & film',
    accentClass: 'from-indigo-500 to-blue-500',
    badgeClass: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800/60',
  },
  {
    id: 'containers',
    name: 'Wadah & Alam',
    zh: '容器与自然',
    subtitle: 'Cangkir, mangkuk, botol, piring, pohon, dan bunga',
    accentClass: 'from-amber-500 to-yellow-500',
    badgeClass: 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60',
  },
  {
    id: 'places_actions',
    name: 'Tempat, Karya & Frekuensi',
    zh: '场所与动作',
    subtitle: 'Toko/restoran, gunung, lagu, surat, kali, dan tuntas awal–akhir',
    accentClass: 'from-purple-500 to-fuchsia-500',
    badgeClass: 'bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800/60',
  },
];

// ============================================================================
// 30 KLASIFIER INTI HSK 1–4
// ============================================================================

export const CLASSIFIERS: ClassifierItem[] = [
  // ── 1. BENTUK & GEOMETRI ──────────────────────────────────────────────────
  {
    id: 'zhang',
    hanzi: '张',
    pinyin: 'zhāng',
    hsk: 2,
    category: 'shape',
    visualTag: 'Pipih & Permukaan Datar',
    coreRule: 'Untuk benda pipih/lembaran (kertas, foto, tiket) atau furnitur dengan permukaan lebar datar (meja, kasur).',
    mnemonic: 'Radikal 弓 (busur) + 长 (panjang) berarti "membentangkan". Bayangkan kertas, tiket, atau papan meja yang dibentangkan rata.',
    confusables: ['ben', 'kuai', 'feng', 'ba'],
    sentence: {
      zh: '房间里有一张木头桌子。',
      pinyin: 'Fángjiān lǐ yǒu yì zhāng mùtou zhuōzi.',
      meaningId: 'Di dalam kamar ada sebuah meja kayu.',
    },
    extraExamples: [
      { zh: '一张纸', pinyin: 'yì zhāng zhǐ', meaningId: 'selembar kertas', nounZh: '纸' },
      { zh: '一张票', pinyin: 'yì zhāng piào', meaningId: 'selembar tiket', nounZh: '票' },
      { zh: '一张床', pinyin: 'yì zhāng chuáng', meaningId: 'satu tempat tidur', nounZh: '床' },
    ],
  },
  {
    id: 'tiao',
    hanzi: '条',
    pinyin: 'tiáo',
    hsk: 2,
    category: 'shape',
    visualTag: 'Panjang & Lentur / Berliku',
    coreRule: 'Untuk benda panjang, ramping, dan lentur atau berkelok: celana, ikan, ular, sungai, jalan, rok, hingga pesan singkat.',
    mnemonic: 'Bagian bawahnya 木 (pohon/ranting) — ranting yang lentur memanjang. Ingat celana panjang, ekor ikan melengkung, dan sungai berkelok!',
    confusables: ['jian', 'zhi_animal', 'zhi_stick', 'shuang'],
    sentence: {
      zh: '我买了一条蓝色的裤子。',
      pinyin: 'Wǒ mǎi le yì tiáo lánsè de kùzi.',
      meaningId: 'Saya membeli sehelai celana berwarna biru.',
    },
    extraExamples: [
      { zh: '一条路', pinyin: 'yì tiáo lù', meaningId: 'sebuah jalan', nounZh: '路' },
      { zh: '一条河', pinyin: 'yì tiáo hé', meaningId: 'sebuah sungai', nounZh: '河' },
      { zh: '一条裙子', pinyin: 'yì tiáo qúnzi', meaningId: 'sehelai rok', nounZh: '裙子' },
    ],
  },
  {
    id: 'zhi_stick',
    hanzi: '支',
    pinyin: 'zhī',
    hsk: 2,
    category: 'shape',
    visualTag: 'Panjang & Kaku (Batang)',
    coreRule: 'Untuk benda ramping, panjang, dan kaku seperti batang: pulpen, pensil, kuas, rokok, atau tangkai.',
    mnemonic: 'Bentuk 十 (cabang) di atas 又 (tangan) — tangan memegang tangkai bambu lurus. Kalau panjang & KAKU pakai 支, kalau lentur pakai 条.',
    confusables: ['tiao', 'ba', 'zhi_animal', 'ben'],
    sentence: {
      zh: '请借给我一支笔，好吗？',
      pinyin: 'Qǐng jiègěi wǒ yì zhī bǐ, hǎo ma?',
      meaningId: 'Tolong pinjami saya sebatang pulpen, boleh?',
    },
    extraExamples: [
      { zh: '一支铅笔', pinyin: 'yì zhī qiānbǐ', meaningId: 'sebatang pensil', nounZh: '铅笔' },
      { zh: '一支歌', pinyin: 'yì zhī gē', meaningId: 'sebuah lagu (alternatif 首)', nounZh: '歌' },
    ],
  },
  {
    id: 'ba',
    hanzi: '把',
    pinyin: 'bǎ',
    hsk: 3,
    category: 'shape',
    visualTag: 'Bergagang / Bisa Digenggam',
    coreRule: 'Untuk benda yang memiliki gagang/pegangan (payung, kunci, pisau, gunting) atau kursi yang bersandaran.',
    mnemonic: 'Radikal 扌 (tangan) — artinya "menggenggam". Setiap benda yang otomatis kamu pegang gagangnya pakai 1 tangan menggunakan 把!',
    confusables: ['zhi_stick', 'zhang', 'jian', 'ge'],
    sentence: {
      zh: '外面下雨了，带一把雨伞吧。',
      pinyin: 'Wàimiàn xiàyǔ le, dài yì bǎ yǔsǎn ba.',
      meaningId: 'Di luar sedang hujan, bawalah sebuah payung.',
    },
    extraExamples: [
      { zh: '一把椅子', pinyin: 'yì bǎ yǐzi', meaningId: 'sebuah kursi', nounZh: '椅子' },
      { zh: '一把刀', pinyin: 'yì bǎ dāo', meaningId: 'sebilah pisau', nounZh: '刀' },
    ],
  },
  {
    id: 'ben',
    hanzi: '本',
    pinyin: 'běn',
    hsk: 1,
    category: 'shape',
    visualTag: 'Berjilid & Berhalaman',
    coreRule: 'Untuk segala benda cetak yang berjilid dan memiliki halaman: buku, kamus, majalah, buku catatan, novel.',
    mnemonic: '木 (pohon) dengan garis akar di bawah = kertas berasal dari kayu yang dijilid kuat di punggung buku.',
    confusables: ['zhang', 'bu', 'feng', 'ge'],
    sentence: {
      zh: '这本书非常有意思。',
      pinyin: 'Zhè běn shū fēicháng yǒuyìsi.',
      meaningId: 'Buku ini sangat menarik.',
    },
    extraExamples: [
      { zh: '两本词典', pinyin: 'liǎng běn cídiǎn', meaningId: 'dua buah kamus', nounZh: '词典' },
      { zh: '一本笔记本', pinyin: 'yì běn bǐjìběn', meaningId: 'sebuah buku catatan', nounZh: '笔记本' },
    ],
  },
  {
    id: 'kuai',
    hanzi: '块',
    pinyin: 'kuài',
    hsk: 1,
    category: 'shape',
    visualTag: 'Potongan / Bongkahan',
    coreRule: 'Untuk potongan makanan/benda padat (kue, roti, sabun, batu), jam tangan, serta satuan rupiah/yuan lisan (块钱).',
    mnemonic: 'Radikal 土 (tanah) — sebongkah tanah liat. Bayangkan kue yang dipotong jadi satu bongkah segitiga rapi.',
    confusables: ['ke_small', 'zhang', 'pan', 'ge'],
    sentence: {
      zh: '我想吃一块草莓蛋糕。',
      pinyin: 'Wǒ xiǎng chī yí kuài cǎoméi dàngāo.',
      meaningId: 'Saya ingin makan sepotong kue stroberi.',
    },
    extraExamples: [
      { zh: '一块手表', pinyin: 'yí kuài shǒubiǎo', meaningId: 'sebuah jam tangan', nounZh: '手表' },
      { zh: '十块钱', pinyin: 'shí kuài qián', meaningId: 'sepuluh yuan', nounZh: '钱' },
    ],
  },
  {
    id: 'ke_small',
    hanzi: '颗',
    pinyin: 'kē',
    hsk: 4,
    category: 'shape',
    visualTag: 'Bulat Kecil / Butiran',
    coreRule: 'Untuk benda kecil berbentuk bulat/butir: permen, mutiara, biji, gigi, bintang di langit, hingga hati (一颗心).',
    mnemonic: '果 (buah kecil) + 页 (kepala) — bayangkan butiran kecil bulat mengilap seperti permen atau mutiara. Beda dengan 棵 (木 = pohon)!',
    confusables: ['ke_tree', 'kuai', 'ge', 'duo'],
    sentence: {
      zh: '弟弟手里拿着一颗糖。',
      pinyin: 'Dìdi shǒulǐ názhe yì kē táng.',
      meaningId: 'Adik laki-laki sedang memegang sebutir permen di tangannya.',
    },
    extraExamples: [
      { zh: '一颗星星', pinyin: 'yì kē xīngxing', meaningId: 'sebuah bintang', nounZh: '星星' },
      { zh: '一颗牙', pinyin: 'yì kē yá', meaningId: 'sebuah gigi', nounZh: '牙' },
    ],
  },

  // ── 2. MAKHLUK HIDUP & ORANG ──────────────────────────────────────────────
  {
    id: 'ge',
    hanzi: '个',
    pinyin: 'gè',
    hsk: 1,
    category: 'living',
    visualTag: 'Umum / Serba Bisa',
    coreRule: 'Klasifier paling universal: orang biasa, buah-buahan (apel), bulan/minggu, serta benda/konsep tanpa bentuk khusus.',
    mnemonic: 'Bentuknya seperti panah menunjuk satu hal sederhana — jaring pengaman Mandarin, tapi jangan dipakai kalau ada klasifier spesifik seperti 书 (本) atau 猫 (只)!',
    confusables: ['wei', 'kou', 'kuai', 'jian'],
    sentence: {
      zh: '我每天吃一个红苹果。',
      pinyin: 'Wǒ měitiān chī yí gè hóng píngguǒ.',
      meaningId: 'Saya setiap hari makan satu buah apel merah.',
    },
    extraExamples: [
      { zh: '一个朋友', pinyin: 'yí gè péngyou', meaningId: 'seorang teman', nounZh: '朋友' },
      { zh: '三个月', pinyin: 'sān gè yuè', meaningId: 'tiga bulan', nounZh: '月' },
    ],
  },
  {
    id: 'wei',
    hanzi: '位',
    pinyin: 'wèi',
    hsk: 2,
    category: 'living',
    visualTag: 'Sopan untuk Orang',
    coreRule: 'Untuk menyebut orang secara sopan dan hormat: guru, dokter, tamu, pelanggan, atau orang yang lebih tua.',
    mnemonic: '亻 (orang) + 立 (berdiri) — seseorang yang berdiri terhormat. Pakai 位 (bukan 个) saat menyambut tamu atau menyebut guru!',
    confusables: ['ge', 'kou', 'jia', 'jian'],
    sentence: {
      zh: '那位老师讲课非常清楚。',
      pinyin: 'Nà wèi lǎoshī jiǎngkè fēicháng qīngchu.',
      meaningId: 'Guru itu mengajar dengan sangat jelas.',
    },
    extraExamples: [
      { zh: '两位客人', pinyin: 'liǎng wèi kèrén', meaningId: 'dua orang tamu', nounZh: '客人' },
      { zh: '一位医生', pinyin: 'yí wèi yīshēng', meaningId: 'seorang dokter', nounZh: '医生' },
    ],
  },
  {
    id: 'kou',
    hanzi: '口',
    pinyin: 'kǒu',
    hsk: 1,
    category: 'living',
    visualTag: 'Anggota Keluarga / Mulut',
    coreRule: 'Khusus untuk menghitung jumlah anggota keluarga dalam satu rumah ("jumlah mulut yang makan bersama"), sumur, atau tegukan.',
    mnemonic: '口 secara harfiah adalah gambar mulut kotak. Zaman dulu jumlah keluarga dihitung dari "berapa mulut di meja makan" → 四口人!',
    confusables: ['ge', 'wei', 'jia', 'zhi_animal'],
    sentence: {
      zh: '你家有几口人？我家有四口人。',
      pinyin: 'Nǐ jiā yǒu jǐ kǒu rén? Wǒ jiā yǒu sì kǒu rén.',
      meaningId: 'Keluargamu ada berapa orang? Keluargaku ada empat orang.',
    },
    extraExamples: [
      { zh: '喝一口水', pinyin: 'hē yì kǒu shuǐ', meaningId: 'minum seteguk air', nounZh: '水' },
      { zh: '三口之家', pinyin: 'sān kǒu zhī jiā', meaningId: 'keluarga kecil 3 orang', nounZh: '家' },
    ],
  },
  {
    id: 'zhi_animal',
    hanzi: '只',
    pinyin: 'zhī',
    hsk: 2,
    category: 'living',
    visualTag: 'Hewan Kecil & Sebelah Pasangan',
    coreRule: 'Untuk sebagian besar hewan kecil–sedang (kucing, burung, ayam, anjing) dan SATU sisi dari benda berpasangan (1 sepatu, 1 tangan, 1 mata).',
    mnemonic: 'Bayangkan satu tubuh kecil dengan dua kaki mungil di bawahnya (八) — cocok untuk kucing/burung, dan untuk 1 sebelah sepatu (一只鞋 vs 一双鞋)!',
    confusables: ['tiao', 'tou', 'pi', 'shuang'],
    sentence: {
      zh: '我家养了一只很可爱的猫。',
      pinyin: 'Wǒ jiā yǎng le yì zhī hěn kě’ài de māo.',
      meaningId: 'Keluargaku memelihara seekor kucing yang sangat lucu.',
    },
    extraExamples: [
      { zh: '一只鞋', pinyin: 'yì zhī xié', meaningId: 'sebelah sepatu (bukan sepasang)', nounZh: '鞋' },
      { zh: '一只手', pinyin: 'yì zhī shǒu', meaningId: 'sebelah tangan', nounZh: '手' },
    ],
  },
  {
    id: 'tou',
    hanzi: '头',
    pinyin: 'tóu',
    hsk: 3,
    category: 'living',
    visualTag: 'Hewan Besar / Ternak',
    coreRule: 'Untuk hewan ternak atau bertubuh besar (sapi, babi, gajah, singa, keledai) serta satu bonggol bawang putih.',
    mnemonic: '头 artinya "kepala" — hewan besar dihitung per kepala (seperti istilah Inggris "head of cattle"). Sapi & gajah pakai 头, bukan 只!',
    confusables: ['zhi_animal', 'pi', 'tiao', 'ge'],
    sentence: {
      zh: '草地上有一头黑白花奶牛。',
      pinyin: 'Cǎodì shàng yǒu yì tóu hēibáihuā nǎiniú.',
      meaningId: 'Di padang rumput ada seekor sapi perah belang hitam putih.',
    },
    extraExamples: [
      { zh: '两头大象', pinyin: 'liǎng tóu dàxiàng', meaningId: 'dua ekor gajah', nounZh: '大象' },
      { zh: '一头猪', pinyin: 'yì tóu zhū', meaningId: 'seekor babi', nounZh: '猪' },
    ],
  },
  {
    id: 'pi',
    hanzi: '匹',
    pinyin: 'pǐ',
    hsk: 4,
    category: 'living',
    visualTag: 'Khusus Kuda (dan Kain)',
    coreRule: 'Klasifier eksklusif untuk kuda (马), serigala (狼), dan gulungan kain (布).',
    mnemonic: 'Bayangkan kandang kuda (匚) dengan kaki kuda berlari di dalamnya (儿). Kalau lihat kuda langsung refleks 匹 (pǐ), bukan 只 atau 头!',
    confusables: ['tou', 'zhi_animal', 'tiao', 'liang'],
    sentence: {
      zh: '远处跑过来一匹棕色的马。',
      pinyin: 'Yuǎnchù pǎo guòlái yì pǐ zōngsè de mǎ.',
      meaningId: 'Dari kejauhan berlari mendekat seekor kuda berwarna cokelat.',
    },
    extraExamples: [
      { zh: '一匹黑马', pinyin: 'yì pǐ hēimǎ', meaningId: 'kuda hitam (kejutan tak terduga)', nounZh: '马' },
      { zh: '一匹布', pinyin: 'yì pǐ bù', meaningId: 'segulung kain', nounZh: '布' },
    ],
  },

  // ── 3. PAKAIAN, KENDARAAN & PERANGKAT ─────────────────────────────────────
  {
    id: 'jian',
    hanzi: '件',
    pinyin: 'jiàn',
    hsk: 2,
    category: 'objects',
    visualTag: 'Atasan, Koper & Urusan',
    coreRule: 'Untuk pakaian bagian atas (baju, kemeja, jaket, sweater), koper/barang bawaan, hadiah, dan satu urusan/perkara (一件事).',
    mnemonic: '亻 (orang) + 牛 (sapi) — dulu artinya memisahkan tiap potong/item penting. Ingat aturan emas pakaian: ATASAN = 件, BAWAHAN (celana/rok) = 条!',
    confusables: ['tiao', 'shuang', 'ge', 'ba'],
    sentence: {
      zh: '这件衬衫穿在你身上很合适。',
      pinyin: 'Zhè jiàn chènshān chuān zài nǐ shēnshàng hěn héshì.',
      meaningId: 'Kemeja ini sangat cocok kamu pakai.',
    },
    extraExamples: [
      { zh: '一件事', pinyin: 'yí jiàn shì', meaningId: 'suatu urusan / hal', nounZh: '事' },
      { zh: '一件礼物', pinyin: 'yí jiàn lǐwù', meaningId: 'sebuah hadiah', nounZh: '礼物' },
    ],
  },
  {
    id: 'shuang',
    hanzi: '双',
    pinyin: 'shuāng',
    hsk: 2,
    category: 'objects',
    visualTag: 'Sepasang Kembar',
    coreRule: 'Untuk benda yang selalu berpasangan kembar kiri–kanan: sepatu, sumpit, kaus kaki, sarung tangan, mata, dan tangan.',
    mnemonic: 'Dua 又 (tangan) berdampingan persis! Satu pasang lengkap = 双 (一双鞋); kalau cuma ketemu 1 sebelah saja = 只 (一只鞋).',
    confusables: ['zhi_animal', 'jian', 'tiao', 'zhi_stick'],
    sentence: {
      zh: '我新买了一双运动鞋。',
      pinyin: 'Wǒ xīn mǎi le yì shuāng yùndòngxié.',
      meaningId: 'Saya baru membeli sepasang sepatu olahraga.',
    },
    extraExamples: [
      { zh: '一双眼睛', pinyin: 'yì shuāng yǎnjing', meaningId: 'sepasang mata', nounZh: '眼睛' },
      { zh: '一双袜子', pinyin: 'yì shuāng wàzi', meaningId: 'sepasang kaus kaki', nounZh: '袜子' },
    ],
  },
  {
    id: 'liang',
    hanzi: '辆',
    pinyin: 'liàng',
    hsk: 2,
    category: 'objects',
    visualTag: 'Kendaraan Darat Beroda',
    coreRule: 'Untuk semua kendaraan darat yang beroda: mobil, sepeda, motor, bus, taksi (kecuali kereta api & pesawat).',
    mnemonic: 'Radikal 车 (kendaraan/roda) di kiri! Langsung kelihatan dari aksaranya — segala yang punya roda di jalan darat pakai 辆.',
    confusables: ['tai', 'bu', 'jia', 'ge'],
    sentence: {
      zh: '门前停着一辆绿色的汽车。',
      pinyin: 'Ménqián tíngzhe yí liàng lǜsè de qìchē.',
      meaningId: 'Di depan pintu terparkir sebuah mobil berwarna hijau.',
    },
    extraExamples: [
      { zh: '一辆自行车', pinyin: 'yí liàng zìxíngchē', meaningId: 'sebuah sepeda', nounZh: '自行车' },
      { zh: '一辆公共汽车', pinyin: 'yí liàng gōnggòng qìchē', meaningId: 'sebuah bus umum', nounZh: '公共汽车' },
    ],
  },
  {
    id: 'tai',
    hanzi: '台',
    pinyin: 'tái',
    hsk: 3,
    category: 'objects',
    visualTag: 'Mesin & Perangkat Elektronik',
    coreRule: 'Untuk mesin dan perangkat elektronik berukuran sedang–besar: komputer/laptop, TV, AC, mesin cuci, dan kamera.',
    mnemonic: '台 berarti panggung/dudukan. Perangkat elektronik yang biasa ditaruh mantap di meja atau lantai (laptop, TV, AC) pakai 台!',
    confusables: ['bu', 'liang', 'ge', 'zhang'],
    sentence: {
      zh: '我需要买一台新的电脑。',
      pinyin: 'Wǒ xūyào mǎi yì tái xīn de diànnǎo.',
      meaningId: 'Saya perlu membeli sebuah komputer baru.',
    },
    extraExamples: [
      { zh: '一台电视', pinyin: 'yì tái diànshì', meaningId: 'sebuah televisi', nounZh: '电视' },
      { zh: '一台空调', pinyin: 'yì tái kōngtiáo', meaningId: 'sebuah AC', nounZh: '空调' },
    ],
  },
  {
    id: 'bu',
    hanzi: '部',
    pinyin: 'bù',
    hsk: 3,
    category: 'objects',
    visualTag: 'Film, Karya Besar & Ponsel',
    coreRule: 'Untuk film, drama seri, karya sastra besar/novel, serta telepon genggam (一部手机).',
    mnemonic: '部 berarti "bagian/rangkaian". Film terdiri dari rangkaian adegan, novel dari rangkaian bab — ingat 部 untuk film & ponsel!',
    confusables: ['tai', 'ben', 'shou', 'ge'],
    sentence: {
      zh: '周末我们一起看了一部好电影。',
      pinyin: 'Zhōumò wǒmen yìqǐ kàn le yí bù hǎo diànyǐng.',
      meaningId: 'Akhir pekan lalu kami menonton bersama sebuah film yang bagus.',
    },
    extraExamples: [
      { zh: '一部手机', pinyin: 'yí bù shǒujī', meaningId: 'sebuah ponsel', nounZh: '手机' },
      { zh: '一部小说', pinyin: 'yí bù xiǎoshuō', meaningId: 'sebuah novel', nounZh: '小说' },
    ],
  },

  // ── 4. WADAH & ALAM ───────────────────────────────────────────────────────
  {
    id: 'bei',
    hanzi: '杯',
    pinyin: 'bēi',
    hsk: 1,
    category: 'containers',
    visualTag: 'Cangkir / Gelas Minuman',
    coreRule: 'Untuk minuman yang disajikan di dalam cangkir atau gelas: teh, kopi, air, jus, susu.',
    mnemonic: 'Radikal 木 (kayu) — cangkir zaman dahulu terbuat dari kayu. Setiap kali pesan minuman di kafe/kedai, langsung pakai 杯!',
    confusables: ['wan', 'ping', 'pan', 'kou'],
    sentence: {
      zh: '请给我来一杯热茶。',
      pinyin: 'Qǐng gěi wǒ lái yì bēi rè chá.',
      meaningId: 'Tolong beri saya secangkir teh hangat.',
    },
    extraExamples: [
      { zh: '两杯咖啡', pinyin: 'liǎng bēi kāfēi', meaningId: 'dua cangkir kopi', nounZh: '咖啡' },
      { zh: '一杯果汁', pinyin: 'yì bēi guǒzhī', meaningId: 'segelas jus buah', nounZh: '果汁' },
    ],
  },
  {
    id: 'wan',
    hanzi: '碗',
    pinyin: 'wǎn',
    hsk: 3,
    category: 'containers',
    visualTag: 'Mangkuk Makanan / Sup',
    coreRule: 'Untuk makanan atau kuah yang diwadahi dalam mangkuk: mie, nasi, bubur, sup.',
    mnemonic: 'Radikal 石 (batu/keramik) — mangkuk keramik yang dalam. Minuman = 杯, makanan berkuah/nasi = 碗!',
    confusables: ['bei', 'pan', 'ping', 'kuai'],
    sentence: {
      zh: '中午我吃了一碗牛肉面。',
      pinyin: 'Zhōngwǔ wǒ chī le yì wǎn niúròumiàn.',
      meaningId: 'Siang tadi saya makan semangkuk mie daging sapi.',
    },
    extraExamples: [
      { zh: '一碗米饭', pinyin: 'yì wǎn mǐfàn', meaningId: 'semangkuk nasi putih', nounZh: '米饭' },
      { zh: '一碗汤', pinyin: 'yì wǎn tāng', meaningId: 'semangkuk sup', nounZh: '汤' },
    ],
  },
  {
    id: 'ping',
    hanzi: '瓶',
    pinyin: 'píng',
    hsk: 3,
    category: 'containers',
    visualTag: 'Botol Cairan',
    coreRule: 'Untuk cairan atau minuman kemasan botol: air mineral, jus botol, kecap, susu botol, parfum.',
    mnemonic: 'Radikal 瓦 (tembikar/gerabah) di kanan — wadah berleher sempit dengan tutup. Kalau dituang ke gelas = 杯, masih di botol = 瓶.',
    confusables: ['bei', 'wan', 'pan', 'ge'],
    sentence: {
      zh: '爬山的时候带两瓶水吧。',
      pinyin: 'Páshān de shíhou dài liǎng píng shuǐ ba.',
      meaningId: 'Saat naik gunung, bawalah dua botol air ya.',
    },
    extraExamples: [
      { zh: '一瓶牛奶', pinyin: 'yì píng niúnǎi', meaningId: 'sebotol susu', nounZh: '牛奶' },
      { zh: '一瓶果汁', pinyin: 'yì píng guǒzhī', meaningId: 'sebotol jus', nounZh: '果汁' },
    ],
  },
  {
    id: 'pan',
    hanzi: '盘',
    pinyin: 'pán',
    hsk: 3,
    category: 'containers',
    visualTag: 'Piring Lauk / Sajian',
    coreRule: 'Untuk makanan yang ditata di atas piring lebar: pangsit (饺子), tumisan lauk, buah potong, salad.',
    mnemonic: 'Bagian bawahnya 皿 (wadah datar/piring) — langsung terlihat bentuk piring lebarnya! Beda dengan 碗 yang cekung dalam.',
    confusables: ['wan', 'bei', 'kuai', 'zhang'],
    sentence: {
      zh: '妈妈端来了一盘热腾腾的饺子。',
      pinyin: 'Māma duānlái le yì pán rèténgténg de jiǎozi.',
      meaningId: 'Ibu membawakan sepiring pangsit yang masih mengepul hangat.',
    },
    extraExamples: [
      { zh: '一盘水果', pinyin: 'yì pán shuǐguǒ', meaningId: 'sepiring buah-buahan', nounZh: '水果' },
      { zh: '一盘菜', pinyin: 'yì pán cài', meaningId: 'sepiring lauk', nounZh: '菜' },
    ],
  },
  {
    id: 'ke_tree',
    hanzi: '棵',
    pinyin: 'kē',
    hsk: 3,
    category: 'containers',
    visualTag: 'Pohon & Tanaman',
    coreRule: 'Untuk tumbuhan yang berakar di tanah: pohon, rumput, sayuran utuh (kol/sawi).',
    mnemonic: 'Radikal 木 (pohon) di sisi kiri! Hafalkan duet maut bunyi sama (kē): 棵 ada 木 → POHON; 颗 ada 页 → BUTIR kecil (permen/bintang).',
    confusables: ['ke_small', 'duo', 'zuo', 'zhi_stick'],
    sentence: {
      zh: '公园里种着很多棵大树。',
      pinyin: 'Gōngyuán lǐ zhòngzhe hěnduō kē dàshù.',
      meaningId: 'Di dalam taman ditanam banyak sekali pohon besar.',
    },
    extraExamples: [
      { zh: '一棵小草', pinyin: 'yì kē xiǎocǎo', meaningId: 'sebatang rumput kecil', nounZh: '草' },
      { zh: '一棵白菜', pinyin: 'yì kē báicài', meaningId: 'sebonggol sawi putih', nounZh: '菜' },
    ],
  },
  {
    id: 'duo',
    hanzi: '朵',
    pinyin: 'duǒ',
    hsk: 4,
    category: 'containers',
    visualTag: 'Bunga & Awan',
    coreRule: 'Khusus untuk kuntum bunga yang mekar (花) dan gumpalan awan di langit (云).',
    mnemonic: 'Bentuk 几 di atas 木 (batang) seperti kelopak bunga mekar lembut di ujung tangkai — juga dipakai untuk awan empuk (一朵白云).',
    confusables: ['ke_tree', 'ke_small', 'zhi_stick', 'ge'],
    sentence: {
      zh: '花瓶里插着一朵漂亮的红花。',
      pinyin: 'Huāpíng lǐ chāzhe yì duǒ piàoliang de hónghuā.',
      meaningId: 'Di dalam vas terpasang sekuntum bunga merah yang cantik.',
    },
    extraExamples: [
      { zh: '一朵白云', pinyin: 'yì duǒ báiyún', meaningId: 'segumpal awan putih', nounZh: '云' },
      { zh: '两朵玫瑰', pinyin: 'liǎng duǒ méiguī', meaningId: 'dua kuntum mawar', nounZh: '花' },
    ],
  },

  // ── 5. TEMPAT, KARYA & FREKUENSI ──────────────────────────────────────────
  {
    id: 'jia',
    hanzi: '家',
    pinyin: 'jiā',
    hsk: 1,
    category: 'places_actions',
    visualTag: 'Toko, Restoran & Perusahaan',
    coreRule: 'Untuk tempat usaha, bisnis, atau lembaga layanan: restoran, toko, perusahaan, bank, rumah sakit, hotel.',
    mnemonic: '家 berarti "rumah/keluarga" — dalam budaya Tiongkok bisnis dimulai dari usaha keluarga, sehingga restoran & perusahaan dihitung pakai 家.',
    confusables: ['zuo', 'kou', 'ge', 'wei'],
    sentence: {
      zh: '学校旁边新开了一家饭店。',
      pinyin: 'Xuéxiào pángbiān xīnkāi le yì jiā fàndiàn.',
      meaningId: 'Di sebelah sekolah baru buka sebuah restoran.',
    },
    extraExamples: [
      { zh: '一家公司', pinyin: 'yì jiā gōngsī', meaningId: 'sebuah perusahaan', nounZh: '公司' },
      { zh: '一家医院', pinyin: 'yì jiā yīyuàn', meaningId: 'sebuah rumah sakit', nounZh: '医院' },
    ],
  },
  {
    id: 'zuo',
    hanzi: '座',
    pinyin: 'zuò',
    hsk: 3,
    category: 'places_actions',
    visualTag: 'Gunung & Bangunan Megah',
    coreRule: 'Untuk objek alam atau struktur raksasa yang berdiri kokoh tak berpindah: gunung, jembatan, kota, gedung tinggi, menara.',
    mnemonic: '广 (atap besar) + 坐 (duduk kokoh) — sesuatu yang "duduk" megah dan tak bergerak seperti gunung (一座山) dan jembatan (一座桥).',
    confusables: ['jia', 'ke_tree', 'ge', 'tiao'],
    sentence: {
      zh: '我们打算周末去爬那座山。',
      pinyin: 'Wǒmen dǎsuàn zhōumò qù pá nà zuò shān.',
      meaningId: 'Kami berencana akhir pekan ini pergi mendaki gunung itu.',
    },
    extraExamples: [
      { zh: '一座桥', pinyin: 'yí zuò qiáo', meaningId: 'sebuah jembatan', nounZh: '桥' },
      { zh: '一座城市', pinyin: 'yí zuò chéngshì', meaningId: 'sebuah kota', nounZh: '城市' },
    ],
  },
  {
    id: 'shou',
    hanzi: '首',
    pinyin: 'shǒu',
    hsk: 3,
    category: 'places_actions',
    visualTag: 'Lagu & Puisi',
    coreRule: 'Khusus untuk karya musik/lagu (歌) dan karya puisi/sajak (诗).',
    mnemonic: '首 berarti "kepala / judul pembuka" — lagu dan puisi klasik selalu dikenal dari bait pembukanya → 一首歌, 一首诗.',
    confusables: ['bu', 'feng', 'ben', 'zhi_stick'],
    sentence: {
      zh: '这首中文歌很好听！',
      pinyin: 'Zhè shǒu Zhōngwén gē hěn hǎotīng!',
      meaningId: 'Lagu Mandarin ini enak sekali didengar!',
    },
    extraExamples: [
      { zh: '一首诗', pinyin: 'yì shǒu shī', meaningId: 'sebuah puisi', nounZh: '诗' },
      { zh: '两首老歌', pinyin: 'liǎng shǒu lǎogē', meaningId: 'dua buah lagu lama', nounZh: '歌' },
    ],
  },
  {
    id: 'feng',
    hanzi: '封',
    pinyin: 'fēng',
    hsk: 3,
    category: 'places_actions',
    visualTag: 'Surat & Email',
    coreRule: 'Khusus untuk surat beramplop (信) maupun surat elektronik / email (电子邮件).',
    mnemonic: '封 berarti "menyegel". Ingat amplop kertas dengan segel lilin merah — meskipun sekarang digital (email), tetap memakai 封!',
    confusables: ['zhang', 'ben', 'shou', 'jian'],
    sentence: {
      zh: '我昨天收到了一封朋友的信。',
      pinyin: 'Wǒ zuótiān shōudào le yì fēng péngyou de xìn.',
      meaningId: 'Kemarin saya menerima sepucuk surat dari teman.',
    },
    extraExamples: [
      { zh: '一封电子邮件', pinyin: 'yì fēng diànzǐ yóujiàn', meaningId: 'sebuah email', nounZh: '电子邮件' },
    ],
  },
  {
    id: 'ci',
    hanzi: '次',
    pinyin: 'cì',
    hsk: 2,
    category: 'places_actions',
    visualTag: 'Frekuensi (Berapa Kali)',
    coreRule: 'Menghitung jumlah kejadian/frekuensi suatu aksi tanpa menekankan tuntas atau tidaknya (pernah pergi 2 kali, ujian 1 kali).',
    mnemonic: '次 = "urutan / kali kejadian". Kalau fokusnya hanya JUMLAH berapa kali terjadi (pernah ke Beijing 2 kali), pakai 次!',
    confusables: ['bian', 'ge', 'jian', 'kou'],
    sentence: {
      zh: '今年我参加了两次旅行。',
      pinyin: 'Jīnnián wǒ cānjiā le liǎng cì lǚxíng.',
      meaningId: 'Tahun ini saya mengikuti dua kali perjalanan wisata.',
    },
    extraExamples: [
      { zh: '去过三次', pinyin: 'qù guo sān cì', meaningId: 'pernah pergi tiga kali', nounZh: '去' },
      { zh: '第一次', pinyin: 'dì yí cì', meaningId: 'pertama kali', nounZh: '第' },
    ],
  },
  {
    id: 'bian',
    hanzi: '遍',
    pinyin: 'biàn',
    hsk: 3,
    category: 'places_actions',
    visualTag: 'Tuntas Awal s.d. Akhir',
    coreRule: 'Menghitung pengulangan aksi yang dijalankan TUNTAS dari awal sampai akhir (membaca 1x tamat, menonton utuh, mengulang penjelasan).',
    mnemonic: 'Radikal 辶 (berjalan menempuh rute penuh) — artinya menempuh proses utuh dari halaman pertama sampai akhir! "Tolong baca ulang 1x utuh" = 再读一遍.',
    confusables: ['ci', 'ben', 'bu', 'shou'],
    sentence: {
      zh: '这篇课文我认真读了一遍。',
      pinyin: 'Zhè piān kèwén wǒ rènzhēn dú le yí biàn.',
      meaningId: 'Teks pelajaran ini sudah saya baca dengan saksama satu kali tuntas.',
    },
    extraExamples: [
      { zh: '请再说一遍', pinyin: 'qǐng zài shuō yí biàn', meaningId: 'tolong ucapkan sekali lagi (lengkap)', nounZh: '说' },
      { zh: '看两遍电影', pinyin: 'kàn liǎng biàn diànyǐng', meaningId: 'menonton film 2 kali tamat', nounZh: '电影' },
    ],
  },
];

// ============================================================================
// 36 KARTU ILUSTRASI VISUAL (public/images/classifiers/<slug>.webp)
// ============================================================================

export const VISUAL_CARDS: ClassifierVisualItem[] = [
  // 张 (2)
  {
    id: 'vc_table',
    classifierId: 'zhang',
    imagePath: '/images/classifiers/table.webp',
    countZh: '一',
    countPinyin: 'yì',
    promptZh: '一 ___ 桌子',
    fullZh: '一张桌子',
    fullPinyin: 'yì zhāng zhuōzi',
    nounZh: '桌子',
    nounPinyin: 'zhuōzi',
    meaningId: 'Sebuah meja kayu',
    whyId: 'Meja memiliki permukaan lebar yang datar/rata → pakai 张 (zhāng).',
    fallbackGlyph: '🪑',
  },
  {
    id: 'vc_photo',
    classifierId: 'zhang',
    imagePath: '/images/classifiers/photo.webp',
    countZh: '两',
    countPinyin: 'liǎng',
    promptZh: '两 ___ 照片',
    fullZh: '两张照片',
    fullPinyin: 'liǎng zhāng zhàopiàn',
    nounZh: '照片',
    nounPinyin: 'zhàopiàn',
    meaningId: 'Dua lembar foto',
    whyId: 'Foto berbentuk lembaran kertas tipis & pipih → pakai 张 (zhāng).',
    fallbackGlyph: '🖼️',
  },
  // 条 (2)
  {
    id: 'vc_pants',
    classifierId: 'tiao',
    imagePath: '/images/classifiers/pants.svg',
    countZh: '一',
    countPinyin: 'yì',
    promptZh: '一 ___ 裤子',
    fullZh: '一条裤子',
    fullPinyin: 'yì tiáo kùzi',
    nounZh: '裤子',
    nounPinyin: 'kùzi',
    meaningId: 'Sehelai celana panjang',
    whyId: 'Celana bentuknya memanjang & lentur (bawahan) → pakai 条 (tiáo), bukan 件!',
    fallbackGlyph: '👖',
  },
  {
    id: 'vc_fish',
    classifierId: 'tiao',
    imagePath: '/images/classifiers/fish.svg',
    countZh: '一',
    countPinyin: 'yì',
    promptZh: '一 ___ 鱼',
    fullZh: '一条鱼',
    fullPinyin: 'yì tiáo yú',
    nounZh: '鱼',
    nounPinyin: 'yú',
    meaningId: 'Seekor ikan',
    whyId: 'Ikan bertubuh memanjang dan meliuk lentur di air → pakai 条 (tiáo), bukan 只!',
    fallbackGlyph: '🐟',
  },
  // 支 (1)
  {
    id: 'vc_pen',
    classifierId: 'zhi_stick',
    imagePath: '/images/classifiers/pen.svg',
    countZh: '一',
    countPinyin: 'yì',
    promptZh: '一 ___ 笔',
    fullZh: '一支笔',
    fullPinyin: 'yì zhī bǐ',
    nounZh: '笔',
    nounPinyin: 'bǐ',
    meaningId: 'Sebatang pulpen',
    whyId: 'Pulpen berbentuk ramping, panjang, dan kaku seperti batang → pakai 支 (zhī).',
    fallbackGlyph: '✒️',
  },
  // 把 (2)
  {
    id: 'vc_umbrella',
    classifierId: 'ba',
    imagePath: '/images/classifiers/umbrella.svg',
    countZh: '一',
    countPinyin: 'yì',
    promptZh: '一 ___ 雨伞',
    fullZh: '一把雨伞',
    fullPinyin: 'yì bǎ yǔsǎn',
    nounZh: '雨伞',
    nounPinyin: 'yǔsǎn',
    meaningId: 'Sebuah payung',
    whyId: 'Payung memiliki gagang melengkung untuk digenggam tangan → pakai 把 (bǎ).',
    fallbackGlyph: '☂️',
  },
  {
    id: 'vc_key',
    classifierId: 'ba',
    imagePath: '/images/classifiers/key.webp',
    countZh: '一',
    countPinyin: 'yì',
    promptZh: '一 ___ 钥匙',
    fullZh: '一把钥匙',
    fullPinyin: 'yì bǎ yàoshi',
    nounZh: '钥匙',
    nounPinyin: 'yàoshi',
    meaningId: 'Sebuah kunci',
    whyId: 'Kunci punya pegangan untuk diputar dengan jari/tangan → pakai 把 (bǎ).',
    fallbackGlyph: '🗝️',
  },
  // 本 (1)
  {
    id: 'vc_book',
    classifierId: 'ben',
    imagePath: '/images/classifiers/book.webp',
    countZh: '一',
    countPinyin: 'yì',
    promptZh: '一 ___ 书',
    fullZh: '一本书',
    fullPinyin: 'yì běn shū',
    nounZh: '书',
    nounPinyin: 'shū',
    meaningId: 'Sebuah buku',
    whyId: 'Buku berjilid rapi dan memiliki kumpulan halaman → pakai 本 (běn).',
    fallbackGlyph: '📕',
  },
  // 块 (1)
  {
    id: 'vc_cake',
    classifierId: 'kuai',
    imagePath: '/images/classifiers/cake.webp',
    countZh: '一',
    countPinyin: 'yí',
    promptZh: '一 ___ 蛋糕',
    fullZh: '一块蛋糕',
    fullPinyin: 'yí kuài dàngāo',
    nounZh: '蛋糕',
    nounPinyin: 'dàngāo',
    meaningId: 'Sepotong kue',
    whyId: 'Kue ini berupa satu potongan/bongkahan padat → pakai 块 (kuài).',
    fallbackGlyph: '🍰',
  },
  // 颗 (1)
  {
    id: 'vc_candy',
    classifierId: 'ke_small',
    imagePath: '/images/classifiers/candy.svg',
    countZh: '一',
    countPinyin: 'yì',
    promptZh: '一 ___ 糖',
    fullZh: '一颗糖',
    fullPinyin: 'yì kē táng',
    nounZh: '糖',
    nounPinyin: 'táng',
    meaningId: 'Sebutir permen',
    whyId: 'Permen berukuran kecil dan bulat seperti butiran → pakai 颗 (kē).',
    fallbackGlyph: '🍬',
  },
  // 个 (1)
  {
    id: 'vc_apple',
    classifierId: 'ge',
    imagePath: '/images/classifiers/apple.svg',
    countZh: '一',
    countPinyin: 'yí',
    promptZh: '一 ___ 苹果',
    fullZh: '一个苹果',
    fullPinyin: 'yí gè píngguǒ',
    nounZh: '苹果',
    nounPinyin: 'píngguǒ',
    meaningId: 'Satu buah apel',
    whyId: 'Buah berukuran sedang seperti apel memakai klasifier umum 个 (gè).',
    fallbackGlyph: '🍎',
  },
  // 位 (1)
  {
    id: 'vc_teacher',
    classifierId: 'wei',
    imagePath: '/images/classifiers/teacher.svg',
    countZh: '一',
    countPinyin: 'yí',
    promptZh: '一 ___ 老师',
    fullZh: '一位老师',
    fullPinyin: 'yí wèi lǎoshī',
    nounZh: '老师',
    nounPinyin: 'lǎoshī',
    meaningId: 'Seorang guru (sopan)',
    whyId: 'Menyebut guru dengan sopan dan penuh hormat memakai 位 (wèi).',
    fallbackGlyph: '👩‍🏫',
  },
  // 口 (1)
  {
    id: 'vc_family',
    classifierId: 'kou',
    imagePath: '/images/classifiers/family.webp',
    countZh: '四',
    countPinyin: 'sì',
    promptZh: '四 ___ 人',
    fullZh: '四口人',
    fullPinyin: 'sì kǒu rén',
    nounZh: '人',
    nounPinyin: 'rén',
    meaningId: 'Keluarga 4 orang',
    whyId: 'Menghitung jumlah anggota keluarga dalam satu rumah memakai 口 (kǒu).',
    fallbackGlyph: '👨‍👩‍👧‍👦',
  },
  // 只 (2)
  {
    id: 'vc_cat',
    classifierId: 'zhi_animal',
    imagePath: '/images/classifiers/cat.webp',
    countZh: '一',
    countPinyin: 'yì',
    promptZh: '一 ___ 猫',
    fullZh: '一只猫',
    fullPinyin: 'yì zhī māo',
    nounZh: '猫',
    nounPinyin: 'māo',
    meaningId: 'Seekor kucing',
    whyId: 'Kucing adalah hewan kecil–sedang → klasifier utamanya 只 (zhī).',
    fallbackGlyph: '🐱',
  },
  {
    id: 'vc_bird',
    classifierId: 'zhi_animal',
    imagePath: '/images/classifiers/bird.svg',
    countZh: '两',
    countPinyin: 'liǎng',
    promptZh: '两 ___ 鸟',
    fullZh: '两只鸟',
    fullPinyin: 'liǎng zhī niǎo',
    nounZh: '鸟',
    nounPinyin: 'niǎo',
    meaningId: 'Dua ekor burung',
    whyId: 'Burung dan unggas memakai 只 (zhī), dan angka 2 sebelum klasifier memakai 两!',
    fallbackGlyph: '🐦',
  },
  // 头 (1)
  {
    id: 'vc_cow',
    classifierId: 'tou',
    imagePath: '/images/classifiers/cow.svg',
    countZh: '一',
    countPinyin: 'yì',
    promptZh: '一 ___ 牛',
    fullZh: '一头牛',
    fullPinyin: 'yì tóu niú',
    nounZh: '牛',
    nounPinyin: 'niú',
    meaningId: 'Seekor sapi',
    whyId: 'Sapi adalah hewan ternak bertubuh besar → dihitung per kepala dengan 头 (tóu).',
    fallbackGlyph: '🐄',
  },
  // 匹 (1)
  {
    id: 'vc_horse',
    classifierId: 'pi',
    imagePath: '/images/classifiers/horse.svg',
    countZh: '一',
    countPinyin: 'yì',
    promptZh: '一 ___ 马',
    fullZh: '一匹马',
    fullPinyin: 'yì pǐ mǎ',
    nounZh: '马',
    nounPinyin: 'mǎ',
    meaningId: 'Seekor kuda',
    whyId: 'Kuda memiliki klasifier khusus yang sangat ikonik: 匹 (pǐ).',
    fallbackGlyph: '🐴',
  },
  // 件 (2)
  {
    id: 'vc_shirt',
    classifierId: 'jian',
    imagePath: '/images/classifiers/shirt.svg',
    countZh: '一',
    countPinyin: 'yí',
    promptZh: '一 ___ 衣服',
    fullZh: '一件衣服',
    fullPinyin: 'yí jiàn yīfu',
    nounZh: '衣服',
    nounPinyin: 'yīfu',
    meaningId: 'Sehelai baju / kemeja',
    whyId: 'Pakaian atasan (kemeja, jaket, kaos) memakai 件 (jiàn), beda dengan celana (条).',
    fallbackGlyph: '👔',
  },
  {
    id: 'vc_luggage',
    classifierId: 'jian',
    imagePath: '/images/classifiers/luggage.webp',
    countZh: '一',
    countPinyin: 'yí',
    promptZh: '一 ___ 行李',
    fullZh: '一件行李',
    fullPinyin: 'yí jiàn xíngli',
    nounZh: '行李',
    nounPinyin: 'xíngli',
    meaningId: 'Satu buah koper / bagasi',
    whyId: 'Koper atau barang bagasi (行李) dihitung per potong barang dengan 件 (jiàn).',
    fallbackGlyph: '🧳',
  },
  // 双 (2)
  {
    id: 'vc_shoes',
    classifierId: 'shuang',
    imagePath: '/images/classifiers/shoes.webp',
    countZh: '一',
    countPinyin: 'yì',
    promptZh: '一 ___ 鞋',
    fullZh: '一双鞋',
    fullPinyin: 'yì shuāng xié',
    nounZh: '鞋',
    nounPinyin: 'xié',
    meaningId: 'Sepasang sepatu',
    whyId: 'Sepatu kiri dan kanan lengkap berpasangan → pakai 双 (shuāng).',
    fallbackGlyph: '👟',
  },
  {
    id: 'vc_chopsticks',
    classifierId: 'shuang',
    imagePath: '/images/classifiers/chopsticks.svg',
    countZh: '一',
    countPinyin: 'yì',
    promptZh: '一 ___ 筷子',
    fullZh: '一双筷子',
    fullPinyin: 'yì shuāng kuàizi',
    nounZh: '筷子',
    nounPinyin: 'kuàizi',
    meaningId: 'Sepasang sumpit',
    whyId: 'Sumpit selalu dipakai berpasangan dua batang → pakai 双 (shuāng).',
    fallbackGlyph: '🥢',
  },
  // 辆 (1)
  {
    id: 'vc_car',
    classifierId: 'liang',
    imagePath: '/images/classifiers/car.svg',
    countZh: '一',
    countPinyin: 'yí',
    promptZh: '一 ___ 汽车',
    fullZh: '一辆汽车',
    fullPinyin: 'yí liàng qìchē',
    nounZh: '汽车',
    nounPinyin: 'qìchē',
    meaningId: 'Sebuah mobil',
    whyId: 'Mobil adalah kendaraan darat beroda → pakai 辆 (liàng, beradikal 车).',
    fallbackGlyph: '🚗',
  },
  // 台 (1)
  {
    id: 'vc_laptop',
    classifierId: 'tai',
    imagePath: '/images/classifiers/laptop.svg',
    countZh: '一',
    countPinyin: 'yì',
    promptZh: '一 ___ 电脑',
    fullZh: '一台电脑',
    fullPinyin: 'yì tái diànnǎo',
    nounZh: '电脑',
    nounPinyin: 'diànnǎo',
    meaningId: 'Sebuah laptop / komputer',
    whyId: 'Komputer/laptop adalah perangkat mesin elektronik → pakai 台 (tái).',
    fallbackGlyph: '💻',
  },
  // 部 (1)
  {
    id: 'vc_movie',
    classifierId: 'bu',
    imagePath: '/images/classifiers/movie.svg',
    countZh: '一',
    countPinyin: 'yí',
    promptZh: '一 ___ 电影',
    fullZh: '一部电影',
    fullPinyin: 'yí bù diànyǐng',
    nounZh: '电影',
    nounPinyin: 'diànyǐng',
    meaningId: 'Sebuah film',
    whyId: 'Karya film, drama, dan ponsel memakai 部 (bù).',
    fallbackGlyph: '🎬',
  },
  // 杯 (1)
  {
    id: 'vc_tea_cup',
    classifierId: 'bei',
    imagePath: '/images/classifiers/tea_cup.webp',
    countZh: '一',
    countPinyin: 'yì',
    promptZh: '一 ___ 茶',
    fullZh: '一杯茶',
    fullPinyin: 'yì bēi chá',
    nounZh: '茶',
    nounPinyin: 'chá',
    meaningId: 'Secangkir teh hangat',
    whyId: 'Minuman yang disajikan di dalam cangkir/gelas memakai 杯 (bēi).',
    fallbackGlyph: '🍵',
  },
  // 碗 (1)
  {
    id: 'vc_noodle_bowl',
    classifierId: 'wan',
    imagePath: '/images/classifiers/noodle_bowl.webp',
    countZh: '一',
    countPinyin: 'yì',
    promptZh: '一 ___ 面条',
    fullZh: '一碗面条',
    fullPinyin: 'yì wǎn miàntiáo',
    nounZh: '面条',
    nounPinyin: 'miàntiáo',
    meaningId: 'Semangkuk mie',
    whyId: 'Mie kuah/nasi yang diwadahi dalam mangkuk dalam memakai 碗 (wǎn).',
    fallbackGlyph: '🍜',
  },
  // 瓶 (1)
  {
    id: 'vc_water_bottle',
    classifierId: 'ping',
    imagePath: '/images/classifiers/water_bottle.webp',
    countZh: '一',
    countPinyin: 'yì',
    promptZh: '一 ___ 水',
    fullZh: '一瓶水',
    fullPinyin: 'yì píng shuǐ',
    nounZh: '水',
    nounPinyin: 'shuǐ',
    meaningId: 'Sebotol air',
    whyId: 'Air di dalam kemasan botol bertutup memakai 瓶 (píng).',
    fallbackGlyph: '🧴',
  },
  // 盘 (1)
  {
    id: 'vc_dumpling_plate',
    classifierId: 'pan',
    imagePath: '/images/classifiers/dumpling_plate.svg',
    countZh: '一',
    countPinyin: 'yì',
    promptZh: '一 ___ 饺子',
    fullZh: '一盘饺子',
    fullPinyin: 'yì pán jiǎozi',
    nounZh: '饺子',
    nounPinyin: 'jiǎozi',
    meaningId: 'Sepiring pangsit (jiaozi)',
    whyId: 'Makanan yang ditata di atas piring datar memakai 盘 (pán).',
    fallbackGlyph: '🥟',
  },
  // 棵 (1)
  {
    id: 'vc_tree',
    classifierId: 'ke_tree',
    imagePath: '/images/classifiers/tree.svg',
    countZh: '一',
    countPinyin: 'yì',
    promptZh: '一 ___ 树',
    fullZh: '一棵树',
    fullPinyin: 'yì kē shù',
    nounZh: '树',
    nounPinyin: 'shù',
    meaningId: 'Sebatang pohon',
    whyId: 'Pohon dan tumbuhan berakar memakai 棵 (kē, beradikal 木 = kayu).',
    fallbackGlyph: '🌳',
  },
  // 朵 (1)
  {
    id: 'vc_flower',
    classifierId: 'duo',
    imagePath: '/images/classifiers/flower.svg',
    countZh: '一',
    countPinyin: 'yì',
    promptZh: '一 ___ 花',
    fullZh: '一朵花',
    fullPinyin: 'yì duǒ huā',
    nounZh: '花',
    nounPinyin: 'huā',
    meaningId: 'Sekuntum bunga',
    whyId: 'Kuntum bunga yang mekar (dan awan) memakai 朵 (duǒ).',
    fallbackGlyph: '🌺',
  },
  // 家 (1)
  {
    id: 'vc_restaurant',
    classifierId: 'jia',
    imagePath: '/images/classifiers/restaurant.webp',
    countZh: '一',
    countPinyin: 'yì',
    promptZh: '一 ___ 饭店',
    fullZh: '一家饭店',
    fullPinyin: 'yì jiā fàndiàn',
    nounZh: '饭店',
    nounPinyin: 'fàndiàn',
    meaningId: 'Sebuah restoran / kedai',
    whyId: 'Restoran, toko, dan perusahaan sebagai tempat usaha memakai 家 (jiā).',
    fallbackGlyph: '🏮',
  },
  // 座 (1)
  {
    id: 'vc_mountain',
    classifierId: 'zuo',
    imagePath: '/images/classifiers/mountain.webp',
    countZh: '一',
    countPinyin: 'yí',
    promptZh: '一 ___ 山',
    fullZh: '一座山',
    fullPinyin: 'yí zuò shān',
    nounZh: '山',
    nounPinyin: 'shān',
    meaningId: 'Sebuah gunung',
    whyId: 'Gunung dan bangunan megah tak berpindah memakai 座 (zuò).',
    fallbackGlyph: '⛰️',
  },
  // 首 (1)
  {
    id: 'vc_song',
    classifierId: 'shou',
    imagePath: '/images/classifiers/song.svg',
    countZh: '一',
    countPinyin: 'yì',
    promptZh: '一 ___ 歌',
    fullZh: '一首歌',
    fullPinyin: 'yì shǒu gē',
    nounZh: '歌',
    nounPinyin: 'gē',
    meaningId: 'Sebuah lagu',
    whyId: 'Karya lagu dan puisi secara khusus memakai 首 (shǒu).',
    fallbackGlyph: '🎵',
  },
  // 封 (1)
  {
    id: 'vc_letter',
    classifierId: 'feng',
    imagePath: '/images/classifiers/letter.svg',
    countZh: '一',
    countPinyin: 'yì',
    promptZh: '一 ___ 信',
    fullZh: '一封信',
    fullPinyin: 'yì fēng xìn',
    nounZh: '信',
    nounPinyin: 'xìn',
    meaningId: 'Sepucuk surat',
    whyId: 'Surat beramplop maupun email memakai 封 (fēng = tersegel).',
    fallbackGlyph: '✉️',
  },
  // 次 (1)
  {
    id: 'vc_travel_stamp',
    classifierId: 'ci',
    imagePath: '/images/classifiers/travel_stamp.svg',
    countZh: '两',
    countPinyin: 'liǎng',
    promptZh: '两 ___ 旅行',
    fullZh: '两次旅行',
    fullPinyin: 'liǎng cì lǚxíng',
    nounZh: '旅行',
    nounPinyin: 'lǚxíng',
    meaningId: 'Dua kali perjalanan wisata',
    whyId: 'Menghitung frekuensi berapa kali kejadian (tanpa fokus awal–akhir) memakai 次 (cì).',
    fallbackGlyph: '✈️',
  },
  // 遍 (1)
  {
    id: 'vc_replay_book',
    classifierId: 'bian',
    imagePath: '/images/classifiers/replay_book.svg',
    countZh: '一',
    countPinyin: 'yí',
    promptZh: '读一 ___',
    fullZh: '读一遍',
    fullPinyin: 'dú yí biàn',
    nounZh: '读',
    nounPinyin: 'dú',
    meaningId: 'Membaca sekali tuntas awal–akhir',
    whyId: 'Menekankan aksi selesai utuh dari awal sampai akhir memakai 遍 (biàn), beda dengan 次!',
    fallbackGlyph: '🔁',
  },
];

// ============================================================================
// 10 PASANGAN JEBAKAN ("JANGAN TERTUKAR!") — UNTUK MATERI & MODE DUEL JEBAKAN
// ============================================================================

export const CONTRAST_DUEL_PAIRS: ContrastDuelPair[] = [
  {
    id: 'duel_jian_tiao',
    title: '件 (jiàn) vs 条 (tiáo)',
    classifierIds: ['jian', 'tiao'],
    summary: 'Pakaian ATASAN & koper pakai 件 · BAWAHAN (celana/rok) & benda panjang lentur pakai 条',
    tip: 'Atas = 件 (一件衣服), Bawah = 条 (一条裤子)!',
  },
  {
    id: 'duel_zhi_tiao',
    title: '只 (zhī) vs 条 (tiáo)',
    classifierIds: ['zhi_animal', 'tiao'],
    summary: 'Hewan kecil berkaki/bersayap (kucing, burung) pakai 只 · Hewan panjang meliuk (ikan, ular) pakai 条',
    tip: 'Kucing/Burung = 只 (一只猫), Ikan = 条 (一条鱼).',
  },
  {
    id: 'duel_ke_ke',
    title: '棵 (kē) vs 颗 (kē)',
    classifierIds: ['ke_tree', 'ke_small'],
    summary: 'Bunyi sama persis! 棵 (radikal 木) = pohon/tanaman · 颗 (radikal 页) = butir bulat kecil (permen/bintang)',
    tip: 'Lihat sebelah kiri: ada kayu 木 → pohon (棵); tidak ada 木 → butiran kecil (颗).',
  },
  {
    id: 'duel_zhang_ben',
    title: '张 (zhāng) vs 本 (běn)',
    classifierIds: ['zhang', 'ben'],
    summary: 'Lembaran tunggal/pipih (foto, kertas, meja) pakai 张 · Kumpulan halaman berjilid (buku, kamus) pakai 本',
    tip: '1 lembar = 张 (一张照片), sudah dijilid tebal = 本 (一本书).',
  },
  {
    id: 'duel_ba_zhi',
    title: '把 (bǎ) vs 支 (zhī)',
    classifierIds: ['ba', 'zhi_stick'],
    summary: 'Benda bergagang/pegangan (payung, kunci, kursi) pakai 把 · Benda ramping panjang kaku (pulpen, pensil) pakai 支',
    tip: 'Ada gagang genggam = 把 (一把雨伞), ramping seperti tongkat kecil = 支 (一支笔).',
  },
  {
    id: 'duel_zhi_shuang',
    title: '只 (zhī) vs 双 (shuāng)',
    classifierIds: ['zhi_animal', 'shuang'],
    summary: 'Sepasang lengkap kiri–kanan pakai 双 · Hanya 1 sebelah saja pakai 只',
    tip: 'Sepasang sepatu = 一双鞋, cuma ketemu sebelah = 一只鞋.',
  },
  {
    id: 'duel_tai_bu',
    title: '台 (tái) vs 部 (bù)',
    classifierIds: ['tai', 'bu'],
    summary: 'Mesin/elektronik meja (laptop, TV, AC) pakai 台 · Karya film, novel & ponsel pakai 部',
    tip: 'Laptop/TV = 台 (一台电脑), Film/HP = 部 (一部电影).',
  },
  {
    id: 'duel_ci_bian',
    title: '次 (cì) vs 遍 (biàn)',
    classifierIds: ['ci', 'bian'],
    summary: '次 = sekadar menghitung berapa kali terjadi · 遍 = menekankan tuntas penuh dari awal sampai akhir',
    tip: 'Pernah wisata 2 kali = 两次旅行; baca tuntas 1x awal–akhir = 读一遍.',
  },
  {
    id: 'duel_ge_wei',
    title: '位 (wèi) vs 口 (kǒu)',
    classifierIds: ['wei', 'kou'],
    summary: '位 = menyebut orang secara sopan/hormat (guru, tamu) · 口 = jumlah anggota keluarga serumah',
    tip: 'Seorang guru = 一位老师, keluarga 4 orang = 四口人.',
  },
  {
    id: 'duel_bei_wan',
    title: '杯 (bēi) vs 碗 (wǎn)',
    classifierIds: ['bei', 'wan'],
    summary: '杯 = cangkir/gelas untuk minuman · 碗 = mangkuk untuk makanan/mie/nasi/sup',
    tip: 'Teh/kopi = 一杯茶, mie/nasi = 一碗面条.',
  },
  {
    id: 'duel_tou_pi',
    title: '头 (tóu) vs 匹 (pǐ)',
    classifierIds: ['tou', 'pi'],
    summary: '头 = hewan ternak besar (sapi, babi, gajah) · 匹 = eksklusif untuk kuda',
    tip: 'Sapi = 一头牛, Kuda = 一匹马.',
  },
];

// ============================================================================
// LOOKUP & QUIZ GENERATOR HELPERS
// ============================================================================

export const CLASSIFIER_BY_ID: Record<string, ClassifierItem> = Object.fromEntries(
  CLASSIFIERS.map((c) => [c.id, c])
);

export function getVisualCardsForClassifier(classifierId: string): ClassifierVisualItem[] {
  return VISUAL_CARDS.filter((v) => v.classifierId === classifierId);
}

export function getContrastPairsForClassifier(classifierId: string): ContrastDuelPair[] {
  return CONTRAST_DUEL_PAIRS.filter((p) => p.classifierIds.includes(classifierId));
}

export function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export type ClassifierQuizMode = 'image_to_cl' | 'cl_to_image' | 'duel_traps';
export type ClassifierQuizScope = 'all' | 'hsk12' | 'hsk123' | 'weak' | string; // string = single classifierId

export interface ImageToClassifierQuestion {
  kind: 'image_to_cl';
  card: ClassifierVisualItem;
  correct: ClassifierItem;
  options: ClassifierItem[];
  duelTip?: string;
}

export interface ClassifierToImageQuestion {
  kind: 'cl_to_image';
  target: ClassifierItem;
  correctCard: ClassifierVisualItem;
  options: ClassifierVisualItem[];
}

export type ClassifierQuestion = ImageToClassifierQuestion | ClassifierToImageQuestion;

function filterClassifiersByScope(scope: ClassifierQuizScope, weakIds: string[]): ClassifierItem[] {
  if (scope === 'hsk12') return CLASSIFIERS.filter((c) => c.hsk <= 2);
  if (scope === 'hsk123') return CLASSIFIERS.filter((c) => c.hsk <= 3);
  if (scope === 'weak') {
    const weakSet = new Set(weakIds);
    const list = CLASSIFIERS.filter((c) => weakSet.has(c.id));
    return list.length >= 2 ? list : CLASSIFIERS;
  }
  if (scope !== 'all' && CLASSIFIER_BY_ID[scope]) {
    // Fokus 1 klasifier + pasangan confusable-nya supaya benar-benar melatih pembedaan!
    const main = CLASSIFIER_BY_ID[scope];
    const related = main.confusables
      .map((id) => CLASSIFIER_BY_ID[id])
      .filter((c): c is ClassifierItem => Boolean(c));
    return [main, ...related.slice(0, 3)];
  }
  return CLASSIFIERS;
}

function pickSmartDistractors(
  correct: ClassifierItem,
  pool: ClassifierItem[],
  count: number,
  excludeIds: string[] = []
): ClassifierItem[] {
  const chosen: ClassifierItem[] = [];
  const used = new Set<string>([correct.id, ...excludeIds]);

  // 1. Prioritaskan confusables yang memang sering tertukar
  for (const confId of shuffleArray(correct.confusables)) {
    if (chosen.length >= count) break;
    const item = CLASSIFIER_BY_ID[confId];
    if (item && !used.has(item.id)) {
      chosen.push(item);
      used.add(item.id);
    }
  }

  // 2. Lengkapi dari pool jika masih kurang
  for (const item of shuffleArray(pool)) {
    if (chosen.length >= count) break;
    if (!used.has(item.id)) {
      chosen.push(item);
      used.add(item.id);
    }
  }

  // 3. Fallback dari seluruh daftar
  for (const item of shuffleArray(CLASSIFIERS)) {
    if (chosen.length >= count) break;
    if (!used.has(item.id)) {
      chosen.push(item);
      used.add(item.id);
    }
  }

  return chosen;
}

function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

/**
 * Bangun 10 soal terkurasi untuk mode yang dipilih, memprioritaskan klasifier lemah.
 */
export function buildClassifierQuiz(
  mode: ClassifierQuizMode,
  scope: ClassifierQuizScope,
  weakIds: string[] = [],
  questionCount = 10
): ClassifierQuestion[] {
  const weakSet = new Set(weakIds);

  if (mode === 'duel_traps') {
    const allowedSet = new Set(filterClassifiersByScope(scope, weakIds).map((c) => c.id));
    const eligiblePairs = CONTRAST_DUEL_PAIRS.filter(
      (p) => allowedSet.has(p.classifierIds[0]) || allowedSet.has(p.classifierIds[1])
    );
    const pairs = shuffleArray(eligiblePairs.length > 0 ? eligiblePairs : CONTRAST_DUEL_PAIRS);

    // Urutkan pasangan yang mengandung weak classifier lebih dulu
    pairs.sort((a, b) => {
      const aWeak = (weakSet.has(a.classifierIds[0]) ? 1 : 0) + (weakSet.has(a.classifierIds[1]) ? 1 : 0);
      const bWeak = (weakSet.has(b.classifierIds[0]) ? 1 : 0) + (weakSet.has(b.classifierIds[1]) ? 1 : 0);
      return bWeak - aWeak;
    });

    const out: ClassifierQuestion[] = [];
    for (const pair of pairs) {
      if (out.length >= questionCount) break;
      const [idA, idB] = pair.classifierIds;
      const clA = CLASSIFIER_BY_ID[idA];
      const clB = CLASSIFIER_BY_ID[idB];
      if (!clA || !clB) continue;

      const cardsA = shuffleArray(getVisualCardsForClassifier(idA));
      const cardsB = shuffleArray(getVisualCardsForClassifier(idB));

      // Bergantian soal A lalu soal B agar pola kontrasnya langsung tertanam!
      for (const [cl, cards] of [
        [clA, cardsA],
        [clB, cardsB],
      ] as [ClassifierItem, ClassifierVisualItem[]][]) {
        if (out.length >= questionCount || cards.length === 0) break;
        const other = cl.id === clA.id ? clB : clA;
        const extraDistractors = pickSmartDistractors(
          cl,
          CLASSIFIERS,
          2,
          [other.id]
        );
        const options = shuffleArray(dedupeById([cl, other, ...extraDistractors]));
        out.push({
          kind: 'image_to_cl',
          card: cards[0],
          correct: cl,
          options,
          duelTip: `${pair.title} — ${pair.tip}`,
        });
      }
    }
    return out;
  }

  const scopedClassifiers = filterClassifiersByScope(scope, weakIds);
  const scopedIds = new Set(scopedClassifiers.map((c) => c.id));
  const candidateCards = VISUAL_CARDS.filter((vc) => scopedIds.has(vc.classifierId));

  // Jika fokus satu klasifier, pastikan kartu utamanya muncul beberapa kali diselingi confusable
  const weightedCards = [...candidateCards].sort((a, b) => {
    const aPriority = (a.classifierId === scope ? 3 : 0) + (weakSet.has(a.classifierId) ? 2 : 0) + Math.random();
    const bPriority = (b.classifierId === scope ? 3 : 0) + (weakSet.has(b.classifierId) ? 2 : 0) + Math.random();
    return bPriority - aPriority;
  });

  if (mode === 'image_to_cl') {
    const picked = weightedCards.slice(0, Math.min(questionCount, weightedCards.length));
    return picked.map((card) => {
      const correct = CLASSIFIER_BY_ID[card.classifierId];
      const distractors = pickSmartDistractors(correct, scopedClassifiers, 3);
      return {
        kind: 'image_to_cl',
        card,
        correct,
        options: shuffleArray(dedupeById([correct, ...distractors])),
      };
    });
  }

  // Mode 2: cl_to_image (1 Klasifier → Pilih 1 dari 4 Gambar Benda)
  const picked = weightedCards.slice(0, Math.min(questionCount, weightedCards.length));
  return picked.map((correctCard) => {
    const target = CLASSIFIER_BY_ID[correctCard.classifierId];
    // Distraktor gambar harus berasal dari klasifier yang BERBEDA (diutamakan confusable)
    const distractorClIds = pickSmartDistractors(target, scopedClassifiers, 3).map((c) => c.id);
    const distractorCards: ClassifierVisualItem[] = [];
    const usedClIds = new Set<string>([target.id]);

    for (const clId of distractorClIds) {
      const cards = shuffleArray(getVisualCardsForClassifier(clId));
      if (cards[0] && !usedClIds.has(clId)) {
        distractorCards.push(cards[0]);
        usedClIds.add(clId);
      }
    }
    // Fallback jika kurang dari 3
    for (const vc of shuffleArray(VISUAL_CARDS)) {
      if (distractorCards.length >= 3) break;
      if (!usedClIds.has(vc.classifierId)) {
        distractorCards.push(vc);
        usedClIds.add(vc.classifierId);
      }
    }

    return {
      kind: 'cl_to_image',
      target,
      correctCard,
      options: shuffleArray([correctCard, ...distractorCards]),
    };
  });
}
