import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Volume2, X } from 'lucide-react';
import type { ChineseWord } from '@/services/chinese/dataset/types';
import { StrokeOrderViewer } from '@/features/chinese/StrokeOrderViewer';
import { getHanziBreakdown, getPerCharPinyin } from '@/services/chinese/radicals/hanziBreakdown';
import { findRadicalsForHanzi } from '@/services/chinese/radicals/radicalMap';
import { getWordExampleSentence } from '@/services/chinese/exampleSentenceService';
import { speakChineseOnline } from '@/services/chinese/passiveLearningService';
import { clickTick } from '@/lib/fx';
import { usePrefs } from '@/lib/prefs';

interface HistoryWordDetailModalProps {
  words: ChineseWord[];
  initialIndex: number;
  contextLabel?: string;
  onClose: () => void;
}

const CJK_CHAR_RE = /[\u4e00-\u9fff]/;

export function HistoryWordDetailModal({
  words,
  initialIndex,
  contextLabel,
  onClose,
}: HistoryWordDetailModalProps) {
  const { sound } = usePrefs();
  const [wordIndex, setWordIndex] = useState(() =>
    Math.max(0, Math.min(initialIndex, Math.max(0, words.length - 1)))
  );
  const [activeCharIndex, setActiveCharIndex] = useState(0);
  const [playingWord, setPlayingWord] = useState(false);
  const [playingSentence, setPlayingSentence] = useState(false);

  const currentWord = words[wordIndex];
  const prevWord = wordIndex > 0 ? words[wordIndex - 1] : null;
  const nextWord = wordIndex < words.length - 1 ? words[wordIndex + 1] : null;

  // Reset karakter aktif setiap kali pindah kata
  useEffect(() => {
    setActiveCharIndex(0);
  }, [wordIndex]);

  // Shortcut keyboard: Panah Kiri/Kanan untuk Prev/Next, Esc untuk tutup
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowLeft' && wordIndex > 0) {
        e.preventDefault();
        clickTick(sound);
        setWordIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'ArrowRight' && wordIndex < words.length - 1) {
        e.preventDefault();
        clickTick(sound);
        setWordIndex((i) => Math.min(words.length - 1, i + 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [wordIndex, words.length, sound, onClose]);

  const wordChars = useMemo(() => {
    if (!currentWord) return [];
    const chars = Array.from(currentWord.hanzi).filter((c) => CJK_CHAR_RE.test(c));
    return chars.length > 0 ? chars : Array.from(currentWord.hanzi);
  }, [currentWord]);

  const perCharPinyin = useMemo(
    () => (currentWord ? getPerCharPinyin(currentWord) : []),
    [currentWord]
  );

  const safeCharIdx = Math.min(activeCharIndex, Math.max(0, wordChars.length - 1));
  const activeChar = wordChars[safeCharIdx] || '';
  const activeCharPy = perCharPinyin[safeCharIdx]?.pinyin || currentWord?.pinyin || '';

  const activeBreakdown = useMemo(
    () => (activeChar ? getHanziBreakdown(activeChar, activeCharPy) : null),
    [activeChar, activeCharPy]
  );

  const fallbackRadicals = useMemo(
    () => (!activeBreakdown && activeChar ? findRadicalsForHanzi(activeChar) : []),
    [activeBreakdown, activeChar]
  );

  const exampleSentence = useMemo(() => {
    if (!currentWord) return null;
    if (currentWord.exampleSentences?.[0]) {
      return currentWord.exampleSentences[0];
    }
    return getWordExampleSentence(
      currentWord.hanzi,
      currentWord.meanings.join(', '),
      currentWord.pinyin
    );
  }, [currentWord]);

  if (!currentWord) return null;

  const meaningText = currentWord.meanings.join(', ');

  const handlePlayWord = async () => {
    setPlayingWord(true);
    try {
      await speakChineseOnline(currentWord.hanzi);
    } finally {
      setPlayingWord(false);
    }
  };

  const handlePlaySentence = async () => {
    if (!exampleSentence) return;
    setPlayingSentence(true);
    try {
      await speakChineseOnline(exampleSentence.hanzi);
    } finally {
      setPlayingSentence(false);
    }
  };

  const goPrev = () => {
    if (!prevWord) return;
    clickTick(sound);
    setWordIndex((i) => Math.max(0, i - 1));
  };

  const goNext = () => {
    if (!nextWord) return;
    clickTick(sound);
    setWordIndex((i) => Math.min(words.length - 1, i + 1));
  };

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-in fade-in duration-150"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl bg-[#FFFDF9] dark:bg-[#151E32] border border-zinc-300 dark:border-[#24324E] rounded-3xl p-5 sm:p-6 space-y-5 shadow-2xl relative animate-in zoom-in-95 duration-150 text-zinc-900 dark:text-zinc-100 my-auto"
        style={{ boxShadow: '0 24px 60px -12px rgba(0, 0, 0, 0.5)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar: Hanzi + Pinyin + Badge HSK + Nomor Urut + Audio + Close */}
        <div className="flex items-center justify-between gap-3 border-b border-zinc-200 dark:border-[#24324E] pb-4">
          <div className="min-w-0 space-y-1">
            {contextLabel && (
              <div className="flex items-center gap-2 text-[11px] font-bold text-zinc-400">
                <span>{contextLabel}</span>
                <span>•</span>
                <span className="text-zinc-600 dark:text-zinc-300">
                  Kata {wordIndex + 1} / {words.length}
                </span>
              </div>
            )}
            <div className="flex items-baseline gap-3 flex-wrap min-w-0">
              <span className="font-serif text-3xl sm:text-4xl font-black text-zinc-900 dark:text-white tracking-wide">
                {currentWord.hanzi}
              </span>
              <span className="font-mono text-sm sm:text-base font-bold text-indigo-600 dark:text-indigo-400">
                {currentWord.pinyin}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 dark:bg-rose-950/60 text-[#C0392B] dark:text-[#FB7185] border border-rose-200 dark:border-rose-900">
                {currentWord.tags?.some((t) => t.startsWith('Bab '))
                  ? currentWord.tags.join(', ')
                  : `HSK ${currentWord.hskLevel}`}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePlayWord}
              className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-[#1C2742] border border-zinc-200 dark:border-[#2D3D60] text-zinc-700 dark:text-zinc-200 hover:text-[#C0392B] dark:hover:text-[#FB7185] text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
            >
              <Volume2 className={`w-4 h-4 ${playingWord ? 'animate-pulse text-blue-500' : ''}`} />
              Putar
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup popup"
              className="w-9 h-9 rounded-xl border border-zinc-200 dark:border-[#2D3D60] bg-white dark:bg-[#1C2742] hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center text-zinc-500 dark:text-zinc-300 font-bold cursor-pointer transition"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body: 2 kolom lega di desktop (Kiri: Urutan Goresan, Kanan: Arti + Kalimat + Radikal) */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          {/* Kolom Kiri */}
          <div className="md:col-span-6 space-y-3">
            {wordChars.length > 1 && (
              <div className="flex items-center gap-2">
                {wordChars.map((ch, idx) => (
                  <button
                    key={`${currentWord.id}-${ch}-${idx}`}
                    type="button"
                    onClick={() => {
                      clickTick(sound);
                      setActiveCharIndex(idx);
                    }}
                    className={`px-3 py-2 rounded-xl font-serif text-base font-bold border transition-all cursor-pointer flex-1 flex items-center justify-center gap-1.5 ${
                      safeCharIdx === idx
                        ? 'bg-[#C0392B] text-white border-[#A93226] shadow-xs'
                        : 'bg-white dark:bg-[#1C2742] text-zinc-700 dark:text-zinc-200 border-zinc-200 dark:border-[#2D3D60] hover:bg-zinc-50 dark:hover:bg-[#253252]'
                    }`}
                  >
                    <span className="text-lg">{ch}</span>
                    <span className="text-[11px] font-sans opacity-80">#{idx + 1}</span>
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-col items-center justify-center p-3 bg-zinc-50/70 dark:bg-[#0B111E] rounded-2xl border border-zinc-200 dark:border-[#24324E]">
              {activeChar && (
                <StrokeOrderViewer
                  key={`${currentWord.id}_${activeChar}_${safeCharIdx}`}
                  character={activeChar}
                  pinyin={activeBreakdown?.pinyin || activeCharPy}
                  meaning={meaningText}
                />
              )}
            </div>
          </div>

          {/* Kolom Kanan */}
          <div className="md:col-span-6 space-y-4">
            {/* Arti Mencolok */}
            <div className="p-4 sm:p-5 rounded-2xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200/80 dark:border-rose-900/60 space-y-1.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#C0392B] dark:text-[#FB7185] block">
                Arti Kosakata
              </span>
              <p className="text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-white leading-snug">
                {meaningText}
              </p>
              {currentWord.secondaryMeanings && currentWord.secondaryMeanings.length > 0 && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400 pt-0.5">
                  EN: {currentWord.secondaryMeanings.slice(0, 3).join(', ')}
                </p>
              )}
            </div>

            {/* Contoh Kalimat + Audio */}
            {exampleSentence && (
              <div className="p-4 rounded-2xl bg-blue-50/60 dark:bg-blue-950/25 border border-blue-200/70 dark:border-blue-900/60 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                    Contoh Kalimat
                  </span>
                  <button
                    type="button"
                    onClick={handlePlaySentence}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#151E32] border border-blue-200 dark:border-blue-800/70 text-blue-700 dark:text-blue-300 hover:bg-blue-100/70 dark:hover:bg-blue-950/60 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition shrink-0"
                    title="Dengarkan contoh kalimat"
                  >
                    <Volume2 className={`w-3.5 h-3.5 ${playingSentence ? 'animate-pulse' : ''}`} />
                    Dengar
                  </button>
                </div>
                <p className="font-serif text-base sm:text-lg font-bold text-zinc-900 dark:text-white leading-snug">
                  {exampleSentence.hanzi}
                </p>
                <p className="font-mono text-xs font-semibold text-blue-700 dark:text-blue-400">
                  {exampleSentence.pinyin}
                </p>
                <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  {exampleSentence.meaning}
                </p>
              </div>
            )}

            {/* Radikal & Tips Mengingat */}
            {activeBreakdown ? (
              <div className="p-4 sm:p-5 rounded-2xl bg-zinc-50 dark:bg-[#0B111E] border border-zinc-200 dark:border-[#24324E] space-y-3.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                    Radikal Karakter {activeBreakdown.char}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-zinc-200/70 dark:bg-[#1C2742] text-zinc-700 dark:text-zinc-200">
                    {activeBreakdown.etymologyLabel}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-white dark:bg-[#151E32] border border-zinc-200 dark:border-[#2D3D60] flex items-center justify-center font-serif text-2xl font-black text-[#C0392B] dark:text-[#FB7185] shrink-0">
                    {activeBreakdown.mainRadical.glyph}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm sm:text-base font-bold text-zinc-900 dark:text-white leading-tight">
                      {activeBreakdown.mainRadical.meaning}
                    </div>
                    <div className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {activeBreakdown.mainRadical.glyph !== activeBreakdown.mainRadical.canonical
                        ? `Varian dari ${activeBreakdown.mainRadical.canonical} · `
                        : ''}
                      {activeBreakdown.mainRadical.pinyin}
                    </div>
                  </div>
                </div>

                {activeBreakdown.components.length > 0 && (
                  <div className="space-y-1.5 pt-1 border-t border-zinc-200/70 dark:border-[#24324E]">
                    <span className="text-xs text-zinc-400 font-medium block">
                      Struktur {activeBreakdown.structureLabel}:
                    </span>
                    <div className="flex items-center gap-2 flex-wrap">
                      {activeBreakdown.components.map((comp, ci) => (
                        <span
                          key={`${comp.glyph}_${ci}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs bg-white dark:bg-[#151E32] border border-zinc-200 dark:border-[#2D3D60] text-zinc-800 dark:text-zinc-100"
                        >
                          <strong className="font-serif text-sm">{comp.glyph}</strong>
                          <span className="text-zinc-500 dark:text-zinc-400">{comp.label}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="p-3 rounded-xl bg-white dark:bg-[#151E32] border border-zinc-200/80 dark:border-[#2D3D60] text-xs sm:text-sm text-zinc-700 dark:text-zinc-200 leading-relaxed">
                  {activeBreakdown.memoryTip}
                </div>
              </div>
            ) : fallbackRadicals.length > 0 ? (
              <div className="p-4 rounded-2xl bg-zinc-50 dark:bg-[#0B111E] border border-zinc-200 dark:border-[#24324E] space-y-2.5">
                <span className="text-xs font-bold uppercase tracking-wider text-zinc-400 block">
                  Radikal Karakter {activeChar}
                </span>
                <div className="flex items-center gap-2 flex-wrap">
                  {fallbackRadicals.map((r) => (
                    <span
                      key={r.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#151E32] border border-zinc-200 dark:border-[#2D3D60] text-zinc-800 dark:text-zinc-100 text-xs sm:text-sm"
                    >
                      <strong className="font-serif text-base text-[#C0392B] dark:text-[#FB7185]">{r.radical}</strong>
                      <span>{r.meaning}</span>
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>

        {/* Footer Navigasi Prev / Next antar kata tanpa keluar popup */}
        {words.length > 1 && (
          <div className="flex items-center justify-between gap-2 pt-3 border-t border-zinc-200 dark:border-[#24324E]">
            <button
              type="button"
              disabled={!prevWord}
              onClick={goPrev}
              className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#1C2742] hover:bg-zinc-100 dark:hover:bg-[#253252] border border-zinc-200 dark:border-[#2D3D60] text-xs font-bold text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed transition"
            >
              <ChevronLeft className="w-4 h-4 shrink-0" />
              <span>Sebelumnya</span>
              {prevWord && (
                <span className="hidden sm:inline font-serif text-sm text-zinc-500 dark:text-zinc-400">
                  ({prevWord.hanzi})
                </span>
              )}
            </button>

            <span className="text-[11px] font-bold text-zinc-400 text-center">
              {wordIndex + 1} / {words.length}
              <span className="hidden sm:inline"> · ← / → pindah kata</span>
            </span>

            <button
              type="button"
              disabled={!nextWord}
              onClick={goNext}
              className="px-4 py-2.5 rounded-xl bg-[#C0392B] hover:bg-[#a93226] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed shadow-xs transition active:scale-95"
            >
              <span>Berikutnya</span>
              {nextWord && (
                <span className="hidden sm:inline font-serif text-sm opacity-90">
                  ({nextWord.hanzi})
                </span>
              )}
              <ChevronRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
