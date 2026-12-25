export function Footer() {
  return (
    <footer className="mt-12 border-t border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#0b0f12] pb-[env(safe-area-inset-bottom)]">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400">
        <p>© {new Date().getFullYear()} Skorburda · Canlı futbol skorları ve puan durumları</p>
        <p>
          Anlık açık veri akışı + opsiyonel{' '}
          <a
            href="https://www.live-football-api.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-neutral-700 dark:text-neutral-200 underline underline-offset-2 hover:text-[#137a4b] dark:hover:text-emerald-400"
          >
            live-football-api.com
          </a>{' '}
          · Tüm saatler Türkiye (TSİ)
        </p>
      </div>
    </footer>
  );
}
