import type { ChineseWord } from '@/services/chinese/dataset/types';
import { getToneFromPinyin } from '@/services/chinese/pinyinEngine';

export type TextbookStatus = 'available' | 'coming_soon';

export interface TextbookChapter {
  chapter: number;
  unit: number;
  unitTitle: string;
  titleHanzi: string;
  titlePinyin: string;
  grammarFocus: string;
}

export interface TextbookWord {
  id: string;
  no: number;
  bookId: string;
  hanzi: string;
  traditional: string;
  pinyin: string;
  pinyinNormalized: string;
  pos: string;
  /** Semua nomor bab tempat kata ini muncul di buku */
  chapters: number[];
  primaryChapter: number;
  meaning: string;
  meanings: string[];
  page: number;
}

export interface TextbookBook {
  id: string;
  semester: number;
  status: TextbookStatus;
  title: string;
  chineseTitle: string;
  subtitle: string;
  author: string;
  isbn?: string;
  accentColor: string;
  totalExpectedWords: number;
  chapters: TextbookChapter[];
  words: TextbookWord[];
}

export type TextbookWordMastery = 'new' | 'review' | 'known';

/**
 * Konversi TextbookWord → ChineseWord agar kompatibel 100% dengan
 * Flashcard Modal, Kuis Cepat, Popup Detail Goresan/Radikal, & Ekspor PNG/CSV.
 */
export function textbookWordToChineseWord(w: TextbookWord): ChineseWord {
  const cleanSpeakHanzi = w.hanzi.replace(/[（）()]/g, '');
  return {
    id: w.id,
    hanzi: cleanSpeakHanzi || w.hanzi,
    pinyin: w.pinyin,
    pinyinNormalized: w.pinyinNormalized,
    tone: getToneFromPinyin(w.pinyin),
    meanings: w.meanings,
    partOfSpeech: w.pos || undefined,
    hskLevel: 1,
    tags: w.chapters.map((c) => `Bab ${c}`),
  };
}
