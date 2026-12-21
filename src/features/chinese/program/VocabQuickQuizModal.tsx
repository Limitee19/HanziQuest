import { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Flame,
  Headphones,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  X,
  XCircle,
  ArrowRight,
  Zap,
} from 'lucide-react';
import type { ChineseWord } from '@/services/chinese/dataset/types';
import { speakChineseOnline } from '@/services/chinese/passiveLearningService';
import { playErrorBuzz, playSuccessChime, clickTick } from '@/lib/fx';
import { usePrefs } from '@/lib/prefs';

export type QuickQuizMode = 'meaning' | 'listening';

interface VocabQuickQuizModalProps {
  badgeLabel: string;
  title: string;
  subtitle?: string;
  /** Kata yang diujikan pada sesi ini */
  words: ChineseWord[];
  /** Pool kata tambahan untuk distraktor (jika words terlalu sedikit) */
  distractorPool?: ChineseWord[];
  onClose: () => void;
  /** Opsional: tombol cepat kirim kata yang salah ke antrean review hari ini */
  onQueueWrongWords?: (wordIds: string[]) => Promise<void> | void;
  /** Opsional: callback tiap jawaban (mis. update status hafalan Buku Kuliah) */
  onAnswerWord?: (wordId: string, correct: boolean) => void;
}

interface QuizQuestion {
  qid: string;
  target: ChineseWord;
  options: ChineseWord[];
}

function shuffleArr<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function buildQuestions(words: ChineseWord[], distractorPool?: ChineseWord[]): QuizQuestion[] {
  const poolMap = new Map<string, ChineseWord>();
  for (const w of words) poolMap.set(w.id, w);
  if (distractorPool) {
    for (const w of distractorPool) {
      if (!poolMap.has(w.id)) poolMap.set(w.id, w);
    }
  }
  const fullPool = Array.from(poolMap.values());
  const targets = shuffleArr(words);

  return targets.map((target, idx) => {
    const targetMeaning = target.meanings.join(', ').trim().toLowerCase();
    const seenMeanings = new Set<string>([targetMeaning]);
    const seenHanzi = new Set<string>([target.hanzi]);
    const distractors: ChineseWord[] = [];

    for (const cand of shuffleArr(fullPool)) {
      if (distractors.length >= 3) break;
      if (cand.id === target.id) continue;
      const m = cand.meanings.join(', ').trim().toLowerCase();
      if (seenHanzi.has(cand.hanzi) || seenMeanings.has(m)) continue;
      seenHanzi.add(cand.hanzi);
      seenMeanings.add(m);
      distractors.push(cand);
    }

    return {
      qid: `q_${idx}_${target.id}_${Math.random().toString(36).slice(2, 6)}`,
      target,
      options: shuffleArr([target, ...distractors]),
    };
  });
}

export function VocabQuickQuizModal({
  badgeLabel,
  title,
  subtitle,
  words,
  distractorPool,
  onClose,
  onQueueWrongWords,
  onAnswerWord,
}: VocabQuickQuizModalProps) {
  const { sound, arcade } = usePrefs();
  const [mode, setMode] = useState<QuickQuizMode>('meaning');
  const [hidePinyin, setHidePinyin] = useState(true);
  const [questions, setQuestions] = useState<QuizQuestion[]>(() =>
    buildQuestions(words, distractorPool)
  );
  const [idx, setIdx] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [wrongWords, setWrongWords] = useState<ChineseWord[]>([]);
  const [playingAudio, setPlayingAudio] = useState(false);
  const [queuingWrong, setQueuingWrong] = useState(false);
  const [queuedDone, setQueuedDone] = useState(false);

  const isDone = idx >= questions.length;
  const currentQ = !isDone ? questions[idx] : null;
  const answered = selectedId !== null;
  const isCorrect = answered && currentQ && selectedId === currentQ.target.id;

  const progressPct = useMemo(
    () => (questions.length > 0 ? Math.round((idx / questions.length) * 100) : 0),
    [idx, questions.length]
  );

  // Auto-putar audio saat soal Listening muncul
  useEffect(() => {
    if (!currentQ || mode !== 'listening' || answered) return;
    speakChineseOnline(currentQ.target.hanzi).catch(() => undefined);
  }, [currentQ?.qid, mode, answered]);

  const handleSpeak = async (text: string) => {
    setPlayingAudio(true);
    try {
      await speakChineseOnline(text);
    } finally {
      setPlayingAudio(false);
    }
  };

  const handlePick = (opt: ChineseWord) => {
    if (!currentQ || answered) return;
    setSelectedId(opt.id);
    const ok = opt.id === currentQ.target.id;
    onAnswerWord?.(currentQ.target.id, ok);

    if (ok) {
      playSuccessChime(sound);
      setScore((s) => s + 1);
      const nextStreak = streak + 1;
      setStreak(nextStreak);
      setBestStreak((b) => Math.max(b, nextStreak));
    } else {
      playErrorBuzz(sound);
      setStreak(0);
      setWrongWords((prev) =>
        prev.some((w) => w.id === currentQ.target.id) ? prev : [...prev, currentQ.target]
      );
    }
  };

  const handleNext = () => {
    if (!answered) return;
    clickTick(sound);
    const nextIdx = idx + 1;
    setSelectedId(null);
    setIdx(nextIdx);
    if (nextIdx >= questions.length && arcade) {
      const pct = questions.length > 0 ? score / questions.length : 0;
      if (pct >= 0.7) {
        confetti({ particleCount: 75, spread: 75, origin: { y: 0.6 } });
      }
    }
  };

  const handleRestart = (nextMode: QuickQuizMode = mode, subset?: ChineseWord[]) => {
    clickTick(sound);
    const source = subset && subset.length > 0 ? subset : words;
    setMode(nextMode);
    setQuestions(buildQuestions(source, distractorPool || words));
    setIdx(0);
    setSelectedId(null);
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setWrongWords([]);
    setQueuedDone(false);
  };

  // Keyboard shortcuts: 1-4 pilih, Enter/Spasi lanjut, A audio, Esc tutup
  const ref = useRef({ currentQ, answered, handlePick, handleNext, handleSpeak, isDone, onClose });
  ref.current = { currentQ, answered, handlePick, handleNext, handleSpeak, isDone, onClose };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const a = ref.current;
      if (e.key === 'Escape') {
        a.onClose();
        return;
      }
      if (a.isDone || !a.currentQ) return;
      if (!a.answered && ['1', '2', '3', '4'].includes(e.key)) {
        const opt = a.currentQ.options[Number(e.key) - 1];
        if (opt) a.handlePick(opt);
      } else if (a.answered && (e.key === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        a.handleNext();
      } else if (e.key.toLowerCase() === 'a') {
        a.handleSpeak(a.currentQ.target.hanzi);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const pct = questions.length > 0 ? Math.round((score / questions.length) * 100) : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-[#FFFDF9] dark:bg-[#11192B] border border-zinc-200 dark:border-[#24324E] rounded-3xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl p-4 sm:p-6 space-y-4 animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 text-[11px] font-extrabold text-amber-700 dark:text-amber-300 inline-flex items-center gap-1">
                <Zap className="w-3 h-3" /> {badgeLabel}
              </span>
              {subtitle && (
                <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400">{subtitle}</span>
              )}
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-zinc-900 dark:text-zinc-100 mt-1">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-zinc-100 dark:bg-[#1C2742] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer shrink-0"
            title="Tutup (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode & Progress */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleRestart('meaning')}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border cursor-pointer transition ${
                  mode === 'meaning'
                    ? 'bg-[#E11D48] text-white border-[#BE123C]'
                    : 'bg-white dark:bg-[#151E32] text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-[#24324E]'
                }`}
              >
                Tebak Arti (Hanzi)
              </button>
              <button
                type="button"
                onClick={() => handleRestart('listening')}
                className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border cursor-pointer inline-flex items-center gap-1 transition ${
                  mode === 'listening'
                    ? 'bg-[#E11D48] text-white border-[#BE123C]'
                    : 'bg-white dark:bg-[#151E32] text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-[#24324E]'
                }`}
              >
                <Headphones className="w-3 h-3" /> Dengar & Tebak
              </button>
              {mode === 'meaning' && !isDone && (
                <button
                  type="button"
                  onClick={() => setHidePinyin((v) => !v)}
                  className={`px-2.5 py-1 rounded-xl text-[11px] font-bold border cursor-pointer inline-flex items-center gap-1 ${
                    hidePinyin
                      ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-transparent'
                      : 'bg-white dark:bg-[#151E32] text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-[#24324E]'
                  }`}
                >
                  {hidePinyin ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                  {hidePinyin ? 'Pinyin Sembunyi' : 'Pinyin Tampil'}
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 text-xs font-bold">
              <span className="text-zinc-500 dark:text-zinc-400">
                {Math.min(idx + 1, questions.length)}/{questions.length}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 inline-flex items-center gap-1">
                <Flame className="w-3.5 h-3.5" /> {streak}
                {bestStreak > streak && (
                  <span className="text-[10px] opacity-80">(Rekor: {bestStreak})</span>
                )}
              </span>
            </div>
          </div>

          <div className="h-2 rounded-full bg-zinc-200 dark:bg-[#0B111E] overflow-hidden">
            <div
              className="h-full bg-linear-to-r from-[#E11D48] to-amber-500 transition-all duration-300"
              style={{ width: `${isDone ? 100 : progressPct}%` }}
            />
          </div>
        </div>

        {/* Konten Soal / Selesai */}
        {isDone ? (
          <div className="py-4 text-center space-y-5">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <Trophy className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h4 className="font-serif text-2xl font-black text-zinc-900 dark:text-zinc-100">
                Kuis Selesai — Skor {pct}%!
              </h4>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Benar {score} dari {questions.length} soal · Rekor streak tertinggi {bestStreak}×.
              </p>
            </div>

            {wrongWords.length > 0 && (
              <div className="text-left p-4 rounded-2xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-900/60 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="text-xs font-extrabold text-rose-700 dark:text-rose-300">
                    Perlu Diingat Lagi ({wrongWords.length} kata):
                  </p>
                  {onQueueWrongWords && !queuedDone && (
                    <button
                      type="button"
                      disabled={queuingWrong}
                      onClick={async () => {
                        setQueuingWrong(true);
                        try {
                          await onQueueWrongWords(wrongWords.map((w) => w.id));
                          setQueuedDone(true);
                        } finally {
                          setQueuingWrong(false);
                        }
                      }}
                      className="px-3 py-1 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-[11px] font-bold cursor-pointer disabled:opacity-60"
                    >
                      {queuingWrong ? 'Memasukkan…' : 'Masukkan ke Review Hari Ini'}
                    </button>
                  )}
                  {queuedDone && (
                    <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Masuk ke antrean review!
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {wrongWords.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => handleSpeak(w.hanzi)}
                      className="px-2.5 py-1 rounded-xl bg-white dark:bg-[#151E32] border border-rose-200 dark:border-rose-900 text-xs font-bold text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer hover:border-rose-400"
                    >
                      <span className="font-serif text-sm">{w.hanzi}</span>
                      <span className="font-mono text-[11px] text-indigo-600 dark:text-indigo-400">
                        {w.pinyin}
                      </span>
                      <span className="text-zinc-500 font-normal">· {w.meanings[0]}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              {wrongWords.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleRestart(mode, wrongWords)}
                  className="px-4 py-2.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Ulangi {wrongWords.length} Kata Salah
                </button>
              )}
              <button
                type="button"
                onClick={() => handleRestart(mode)}
                className="px-4 py-2.5 rounded-xl bg-white dark:bg-[#1C2742] border border-zinc-300 dark:border-[#2D3D60] text-zinc-800 dark:text-zinc-200 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Kuis Ulang Semua
              </button>
            </div>
          </div>
        ) : currentQ ? (
          <div className="space-y-4">
            {/* Prompt Soal */}
            <div className="rounded-3xl border border-zinc-200 dark:border-[#24324E] bg-white dark:bg-[#151E32] p-6 text-center space-y-2.5">
              {mode === 'listening' && !answered ? (
                <div className="py-4 space-y-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Dengarkan lalu pilih arti yang tepat
                  </p>
                  <button
                    type="button"
                    onClick={() => handleSpeak(currentQ.target.hanzi)}
                    className="mx-auto w-20 h-20 rounded-3xl bg-blue-50 dark:bg-blue-950/50 border-2 border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 hover:scale-105 transition flex items-center justify-center cursor-pointer"
                    title="Putar ulang suara (A)"
                  >
                    <Volume2 className={`w-9 h-9 ${playingAudio ? 'animate-pulse' : ''}`} />
                  </button>
                  <p className="text-[11px] text-zinc-400">Klik tombol speaker atau tekan A untuk putar ulang</p>
                </div>
              ) : (
                <div className="py-2 space-y-1.5">
                  <div className="flex items-center justify-center gap-2">
                    <span className="font-serif text-5xl sm:text-6xl font-black text-zinc-900 dark:text-white tracking-wide">
                      {currentQ.target.hanzi}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSpeak(currentQ.target.hanzi)}
                      className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 hover:bg-blue-100 cursor-pointer"
                      title="Putar suara (A)"
                    >
                      <Volume2 className={`w-4 h-4 ${playingAudio ? 'animate-pulse' : ''}`} />
                    </button>
                  </div>
                  {(!hidePinyin || answered) && (
                    <div className="font-mono text-base font-bold text-indigo-600 dark:text-indigo-400">
                      {currentQ.target.pinyin}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 4 Pilihan Jawaban */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {currentQ.options.map((opt, oIdx) => {
                const isTarget = opt.id === currentQ.target.id;
                const isChosen = selectedId === opt.id;
                let cls =
                  'bg-white dark:bg-[#151E32] border-zinc-200 dark:border-[#24324E] text-zinc-800 dark:text-zinc-100 hover:border-blue-400';
                if (answered) {
                  if (isTarget) {
                    cls =
                      'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-800 dark:text-emerald-200';
                  } else if (isChosen && !isTarget) {
                    cls =
                      'bg-rose-50 dark:bg-rose-950/50 border-rose-500 text-rose-800 dark:text-rose-200';
                  } else {
                    cls =
                      'bg-zinc-50 dark:bg-[#0B111E] border-zinc-200/60 dark:border-[#1E293B] text-zinc-400 opacity-60';
                  }
                }
                return (
                  <button
                    key={`${currentQ.qid}_${opt.id}_${oIdx}`}
                    type="button"
                    disabled={answered}
                    onClick={() => handlePick(opt)}
                    className={`p-3.5 rounded-2xl border-2 text-left transition flex items-start gap-2.5 cursor-pointer disabled:cursor-default ${cls}`}
                  >
                    <span className="w-6 h-6 rounded-lg bg-zinc-100 dark:bg-[#0B111E] text-[11px] font-extrabold text-zinc-500 flex items-center justify-center shrink-0 mt-0.5">
                      {oIdx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold leading-snug">{opt.meanings.join(', ')}</p>
                      {answered && (
                        <p className="text-[11px] opacity-80 mt-0.5">
                          {opt.hanzi} · {opt.pinyin}
                        </p>
                      )}
                    </div>
                    {answered && isTarget && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    )}
                    {answered && isChosen && !isTarget && (
                      <XCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Feedback & Lanjut */}
            {answered && (
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-zinc-50 dark:bg-[#151E32] border border-zinc-200 dark:border-[#24324E]">
                <div className="text-xs space-y-0.5 min-w-0">
                  <p
                    className={`font-extrabold ${
                      isCorrect
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {isCorrect
                      ? 'Benar!'
                      : `Kurang tepat — jawabannya: ${currentQ.target.meanings.join(', ')}`}
                  </p>
                  {currentQ.target.exampleSentences?.[0] && (
                    <p className="text-zinc-500 dark:text-zinc-400 truncate">
                      {currentQ.target.exampleSentences[0].hanzi} —{' '}
                      {currentQ.target.exampleSentences[0].meaning}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleNext}
                  className="px-5 py-2.5 rounded-xl bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 font-extrabold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                >
                  {idx + 1 >= questions.length ? 'Lihat Hasil' : 'Soal Berikutnya'}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
