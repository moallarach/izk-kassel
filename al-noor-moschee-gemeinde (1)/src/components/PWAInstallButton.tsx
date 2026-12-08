import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#0F5C46] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0A4232] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5C46] whitespace-nowrap shrink-0"
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        <span>App installieren</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#0F5C46]/25 bg-[#E8F3EE] px-3.5 py-2 text-sm font-semibold text-[#0F5C46] transition-colors hover:bg-[#D7EBE2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5C46] whitespace-nowrap shrink-0"
        >
          <Share className="h-4 w-4" aria-hidden="true" />
          <span>Zum Home-Bildschirm</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#1E2421]/50 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-pwa-title"
          >
            <div className="w-full max-w-md rounded-3xl bg-[#FAF7F2] border border-[#E4DDD0] p-6 shadow-xl">
              <div className="flex items-start justify-between gap-4">
                <h3 id="ios-pwa-title" className="font-display text-xl font-semibold text-[#1E2421]">
                  Als App auf dem iPhone speichern
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#4F5B55] hover:bg-[#EDE6DA]"
                  aria-label="Schließen"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ol className="mt-4 space-y-3 text-base text-[#1E2421]">
                <li className="flex gap-3">
                  <span className="font-mono-nums font-semibold text-[#0F5C46]">1.</span>
                  <span>
                    Tippe unten in Safari auf das <strong>Teilen-Symbol</strong> (Quadrat mit Pfeil nach oben).
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono-nums font-semibold text-[#0F5C46]">2.</span>
                  <span>
                    Scrolle etwas nach unten und wähle <strong>Zum Home-Bildschirm</strong>.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="font-mono-nums font-semibold text-[#0F5C46]">3.</span>
                  <span>
                    Bestätige oben rechts mit <strong>Hinzufügen</strong> — fertig, 100 % kostenlos und ohne App-Store.
                  </span>
                </li>
              </ol>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-6 w-full min-h-[44px] rounded-xl bg-[#0F5C46] px-4 py-2.5 text-base font-semibold text-white hover:bg-[#0A4232]"
              >
                Verstanden
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
