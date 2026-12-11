import { useState, useMemo } from 'react';
import {
  Search,
  X,
  Sparkles,
  BookOpen,
  AlertTriangle,
  ExternalLink,
  Play,
  CheckCircle2,
  Lightbulb,
  Info,
} from 'lucide-react';
import {
  CLASSIFIERS,
  CLASSIFIER_CATEGORIES,
  CLASSIFIER_BY_ID,
  ClassifierCategoryId,
  ClassifierItem,
  getVisualCardsForClassifier,
  getContrastPairsForClassifier,
} from '@/services/chinese/classifiers/classifierData';
import {
  ClassifierProgressSnapshot,
  getMasteryStatus,
} from '@/services/chinese/classifiers/classifierProgress';
import { SpeakButton } from '../SpeakButton';

interface ClassifierGuideViewProps {
  progress: ClassifierProgressSnapshot;
  onPracticeClassifier: (classifierId: string) => void;
  onOpenVocabWord?: (hanzi: string) => void;
}

function ClassifierIllustration({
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
  if (failed) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#FBF7F0] text-4xl select-none">
        {fallback}
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function ClassifierGuideView({
  progress,
  onPracticeClassifier,
  onOpenVocabWord,
}: ClassifierGuideViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<ClassifierCategoryId | 'all'>('all');
  const [selectedHsk, setSelectedHsk] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [query, setQuery] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [showGoldenRules, setShowGoldenRules] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CLASSIFIERS.filter((cl) => {
      if (selectedCategory !== 'all' && cl.category !== selectedCategory) return false;
      if (selectedHsk !== 0 && cl.hsk !== selectedHsk) return false;
      if (!q) return true;
      const cards = getVisualCardsForClassifier(cl.id);
      const haystack = [
        cl.hanzi,
        cl.pinyin,
        cl.visualTag,
        cl.coreRule,
        cl.mnemonic,
        ...cards.map((v) => `${v.fullZh} ${v.nounZh} ${v.meaningId} ${v.nounPinyin}`),
        ...cl.extraExamples.map((e) => `${e.zh} ${e.pinyin} ${e.meaningId}`),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [selectedCategory, selectedHsk, query]);

  const activeClassifier: ClassifierItem | null = activeId ? CLASSIFIER_BY_ID[activeId] ?? null : null;
  const activeVisuals = activeClassifier ? getVisualCardsForClassifier(activeClassifier.id) : [];
  const activeContrasts = activeClassifier ? getContrastPairsForClassifier(activeClassifier.id) : [];

  const categoryMap = useMemo(
    () => Object.fromEntries(CLASSIFIER_CATEGORIES.map((c) => [c.id, c])),
    []
  );

  return (
    <div className="space-y-4">
      {/* Aturan Emas Klasifier (ringkas & bisa dibuka) */}
      <div className="rounded-2xl border border-amber-200/80 dark:border-amber-800/50 bg-amber-50/70 dark:bg-amber-950/25 p-3.5 sm:p-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
              <Info className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-amber-950 dark:text-amber-200">
                Pola Emas: <span className="font-mono">Angka / 这 / 那 + 量词 + Benda</span>
              </p>
              <p className="text-[11px] text-amber-800/90 dark:text-amber-300/80">
                Ingat: angka 2 sebelum klasifier selalu pakai <strong className="font-serif">两 (liǎng)</strong>, bukan 二! (contoh: <span className="font-serif font-bold">两只猫</span>, bukan 二只猫)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowGoldenRules((v) => !v)}
            className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-white/80 dark:bg-[#151E32] border border-amber-300/70 dark:border-amber-700/60 text-amber-900 dark:text-amber-200 hover:bg-white cursor-pointer shrink-0"
          >
            {showGoldenRules ? 'Sembunyikan Tips Nada 一' : 'Lihat Tips Nada 一'}
          </button>
        </div>

        {showGoldenRules && (
          <div className="mt-3 pt-3 border-t border-amber-200/70 dark:border-amber-800/40 grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-amber-950 dark:text-amber-100 animate-in fade-in duration-150">
            <div className="p-2.5 rounded-xl bg-white/80 dark:bg-[#151E32]/80 border border-amber-200/60 dark:border-amber-800/40">
              <p className="font-bold text-amber-900 dark:text-amber-300 mb-0.5">
                Perubahan Nada 一 (yī) di Depan Klasifier:
              </p>
              <p className="text-[11px] leading-relaxed text-zinc-700 dark:text-zinc-300">
                • Di depan <strong>nada 4</strong> (<span className="font-serif">个, 块, 位, 件, 辆, 部, 座, 次, 遍</span>) → dibaca <strong>yí</strong> (nada 2).<br />
                • Di depan <strong>nada 1, 2, 3</strong> (<span className="font-serif">张, 条, 只, 本, 杯, 把</span>) → dibaca <strong>yì</strong> (nada 4).
              </p>
            </div>
            <div className="p-2.5 rounded-xl bg-white/80 dark:bg-[#151E32]/80 border border-amber-200/60 dark:border-amber-800/40">
              <p className="font-bold text-amber-900 dark:text-amber-300 mb-0.5">
                Cara Tercepat Menghafal Klasifier:
              </p>
              <p className="text-[11px] leading-relaxed text-zinc-700 dark:text-zinc-300">
                Jangan hafalkan terjemahan kata per kata — bayangkan <strong>bentuk visualnya</strong> (pipih = 张, panjang lentur = 条, bergagang = 把) lalu latih lewat <strong>Tebak Gambar 2 Arah</strong>.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Bar Pencarian & Filter */}
      <div className="bg-white dark:bg-[#151E32] border border-zinc-200 dark:border-[#24324E] rounded-2xl p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari klasifier atau benda (mis. kucing, celana, zhi, 条, buku)..."
              className="w-full pl-9 pr-8 py-2 rounded-xl border border-zinc-200 dark:border-[#24324E] bg-zinc-50 dark:bg-[#0B111E] text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-hidden focus:ring-2 focus:ring-[#E11D48]/30 focus:border-[#E11D48]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filter HSK */}
          <div className="flex items-center gap-1 bg-zinc-100 dark:bg-[#0B111E] p-1 rounded-xl border border-zinc-200 dark:border-[#24324E] self-start">
            {([0, 1, 2, 3, 4] as const).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setSelectedHsk(lvl)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                  selectedHsk === lvl
                    ? 'bg-white dark:bg-[#1C2742] text-zinc-900 dark:text-zinc-100 shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                {lvl === 0 ? 'Semua' : `HSK ${lvl}`}
              </button>
            ))}
          </div>
        </div>

        {/* Filter 5 Rumpun Visual */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              selectedCategory === 'all'
                ? 'bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 border-zinc-900 dark:border-zinc-100'
                : 'bg-zinc-50 dark:bg-[#0B111E] text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-[#24324E] hover:bg-zinc-100 dark:hover:bg-[#1C2742]'
            }`}
          >
            Semua Rumpun ({CLASSIFIERS.length})
          </button>
          {CLASSIFIER_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                selectedCategory === cat.id
                  ? 'bg-[#E11D48] text-white border-[#BE123C] shadow-xs'
                  : 'bg-zinc-50 dark:bg-[#0B111E] text-zinc-600 dark:text-zinc-300 border-zinc-200 dark:border-[#24324E] hover:bg-zinc-100 dark:hover:bg-[#1C2742]'
              }`}
            >
              {cat.name} <span className="opacity-75 font-serif ml-0.5">{cat.zh}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Grid Kartu Klasifier */}
      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-[#151E32] border border-zinc-200 dark:border-[#24324E] rounded-2xl p-10 text-center space-y-2">
          <p className="text-sm font-bold text-zinc-700 dark:text-zinc-200">
            Tidak ada klasifier yang cocok dengan pencarian "{query}".
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSelectedCategory('all');
              setSelectedHsk(0);
            }}
            className="text-xs font-bold text-[#E11D48] hover:underline cursor-pointer"
          >
            Reset semua filter
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filtered.map((cl) => {
            const visuals = getVisualCardsForClassifier(cl.id);
            const stat = progress.byId[cl.id];
            const status = getMasteryStatus(stat);
            const cat = categoryMap[cl.category];
            const primaryCard = visuals[0];

            return (
              <div
                key={cl.id}
                onClick={() => setActiveId(cl.id)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setActiveId(cl.id);
                  }
                }}
                className="group bg-white dark:bg-[#151E32] border border-zinc-200/90 dark:border-[#24324E] hover:border-[#E11D48]/60 dark:hover:border-rose-500/60 rounded-2xl p-4 flex flex-col justify-between gap-3 transition-all cursor-pointer shadow-2xs hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-3">
                  {/* Kiri: Hanzi + Pinyin + Tag */}
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-serif text-3xl font-black text-[#C0392B] dark:text-[#FB7185] leading-none">
                        {cl.hanzi}
                      </span>
                      <span className="font-mono text-sm font-bold text-indigo-700 dark:text-indigo-400">
                        {cl.pinyin}
                      </span>
                      <SpeakButton text={cl.hanzi} className="w-4 h-4" />
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-1.5 py-0.5 rounded-md bg-zinc-100 dark:bg-[#0B111E] border border-zinc-200 dark:border-[#24324E] text-[10px] font-bold text-zinc-600 dark:text-zinc-300">
                        HSK {cl.hsk}
                      </span>
                      <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${cat.badgeClass}`}>
                        {cl.visualTag}
                      </span>
                    </div>
                  </div>

                  {/* Kanan: Thumbnail Ilustrasi Utama */}
                  {primaryCard && (
                    <div className="w-16 h-16 rounded-xl overflow-hidden border border-amber-200/70 dark:border-[#2D3D60] bg-[#FBF7F0] shrink-0 shadow-2xs group-hover:scale-105 transition-transform">
                      <ClassifierIllustration
                        src={primaryCard.imagePath}
                        alt={primaryCard.meaningId}
                        fallback={primaryCard.fallbackGlyph}
                      />
                    </div>
                  )}
                </div>

                {/* Aturan ringkas */}
                <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed line-clamp-2">
                  {cl.coreRule}
                </p>

                {/* Contoh frasa + status */}
                <div className="pt-2.5 border-t border-zinc-100 dark:border-[#24324E]/80 flex items-center justify-between gap-2">
                  {primaryCard ? (
                    <span className="text-xs font-bold text-zinc-800 dark:text-zinc-100 truncate">
                      <span className="font-serif text-[#C0392B] dark:text-[#FB7185]">{primaryCard.fullZh}</span>
                      <span className="text-zinc-400 dark:text-zinc-500 font-normal ml-1.5">
                        {primaryCard.meaningId}
                      </span>
                    </span>
                  ) : (
                    <span className="text-xs text-zinc-400">Lihat detail</span>
                  )}

                  {status === 'mastered' ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 text-[10px] font-bold shrink-0">
                      <CheckCircle2 className="w-3 h-3" /> Kuasai
                    </span>
                  ) : status === 'learning' ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 text-[10px] font-bold shrink-0">
                      Belajar
                    </span>
                  ) : (
                    <span className="text-[10px] font-semibold text-zinc-400 dark:text-zinc-500 shrink-0 group-hover:text-[#E11D48]">
                      Buka →
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── MODAL DETAIL KLASIFIER ── */}
      {activeClassifier && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 animate-in fade-in duration-150"
          onClick={() => setActiveId(null)}
        >
          <div
            className="bg-[#FFFDF9] dark:bg-[#11192B] border border-zinc-200 dark:border-[#24324E] rounded-3xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl p-5 sm:p-7 space-y-5 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Modal */}
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4 min-w-0">
                <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 flex items-center justify-center shrink-0">
                  <span className="font-serif text-4xl sm:text-5xl font-black text-[#C0392B] dark:text-[#FB7185]">
                    {activeClassifier.hanzi}
                  </span>
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xl font-extrabold text-indigo-700 dark:text-indigo-400">
                      {activeClassifier.pinyin}
                    </span>
                    <SpeakButton text={activeClassifier.hanzi} className="w-5 h-5" />
                    <span className="px-2 py-0.5 rounded-lg bg-zinc-100 dark:bg-[#1C2742] text-zinc-700 dark:text-zinc-300 text-xs font-bold">
                      HSK {activeClassifier.hsk}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                    {activeClassifier.visualTag}
                  </p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
                    {activeClassifier.coreRule}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveId(null)}
                className="p-2 rounded-xl bg-zinc-100 dark:bg-[#1C2742] text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 cursor-pointer shrink-0"
                title="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Trik Mnemonik / Asal Radikal */}
            <div className="p-4 rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/50 flex items-start gap-3">
              <Lightbulb className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                  Trik Mengingat & Asal Aksara
                </p>
                <p className="text-xs sm:text-sm text-amber-950 dark:text-amber-100 leading-relaxed">
                  {activeClassifier.mnemonic}
                </p>
              </div>
            </div>

            {/* Galeri Benda Bergambar */}
            <div className="space-y-2.5">
              <h4 className="text-xs font-extrabold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[#E11D48]" />
                Contoh Visual & Pelafalan
              </h4>

              <div className={`grid grid-cols-1 ${activeVisuals.length > 1 ? 'sm:grid-cols-2' : ''} gap-3`}>
                {activeVisuals.map((vc) => (
                  <div
                    key={vc.id}
                    className="flex items-center gap-3.5 p-3 rounded-2xl bg-white dark:bg-[#151E32] border border-zinc-200 dark:border-[#24324E]"
                  >
                    <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden border border-amber-200/60 dark:border-[#2D3D60] bg-[#FBF7F0] shrink-0">
                      <ClassifierIllustration
                        src={vc.imagePath}
                        alt={vc.meaningId}
                        fallback={vc.fallbackGlyph}
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-serif text-xl font-black text-zinc-900 dark:text-zinc-100">
                          {vc.fullZh}
                        </span>
                        <SpeakButton text={vc.fullZh} className="w-4 h-4" />
                      </div>
                      <p className="font-mono text-xs font-semibold text-indigo-700 dark:text-indigo-400">
                        {vc.fullPinyin}
                      </p>
                      <p className="text-xs font-bold text-zinc-800 dark:text-zinc-200">
                        {vc.meaningId}
                      </p>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-snug">
                        {vc.whyId}
                      </p>
                      {onOpenVocabWord && vc.nounZh && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveId(null);
                            onOpenVocabWord(vc.nounZh);
                          }}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#E11D48] hover:underline cursor-pointer pt-0.5"
                        >
                          <ExternalLink className="w-3 h-3" /> Cek kata "{vc.nounZh}" di Kosakata
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Contoh tambahan + kalimat nyata */}
              {activeClassifier.extraExamples.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {activeClassifier.extraExamples.map((ex, i) => (
                    <div
                      key={i}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-zinc-50 dark:bg-[#151E32] border border-zinc-200 dark:border-[#24324E] text-xs"
                    >
                      <span className="font-serif font-bold text-zinc-900 dark:text-zinc-100">{ex.zh}</span>
                      <span className="font-mono text-[11px] text-indigo-600 dark:text-indigo-400">{ex.pinyin}</span>
                      <span className="text-zinc-500 dark:text-zinc-400">· {ex.meaningId}</span>
                      <SpeakButton text={ex.zh} className="w-3.5 h-3.5" />
                    </div>
                  ))}
                </div>
              )}

              {/* Kalimat contoh */}
              <div className="p-3.5 rounded-2xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200/80 dark:border-sky-800/50 flex items-start justify-between gap-3">
                <div className="space-y-0.5 min-w-0">
                  <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-700 dark:text-sky-300 flex items-center gap-1">
                    <BookOpen className="w-3 h-3" /> Contoh Kalimat
                  </p>
                  <p className="font-serif text-base font-bold text-zinc-900 dark:text-zinc-100">
                    {activeClassifier.sentence.zh}
                  </p>
                  <p className="font-mono text-xs text-indigo-700 dark:text-indigo-400">
                    {activeClassifier.sentence.pinyin}
                  </p>
                  <p className="text-xs text-zinc-600 dark:text-zinc-300 italic">
                    "{activeClassifier.sentence.meaningId}"
                  </p>
                </div>
                <SpeakButton text={activeClassifier.sentence.zh} className="w-5 h-5 mt-1" />
              </div>
            </div>

            {/* Kotak "Jangan Tertukar!" */}
            {activeContrasts.length > 0 && (
              <div className="space-y-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Jangan Tertukar! (Pasangan Jebakan)
                </h4>
                <div className="space-y-2">
                  {activeContrasts.map((pair) => {
                    const otherId = pair.classifierIds.find((id) => id !== activeClassifier.id);
                    const otherCl = otherId ? CLASSIFIER_BY_ID[otherId] : null;
                    return (
                      <div
                        key={pair.id}
                        className="p-3.5 rounded-2xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200/80 dark:border-rose-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div className="space-y-0.5">
                          <p className="text-xs font-extrabold text-rose-900 dark:text-rose-200">
                            {pair.title}
                          </p>
                          <p className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                            {pair.summary}
                          </p>
                          <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                            💡 {pair.tip}
                          </p>
                        </div>
                        {otherCl && (
                          <button
                            type="button"
                            onClick={() => setActiveId(otherCl.id)}
                            className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#1C2742] border border-rose-200 dark:border-rose-800/70 text-xs font-bold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/40 cursor-pointer shrink-0 self-start sm:self-center"
                          >
                            Bandingkan {otherCl.hanzi} ({otherCl.pinyin}) →
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Footer Aksi */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-zinc-200 dark:border-[#24324E]">
              {onOpenVocabWord ? (
                <button
                  type="button"
                  onClick={() => {
                    const h = activeClassifier.hanzi;
                    setActiveId(null);
                    onOpenVocabWord(h);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-zinc-100 dark:bg-[#1C2742] hover:bg-zinc-200 dark:hover:bg-[#253252] text-zinc-800 dark:text-zinc-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  Urutan Goresan "{activeClassifier.hanzi}"
                </button>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={() => {
                  const id = activeClassifier.id;
                  setActiveId(null);
                  onPracticeClassifier(id);
                }}
                className="px-4 py-2.5 rounded-xl bg-[#E11D48] hover:bg-[#BE123C] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer transition-transform active:scale-95"
              >
                <Play className="w-3.5 h-3.5 fill-white" />
                Latih Klasifier "{activeClassifier.hanzi}" Sekarang
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
