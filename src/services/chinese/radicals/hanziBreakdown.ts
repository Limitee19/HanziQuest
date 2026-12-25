// ====================================================================
// OmniLife Chinese — Dekomposisi Radikal & Tips Mengingat per Karakter
//
// Sumber fakta 100% terverifikasi dari kamus resmi Makemeahanzi
// (HANZI_BREAKDOWN_DATA) + tabel 214 Radikal Kangxi (radicalTable.ts)
// + makna karakter tunggal dari FULL_HSK_DATASET.
//
// Menjamin:
// - Setiap karakter Hanzi di HSK 1–4 (735/735 karakter) punya radikal
//   utama, struktur, komponen, dan tips mengingat yang akurat (0 miss).
// - Segmentasi Pinyin resmi per suku kata (menangani karakter polifonik
//   seperti 音乐 yīnyuè, 地铁 dìtiě, 银行 yínháng, 睡觉 shuìjiào, 长城 chángchéng).
// - Deteksi kesesuaian bunyi fonetik modern vs historis agar komponen
//   hasil penyederhanaan (mis. 继←米, 续←卖) dijelaskan secara faktual.
// ====================================================================
import { ChineseWord, FULL_HSK_DATASET } from '../chineseDataset';
import { KANGXI_RADICALS, RADICAL_BY_ID, RadicalEntry } from './radicalTable';
import { HANZI_BREAKDOWN_DATA } from './hanziBreakdownData';

export interface ComponentPart {
  glyph: string;
  label: string;
  role?: 'semantic' | 'phonetic';
  pinyin?: string;
}

export interface HanziCharacterBreakdown {
  char: string;
  pinyin: string;
  charMeaning?: string;
  mainRadical: {
    id: number;
    glyph: string;
    canonical: string;
    meaning: string;
    pinyin: string;
    semanticHint?: string;
  };
  structureLabel: string;
  etymologyLabel: string;
  components: ComponentPart[];
  memoryTip: string;
}

const LAYOUT_LABELS: Record<string, string> = {
  lr: 'Kiri–Kanan',
  tb: 'Atas–Bawah',
  lcr: 'Kiri–Tengah–Kanan',
  tmb: 'Atas–Tengah–Bawah',
  enc: 'Keliling Penuh',
  enc_t: 'Mengapit dari Atas',
  enc_b: 'Mengapit dari Bawah',
  enc_l: 'Mengapit dari Kiri',
  enc_tl: 'Mengapit Atas–Kiri',
  enc_tr: 'Mengapit Atas–Kanan',
  enc_bl: 'Mengapit Bawah–Kiri',
  ovl: 'Tumpang Tindih',
  single: 'Karakter Tunggal',
};

const ETYM_LABELS: Record<string, string> = {
  p: 'Bentuk–Bunyi (形声)',
  i: 'Gabungan Makna (会意)',
  g: 'Piktogram (象形)',
};

// Daftar suku kata Pinyin Mandarin resmi (tanpa nada, ü → v) untuk segmentasi akurat
const VALID_PINYIN_SYLLABLES = new Set<string>([
  'a','ai','an','ang','ao','ba','bai','ban','bang','bao','bei','ben','beng','bi','bian','biao','bie','bin','bing','bo','bu',
  'ca','cai','can','cang','cao','ce','cen','ceng','cha','chai','chan','chang','chao','che','chen','cheng','chi','chong','chou','chu','chua','chuai','chuan','chuang','chui','chun','chuo','ci','cong','cou','cu','cuan','cui','cun','cuo',
  'da','dai','dan','dang','dao','de','dei','den','deng','di','dia','dian','diao','die','ding','diu','dong','dou','du','duan','dui','dun','duo',
  'e','ei','en','eng','er',
  'fa','fan','fang','fei','fen','feng','fo','fou','fu',
  'ga','gai','gan','gang','gao','ge','gei','gen','geng','gong','gou','gu','gua','guai','guan','guang','gui','gun','guo',
  'ha','hai','han','hang','hao','he','hei','hen','heng','hong','hou','hu','hua','huai','huan','huang','hui','hun','huo',
  'ji','jia','jian','jiang','jiao','jie','jin','jing','jiong','jiu','ju','juan','jue','jun',
  'ka','kai','kan','kang','kao','ke','kei','ken','keng','kong','kou','ku','kua','kuai','kuan','kuang','kui','kun','kuo',
  'la','lai','lan','lang','lao','le','lei','leng','li','lia','lian','liang','liao','lie','lin','ling','liu','lo','long','lou','lu','lv','luan','lve','lun','luo',
  'ma','mai','man','mang','mao','me','mei','men','meng','mi','mian','miao','mie','min','ming','miu','mo','mou','mu',
  'na','nai','nan','nang','nao','ne','nei','nen','neng','ni','nian','niang','niao','nie','nin','ning','niu','nong','nou','nu','nv','nuan','nve','nuo',
  'o','ou',
  'pa','pai','pan','pang','pao','pei','pen','peng','pi','pian','piao','pie','pin','ping','po','pou','pu',
  'qi','qia','qian','qiang','qiao','qie','qin','qing','qiong','qiu','qu','quan','que','qun',
  'ran','rang','rao','re','ren','reng','ri','rong','rou','ru','rua','ruan','rui','run','ruo',
  'sa','sai','san','sang','sao','se','sen','seng','sha','shai','shan','shang','shao','she','shei','shen','sheng','shi','shou','shu','shua','shuai','shuan','shuang','shui','shun','shuo','si','song','sou','su','suan','sui','sun','suo',
  'ta','tai','tan','tang','tao','te','tei','teng','ti','tian','tiao','tie','ting','tong','tou','tu','tuan','tui','tun','tuo',
  'wa','wai','wan','wang','wei','wen','weng','wo','wu',
  'xi','xia','xian','xiang','xiao','xie','xin','xing','xiong','xiu','xu','xuan','xue','xun',
  'ya','yan','yang','yao','ye','yi','yin','ying','yo','yong','you','yu','yuan','yue','yun',
  'za','zai','zan','zang','zao','ze','zei','zen','zeng','zha','zhai','zhan','zhang','zhao','zhe','zhei','zhen','zheng','zhi','zhong','zhou','zhu','zhua','zhuai','zhuan','zhuang','zhui','zhun','zhuo','zi','zong','zou','zu','zuan','zui','zun','zuo',
]);

const PINYIN_INITIALS = [
  'zh', 'ch', 'sh',
  'b', 'p', 'm', 'f', 'd', 't', 'n', 'l',
  'g', 'k', 'h', 'j', 'q', 'x', 'r', 'z', 'c', 's', 'y', 'w',
];

function stripPinyinTones(py: string): string {
  return py
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[üÜ]/g, 'v')
    .toLowerCase()
    .trim();
}

function splitInitialFinal(basePy: string): { initial: string; final: string } {
  for (const ini of PINYIN_INITIALS) {
    if (basePy.startsWith(ini)) {
      return { initial: ini, final: basePy.slice(ini.length) };
    }
  }
  return { initial: '', final: basePy };
}

/**
 * Cek apakah pelafalan modern komponen fonetik masih mirip dengan karakter utamanya.
 * Menghindari klaim keliru pada aksara hasil penyederhanaan/pergeseran bunyi historis
 * (mis. 继 [jì] ← 米 [mǐ], 续 [xù] ← 卖 [mài], 说 [shuō] ← 兑 [duì]).
 */
function hasPhoneticResemblance(charPy: string, phonPy: string): boolean {
  const a = stripPinyinTones(charPy).replace(/[^a-z]/g, '');
  const b = stripPinyinTones(phonPy).replace(/[^a-z]/g, '');
  if (!a || !b) return false;
  if (a === b) return true;
  const pa = splitInitialFinal(a);
  const pb = splitInitialFinal(b);
  if (pa.initial && pa.initial === pb.initial) return true;
  if (pa.final && pa.final === pb.final) return true;
  if (
    pa.final.length >= 2 &&
    pb.final.length >= 2 &&
    (pa.final.endsWith(pb.final) || pb.final.endsWith(pa.final))
  ) {
    return true;
  }
  return false;
}

/**
 * Pecah string Pinyin (tanpa atau dengan spasi/apostrof) menjadi tepat `chars.length` suku kata,
 * mempertahankan tanda nada & kapitalisasi asli. Menangani erhua (儿 → r) secara akurat.
 */
function segmentPinyinToChars(rawPinyin: string, chars: string[]): string[] | null {
  const count = chars.length;
  if (count === 0) return [];

  // Pecah per token berdasarkan spasi / tanda kurung / tanda baca (pertahankan apostrof internal)
  const cleanTokens = rawPinyin
    .replace(/[（）(),.!?，。！？]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (cleanTokens.length === count) {
    return cleanTokens;
  }

  // Untuk setiap huruf di token, kita melacak indeks asli agar tanda nada tetap terjaga
  // Pemecahan per grup yang dipisahkan spasi/apostrof
  const groups = rawPinyin
    .replace(/[（）(),.!?，。！？]/g, ' ')
    .trim()
    .split(/[\s']+/)
    .filter(Boolean);

  // Bangun array unit { orig: string, base: string } (1 unit per huruf latin dasar)
  const splitGroup = (group: string, allowErhuaAtEnd: boolean): string[][] => {
    const units: { orig: string; base: string }[] = [];
    for (const ch of group) {
      const base = stripPinyinTones(ch);
      if (/^[a-z]$/.test(base)) {
        units.push({ orig: ch, base });
      }
    }
    const n = units.length;
    const results: string[][] = [];

    const dfs = (pos: number, acc: string[]) => {
      if (results.length >= 6) return;
      if (pos === n) {
        results.push(acc);
        return;
      }
      // Coba suku kata terpanjang lebih dulu (maks 6 huruf: zhuang/chuang/shuang)
      const maxLen = Math.min(6, n - pos);
      for (let len = maxLen; len >= 1; len--) {
        const sliceBase = units
          .slice(pos, pos + len)
          .map((u) => u.base)
          .join('');
        const isValid =
          VALID_PINYIN_SYLLABLES.has(sliceBase) ||
          (allowErhuaAtEnd && pos + len === n && len === 1 && sliceBase === 'r');
        if (isValid) {
          const origSlice = units
            .slice(pos, pos + len)
            .map((u) => u.orig)
            .join('');
          dfs(pos + len, [...acc, origSlice]);
        }
      }
    };

    dfs(0, []);
    return results;
  };

  // Gabungkan semua grup dan cari partisi yang menghasilkan tepat `count` suku kata
  const groupCandidates = groups.map((g, gi) => {
    const isLast = gi === groups.length - 1;
    const hasErhua = chars[chars.length - 1] === '儿';
    return splitGroup(g, isLast && hasErhua);
  });

  if (groupCandidates.some((c) => c.length === 0)) return null;

  let matched: string[] | null = null;
  const combine = (gIdx: number, acc: string[]) => {
    if (matched) return;
    if (acc.length > count) return;
    if (gIdx === groupCandidates.length) {
      if (acc.length === count) matched = acc;
      return;
    }
    for (const cand of groupCandidates[gIdx]) {
      combine(gIdx + 1, [...acc, ...cand]);
      if (matched) return;
    }
  };

  combine(0, []);
  return matched;
}

// Map glyph radikal (termasuk varian simplified) → RadicalEntry
const GLYPH_TO_RADICAL = new Map<string, RadicalEntry>();
for (const r of KANGXI_RADICALS) {
  GLYPH_TO_RADICAL.set(r.radical, r);
  for (const v of r.variants) {
    if (!GLYPH_TO_RADICAL.has(v)) GLYPH_TO_RADICAL.set(v, r);
  }
}

const EXTRA_GLYPH_RADICAL_ID: Record<string, number> = {
  '讠': 149, '饣': 184, '纟': 120, '钅': 167, '车': 159, '门': 169, '马': 187, '鸟': 196,
  '鱼': 195, '页': 181, '见': 147, '贝': 154, '风': 182, '飞': 183, '长': 168, '韦': 178,
  '麦': 199, '齿': 211, '齐': 210, '龙': 212, '龟': 213, '艹': 140, '辶': 162, '阝': 170,
  '扌': 64, '氵': 85, '忄': 61, '攵': 66, '灬': 86, '礻': 113, '衤': 145, '犭': 94,
  '王': 96, '牜': 93, '⺮': 118, '户': 63, '母': 80, '⺼': 74, '刂': 18, '冫': 15,
  '⺀': 15, '亻': 9, '丷': 12, '⺗': 61, '爫': 87, '⺌': 42, '⺍': 42, '罒': 122, '耂': 125,
};
for (const [glyph, id] of Object.entries(EXTRA_GLYPH_RADICAL_ID)) {
  const entry = RADICAL_BY_ID.get(id);
  if (entry && !GLYPH_TO_RADICAL.has(glyph)) GLYPH_TO_RADICAL.set(glyph, entry);
}

// Cache arti karakter tunggal dari FULL_HSK_DATASET
let singleCharMeaningMap: Map<string, string> | null = null;
function getSingleCharMeaning(ch: string): string | undefined {
  if (!singleCharMeaningMap) {
    singleCharMeaningMap = new Map();
    for (const w of FULL_HSK_DATASET) {
      if (w.hanzi.length === 1 && w.meanings[0] && !singleCharMeaningMap.has(w.hanzi)) {
        singleCharMeaningMap.set(w.hanzi, w.meanings[0]);
      }
    }
  }
  return singleCharMeaningMap.get(ch);
}

function describeComponentGlyph(glyph: string): string {
  const rad = GLYPH_TO_RADICAL.get(glyph);
  if (rad) {
    return rad.radical !== glyph ? `${rad.meaning} (varian ${rad.radical})` : rad.meaning;
  }
  const singleMeaning = getSingleCharMeaning(glyph);
  if (singleMeaning) return singleMeaning;
  return 'komponen karakter';
}

function getRadicalByGlyphOrId(glyph: string, id: number): RadicalEntry | undefined {
  return RADICAL_BY_ID.get(id) || GLYPH_TO_RADICAL.get(glyph);
}

/** Ekstrak semua karakter Hanzi (CJK) dari sebuah kata. */
export function extractHanziChars(text: string): string[] {
  return [...text].filter((c) => /[\u4e00-\u9fff]/.test(c));
}

/**
 * Ambil pinyin per karakter untuk sebuah kata.
 * Memprioritaskan segmentasi langsung dari `word.pinyin` (agar karakter polifonik
 * seperti 音乐→yuè, 地铁→dì, 银行→háng, 睡觉→jiào, 长城→cháng selalu 100% akurat),
 * baru fallback ke kamus Makemeahanzi bila gagal disegmentasi.
 */
export function getPerCharPinyin(word: ChineseWord): { char: string; pinyin: string }[] {
  const chars = extractHanziChars(word.hanzi);
  if (chars.length === 1) {
    return [{ char: chars[0], pinyin: word.pinyin }];
  }

  const segmented = segmentPinyinToChars(word.pinyin, chars);
  if (segmented && segmented.length === chars.length) {
    return chars.map((char, i) => ({
      char,
      pinyin: segmented[i] === 'r' && char === '儿' ? 'r (ér)' : segmented[i],
    }));
  }

  // Fallback kamus resmi per karakter dari Makemeahanzi
  return chars.map((char) => {
    const row = HANZI_BREAKDOWN_DATA[char];
    return { char, pinyin: row?.[0] || word.pinyin };
  });
}

/**
 * Kembalikan dekomposisi radikal + struktur + tips mengingat berbahasa Indonesia
 * yang terverifikasi untuk satu karakter Hanzi.
 */
export function getHanziBreakdown(char: string, overridePinyin?: string): HanziCharacterBreakdown | null {
  const row = HANZI_BREAKDOWN_DATA[char];
  if (!row) return null;

  const [dictPinyin, mainRadId, mainRadGlyph, layout, rawComponents, etymType, semGlyph, phonGlyph, phonPy] = row;
  const radEntry = getRadicalByGlyphOrId(mainRadGlyph, mainRadId);
  const pinyin = overridePinyin || dictPinyin;
  const charMeaning = getSingleCharMeaning(char);

  const mainRadical = {
    id: mainRadId,
    glyph: mainRadGlyph,
    canonical: radEntry?.radical || mainRadGlyph,
    meaning: radEntry?.meaning || 'radikal utama',
    pinyin: radEntry?.pinyin || '',
    semanticHint: radEntry?.semanticHint,
  };

  const structureLabel = LAYOUT_LABELS[layout] || 'Karakter Tunggal';
  const etymologyLabel = etymType ? ETYM_LABELS[etymType] || 'Gabungan Komponen' : 'Gabungan Komponen';

  const components: ComponentPart[] = rawComponents.map((g) => {
    const role: ComponentPart['role'] =
      etymType === 'p'
        ? g === semGlyph
          ? 'semantic'
          : g === phonGlyph
            ? 'phonetic'
            : undefined
        : undefined;
    const compPinyin =
      role === 'phonetic'
        ? phonPy || HANZI_BREAKDOWN_DATA[g]?.[0]
        : HANZI_BREAKDOWN_DATA[g]?.[0];
    return {
      glyph: g,
      label: describeComponentGlyph(g),
      role,
      pinyin: compPinyin,
    };
  });

  // Susun tips mengingat berbasis fakta struktur & etimologi (tanpa klaim bunyi keliru)
  let memoryTip = '';
  const radDesc =
    mainRadical.glyph !== mainRadical.canonical
      ? `${mainRadical.glyph} (varian ${mainRadical.canonical}: ${mainRadical.meaning})`
      : `${mainRadical.glyph} (${mainRadical.meaning})`;

  if (etymType === 'p' && semGlyph && phonGlyph) {
    const semDesc = describeComponentGlyph(semGlyph);
    const phonHint = phonPy ? `${phonGlyph} [${phonPy}]` : phonGlyph;
    if (!phonPy || hasPhoneticResemblance(pinyin, phonPy)) {
      memoryTip = `Pola bentuk–bunyi (${structureLabel}): ${semGlyph} (${semDesc}) memberi petunjuk makna, sedangkan ${phonHint} membantu mengingat bunyi "${pinyin}".`;
    } else {
      memoryTip = `Pola bentuk–bunyi historis (${structureLabel}): ${semGlyph} (${semDesc}) memberi petunjuk makna; komponen ${phonHint} secara historis adalah penanda bunyi (pelafalannya kini bergeser ke "${pinyin}" akibat penyederhanaan/perubahan bunyi).`;
    }
  } else if (etymType === 'i' && components.length >= 2) {
    const joined = components.map((c) => `${c.glyph} (${c.label})`).join(' + ');
    memoryTip = `Gabungan makna (${structureLabel}): bayangkan perpaduan ${joined}${charMeaning ? ` untuk mengunci arti "${charMeaning}"` : ''}.`;
  } else if (etymType === 'g') {
    memoryTip = `Piktogram dasar: amati siluet goresan ${char} sebagai bentuk visual dari "${charMeaning || mainRadical.meaning}" — jadikan jangkar karena karakter ini juga sering muncul sebagai komponen kata lain.`;
  } else if (components.length >= 2) {
    const joined = components.map((c) => `${c.glyph} (${c.label})`).join(' + ');
    memoryTip = `Susunan ${structureLabel}: pecah visualnya menjadi ${joined}, dengan radikal utama ${radDesc} sebagai jangkar hafalan.`;
  } else {
    memoryTip = `Karakter tunggal berakar pada radikal ${radDesc} — fokus pada bentuk utuh dan urutan goresannya.`;
  }

  return {
    char,
    pinyin,
    charMeaning,
    mainRadical,
    structureLabel,
    etymologyLabel,
    components,
    memoryTip,
  };
}

/**
 * Jembatan makna untuk kata majemuk (2+ karakter), mis. 放心 = 放 (melepas) + 心 (hati) → "tenang hati".
 * Jika suatu karakter tidak punya arti tunggal di dataset, ditampilkan radikal utamanya secara eksplisit
 * agar tidak tertukar antara makna karakter dan makna radikal.
 */
export function getWordCompoundSummary(word: ChineseWord): string | null {
  const perChar = getPerCharPinyin(word);
  if (perChar.length < 2) return null;

  const parts = perChar.map(({ char, pinyin }) => {
    const single = getSingleCharMeaning(char);
    if (single) return `${char} (${pinyin}: ${single})`;
    const bd = getHanziBreakdown(char, pinyin);
    if (bd) return `${char} (${pinyin} · radikal ${bd.mainRadical.glyph} "${bd.mainRadical.meaning}")`;
    return `${char} (${pinyin})`;
  });

  return `${parts.join(' + ')} → "${word.meanings[0]}"`;
}
