// ====================================================================
// OmniLife Chinese — Fast-Track Level Skip & Quick Triage HSK 1–2
//
// Memungkinkan pengguna dengan baseline HSK 1 (100%) & HSK 2 (75%)
// meluluskan kata yang sudah dikuasai dalam 1 klik, menyaring cepat
// kata lemah HSK 2 (termasuk filter 量词 & 轻声), dan langsung melaju
// ke kurikulum HSK 3.
// ====================================================================
import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FastForward,
  Filter,
  RotateCcw,
  Search,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import {
  getCurriculumByLevel,
  getWeakSpotTags,
} from '@/services/chinese/program/curriculumOrder';
import {
  LevelProgressItem,
  ProgramProgress,
  applyQuickTriage,
  getProgressByWordId,
  markLevelGraduated,
} from '@/services/chinese/program/programService';
import { speakChineseOnline } from '@/services/chinese/passiveLearningService';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  levelProgress: LevelProgressItem[];
  onApplied: (notice: string) => Promise<void> | void;
}

type ModalTab = 'fasttrack' | 'triage';
type TriageFilter = 'all' | 'measure' | 'neutral_tone' | 'weak';

const GRADUATED_DUE = '9999-12-31';

export function FastTrackPlacementModal({ isOpen, onClose, levelProgress, onApplied }: Props) {
  const [tab, setTab] = useState<ModalTab>('fasttrack');
  const [saving, setSaving] = useState(false);
  const [progressMap, setProgressMap] = useState<Record<string, ProgramProgress>>({});
  const [weakIds, setWeakIds] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<TriageFilter>('all');
  const [search, setSearch] = useState('');

  const hsk2Words = useMemo(() => getCurriculumByLevel(2), []);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    getProgressByWordId()
      .then((map) => {
        if (!active) return;
        setProgressMap(map);
        // Pre-populate kata HSK 2 yang sedang aktif/belum lulus sebagai "Perlu Latih"
        const initialWeak = new Set<string>();
        for (const w of hsk2Words) {
          const p = map[w.id];
          if (p && p.due_date !== GRADUATED_DUE) {
            initialWeak.add(w.id);
          }
        }
        setWeakIds(initialWeak);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [isOpen, hsk2Words]);

  const hsk2WithTags = useMemo(
    () =>
      hsk2Words.map((w) => ({
        word: w,
        tags: getWeakSpotTags(w),
      })),
    [hsk2Words]
  );

  const measureCount = useMemo(
    () => hsk2WithTags.filter((x) => x.tags.includes('measure')).length,
    [hsk2WithTags]
  );
  const neutralCount = useMemo(
    () => hsk2WithTags.filter((x) => x.tags.includes('neutral_tone')).length,
    [hsk2WithTags]
  );

  const filteredHsk2 = useMemo(() => {
    const q = search.trim().toLowerCase();
    return hsk2WithTags.filter(({ word, tags }) => {
      if (filter === 'measure' && !tags.includes('measure')) return false;
      if (filter === 'neutral_tone' && !tags.includes('neutral_tone')) return false;
      if (filter === 'weak' && !weakIds.has(word.id)) return false;
      if (!q) return true;
      return (
        word.hanzi.includes(q) ||
        word.pinyin.toLowerCase().includes(q) ||
        word.pinyinNormalized.toLowerCase().includes(q) ||
        word.meanings.some((m) => m.toLowerCase().includes(q))
      );
    });
  }, [hsk2WithTags, filter, search, weakIds]);

  const toggleWeak = (wordId: string) => {
    setWeakIds((prev) => {
      const next = new Set(prev);
      if (next.has(wordId)) next.delete(wordId);
      else next.add(wordId);
      return next;
    });
  };

  const markFilteredWeak = () => {
    setWeakIds((prev) => {
      const next = new Set(prev);
      for (const item of filteredHsk2) next.add(item.word.id);
      return next;
    });
  };

  const handleFastTrackLevel = async (level: 1 | 2) => {
    setSaving(true);
    try {
      const res = await markLevelGraduated(level);
      await onApplied(`Fast-Track selesai: ${res.updated} kata HSK ${level} ditandai dikuasai.`);
      if (level === 1) {
        setTab('triage');
      } else {
        onClose();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleHolidayPreset = async () => {
    setSaving(true);
    try {
      const res = await markLevelGraduated(1);
      await onApplied(`HSK 1 (${res.updated} kata) diluluskan! Sekarang pilih kata lemah HSK 2.`);
      setTab('triage');
      setFilter('measure');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTriage = async () => {
    setSaving(true);
    try {
      const weakArr = Array.from(weakIds);
      const knownArr = hsk2Words.filter((w) => !weakIds.has(w.id)).map((w) => w.id);
      const res = await applyQuickTriage(2, knownArr, weakArr);
      await onApplied(
        `Triage HSK 2 disimpan: ${res.graduated} kata diluluskan, ${res.queuedWeak} kata lemah masuk review hari ini → kata baru lanjut ke HSK 3!`
      );
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const getLevelStat = (lvl: 1 | 2 | 3 | 4) =>
    levelProgress.find((l) => l.level === lvl) || {
      level: lvl,
      total: 0,
      introduced: 0,
      graduated: 0,
      active: 0,
      remaining: 0,
    };

  const s1 = getLevelStat(1);
  const s2 = getLevelStat(2);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Fast-Track & Quick Triage Level"
      className="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Sub-tabs */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-800/80">
          <button
            onClick={() => setTab('fasttrack')}
            className={`py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
              tab === 'fasttrack'
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            1. Lompat Level (HSK 1–2)
          </button>
          <button
            onClick={() => setTab('triage')}
            className={`py-2 px-3 rounded-lg text-xs font-bold transition cursor-pointer ${
              tab === 'triage'
                ? 'bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
            }`}
          >
            2. Quick Triage HSK 2 ({weakIds.size} lemah)
          </button>
        </div>

        {tab === 'fasttrack' ? (
          <div className="space-y-3.5">
            {/* Preset baseline liburan */}
            <div className="p-4 rounded-2xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/25 space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" /> Rekomendasi Baseline Liburan (HSK 1 100% · HSK 2 75%)
                  </p>
                  <p className="text-[11px] text-emerald-700/85 dark:text-emerald-300/80 leading-relaxed">
                    Luluskan seluruh HSK 1 dalam 1 klik, lalu buka Quick Triage HSK 2 untuk memilih hanya
                    15–40 kata lemah (terutama <span className="font-bold">量词</span> &{' '}
                    <span className="font-bold">轻声</span>) agar langsung masuk antrean tambalan sebelum lanjut HSK 3.
                  </p>
                </div>
              </div>
              <Button
                onClick={handleHolidayPreset}
                disabled={saving}
                size="sm"
                className="w-full justify-center bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                <FastForward className="w-3.5 h-3.5 mr-1.5" />
                {saving ? 'Memproses…' : 'Luluskan HSK 1 → Lanjut Triage HSK 2'}
              </Button>
            </div>

            {/* Kartu per level */}
            <div className="space-y-2.5">
              <div className="p-3.5 rounded-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                    HSK 1 — Dasar ({s1.graduated}/{s1.total} lulus)
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Semua {s1.total} kata ditandai dikuasai (`graduated`) sehingga tidak memakan kuota kata baru.
                  </p>
                </div>
                <Button
                  onClick={() => handleFastTrackLevel(1)}
                  disabled={saving || (s1.total > 0 && s1.graduated === s1.total)}
                  variant="outline"
                  size="sm"
                  className="shrink-0 justify-center"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
                  {s1.total > 0 && s1.graduated === s1.total ? 'Sudah Lulus' : 'Tandai HSK 1 Dikuasai'}
                </Button>
              </div>

              <div className="p-3.5 rounded-2xl border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                    HSK 2 — Dasar Lanjut ({s2.graduated}/{s2.total} lulus · {s2.active} aktif)
                  </p>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Disarankan pakai <span className="font-semibold">Quick Triage</span> agar kata lemah tetap terlatih, atau luluskan semua jika ingin langsung ke HSK 3.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    onClick={() => setTab('triage')}
                    disabled={saving}
                    size="sm"
                    className="justify-center"
                  >
                    Quick Triage
                  </Button>
                  <Button
                    onClick={() => handleFastTrackLevel(2)}
                    disabled={saving || (s2.total > 0 && s2.graduated === s2.total)}
                    variant="outline"
                    size="sm"
                    className="justify-center"
                  >
                    Lulus Semua
                  </Button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-800/50 border border-zinc-200/80 dark:border-zinc-800 text-[11px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
              Semua kata HSK 2 otomatis dianggap <span className="font-bold text-emerald-600 dark:text-emerald-400">Sudah Hafal</span>.
              Cukup klik kata yang <span className="font-bold text-amber-600 dark:text-amber-400">masih ragu / perlu dilatih</span> agar
              masuk antrean review hari ini, lalu sisa kurikulum otomatis langsung lanjut ke <span className="font-bold">HSK 3</span>.
            </div>

            {/* Search + Filters */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari Hanzi, Pinyin, atau arti HSK 2…"
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {(
                    [
                      { id: 'all', label: `Semua (${hsk2Words.length})` },
                      { id: 'measure', label: `量词 / Kata Bantu (${measureCount})` },
                      { id: 'neutral_tone', label: `轻声 / Nada Netral (${neutralCount})` },
                      { id: 'weak', label: `Perlu Latih (${weakIds.size})` },
                    ] as const
                  ).map((chip) => (
                    <button
                      key={chip.id}
                      onClick={() => setFilter(chip.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition cursor-pointer border ${
                        filter === chip.id
                          ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-transparent'
                          : 'bg-white dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700 hover:border-zinc-400'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>

                {(filter === 'measure' || filter === 'neutral_tone') && filteredHsk2.length > 0 && (
                  <button
                    onClick={markFilteredWeak}
                    className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Filter className="w-3 h-3" /> Tandai semua filter ini
                  </button>
                )}
              </div>
            </div>

            {/* Word Grid */}
            <div className="max-h-72 overflow-y-auto pr-1 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {filteredHsk2.map(({ word, tags }) => {
                const isWeak = weakIds.has(word.id);
                const alreadyGrad = progressMap[word.id]?.due_date === GRADUATED_DUE;
                return (
                  <div
                    key={word.id}
                    onClick={() => toggleWeak(word.id)}
                    className={`p-2.5 rounded-xl border transition cursor-pointer flex items-center justify-between gap-2 ${
                      isWeak
                        ? 'border-amber-400 dark:border-amber-600 bg-amber-50/80 dark:bg-amber-950/30'
                        : 'border-zinc-200/80 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:border-zinc-400'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                          {word.hanzi}
                        </span>
                        <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                          {word.pinyin}
                        </span>
                        {tags.includes('measure') && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-purple-100 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300">
                            量词
                          </span>
                        )}
                        {tags.includes('neutral_tone') && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300">
                            轻声
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5">
                        {word.meanings.join(', ')}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          speakChineseOnline(word.hanzi).catch(() => undefined);
                        }}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-blue-600 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                        title="Dengarkan"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          isWeak
                            ? 'bg-amber-500 text-white'
                            : alreadyGrad
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {isWeak ? 'Latih' : 'Hafal'}
                      </span>
                    </div>
                  </div>
                );
              })}
              {filteredHsk2.length === 0 && (
                <div className="col-span-full py-8 text-center text-xs text-zinc-400">
                  Tidak ada kata HSK 2 yang cocok dengan filter.
                </div>
              )}
            </div>

            {/* Footer action */}
            <div className="pt-2 border-t border-zinc-100 dark:border-zinc-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[11px] text-zinc-500 dark:text-zinc-400">
                <span>
                  <strong className="text-emerald-600 dark:text-emerald-400">
                    {hsk2Words.length - weakIds.size}
                  </strong>{' '}
                  diluluskan ·{' '}
                  <strong className="text-amber-600 dark:text-amber-400">{weakIds.size}</strong> masuk
                  review hari ini
                </span>
                {weakIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setWeakIds(new Set())}
                    className="text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 inline-flex items-center gap-0.5 cursor-pointer"
                    title="Reset pilihan"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                )}
              </div>

              <Button onClick={handleSaveTriage} disabled={saving} size="sm" className="justify-center">
                <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                {saving ? 'Menyimpan…' : 'Simpan Triage HSK 2'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
