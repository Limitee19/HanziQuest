// ====================================================================
// OmniLife Chinese — Mini-Tryout HSK 2 & HSK 3 (Simulasi Ujian)
//
// Tiga layar: (1) Hub pilih level + mode ketat/santai + riwayat skor,
// (2) Simulasi ujian CBT 3 bagian (Listening TTS, Reading, Grammar &
// Susun Kalimat) dengan navigator nomor soal & timer, (3) Hasil,
// pembahasan detail, dan tombol 1-klik kirim kata salah ke SRS.
// ====================================================================
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  GraduationCap,
  Headphones,
  ListChecks,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { speakChineseOnline } from '@/services/chinese/passiveLearningService';
import { shuffle } from '@/services/chinese/games/gameService';
import { queueWeakWords } from '@/services/chinese/program/programService';
import {
  TRYOUT_PRESETS,
  TryoutAnswerMap,
  TryoutAttempt,
  TryoutGradeResult,
  TryoutLevel,
  TryoutQuestion,
  TryoutSection,
  generateTryoutSession,
  getBestTryoutByLevel,
  gradeTryout,
  loadTryoutHistory,
  saveTryoutAttempt,
} from '@/services/chinese/tryout/tryoutService';

interface Props {
  initialLevel?: TryoutLevel;
  onOpenProgram?: () => void;
}

type TryoutScreen = 'hub' | 'exam' | 'result';

const SECTION_META: Record<TryoutSection, { label: string; badgeClass: string }> = {
  listening: {
    label: 'Bagian 1 • Listening',
    badgeClass: 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300',
  },
  reading: {
    label: 'Bagian 2 • Reading',
    badgeClass: 'bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300',
  },
  grammar: {
    label: 'Bagian 3 • Grammar & Kalimat',
    badgeClass: 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300',
  },
};

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];
const MAX_STRICT_AUDIO_PLAYS = 2;

export function MiniTryoutView({ initialLevel, onOpenProgram }: Props) {
  const [screen, setScreen] = useState<TryoutScreen>('hub');
  const [selectedLevel, setSelectedLevel] = useState<TryoutLevel>(initialLevel || 2);
  const [strictMode, setStrictMode] = useState(true);
  const [history, setHistory] = useState<TryoutAttempt[]>([]);

  // Active exam state
  const [questions, setQuestions] = useState<TryoutQuestion[]>([]);
  const [answers, setAnswers] = useState<TryoutAnswerMap>({});
  const [currentIdx, setCurrentIdx] = useState(0);
  const [audioPlays, setAudioPlays] = useState<Record<string, number>>({});
  const [playingAudio, setPlayingAudio] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [result, setResult] = useState<TryoutGradeResult | null>(null);
  const [reviewFilter, setReviewFilter] = useState<'wrong' | 'all'>('wrong');
  const [queuedNotice, setQueuedNotice] = useState<string | null>(null);
  const [queuingWeak, setQueuingWeak] = useState(false);

  const examStartRef = useRef(Date.now());
  const submittedRef = useRef(false);

  useEffect(() => {
    if (initialLevel) setSelectedLevel(initialLevel);
  }, [initialLevel]);

  useEffect(() => {
    loadTryoutHistory()
      .then(setHistory)
      .catch(() => undefined);
  }, []);

  const bestByLevel = useMemo(() => getBestTryoutByLevel(history), [history]);

  // Pre-shuffled tokens per sentence_order question so order stays stable when navigating back/forth
  const sentenceTilesByQid = useMemo(() => {
    const map: Record<string, { token: string; key: number }[]> = {};
    for (const q of questions) {
      if (q.kind === 'sentence_order' && q.sentence) {
        map[q.id] = shuffle(q.sentence.tokens.map((token, key) => ({ token, key })));
      }
    }
    return map;
  }, [questions]);

  const [sentenceSelections, setSentenceSelections] = useState<Record<string, number[]>>({});

  const startTryout = (level: TryoutLevel) => {
    const preset = TRYOUT_PRESETS[level];
    const generated = generateTryoutSession(level);
    setSelectedLevel(level);
    setQuestions(generated);
    setAnswers({});
    setSentenceSelections({});
    setAudioPlays({});
    setCurrentIdx(0);
    setResult(null);
    setQueuedNotice(null);
    setSecondsLeft(preset.durationMinutes * 60);
    examStartRef.current = Date.now();
    submittedRef.current = false;
    setScreen('exam');
  };

  const submitTryout = useCallback(async () => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    const durationSeconds = Math.max(1, Math.round((Date.now() - examStartRef.current) / 1000));
    const graded = gradeTryout(selectedLevel, questions, answers, durationSeconds, strictMode);
    setResult(graded);
    setReviewFilter(graded.details.some((d) => !d.isCorrect) ? 'wrong' : 'all');
    setScreen('result');
    const updatedHistory = await saveTryoutAttempt(graded.attempt);
    setHistory(updatedHistory);
  }, [selectedLevel, questions, answers, strictMode]);

  // Countdown timer in strict mode
  useEffect(() => {
    if (screen !== 'exam' || !strictMode) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          void submitTryout();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [screen, strictMode, submitTryout]);

  const handlePlayAudio = async (q: TryoutQuestion) => {
    if (!q.audioText || playingAudio) return;
    const used = audioPlays[q.id] || 0;
    if (strictMode && used >= MAX_STRICT_AUDIO_PLAYS) return;
    setPlayingAudio(true);
    setAudioPlays((prev) => ({ ...prev, [q.id]: used + 1 }));
    try {
      await speakChineseOnline(q.audioText);
    } finally {
      setTimeout(() => setPlayingAudio(false), 450);
    }
  };

  const handleToggleSentenceTile = (q: TryoutQuestion, tileKey: number) => {
    const tiles = sentenceTilesByQid[q.id] || [];
    setSentenceSelections((prev) => {
      const current = prev[q.id] || [];
      const next = current.includes(tileKey)
        ? current.filter((k) => k !== tileKey)
        : [...current, tileKey];
      const joined = next
        .map((k) => tiles.find((t) => t.key === k)?.token || '')
        .filter(Boolean)
        .join(' ');
      setAnswers((aPrev) => ({ ...aPrev, [q.id]: joined }));
      return { ...prev, [q.id]: next };
    });
  };

  const handleQueueWrongWords = async () => {
    if (!result || result.attempt.wrongWordIds.length === 0 || queuingWeak) return;
    setQueuingWeak(true);
    try {
      const count = await queueWeakWords(result.attempt.wrongWordIds);
      setQueuedNotice(
        `${count} kata yang salah sudah dimasukkan ke antrean ulasan Program Harian hari ini!`
      );
    } finally {
      setQueuingWeak(false);
    }
  };

  // ── SCREEN 1: HUB ─────────────────────────────────────────────────────
  if (screen === 'hub') {
    return (
      <div className="space-y-5">
        <div className="text-center space-y-1.5 py-2">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-[#C0392B] flex items-center justify-center">
            <GraduationCap className="w-6 h-6" />
          </div>
          <h3 className="font-display text-xl font-bold text-zinc-900 dark:text-zinc-100">
            Simulasi Mini-Tryout HSK 2 & HSK 3
          </h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-lg mx-auto leading-relaxed">
            Uji kesiapan Listening, Reading, dan Grammar/Kalimat secara offline. Kata yang salah
            bisa langsung dikirim ke antrean ulasan Program Harian dalam 1 klik.
          </p>
        </div>

        {/* Mode toggle */}
        <div className="max-w-md mx-auto grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-800/80">
          <button
            onClick={() => setStrictMode(true)}
            className={`py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
              strictMode
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            ⏱️ Simulasi Ketat (Timer + 2x Audio)
          </button>
          <button
            onClick={() => setStrictMode(false)}
            className={`py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
              !strictMode
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400'
            }`}
          >
            🌿 Latihan Santai (Tanpa Timer)
          </button>
        </div>

        {/* Level cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {([2, 3] as const).map((lvl) => {
            const p = TRYOUT_PRESETS[lvl];
            const best = bestByLevel[lvl];
            const isHighlighted = selectedLevel === lvl;
            return (
              <Card
                key={lvl}
                className={`bg-white dark:bg-zinc-900 shadow-xs transition ${
                  isHighlighted
                    ? 'border-[#C0392B]/60 dark:border-rose-700 ring-1 ring-rose-500/15'
                    : 'border-zinc-200/80 dark:border-zinc-800'
                }`}
              >
                <CardContent className="p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          lvl === 2
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                            : 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                        }`}
                      >
                        Target Liburan: ≥ {p.targetPct}% ({p.hskScaleTarget}/{p.hskScaleMax})
                      </span>
                      <h4 className="font-display text-base font-bold text-zinc-900 dark:text-zinc-100 mt-1.5">
                        {p.title}
                      </h4>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">{p.subtitle}</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2 rounded-xl bg-zinc-50 dark:bg-zinc-950/50 border border-zinc-100 dark:border-zinc-800">
                      <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                        {p.listeningCount} soal
                      </div>
                      <div className="text-[10px] text-zinc-400">Listening</div>
                    </div>
                    <div className="p-2 rounded-xl bg-zinc-50 dark:bg-zinc-950/50 border border-zinc-100 dark:border-zinc-800">
                      <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                        {p.readingCount} soal
                      </div>
                      <div className="text-[10px] text-zinc-400">Reading</div>
                    </div>
                    <div className="p-2 rounded-xl bg-zinc-50 dark:bg-zinc-950/50 border border-zinc-100 dark:border-zinc-800">
                      <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                        {p.grammarChoiceCount + p.sentenceOrderCount} soal
                      </div>
                      <div className="text-[10px] text-zinc-400">Grammar</div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-zinc-500 dark:text-zinc-400">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" /> {p.totalQuestions} soal ·{' '}
                      {strictMode ? `${p.durationMinutes} mnt` : 'Tanpa batas waktu'}
                    </span>
                    {best ? (
                      <span
                        className={`font-bold ${
                          best.passedTarget
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        Rekor: {best.hskScaleScore}/{best.hskScaleMax} ({best.pct}%)
                      </span>
                    ) : (
                      <span className="text-zinc-400">Belum dicoba</span>
                    )}
                  </div>

                  <Button onClick={() => startTryout(lvl)} className="w-full justify-center">
                    <Sparkles className="w-4 h-4 mr-1.5" /> Mulai {p.title}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Riwayat percobaan */}
        {history.length > 0 && (
          <Card className="bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 shadow-xs">
            <CardContent className="p-4 space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                <ListChecks className="w-3.5 h-3.5" /> Riwayat Mini-Tryout Terakhir
              </p>
              <div className="divide-y divide-zinc-100 dark:divide-zinc-800">
                {history.slice(0, 6).map((h) => (
                  <div
                    key={h.id}
                    className="py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-bold text-zinc-900 dark:text-zinc-100">
                        HSK {h.level}
                      </span>{' '}
                      <span className="text-zinc-400">
                        · {new Date(h.dateISO).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })}
                        {h.strictMode ? ' · Ketat' : ' · Santai'}
                      </span>
                      <div className="text-[10px] text-zinc-400 mt-0.5">
                        L {h.sections.listening.pct}% · R {h.sections.reading.pct}% · G{' '}
                        {h.sections.grammar.pct}%
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          h.passedTarget
                            ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {h.hskScaleScore}/{h.hskScaleMax} ({h.pct}%)
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    );
  }

  // ── SCREEN 2: EXAM ────────────────────────────────────────────────────
  if (screen === 'exam') {
    const q = questions[currentIdx];
    if (!q) return null;
    const answeredCount = questions.filter((item) => Boolean((answers[item.id] || '').trim())).length;
    const mm = Math.floor(secondsLeft / 60);
    const ss = secondsLeft % 60;
    const lowTime = strictMode && secondsLeft <= 120;
    const audioUsed = audioPlays[q.id] || 0;
    const audioExhausted = strictMode && audioUsed >= MAX_STRICT_AUDIO_PLAYS;
    const secMeta = SECTION_META[q.section];

    return (
      <div className="space-y-4">
        {/* Top bar */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <button
            onClick={() => setScreen('hub')}
            className="text-xs font-bold text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 flex items-center gap-1 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Batalkan
          </button>

          <div className="flex items-center gap-2">
            {strictMode && (
              <span
                className={`px-2.5 py-1 rounded-lg font-mono text-xs font-bold flex items-center gap-1 ${
                  lowTime
                    ? 'bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 animate-pulse'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                {String(mm).padStart(2, '0')}:{String(ss).padStart(2, '0')}
              </span>
            )}
            <Button onClick={submitTryout} size="sm" className="text-xs">
              <Send className="w-3.5 h-3.5 mr-1.5" />
              Selesai ({answeredCount}/{questions.length})
            </Button>
          </div>
        </div>

        {/* Progress bar */}
        <div className="h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-[#C0392B] transition-all duration-300"
            style={{ width: `${Math.round(((currentIdx + 1) / questions.length) * 100)}%` }}
          />
        </div>

        {/* Question Card */}
        <Card className="bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 shadow-xs">
          <CardContent className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${secMeta.badgeClass}`}>
                  {secMeta.label}
                </span>
                <span className="text-[11px] font-semibold text-zinc-400">{q.topic}</span>
              </div>
              <span className="text-xs font-bold text-zinc-500">
                Soal {currentIdx + 1} / {questions.length}
              </span>
            </div>

            {/* Audio Player for Listening */}
            {q.section === 'listening' && q.audioText && (
              <div className="p-4 rounded-2xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200/70 dark:border-sky-900 flex flex-col items-center gap-2 text-center">
                <button
                  onClick={() => handlePlayAudio(q)}
                  disabled={audioExhausted || playingAudio}
                  className={`px-5 py-3 rounded-2xl font-bold text-xs flex items-center gap-2 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                    playingAudio
                      ? 'bg-sky-600 text-white animate-pulse'
                      : 'bg-sky-600 hover:bg-sky-700 text-white shadow-xs'
                  }`}
                >
                  {playingAudio ? (
                    <Volume2 className="w-4 h-4" />
                  ) : (
                    <Headphones className="w-4 h-4" />
                  )}
                  {audioExhausted
                    ? 'Batas Putar Habis (2/2)'
                    : playingAudio
                      ? 'Memutar Audio…'
                      : audioUsed === 0
                        ? 'Putar Audio Soal'
                        : 'Putar Ulang Audio'}
                </button>
                <span className="text-[11px] text-sky-700/80 dark:text-sky-300/80">
                  {strictMode
                    ? `Sisa putar: ${Math.max(0, MAX_STRICT_AUDIO_PLAYS - audioUsed)} dari ${MAX_STRICT_AUDIO_PLAYS} kali`
                    : `Sudah diputar ${audioUsed} kali (mode santai: bebas putar)`}
                </span>
              </div>
            )}

            {/* Prompt */}
            <div className="space-y-1.5 py-1">
              <p className="text-lg sm:text-xl font-bold text-zinc-900 dark:text-zinc-100 leading-relaxed">
                {q.prompt}
              </p>
              {q.promptSubtext && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">{q.promptSubtext}</p>
              )}
            </div>

            {/* Choice Options */}
            {q.kind === 'choice' && q.options && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {q.options.map((opt, idx) => {
                  const selected = answers[q.id] === opt.id;
                  return (
                    <button
                      key={opt.id}
                      onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt.id }))}
                      className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex items-start gap-2.5 ${
                        selected
                          ? 'border-[#C0392B] bg-rose-50/70 dark:bg-rose-950/30 ring-1 ring-rose-500/20'
                          : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-400'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${
                          selected
                            ? 'bg-[#C0392B] text-white'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {OPTION_LETTERS[idx]}
                      </span>
                      <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
                        {opt.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Sentence Order */}
            {q.kind === 'sentence_order' && q.sentence && (
              <div className="space-y-3">
                <div className="min-h-[3.25rem] p-3 rounded-2xl border-2 border-dashed border-zinc-200 dark:border-zinc-700 flex flex-wrap gap-1.5 items-center">
                  {(sentenceSelections[q.id] || []).length === 0 ? (
                    <span className="text-xs text-zinc-400">
                      Klik potongan kata di bawah secara berurutan…
                    </span>
                  ) : (
                    (sentenceSelections[q.id] || []).map((tileKey) => {
                      const tile = (sentenceTilesByQid[q.id] || []).find((t) => t.key === tileKey);
                      if (!tile) return null;
                      return (
                        <button
                          key={tileKey}
                          onClick={() => handleToggleSentenceTile(q, tileKey)}
                          className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-sm font-bold cursor-pointer hover:bg-blue-700"
                          title="Klik untuk melepas kata ini"
                        >
                          {tile.token}
                        </button>
                      );
                    })
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {(sentenceTilesByQid[q.id] || []).map((tile) => {
                    const picked = (sentenceSelections[q.id] || []).includes(tile.key);
                    return (
                      <button
                        key={tile.key}
                        onClick={() => handleToggleSentenceTile(q, tile.key)}
                        className={`px-3.5 py-2 rounded-xl border text-sm font-bold transition cursor-pointer ${
                          picked
                            ? 'opacity-30 border-zinc-200 dark:border-zinc-800'
                            : 'border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:border-blue-500 active:scale-95'
                        }`}
                      >
                        {tile.token}
                      </button>
                    );
                  })}
                </div>

                {(sentenceSelections[q.id] || []).length > 0 && (
                  <button
                    onClick={() => {
                      setSentenceSelections((prev) => ({ ...prev, [q.id]: [] }));
                      setAnswers((prev) => ({ ...prev, [q.id]: '' }));
                    }}
                    className="text-[11px] font-bold text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset susunan kalimat
                  </button>
                )}
              </div>
            )}

            {/* Prev / Next */}
            <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex items-center justify-between gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
              >
                <ArrowLeft className="w-3.5 h-3.5 mr-1" /> Sebelumnya
              </Button>

              {currentIdx < questions.length - 1 ? (
                <Button size="sm" onClick={() => setCurrentIdx((i) => Math.min(questions.length - 1, i + 1))}>
                  Berikutnya <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={submitTryout}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" /> Kumpulkan Jawaban
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Navigator nomor soal */}
        <Card className="bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 shadow-xs">
          <CardContent className="p-3.5 space-y-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
              Navigasi Soal ({answeredCount}/{questions.length} terjawab)
            </p>
            <div className="flex flex-wrap gap-1.5">
              {questions.map((item, idx) => {
                const isDone = Boolean((answers[item.id] || '').trim());
                const isCurrent = idx === currentIdx;
                return (
                  <button
                    key={item.id}
                    onClick={() => setCurrentIdx(idx)}
                    className={`w-7 h-7 rounded-lg text-[11px] font-bold transition cursor-pointer border ${
                      isCurrent
                        ? 'bg-[#C0392B] text-white border-[#C0392B]'
                        : isDone
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                          : 'bg-zinc-50 dark:bg-zinc-950 text-zinc-500 border-zinc-200 dark:border-zinc-800 hover:border-zinc-400'
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // ── SCREEN 3: RESULT & REVIEW ─────────────────────────────────────────
  if (!result) return null;
  const { attempt, details } = result;
  const preset = TRYOUT_PRESETS[attempt.level];
  const wrongDetails = details.filter((d) => !d.isCorrect);
  const shownDetails = reviewFilter === 'wrong' ? wrongDetails : details;
  const dm = Math.floor(attempt.durationSeconds / 60);
  const ds = attempt.durationSeconds % 60;

  return (
    <div className="space-y-4">
      {/* Header skor */}
      <Card className="bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 shadow-xs">
        <CardContent className="p-5 sm:p-6 space-y-4 text-center">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border bg-zinc-50 dark:bg-zinc-800">
            <Award
              className={`w-4 h-4 ${
                attempt.passedTarget ? 'text-emerald-600' : 'text-amber-500'
              }`}
            />
            <span
              className={
                attempt.passedTarget
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : 'text-amber-700 dark:text-amber-300'
              }
            >
              {attempt.passedTarget
                ? `LULUS TARGET HSK ${attempt.level}! (≥ ${preset.targetPct}%)`
                : `Belum Mencapai Target (Target ≥ ${preset.targetPct}%)`}
            </span>
          </div>

          <div>
            <div className="text-4xl sm:text-5xl font-black text-zinc-900 dark:text-zinc-100">
              {attempt.hskScaleScore}{' '}
              <span className="text-xl font-bold text-zinc-400">/ {attempt.hskScaleMax}</span>
            </div>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
              {attempt.correct} dari {attempt.total} soal benar ({attempt.pct}%) · Durasi {dm}:
              {String(ds).padStart(2, '0')}
            </p>
          </div>

          {/* 3 Section Breakdown */}
          <div className="grid grid-cols-3 gap-2 text-left">
            {(
              [
                { key: 'listening', label: 'Listening' },
                { key: 'reading', label: 'Reading' },
                { key: 'grammar', label: 'Grammar' },
              ] as const
            ).map(({ key, label }) => {
              const s = attempt.sections[key];
              return (
                <div
                  key={key}
                  className="p-3 rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/50 dark:bg-zinc-950/40"
                >
                  <div className="text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
                    {label}
                  </div>
                  <div className="text-base font-black text-zinc-900 dark:text-zinc-100 mt-0.5">
                    {s.pct}%
                  </div>
                  <div className="text-[10px] text-zinc-400">
                    {s.correct}/{s.total} benar
                  </div>
                </div>
              );
            })}
          </div>

          {/* Feedback loop ke Program Harian */}
          {attempt.wrongWordIds.length > 0 && (
            <div className="p-3.5 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-2 text-left">
              <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                Tambal Titik Lemah Otomatis
              </p>
              <p className="text-[11px] text-amber-700/85 dark:text-amber-300/85">
                Ada <strong>{attempt.wrongWordIds.length} kata</strong> yang terkait dengan jawaban
                salahmu. Masukkan langsung ke antrean review Program Harian hari ini agar cepat
                matang.
              </p>
              {queuedNotice ? (
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    ✓ {queuedNotice}
                  </span>
                  {onOpenProgram && (
                    <Button size="sm" variant="outline" onClick={onOpenProgram} className="text-xs">
                      Buka Program Harian →
                    </Button>
                  )}
                </div>
              ) : (
                <Button
                  size="sm"
                  disabled={queuingWeak}
                  onClick={handleQueueWrongWords}
                  className="bg-amber-600 hover:bg-amber-700 text-white text-xs"
                >
                  <BookOpen className="w-3.5 h-3.5 mr-1.5" />
                  {queuingWeak
                    ? 'Menambahkan…'
                    : `Masukkan ${attempt.wrongWordIds.length} Kata Salah ke Review Program Harian`}
                </Button>
              )}
            </div>
          )}

          <div className="flex items-center justify-center gap-2 pt-1 flex-wrap">
            <Button onClick={() => startTryout(attempt.level)} size="sm">
              <RotateCcw className="w-3.5 h-3.5 mr-1.5" /> Coba Lagi (Soal Baru)
            </Button>
            <Button onClick={() => setScreen('hub')} variant="outline" size="sm">
              Kembali ke Hub Simulasi
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Pembahasan soal */}
      <Card className="bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 shadow-xs">
        <CardContent className="p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h4 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">Pembahasan Soal</h4>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setReviewFilter('wrong')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                  reviewFilter === 'wrong'
                    ? 'bg-red-600 text-white'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                }`}
              >
                Salah ({wrongDetails.length})
              </button>
              <button
                onClick={() => setReviewFilter('all')}
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                  reviewFilter === 'all'
                    ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900'
                    : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                }`}
              >
                Semua ({details.length})
              </button>
            </div>
          </div>

          {shownDetails.length === 0 ? (
            <p className="py-6 text-center text-xs text-emerald-600 font-semibold">
              🎉 Sempurna! Tidak ada jawaban yang salah.
            </p>
          ) : (
            <div className="space-y-2.5">
              {shownDetails.map((d, idx) => (
                <div
                  key={d.question.id}
                  className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                    d.isCorrect
                      ? 'border-emerald-200/70 dark:border-emerald-900/60 bg-emerald-50/30 dark:bg-emerald-950/15'
                      : 'border-red-200/70 dark:border-red-900/60 bg-red-50/40 dark:bg-red-950/20'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                      {d.isCorrect ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0" />
                      )}
                      #{idx + 1} · {d.question.topic}
                    </span>
                    {d.question.audioText && (
                      <button
                        onClick={() => speakChineseOnline(d.question.audioText!).catch(() => undefined)}
                        className="text-sky-600 hover:underline inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5" /> Dengar
                      </button>
                    )}
                  </div>
                  <p className="font-semibold text-zinc-800 dark:text-zinc-200">
                    {d.question.audioText ? `${d.question.audioText}` : d.question.prompt}
                  </p>
                  {!d.isCorrect && (
                    <p className="text-red-600 dark:text-red-400">
                      Jawabanmu: <span className="font-semibold">{d.userAnswer}</span>
                    </p>
                  )}
                  <p className="text-emerald-700 dark:text-emerald-400">
                    Kunci benar: <span className="font-bold">{d.correctAnswerLabel}</span>
                  </p>
                  <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    {d.question.explanation}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
