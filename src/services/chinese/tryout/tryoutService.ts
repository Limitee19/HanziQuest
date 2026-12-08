// ====================================================================
// OmniLife Chinese — Mesin Mini-Tryout HSK 2 & HSK 3 (Simulasi Ujian)
//
// Komposisi resmi sesuai rencana Roadmap Liburan 38 Hari:
// - HSK 2: 30 soal, 20 menit, target ≥ 90% (ekuivalen ≥ 54/60)
//   (10 Listening + 10 Reading + 10 Grammar & Susun Kalimat)
// - HSK 3: 40 soal, 30 menit, target ≥ 80% (ekuivalen ≥ 240/300)
//   (12 Listening + 14 Reading + 14 Grammar & Susun Kalimat)
// ====================================================================
import { ChineseWord, FULL_HSK_DATASET } from '@/services/chinese/chineseDataset';
import { GameSentence, sampleN, shuffle, tokenizeSentence } from '@/services/chinese/games/gameService';
import { getActiveUserId } from '@/services/auth/classAuthService';
import { scopedPrefKey } from '@/services/auth/accountScope';
import { supabase } from '@/services/sync/supabaseClient';
import { recordStudyActivity } from '@/services/study/streakService';
import { HSK2_GRAMMAR_BANK, HSK3_GRAMMAR_BANK } from './tryoutGrammarBank';

export type TryoutLevel = 2 | 3;
export type TryoutSection = 'listening' | 'reading' | 'grammar';
export type TryoutQuestionKind = 'choice' | 'sentence_order';

export interface TryoutPreset {
  level: TryoutLevel;
  title: string;
  subtitle: string;
  totalQuestions: number;
  durationMinutes: number;
  listeningCount: number;
  readingCount: number;
  grammarChoiceCount: number;
  sentenceOrderCount: number;
  targetPct: number; // 90 for HSK 2, 80 for HSK 3
  hskScaleMax: number; // 60 for HSK 2, 300 for HSK 3
  hskScaleTarget: number; // 54 for HSK 2, 240 for HSK 3
}

export const TRYOUT_PRESETS: Record<TryoutLevel, TryoutPreset> = {
  2: {
    level: 2,
    title: 'Mini-Tryout HSK 2',
    subtitle: 'Evaluasi Minggu 1 • Fokus kosakata HSK 2, 量词 & nada netral',
    totalQuestions: 30,
    durationMinutes: 20,
    listeningCount: 10,
    readingCount: 10,
    grammarChoiceCount: 7,
    sentenceOrderCount: 3,
    targetPct: 90,
    hskScaleMax: 60,
    hskScaleTarget: 54,
  },
  3: {
    level: 3,
    title: 'Mini-Tryout HSK 3',
    subtitle: 'Evaluasi Minggu 4 • Fokus kosakata HSK 3, 把/被/除了/越来越 & kalimat',
    totalQuestions: 40,
    durationMinutes: 30,
    listeningCount: 12,
    readingCount: 14,
    grammarChoiceCount: 10,
    sentenceOrderCount: 4,
    targetPct: 80,
    hskScaleMax: 300,
    hskScaleTarget: 240,
  },
};

export interface TryoutChoiceOption {
  id: string;
  label: string;
  sublabel?: string;
}

export interface TryoutQuestion {
  id: string;
  section: TryoutSection;
  kind: TryoutQuestionKind;
  topic: string;
  prompt: string;
  promptSubtext?: string;
  /** Teks Mandarin untuk dibacakan TTS pada soal Listening. */
  audioText?: string;
  options?: TryoutChoiceOption[];
  correctOptionId?: string;
  /** Untuk soal susun kalimat (kind === 'sentence_order'). */
  sentence?: GameSentence;
  explanation: string;
  /** Word ID di dataset HSK agar bisa dikirim ke queueWeakWords() bila salah. */
  relatedWordId?: string;
  relatedHanzi?: string;
  relatedPinyin?: string;
  relatedMeaning?: string;
}

export type TryoutAnswerMap = Record<string, string>; // choice: optionId | sentence_order: joined tokens

export interface SectionScore {
  correct: number;
  total: number;
  pct: number;
}

export interface TryoutAttempt {
  id: string;
  level: TryoutLevel;
  dateISO: string;
  strictMode: boolean;
  correct: number;
  total: number;
  pct: number;
  hskScaleScore: number;
  hskScaleMax: number;
  passedTarget: boolean;
  durationSeconds: number;
  sections: Record<TryoutSection, SectionScore>;
  wrongWordIds: string[];
}

export interface TryoutGradeDetail {
  question: TryoutQuestion;
  userAnswer: string;
  correctAnswerLabel: string;
  isCorrect: boolean;
}

export interface TryoutGradeResult {
  attempt: TryoutAttempt;
  details: TryoutGradeDetail[];
}

// ── Helper dataset ──────────────────────────────────────────────────────

const MEANING_BLACKLIST = /^[([（]/;

function getLevelWords(level: TryoutLevel): ChineseWord[] {
  return FULL_HSK_DATASET.filter(
    (w) =>
      w.hskLevel === level &&
      Boolean(w.hanzi) &&
      Boolean(w.pinyin) &&
      Boolean(w.meanings?.[0]) &&
      !MEANING_BLACKLIST.test(w.meanings[0].trim())
  );
}

function getDistractorPool(level: TryoutLevel): ChineseWord[] {
  return FULL_HSK_DATASET.filter(
    (w) =>
      w.hskLevel >= 1 &&
      w.hskLevel <= level &&
      Boolean(w.hanzi) &&
      Boolean(w.pinyin) &&
      Boolean(w.meanings?.[0]) &&
      !MEANING_BLACKLIST.test(w.meanings[0].trim()) &&
      w.meanings[0].length <= 36
  );
}

function findWordIdByHanzi(hanzi?: string, preferredLevel?: TryoutLevel): string | undefined {
  if (!hanzi) return undefined;
  if (preferredLevel) {
    const exact = FULL_HSK_DATASET.find((w) => w.hskLevel === preferredLevel && w.hanzi === hanzi);
    if (exact) return exact.id;
  }
  return FULL_HSK_DATASET.find((w) => w.hanzi === hanzi)?.id;
}

function pickUniqueDistractors(
  target: ChineseWord,
  pool: ChineseWord[],
  count: number,
  keyFn: (w: ChineseWord) => string
): ChineseWord[] {
  const targetKey = keyFn(target).toLowerCase();
  const seen = new Set<string>([targetKey]);
  const out: ChineseWord[] = [];
  for (const w of shuffle(pool)) {
    if (w.id === target.id || w.hanzi === target.hanzi) continue;
    const k = keyFn(w).toLowerCase();
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(w);
    if (out.length >= count) break;
  }
  return out;
}

// ── Generator soal ──────────────────────────────────────────────────────

export function generateTryoutSession(level: TryoutLevel): TryoutQuestion[] {
  const preset = TRYOUT_PRESETS[level];
  const levelWords = getLevelWords(level);
  const distractorPool = getDistractorPool(level);
  const usedWordIds = new Set<string>();

  const questions: TryoutQuestion[] = [];
  const wordsWithSentence = shuffle(
    levelWords.filter((w) => Boolean(w.exampleSentences?.[0]?.hanzi && w.exampleSentences?.[0]?.meaning))
  );

  // ── 1) LISTENING ──────────────────────────────────────────────────────
  const listenCandidates = wordsWithSentence.slice(0, preset.listeningCount);
  listenCandidates.forEach((word, idx) => {
    usedWordIds.add(word.id);
    const ex = word.exampleSentences![0];
    const askSentence = idx % 2 === 0; // campur kalimat pendek & kosakata tunggal

    if (askSentence) {
      const distractors = pickUniqueDistractors(
        word,
        wordsWithSentence.filter((w) => w.id !== word.id),
        3,
        (w) => w.exampleSentences?.[0]?.meaning || ''
      );
      const opts: TryoutChoiceOption[] = shuffle([
        { id: word.id, label: ex.meaning },
        ...distractors.map((d) => ({
          id: d.id,
          label: d.exampleSentences![0].meaning,
        })),
      ]);
      questions.push({
        id: `t${level}_l_${idx + 1}`,
        section: 'listening',
        kind: 'choice',
        topic: 'Pemahaman Kalimat Dengar',
        prompt: 'Dengarkan kalimat berikut, lalu pilih arti Bahasa Indonesia yang paling tepat.',
        audioText: ex.hanzi,
        options: opts,
        correctOptionId: word.id,
        explanation: `${ex.hanzi} (${ex.pinyin}) = "${ex.meaning}". Kata kunci: ${word.hanzi} (${word.pinyin} — ${word.meanings.join(', ')}).`,
        relatedWordId: word.id,
        relatedHanzi: word.hanzi,
        relatedPinyin: word.pinyin,
        relatedMeaning: word.meanings[0],
      });
    } else {
      const distractors = pickUniqueDistractors(word, distractorPool, 3, (w) => w.hanzi);
      const opts: TryoutChoiceOption[] = shuffle([
        { id: word.id, label: word.hanzi },
        ...distractors.map((d) => ({ id: d.id, label: d.hanzi })),
      ]);
      questions.push({
        id: `t${level}_l_${idx + 1}`,
        section: 'listening',
        kind: 'choice',
        topic: 'Identifikasi Hanzi dari Audio',
        prompt: 'Dengarkan kata yang diucapkan, lalu pilih karakter Hanzi yang benar.',
        audioText: word.hanzi,
        options: opts,
        correctOptionId: word.id,
        explanation: `Audio: ${word.hanzi} (${word.pinyin}) berarti "${word.meanings.join(', ')}".`,
        relatedWordId: word.id,
        relatedHanzi: word.hanzi,
        relatedPinyin: word.pinyin,
        relatedMeaning: word.meanings[0],
      });
    }
  });

  // ── 2) READING ────────────────────────────────────────────────────────
  const remainingWords = shuffle(levelWords.filter((w) => !usedWordIds.has(w.id)));
  const readingWords = remainingWords.slice(0, preset.readingCount);
  readingWords.forEach((word, idx) => {
    usedWordIds.add(word.id);
    const ex = word.exampleSentences?.[0];
    const mode = idx % 3;

    if (mode === 0 && ex && ex.hanzi.includes(word.hanzi)) {
      // Isi rumpang dalam kalimat konteks
      const cloze = ex.hanzi.replace(word.hanzi, '____');
      const distractors = pickUniqueDistractors(word, distractorPool, 3, (w) => w.hanzi);
      const opts: TryoutChoiceOption[] = shuffle([
        { id: word.id, label: word.hanzi },
        ...distractors.map((d) => ({ id: d.id, label: d.hanzi })),
      ]);
      questions.push({
        id: `t${level}_r_${idx + 1}`,
        section: 'reading',
        kind: 'choice',
        topic: 'Isi Rumpang Konteks',
        prompt: cloze,
        promptSubtext: `Arti kalimat: "${ex.meaning}"`,
        options: opts,
        correctOptionId: word.id,
        explanation: `Kalimat utuh: ${ex.hanzi} (${ex.pinyin}). ${word.hanzi} (${word.pinyin}) = ${word.meanings.join(', ')}.`,
        relatedWordId: word.id,
        relatedHanzi: word.hanzi,
        relatedPinyin: word.pinyin,
        relatedMeaning: word.meanings[0],
      });
    } else if (mode === 1 && ex) {
      // Pemahaman kalimat Hanzi → pilih terjemahan
      const distractors = pickUniqueDistractors(
        word,
        wordsWithSentence.filter((w) => w.id !== word.id),
        3,
        (w) => w.exampleSentences?.[0]?.meaning || ''
      );
      const opts: TryoutChoiceOption[] = shuffle([
        { id: word.id, label: ex.meaning },
        ...distractors.map((d) => ({ id: d.id, label: d.exampleSentences![0].meaning })),
      ]);
      questions.push({
        id: `t${level}_r_${idx + 1}`,
        section: 'reading',
        kind: 'choice',
        topic: 'Pemahaman Kalimat',
        prompt: ex.hanzi,
        promptSubtext: 'Pilih terjemahan yang paling sesuai.',
        options: opts,
        correctOptionId: word.id,
        explanation: `${ex.hanzi} (${ex.pinyin}) = "${ex.meaning}".`,
        relatedWordId: word.id,
        relatedHanzi: word.hanzi,
        relatedPinyin: word.pinyin,
        relatedMeaning: word.meanings[0],
      });
    } else {
      // Padanan kosakata Hanzi → arti Indonesia
      const distractors = pickUniqueDistractors(word, distractorPool, 3, (w) => w.meanings[0]);
      const opts: TryoutChoiceOption[] = shuffle([
        { id: word.id, label: word.meanings[0] },
        ...distractors.map((d) => ({ id: d.id, label: d.meanings[0] })),
      ]);
      questions.push({
        id: `t${level}_r_${idx + 1}`,
        section: 'reading',
        kind: 'choice',
        topic: 'Kosakata HSK',
        prompt: word.hanzi,
        promptSubtext: `Pilih arti yang tepat untuk kosakata HSK ${level} ini.`,
        options: opts,
        correctOptionId: word.id,
        explanation: `${word.hanzi} (${word.pinyin}) = ${word.meanings.join(', ')}.${ex ? ` Contoh: ${ex.hanzi} (${ex.meaning})` : ''}`,
        relatedWordId: word.id,
        relatedHanzi: word.hanzi,
        relatedPinyin: word.pinyin,
        relatedMeaning: word.meanings[0],
      });
    }
  });

  // ── 3) GRAMMAR & SUSUN KALIMAT ────────────────────────────────────────
  const grammarBank = level === 2 ? HSK2_GRAMMAR_BANK : HSK3_GRAMMAR_BANK;
  const pickedGrammar = sampleN(grammarBank, preset.grammarChoiceCount);
  pickedGrammar.forEach((g, idx) => {
    const rawOpts = g.options.map((text, i) => ({
      id: `${g.id}_opt_${i}`,
      label: text,
      isCorrect: i === g.correctIndex,
    }));
    const shuffledOpts = shuffle(rawOpts);
    const correctId = shuffledOpts.find((o) => o.isCorrect)!.id;
    const relatedWordId = findWordIdByHanzi(g.relatedHanzi, level);
    const relatedWord = relatedWordId ? FULL_HSK_DATASET.find((w) => w.id === relatedWordId) : undefined;

    questions.push({
      id: `t${level}_g_${idx + 1}`,
      section: 'grammar',
      kind: 'choice',
      topic: g.topic,
      prompt: g.prompt,
      promptSubtext: g.pinyinHint,
      options: shuffledOpts.map(({ id, label }) => ({ id, label })),
      correctOptionId: correctId,
      explanation: g.explanation,
      relatedWordId,
      relatedHanzi: relatedWord?.hanzi || g.relatedHanzi,
      relatedPinyin: relatedWord?.pinyin,
      relatedMeaning: relatedWord?.meanings?.[0],
    });
  });

  // Susun kalimat dari contoh kalimat level yang lolos tokenizeSentence
  const sentenceCandidates: { word: ChineseWord; sentence: GameSentence }[] = [];
  for (const w of shuffle(levelWords)) {
    const ex = w.exampleSentences?.[0];
    if (!ex) continue;
    const parsed = tokenizeSentence(`${w.id}_tryout`, ex.hanzi, ex.pinyin, ex.meaning);
    if (!parsed) continue;
    if (parsed.tokens.length < 3 || parsed.tokens.length > 7) continue;
    sentenceCandidates.push({ word: w, sentence: parsed });
    if (sentenceCandidates.length >= preset.sentenceOrderCount) break;
  }

  sentenceCandidates.forEach(({ word, sentence }, idx) => {
    questions.push({
      id: `t${level}_s_${idx + 1}`,
      section: 'grammar',
      kind: 'sentence_order',
      topic: 'Susun Kalimat',
      prompt: sentence.meaning,
      promptSubtext: 'Susun potongan kata Hanzi berikut menjadi kalimat yang benar.',
      sentence,
      explanation: `Urutan benar: ${sentence.tokens.join(' ')} (${sentence.fullPinyin}) — "${sentence.meaning}".`,
      relatedWordId: word.id,
      relatedHanzi: word.hanzi,
      relatedPinyin: word.pinyin,
      relatedMeaning: word.meanings[0],
    });
  });

  return questions;
}

// ── Penilaian ───────────────────────────────────────────────────────────

export function gradeTryout(
  level: TryoutLevel,
  questions: TryoutQuestion[],
  answers: TryoutAnswerMap,
  durationSeconds: number,
  strictMode: boolean
): TryoutGradeResult {
  const preset = TRYOUT_PRESETS[level];
  const secCounts: Record<TryoutSection, { correct: number; total: number }> = {
    listening: { correct: 0, total: 0 },
    reading: { correct: 0, total: 0 },
    grammar: { correct: 0, total: 0 },
  };

  let totalCorrect = 0;
  const wrongWordIds: string[] = [];
  const details: TryoutGradeDetail[] = [];

  for (const q of questions) {
    secCounts[q.section].total++;
    const ans = (answers[q.id] || '').trim();
    let isCorrect = false;
    let correctLabel = '';
    let userLabel = ans || '(Tidak dijawab)';

    if (q.kind === 'choice') {
      isCorrect = Boolean(ans && ans === q.correctOptionId);
      const correctOpt = q.options?.find((o) => o.id === q.correctOptionId);
      const pickedOpt = q.options?.find((o) => o.id === ans);
      correctLabel = correctOpt?.label || '';
      userLabel = pickedOpt?.label || '(Tidak dijawab)';
    } else if (q.kind === 'sentence_order' && q.sentence) {
      const expectedJoined = q.sentence.tokens.join('');
      const normalizedAns = ans.replace(/\s+/g, '');
      isCorrect = normalizedAns === expectedJoined;
      correctLabel = q.sentence.tokens.join(' ');
      userLabel = ans || '(Belum disusun)';
    }

    if (isCorrect) {
      totalCorrect++;
      secCounts[q.section].correct++;
    } else if (q.relatedWordId) {
      wrongWordIds.push(q.relatedWordId);
    }

    details.push({
      question: q,
      userAnswer: userLabel,
      correctAnswerLabel: correctLabel,
      isCorrect,
    });
  }

  const total = questions.length;
  const pct = total > 0 ? Math.round((totalCorrect / total) * 100) : 0;
  const hskScaleScore = total > 0 ? Math.round((totalCorrect / total) * preset.hskScaleMax) : 0;
  const passedTarget = pct >= preset.targetPct;

  const sections: Record<TryoutSection, SectionScore> = {
    listening: {
      ...secCounts.listening,
      pct: secCounts.listening.total > 0 ? Math.round((secCounts.listening.correct / secCounts.listening.total) * 100) : 0,
    },
    reading: {
      ...secCounts.reading,
      pct: secCounts.reading.total > 0 ? Math.round((secCounts.reading.correct / secCounts.reading.total) * 100) : 0,
    },
    grammar: {
      ...secCounts.grammar,
      pct: secCounts.grammar.total > 0 ? Math.round((secCounts.grammar.correct / secCounts.grammar.total) * 100) : 0,
    },
  };

  const attempt: TryoutAttempt = {
    id: `tryout_${level}_${Date.now()}`,
    level,
    dateISO: new Date().toISOString(),
    strictMode,
    correct: totalCorrect,
    total,
    pct,
    hskScaleScore,
    hskScaleMax: preset.hskScaleMax,
    passedTarget,
    durationSeconds,
    sections,
    wrongWordIds: Array.from(new Set(wrongWordIds)),
  };

  return { attempt, details };
}

// ── Riwayat Tryout (per-akun: localStorage + snapshot cloud) ────────────

const TRYOUT_HISTORY_BASE = 'omnilife_hsk_tryout_history';
const TRYOUT_CLOUD_KEY = '__tryout_history';

export function loadTryoutHistorySync(): TryoutAttempt[] {
  const userId = getActiveUserId();
  try {
    const raw = localStorage.getItem(scopedPrefKey(TRYOUT_HISTORY_BASE, userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function loadTryoutHistory(): Promise<TryoutAttempt[]> {
  const local = loadTryoutHistorySync();
  if (local.length > 0) return local;

  const userId = getActiveUserId();
  if (!supabase || userId === 'usr_guest') return local;
  try {
    const { data } = await supabase
      .from('student_quest_meta')
      .select('mnemonic_notes')
      .eq('user_id', userId)
      .maybeSingle();
    const snap = data?.mnemonic_notes?.[TRYOUT_CLOUD_KEY];
    if (Array.isArray(snap) && snap.length > 0) {
      localStorage.setItem(scopedPrefKey(TRYOUT_HISTORY_BASE, userId), JSON.stringify(snap));
      return snap;
    }
  } catch {}
  return local;
}

export async function saveTryoutAttempt(attempt: TryoutAttempt): Promise<TryoutAttempt[]> {
  const userId = getActiveUserId();
  const prev = loadTryoutHistorySync();
  const next = [attempt, ...prev].slice(0, 30);
  try {
    localStorage.setItem(scopedPrefKey(TRYOUT_HISTORY_BASE, userId), JSON.stringify(next));
  } catch {}

  void recordStudyActivity().catch(() => {});

  if (supabase && userId !== 'usr_guest') {
    void (async () => {
      try {
        const { data } = await supabase
          .from('student_quest_meta')
          .select('mnemonic_notes')
          .eq('user_id', userId)
          .maybeSingle();
        const notes: Record<string, any> = { ...(data?.mnemonic_notes || {}) };
        notes[TRYOUT_CLOUD_KEY] = next;
        await supabase.from('student_quest_meta').upsert({
          user_id: userId,
          mnemonic_notes: notes,
          updated_at: Date.now(),
        });
      } catch {}
    })();
  }
  return next;
}

export function getBestTryoutByLevel(history: TryoutAttempt[]): Record<TryoutLevel, TryoutAttempt | null> {
  const best: Record<TryoutLevel, TryoutAttempt | null> = { 2: null, 3: null };
  for (const a of history) {
    const cur = best[a.level];
    if (!cur || a.pct > cur.pct) best[a.level] = a;
  }
  return best;
}
