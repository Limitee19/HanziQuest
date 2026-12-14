import { useState, useEffect, lazy, Suspense } from 'react';
import type { NavTab } from '@/types';
import { DbProvider, useDb } from '@/context/DbContext';
import { MainLayout } from '@/components/layout/MainLayout';
import { PWAInstallPrompt } from '@/components/pwa/PWAInstallPrompt';
import { AppLockScreenModal } from '@/components/security/AppLockScreenModal';
import { Database } from 'lucide-react';

// Lazy-load halaman berat agar initial bundle tetap ringan & cepat
const DashboardPage = lazy(() =>
  import('@/features/dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const AiAssistantPage = lazy(() =>
  import('@/features/ai/AiAssistantPage').then((m) => ({ default: m.AiAssistantPage }))
);
const ChineseLearningPage = lazy(() =>
  import('@/features/chinese/ChineseLearningPage').then((m) => ({ default: m.ChineseLearningPage }))
);
const SettingsPage = lazy(() =>
  import('@/features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const DrillPage = lazy(() =>
  import('@/features/quest/DrillPage').then((m) => ({ default: m.DrillPage }))
);
const LeechPage = lazy(() =>
  import('@/features/quest/LeechPage').then((m) => ({ default: m.LeechPage }))
);
const GardenPage = lazy(() =>
  import('@/features/quest/GardenPage').then((m) => ({ default: m.GardenPage }))
);
const SessionPage = lazy(() =>
  import('@/features/course/SessionPage').then((m) => ({ default: m.SessionPage }))
);
const VocabularyVaultPage = lazy(() =>
  import('@/features/vocab/VocabularyVaultPage').then((m) => ({ default: m.VocabularyVaultPage }))
);

function PageFallback() {
  return (
    <div className="flex items-center justify-center py-20 text-xs font-bold text-zinc-500 dark:text-zinc-400 gap-2">
      <Database className="w-4 h-4 animate-spin text-[#E11D48]" />
      <span>Memuat halaman…</span>
    </div>
  );
}

function AppContent() {
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [sessionLevel, setSessionLevel] = useState<number>(1);
  const [drillLevel, setDrillLevel] = useState<number>(1);
  const [vocabTarget, setVocabTarget] = useState<{
    query?: string;
    wordId?: string;
    hanzi?: string;
    nonce?: number;
  } | null>(null);
  const { isInitialized } = useDb();

  // Muat manifest aset Mandarin & sinkron cloud di waktu senggang (setelah frame pertama tampil)
  useEffect(() => {
    if (!isInitialized) return;
    const timer = window.setTimeout(() => {
      import('@/services/chinese/hanziAssets')
        .then((m) => m.ensureHanziAssets())
        .catch(() => {});
      import('@/services/chinese/questService')
        .then((m) => m.syncStudentQuestProgress())
        .catch(() => {});
      import('@/services/chinese/program/programService')
        .then((m) => m.syncProgramFromCloud())
        .catch(() => {});
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [isInitialized]);

  if (!isInitialized) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#FAF9F6] dark:bg-[#090D16] text-[#0F172A] dark:text-[#F8FAFC] gap-5 select-none font-sans p-6">
        <div
          className="chop shadow-2xl transition-transform hover:scale-105"
          style={{ width: 68, height: 68, fontSize: 38, boxShadow: '0 12px 32px rgba(225, 29, 72, 0.45)' }}
        >
          字
        </div>
        <div className="flex items-center gap-2.5 text-sm font-bold text-zinc-500 dark:text-zinc-400">
          <Database className="w-4 h-4 animate-spin text-[#E11D48]" />
          <span>Menyiapkan petualangan aksara…</span>
        </div>
      </div>
    );
  }

  const handleStartSession = (lvl = 1) => {
    setSessionLevel(lvl);
    setActiveTab('session');
  };

  const handleStartDrill = (lvl = 1) => {
    setDrillLevel(lvl);
    setActiveTab('drill');
  };

  const handleOpenVocabWord = (hanzi: string) => {
    setVocabTarget({ query: hanzi, hanzi, nonce: Date.now() });
    setActiveTab('vocab');
  };

  const renderActivePage = () => {
    switch (activeTab) {
      case 'dashboard':
        return (
          <DashboardPage
            onNavigate={setActiveTab}
            onStartSession={handleStartSession}
            onStartDrill={handleStartDrill}
          />
        );
      case 'drill':
        return (
          <DrillPage
            key={`drill-lvl-${drillLevel}`}
            initialLevel={drillLevel}
            onBackToMap={() => setActiveTab('dashboard')}
          />
        );
      case 'leech':
        return (
          <LeechPage
            onBackToMap={() => setActiveTab('dashboard')}
            onStartSession={handleStartSession}
          />
        );
      case 'garden':
        return (
          <GardenPage
            onBackToMap={() => setActiveTab('dashboard')}
            onStartSession={handleStartSession}
          />
        );
      case 'vocab':
        return (
          <VocabularyVaultPage
            initialQuery={vocabTarget?.query}
            initialWordId={vocabTarget?.wordId}
            initialHanzi={vocabTarget?.hanzi}
            openNonce={vocabTarget?.nonce}
          />
        );
      case 'session':
        return (
          <SessionPage
            key={`session-lvl-${sessionLevel}`}
            initialLevel={sessionLevel}
            onBackToMap={() => setActiveTab('dashboard')}
          />
        );
      case 'chinese_learning':
        return <ChineseLearningPage onOpenVocabWord={handleOpenVocabWord} />;
      case 'ai_assistant':
        return <AiAssistantPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <DashboardPage onNavigate={setActiveTab} />;
    }
  };

  const handleNavigateTarget = (tab: NavTab, entityId?: string) => {
    if (tab === 'vocab' && entityId) {
      setVocabTarget({ wordId: entityId });
    } else {
      setVocabTarget(null);
    }
    setActiveTab(tab);
  };

  return (
    <>
      <MainLayout
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onNavigateTarget={handleNavigateTarget}
      >
        <Suspense fallback={<PageFallback />}>{renderActivePage()}</Suspense>
      </MainLayout>

      <PWAInstallPrompt />
      <AppLockScreenModal />
    </>
  );
}

export default function AuthenticatedApp() {
  return (
    <DbProvider>
      <AppContent />
    </DbProvider>
  );
}
