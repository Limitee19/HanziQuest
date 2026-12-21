import { useState, useEffect, useMemo, useRef } from 'react';
import confetti from 'canvas-confetti';
import {
  X,
  Volume2,
  RotateCcw,
  Shuffle,
  Eye,
  EyeOff,
  ArrowLeftRight,
  CheckCircle2,
  Flame,
  Trophy,
  Blocks,
  Sparkles,
} from 'lucide-react';
import type { ChineseWord } from '@/services/chinese/dataset/types';
import { speakChineseOnline } from '@/services/chinese/passiveLearningService';
import { playSuccessChime, playErrorBuzz, clickTick } from '@/lib/fx';
import { usePrefs } from '@/lib/prefs';
import { getHanziBreakdown, getPerCharPinyin } from '@/services/chinese/radicals/hanziBreakdown';

interface DailyDateFlashcardModalProps {
  dateISO: string;
  dateLabel: string;
  words: ChineseWord[];
  onClose: () => void;
  /** Opsional: ubah label badge atas (default: 'Flashcard Tanggal Khusus') */
  badgeLabel?: string;
  /** Opsional: ubah judul modal */
  title?: string;
  /** Opsional: ubah subjudul di sebelah badge */
  subtitle?: string;
  /** Opsional: catatan saat selesai */
  doneNote?: string;
  /** Opsional: label chip kiri atas per kartu (mis. 'Bab 3 · n.') */
  cardTagFn?: (word: ChineseWord) => string;
  /** Opsional: callback saat user menilai kartu (untuk sinkron status hafalan Buku Kuliah) */
  onWordRated?: (wordId: string, known: boolean) => void;
}

function shuffleWords<T>(arr: T[]): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function DailyDateFlashcardModal({
  dateISO,
  dateLabel,
  words,
  onClose,
  badgeLabel,
  title,
  subtitle,
  doneNote,
  cardTagFn,
  onWordRated,
}: DailyDateFlashcardModalProps) {
  const { sound, arcade } = usePrefs();

  const [queue, setQueue] = useState<ChineseWord[]>(() => [...words]);
  const [masteredIds, setMasteredIds] = useState<string[]>([]);
  const [failedIds, setFailedIds] = useState<string[]>([]);
  const [isFlipped, setIsFlipped] = useState(false);
  const [direction, setDirection] = useState<'hanzi_to_id' | 'id_to_hanzi'>('hanzi_to_id');
  const [showPinyinOnFront, setShowPinyinOnFront] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [showRadicals, setShowRadicals] = useState(false);

  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [totalAttempts, setTotalAttempts] = useState(0);
  const [playingAudio, setPlayingAudio] = useState(false);

  const currentWord: ChineseWord | undefined = queue[0];
  const isDone = queue.length === 0;
  const totalUnique = words.length;
  const masteredCount = masteredIds.length;
  const progressPct = totalUnique > 0 ? Math.round((masteredCount / totalUnique) * 100) : 0;

  const perChar = useMemo(
    () => (currentWord && showRadicals ? getPerCharPinyin(currentWord) : []),
    [currentWord, showRadicals]
  );

  // Putar audio otomatis saat kartu baru muncul (khusus mode Hanzi → Arti) atau saat dibalik (Arti → Hanzi)
  useEffect(() => {
    if (!autoSpeak || !sound || !currentWord || isDone) return;
    if (direction === 'hanzi_to_id' && !isFlipped) {
      speakChineseOnline(currentWord.hanzi).catch(() => undefined);
    } else if (direction === 'id_to_hanzi' && isFlipped) {
      speakChineseOnline(currentWord.hanzi).catch(() => undefined);
    }
  }, [currentWord?.id, isFlipped, direction, autoSpeak, sound, isDone]);

  const handleSpeak = async (text: string) => {
    setPlayingAudio(true);
    try {
      await speakChineseOnline(text);
    } finally {
      setPlayingAudio(false);
    }
  };

  const handleFlip = () => {
    if (isDone) return;
    clickTick(sound);
    setIsFlipped((f) => !f);
  };

  const handleRate = (known: boolean) => {
    if (!currentWord || !isFlipped) return;
    setTotalAttempts((n) => n + 1);
    onWordRated?.(currentWord.id, known);

    if (known) {
      playSuccessChime(sound);
      const nextStreak = streak + 1;
      setStreak(nextStreak);
      setBestStreak((b) => Math.max(b, nextStreak));
      setMasteredIds((prev) => (prev.includes(currentWord.id) ? prev : [...prev, currentWord.id]));

      const nextQueue = queue.slice(1);
      setQueue(nextQueue);
      setIsFlipped(false);
      setShowRadicals(false);

      if (nextQueue.length === 0 && arcade) {
        confetti({ particleCount: 85, spread: 80, origin: { y: 0.6 } });
      }
    } else {
      playErrorBuzz(sound);
      setStreak(0);
      setFailedIds((prev) => (prev.includes(currentWord.id) ? prev : [...prev, currentWord.id]));
      // Masukkan kembali ke akhir antrean supaya diulang sampai benar-benar hafal
      setQueue((prev) => [...prev.slice(1), currentWord]);
      setIsFlipped(false);
      setShowRadicals(false);
    }
  };

  const handleRestart = (shouldShuffle: boolean) => {
    clickTick(sound);
    setQueue(shouldShuffle ? shuffleWords(words) : [...words]);
    setMasteredIds([]);
    setFailedIds([]);
    setIsFlipped(false);
    setShowRadicals(false);
    setStreak(0);
    setBestStreak(0);
    setTotalAttempts(0);
  };

  const handleShuffleRemaining = () => {
    clickTick(sound);
    setQueue((prev) => shuffleWords(prev));
    setIsFlipped(false);
    setShowRadicals(false);
  };

  // Keyboard shortcuts: Space/Enter balik kartu, 1 Belum Hafal, 2 Sudah Hafal, A putar audio, Esc tutup
  const actionsRef = useRef({ handleFlip, handleRate, handleSpeak, currentWord, isFlipped, isDone, onClose });
  actionsRef.current = { handleFlip, handleRate, handleSpeak, currentWord, isFlipped, isDone, onClose };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const a = actionsRef.current;
      if (e.key === 'Escape') {
        a.onClose();
        return;
      }
      if (a.isDone) return;
      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        a.handleFlip();
      } else if (a.isFlipped && e.key === '1') {
        a.handleRate(false);
      } else if (a.isFlipped && e.key === '2') {
        a.handleRate(true);
      } else if (e.key.toLowerCase() === 'a' && a.currentWord) {
        a.handleSpeak(a.currentWord.hanzi);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-[#FFFDF9] dark:bg-[#11192B] border border-zinc-200 dark:border-[#24324E] rounded-3xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl p-4 sm:p-6 space-y-4 animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Modal */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900/60 text-[11px] font-extrabold text-[#C0392B] dark:text-[#FB7185]">
                {badgeLabel || 'Flashcard Tanggal Khusus'}
              </span>
              <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
                {subtitle || `${dateLabel} (${dateISO})`}
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-extrabold text-zinc-900 dark:text-zinc-100 mt-1">
              {title || `Hafalan ${totalUnique} Kata Baru Hari Ini`}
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

        {/* Progress & Kontrol Cepat */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-xs font-bold">
            <span className="text-zinc-600 dark:text-zinc-300">
              Hafal: <strong className="text-emerald-600 dark:text-emerald-400">{masteredCount}</strong> / {totalUnique}
              {!isDone && queue.length > 0 && (
                <span className="text-zinc-400 font-normal ml-1.5">({queue.length} tersisa di antrean)</span>
              )}
            </span>
            <span className="px-2.5 py-0.5 rounded-full bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 inline-flex items-center gap-1">
              <Flame className="w-3.5 h-3.5" /> {streak}
              {bestStreak > streak && <span className="text-[10px] opacity-80">(Rekor: {bestStreak})</span>}
            </span>
          </div>

          <div className="h-2 rounded-full bg-zinc-200 dark:bg-[#0B111E] overflow-hidden">
            <div
              className="h-full bg-linear-to-r from-[#E11D48] to-emerald-500 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {!isDone && (
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  clickTick(sound);
                  setDirection((d) => (d === 'hanzi_to_id' ? 'id_to_hanzi' : 'hanzi_to_id'));
                  setIsFlipped(false);
                }}
                className="px-2.5 py-1 rounded-xl border border-zinc-200 dark:border-[#24324E] bg-white dark:bg-[#151E32] text-[11px] font-bold text-zinc-700 dark:text-zinc-200 hover:border-blue-400 inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeftRight className="w-3 h-3 text-blue-500" />
                {direction === 'hanzi_to_id' ? 'Hanzi → Arti' : 'Arti → Hanzi'}
              </button>

              {direction === 'hanzi_to_id' && (
                <button
                  type="button"
                  onClick={() => setShowPinyinOnFront((v) => !v)}
                  className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                    showPinyinOnFront
                      ? 'bg-blue-50 dark:bg-blue-950/40 border-blue-300 dark:border-blue-800 text-blue-700 dark:text-blue-300'
                      : 'bg-white dark:bg-[#151E32] border-zinc-200 dark:border-[#24324E] text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  {showPinyinOnFront ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                  {showPinyinOnFront ? 'Pinyin Depan: ON' : 'Pinyin Depan: OFF'}
                </button>
              )}

              <button
                type="button"
                onClick={() => setAutoSpeak((v) => !v)}
                className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                  autoSpeak
                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                    : 'bg-white dark:bg-[#151E32] border-zinc-200 dark:border-[#24324E] text-zinc-500'
                }`}
              >
                <Volume2 className="w-3 h-3" />
                {autoSpeak ? 'Auto-Suara: ON' : 'Auto-Suara: OFF'}
              </button>

              <button
                type="button"
                onClick={handleShuffleRemaining}
                className="px-2.5 py-1 rounded-xl border border-zinc-200 dark:border-[#24324E] bg-white dark:bg-[#151E32] text-[11px] font-bold text-zinc-700 dark:text-zinc-200 hover:border-amber-400 inline-flex items-center gap-1 cursor-pointer ml-auto"
                title="Acak sisa kartu di antrean"
              >
                <Shuffle className="w-3 h-3 text-amber-500" /> Acak
              </button>
            </div>
          )}
        </div>

        {/* Area Kartu atau Layar Selesai */}
        {isDone ? (
          <div className="py-6 text-center space-y-5">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <Trophy className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h4 className="font-serif text-2xl font-black text-zinc-900 dark:text-zinc-100">
                Semua {totalUnique} Kata {dateLabel} Tuntas!
              </h4>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                {doneNote || 'Latihan cepat selesai (tidak mengubah jadwal SRS Program Harian).'}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 max-w-md mx-auto">
              <div className="p-3 rounded-2xl bg-white dark:bg-[#151E32] border border-zinc-200 dark:border-[#24324E]">
                <p className="text-[11px] font-bold text-zinc-500">Hafal 1× Coba</p>
                <p className="text-lg font-black text-emerald-600 dark:text-emerald-400">
                  {Math.max(0, totalUnique - failedIds.length)}/{totalUnique}
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-white dark:bg-[#151E32] border border-zinc-200 dark:border-[#24324E]">
                <p className="text-[11px] font-bold text-zinc-500">Total Putaran</p>
                <p className="text-lg font-black text-indigo-600 dark:text-indigo-400">{totalAttempts}×</p>
              </div>
              <div className="p-3 rounded-2xl bg-white dark:bg-[#151E32] border border-zinc-200 dark:border-[#24324E]">
                <p className="text-[11px] font-bold text-zinc-500">Streak Tertinggi</p>
                <p className="text-lg font-black text-rose-600 dark:text-rose-400 flex items-center justify-center gap-1">
                  <Flame className="w-4 h-4" /> {bestStreak}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => handleRestart(true)}
                className="px-5 py-2.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Shuffle className="w-3.5 h-3.5" /> Acak & Ulangi Semua
              </button>
              <button
                type="button"
                onClick={() => handleRestart(false)}
                className="px-4 py-2.5 rounded-xl bg-white dark:bg-[#1C2742] border border-zinc-300 dark:border-[#2D3D60] text-zinc-800 dark:text-zinc-200 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Urutan Asli
              </button>
            </div>
          </div>
        ) : currentWord ? (
          <div className="space-y-4">
            {/* Kartu Utama */}
            <div
              onClick={handleFlip}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  handleFlip();
                }
              }}
              className="min-h-[260px] rounded-3xl border-2 border-zinc-200 dark:border-[#24324E] hover:border-[#E11D48]/50 bg-white dark:bg-[#151E32] p-6 sm:p-8 flex flex-col justify-between transition-all cursor-pointer select-none shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-0.5 rounded-lg bg-zinc-100 dark:bg-[#0B111E] text-[11px] font-bold text-zinc-600 dark:text-zinc-300">
                  {cardTagFn
                    ? cardTagFn(currentWord)
                    : `HSK ${currentWord.hskLevel}${currentWord.partOfSpeech ? ` · ${currentWord.partOfSpeech}` : ''}`}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleSpeak(currentWord.hanzi);
                    }}
                    className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/60 cursor-pointer"
                    title="Dengarkan kata (A)"
                  >
                    <Volume2 className={`w-4 h-4 ${playingAudio ? 'animate-pulse' : ''}`} />
                  </button>
                </div>
              </div>

              {/* Konten Tengah */}
              {!isFlipped ? (
                <div className="py-6 text-center space-y-2.5">
                  {direction === 'hanzi_to_id' ? (
                    <>
                      <div className="font-serif text-6xl sm:text-7xl font-black text-zinc-900 dark:text-zinc-100 tracking-wide">
                        {currentWord.hanzi}
                      </div>
                      {showPinyinOnFront && (
                        <div className="font-mono text-lg font-bold text-blue-600 dark:text-blue-400">
                          {currentWord.pinyin}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="space-y-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                        Apa bahasa Mandarinnya?
                      </span>
                      <div className="text-2xl sm:text-3xl font-extrabold text-zinc-900 dark:text-zinc-100">
                        {currentWord.meanings.join(', ')}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-3 text-center space-y-3 animate-in fade-in duration-150">
                  <div className="space-y-1">
                    <div className="font-serif text-5xl sm:text-6xl font-black text-[#C0392B] dark:text-[#FB7185]">
                      {currentWord.hanzi}
                    </div>
                    <div className="font-mono text-lg font-bold text-indigo-700 dark:text-indigo-400">
                      {currentWord.pinyin}
                    </div>
                    <div className="text-base sm:text-lg font-extrabold text-zinc-900 dark:text-zinc-100 pt-1">
                      {currentWord.meanings.join(', ')}
                    </div>
                  </div>

                  {/* Contoh kalimat + audio */}
                  {currentWord.exampleSentences?.[0] && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="text-left p-3.5 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/80 dark:border-sky-800/50 space-y-1"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="font-serif text-sm sm:text-base font-bold text-zinc-900 dark:text-zinc-100">
                          {currentWord.exampleSentences[0].hanzi}
                        </p>
                        <button
                          type="button"
                          onClick={() => handleSpeak(currentWord.exampleSentences![0].hanzi)}
                          className="p-1.5 rounded-lg bg-white/80 dark:bg-[#151E32] text-blue-600 dark:text-blue-400 hover:bg-blue-100 shrink-0 cursor-pointer"
                          title="Dengarkan kalimat"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="font-mono text-xs text-indigo-700 dark:text-indigo-400">
                        {currentWord.exampleSentences[0].pinyin}
                      </p>
                      <p className="text-xs text-zinc-600 dark:text-zinc-300 italic">
                        "{currentWord.exampleSentences[0].meaning}"
                      </p>
                    </div>
                  )}

                  {/* Toggle Bedah Radikal Ringkas */}
                  <div onClick={(e) => e.stopPropagation()} className="text-left">
                    <button
                      type="button"
                      onClick={() => setShowRadicals((v) => !v)}
                      className="text-[11px] font-bold text-zinc-500 hover:text-[#E11D48] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Blocks className="w-3.5 h-3.5" />
                      {showRadicals ? 'Sembunyikan Bedah Radikal' : 'Intip Radikal & Tips Mengingat'}
                    </button>

                    {showRadicals && (
                      <div className="mt-2 space-y-1.5">
                        {perChar.map(({ char, pinyin }, idx) => {
                          const bd = getHanziBreakdown(char, pinyin);
                          if (!bd) return null;
                          return (
                            <div
                              key={`${char}-${idx}`}
                              className="p-2.5 rounded-xl bg-zinc-50 dark:bg-[#0B111E] border border-zinc-200 dark:border-[#24324E] text-[11px] space-y-0.5"
                            >
                              <p className="font-bold text-zinc-800 dark:text-zinc-200">
                                {bd.char} [{bd.pinyin}] · Radikal: {bd.mainRadical.glyph} ({bd.mainRadical.meaning})
                              </p>
                              <p className="text-zinc-600 dark:text-zinc-400">{bd.memoryTip}</p>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className="text-center text-[11px] font-semibold text-zinc-400 dark:text-zinc-500 pt-2">
                {!isFlipped
                  ? 'Klik kartu atau tekan Spasi untuk melihat jawaban'
                  : 'Nilai hafalanmu di bawah (1 = Ulang · 2 = Sudah Hafal)'}
              </div>
            </div>

            {/* Tombol Aksi Bawah */}
            {!isFlipped ? (
              <button
                type="button"
                onClick={handleFlip}
                className="w-full py-3.5 rounded-2xl bg-zinc-900 dark:bg-zinc-100 hover:opacity-90 text-white dark:text-zinc-900 font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer shadow-xs"
              >
                <Sparkles className="w-4 h-4" /> Buka Jawaban (Spasi)
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleRate(false)}
                  className="py-3.5 px-4 rounded-2xl bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 border-2 border-rose-300 dark:border-rose-800 text-rose-800 dark:text-rose-200 font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-transform active:scale-95"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Belum Hafal (1)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleRate(true)}
                  className="py-3.5 px-4 rounded-2xl bg-emerald-600 hover:bg-emerald-700 border-2 border-emerald-700 text-white font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm transition-transform active:scale-95"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Sudah Hafal (2)</span>
                </button>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
