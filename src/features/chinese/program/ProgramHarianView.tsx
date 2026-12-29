// ====================================================================
// OmniLife Chinese — Program Harian: Tampilan Kurikulum Terpandu
//
// Empat layar: (1) Onboarding pilih target kata baru/hari, (2) Dasbor
// program (streak, utang ulasan, prediksi 7 hari), (3) Sesi satu item
// per layar: kartu pengenalan → kuis → game → produksi, (4) Selesai.
// ====================================================================
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Blocks,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  Ear,
  FastForward,
  Flame,
  Lightbulb,
  Moon,
  Mountain,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Target,
  Volume2,
  XCircle,
  Feather,
  Compass,
  BookOpen,
  Zap,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { StrokeOrderViewer } from '@/features/chinese/StrokeOrderViewer';
import { speakChineseOnline } from '@/services/chinese/passiveLearningService';
import {
  GameWord,
  getUniqueMeaningPool,
  sampleN,
  shuffle,
} from '@/services/chinese/games/gameService';
import type { ChineseWord } from '@/services/chinese/chineseDataset';
import {
  DailyPlan,
  ProgramSummary,
  SessionItem,
  answer,
  completeHealingRestDay,
  completeSession,
  flushProgramSync,
  getDailyPlan,
  getProgramSummary,
  introduceWord,
  startProgram,
  toggleHealingDay,
  updateDailyTarget,
} from '@/services/chinese/program/programService';
import {
  TryoutAttempt,
  TryoutLevel,
  getBestTryoutByLevel,
  loadTryoutHistory,
} from '@/services/chinese/tryout/tryoutService';
import {
  getHanziBreakdown,
  getPerCharPinyin,
  getWordCompoundSummary,
} from '@/services/chinese/radicals/hanziBreakdown';
import { FastTrackPlacementModal } from './FastTrackPlacementModal';
import { HolidaySprintCard } from './HolidaySprintCard';
import { ProgramHistoryView } from './ProgramHistoryView';

type Screen = 'loading' | 'onboarding' | 'ready' | 'session' | 'done';

interface Props {
  /** Opsional: deep-link ke tab Arena (dipertahankan untuk kompatibilitas). */
  onOpenArena?: (gameId: 'memory' | 'timeattack', poolWordIds: string[]) => void;
  /** Deep-link ke tab Simulasi HSK dengan level terpilih. */
  onOpenTryout?: (level: TryoutLevel) => void;
  /** Deep-link ke tab Gudang Kosakata dan langsung buka popup kata terkait. */
  onOpenVocabWord?: (hanzi: string) => void;
}

// ── Pilihan target onboarding ───────────────────────────────────────────

const TARGET_OPTIONS = [
  { value: 5, label: 'Santai', desc: '5 kata/hari', icon: <Feather className="w-5 h-5 text-emerald-600" />, minutes: '±5 mnt' },
  { value: 10, label: 'Normal', desc: '10 kata/hari', icon: <Compass className="w-5 h-5 text-blue-600" />, minutes: '±10 mnt' },
  { value: 15, label: 'Serius', desc: '15 kata/hari', icon: <BookOpen className="w-5 h-5 text-purple-600" />, minutes: '±15 mnt' },
  { value: 18, label: 'Sprint', desc: '18 kata/hari', icon: <Zap className="w-5 h-5 text-amber-600" />, minutes: '±20 mnt' },
  { value: 20, label: 'Intens', desc: '20 kata/hari', icon: <Flame className="w-5 h-5 text-rose-600" />, minutes: '±25 mnt' },
];

const STAGE_LABELS: Record<string, string> = {
  new: 'Kenalan',
  recognition: 'Kenali',
  recall: 'Ingat',
  mastery: 'Kuasai',
  production: 'Produksi',
};

// ── Komponen utama ──────────────────────────────────────────────────────

export function ProgramHarianView({ onOpenTryout, onOpenVocabWord }: Props) {
  const [screen, setScreen] = useState<Screen>('loading');
  const [summary, setSummary] = useState<ProgramSummary | null>(null);
  const [plan, setPlan] = useState<DailyPlan | null>(null);
  const [chosenTarget, setChosenTarget] = useState(15);
  const [doneStats, setDoneStats] = useState({
    correct: 0,
    total: 0,
    seconds: 0,
    newCount: 0,
    wasHealing: false,
  });
  const [targetSaving, setTargetSaving] = useState(false);
  const [healingSaving, setHealingSaving] = useState(false);
  const [isFastTrackOpen, setIsFastTrackOpen] = useState(false);
  const [readyTab, setReadyTab] = useState<'today' | 'history'>('today');
  const [notice, setNotice] = useState<string | null>(null);
  const [bestTryouts, setBestTryouts] = useState<Record<TryoutLevel, TryoutAttempt | null>>({
    2: null,
    3: null,
  });
  const sessionStartRef = useRef(Date.now());

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 6000);
  }, []);

  const refresh = useCallback(async () => {
    const [s, tryoutHist] = await Promise.all([getProgramSummary(), loadTryoutHistory()]);
    setSummary(s);
    setBestTryouts(getBestTryoutByLevel(tryoutHist));
    setScreen(s.started ? 'ready' : 'onboarding');
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  /** Ubah target kata baru/hari tanpa mengganggu progres Dan streak yang ada. */
  const handleTargetChange = useCallback(
    async (newTarget: number) => {
      setTargetSaving(true);
      try {
        await updateDailyTarget(newTarget);
        setSummary((prev) => (prev ? { ...prev, target: newTarget } : prev));
      } finally {
        setTargetSaving(false);
      }
    },
    []
  );

  const handleToggleHealing = useCallback(async () => {
    setHealingSaving(true);
    try {
      const active = await toggleHealingDay();
      await refresh();
      showNotice(
        active
          ? 'Mode Hari Healing aktif: 0 kata baru, Review-Only maks 25 kartu (±15 mnt), streak aman!'
          : 'Mode Hari Healing dimatikan — kembali ke jadwal normal.'
      );
    } finally {
      setHealingSaving(false);
    }
  }, [refresh, showNotice]);

  const startSession = async (opts?: { ignoreSnowball?: boolean }) => {
    sessionStartRef.current = Date.now();
    const p = await getDailyPlan(undefined, opts);
    setPlan(p);
    setScreen('session');
  };

  const handleHealingCheckIn = async () => {
    await completeHealingRestDay();
    setDoneStats({ correct: 0, total: 0, seconds: 0, newCount: 0, wasHealing: true });
    const s = await getProgramSummary();
    setSummary(s);
    setScreen('done');
  };

  const finishSession = async (correct: number, total: number, newCount: number) => {
    const seconds = plan ? Math.round((Date.now() - sessionStartRef.current) / 1000) : 0;
    const wasHealing = Boolean(plan?.isHealingDay);
    if (plan) {
      await completeSession(
        {
          introduced: newCount,
          reviewed: Math.max(0, total - newCount),
          correct,
          total,
          durationSeconds: seconds,
        },
        plan.date
      );
    }
    setDoneStats({ correct, total, seconds, newCount, wasHealing });
    const s = await getProgramSummary();
    setSummary(s);
    setScreen('done');
  };

  if (screen === 'loading') {
    return (
      <div className="p-10 text-center text-xs text-zinc-400">Memuat Program Harian…</div>
    );
  }

  if (screen === 'onboarding' && summary) {
    return (
      <>
        <OnboardingView
          target={chosenTarget}
          onTarget={setChosenTarget}
          totalWords={summary.totalCurriculum}
          onOpenFastTrack={() => setIsFastTrackOpen(true)}
          onStart={async () => {
            await startProgram(chosenTarget);
            await refresh();
          }}
        />
        <FastTrackPlacementModal
          isOpen={isFastTrackOpen}
          onClose={() => setIsFastTrackOpen(false)}
          levelProgress={summary.levelProgress}
          onApplied={async (msg) => {
            await refresh();
            showNotice(msg);
          }}
        />
      </>
    );
  }

  if (screen === 'session' && plan) {
    return (
      <SessionView
        plan={plan}
        onFinish={finishSession}
        onCancel={async () => {
          await flushProgramSync();
          setPlan(null);
          setScreen('ready');
          await refresh();
        }}
      />
    );
  }

  if (screen === 'done') {
    return (
      <DoneView
        stats={doneStats}
        summary={summary}
        onBack={() => {
          setPlan(null);
          setScreen('ready');
        }}
      />
    );
  }

  // ── READY: dasbor program ──
  if (!summary) return null;

  return (
    <div className="space-y-4">
      {/* Header status */}
      <div className="flex flex-col items-center text-center gap-2 py-2">
        <div
          className="w-12 h-12 rounded-2xl bg-linear-to-br from-[#C0392B] to-[#991B1B] border border-amber-300/40 shadow-md shadow-rose-950/25 flex items-center justify-center select-none"
          aria-hidden="true"
        >
          <span className="font-serif text-2xl font-black text-amber-100 leading-none">日</span>
        </div>
        <h3 className="font-display text-xl font-bold text-zinc-900 dark:text-zinc-100">
          Program Harian
        </h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md text-center leading-relaxed">
          Kurikulum terpandu HSK 1–4 ({summary.target} kata baru/hari) dengan pengulangan bertangga:
          kenalan → kenali → ingat → kuasai → produksi.
        </p>
      </div>

      {/* Notice toast */}
      {notice && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-medium flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button
            onClick={() => setNotice(null)}
            className="text-[11px] font-bold hover:underline shrink-0 cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Switcher Dasbor Hari Ini vs Riwayat & Analisis Transparan */}
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-800/80 max-w-md mx-auto">
        <button
          onClick={() => setReadyTab('today')}
          className={`py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 ${
            readyTab === 'today'
              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
              : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
          }`}
        >
          <Target className="w-3.5 h-3.5" /> Dasbor Hari Ini
        </button>
        <button
          onClick={() => setReadyTab('history')}
          className={`py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 ${
            readyTab === 'history'
              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
              : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5" /> Riwayat & Analisis
        </button>
      </div>

      {readyTab === 'history' ? (
        <ProgramHistoryView
          onOpenVocabWord={onOpenVocabWord}
          onQueueChanged={async (msg) => {
            await refresh();
            showNotice(msg);
          }}
        />
      ) : (
        <>
          {/* Holiday Sprint Tracker 38 Hari + Toggle Hari Healing */}
          <HolidaySprintCard
            summary={summary}
            bestTryouts={bestTryouts}
            healingSaving={healingSaving}
            onToggleHealing={handleToggleHealing}
            onOpenFastTrack={() => setIsFastTrackOpen(true)}
            onOpenTryout={onOpenTryout}
          />

          {/* Kartu streak Dan progres */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-2.5">
            <StatTile icon={<Flame className="w-4 h-4" />} tone="amber" label="Streak" value={`${summary.streakDays} hari`} />
            <StatTile icon={<Target className="w-4 h-4" />} tone="blue" label="Dipelajari" value={`${summary.newDoneTotal} kata`} />
            <StatTile icon={<BookOpenCheck className="w-4 h-4" />} tone="emerald" label="Dikuasai" value={`${summary.masteredCount} kata`} />
            <StatTile icon={<RotateCcw className="w-4 h-4" />} tone="purple" label="Due hari ini" value={`${summary.dueCount} kata`} />
            <StatTile
              icon={<Activity className="w-4 h-4" />}
              tone={summary.accuracy7dPct !== null && summary.accuracy7dPct < 75 ? 'amber' : 'emerald'}
              label="Akurasi 7 hari"
              value={summary.accuracy7dPct !== null ? `${summary.accuracy7dPct}%` : '—'}
            />
          </div>

      {/* Pengaturan target harian — bisa diubah kapan saja */}
      <TargetSettings target={summary.target} onChangeTarget={handleTargetChange} saving={targetSaving} />

      {/* Rem Snowball Otomatis (> 120 kartu jatuh tempo) */}
      {summary.snowballActive && !summary.isHealingToday && (
        <div className="p-4 rounded-2xl border border-rose-300/70 dark:border-rose-800 bg-rose-50/80 dark:bg-rose-950/30 text-xs space-y-2">
          <p className="font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 shrink-0" /> Rem Snowball Aktif ({summary.dueCount} kartu review &gt; {summary.snowballThreshold})
          </p>
          <p className="text-rose-700/85 dark:text-rose-300/85 leading-relaxed">
            Beban review hari ini terdiri dari <strong>{summary.dueTodayOnly} jatuh tempo hari ini</strong> +{' '}
            <strong>{summary.debtCount} utang hari sebelumnya</strong>. Untuk mencegah <em>review avalanche</em>,
            kata baru otomatis dibatasi menjadi <strong>0 kata hari ini</strong> sampai tumpukan review turun.
          </p>
          <button
            onClick={() => startSession({ ignoreSnowball: true })}
            className="text-[11px] font-bold text-rose-700 dark:text-rose-300 underline hover:opacity-80 cursor-pointer"
          >
            Tetap mulai dengan kata baru hari ini (override sadar) →
          </button>
        </div>
      )}

      {/* Peringatan utang ulasan ringan (saat belum memicu Rem Snowball) */}
      {summary.debtCount > 0 && !summary.snowballActive && (
        <div className="p-3.5 rounded-2xl border border-amber-300/60 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs space-y-1">
          <p className="font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
            <Lightbulb className="w-3.5 h-3.5" /> Utang ulasan: {summary.debtCount} kata (total due: {summary.dueCount}/{summary.snowballThreshold})
          </p>
          <p className="text-amber-700/80 dark:text-amber-300/80 leading-relaxed">
            Ada kata yang melewati jadwalnya. Semua tetap muncul sampai dibayar — Rem Snowball otomatis
            aktif jika total review melewati {summary.snowballThreshold} kartu.
          </p>
        </div>
      )}

      {/* CTA mulai sesi */}
      <Card className="bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 shadow-xs">
        <CardContent className="p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                {summary.isHealingToday
                  ? 'Sesi Hari Healing (Review-Only)'
                  : summary.snowballActive
                    ? 'Sesi Pelunasan Review (0 Kata Baru)'
                    : 'Sesi hari ini'}
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                {summary.isHealingToday
                  ? summary.dueCount > 0
                    ? `Maks ${Math.min(summary.dueCount, summary.holidaySprint.healingMaxReviews)} kartu review prioritas (±15 menit), 0 kata baru.`
                    : 'Tidak ada review jatuh tempo hari ini — cukup konfirmasi agar streak tetap aman!'
                  : summary.snowballActive
                    ? `Fokus melunasi ${summary.dueCount} kartu review jatuh tempo tanpa menambah beban kata baru.`
                    : `Target ${summary.target} kata baru + ${summary.dueCount} ulasan jatuh tempo.`}
              </p>
            </div>
            <span className="text-2xl">{summary.isHealingToday ? '🏔️' : '📚'}</span>
          </div>

          {summary.isHealingToday && summary.dueCount === 0 ? (
            <Button
              onClick={handleHealingCheckIn}
              className="w-full justify-center bg-teal-600 hover:bg-teal-700 text-white"
            >
              <Mountain className="w-4 h-4 mr-1.5" /> Tandai Hari Healing Selesai (Jaga Streak)
            </Button>
          ) : (
            <Button
              onClick={() => startSession()}
              className={`w-full justify-center ${
                summary.isHealingToday ? 'bg-teal-600 hover:bg-teal-700 text-white' : ''
              }`}
            >
              {summary.isHealingToday ? (
                <>
                  <Mountain className="w-4 h-4 mr-1.5" /> Mulai Review Ringan Healing (±15 mnt)
                </>
              ) : summary.snowballActive ? (
                <>
                  <ShieldAlert className="w-4 h-4 mr-1.5" /> Lunasi Review Hari Ini (0 Kata Baru)
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 mr-1.5" /> Mulai Sesi Hari Ini
                </>
              )}
            </Button>
          )}
        </CardContent>
      </Card>

          {/* Prediksi beban 7 hari */}
          <Card className="bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 shadow-xs">
            <CardContent className="p-4 space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Prediksi beban ulasan 7 hari
              </p>
              <div className="flex items-end gap-1.5 h-20">
                {summary.forecast.map((f, i) => {
                  const max = Math.max(1, ...summary.forecast.map((x) => x.count));
                  return (
                    <div key={f.date} className="flex-1 flex flex-col items-center gap-1">
                      <div
                        className={`w-full rounded-t-md ${i === 0 ? 'bg-blue-500' : 'bg-blue-300 dark:bg-blue-800'}`}
                        style={{ height: `${Math.max(4, (f.count / max) * 56)}px` }}
                        title={`${f.count} ulasan`}
                      />
                      <span className="text-[9px] text-zinc-400">{i === 0 ? 'Hari ini' : `+${i}`}</span>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </>
      )}

      <FastTrackPlacementModal
        isOpen={isFastTrackOpen}
        onClose={() => setIsFastTrackOpen(false)}
        levelProgress={summary.levelProgress}
        onApplied={async (msg) => {
          await refresh();
          showNotice(msg);
        }}
      />
    </div>
  );
}

// ── Sub-komponen: tile statistik ────────────────────────────────────────

function StatTile({ icon, tone, label, value }: { icon: React.ReactNode; tone: string; label: string; value: string }) {
  const tones: Record<string, string> = {
    amber: 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400',
    blue: 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400',
    emerald: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400',
    purple: 'bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400',
  };
  return (
    <Card className="bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 shadow-xs">
      <CardContent className="p-3 flex items-center gap-2.5">
        <div className={`p-2 rounded-xl shrink-0 ${tones[tone] || tones.blue}`}>{icon}</div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-tight">{label}</p>
          <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100 leading-tight break-words mt-0.5">{value}</h3>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Pengaturan target harian ────────────────────────────────────────────

function TargetSettings({
  target,
  onChangeTarget,
  saving,
}: {
  target: number;
  onChangeTarget: (n: number) => Promise<void>;
  saving: boolean;
}) {
  return (
    <Card className="bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 shadow-xs">
      <CardContent className="p-4 space-y-3">
        <div>
          <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">Target kata baru per hari</p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Bisa diubah kapan saja — progres, streak, dan jadwal ulangan yang sudah ada tidak terganggu.
          </p>
        </div>
        <div className="grid grid-cols-5 gap-2">
          {TARGET_OPTIONS.map((o) => {
            const active = target === o.value;
            return (
              <button
                key={o.value}
                disabled={saving || active}
                onClick={() => onChangeTarget(o.value).catch(() => undefined)}
                className={`p-2.5 rounded-xl border text-center transition-all cursor-pointer disabled:cursor-default ${
                  active
                    ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/40 shadow-sm'
                    : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-blue-400'
                }`}
              >
                <div className="text-sm font-bold text-zinc-900 dark:text-zinc-100">{o.value}</div>
                <div className="text-[10px] text-zinc-500 dark:text-zinc-400">{o.label}</div>
              </button>
            );
          })}
        </div>
        {saving && <p className="text-[11px] text-blue-600 dark:text-blue-400">Menyimpan…</p>}
      </CardContent>
    </Card>
  );
}

// ── Onboarding: pilih target ────────────────────────────────────────────

function OnboardingView({
  target,
  onTarget,
  totalWords,
  onOpenFastTrack,
  onStart,
}: {
  target: number;
  onTarget: (n: number) => void;
  totalWords: number;
  onOpenFastTrack: () => void;
  onStart: () => void;
}) {
  return (
    <div className="space-y-6 max-w-xl mx-auto py-4">
      <div className="text-center space-y-2 py-3">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 border border-rose-200 text-[#C0392B] flex items-center justify-center shadow-xs">
          <Target className="w-7 h-7" />
        </div>
        <h3 className="font-serif text-2xl font-bold text-zinc-900 dark:text-zinc-100">
          Mulai Program Harian
        </h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-md mx-auto leading-relaxed">
          Kurikulum HSK 1–4 terurut pedagogis — mulai dari bertahan hidup hingga pintu masuk HSK 4.
          Setiap kata naik tangga: D+1, D+3, D+7, D+14, D+30 dengan bentuk latihan yang berubah.
        </p>
      </div>

      {/* Pintasan Fast-Track untuk pengguna yang sudah lulus HSK 1–2 */}
      <div className="p-3.5 rounded-2xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
            Sudah menguasai HSK 1 atau HSK 2?
          </p>
          <p className="text-[11px] text-emerald-700/80 dark:text-emerald-300/80 mt-0.5">
            Gunakan Fast-Track & Quick Triage untuk melompati kata yang sudah dikuasai dan langsung masuk HSK 3.
          </p>
        </div>
        <Button onClick={onOpenFastTrack} variant="outline" size="sm" className="shrink-0 justify-center">
          <FastForward className="w-3.5 h-3.5 mr-1.5 text-emerald-600" /> Fast-Track HSK 1–2
        </Button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {TARGET_OPTIONS.map((o) => (
          <button
            key={o.value}
            onClick={() => onTarget(o.value)}
            className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
              target === o.value
                ? 'border-[#C0392B] bg-rose-50/50 dark:bg-rose-950/20 shadow-xs'
                : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-400'
            }`}
          >
            <div className="w-9 h-9 rounded-xl bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-center mb-2 shadow-xs">
              {o.icon}
            </div>
            <div className="text-sm font-bold text-zinc-900 dark:text-zinc-100">{o.label}</div>
            <div className="text-xs text-zinc-500 dark:text-zinc-400">{o.desc}</div>
            <div className="mt-1 text-[10px] font-bold text-[#C0392B] dark:text-rose-400">
              {o.minutes} per sesi
            </div>
          </button>
        ))}
      </div>

      <p className="text-center text-[11px] text-zinc-400">
        Total kurikulum: {totalWords} kata HSK 1–4. Target bisa diubah kapan saja.
      </p>

      <Button onClick={onStart} className="w-full justify-center">
        <ArrowRight className="w-4 h-4 mr-1.5" /> Mulai Program
      </Button>
    </div>
  );
}

// ── Sesi: satu item per layar ───────────────────────────────────────────

function SessionView({
  plan,
  onFinish,
  onCancel,
}: {
  plan: DailyPlan;
  onFinish: (correct: number, total: number, newCount: number) => void;
  onCancel: () => void;
}) {
  const [index, setIndex] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [answered, setAnswered] = useState(0);

  const items = plan.items;
  const item = items[index];
  const newIds = useMemo(() => new Set(items.filter((i) => i.kind === 'intro').map((i) => i.progressId)), [items]);

  const advance = useCallback(
    async (wasCorrect: boolean) => {
      const nextCorrect = correct + (wasCorrect ? 1 : 0);
      const nextAnswered = answered + (item.kind === 'intro' ? 0 : 1);
      setCorrect(nextCorrect);
      setAnswered(nextAnswered);
      // Catat jawaban ke mesin SRS — kartu pengenalan tidak dinilai.
      // Kunci tanggal ke plan.date agar sesi lewat tengah malam (00:00) tidak terpecah ke hari berikutnya.
      if (item.kind !== 'intro') {
        await answer(item.progressId, wasCorrect, plan.date);
      }
      if (index + 1 >= items.length) {
        onFinish(nextCorrect, nextAnswered, newIds.size);
      } else {
        setIndex((i) => i + 1);
      }
    },
    [index, items.length, item, correct, answered, newIds.size, onFinish]
  );

  // Selesai: item terakhir adalah kartu pengenalan (tidak dinilai).
  useEffect(() => {
    if (items.length === 0) {
      onFinish(0, 0, 0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (items.length === 0) {
    return (
      <div className="p-10 text-center space-y-3">
        <div className="text-4xl">🎉</div>
        <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
          Tidak ada yang perlu dipelajari hari ini
        </p>
        <Button onClick={onCancel} variant="outline" size="sm">
          Kembali
        </Button>
      </div>
    );
  }

  const progressPct = Math.round((index / items.length) * 100);

  return (
    <div className="space-y-4">
      {/* Header sesi */}
      <div className="flex items-center justify-between gap-2">
        <button
          onClick={onCancel}
          className="flex items-center gap-1.5 text-xs font-bold text-zinc-500 dark:text-zinc-400 hover:text-blue-600 cursor-pointer"
        >
          ← Akhiri sesi
        </button>
        <div className="flex items-center gap-2 text-xs font-bold text-zinc-600 dark:text-zinc-300">
          <span>{index + 1}/{items.length}</span>
          {item.kind !== 'intro' && (
            <span className="text-emerald-600 dark:text-emerald-400">
              {correct}/{answered} benar
            </span>
          )}
        </div>
      </div>
      <div className="h-1.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
        <div className="h-full rounded-full bg-blue-500 transition-all duration-300" style={{ width: `${progressPct}%` }} />
      </div>

      {/* key={index} wajib: tanpa ini React memakai ulang instance komponen saat
          dua soal berurutan berjenis sama, sehingga state `picked`/opsi soal
          sebelumnya ikut terbawa dan sesi bisa mentok. */}
      {item.kind === 'intro' && (
        <IntroCard key={index} item={item} sessionDate={plan.date} onNext={() => advance(false)} />
      )}
      {item.kind === 'quiz' && <QuizExercise key={index} item={item} onDone={advance} />}
      {item.kind === 'mastery' && <MasteryExercise key={index} item={item} onDone={advance} />}
      {item.kind === 'production' && <ProductionExercise key={index} item={item} onDone={advance} />}
    </div>
  );
}

/** Pool distraktor kuis — dimuat sekali per modul. */
let QUIZ_POOL: GameWord[] | null = null;
function loadQuizPool(): GameWord[] {
  if (!QUIZ_POOL) QUIZ_POOL = getUniqueMeaningPool([1, 2, 3, 4]);
  return QUIZ_POOL;
}

// ── Kartu pengenalan ────────────────────────────────────────────────────

function IntroCard({
  item,
  sessionDate,
  onNext,
}: {
  item: Extract<SessionItem, { kind: 'intro' }>;
  sessionDate: string;
  onNext: () => void;
}) {
  const { word } = item;
  const [playing, setPlaying] = useState(false);
  const [playingSentence, setPlayingSentence] = useState(false);

  const perChar = useMemo(() => getPerCharPinyin(word), [word]);
  const breakdowns = useMemo(
    () =>
      perChar.map(({ char, pinyin }) => ({
        char,
        pinyin,
        breakdown: getHanziBreakdown(char, pinyin),
      })),
    [perChar]
  );
  const compoundSummary = useMemo(() => getWordCompoundSummary(word), [word]);

  const speak = async () => {
    setPlaying(true);
    try {
      await speakChineseOnline(word.hanzi);
    } finally {
      setPlaying(false);
    }
  };

  const speakSentence = async () => {
    const sent = word.exampleSentences?.[0]?.hanzi;
    if (!sent) return;
    setPlayingSentence(true);
    try {
      await speakChineseOnline(sent);
    } finally {
      setPlayingSentence(false);
    }
  };

  return (
    <Card className="bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 shadow-xs">
      <CardContent className="p-4 sm:p-5 space-y-4">
        {/* Baris atas: Hanzi + Arti (kiri) sejajar dengan Bedah Radikal & Tips Mengingat (kanan) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Kolom kiri: Badge, Audio, Hanzi Besar, Pinyin, Arti */}
          <div className="lg:col-span-4 flex flex-col justify-between space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300">
                Kata baru • HSK {word.hskLevel}
              </span>
              <button
                onClick={speak}
                title="Dengarkan"
                className="p-2 rounded-xl text-zinc-400 hover:text-blue-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
              >
                <Volume2 className={`w-5 h-5 ${playing ? 'animate-pulse text-blue-500' : ''}`} />
              </button>
            </div>

            <div className="space-y-1">
              <div className="text-5xl sm:text-6xl font-bold text-zinc-900 dark:text-zinc-100 tracking-wide leading-tight">
                {word.hanzi}
              </div>
              <div className="text-base font-semibold text-blue-600 dark:text-blue-400">{word.pinyin}</div>
            </div>

            <div>
              <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">{word.meanings.join(', ')}</p>
              {word.partOfSpeech && (
                <p className="text-[11px] text-zinc-400 mt-0.5">({word.partOfSpeech})</p>
              )}
            </div>
          </div>

          {/* Kolom kanan: Bedah Radikal & Tips Mengingat (sejajar dengan Hanzi) */}
          {breakdowns.some((b) => b.breakdown) && (
            <div className="lg:col-span-8 rounded-2xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100 flex items-center gap-1.5">
                  <Blocks className="w-3.5 h-3.5 text-[#C0392B] dark:text-rose-400" />
                  Bedah Radikal & Tips Mengingat
                </p>
                <span className="text-[10px] text-zinc-400">
                  Terverifikasi ({perChar.length} Hanzi)
                </span>
              </div>

              {compoundSummary && (
                <div className="px-2.5 py-1.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900/60 text-[11px] text-amber-900 dark:text-amber-200 font-medium">
                  <span className="font-bold">Jembatan Makna:</span> {compoundSummary}
                </div>
              )}

              <div className={`grid gap-2 ${perChar.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                {breakdowns.map(({ char, breakdown }, idx) => {
                  if (!breakdown) return null;
                  const rad = breakdown.mainRadical;
                  const radDisplay =
                    rad.glyph !== rad.canonical
                      ? `${rad.glyph} (varian ${rad.canonical})`
                      : rad.glyph;
                  return (
                    <div
                      key={`${word.id}_bd_${char}_${idx}`}
                      className="p-2.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-1.5 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span className="text-xl font-bold text-zinc-900 dark:text-zinc-100 leading-none">
                            {breakdown.char}
                          </span>
                          <div>
                            <div className="text-[11px] font-bold text-blue-600 dark:text-blue-400 leading-tight">
                              {breakdown.pinyin}
                            </div>
                            {breakdown.charMeaning && (
                              <div className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-tight">
                                {breakdown.charMeaning}
                              </div>
                            )}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-semibold bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
                          {breakdown.etymologyLabel}
                        </span>
                      </div>

                      <div className="text-[11px] space-y-1">
                        <div className="text-zinc-700 dark:text-zinc-300">
                          <span className="text-zinc-400">Radikal:</span>{' '}
                          <strong className="text-zinc-900 dark:text-zinc-100">{radDisplay}</strong>{' '}
                          <span className="text-zinc-500 dark:text-zinc-400">
                            — {rad.meaning}
                            {rad.pinyin ? ` (${rad.pinyin})` : ''}
                          </span>
                        </div>

                        {breakdown.components.length > 0 && (
                          <div className="flex items-center gap-1 flex-wrap">
                            <span className="text-[10px] text-zinc-400">
                              {breakdown.structureLabel}:
                            </span>
                            {breakdown.components.map((comp, ci) => (
                              <span
                                key={`${comp.glyph}_${ci}`}
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium border ${
                                  comp.role === 'semantic'
                                    ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-800 dark:text-emerald-300'
                                    : comp.role === 'phonetic'
                                      ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-200 dark:border-sky-900 text-sky-800 dark:text-sky-300'
                                      : 'bg-zinc-50 dark:bg-zinc-800/70 border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300'
                                }`}
                              >
                                <strong className="text-[11px]">{comp.glyph}</strong>
                                <span>{comp.label}</span>
                                {comp.role === 'semantic' && (
                                  <span className="text-[8px] uppercase font-bold opacity-75">makna</span>
                                )}
                                {comp.role === 'phonetic' && (
                                  <span className="text-[8px] uppercase font-bold opacity-75">
                                    bunyi{comp.pinyin ? ` ${comp.pinyin}` : ''}
                                  </span>
                                )}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="p-2 rounded-lg bg-blue-50/50 dark:bg-blue-950/25 border border-blue-100/80 dark:border-blue-900/50 text-[11px] text-zinc-700 dark:text-zinc-300 leading-snug flex items-start gap-1.5">
                        <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                        <span>{breakdown.memoryTip}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Animasi urutan goresan untuk SEMUA karakter Hanzi pada kata ini */}
        {perChar.length > 0 && (
          <div className="rounded-2xl bg-zinc-50 dark:bg-zinc-950/40 p-3 space-y-2">
            {perChar.length > 1 && (
              <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400 text-center">
                Urutan Goresan ({perChar.length} Karakter)
              </p>
            )}
            <div
              className={
                perChar.length === 1
                  ? 'flex justify-center'
                  : 'grid grid-cols-1 md:grid-cols-2 gap-3 justify-items-center'
              }
            >
              {perChar.map(({ char, pinyin }, idx) => (
                <StrokeOrderViewer
                  key={`${word.id}_${char}_${idx}`}
                  character={char}
                  pinyin={pinyin}
                  meaning={word.meanings[0]}
                />
              ))}
            </div>
          </div>
        )}

        {word.exampleSentences?.[0] && (
          <div className="p-3.5 rounded-2xl bg-blue-50/60 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/60 space-y-1">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {word.exampleSentences[0].hanzi}
              </p>
              <button
                type="button"
                onClick={speakSentence}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-blue-600 hover:bg-blue-100/60 dark:hover:bg-blue-900/40 shrink-0 cursor-pointer transition-colors"
                title="Dengarkan kalimat"
              >
                <Volume2 className={`w-4 h-4 ${playingSentence ? 'animate-pulse text-blue-500' : ''}`} />
              </button>
            </div>
            <p className="text-xs text-blue-600 dark:text-blue-400 font-medium">{word.exampleSentences[0].pinyin}</p>
            <p className="text-xs text-zinc-600 dark:text-zinc-300">{word.exampleSentences[0].meaning}</p>
          </div>
        )}

        <div className="space-y-1.5">
          <Button
            onClick={async () => {
              await introduceWord(item.progressId, sessionDate);
              onNext();
            }}
            className="w-full justify-center"
          >
            Sudah Kenalan <ArrowRight className="w-4 h-4 ml-1.5" />
          </Button>
          <p className="text-[10px] text-center text-zinc-400">
            Dicatat sebagai kenalan hari ini — langsung diuji lagi di sesi ini, lalu diulang otomatis di D+1, D+3, D+7, D+14, D+30.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Kuis pilihan ganda (meaning / reverse / listen) ─────────────────────

interface QuizQuestion {
  word: ChineseWord;
  options: GameWord[];
}

function buildQuiz(word: ChineseWord): QuizQuestion {
  const pool = loadQuizPool();
  const primary = word.meanings[0] || '';
  const distractors = sampleN(
    pool.filter((w) => w.id !== word.id && w.meaning.toLowerCase() !== primary.toLowerCase()),
    3
  );
  const self: GameWord = {
    id: word.id,
    hanzi: word.hanzi,
    pinyin: word.pinyin,
    meaning: primary,
    emoji: word.emoji,
    hskLevel: word.hskLevel,
  };
  return { word, options: shuffle([self, ...distractors]) };
}

function QuizExercise({
  item,
  onDone,
}: {
  item: Extract<SessionItem, { kind: 'quiz' }>;
  onDone: (correct: boolean) => void;
}) {
  const { word, mode } = item;
  const [question] = useState<QuizQuestion>(() => buildQuiz(word));
  const [picked, setPicked] = useState<string | null>(null);
  const playedRef = useRef(false);

  // Kuis dengar: putar TTS otomatis sekali saat item muncul.
  useEffect(() => {
    if (mode === 'listen' && !playedRef.current) {
      playedRef.current = true;
      speakChineseOnline(word.hanzi).catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePick = (optId: string) => {
    if (picked) return;
    setPicked(optId);
    const isCorrect = optId === word.id;
    if (isCorrect) speakChineseOnline(word.hanzi).catch(() => undefined);
    setTimeout(() => onDone(isCorrect), isCorrect ? 650 : 1200);
  };

  const prompt = mode === 'meaning' ? word.hanzi : word.meanings[0];

  return (
    <Card className="bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 shadow-xs">
      <CardContent className="p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300">
            {STAGE_LABELS.recognition} •{' '}
            {mode === 'meaning' ? 'Pilih arti' : mode === 'reverse' ? 'Pilih hanzi' : 'Kuis dengar'}
          </span>
          {mode === 'listen' ? (
            <button
              onClick={() => speakChineseOnline(word.hanzi)}
              className="p-2.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 cursor-pointer"
              title="Putar ulang"
            >
              <Ear className="w-5 h-5" />
            </button>
          ) : (
            <span className="text-xs text-zinc-400">HSK {word.hskLevel}</span>
          )}
        </div>

        <div className="text-center py-2">
          <div className="text-4xl sm:text-5xl font-bold text-zinc-900 dark:text-zinc-100 tracking-wide">
            {prompt}
          </div>
          {mode === 'listen' && <p className="mt-2 text-xs text-zinc-400">🎧 Dengarkan lalu pilih hanzi yang benar</p>}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {question.options.map((opt) => {
            const isAnswer = opt.id === word.id;
            const isPicked = picked === opt.id;
            const reveal = picked !== null;
            let tone = 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-blue-400 active:scale-[0.98]';
            if (reveal && isAnswer) tone = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40';
            else if (reveal && isPicked && !isAnswer) tone = 'border-red-500 bg-red-50 dark:bg-red-950/40';
            else if (reveal) tone = 'opacity-50 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900';
            return (
              <button
                key={opt.id}
                onClick={() => handlePick(opt.id)}
                disabled={reveal}
                className={`p-3.5 rounded-xl border text-left text-sm font-semibold transition-all cursor-pointer disabled:cursor-default ${tone}`}
              >
                {mode === 'meaning' ? opt.meaning : opt.hanzi}
                {reveal && isAnswer && (
                  <span className="block text-[11px] font-medium text-emerald-600/80 dark:text-emerald-400/80 mt-0.5">
                    {opt.hanzi} • {opt.pinyin} • {opt.meaning}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

// ── Mastery (D+7): Uji Penguasaan di Dalam Sesi (Lengkapi Kalimat / Dengar) ──
// Menggantikan kartu redirect ke Arena sebelumnya agar sesi tidak pernah terputus,
// ada evaluasi objektif, serta tombol "Tidak Ingat" yang jujur menurunkan SRS ke D+1.

function MasteryExercise({
  item,
  onDone,
}: {
  item: Extract<SessionItem, { kind: 'mastery' }>;
  onDone: (correct: boolean) => void;
}) {
  const { word } = item;
  const sentence = word.exampleSentences?.[0];
  const hasCloze = Boolean(sentence && sentence.hanzi.includes(word.hanzi));

  const [question] = useState<QuizQuestion>(() => buildQuiz(word));
  const [picked, setPicked] = useState<string | null>(null); // optId atau '__forgot__'
  const playedRef = useRef(false);

  // Mode fallback (dengar & pilih arti): putar audio kata sekali otomatis saat tampil
  useEffect(() => {
    if (!hasCloze && !playedRef.current) {
      playedRef.current = true;
      speakChineseOnline(word.hanzi).catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reveal = picked !== null;

  const handlePick = (optId: string) => {
    if (reveal) return;
    setPicked(optId);
    const isCorrect = optId === word.id;
    speakChineseOnline(hasCloze && sentence ? sentence.hanzi : word.hanzi).catch(() => undefined);
    setTimeout(() => onDone(isCorrect), isCorrect ? 850 : 1450);
  };

  const handleForgot = () => {
    if (reveal) return;
    setPicked('__forgot__');
    speakChineseOnline(hasCloze && sentence ? sentence.hanzi : word.hanzi).catch(() => undefined);
    setTimeout(() => onDone(false), 1450);
  };

  // Pecah kalimat contoh menjadi bagian sebelum & sesudah kata target
  const clozeParts = useMemo(() => {
    if (!hasCloze || !sentence) return null;
    const idx = sentence.hanzi.indexOf(word.hanzi);
    if (idx === -1) return null;
    return {
      before: sentence.hanzi.slice(0, idx),
      after: sentence.hanzi.slice(idx + word.hanzi.length),
    };
  }, [hasCloze, sentence, word.hanzi]);

  return (
    <Card className="bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 shadow-xs">
      <CardContent className="p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
            {STAGE_LABELS.mastery} • {hasCloze ? 'Lengkapi kalimat' : 'Dengar & pilih arti'}
          </span>
          <span className="text-xs text-zinc-400">HSK {word.hskLevel}</span>
        </div>

        {hasCloze && clozeParts && sentence ? (
          <div className="text-center py-2 space-y-2.5">
            <p className="text-[11px] font-medium text-zinc-400">
              Pilih Hanzi yang tepat untuk melengkapi kalimat berikut
            </p>
            <div className="text-2xl sm:text-3xl font-bold text-zinc-900 dark:text-zinc-100 leading-relaxed tracking-wide">
              <span>{clozeParts.before}</span>
              <span
                className={`inline-block mx-1 px-3 py-0.5 rounded-xl border-2 align-baseline transition-colors ${
                  reveal
                    ? picked === word.id
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                      : 'border-amber-500 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                    : 'border-dashed border-blue-400 dark:border-blue-500/70 bg-blue-50/40 dark:bg-blue-950/30 text-blue-500 min-w-[3.5rem]'
                }`}
              >
                {reveal ? word.hanzi : '＿＿'}
              </span>
              <span>{clozeParts.after}</span>
            </div>
            <p className="text-sm font-medium text-zinc-600 dark:text-zinc-300">
              “{sentence.meaning}”
            </p>
            {reveal && (
              <div className="flex items-center justify-center gap-2 pt-0.5">
                <span className="text-xs font-mono text-blue-600 dark:text-blue-400">
                  {sentence.pinyin}
                </span>
                <button
                  type="button"
                  onClick={() => speakChineseOnline(sentence.hanzi).catch(() => undefined)}
                  className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 cursor-pointer"
                  title="Putar ulang kalimat"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="text-center py-3 space-y-2.5">
            <p className="text-[11px] font-medium text-zinc-400">
              Dengarkan pelafalan lalu pilih arti yang tepat
            </p>
            <button
              type="button"
              onClick={() => speakChineseOnline(word.hanzi).catch(() => undefined)}
              className="mx-auto w-16 h-16 rounded-2xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 hover:scale-105 transition flex items-center justify-center cursor-pointer"
              title="Putar ulang audio"
            >
              <Ear className="w-7 h-7" />
            </button>
            {reveal && (
              <div className="space-y-0.5">
                <p className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">{word.hanzi}</p>
                <p className="text-xs font-mono font-bold text-blue-600 dark:text-blue-400">{word.pinyin}</p>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {question.options.map((opt) => {
            const isAnswer = opt.id === word.id;
            const isPicked = picked === opt.id;
            let tone =
              'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-blue-400 active:scale-[0.98]';
            if (reveal && isAnswer) tone = 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40';
            else if (reveal && isPicked && !isAnswer) tone = 'border-red-500 bg-red-50 dark:bg-red-950/40';
            else if (reveal) tone = 'opacity-50 border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900';

            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => handlePick(opt.id)}
                disabled={reveal}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer disabled:cursor-default ${tone}`}
              >
                <span className={hasCloze ? 'text-lg font-bold tracking-wide' : 'text-sm font-semibold'}>
                  {hasCloze ? opt.hanzi : opt.meaning}
                </span>
                {reveal && (isAnswer || isPicked) && (
                  <span className="block text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mt-0.5">
                    {opt.hanzi} • {opt.pinyin} • {opt.meaning}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex justify-center pt-1">
          <button
            type="button"
            disabled={reveal}
            onClick={handleForgot}
            className="text-xs font-bold text-zinc-400 hover:text-rose-500 transition inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <XCircle className="w-3.5 h-3.5" /> Tidak Ingat (ulang besok)
          </button>
        </div>
      </CardContent>
    </Card>
  );
}

// ── Produksi: susun kalimat dari kalimat contoh kata ────────────────────

function ProductionExercise({
  item,
  onDone,
}: {
  item: Extract<SessionItem, { kind: 'production' }>;
  onDone: (correct: boolean) => void;
}) {
  const { sentence } = item;
  const [tiles] = useState(() => shuffle(sentence.tokens.map((t, i) => ({ t, i }))));
  const [selected, setSelected] = useState<number[]>([]);
  const [wrongFlash, setWrongFlash] = useState(false);
  const [gaveUp, setGaveUp] = useState(false);

  const expected = sentence.tokens;

  const tapTile = (tileIndex: number) => {
    if (gaveUp || selected.includes(tileIndex)) return;
    const nextPos = selected.length;
    const ok = tiles[tileIndex].t === expected[nextPos];
    if (!ok) {
      setWrongFlash(true);
      setTimeout(() => setWrongFlash(false), 500);
      return;
    }
    const next = [...selected, tileIndex];
    setSelected(next);
    if (next.length === expected.length) {
      setTimeout(() => onDone(true), 500);
    }
  };

  return (
    <Card className="bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 shadow-xs">
      <CardContent className="p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-50 dark:bg-orange-950/50 text-orange-700 dark:text-orange-300">
            {STAGE_LABELS.production} • susun kalimat
          </span>
          <span className="text-xs text-zinc-400">
            {selected.length}/{expected.length}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">{sentence.meaning}</p>
          <button
            type="button"
            onClick={() => speakChineseOnline(sentence.fullHanzi).catch(() => undefined)}
            className="p-2 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/50 shrink-0 cursor-pointer"
            title="Dengarkan kalimat"
          >
            <Volume2 className="w-4 h-4" />
          </button>
        </div>

        {/* Slot jawaban */}
        <div
          className={`min-h-[3rem] p-2.5 rounded-2xl border-2 border-dashed flex flex-wrap gap-1.5 ${
            wrongFlash ? 'border-red-400 bg-red-50/50 dark:bg-red-950/20' : 'border-zinc-200 dark:border-zinc-700'
          }`}
        >
          {selected.map((tileIndex) => (
            <span
              key={tileIndex}
              className="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white text-sm font-bold"
            >
              {tiles[tileIndex].t}
            </span>
          ))}
        </div>

        {/* Tile kata acak */}
        <div className="flex flex-wrap gap-1.5">
          {tiles.map((tile, i) => (
            <button
              key={i}
              onClick={() => tapTile(i)}
              disabled={selected.includes(i) || gaveUp}
              className={`px-3 py-2 rounded-xl border text-sm font-bold transition-all cursor-pointer ${
                selected.includes(i)
                  ? 'opacity-25 border-zinc-200 dark:border-zinc-800'
                  : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-blue-400 active:scale-95'
              }`}
            >
              {tile.t}
            </button>
          ))}
        </div>

        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Susun urutan hanzi sesuai arti: “{sentence.fullPinyin}”
        </p>

        <div className="grid grid-cols-2 gap-2">
          <Button
            onClick={() => {
              setGaveUp(true);
              setTimeout(() => onDone(false), 900);
            }}
            variant="outline"
            className="justify-center"
            disabled={gaveUp}
          >
            <XCircle className="w-4 h-4 mr-1.5" /> Tidak Ingat
          </Button>
          <Button onClick={() => onDone(true)} className="justify-center" disabled={!gaveUp && selected.length !== expected.length}>
            <CheckCircle2 className="w-4 h-4 mr-1.5" /> Selesai
          </Button>
        </div>

        {gaveUp && (
          <p className="text-center text-sm font-semibold text-zinc-700 dark:text-zinc-200">
            Jawaban: {sentence.tokens.join(' ')}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

// ── Selesai + Jeda Hening 5–10 Menit (Konsolidasi Memori) ───────────────

function DoneView({
  stats,
  summary,
  onBack,
}: {
  stats: { correct: number; total: number; seconds: number; newCount: number; wasHealing: boolean };
  summary: ProgramSummary | null;
  onBack: () => void;
}) {
  const accuracy = stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 100;
  const m = Math.floor(stats.seconds / 60);
  const s = stats.seconds % 60;

  // Timer Jeda Hening 5–10 menit (default 5 menit = 300 detik)
  const [restMinutes, setRestMinutes] = useState<5 | 10>(5);
  const [remainingSec, setRemainingSec] = useState(5 * 60);
  const [restRunning, setRestRunning] = useState(false);
  const [restFinished, setRestFinished] = useState(false);

  const isLateNight = useMemo(() => {
    const now = new Date();
    return now.getHours() > 22 || (now.getHours() === 22 && now.getMinutes() >= 30);
  }, []);

  useEffect(() => {
    if (!restRunning) return;
    const timer = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          setRestRunning(false);
          setRestFinished(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [restRunning]);

  const selectPreset = (mins: 5 | 10) => {
    setRestMinutes(mins);
    setRemainingSec(mins * 60);
    setRestRunning(false);
    setRestFinished(false);
  };

  const rm = Math.floor(remainingSec / 60);
  const rs = remainingSec % 60;

  return (
    <div className="max-w-md mx-auto space-y-4">
      <div className="text-center space-y-2 py-4">
        <div className="text-5xl">{stats.wasHealing ? '🏔️' : '🏆'}</div>
        <h3 className="font-display text-xl font-bold text-zinc-900 dark:text-zinc-100">
          {stats.wasHealing ? 'Sesi Healing Selesai!' : 'Sesi Selesai!'}
        </h3>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          {stats.wasHealing
            ? 'Review ringan tuntas dan streak tetap aman — selamat menikmati waktu healing!'
            : 'Kata baru hari ini dijadwalkan ulang besok (D+1) — sampai jumpa lagi!'}
        </p>
      </div>

      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40">
          <div className="text-lg font-black text-emerald-700 dark:text-emerald-300">{accuracy}%</div>
          <div className="text-[10px] text-emerald-600/70 dark:text-emerald-400/70 font-semibold">Akurasi</div>
        </div>
        <div className="p-3 rounded-2xl bg-blue-50 dark:bg-blue-950/40">
          <div className="text-lg font-black text-blue-700 dark:text-blue-300">
            {m}:{String(s).padStart(2, '0')}
          </div>
          <div className="text-[10px] text-blue-600/70 dark:text-blue-400/70 font-semibold">Durasi</div>
        </div>
        <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40">
          <div className="text-lg font-black text-amber-700 dark:text-amber-300">
            {summary?.streakDays ?? 0} 🔥
          </div>
          <div className="text-[10px] text-amber-600/70 dark:text-amber-400/70 font-semibold">Streak</div>
        </div>
      </div>

      {stats.newCount > 0 && (
        <p className="text-center text-xs text-zinc-500 dark:text-zinc-400">
          +{stats.newCount} kata baru diperkenalkan • {Math.max(0, stats.total - stats.newCount)} ulasan selesai
        </p>
      )}

      {/* Post-Session 5–10 Minute Quiet Rest Prompt */}
      <Card className="bg-indigo-50/60 dark:bg-indigo-950/25 border-indigo-200/80 dark:border-indigo-900/70 shadow-xs">
        <CardContent className="p-4 space-y-3">
          <div className="flex items-start gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-100 dark:bg-indigo-900/60 text-indigo-600 dark:text-indigo-300 shrink-0">
              <Moon className="w-4 h-4" />
            </div>
            <div className="space-y-0.5">
              <p className="text-xs font-bold text-indigo-900 dark:text-indigo-200">
                Jeda Hening Konsolidasi Memori (5–10 mnt)
              </p>
              <p className="text-[11px] text-indigo-800/80 dark:text-indigo-300/80 leading-relaxed">
                Letakkan HP sejenak dan hindari langsung membuka Reels/TikTok/Shorts agar hippocampus
                mengunci memori baru tanpa <em>retroactive interference</em>.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1.5">
              {([5, 10] as const).map((mins) => (
                <button
                  key={mins}
                  onClick={() => selectPreset(mins)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    restMinutes === mins
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white dark:bg-zinc-900 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800'
                  }`}
                >
                  {mins} mnt
                </button>
              ))}
            </div>

            <div className="font-mono text-lg font-black text-indigo-900 dark:text-indigo-100 tabular-nums">
              {String(rm).padStart(2, '0')}:{String(rs).padStart(2, '0')}
            </div>

            <div className="flex items-center gap-1">
              <Button
                size="sm"
                onClick={() => {
                  if (remainingSec === 0) setRemainingSec(restMinutes * 60);
                  setRestFinished(false);
                  setRestRunning((r) => !r);
                }}
                className="bg-indigo-600 hover:bg-indigo-700 text-white text-xs px-3"
              >
                {restRunning ? (
                  <>
                    <Pause className="w-3.5 h-3.5 mr-1" /> Jeda
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 mr-1" /> {remainingSec < restMinutes * 60 && remainingSec > 0 ? 'Lanjut' : 'Mulai'}
                  </>
                )}
              </Button>
            </div>
          </div>

          {restFinished && (
            <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 text-center pt-1">
              ✓ Jeda hening selesai — memori baru sudah lebih stabil!
            </p>
          )}

          {isLateNight && (
            <p className="text-[10px] text-indigo-700/80 dark:text-indigo-300/80 border-t border-indigo-200/60 dark:border-indigo-900 pt-2">
              🌙 Sudah mendekati jam tidur (cutoff 23:30) — tidur 7 jam adalah tombol "Save" memori terbaik.
            </p>
          )}
        </CardContent>
      </Card>

      <Button onClick={onBack} className="w-full justify-center">
        Kembali ke Dasbor
      </Button>
    </div>
  );
}
