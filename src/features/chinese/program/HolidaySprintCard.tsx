// ====================================================================
// OmniLife Chinese — Holiday Sprint Tracker (38 Hari: 11 Des – 18 Jan)
//
// Menampilkan posisi hari/minggu Sprint Liburan, 3 bar milestone utama
// (HSK 2 Patch, HSK 3 Solid, HSK 4 Intro), Toggle 1-klik Hari Healing,
// serta pintasan Fast-Track & Mini-Tryout.
// ====================================================================
import { useMemo, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  FastForward,
  GraduationCap,
  Mountain,
  Sparkles,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ProgramSummary, todayISO } from '@/services/chinese/program/programService';
import { TryoutAttempt, TryoutLevel } from '@/services/chinese/tryout/tryoutService';

interface Props {
  summary: ProgramSummary;
  bestTryouts: Record<TryoutLevel, TryoutAttempt | null>;
  healingSaving: boolean;
  onToggleHealing: () => Promise<void> | void;
  onOpenFastTrack: () => void;
  onOpenTryout?: (level: TryoutLevel) => void;
}

const WEEK_MILESTONES = [
  { week: 1, range: '11–17 Des', label: 'Minggu 1: Patch HSK 2 + Tryout HSK 2 ≥ 90%' },
  { week: 2, range: '18–24 Des', label: 'Minggu 2: HSK 3 Kata 1–100 (15–18 kata/hari)' },
  { week: 3, range: '25–31 Des', label: 'Minggu 3: HSK 3 Kata 101–200 + Grammar Kunci' },
  { week: 4, range: '1–7 Jan', label: 'Minggu 4: HSK 3 Kata 201–300 + Tryout HSK 3 ≥ 80%' },
  { week: 5, range: '8–17 Jan', label: 'Minggu 5: Start HSK 4 (150–200 kata) + Leech Cleanup' },
];

function diffDaysISO(fromISO: string, toISO: string): number {
  const [fy, fm, fd] = fromISO.split('-').map(Number);
  const [ty, tm, td] = toISO.split('-').map(Number);
  const a = Date.UTC(fy, fm - 1, fd);
  const b = Date.UTC(ty, tm - 1, td);
  return Math.round((b - a) / 86_400_000);
}

export function HolidaySprintCard({
  summary,
  bestTryouts,
  healingSaving,
  onToggleHealing,
  onOpenFastTrack,
  onOpenTryout,
}: Props) {
  const [collapsed, setCollapsed] = useState(false);

  const sprintState = useMemo(() => {
    const today = todayISO();
    const { startDate, endDate } = summary.holidaySprint;
    const totalDays = Math.max(1, diffDaysISO(startDate, endDate));
    const offset = diffDaysISO(startDate, today);

    if (offset < 0) {
      return {
        badge: `H-${Math.abs(offset)} menuju Sprint`,
        weekInfo: WEEK_MILESTONES[0],
        progressPct: 0,
      };
    }
    if (offset >= totalDays) {
      return {
        badge: `Sprint 38 Hari Selesai`,
        weekInfo: WEEK_MILESTONES[4],
        progressPct: 100,
      };
    }
    const dayNum = offset + 1;
    const weekIdx = Math.min(4, Math.floor(offset / 7));
    return {
      badge: `Hari ke-${dayNum} / ${totalDays}`,
      weekInfo: WEEK_MILESTONES[weekIdx],
      progressPct: Math.min(100, Math.round((dayNum / totalDays) * 100)),
    };
  }, [summary.holidaySprint]);

  const lp2 = summary.levelProgress.find((l) => l.level === 2);
  const lp3 = summary.levelProgress.find((l) => l.level === 3);
  const lp4 = summary.levelProgress.find((l) => l.level === 4);

  const hsk2Done = lp2?.graduated ?? 0;
  const hsk2Total = lp2?.total || 150;
  const hsk3Intro = lp3?.introduced ?? 0;
  const hsk3Total = lp3?.total || 300;
  const hsk4Intro = lp4?.introduced ?? 0;
  const hsk4Target = Math.min(200, lp4?.total || 200);

  const best2 = bestTryouts[2];
  const best3 = bestTryouts[3];

  return (
    <Card className="bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 shadow-xs overflow-hidden">
      <CardContent className="p-4 sm:p-5 space-y-3.5">
        {/* Header Sprint */}
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 dark:bg-rose-950/50 text-[#C0392B] dark:text-rose-300 border border-rose-200/60 dark:border-rose-900">
                <Calendar className="w-3 h-3" /> Sprint Liburan 38 Hari
              </span>
              <span className="text-[11px] font-bold text-zinc-700 dark:text-zinc-200">
                {sprintState.badge}
              </span>
            </div>
            <p className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
              {sprintState.weekInfo.label}{' '}
              <span className="text-zinc-400 font-normal">({sprintState.weekInfo.range})</span>
            </p>
          </div>

          <button
            onClick={() => setCollapsed((v) => !v)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
            title={collapsed ? 'Tampilkan detail Sprint' : 'Ringkas kartu Sprint'}
          >
            {collapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
        </div>

        {/* Toggle Hari Healing (selalu mudah dijangkau 1 klik) */}
        <div
          className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition ${
            summary.isHealingToday
              ? 'border-teal-300 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/30'
              : 'border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/60 dark:bg-zinc-950/40'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            <div
              className={`p-2 rounded-xl shrink-0 ${
                summary.isHealingToday
                  ? 'bg-teal-600 text-white'
                  : 'bg-white dark:bg-zinc-900 text-teal-600 dark:text-teal-400 border border-zinc-200 dark:border-zinc-800'
              }`}
            >
              <Mountain className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                Mode Hari Healing / Ndaki {summary.isHealingToday ? '• AKTIF' : ''}
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug mt-0.5">
                {summary.isHealingToday
                  ? `0 kata baru • Review-Only maks ${summary.holidaySprint.healingMaxReviews} kartu (±15 mnt) • Streak tetap aman!`
                  : '1 klik untuk mengubah sesi hari ini menjadi Review-Only (±15 mnt, 0 kata baru) tanpa memutus streak.'}
              </p>
            </div>
          </div>

          <button
            onClick={onToggleHealing}
            disabled={healingSaving}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 ${
              summary.isHealingToday
                ? 'bg-teal-600 hover:bg-teal-700 text-white shadow-xs'
                : 'bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:border-teal-400'
            }`}
          >
            {healingSaving
              ? 'Menyimpan…'
              : summary.isHealingToday
                ? 'Matikan Healing'
                : 'Aktifkan Hari Healing'}
          </button>
        </div>

        {!collapsed && (
          <>
            {/* 3 Milestone Progress Bars */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <MilestoneBar
                title="HSK 2 Patch"
                valueText={`${hsk2Done}/${hsk2Total} lulus`}
                pct={Math.round((hsk2Done / hsk2Total) * 100)}
                subText={
                  best2
                    ? `Tryout terbaik: ${best2.hskScaleScore}/${best2.hskScaleMax} (${best2.pct}%)`
                    : 'Target Tryout ≥ 54/60 (90%)'
                }
                tone="emerald"
              />
              <MilestoneBar
                title="HSK 3 Solid"
                valueText={`${hsk3Intro}/${hsk3Total} kata`}
                pct={Math.round((hsk3Intro / hsk3Total) * 100)}
                subText={
                  best3
                    ? `Tryout terbaik: ${best3.hskScaleScore}/${best3.hskScaleMax} (${best3.pct}%)`
                    : 'Target Tryout ≥ 240/300 (80%)'
                }
                tone="blue"
              />
              <MilestoneBar
                title="HSK 4 Intro"
                valueText={`${hsk4Intro}/${hsk4Target} kata`}
                pct={Math.min(100, Math.round((hsk4Intro / hsk4Target) * 100))}
                subText="Minggu 5: 150–200 kata inti"
                tone="purple"
              />
            </div>

            {/* Aksi Cepat Sprint */}
            <div className="flex items-center gap-2 flex-wrap pt-1">
              <Button onClick={onOpenFastTrack} variant="outline" size="sm" className="text-xs">
                <FastForward className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
                Fast-Track / Triage HSK 1–2
              </Button>

              {onOpenTryout && (
                <>
                  <Button onClick={() => onOpenTryout(2)} variant="outline" size="sm" className="text-xs">
                    <GraduationCap className="w-3.5 h-3.5 mr-1.5 text-blue-600" />
                    Mini-Tryout HSK 2
                  </Button>
                  <Button onClick={() => onOpenTryout(3)} variant="outline" size="sm" className="text-xs">
                    <Sparkles className="w-3.5 h-3.5 mr-1.5 text-purple-600" />
                    Mini-Tryout HSK 3
                  </Button>
                </>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function MilestoneBar({
  title,
  valueText,
  pct,
  subText,
  tone,
}: {
  title: string;
  valueText: string;
  pct: number;
  subText: string;
  tone: 'emerald' | 'blue' | 'purple';
}) {
  const barColors = {
    emerald: 'bg-emerald-500',
    blue: 'bg-blue-500',
    purple: 'bg-purple-500',
  };
  return (
    <div className="p-3 rounded-xl border border-zinc-200/70 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 space-y-1.5">
      <div className="flex items-center justify-between gap-1 text-[11px]">
        <span className="font-bold text-zinc-800 dark:text-zinc-200">{title}</span>
        <span className="font-semibold text-zinc-500 dark:text-zinc-400">{valueText}</span>
      </div>
      <div className="h-1.5 rounded-full bg-zinc-200/80 dark:bg-zinc-800 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${barColors[tone]}`}
          style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
        />
      </div>
      <p className="text-[10px] text-zinc-400 dark:text-zinc-500 truncate">{subText}</p>
    </div>
  );
}
