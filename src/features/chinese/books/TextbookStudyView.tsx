import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpRight,
  BookMarked,
  Check,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  Filter,
  Image as ImageIcon,
  Layers,
  RotateCcw,
  Search,
  Sparkles,
  Volume2,
  Zap,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import type { TextbookBook, TextbookWord, TextbookWordMastery } from '@/services/chinese/books/bookTypes';
import { textbookWordToChineseWord } from '@/services/chinese/books/bookTypes';
import {
  TextbookProgressState,
  bulkSetTextbookWordStatus,
  getWordMastery,
  setTextbookWordStatus,
} from '@/services/chinese/books/bookProgress';
import { speakChineseOnline } from '@/services/chinese/passiveLearningService';
import {
  downloadDailyVocabCsv,
  downloadDailyVocabImage,
  formatDailyVocabText,
} from '@/services/chinese/program/dailyVocabExport';
import { DailyDateFlashcardModal } from '../program/DailyDateFlashcardModal';
import { VocabQuickQuizModal } from '../program/VocabQuickQuizModal';
import { HistoryWordDetailModal } from '../program/HistoryWordDetailModal';
import type { ChineseWord } from '@/services/chinese/dataset/types';

interface TextbookStudyViewProps {
  book: TextbookBook;
  progress: TextbookProgressState;
  onProgressChange: (next: TextbookProgressState) => void;
  onBack: () => void;
}

type StatusFilter = 'all' | 'unmastered' | 'review' | 'known';
type DrillScope = 'filtered' | 'unmastered' | 'sample25' | 'all';

function shuffleTake<T>(arr: T[], max: number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, max);
}

export function TextbookStudyView({
  book,
  progress,
  onProgressChange,
  onBack,
}: TextbookStudyViewProps) {
  const [selectedChapter, setSelectedChapter] = useState<number>(0); // 0 = semua bab
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [search, setSearch] = useState('');
  const [drillScope, setDrillScope] = useState<DrillScope>('unmastered');
  const [busyBulk, setBusyBulk] = useState(false);
  const [copied, setCopied] = useState(false);
  const [exportingImg, setExportingImg] = useState(false);

  // Modals
  const [flashcardWords, setFlashcardWords] = useState<{
    words: ChineseWord[];
    label: string;
    subtitle: string;
  } | null>(null);
  const [quizWords, setQuizWords] = useState<{
    words: ChineseWord[];
    label: string;
    subtitle: string;
  } | null>(null);
  const [detailModal, setDetailModal] = useState<{
    words: ChineseWord[];
    initialIndex: number;
    contextLabel: string;
  } | null>(null);

  const wordById = useMemo(() => {
    const m = new Map<string, TextbookWord>();
    for (const w of book.words) m.set(w.id, w);
    return m;
  }, [book.words]);

  const allChineseWords = useMemo(
    () => book.words.map(textbookWordToChineseWord),
    [book.words]
  );

  // Statistik keseluruhan buku
  const stats = useMemo(() => {
    let known = 0;
    let review = 0;
    for (const w of book.words) {
      const st = getWordMastery(progress, book.id, w.id);
      if (st === 'known') known++;
      else if (st === 'review') review++;
    }
    const total = book.words.length;
    const fresh = Math.max(0, total - known - review);
    const pct = total > 0 ? Math.round((known / total) * 100) : 0;
    return { total, known, review, fresh, unmastered: total - known, pct };
  }, [book.id, book.words, progress]);

  // Daftar kata per bab untuk dropdown count
  const chapterWordCounts = useMemo(() => {
    const counts = new Map<number, { total: number; known: number }>();
    for (const c of book.chapters) counts.set(c.chapter, { total: 0, known: 0 });
    for (const w of book.words) {
      const isKnown = getWordMastery(progress, book.id, w.id) === 'known';
      for (const ch of w.chapters) {
        const cur = counts.get(ch) || { total: 0, known: 0 };
        cur.total++;
        if (isKnown) cur.known++;
        counts.set(ch, cur);
      }
    }
    return counts;
  }, [book.chapters, book.id, book.words, progress]);

  const activeChapterMeta = useMemo(
    () => (selectedChapter > 0 ? book.chapters.find((c) => c.chapter === selectedChapter) || null : null),
    [book.chapters, selectedChapter]
  );

  // Kata yang lolos filter Bab + Status + Pencarian
  const filteredWords = useMemo(() => {
    const q = search.trim().toLowerCase();
    return book.words.filter((w) => {
      if (selectedChapter > 0 && !w.chapters.includes(selectedChapter)) return false;
      const st = getWordMastery(progress, book.id, w.id);
      if (statusFilter === 'unmastered' && st === 'known') return false;
      if (statusFilter === 'review' && st !== 'review') return false;
      if (statusFilter === 'known' && st !== 'known') return false;
      if (!q) return true;
      return (
        w.hanzi.includes(q) ||
        w.traditional.includes(q) ||
        w.pinyin.toLowerCase().includes(q) ||
        w.pinyinNormalized.includes(q) ||
        w.meaning.toLowerCase().includes(q)
      );
    });
  }, [book.id, book.words, progress, search, selectedChapter, statusFilter]);

  const unmasteredPool = useMemo(
    () =>
      book.words.filter((w) => {
        if (selectedChapter > 0 && !w.chapters.includes(selectedChapter)) return false;
        return getWordMastery(progress, book.id, w.id) !== 'known';
      }),
    [book.id, book.words, progress, selectedChapter]
  );

  const chapterWordsOnly = useMemo(
    () =>
      selectedChapter > 0
        ? book.words.filter((w) => w.chapters.includes(selectedChapter))
        : book.words,
    [book.words, selectedChapter]
  );

  // Resolusi kata untuk Flashcard / Kuis sesuai scope
  const resolveDrillWords = (): { words: TextbookWord[]; label: string; subtitle: string } => {
    const chapPrefix = selectedChapter > 0 ? `Bab ${selectedChapter}` : `Seluruh Buku`;
    if (drillScope === 'unmastered') {
      const pool = unmasteredPool.length > 0 ? unmasteredPool : chapterWordsOnly;
      return {
        words: pool,
        label: `${chapPrefix} · Belum Hafal`,
        subtitle: `${book.title} · ${pool.length} kata`,
      };
    }
    if (drillScope === 'sample25') {
      const base = unmasteredPool.length > 0 ? unmasteredPool : chapterWordsOnly;
      const picked = shuffleTake(base, 25);
      return {
        words: picked,
        label: `${chapPrefix} · Acak ${picked.length}`,
        subtitle: `${book.title} · Latihan Kilat`,
      };
    }
    if (drillScope === 'filtered') {
      const pool = filteredWords.length > 0 ? filteredWords : chapterWordsOnly;
      return {
        words: pool,
        label: `${chapPrefix} · Terfilter`,
        subtitle: `${book.title} · ${pool.length} kata`,
      };
    }
    return {
      words: chapterWordsOnly,
      label: chapPrefix,
      subtitle: `${book.title} · ${chapterWordsOnly.length} kata`,
    };
  };

  const handleToggleWord = async (wordId: string, nextStatus: TextbookWordMastery) => {
    const next = await setTextbookWordStatus(book.id, wordId, nextStatus);
    onProgressChange(next);
  };

  const handleBulkChapter = async (status: TextbookWordMastery) => {
    const targetIds = chapterWordsOnly.map((w) => w.id);
    if (targetIds.length === 0) return;
    setBusyBulk(true);
    try {
      const next = await bulkSetTextbookWordStatus(book.id, targetIds, status);
      onProgressChange(next);
    } finally {
      setBusyBulk(false);
    }
  };

  const handleCardRated = (wordId: string, known: boolean) => {
    void setTextbookWordStatus(book.id, wordId, known ? 'known' : 'review').then(onProgressChange);
  };

  const drillPreview = resolveDrillWords();

  return (
    <div className="space-y-4">
      {/* Header Buku & Progress Penguasaan */}
      <Card className="bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 shadow-xs">
        <CardContent className="p-4 sm:p-5 space-y-4">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="space-y-1">
              <button
                type="button"
                onClick={onBack}
                className="text-xs font-bold text-zinc-500 hover:text-[#E11D48] inline-flex items-center gap-1 cursor-pointer mb-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Kembali ke Rak Buku Kuliah
              </button>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-50 dark:bg-rose-950/60 text-[#C0392B] dark:text-[#FB7185] border border-rose-200 dark:border-rose-900/60">
                  Semester {book.semester}
                </span>
                <span className="text-xs font-serif font-bold text-zinc-500 dark:text-zinc-400">
                  {book.chineseTitle}
                </span>
              </div>
              <h3 className="text-lg sm:text-xl font-extrabold text-zinc-900 dark:text-zinc-100">
                {book.title}
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">{book.subtitle}</p>
            </div>

            <div className="text-right space-y-0.5 shrink-0">
              <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                {stats.pct}%
              </p>
              <p className="text-[11px] font-bold text-zinc-500 dark:text-zinc-400">
                {stats.known} / {stats.total} Hafal
              </p>
            </div>
          </div>

          {/* Progress Bar + Breakdown */}
          <div className="space-y-2">
            <div className="h-2.5 rounded-full bg-zinc-100 dark:bg-zinc-800 overflow-hidden flex">
              <div
                className="h-full bg-emerald-500 transition-all duration-300"
                style={{ width: `${stats.total ? (stats.known / stats.total) * 100 : 0}%` }}
              />
              <div
                className="h-full bg-amber-400 transition-all duration-300"
                style={{ width: `${stats.total ? (stats.review / stats.total) * 100 : 0}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-500 dark:text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" />
                Sudah Hafal: <strong className="text-zinc-800 dark:text-zinc-200">{stats.known}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block" />
                Perlu Latihan: <strong className="text-zinc-800 dark:text-zinc-200">{stats.review}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-zinc-300 dark:bg-zinc-600 inline-block" />
                Belum Ditandai: <strong className="text-zinc-800 dark:text-zinc-200">{stats.fresh}</strong>
              </span>
            </div>
          </div>

          {/* Panel Latihan Flashcard & Kuis Cepat */}
          <div className="p-3.5 rounded-2xl bg-zinc-50 dark:bg-zinc-950/60 border border-zinc-200/80 dark:border-zinc-800 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200 inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#E11D48]" />
                Pilih Cakupan Latihan (otomatis simpan status Hafal / Perlu Latihan):
              </span>
              <div className="flex items-center gap-1 flex-wrap">
                {(
                  [
                    {
                      id: 'unmastered' as const,
                      label: `Belum Hafal (${unmasteredPool.length})`,
                    },
                    { id: 'sample25' as const, label: 'Acak 25 Kata' },
                    { id: 'filtered' as const, label: `Daftar Tampil (${filteredWords.length})` },
                    { id: 'all' as const, label: `Semua (${chapterWordsOnly.length})` },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setDrillScope(opt.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer transition ${
                      drillScope === opt.id
                        ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-transparent'
                        : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={drillPreview.words.length === 0}
                onClick={() =>
                  setFlashcardWords({
                    words: drillPreview.words.map(textbookWordToChineseWord),
                    label: drillPreview.label,
                    subtitle: drillPreview.subtitle,
                  })
                }
                className="px-4 py-2 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer transition-transform active:scale-95 disabled:opacity-50"
              >
                <Layers className="w-3.5 h-3.5" />
                Mulai Flashcard ({drillPreview.words.length})
              </button>

              <button
                type="button"
                disabled={drillPreview.words.length === 0}
                onClick={() =>
                  setQuizWords({
                    words: drillPreview.words.map(textbookWordToChineseWord),
                    label: drillPreview.label,
                    subtitle: drillPreview.subtitle,
                  })
                }
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs cursor-pointer transition-transform active:scale-95 disabled:opacity-50"
              >
                <Zap className="w-3.5 h-3.5" />
                Kuis Cepat ({drillPreview.words.length})
              </button>

              <button
                type="button"
                disabled={exportingImg || filteredWords.length === 0}
                onClick={async () => {
                  setExportingImg(true);
                  try {
                    const tag = selectedChapter > 0 ? `bab_${selectedChapter}` : 'semua';
                    const titleLabel =
                      selectedChapter > 0 ? `${book.title} — Bab ${selectedChapter}` : book.title;
                    await downloadDailyVocabImage(
                      `${book.id}_${tag}`,
                      titleLabel,
                      filteredWords.slice(0, 60).map(textbookWordToChineseWord)
                    );
                  } finally {
                    setExportingImg(false);
                  }
                }}
                className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                title="Unduh gambar poster (maks 60 kata dari filter saat ini)"
              >
                <ImageIcon className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                {exportingImg ? 'Menyiapkan…' : 'PNG'}
              </button>

              <button
                type="button"
                disabled={filteredWords.length === 0}
                onClick={async () => {
                  const tag = selectedChapter > 0 ? `Bab ${selectedChapter}` : 'Semua Bab';
                  const txt = formatDailyVocabText(
                    `${book.title} (${tag})`,
                    tag,
                    filteredWords.map(textbookWordToChineseWord)
                  );
                  try {
                    await navigator.clipboard.writeText(txt);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  } catch {}
                }}
                className="px-3 py-2 rounded-xl bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {copied ? (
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
                disabled={filteredWords.length === 0}
                onClick={() =>
                  downloadDailyVocabCsv(
                    `${book.id}_${selectedChapter > 0 ? `bab_${selectedChapter}` : '434_kata'}`,
                    filteredWords.map(textbookWordToChineseWord)
                  )
                }
                className="px-2.5 py-2 rounded-xl bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> .CSV
              </button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Filter Bab, Status, Pencarian & Triase Cepat (buat user yg sudah hafal ~80%) */}
      <Card className="bg-white dark:bg-zinc-900 border-zinc-200/80 dark:border-zinc-800 shadow-xs">
        <CardContent className="p-4 sm:p-5 space-y-3.5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
            {/* Dropdown Bab 1–40 */}
            <div className="md:col-span-5">
              <div className="relative">
                <BookMarked className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  value={selectedChapter}
                  onChange={(e) => setSelectedChapter(Number(e.target.value))}
                  className="w-full pl-8 pr-3 py-2 text-xs font-bold rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  <option value={0}>
                    Semua Bab (Bab 1–{book.chapters.length} · {book.words.length} kata)
                  </option>
                  {book.chapters.map((c) => {
                    const cnt = chapterWordCounts.get(c.chapter) || { total: 0, known: 0 };
                    const doneMark = cnt.total > 0 && cnt.known === cnt.total ? '✓ ' : '';
                    return (
                      <option key={c.chapter} value={c.chapter}>
                        {doneMark}Bab {c.chapter}: {c.titleHanzi} ({cnt.known}/{cnt.total} hafal)
                      </option>
                    );
                  })}
                </select>
              </div>
            </div>

            {/* Pencarian */}
            <div className="md:col-span-4 relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari Hanzi, Pinyin, atau arti…"
                className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            {/* Status Filter */}
            <div className="md:col-span-3 flex items-center gap-1 flex-wrap">
              {(
                [
                  { id: 'all' as const, label: 'Semua' },
                  { id: 'unmastered' as const, label: 'Belum' },
                  { id: 'review' as const, label: 'Latih' },
                  { id: 'known' as const, label: 'Hafal' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`flex-1 py-1.5 px-2 rounded-xl text-[11px] font-bold border cursor-pointer transition ${
                    statusFilter === f.id
                      ? 'bg-[#E11D48] text-white border-[#BE123C]'
                      : 'bg-white dark:bg-zinc-900 text-zinc-500 border-zinc-200 dark:border-zinc-700'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Info Bab + Tombol Triase Cepat (1-klik Tandai 1 Bab Hafal!) */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 rounded-xl bg-zinc-50/80 dark:bg-zinc-950/50 border border-zinc-200/70 dark:border-zinc-800">
            <div className="text-xs space-y-0.5 min-w-0">
              {activeChapterMeta ? (
                <>
                  <p className="font-bold text-zinc-900 dark:text-zinc-100">
                    Unit {activeChapterMeta.unit} · Bab {activeChapterMeta.chapter}:{' '}
                    <span className="font-serif">{activeChapterMeta.titleHanzi}</span>{' '}
                    <span className="text-zinc-400 font-normal">({activeChapterMeta.titlePinyin})</span>
                  </p>
                  {activeChapterMeta.grammarFocus && (
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                      <strong>Fokus Tata Bahasa:</strong> {activeChapterMeta.grammarFocus}
                    </p>
                  )}
                </>
              ) : (
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 inline-flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                  <span>
                    Menampilkan <strong>{filteredWords.length}</strong> dari {book.words.length} kosakata.
                    Tips: pilih per Bab untuk menandai cepat kata yang sudah kamu kuasai.
                  </span>
                </p>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
              <Button
                size="sm"
                variant="outline"
                disabled={busyBulk}
                onClick={() => handleBulkChapter('known')}
                className="text-[11px] h-7 px-2.5 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800/70"
                title={
                  selectedChapter > 0
                    ? `Tandai semua kata Bab ${selectedChapter} sudah hafal`
                    : 'Tandai seluruh kata di buku ini sudah hafal'
                }
              >
                <CheckCircle2 className="w-3 h-3 mr-1" />
                {selectedChapter > 0 ? `Tandai Bab ${selectedChapter} Hafal` : 'Tandai Semua Hafal'}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                disabled={busyBulk}
                onClick={() => handleBulkChapter('new')}
                className="text-[11px] h-7 px-2 text-zinc-500"
                title="Reset status hafalan pada cakupan saat ini"
              >
                <RotateCcw className="w-3 h-3 mr-1" /> Reset
              </Button>
            </div>
          </div>

          {/* Daftar Kosakata */}
          {filteredWords.length === 0 ? (
            <p className="py-10 text-center text-xs text-zinc-400">
              Tidak ada kosakata yang cocok dengan filter saat ini.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-[600px] overflow-y-auto pr-1">
              {filteredWords.map((w, idx) => {
                const st = getWordMastery(progress, book.id, w.id);
                return (
                  <div
                    key={w.id}
                    className={`rounded-xl border p-3 flex items-start justify-between gap-2 transition ${
                      st === 'known'
                        ? 'border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/30 dark:bg-emerald-950/15'
                        : st === 'review'
                          ? 'border-amber-200/90 dark:border-amber-800/60 bg-amber-50/40 dark:bg-amber-950/20'
                          : 'border-zinc-200/80 dark:border-zinc-800 bg-zinc-50/40 dark:bg-zinc-950/30'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setDetailModal({
                          words: filteredWords.map(textbookWordToChineseWord),
                          initialIndex: idx,
                          contextLabel:
                            selectedChapter > 0
                              ? `${book.title} · Bab ${selectedChapter}`
                              : `${book.title} · Glosarium`,
                        })
                      }
                      className="min-w-0 flex-1 text-left group cursor-pointer"
                      title="Klik untuk melihat urutan goresan, radikal & contoh kalimat"
                    >
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <span className="font-serif text-lg font-extrabold text-zinc-900 dark:text-zinc-100 group-hover:text-[#C0392B] dark:group-hover:text-rose-400 transition-colors">
                          {w.hanzi}
                        </span>
                        {w.traditional !== w.hanzi && (
                          <span className="text-xs font-serif text-zinc-400">({w.traditional})</span>
                        )}
                        <span className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                          {w.pinyin}
                        </span>
                        {w.pos && (
                          <span className="text-[10px] font-mono text-zinc-400">{w.pos}</span>
                        )}
                        <span className="px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-[10px] font-bold text-zinc-500">
                          Bab {w.chapters.join(', ')}
                        </span>
                        <ArrowUpRight className="w-3 h-3 text-zinc-400 opacity-0 group-hover:opacity-100 transition" />
                      </div>
                      <p className="text-xs text-zinc-700 dark:text-zinc-300 mt-0.5 leading-snug">
                        {w.meaning}
                      </p>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          speakChineseOnline(w.hanzi.replace(/[（）()]/g, '')).catch(() => undefined)
                        }
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-blue-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                        title="Dengarkan pelafalan"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleWord(w.id, st === 'review' ? 'new' : 'review')}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer transition ${
                          st === 'review'
                            ? 'bg-amber-500 text-white border-amber-600'
                            : 'bg-white dark:bg-zinc-900 text-zinc-500 border-zinc-200 dark:border-zinc-700 hover:border-amber-400'
                        }`}
                        title="Tandai perlu latihan lagi"
                      >
                        Latih
                      </button>

                      <button
                        type="button"
                        onClick={() => handleToggleWord(w.id, st === 'known' ? 'new' : 'known')}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer transition ${
                          st === 'known'
                            ? 'bg-emerald-600 text-white border-emerald-700'
                            : 'bg-white dark:bg-zinc-900 text-zinc-500 border-zinc-200 dark:border-zinc-700 hover:border-emerald-400'
                        }`}
                        title="Tandai sudah hafal"
                      >
                        Hafal
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal Flashcard Buku Kuliah */}
      {flashcardWords && flashcardWords.words.length > 0 && (
        <DailyDateFlashcardModal
          dateISO={book.id}
          dateLabel={flashcardWords.label}
          words={flashcardWords.words}
          badgeLabel={`Flashcard Buku Smt ${book.semester}`}
          title={`${book.title} — ${flashcardWords.words.length} Kata`}
          subtitle={flashcardWords.subtitle}
          doneNote="Status hafalan (Sudah Hafal / Perlu Latihan) sudah tersimpan otomatis di Buku Kuliah — terpisah dari Program Harian."
          cardTagFn={(cw) => {
            const orig = wordById.get(cw.id);
            if (!orig) return book.title;
            return `Bab ${orig.chapters.join(', ')}${orig.pos ? ` · ${orig.pos}` : ''}`;
          }}
          onWordRated={handleCardRated}
          onClose={() => setFlashcardWords(null)}
        />
      )}

      {/* Modal Kuis Cepat Buku Kuliah */}
      {quizWords && quizWords.words.length > 0 && (
        <VocabQuickQuizModal
          badgeLabel={`Kuis Buku Smt ${book.semester}`}
          title={`Kuis Cepat ${quizWords.label} (${quizWords.words.length} Soal)`}
          subtitle={quizWords.subtitle}
          words={quizWords.words}
          distractorPool={allChineseWords}
          onAnswerWord={handleCardRated}
          onClose={() => setQuizWords(null)}
        />
      )}

      {/* Modal Detail Goresan, Radikal & Contoh Kalimat */}
      {detailModal && (
        <HistoryWordDetailModal
          words={detailModal.words}
          initialIndex={detailModal.initialIndex}
          contextLabel={detailModal.contextLabel}
          onClose={() => setDetailModal(null)}
        />
      )}
    </div>
  );
}
