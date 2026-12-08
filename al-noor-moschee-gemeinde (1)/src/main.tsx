import React from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

try {
  registerSW({ immediate: true });
} catch {
  // Service Worker optional
}

interface ErrorBoundaryState {
  errorMessage: string | null;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { errorMessage: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { errorMessage: error?.message || 'Unbekannter Darstellungsfehler' };
  }

  handleResetAndReload = () => {
    try {
      localStorage.removeItem('izk_kassel_bootstrap_cache_v1');
    } catch {
      // ignore
    }
    window.location.reload();
  };

  render() {
    if (this.state.errorMessage) {
      return (
        <div className="min-h-screen bg-[#FAF7F2] text-[#1E2421] flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl border border-[#E4DDD0] bg-white p-6 shadow-sm text-center space-y-4">
            <h1 className="font-display text-2xl font-semibold text-[#0F5C46]">
              IZK Kassel · Al-Huda-Moschee
            </h1>
            <p className="text-sm text-[#4F5B55] leading-relaxed">
              Die Ansicht konnte gerade nicht geladen werden. Bitte einmal neu laden — dabei wird ein
              eventuell veralteter Zwischenspeicher automatisch bereinigt.
            </p>
            <p className="rounded-xl bg-[#FAF7F2] border border-[#E4DDD0] px-3 py-2 text-xs text-[#4F5B55] break-words">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={this.handleResetAndReload}
              className="w-full min-h-[44px] rounded-xl bg-[#0F5C46] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0A4232]"
            >
              Cache leeren &amp; neu laden
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  );
}
