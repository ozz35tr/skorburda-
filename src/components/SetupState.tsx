import { ExternalLink, RefreshCw } from 'lucide-react';
import { useState } from 'react';

interface SetupStateProps {
  onRetry: () => void;
  isChecking: boolean;
  errorMessage?: string | null;
}

const STADIUM_IMAGE = '/src/assets/images/stadium_night_pitch_1797853324831.jpg';

export function SetupState({ onRetry, isChecking, errorMessage }: SetupStateProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      <div className="relative rounded-lg overflow-hidden bg-neutral-900 min-h-[340px] flex items-end border border-neutral-200 dark:border-neutral-800">
        {!imgFailed ? (
          <img
            src={STADIUM_IMAGE}
            alt="Gece aydınlatması altında modern futbol stadyumu"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-neutral-900 via-[#0f2419] to-neutral-950"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/65 to-black/35"
        />

        <div className="relative z-10 p-6 sm:p-10 max-w-2xl text-white">
          <p className="text-xs font-medium text-emerald-300 tracking-wide mb-2">
            live-football-api.com bağlantısı bekleniyor
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold leading-tight text-balance">
            Canlı maç verileri için sunucu anahtarı gerekli
          </h1>
          <p className="mt-3 text-sm sm:text-base text-neutral-200 leading-relaxed max-w-[60ch]">
            {errorMessage ||
              'Skorburda gerçek ve anlık maç skorlarını doğrudan live-football-api.com üzerinden çeker. Güvenliğiniz için API anahtarı tarayıcıda değil, yalnızca sunucu ortamında (LIVE_FOOTBALL_API_KEY) saklanır.'}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onRetry}
              disabled={isChecking}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-white text-neutral-950 rounded-md hover:bg-neutral-200 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw
                className={`w-4 h-4 ${isChecking ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Bağlantıyı Kontrol Et</span>
            </button>

            <a
              href="https://www.live-football-api.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white border border-white/35 rounded-md hover:bg-white/10 transition-colors whitespace-nowrap"
            >
              <span>live-football-api.com</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:gap-8 pt-2 border-t border-neutral-200 dark:border-neutral-800">
        <div>
          <h2 className="font-display text-base font-semibold text-neutral-950 dark:text-white">
            01. Anahtarı tanımlayın
          </h2>
          <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
            live-football-api.com hesabınızdan aldığınız API anahtarını sunucu ortam
            değişkenlerine <span className="font-mono text-xs text-neutral-900 dark:text-neutral-200">LIVE_FOOTBALL_API_KEY</span>{' '}
            adıyla ekleyin.
          </p>
        </div>

        <div>
          <h2 className="font-display text-base font-semibold text-neutral-950 dark:text-white">
            02. Otomatik önbellek
          </h2>
          <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
            Canlı maçlar 15 saniye, puan durumları 5 dakika ve lig listesi 1 saat
            sunucuda önbelleklenerek API krediniz verimli kullanılır.
          </p>
        </div>

        <div>
          <h2 className="font-display text-base font-semibold text-neutral-950 dark:text-white">
            03. Tam maç merkezi
          </h2>
          <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400 leading-relaxed">
            Bağlantı kurulduğunda Süper Lig dahil 1.400’den fazla ligin canlı
            skorları, olay akışı, istatistikleri, kadroları ve H2H geçmişi açılır.
          </p>
        </div>
      </div>
    </div>
  );
}
