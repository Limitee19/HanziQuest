// ====================================================================
// OmniLife Chinese — Riwayat Transparan, Kehadiran & Ulasan Mingguan
//
// Menampilkan:
// 1) Ringkasan kehadiran (Aktif / Healing / Bolos) + Kompas Akurasi 7 Hari
// 2) Kalender/Timeline kehadiran harian sejak mulai program (klik tanggal)
//    + penanda Tanggal Mulai Rutin (hari pra-rutin = Uji Coba, bukan Bolos)
// 3) Ulasan Mingguan: rangkuman semua kosakata per minggu dengan Flashcard
//    Mingguan, Kuis Cepat Mingguan, dan Ekspor PNG / AI / CSV.
// 4) Daftar kata Fast-Track (HSK 1/2) yang bisa dicek ulang & ditarik ke
//    antrean review hari ini bila masih ada yang lupa.
// ====================================================================
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  Blocks,
  CalendarDays,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FastForward,
  FileSpreadsheet,
  Image as ImageIcon,
  Layers,
  Mountain,
  RotateCcw,
  Search,
  Settings2,
  Sparkles,
  Volume2,
  XCircle,
  Zap,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { speakChineseOnline } from '@/services/chinese/passiveLearningService';
import {
  DailyHistoryDay,
  ProgramTransparencyData,
  TrackedWordEntry,
  WeeklyReviewBucket,
  getProgramTransparency,
  queueWeakWords,
  todayISO,
  updateProgramStartDates,
} from '@/services/chinese/program/programService';
import {
  getHanziBreakdown,
  getPerCharPinyin,
} from '@/services/chinese/radicals/hanziBreakdown';
import {
  downloadDailyVocabCsv,
  downloadDailyVocabImage,
  downloadDailyVocabText,
  formatDailyVocabText,
} from '@/services/chinese/program/dailyVocabExport';
import { DailyDateFlashcardModal } from './DailyDateFlashcardModal';
import { HistoryWordDetailModal } from './HistoryWordDetailModal';
import { VocabQuickQuizModal } from './VocabQuickQuizModal';
import type { ChineseWord } from '@/services/chinese/dataset/types';

interface Props {
  onQueueChanged?: (notice: string) => Promise<void> | void;
  onOpenVocabWord?: (hanzi: string) => void;
}

const STAGE_LABELS: Record<string, string> = {
  new: 'Kenalan (D+0)',
  recognition: 'Kenali (D+1)',
  recall: 'Ingat (D+3)',
  mastery: 'Kuasai (D+7)',
  production: 'Produksi (D+14/30)',
};

const GRADUATED_DUE = '9999-12-31';

function formatShortDateID(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short' });
}

function formatRangeID(startISO: string, endISO: string): string {
  const fmt = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
  };
  if (startISO === endISO) return fmt(startISO);
  return `${fmt(startISO)} – ${fmt(endISO)}`;
}

function formatDayNum(iso: string): string {
  return iso.slice(8, 10);
}

function shuffleSlice<T>(arr: T[], max: number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, max);
}

type WeekScope = 'all' | 'sample20' | 'weak';

export function ProgramHistoryView({ onQueueChanged }: Props) {
  const [data, setData] = useState<ProgramTransparencyData | null>(null);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<'daily' | 'weekly' | 'fasttrack'>('daily');
  const [selectedDate, setSelectedDate] = useState<string>(todayISO());
  const [expandedWordId, setExpandedWordId] = useState<string | null>(null);
  const [queuingId, setQueuingId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [exportingKey, setExportingKey] = useState<string | null>(null);

  // Atur tanggal mulai coba & mulai rutin
  const [showDateConfig, setShowDateConfig] = useState(false);
  const [draftStartDate, setDraftStartDate] = useState('');
  const [draftRoutineDate, setDraftRoutineDate] = useState('');
  const [savingDates, setSavingDates] = useState(false);

  // State Ulasan Mingguan
  const [weekScopes, setWeekScopes] = useState<Record<string, WeekScope>>({});
  const [expandedWeekIds, setExpandedWeekIds] = useState<Record<string, boolean>>({});

  // Modals (Flashcard Harian/Mingguan, Kuis Mingguan, Detail Kata In-Page)
  const [flashcardSession, setFlashcardSession] = useState<{
    dateISO: string;
    dateLabel: string;
    words: ChineseWord[];
    badgeLabel?: string;
    title?: string;
    subtitle?: string;
  } | null>(null);
  const [quizSession, setQuizSession] = useState<{
    badgeLabel: string;
    title: string;
    subtitle: string;
    words: ChineseWord[];
    distractorPool: ChineseWord[];
  } | null>(null);
  const [detailModalState, setDetailModalState] = useState<{
    words: ChineseWord[];
    initialIndex: number;
    contextLabel: string;
  } | null>(null);

  // Fast-Track tab filters
  const [ftSearch, setFtSearch] = useState('');
  const [ftLevel, setFtLevel] = useState<0 | 1 | 2 | 3>(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getProgramTransparency();
      setData(res);
      setDraftStartDate(res.startedOn || res.days[res.days.length - 1]?.date || todayISO());
      setDraftRoutineDate(res.routineStartedOn || '');
      setSelectedDate((prev) => {
        if (res.days.some((d) => d.date === prev)) return prev;
        const firstWithWords = res.days.find((d) => d.learnedWords.length > 0 || d.sessionsCount > 0);
        return firstWithWords?.date || res.days[0]?.date || todayISO();
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveDates = async () => {
    if (!draftStartDate) return;
    setSavingDates(true);
    try {
      await updateProgramStartDates(draftStartDate, draftRoutineDate || null);
      setShowDateConfig(false);
      await load();
      await onQueueChanged?.('Tanggal mulai program & awal rutin harian berhasil diperbarui.');
    } finally {
      setSavingDates(false);
    }
  };

  const handleRequeueWord = async (entry: TrackedWordEntry) => {
    setQueuingId(entry.word.id);
    try {
      await queueWeakWords([entry.word.id]);
      await load();
      await onQueueChanged?.(
        `"${entry.word.hanzi}" (${entry.word.pinyin}) dimasukkan ke antrean review hari ini.`
      );
    } finally {
      setQueuingId(null);
    }
  };

  const selectedDay: DailyHistoryDay | null = useMemo(() => {
    if (!data) return null;
    return data.days.find((d) => d.date === selectedDate) || data.days[0] || null;
  }, [data, selectedDate]);

  const allLearnedWordsPool = useMemo(() => {
    if (!data) return [];
    const seen = new Set<string>();
    const out: ChineseWord[] = [];
    for (const wk of data.weeks) {
      for (const e of wk.words) {
        if (!seen.has(e.word.id)) {
          seen.add(e.word.id);
          out.push(e.word);
        }
      }
    }
    return out;
  }, [data]);

  const weeksWithWords = useMemo(
    () => (data ? data.weeks.filter((w) => w.words.length > 0) : []),
    [data]
  );

  const filteredFastTracked = useMemo(() => {
    if (!data) return [];
    const q = ftSearch.trim().toLowerCase();
    return data.fastTrackedWords.filter(({ word }) => {
      if (ftLevel !== 0 && word.hskLevel !== ftLevel) return false;
      if (!q) return true;
      return (
        word.hanzi.includes(q) ||
        word.pinyin.toLowerCase().includes(q) ||
        word.pinyinNormalized.toLowerCase().includes(q) ||
        word.meanings.some((m) => m.toLowerCase().includes(q))
      );
    });
  }, [data, ftSearch, ftLevel]);

  const getWeekSelectedWords = (wk: WeeklyReviewBucket): ChineseWord[] => {
    const scope: WeekScope = weekScopes[wk.id] || 'all';
    if (scope === 'weak') {
      const weak = wk.words
        .filter(
          (e) =>
            e.progress.lapses > 0 ||
            e.progress.stage === 'new' ||
            e.progress.stage === 'recognition' ||
            e.progress.stage === 'recall'
        )
        .map((e) => e.word);
      return weak.length > 0 ? weak : wk.words.map((e) => e.word);
    }
    if (scope === 'sample20') {
      return shuffleSlice(
        wk.words.map((e) => e.word),
        20
      );
    }
    return wk.words.map((e) => e.word);
  };

  if (loading || !data) {
    return (
      <div className="p-10 text-center text-xs text-zinc-400">
        Memuat riwayat & analisis harian…
      </div>
    );
  }

  const acc7 = data.accuracy7dPct;
  const accZone =
    acc7 === null
      ? { label: 'Belum ada data sesi 7 hari', tone: 'text-zinc-500' }
      : acc7 >= 80
        ? { label: 'Zona Optimal (80–100%) — beban pas', tone: 'text-emerald-600 dark:text-emerald-400' }
        : acc7 >= 70
          ? { label: 'Zona Tantangan — perhatikan review', tone: 'text-amber-600 dark:text-amber-400' }
          : { label: 'Indikasi Overload (<70%) — turunkan target baru', tone: 'text-rose-600 dark:text-rose-400' };

  return (
    <div className="space-y-4">
      {/* Ringkasan Konsistensi & Akurasi 7 Hari */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <SummaryBox
          icon={<CheckCircle2 className="w-4 h-4 text-emerald-600" />}
          label="Hari Aktif"
          value={`${data.activeDaysCount} hari`}
          sub={data.routineStartedOn ? `Rutin mulai ${formatRangeID(data.routineStartedOn, data.routineStartedOn)}` : undefined}
        />
        <SummaryBox
          icon={<Mountain className="w-4 h-4 text-teal-600" />}
          label="Hari Healing"
          value={`${data.healingDaysCount} hari`}
        />
        <SummaryBox
          icon={<XCircle className="w-4 h-4 text-rose-500" />}
          label="Hari Bolos"
          value={`${data.missedDaysCount} hari`}
          sub={data.routineStartedOn ? 'Dihitung sejak mulai rutin' : undefined}
        />
        <SummaryBox
          icon={<Activity className="w-4 h-4 text-blue-600" />}
          label="Akurasi 7 Hari"
          value={acc7 !== null ? `${acc7}%` : '—'}
          sub={accZone.label}
          subClass={accZone.tone}
        />
      </div>

      {/* Sub-tabs: Log Harian | Ulasan Mingguan | Kata Fast-Track */}
      <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-800/80">
        <button
          onClick={() => setSubTab('daily')}
          className={`py-2 px-2.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 ${
            subTab === 'daily'
              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
              : 'text-zinc-500 dark:text-zinc-400'
          }`}
        >
          <CalendarDays className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Log Harian</span>
        </button>
        <button
          onClick={() => setSubTab('weekly')}
          className={`py-2 px-2.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 ${
            subTab === 'weekly'
              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
              : 'text-zinc-500 dark:text-zinc-400'
          }`}
        >
          <CalendarRange className="w-3.5 h-3.5 shrink-0 text-[#E11D48]" />
          <span className="truncate">Ulasan Mingguan ({weeksWithWords.length})</span>
        </button>
        <button
          onClick={() => setSubTab('fasttrack')}
          className={`py-2 px-2.5 rounded-lg text-xs font-bold transition cursor-pointer flex items-center justify-center gap-1.5 ${
            subTab === 'fasttrack'
              ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
              : 'text-zinc-500 dark:text-zinc-400'
          }`}
        >
          <FastForward className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Fast-Track ({data.fastTrackedWords.length})</span>
        </button>
      </div>

      {subTab === 'daily' ? (
        <>
          {/* Kalender / Strip Kehadiran */}
          <Card className="bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 shadow-xs">
            <CardContent className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                    Peta Kehadiran Harian (klik tanggal untuk melihat hafalan)
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowDateConfig((v) => !v)}
                    className="px-2 py-0.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-[10px] font-bold text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Settings2 className="w-3 h-3" /> Atur Mulai
                  </button>
                </div>
                <div className="flex items-center gap-2.5 text-[10px] text-zinc-500 flex-wrap">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500 inline-block" /> Aktif
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm bg-teal-500 inline-block" /> Healing
                  </span>
                  {data.routineStartedOn && (
                    <span className="inline-flex items-center gap-1">
                      <span className="w-2.5 h-2.5 rounded-sm bg-amber-400/70 inline-block" /> Uji Coba
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm bg-rose-400/80 inline-block" /> Bolos
                  </span>
                </div>
              </div>

              {/* Editor opsional tanggal mulai coba & mulai rutin */}
              {showDateConfig && (
                <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-end gap-3">
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-zinc-500 block">
                      Pertama Coba Fitur (Batas Awal Kalender)
                    </label>
                    <input
                      type="date"
                      value={draftStartDate}
                      onChange={(e) => setDraftStartDate(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] font-bold text-zinc-500 block">
                      Mulai Konsisten Harian (Patokan Minggu 1)
                    </label>
                    <input
                      type="date"
                      value={draftRoutineDate}
                      onChange={(e) => setDraftRoutineDate(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      size="sm"
                      disabled={savingDates}
                      onClick={handleSaveDates}
                      className="text-xs h-8 px-3"
                    >
                      {savingDates ? 'Menyimpan…' : 'Simpan'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setShowDateConfig(false)}
                      className="text-xs h-8 px-2.5"
                    >
                      Batal
                    </Button>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5 items-center">
                {[...data.days].reverse().map((d) => {
                  const isSel = d.date === selectedDay?.date;
                  const isRoutineStart = data.routineStartedOn === d.date;
                  let cls =
                    'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 border-dashed border-zinc-300 dark:border-zinc-700';
                  if (d.status === 'active') {
                    cls =
                      'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-400/60 dark:border-emerald-700';
                  } else if (d.status === 'healing') {
                    cls =
                      'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-400/60 dark:border-teal-700';
                  } else if (d.status === 'warmup') {
                    cls =
                      'bg-amber-500/10 text-amber-700/80 dark:text-amber-300/80 border-dashed border-amber-400/50 dark:border-amber-700/60';
                  } else if (d.status === 'missed') {
                    cls =
                      'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-800';
                  }
                  return (
                    <div key={d.date} className="inline-flex items-center gap-1.5">
                      {isRoutineStart && (
                        <span
                          className="px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-extrabold text-emerald-700 dark:text-emerald-300 whitespace-nowrap"
                          title="Hari pertama mulai konsisten harian"
                        >
                          Rutin →
                        </span>
                      )}
                      <button
                        onClick={() => setSelectedDate(d.date)}
                        title={`${formatShortDateID(d.date)} • ${
                          d.status === 'active'
                            ? `${d.learnedWords.length} kata baru, ${d.wordsReviewedCount} ulasan`
                            : d.status === 'healing'
                              ? 'Hari Healing'
                              : d.status === 'warmup'
                                ? 'Masa Uji Coba (sebelum rutin harian)'
                                : d.status === 'missed'
                                  ? 'Bolos (tidak ada sesi)'
                                  : 'Hari ini (belum selesai)'
                        }`}
                        className={`w-9 h-9 rounded-xl border text-[11px] font-bold flex flex-col items-center justify-center transition cursor-pointer ${cls} ${
                          isSel
                            ? 'ring-2 ring-blue-500 ring-offset-1 dark:ring-offset-zinc-900 scale-105'
                            : ''
                        }`}
                      >
                        <span>{formatDayNum(d.date)}</span>
                        <span className="text-[8px] opacity-75 leading-none">
                          {d.learnedWords.length > 0
                            ? `+${d.learnedWords.length}`
                            : d.status === 'missed'
                              ? '×'
                              : '·'}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Detail Tanggal Terpilih */}
          {selectedDay && (
            <Card className="bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 shadow-xs">
              <CardContent className="p-4 sm:p-5 space-y-3.5">
                <div className="flex items-start justify-between gap-2 flex-wrap border-b border-zinc-100 dark:border-zinc-800 pb-3">
                  <div>
                    <h4 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                      {formatShortDateID(selectedDay.date)}{' '}
                      <span className="text-xs font-normal text-zinc-400">({selectedDay.date})</span>
                    </h4>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      {selectedDay.status === 'missed'
                        ? 'Tidak ada sesi tercatat pada hari ini (Bolos).'
                        : selectedDay.status === 'warmup'
                          ? 'Masa uji coba sebelum jadwal rutin harian dimulai (tidak dihitung bolos).'
                          : `${selectedDay.learnedWords.length} kata baru dikenalkan · ${selectedDay.wordsReviewedCount} ulasan selesai${
                              selectedDay.accuracyPct !== null ? ` · Akurasi ${selectedDay.accuracyPct}%` : ''
                            }${
                              selectedDay.durationSeconds > 0
                                ? ` · Durasi ${Math.max(1, Math.round(selectedDay.durationSeconds / 60))} mnt`
                                : ''
                            }`}
                    </p>
                  </div>
                  <StatusBadge status={selectedDay.status} />
                </div>

                {/* Toolbar Aksi Khusus Tanggal Terpilih */}
                {selectedDay.learnedWords.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800">
                    <button
                      type="button"
                      onClick={() =>
                        setFlashcardSession({
                          dateISO: selectedDay.date,
                          dateLabel: formatShortDateID(selectedDay.date),
                          words: selectedDay.learnedWords.map((e) => e.word),
                        })
                      }
                      className="px-3.5 py-2 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer transition-transform active:scale-95"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      Flashcard Tanggal Ini ({selectedDay.learnedWords.length})
                    </button>

                    <button
                      type="button"
                      disabled={exportingKey === selectedDay.date}
                      onClick={async () => {
                        setExportingKey(selectedDay.date);
                        try {
                          await downloadDailyVocabImage(
                            selectedDay.date,
                            formatShortDateID(selectedDay.date),
                            selectedDay.learnedWords.map((e) => e.word)
                          );
                        } finally {
                          setExportingKey(null);
                        }
                      }}
                      className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      title="Unduh gambar poster daftar kosakata baru tanggal ini (PNG tajam)"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      {exportingKey === selectedDay.date ? 'Menyiapkan PNG…' : 'Unduh Gambar (PNG)'}
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        const txt = formatDailyVocabText(
                          selectedDay.date,
                          formatShortDateID(selectedDay.date),
                          selectedDay.learnedWords.map((e) => e.word)
                        );
                        try {
                          await navigator.clipboard.writeText(txt);
                          setCopiedKey(selectedDay.date);
                          setTimeout(() => setCopiedKey(null), 2200);
                        } catch {
                          downloadDailyVocabText(
                            selectedDay.date,
                            formatShortDateID(selectedDay.date),
                            selectedDay.learnedWords.map((e) => e.word)
                          );
                        }
                      }}
                      className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      title="Salin daftar lengkap (Hanzi, Pinyin, arti, contoh) siap tempel ke AI"
                    >
                      {copiedKey === selectedDay.date ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                          <span className="text-emerald-600 dark:text-emerald-400">Tersalin!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                          Salin Teks (Siap AI)
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        downloadDailyVocabText(
                          selectedDay.date,
                          formatShortDateID(selectedDay.date),
                          selectedDay.learnedWords.map((e) => e.word)
                        )
                      }
                      className="px-2.5 py-2 rounded-xl bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      title="Unduh file daftar kosakata (.txt)"
                    >
                      <Download className="w-3.5 h-3.5 text-zinc-500" /> .TXT
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        downloadDailyVocabCsv(
                          selectedDay.date,
                          selectedDay.learnedWords.map((e) => e.word)
                        )
                      }
                      className="px-2.5 py-2 rounded-xl bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      title="Unduh tabel .CSV (siap impor Anki / Quizlet / Excel)"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> .CSV
                    </button>
                  </div>
                )}

                {selectedDay.learnedWords.length === 0 ? (
                  <p className="py-6 text-center text-xs text-zinc-400">
                    Tidak ada kata baru yang dikenalkan pada tanggal ini.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedDay.learnedWords.map((entry, idx) => (
                      <WordLogRow
                        key={entry.word.id}
                        entry={entry}
                        expanded={expandedWordId === entry.word.id}
                        onToggleExpand={() =>
                          setExpandedWordId((id) => (id === entry.word.id ? null : entry.word.id))
                        }
                        queuing={queuingId === entry.word.id}
                        onRequeue={() => handleRequeueWord(entry)}
                        onOpenDetail={() =>
                          setDetailModalState({
                            words: selectedDay.learnedWords.map((e) => e.word),
                            initialIndex: idx,
                            contextLabel: `${formatShortDateID(selectedDay.date)} (${selectedDay.date})`,
                          })
                        }
                      />
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </>
      ) : subTab === 'weekly' ? (
        /* TAB ULASAN MINGGUAN */
        <div className="space-y-3.5">
          <div className="p-3.5 rounded-2xl bg-rose-50/60 dark:bg-rose-950/20 border border-rose-200/80 dark:border-rose-900/50 flex items-start gap-3">
            <div className="p-2 rounded-xl bg-[#E11D48]/10 text-[#E11D48] shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="text-xs space-y-0.5">
              <p className="font-bold text-zinc-900 dark:text-zinc-100">
                Ulasan Mingguan — Evaluasi Gabungan 7 Hari
              </p>
              <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed">
                Setiap akhir minggu, semua kosakata baru yang kamu pelajari otomatis terkumpul di sini.
                Uji hafalan lewat <strong>Flashcard Mingguan</strong> atau <strong>Kuis Cepat</strong>{' '}
                tanpa mengacaukan jadwal SRS harianmu.
              </p>
            </div>
          </div>

          {weeksWithWords.length === 0 ? (
            <Card className="bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800">
              <CardContent className="p-8 text-center text-xs text-zinc-400">
                Belum ada kosakata mingguan yang tercatat. Selesaikan sesi Program Harian terlebih dahulu.
              </CardContent>
            </Card>
          ) : (
            weeksWithWords.map((wk) => {
              const rangeStr = formatRangeID(wk.startDate, wk.endDate);
              const scope: WeekScope = weekScopes[wk.id] || 'all';
              const targetWords = getWeekSelectedWords(wk);
              const isExpanded = Boolean(expandedWeekIds[wk.id]);
              const masteryPct =
                wk.words.length > 0
                  ? Math.round((wk.masteredOrProductionCount / wk.words.length) * 100)
                  : 0;

              return (
                <Card
                  key={wk.id}
                  className="bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 shadow-xs"
                >
                  <CardContent className="p-4 sm:p-5 space-y-3.5">
                    {/* Header Kartu Minggu */}
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                              wk.isWarmup
                                ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60'
                                : 'bg-rose-50 dark:bg-rose-950/60 text-[#C0392B] dark:text-[#FB7185] border border-rose-200 dark:border-rose-900/60'
                            }`}
                          >
                            {wk.label}
                          </span>
                          <span className="text-xs font-bold text-zinc-500 dark:text-zinc-400">
                            {rangeStr}
                          </span>
                        </div>
                        <h4 className="text-sm sm:text-base font-extrabold text-zinc-900 dark:text-zinc-100">
                          {wk.words.length} Kosakata Baru Dipelajari
                        </h4>
                        <div className="flex items-center gap-2.5 flex-wrap text-[11px] text-zinc-500 dark:text-zinc-400">
                          <span>
                            Aktif <strong className="text-emerald-600 dark:text-emerald-400">{wk.activeDays}/{wk.totalDaysInRange} hari</strong>
                          </span>
                          <span>·</span>
                          <span>
                            Tahap Kuasai+: <strong className="text-zinc-800 dark:text-zinc-200">{wk.masteredOrProductionCount}</strong> ({masteryPct}%)
                          </span>
                          {wk.weakWordsCount > 0 && (
                            <>
                              <span>·</span>
                              <span className="text-amber-600 dark:text-amber-400 font-semibold">
                                {wk.weakWordsCount} perlu pemantapan
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Pilih Cakupan Latihan */}
                      <div className="flex items-center gap-1 flex-wrap">
                        <button
                          type="button"
                          onClick={() => setWeekScopes((p) => ({ ...p, [wk.id]: 'all' }))}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                            scope === 'all'
                              ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-transparent'
                              : 'bg-white dark:bg-zinc-900 text-zinc-500 border-zinc-200 dark:border-zinc-700'
                          }`}
                        >
                          Semua ({wk.words.length})
                        </button>
                        {wk.words.length > 20 && (
                          <button
                            type="button"
                            onClick={() => setWeekScopes((p) => ({ ...p, [wk.id]: 'sample20' }))}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                              scope === 'sample20'
                                ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-transparent'
                                : 'bg-white dark:bg-zinc-900 text-zinc-500 border-zinc-200 dark:border-zinc-700'
                            }`}
                          >
                            Acak 20
                          </button>
                        )}
                        {wk.weakWordsCount > 0 && wk.weakWordsCount < wk.words.length && (
                          <button
                            type="button"
                            onClick={() => setWeekScopes((p) => ({ ...p, [wk.id]: 'weak' }))}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                              scope === 'weak'
                                ? 'bg-amber-600 text-white border-transparent'
                                : 'bg-white dark:bg-zinc-900 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-800'
                            }`}
                          >
                            Fokus Rawan ({wk.weakWordsCount})
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Tombol Aksi Mingguan */}
                    <div className="flex flex-wrap items-center gap-2 p-3 rounded-2xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800">
                      <button
                        type="button"
                        onClick={() =>
                          setFlashcardSession({
                            dateISO: `${wk.startDate}_${wk.endDate}`,
                            dateLabel: wk.label,
                            words: targetWords,
                            badgeLabel: `Flashcard ${wk.label}`,
                            subtitle: `${rangeStr} · ${targetWords.length} kata`,
                            title: `Ulasan Mingguan — ${targetWords.length} Kosakata`,
                          })
                        }
                        className="px-3.5 py-2 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer transition-transform active:scale-95"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        Flashcard Mingguan ({targetWords.length})
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setQuizSession({
                            badgeLabel: `Kuis ${wk.label}`,
                            title: `Kuis Cepat ${wk.label} (${targetWords.length} Soal)`,
                            subtitle: rangeStr,
                            words: targetWords,
                            distractorPool:
                              allLearnedWordsPool.length >= 4
                                ? allLearnedWordsPool
                                : wk.words.map((e) => e.word),
                          })
                        }
                        className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer transition-transform active:scale-95"
                      >
                        <Zap className="w-3.5 h-3.5" />
                        Kuis Cepat ({targetWords.length})
                      </button>

                      <button
                        type="button"
                        disabled={exportingKey === wk.id}
                        onClick={async () => {
                          setExportingKey(wk.id);
                          try {
                            await downloadDailyVocabImage(
                              `${wk.startDate}_sd_${wk.endDate}`,
                              `${wk.label} (${rangeStr})`,
                              wk.words.map((e) => e.word)
                            );
                          } finally {
                            setExportingKey(null);
                          }
                        }}
                        className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        <ImageIcon className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        {exportingKey === wk.id ? 'Menyiapkan…' : 'PNG'}
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          const txt = formatDailyVocabText(
                            `${wk.startDate} s/d ${wk.endDate}`,
                            `${wk.label} (${rangeStr})`,
                            wk.words.map((e) => e.word)
                          );
                          try {
                            await navigator.clipboard.writeText(txt);
                            setCopiedKey(wk.id);
                            setTimeout(() => setCopiedKey(null), 2200);
                          } catch {
                            downloadDailyVocabText(
                              `${wk.startDate}_sd_${wk.endDate}`,
                              `${wk.label} (${rangeStr})`,
                              wk.words.map((e) => e.word)
                            );
                          }
                        }}
                        className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedKey === wk.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-500" />
                            <span className="text-emerald-600 dark:text-emerald-400">Tersalin!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                            Salin AI
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          downloadDailyVocabCsv(
                            `${wk.label.toLowerCase().replace(/\s+/g, '_')}_${wk.startDate}`,
                            wk.words.map((e) => e.word)
                          )
                        }
                        className="px-2.5 py-2 rounded-xl bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> .CSV
                      </button>
                    </div>

                    {/* Preview Daftar Kata Mingguan (klik untuk detail radikal & goresan) */}
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedWeekIds((p) => ({ ...p, [wk.id]: !p[wk.id] }))
                        }
                        className="text-xs font-bold text-zinc-600 dark:text-zinc-300 hover:text-[#E11D48] inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {isExpanded ? (
                          <ChevronUp className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" />
                        )}
                        {isExpanded
                          ? 'Sembunyikan daftar kosakata'
                          : `Lihat semua ${wk.words.length} kosakata minggu ini`}
                      </button>

                      {isExpanded && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {wk.words.map((entry, wIdx) => {
                            const isWeak =
                              entry.progress.lapses > 0 ||
                              entry.progress.stage === 'new' ||
                              entry.progress.stage === 'recognition';
                            return (
                              <button
                                key={entry.word.id}
                                type="button"
                                onClick={() =>
                                  setDetailModalState({
                                    words: wk.words.map((e) => e.word),
                                    initialIndex: wIdx,
                                    contextLabel: `${wk.label} (${rangeStr})`,
                                  })
                                }
                                className={`px-2.5 py-1.5 rounded-xl border text-xs transition cursor-pointer inline-flex items-center gap-1.5 hover:border-[#E11D48] ${
                                  isWeak
                                    ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800/60'
                                    : 'bg-zinc-50 dark:bg-zinc-950/40 border-zinc-200 dark:border-zinc-800'
                                }`}
                                title={`${entry.word.pinyin} — ${entry.word.meanings.join(', ')}`}
                              >
                                <span className="font-serif font-bold text-sm text-zinc-900 dark:text-zinc-100">
                                  {entry.word.hanzi}
                                </span>
                                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                  {entry.word.meanings[0]}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      ) : (
        /* TAB FAST-TRACK WORDS: transparan & bisa ditarik ulang bila lupa */
        <Card className="bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 shadow-xs">
          <CardContent className="p-4 sm:p-5 space-y-3">
            <div className="space-y-1">
              <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                Daftar Kosakata yang Di-Skip / Fast-Track ({data.fastTrackedWords.length} kata)
              </p>
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Kata di bawah ini ditandai lulus otomatis agar tidak memakan kuota kata baru harian.
                Jika kamu ragu atau lupa salah satunya, klik <strong>Latih Lagi</strong> untuk
                langsung memasukkannya ke antrean review hari ini.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={ftSearch}
                  onChange={(e) => setFtSearch(e.target.value)}
                  placeholder="Cari Hanzi, Pinyin, atau arti…"
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-500"
                />
              </div>
              <div className="flex items-center gap-1">
                {([0, 1, 2, 3] as const).map((lvl) => (
                  <button
                    key={lvl}
                    onClick={() => setFtLevel(lvl)}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold cursor-pointer border ${
                      ftLevel === lvl
                        ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-transparent'
                        : 'bg-white dark:bg-zinc-900 text-zinc-500 border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    {lvl === 0 ? 'Semua' : `HSK ${lvl}`}
                  </button>
                ))}
              </div>
            </div>

            {filteredFastTracked.length === 0 ? (
              <p className="py-8 text-center text-xs text-zinc-400">
                {data.fastTrackedWords.length === 0
                  ? 'Belum ada kata yang di-Fast-Track.'
                  : 'Tidak ada kata yang cocok dengan pencarian.'}
              </p>
            ) : (
              <div className="max-h-96 overflow-y-auto pr-1 space-y-2">
                {filteredFastTracked.map((entry, idx) => (
                  <WordLogRow
                    key={entry.word.id}
                    entry={entry}
                    expanded={expandedWordId === entry.word.id}
                    onToggleExpand={() =>
                      setExpandedWordId((id) => (id === entry.word.id ? null : entry.word.id))
                    }
                    queuing={queuingId === entry.word.id}
                    onRequeue={() => handleRequeueWord(entry)}
                    onOpenDetail={() =>
                      setDetailModalState({
                        words: filteredFastTracked.map((e) => e.word),
                        initialIndex: idx,
                        contextLabel: 'Kata Fast-Track',
                      })
                    }
                    isFastTrackList
                  />
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Modal Flashcard (Tanggal Khusus atau Ulasan Mingguan) */}
      {flashcardSession && flashcardSession.words.length > 0 && (
        <DailyDateFlashcardModal
          dateISO={flashcardSession.dateISO}
          dateLabel={flashcardSession.dateLabel}
          words={flashcardSession.words}
          badgeLabel={flashcardSession.badgeLabel}
          title={flashcardSession.title}
          subtitle={flashcardSession.subtitle}
          onClose={() => setFlashcardSession(null)}
        />
      )}

      {/* Modal Kuis Cepat Mingguan */}
      {quizSession && quizSession.words.length > 0 && (
        <VocabQuickQuizModal
          badgeLabel={quizSession.badgeLabel}
          title={quizSession.title}
          subtitle={quizSession.subtitle}
          words={quizSession.words}
          distractorPool={quizSession.distractorPool}
          onClose={() => setQuizSession(null)}
          onQueueWrongWords={async (wordIds) => {
            await queueWeakWords(wordIds);
            await load();
            await onQueueChanged?.(
              `${wordIds.length} kata dari Ulasan Mingguan dimasukkan ke antrean review hari ini.`
            );
          }}
        />
      )}

      {/* Popup Detail Kata In-Page + Navigasi Prev/Next */}
      {detailModalState && (
        <HistoryWordDetailModal
          words={detailModalState.words}
          initialIndex={detailModalState.initialIndex}
          contextLabel={detailModalState.contextLabel}
          onClose={() => setDetailModalState(null)}
        />
      )}
    </div>
  );
}

function SummaryBox({
  icon,
  label,
  value,
  sub,
  subClass,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  subClass?: string;
}) {
  return (
    <Card className="bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 shadow-xs">
      <CardContent className="p-3 space-y-1">
        <div className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
          {icon}
          <span>{label}</span>
        </div>
        <div className="text-base font-bold text-zinc-900 dark:text-zinc-100">{value}</div>
        {sub && (
          <p className={`text-[10px] leading-tight font-medium ${subClass || 'text-zinc-400'}`}>
            {sub}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function StatusBadge({ status }: { status: DailyHistoryDay['status'] }) {
  if (status === 'active') {
    return (
      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300">
        Aktif Belajar
      </span>
    );
  }
  if (status === 'healing') {
    return (
      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300">
        Hari Healing
      </span>
    );
  }
  if (status === 'warmup') {
    return (
      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300">
        Masa Uji Coba
      </span>
    );
  }
  if (status === 'missed') {
    return (
      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300">
        Bolos
      </span>
    );
  }
  return (
    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300">
      Hari Ini (Menunggu)
    </span>
  );
}

function WordLogRow({
  entry,
  expanded,
  onToggleExpand,
  queuing,
  onRequeue,
  onOpenDetail,
  isFastTrackList,
}: {
  entry: TrackedWordEntry;
  expanded: boolean;
  onToggleExpand: () => void;
  queuing: boolean;
  onRequeue: () => void;
  onOpenDetail?: () => void;
  isFastTrackList?: boolean;
}) {
  const { word, progress } = entry;
  const graduated = progress.due_date === GRADUATED_DUE;
  const perChar = useMemo(() => (expanded ? getPerCharPinyin(word) : []), [expanded, word]);

  return (
    <div className="rounded-xl border border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30 p-3 space-y-2 transition hover:border-zinc-300 dark:hover:border-zinc-700">
      <div className="flex items-start justify-between gap-2">
        <button
          type="button"
          onClick={onOpenDetail}
          disabled={!onOpenDetail}
          title={onOpenDetail ? `Lihat detail, goresan & radikal "${word.hanzi}"` : undefined}
          className={`min-w-0 flex-1 text-left group ${onOpenDetail ? 'cursor-pointer' : 'cursor-default'}`}
        >
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-lg font-bold text-zinc-900 dark:text-zinc-100 group-hover:text-[#C0392B] dark:group-hover:text-rose-400 transition-colors">
              {word.hanzi}
            </span>
            <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">{word.pinyin}</span>
            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-zinc-100 dark:bg-zinc-800 text-zinc-500">
              HSK {word.hskLevel}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                graduated
                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                  : 'bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300'
              }`}
            >
              {graduated
                ? isFastTrackList
                  ? 'Fast-Track'
                  : 'Lulus'
                : STAGE_LABELS[progress.stage] || progress.stage}
            </span>
            {onOpenDetail && (
              <ArrowUpRight className="w-3.5 h-3.5 text-zinc-400 opacity-0 group-hover:opacity-100 group-hover:text-[#C0392B] dark:group-hover:text-rose-400 transition" />
            )}
          </div>
          <p className="text-xs text-zinc-700 dark:text-zinc-300 mt-0.5">{word.meanings.join(', ')}</p>
          {!isFastTrackList && (
            <p className="text-[10px] text-zinc-400 mt-0.5">
              {graduated ? 'Sudah lulus tangga D+30' : `Review berikutnya: ${progress.due_date}`}
              {progress.lapses > 0 ? ` · Pernah salah ${progress.lapses}×` : ''}
            </p>
          )}
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            onClick={() => speakChineseOnline(word.hanzi).catch(() => undefined)}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-blue-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
            title="Dengarkan"
          >
            <Volume2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onToggleExpand}
            className={`p-1.5 rounded-lg transition cursor-pointer ${
              expanded
                ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400'
                : 'text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
            title="Lihat bedah radikal & tips mengingat"
          >
            <Blocks className="w-3.5 h-3.5" />
          </button>
          <Button
            size="sm"
            variant="outline"
            disabled={queuing}
            onClick={onRequeue}
            className="text-[11px] px-2.5 py-1 h-auto"
          >
            <RotateCcw className="w-3 h-3 mr-1" />
            {queuing ? '…' : 'Latih Lagi'}
          </Button>
        </div>
      </div>

      {expanded && (
        <div className="pt-2 border-t border-zinc-200/70 dark:border-zinc-800 space-y-2">
          {perChar.map(({ char, pinyin }, idx) => {
            const bd = getHanziBreakdown(char, pinyin);
            if (!bd) return null;
            return (
              <div
                key={`${char}_${idx}`}
                className="p-2.5 rounded-lg bg-white dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800 text-[11px] space-y-1"
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-base font-bold text-zinc-900 dark:text-zinc-100">{bd.char}</span>
                  <span className="font-semibold text-blue-600 dark:text-blue-400">[{bd.pinyin}]</span>
                  <span className="text-zinc-400">· Radikal:</span>
                  <span className="font-bold text-zinc-800 dark:text-zinc-200">
                    {bd.mainRadical.glyph} ({bd.mainRadical.meaning})
                  </span>
                </div>
                <p className="text-zinc-600 dark:text-zinc-400 leading-relaxed">{bd.memoryTip}</p>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
