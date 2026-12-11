import { useState, useEffect, useRef } from 'react';
import confetti from 'canvas-confetti';
import {
  Image as ImageIcon,
  LayoutGrid,
  Swords,
  Flame,
  Trophy,
  Eye,
  EyeOff,
  Volume2,
  ArrowRight,
  RotateCcw,
  ChevronLeft,
  CheckCircle2,
  XCircle,
  Sparkles,
  Lightbulb,
} from 'lucide-react';
import {
  CLASSIFIERS,
  CLASSIFIER_BY_ID,
  ClassifierItem,
  ClassifierQuestion,
  ClassifierQuizMode,
  ClassifierQuizScope,
  buildClassifierQuiz,
} from '@/services/chinese/classifiers/classifierData';
import {
  ClassifierProgressSnapshot,
  getWeakClassifierIds,
  recordClassifierAnswer,
  recordClassifierSessionResult,
} from '@/services/chinese/classifiers/classifierProgress';
import { speakHanzi, playSuccessChime, playErrorBuzz, clickTick } from '@/lib/fx';
import { usePrefs } from '@/lib/prefs';
import { SpeakButton } from '../SpeakButton';

interface ClassifierQuizViewProps {
  progress: ClassifierProgressSnapshot;
  onProgressChange: (next: ClassifierProgressSnapshot) => void;
  /** Jika user klik "Latih Klasifier Ini" dari halaman Materi */
  initialFocusClassifierId?: string | null;
  onClearInitialFocus?: () => void;
}

function QuizImage({
  src,
  alt,
  fallback,
  className = 'w-full h-full object-cover',
}: {
  src: string;
  alt: string;
  fallback: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#FBF7F0] text-6xl select-none">
        {fallback}
      </div>
    );
  }
  return <img src={src} alt={alt} onError={() => setFailed(true)} className={className} />;
}

export function ClassifierQuizView({
  progress,
  onProgressChange,
  initialFocusClassifierId,
  onClearInitialFocus,
}: ClassifierQuizViewProps) {
  const { sound, arcade } = usePrefs();
  const weakIds = getWeakClassifierIds(progress);

  // Setup state
  const [scope, setScope] = useState<ClassifierQuizScope>('all');
  const [hideTextMode, setHideTextMode] = useState(false);
  const [hidePinyinMode, setHidePinyinMode] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [showHintInMode2, setShowHintInMode2] = useState(false);

  // Active session state
  const [activeMode, setActiveMode] = useState<ClassifierQuizMode | null>(null);
  const [questions, setQuestions] = useState<ClassifierQuestion[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [answered, setAnswered] = useState(false);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [missedIds, setMissedIds] = useState<string[]>([]);
  const [isFinished, setIsFinished] = useState(false);

  const startSession = (mode: ClassifierQuizMode, customScope?: ClassifierQuizScope) => {
    const usedScope = customScope ?? scope;
    const qs = buildClassifierQuiz(mode, usedScope, weakIds, 10);
    if (qs.length === 0) return;
    clickTick(sound);
    setActiveMode(mode);
    setQuestions(qs);
    setCurrentIdx(0);
    setSelectedIdx(null);
    setAnswered(false);
    setScore(0);
    setStreak(0);
    setBestStreak(0);
    setMissedIds([]);
    setIsFinished(false);
    setShowHintInMode2(false);
  };

  // Auto-start jika dipicu dari tombol "Latih Klasifier Ini" di Materi
  useEffect(() => {
    if (initialFocusClassifierId && CLASSIFIER_BY_ID[initialFocusClassifierId]) {
      setScope(initialFocusClassifierId);
      startSession('image_to_cl', initialFocusClassifierId);
      onClearInitialFocus?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFocusClassifierId]);

  const currentQ = questions[currentIdx];

  const handleChoose = async (optIdx: number) => {
    if (!currentQ || answered) return;
    setSelectedIdx(optIdx);
    setAnswered(true);

    let isCorrect = false;
    let targetClassifierId = '';
    let spokenPhrase = '';

    if (currentQ.kind === 'image_to_cl') {
      const picked = currentQ.options[optIdx];
      isCorrect = picked?.id === currentQ.correct.id;
      targetClassifierId = currentQ.correct.id;
      spokenPhrase = currentQ.card.fullZh;
    } else {
      const picked = currentQ.options[optIdx];
      isCorrect = picked?.id === currentQ.correctCard.id;
      targetClassifierId = currentQ.target.id;
      spokenPhrase = currentQ.correctCard.fullZh;
    }

    if (isCorrect) {
      playSuccessChime(sound);
      const nextStreak = streak + 1;
      setScore((s) => s + 1);
      setStreak(nextStreak);
      setBestStreak((b) => Math.max(b, nextStreak));
      if (arcade && nextStreak > 0 && nextStreak % 4 === 0) {
        confetti({ particleCount: 28, spread: 55, origin: { y: 0.72 } });
      }
    } else {
      playErrorBuzz(sound);
      setStreak(0);
      setMissedIds((prev) => (prev.includes(targetClassifierId) ? prev : [...prev, targetClassifierId]));
    }

    if (autoSpeak && sound && spokenPhrase) {
      setTimeout(() => speakHanzi(spokenPhrase), 140);
    }

    const updated = await recordClassifierAnswer(targetClassifierId, isCorrect);
    onProgressChange(updated);
  };

  const handleNext = async () => {
    if (!activeMode) return;
    clickTick(sound);
    if (currentIdx + 1 >= questions.length) {
      setIsFinished(true);
      const pct = questions.length > 0 ? Math.round((score / questions.length) * 100) : 0;
      if (arcade && pct >= 80) {
        confetti({ particleCount: 75, spread: 80, origin: { y: 0.6 } });
      }
      const updated = await recordClassifierSessionResult(activeMode, score, questions.length, bestStreak);
      onProgressChange(updated);
    } else {
      setCurrentIdx((i) => i + 1);
      setSelectedIdx(null);
      setAnswered(false);
      setShowHintInMode2(false);
    }
  };

  // Keyboard shortcuts: 1-4 pilih jawaban, Enter / Space lanjut soal
  const actionsRef = useRef({ handleChoose, handleNext });
  actionsRef.current = { handleChoose, handleNext };

  useEffect(() => {
    if (!activeMode || isFinished) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!answered) {
        if (e.key === '1') actionsRef.current.handleChoose(0);
        else if (e.key === '2') actionsRef.current.handleChoose(1);
        else if (e.key === '3') actionsRef.current.handleChoose(2);
        else if (e.key === '4') actionsRef.current.handleChoose(3);
      } else if (e.key === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        actionsRef.current.handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeMode, isFinished, answered]);

  // ── 1. LAYAR PILIH MODE ──────────────────────────────────────────────────
  if (!activeMode) {
    const focusCl: ClassifierItem | null =
      scope !== 'all' && scope !== 'hsk12' && scope !== 'hsk123' && scope !== 'weak'
        ? CLASSIFIER_BY_ID[scope] ?? null
        : null;

    const modeCards: Array<{
      id: ClassifierQuizMode;
      title: string;
      badge: string;
      desc: string;
      icon: React.ReactNode;
      tone: string;
    }> = [
      {
        id: 'image_to_cl',
        title: 'Tebak dari Gambar',
        badge: 'Gambar → 量词',
        desc: 'Muncul ilustrasi benda yang menarik, lalu pilih 1 dari 4 klasifier dengan pengecoh cerdas. Bisa sembunyikan teks benda!',
        icon: <ImageIcon className="w-6 h-6 text-[#C0392B] dark:text-[#FB7185]" />,
        tone: 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/60',
      },
      {
        id: 'cl_to_image',
        title: 'Cari Benda yang Cocok',
        badge: '量词 → 4 Gambar',
        desc: 'Latihan arah balik! Diberi 1 klasifier (mis. 条 tiáo), pilih 1 dari 4 kartu ilustrasi yang benar-benar cocok.',
        icon: <LayoutGrid className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />,
        tone: 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-900/60',
      },
      {
        id: 'duel_traps',
        title: 'Duel Jebakan',
        badge: 'Jangan Tertukar!',
        desc: 'Khusus melatih pasangan mirip secara bergantian: 件 vs 条, 只 vs 条, 棵 vs 颗, 把 vs 支, 台 vs 部, 次 vs 遍.',
        icon: <Swords className="w-6 h-6 text-amber-600 dark:text-amber-400" />,
        tone: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-900/60',
      },
    ];

    return (
      <div className="space-y-5">
        {/* Pengaturan Cakupan & Preferensi Latihan */}
        <div className="bg-white dark:bg-[#151E32] border border-zinc-200 dark:border-[#24324E] rounded-2xl p-4 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Cakupan Materi Latihan
              </h4>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                Pilih level HSK atau fokus pada klasifier yang masih sering salah.
              </p>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { id: 'all', label: `Semua (${CLASSIFIERS.length})` },
                  { id: 'hsk12', label: 'HSK 1–2' },
                  { id: 'hsk123', label: 'HSK 1–3' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setScope(item.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    scope === item.id
                      ? 'bg-[#E11D48] text-white border-[#BE123C] shadow-xs'
                      : 'bg-zinc-50 dark:bg-[#0B111E] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-[#24324E] hover:bg-zinc-100 dark:hover:bg-[#1C2742]'
                  }`}
                >
                  {item.label}
                </button>
              ))}

              {weakIds.length >= 2 && (
                <button
                  type="button"
                  onClick={() => setScope('weak')}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    scope === 'weak'
                      ? 'bg-amber-600 text-white border-amber-700 shadow-xs'
                      : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60 hover:bg-amber-100'
                  }`}
                >
                  Perlu Diperkuat ({weakIds.length})
                </button>
              )}

              {focusCl && (
                <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 text-white">
                  Fokus: {focusCl.hanzi} ({focusCl.pinyin})
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 pt-2.5 border-t border-zinc-100 dark:border-[#24324E]">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={hideTextMode}
                onChange={(e) => setHideTextMode(e.target.checked)}
                className="rounded border-zinc-300 accent-[#E11D48] w-3.5 h-3.5"
              />
              <span>Mode Visual Murni (sembunyikan Hanzi benda)</span>
            </label>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={hidePinyinMode}
                onChange={(e) => setHidePinyinMode(e.target.checked)}
                className="rounded border-zinc-300 accent-[#E11D48] w-3.5 h-3.5"
              />
              <span>Sembunyikan Pinyin (latih baca Hanzi saja)</span>
            </label>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoSpeak}
                onChange={(e) => setAutoSpeak(e.target.checked)}
                className="rounded border-zinc-300 accent-[#E11D48] w-3.5 h-3.5"
              />
              <span>Otomatis putar audio setelah menjawab</span>
            </label>
          </div>
        </div>

        {/* 3 Kartu Mode Latihan */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {modeCards.map((m) => {
            const best = progress.modeBest[m.id];
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => startSession(m.id)}
                className="group text-left bg-white dark:bg-[#151E32] border border-zinc-200 dark:border-[#24324E] hover:border-[#E11D48]/70 dark:hover:border-rose-500/70 rounded-3xl p-5 flex flex-col justify-between gap-4 transition-all cursor-pointer shadow-xs hover:shadow-md active:scale-[0.99]"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center ${m.tone}`}>
                      {m.icon}
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-zinc-100 dark:bg-[#0B111E] border border-zinc-200 dark:border-[#24324E] text-[11px] font-bold text-zinc-600 dark:text-zinc-300">
                      {m.badge}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-extrabold text-zinc-900 dark:text-zinc-100 group-hover:text-[#E11D48] transition-colors">
                      {m.title}
                    </h3>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed mt-1">
                      {m.desc}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-zinc-100 dark:border-[#24324E] flex items-center justify-between text-xs">
                  {best.sessions > 0 ? (
                    <span className="font-bold text-zinc-600 dark:text-zinc-300 flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
                        <Trophy className="w-3.5 h-3.5" /> {best.bestPct}%
                      </span>
                      <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400">
                        <Flame className="w-3.5 h-3.5" /> {best.bestStreak}
                      </span>
                    </span>
                  ) : (
                    <span className="text-zinc-400 dark:text-zinc-500 font-medium">10 soal / ronde</span>
                  )}

                  <span className="font-extrabold text-[#E11D48] inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    Mulai <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // ── 2. LAYAR SELESAI SESI ────────────────────────────────────────────────
  if (isFinished) {
    const pct = questions.length > 0 ? Math.round((score / questions.length) * 100) : 0;
    return (
      <div className="bg-[#FFFDF9] dark:bg-[#151E32] border border-zinc-200 dark:border-[#24324E] rounded-3xl p-6 sm:p-10 text-center space-y-6 max-w-2xl mx-auto shadow-sm animate-in zoom-in-95 duration-200">
        <div className="w-16 h-16 mx-auto rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700/60 flex items-center justify-center text-amber-600 dark:text-amber-400">
          <Trophy className="w-8 h-8" />
        </div>

        <div className="space-y-1">
          <h3 className="font-serif text-2xl sm:text-3xl font-black text-zinc-900 dark:text-zinc-100">
            {pct >= 90 ? 'Luar Biasa! Makin Nempel!' : pct >= 70 ? 'Bagus Sekali!' : 'Sesi Selesai — Terus Latih!'}
          </h3>
          <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400">
            Akurasi & status penguasaan klasifier sudah diperbarui untuk akunmu.
          </p>
        </div>

        {/* Kartu Statistik */}
        <div className="grid grid-cols-3 gap-3 max-w-md mx-auto">
          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0B111E] border border-zinc-200 dark:border-[#24324E]">
            <p className="text-[11px] font-bold text-zinc-500">Skor</p>
            <p className="text-xl font-black text-emerald-600 dark:text-emerald-400 mt-0.5">
              {score}/{questions.length}
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0B111E] border border-zinc-200 dark:border-[#24324E]">
            <p className="text-[11px] font-bold text-zinc-500">Akurasi</p>
            <p className="text-xl font-black text-indigo-600 dark:text-indigo-400 mt-0.5">{pct}%</p>
          </div>
          <div className="p-3.5 rounded-2xl bg-white dark:bg-[#0B111E] border border-zinc-200 dark:border-[#24324E]">
            <p className="text-[11px] font-bold text-zinc-500">Streak Tertinggi</p>
            <p className="text-xl font-black text-rose-600 dark:text-rose-400 mt-0.5 flex items-center justify-center gap-1">
              <Flame className="w-4 h-4" /> {bestStreak}
            </p>
          </div>
        </div>

        {/* Daftar klasifier yang keliru di ronde ini */}
        {missedIds.length > 0 && (
          <div className="text-left p-4 rounded-2xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200/80 dark:border-rose-900/50 space-y-2.5">
            <p className="text-xs font-extrabold text-rose-800 dark:text-rose-300">
              Klasifier yang Perlu Diingat Ulang ({missedIds.length}):
            </p>
            <div className="flex flex-wrap gap-2">
              {missedIds.map((id) => {
                const cl = CLASSIFIER_BY_ID[id];
                if (!cl) return null;
                return (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#151E32] border border-rose-200 dark:border-rose-800/60 text-xs"
                  >
                    <span className="font-serif font-black text-base text-[#C0392B] dark:text-[#FB7185]">
                      {cl.hanzi}
                    </span>
                    <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400">{cl.pinyin}</span>
                    <span className="text-zinc-500 dark:text-zinc-400">— {cl.visualTag}</span>
                  </span>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => startSession(activeMode)}
            className="w-full sm:w-auto px-5 py-3 rounded-2xl bg-[#E11D48] hover:bg-[#BE123C] text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" /> Main Ronde Lagi
          </button>
          <button
            type="button"
            onClick={() => setActiveMode(null)}
            className="w-full sm:w-auto px-5 py-3 rounded-2xl bg-white dark:bg-[#1C2742] border border-zinc-300 dark:border-[#2D3D60] text-zinc-800 dark:text-zinc-200 font-bold text-xs sm:text-sm cursor-pointer"
          >
            Pilih Mode Lain
          </button>
        </div>
      </div>
    );
  }

  // ── 3. LAYAR SOAL AKTIF ──────────────────────────────────────────────────
  if (!currentQ) return null;

  const progressPct = Math.round(((currentIdx + (answered ? 1 : 0)) / questions.length) * 100);
  const modeTitle =
    activeMode === 'image_to_cl'
      ? 'Tebak dari Gambar'
      : activeMode === 'cl_to_image'
      ? 'Cari Benda Cocok'
      : 'Duel Jebakan';

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      {/* Top Bar Sesi */}
      <div className="bg-white dark:bg-[#151E32] border border-zinc-200 dark:border-[#24324E] rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setActiveMode(null)}
            className="p-1.5 rounded-xl bg-zinc-100 dark:bg-[#0B111E] hover:bg-zinc-200 dark:hover:bg-[#1C2742] text-zinc-700 dark:text-zinc-300 cursor-pointer"
            title="Kembali pilih mode"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <div>
            <p className="text-xs font-extrabold text-zinc-900 dark:text-zinc-100">{modeTitle}</p>
            <p className="text-[11px] text-zinc-500">
              Soal {currentIdx + 1} / {questions.length}
            </p>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="flex-1 min-w-[120px] max-w-xs h-2.5 rounded-full bg-zinc-100 dark:bg-[#0B111E] overflow-hidden border border-zinc-200 dark:border-[#24324E]">
          <div
            className="h-full bg-linear-to-r from-[#E11D48] to-amber-500 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Stats + Toggle Visual Murni & Pinyin */}
        <div className="flex items-center gap-2 text-xs font-bold flex-wrap">
          {currentQ.kind === 'image_to_cl' && (
            <button
              type="button"
              onClick={() => setHideTextMode((v) => !v)}
              className={`px-2.5 py-1 rounded-xl border inline-flex items-center gap-1 cursor-pointer text-[11px] ${
                hideTextMode
                  ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300'
                  : 'bg-zinc-50 dark:bg-[#0B111E] border-zinc-200 dark:border-[#24324E] text-zinc-600 dark:text-zinc-400'
              }`}
              title="Sembunyikan teks benda agar menebak murni dari gambar"
            >
              {hideTextMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{hideTextMode ? 'Visual Murni' : 'Teks Aktif'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setHidePinyinMode((v) => !v)}
            className={`px-2.5 py-1 rounded-xl border inline-flex items-center gap-1 cursor-pointer text-[11px] ${
              hidePinyinMode
                ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                : 'bg-zinc-50 dark:bg-[#0B111E] border-zinc-200 dark:border-[#24324E] text-zinc-600 dark:text-zinc-400'
            }`}
            title="Sembunyikan Pinyin pada pilihan klasifier agar melatih baca Hanzi saja"
          >
            {hidePinyinMode ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{hidePinyinMode ? 'Tanpa Pinyin' : 'Pinyin Aktif'}</span>
          </button>

          <span className="px-2.5 py-1 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 inline-flex items-center gap-1">
            <Flame className="w-3.5 h-3.5" /> {streak}
            {bestStreak > streak && <span className="text-[10px] opacity-80">(Rekor: {bestStreak})</span>}
          </span>
        </div>
      </div>

      {/* ── MODE 1 & MODE 3: GAMBAR → PILIH KLASIFIER ── */}
      {currentQ.kind === 'image_to_cl' ? (
        <div className="bg-[#FFFDF9] dark:bg-[#151E32] border border-zinc-200 dark:border-[#24324E] rounded-3xl p-5 sm:p-7 space-y-5 shadow-xs">
          {currentQ.duelTip && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 text-[11px] font-bold">
              <Swords className="w-3.5 h-3.5" /> Duel Jebakan — Perhatikan bentuk & kategori bendanya!
            </div>
          )}

          {/* Ilustrasi + Prompt Frasa */}
          <div className="flex flex-col sm:flex-row items-center gap-5 sm:gap-7 justify-center">
            <div className="w-52 h-52 sm:w-60 sm:h-60 rounded-3xl overflow-hidden border-2 border-amber-200/80 dark:border-[#2D3D60] bg-[#FBF7F0] shadow-md shrink-0">
              <QuizImage
                src={currentQ.card.imagePath}
                alt={currentQ.card.meaningId}
                fallback={currentQ.card.fallbackGlyph}
              />
            </div>

            <div className="text-center sm:text-left space-y-3 flex-1 min-w-0">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-400 dark:text-zinc-500 block">
                Klasifier apa yang paling tepat?
              </span>

              {!hideTextMode || answered ? (
                <div className="space-y-1.5">
                  <div className="font-serif text-3xl sm:text-4xl font-black text-zinc-900 dark:text-zinc-100 tracking-wide">
                    {answered ? (
                      <span className="inline-flex items-center gap-2 flex-wrap justify-center sm:justify-start">
                        <span>{currentQ.card.fullZh}</span>
                        <SpeakButton text={currentQ.card.fullZh} className="w-5 h-5" />
                      </span>
                    ) : (
                      currentQ.card.promptZh.split('___').map((part, i, arr) => (
                        <span key={i}>
                          {part}
                          {i < arr.length - 1 && (
                            <span className="inline-block mx-1.5 px-3 py-0.5 rounded-xl bg-rose-100 dark:bg-rose-950/70 border-2 border-dashed border-[#E11D48] text-[#E11D48] dark:text-rose-300 text-2xl sm:text-3xl align-middle">
                              ?
                            </span>
                          )}
                        </span>
                      ))
                    )}
                  </div>
                  <p className="text-sm font-bold text-zinc-700 dark:text-zinc-300">
                    {currentQ.card.meaningId}
                  </p>
                  {answered && (
                    <p className="font-mono text-sm font-bold text-indigo-700 dark:text-indigo-400">
                      {currentQ.card.fullPinyin}
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/60 text-indigo-800 dark:text-indigo-200 text-sm font-bold">
                    <Sparkles className="w-4 h-4" />
                    <span>Tebak murni dari ilustrasi di sebelah!</span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Jumlah: <strong className="font-serif text-sm text-zinc-800 dark:text-zinc-200">{currentQ.card.countZh}</strong>
                    {!hidePinyinMode && ` (${currentQ.card.countPinyin})`}
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* 4 Pilihan Klasifier */}
          <div key={`q-opts-${currentIdx}`} className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            {currentQ.options.map((opt, idx) => {
              const isSelected = selectedIdx === idx;
              const isCorrectOpt = opt.id === currentQ.correct.id;

              let cardClass =
                'bg-white dark:bg-[#1C2742] border-zinc-200 dark:border-[#2D3D60] hover:border-[#E11D48] hover:-translate-y-0.5 text-zinc-900 dark:text-zinc-100';
              if (answered) {
                if (isCorrectOpt) {
                  cardClass =
                    'bg-emerald-50 dark:bg-emerald-950/60 border-emerald-500 text-emerald-900 dark:text-emerald-200 ring-2 ring-emerald-400/40';
                } else if (isSelected && !isCorrectOpt) {
                  cardClass =
                    'bg-rose-50 dark:bg-rose-950/60 border-rose-500 text-rose-900 dark:text-rose-200';
                } else {
                  cardClass =
                    'bg-zinc-50 dark:bg-[#0F172A] border-zinc-200/70 dark:border-[#24324E]/60 text-zinc-400 dark:text-zinc-500 opacity-60';
                }
              }

              return (
                <button
                  key={`${currentIdx}-${opt.id}-${idx}`}
                  type="button"
                  disabled={answered}
                  onClick={() => handleChoose(idx)}
                  className={`relative p-4 rounded-2xl border-2 text-center transition-all cursor-pointer disabled:cursor-default ${cardClass}`}
                >
                  <span className="absolute top-2 left-2.5 text-[10px] font-bold opacity-50">
                    {idx + 1}
                  </span>
                  <div
                    className={`font-serif text-3xl sm:text-4xl font-black leading-none ${
                      !hidePinyinMode || answered ? 'mb-1.5' : 'py-1.5'
                    }`}
                  >
                    {opt.hanzi}
                  </div>
                  {(!hidePinyinMode || answered) && (
                    <div className="font-mono text-xs font-bold opacity-85">{opt.pinyin}</div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Panel Penjelasan Setelah Menjawab */}
          {answered && (() => {
            const picked = selectedIdx !== null ? currentQ.options[selectedIdx] : null;
            const isRight = picked?.id === currentQ.correct.id;
            return (
              <div
                className={`p-4 rounded-2xl border space-y-2 animate-in fade-in duration-150 ${
                  isRight
                    ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60'
                    : 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2 font-extrabold text-sm">
                    {isRight ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span className="text-emerald-800 dark:text-emerald-200">
                          Tepat! {currentQ.card.fullZh} ({currentQ.card.fullPinyin})
                        </span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                        <span className="text-rose-800 dark:text-rose-200">
                          Yang tepat: {currentQ.correct.hanzi} ({currentQ.correct.pinyin}) → {currentQ.card.fullZh}
                        </span>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => speakHanzi(currentQ.card.fullZh)}
                    className="px-2.5 py-1 rounded-xl bg-white/80 dark:bg-[#151E32] border border-zinc-200 dark:border-[#24324E] text-xs font-bold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Volume2 className="w-3.5 h-3.5" /> Dengar
                  </button>
                </div>

                <p className="text-xs text-zinc-700 dark:text-zinc-200 leading-relaxed">
                  {currentQ.card.whyId}
                </p>

                {!isRight && picked && (
                  <p className="text-[11px] text-rose-700 dark:text-rose-300">
                    Catatan: <strong className="font-serif">{picked.hanzi} ({picked.pinyin})</strong> dipakai untuk <em>{picked.visualTag.toLowerCase()}</em>.
                  </p>
                )}

                {currentQ.duelTip && (
                  <p className="text-[11px] font-bold text-amber-800 dark:text-amber-300 pt-1">
                    ⚔️ {currentQ.duelTip}
                  </p>
                )}

                <div className="pt-1 flex justify-end">
                  <button
                    type="button"
                    onClick={handleNext}
                    className="px-5 py-2.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    {currentIdx + 1 >= questions.length ? 'Lihat Hasil Sesi' : 'Soal Berikutnya'}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      ) : (
        /* ── MODE 2: KLASIFIER → PILIH 1 DARI 4 GAMBAR ── */
        <div className="bg-[#FFFDF9] dark:bg-[#151E32] border border-zinc-200 dark:border-[#24324E] rounded-3xl p-5 sm:p-7 space-y-5 shadow-xs">
          {/* Target Klasifier di atas */}
          <div className="text-center space-y-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-400 dark:text-zinc-500">
              Pilih gambar benda yang cocok dengan klasifier ini:
            </span>
            <div className="flex items-center justify-center gap-3">
              <span className="font-serif text-5xl sm:text-6xl font-black text-[#C0392B] dark:text-[#FB7185]">
                {currentQ.target.hanzi}
              </span>
              <div className="text-left">
                <div className="flex items-center gap-1.5">
                  {(!hidePinyinMode || answered) ? (
                    <span className="font-mono text-xl font-extrabold text-indigo-700 dark:text-indigo-400">
                      {currentQ.target.pinyin}
                    </span>
                  ) : (
                    <span className="text-xs font-bold px-2 py-0.5 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300">
                      Pinyin tersembunyi
                    </span>
                  )}
                  <SpeakButton text={currentQ.target.hanzi} className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
                  HSK {currentQ.target.hsk}
                </span>
              </div>
            </div>

            {!answered && (
              <div>
                {showHintInMode2 ? (
                  <p className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 text-xs font-bold">
                    <Lightbulb className="w-3.5 h-3.5" /> Petunjuk: {currentQ.target.visualTag}
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowHintInMode2(true)}
                    className="text-[11px] font-bold text-zinc-400 hover:text-amber-600 dark:hover:text-amber-400 cursor-pointer"
                  >
                    Butuh petunjuk bentuk? Klik di sini
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Grid 2x2 Kartu Ilustrasi */}
          <div key={`q-img-opts-${currentIdx}`} className="grid grid-cols-2 gap-3.5 max-w-xl mx-auto">
            {currentQ.options.map((card, idx) => {
              const isSelected = selectedIdx === idx;
              const isCorrectOpt = card.id === currentQ.correctCard.id;

              let borderClass =
                'border-zinc-200 dark:border-[#2D3D60] hover:border-[#E11D48] hover:-translate-y-0.5';
              if (answered) {
                if (isCorrectOpt) {
                  borderClass = 'border-emerald-500 ring-2 ring-emerald-400/50';
                } else if (isSelected && !isCorrectOpt) {
                  borderClass = 'border-rose-500 ring-2 ring-rose-400/40';
                } else {
                  borderClass = 'border-zinc-200/60 dark:border-[#24324E]/50 opacity-55';
                }
              }

              return (
                <button
                  key={`${currentIdx}-${card.id}-${idx}`}
                  type="button"
                  disabled={answered}
                  onClick={() => handleChoose(idx)}
                  className={`group relative rounded-2xl border-2 bg-white dark:bg-[#1C2742] overflow-hidden transition-all cursor-pointer disabled:cursor-default text-left shadow-2xs ${borderClass}`}
                >
                  <span className="absolute top-2 left-2 z-10 w-6 h-6 rounded-lg bg-white/90 dark:bg-[#0B111E]/90 border border-zinc-200 dark:border-[#24324E] text-[11px] font-extrabold text-zinc-700 dark:text-zinc-200 flex items-center justify-center shadow-2xs">
                    {idx + 1}
                  </span>

                  <div className="aspect-square w-full bg-[#FBF7F0] overflow-hidden">
                    <QuizImage
                      src={card.imagePath}
                      alt={card.meaningId}
                      fallback={card.fallbackGlyph}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  </div>

                  <div className="p-2.5 text-center border-t border-zinc-100 dark:border-[#24324E]">
                    {answered ? (
                      <>
                        <p className="font-serif text-sm font-black text-zinc-900 dark:text-zinc-100">
                          {card.fullZh}
                        </p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                          {card.meaningId}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs font-bold text-zinc-700 dark:text-zinc-200 truncate">
                        {card.meaningId}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Feedback Mode 2 */}
          {answered && (() => {
            const picked = selectedIdx !== null ? currentQ.options[selectedIdx] : null;
            const isRight = picked?.id === currentQ.correctCard.id;
            return (
              <div
                className={`p-4 rounded-2xl border space-y-2 animate-in fade-in duration-150 ${
                  isRight
                    ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60'
                    : 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2 font-extrabold text-sm">
                    {isRight ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span className="text-emerald-800 dark:text-emerald-200">
                          Benar! {currentQ.correctCard.fullZh} ({currentQ.correctCard.fullPinyin})
                        </span>
                      </>
                    ) : (
                      <>
                        <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                        <span className="text-rose-800 dark:text-rose-200">
                          Pasangan {currentQ.target.hanzi} yang benar adalah {currentQ.correctCard.fullZh} ({currentQ.correctCard.meaningId})
                        </span>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => speakHanzi(currentQ.correctCard.fullZh)}
                    className="px-2.5 py-1 rounded-xl bg-white/80 dark:bg-[#151E32] border border-zinc-200 dark:border-[#24324E] text-xs font-bold text-zinc-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Volume2 className="w-3.5 h-3.5" /> Dengar
                  </button>
                </div>

                <p className="text-xs text-zinc-700 dark:text-zinc-200 leading-relaxed">
                  {currentQ.correctCard.whyId}
                </p>

                <div className="pt-1 flex justify-end">
                  <button
                    type="button"
                    onClick={handleNext}
                    className="px-5 py-2.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    {currentIdx + 1 >= questions.length ? 'Lihat Hasil Sesi' : 'Soal Berikutnya'}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
