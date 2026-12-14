import { Component, ErrorInfo, ReactNode, lazy, Suspense } from 'react';
import { GatekeeperGuard } from '@/components/security/GatekeeperGuard';
import { ToastProvider } from '@/components/ui/Toast';
import { AlertTriangle, Database } from 'lucide-react';

// Muat seluruh aplikasi utama (SQLite, dataset course 2.2 MB, semua halaman) secara lazy
// HANYA setelah lolos GatekeeperGuard — sehingga layar Login/PIN terbuka instan & bebas lag!
const AuthenticatedApp = lazy(() => import('./AuthenticatedApp'));

function BootSplash() {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#FAF9F6] dark:bg-[#090D16] text-[#0F172A] dark:text-[#F8FAFC] gap-5 select-none font-sans p-6">
      <div
        className="chop shadow-2xl"
        style={{ width: 68, height: 68, fontSize: 38, boxShadow: '0 12px 32px rgba(225, 29, 72, 0.45)' }}
      >
        字
      </div>
      <div className="flex items-center gap-2.5 text-sm font-bold text-zinc-500 dark:text-zinc-400">
        <Database className="w-4 h-4 animate-spin text-[#E11D48]" />
        <span>Memuat Hanzi Quest…</span>
      </div>
    </div>
  );
}

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class GlobalErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught error caught by GlobalErrorBoundary:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="h-screen w-screen flex flex-col items-center justify-center bg-zinc-950 text-white p-6 text-center space-y-4 font-sans">
          <AlertTriangle className="w-8 h-8 text-rose-400" />
          <h2 className="text-xl font-bold">Terjadi Kesalahan Aplikasi</h2>
          <p className="text-xs text-zinc-400 max-w-md">
            {this.state.error?.message || 'Aplikasi mengalami kesalahan sistem yang tidak terduga.'}
          </p>
          <p className="text-xs text-zinc-500 max-w-md">Muat ulang aplikasi untuk kembali ke keadaan normal.</p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs cursor-pointer"
          >
            Muat Ulang Aplikasi
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

export default function App() {
  return (
    <GlobalErrorBoundary>
      <ToastProvider>
        <GatekeeperGuard>
          <Suspense fallback={<BootSplash />}>
            <AuthenticatedApp />
          </Suspense>
        </GatekeeperGuard>
      </ToastProvider>
    </GlobalErrorBoundary>
  );
}
