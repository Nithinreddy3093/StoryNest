import React from 'react';
import { RefreshCw, BookOpen } from 'lucide-react';

const RELOAD_FLAG_KEY = 'storynest_chunk_reload_at';

function isChunkLoadError(error: Error | null): boolean {
  if (!error) return false;
  const msg = `${error.name} ${error.message}`.toLowerCase();
  return (
    msg.includes('loading chunk') ||
    msg.includes('failed to fetch dynamically imported module') ||
    msg.includes('importing a module script failed') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('unexpected token \'<\'')
  );
}

function trySingleReload(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_FLAG_KEY) || '0');
    if (Date.now() - last < 15_000) {
      return false;
    }
    sessionStorage.setItem(RELOAD_FLAG_KEY, String(Date.now()));
    window.location.reload();
    return true;
  } catch {
    return false;
  }
}

export function registerVitePreloadErrorHandler() {
  if (typeof window === 'undefined') return;
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    trySingleReload();
  });
}

interface ErrorBoundaryState {
  hasError: boolean;
  isUpdating: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, ErrorBoundaryState> {
  declare props: { children: React.ReactNode };
  declare setState: (state: Partial<ErrorBoundaryState>) => void;
  state: ErrorBoundaryState = {
    hasError: false,
    isUpdating: false,
    errorMessage: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    if (isChunkLoadError(error)) {
      return {
        hasError: true,
        isUpdating: true,
        errorMessage: error.message || '',
      };
    }
    return {
      hasError: true,
      isUpdating: false,
      errorMessage: error.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    if (isChunkLoadError(error)) {
      const reloaded = trySingleReload();
      if (!reloaded) {
        this.setState({ isUpdating: false });
      }
      return;
    }
    console.error('StoryNest ErrorBoundary caught:', error);
  }

  handleManualReload = () => {
    try {
      sessionStorage.removeItem(RELOAD_FLAG_KEY);
    } catch {
      // ignore
    }
    window.location.reload();
  };

  handleGoHome = () => {
    window.history.pushState(null, '', '/');
    window.dispatchEvent(new PopStateEvent('popstate'));
    this.setState({ hasError: false, isUpdating: false, errorMessage: '' });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    if (this.state.isUpdating) {
      return (
        <div className="min-h-screen bg-[#070b14] text-slate-100 flex flex-col items-center justify-center px-6 text-center">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center mb-5">
            <RefreshCw className="w-5 h-5 text-amber-400 animate-spin" />
          </div>
          <h1 className="font-serif-heading text-2xl font-semibold text-white mb-2">
            Updating StoryNest…
          </h1>
          <p className="text-sm text-slate-400 max-w-sm">
            A newer version of StoryNest is ready. Refreshing your reading room automatically.
          </p>
        </div>
      );
    }

    return (
      <div className="min-h-screen bg-[#070b14] text-slate-100 flex flex-col items-center justify-center px-6 text-center">
        <div className="max-w-md w-full rounded-2xl bg-[#0c1322] border border-slate-800 p-8 shadow-2xl">
          <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center mx-auto mb-5">
            <BookOpen className="w-6 h-6 text-amber-400" />
          </div>
          <h1 className="font-serif-heading text-2xl font-semibold text-white mb-2">
            Something interrupted this page
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed mb-6">
            Your stories and reading progress are safe. Try refreshing the page or returning to the home shelf.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              onClick={this.handleManualReload}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh StoryNest
            </button>
            <button
              onClick={this.handleGoHome}
              className="w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm transition-colors cursor-pointer"
            >
              Go to Home
            </button>
          </div>
        </div>
      </div>
    );
  }
}
