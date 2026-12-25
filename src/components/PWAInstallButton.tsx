import { Download, Share, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium text-[#137a4b] dark:text-emerald-400 bg-[#e6f2ec] dark:bg-emerald-950/50 border border-[#137a4b]/25 dark:border-emerald-700/40 rounded-md hover:bg-[#d7ebe1] dark:hover:bg-emerald-900/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#137a4b]"
        aria-label="Uygulamayı ana ekrana yükle"
      >
        <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="hidden sm:inline">Uygulamayı Yükle</span>
        <span className="sm:hidden">Yükle</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 text-xs font-medium text-[#137a4b] dark:text-emerald-400 bg-[#e6f2ec] dark:bg-emerald-950/50 border border-[#137a4b]/25 dark:border-emerald-700/40 rounded-md hover:bg-[#d7ebe1] dark:hover:bg-emerald-900/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#137a4b]"
          aria-label="iOS ana ekrana ekleme rehberi"
        >
          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Yükle</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
            role="dialog"
            aria-modal="true"
            aria-label="iOS ana ekrana ekleme rehberi"
            onClick={() => setShowIOSGuide(false)}
          >
            <div
              className="w-full max-w-sm rounded-xl bg-white dark:bg-[#11161b] border border-neutral-200 dark:border-neutral-800 p-5 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-base font-bold text-neutral-950 dark:text-white">
                    Ana Ekrana Ekle
                  </h3>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                    Skorburda&apos;yı uygulama gibi kullanmak için:
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Kapat"
                  className="p-1.5 rounded-md text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <ol className="space-y-3 text-sm text-neutral-700 dark:text-neutral-300">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#e6f2ec] dark:bg-emerald-950/60 text-[#137a4b] dark:text-emerald-400 text-xs font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    Safari araç çubuğundaki{' '}
                    <span className="inline-flex items-center gap-1 font-semibold text-neutral-950 dark:text-white">
                      <Share className="w-3.5 h-3.5 inline" aria-hidden="true" />
                      Paylaş
                    </span>{' '}
                    düğmesine dokunun.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#e6f2ec] dark:bg-emerald-950/60 text-[#137a4b] dark:text-emerald-400 text-xs font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    Aşağı kaydırıp{' '}
                    <strong className="text-neutral-950 dark:text-white">
                      Ana Ekrana Ekle
                    </strong>{' '}
                    seçeneğini belirleyin.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[#e6f2ec] dark:bg-emerald-950/60 text-[#137a4b] dark:text-emerald-400 text-xs font-bold inline-flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <span>
                    Sağ üstteki <strong className="text-neutral-950 dark:text-white">Ekle</strong>{' '}
                    düğmesine basarak tamamlayın.
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2.5 rounded-md bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 text-sm font-medium hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors cursor-pointer"
              >
                Tamam
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}
