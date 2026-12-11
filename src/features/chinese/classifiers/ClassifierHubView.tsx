import { useEffect, useState, useMemo } from 'react';
import { BookOpen, Gamepad2, CheckCircle2, AlertCircle } from 'lucide-react';
import { CLASSIFIERS } from '@/services/chinese/classifiers/classifierData';
import {
  ClassifierProgressSnapshot,
  loadClassifierProgress,
  getMasteryStatus,
  getWeakClassifierIds,
} from '@/services/chinese/classifiers/classifierProgress';
import { ClassifierGuideView } from './ClassifierGuideView';
import { ClassifierQuizView } from './ClassifierQuizView';

interface ClassifierHubViewProps {
  onOpenVocabWord?: (hanzi: string) => void;
}

export function ClassifierHubView({ onOpenVocabWord }: ClassifierHubViewProps) {
  const [subTab, setSubTab] = useState<'guide' | 'quiz'>('guide');
  const [focusClassifierId, setFocusClassifierId] = useState<string | null>(null);
  const [progress, setProgress] = useState<ClassifierProgressSnapshot>({
    byId: {},
    modeBest: {
      image_to_cl: { bestScore: 0, bestPct: 0, bestStreak: 0, sessions: 0 },
      cl_to_image: { bestScore: 0, bestPct: 0, bestStreak: 0, sessions: 0 },
      duel_traps: { bestScore: 0, bestPct: 0, bestStreak: 0, sessions: 0 },
    },
    history: [],
  });

  useEffect(() => {
    let alive = true;
    loadClassifierProgress().then((snap) => {
      if (alive) setProgress(snap);
    });
    return () => {
      alive = false;
    };
  }, []);

  const masteryStats = useMemo(() => {
    let mastered = 0;
    let learning = 0;
    for (const cl of CLASSIFIERS) {
      const st = getMasteryStatus(progress.byId[cl.id]);
      if (st === 'mastered') mastered++;
      else if (st === 'learning') learning++;
    }
    return {
      mastered,
      learning,
      total: CLASSIFIERS.length,
      pct: Math.round((mastered / CLASSIFIERS.length) * 100),
    };
  }, [progress]);

  const weakIds = useMemo(() => getWeakClassifierIds(progress), [progress]);

  const handlePracticeSingle = (classifierId: string) => {
    setFocusClassifierId(classifierId);
    setSubTab('quiz');
  };

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Header & Ringkasan Progres Penguasaan */}
      <div className="bg-white dark:bg-[#151E32] border border-zinc-200 dark:border-[#24324E] rounded-3xl p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-2xs">
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="px-2.5 py-0.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900/60 font-serif text-sm font-black text-[#C0392B] dark:text-[#FB7185]">
              量词
            </span>
            <h2 className="font-serif text-xl sm:text-2xl font-black text-zinc-900 dark:text-zinc-100 tracking-tight">
              Klasifier & Kata Bantu Bilangan
            </h2>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 max-w-2xl leading-relaxed">
            Kuasai {CLASSIFIERS.length} klasifier inti HSK 1–4 berdasarkan <strong>bentuk visual benda</strong>, lengkap dengan ilustrasi tebak gambar 2 arah dan duel pasangan jebakan.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
          {/* Mastery Pill */}
          <div className="px-3.5 py-2.5 rounded-2xl bg-zinc-50 dark:bg-[#0B111E] border border-zinc-200 dark:border-[#24324E] min-w-[180px] space-y-1.5">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-zinc-600 dark:text-zinc-400 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> Dikuasai
              </span>
              <span className="text-zinc-900 dark:text-zinc-100">
                {masteryStats.mastered} / {masteryStats.total}
              </span>
            </div>
            <div className="h-2 rounded-full bg-zinc-200 dark:bg-zinc-800 overflow-hidden">
              <div
                className="h-full bg-linear-to-r from-emerald-500 to-teal-500 rounded-full transition-all duration-300"
                style={{ width: `${masteryStats.pct}%` }}
              />
            </div>
          </div>

          {/* Switcher Materi vs Latihan */}
          <div className="bg-zinc-100 dark:bg-[#0B111E] p-1 rounded-2xl border border-zinc-200 dark:border-[#24324E] grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => setSubTab('guide')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                subTab === 'guide'
                  ? 'bg-white dark:bg-[#1C2742] text-zinc-900 dark:text-zinc-100 shadow-xs'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Materi Visual
            </button>
            <button
              type="button"
              onClick={() => setSubTab('quiz')}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                subTab === 'quiz'
                  ? 'bg-[#E11D48] text-white shadow-xs'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              Latihan Gambar
            </button>
          </div>
        </div>
      </div>

      {/* Info Singkat jika ada klasifier yang masih lemah */}
      {weakIds.length > 0 && subTab === 'guide' && (
        <div className="px-4 py-2.5 rounded-2xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200/80 dark:border-rose-900/50 flex items-center justify-between gap-3 flex-wrap text-xs">
          <span className="text-rose-800 dark:text-rose-200 font-semibold flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
            Ada <strong>{weakIds.length} klasifier</strong> yang masih sering tertukar di latihanmu.
          </span>
          <button
            type="button"
            onClick={() => setSubTab('quiz')}
            className="font-extrabold text-[#E11D48] dark:text-rose-300 hover:underline cursor-pointer"
          >
            Latih Sekarang →
          </button>
        </div>
      )}

      {/* Konten Sub-tab */}
      {subTab === 'guide' ? (
        <ClassifierGuideView
          progress={progress}
          onPracticeClassifier={handlePracticeSingle}
          onOpenVocabWord={onOpenVocabWord}
        />
      ) : (
        <ClassifierQuizView
          progress={progress}
          onProgressChange={setProgress}
          initialFocusClassifierId={focusClassifierId}
          onClearInitialFocus={() => setFocusClassifierId(null)}
        />
      )}
    </div>
  );
}
