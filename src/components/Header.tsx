import { RefreshCw } from 'lucide-react';
import type { NavTab } from '../types/football';

interface HeaderProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  onRefresh: () => void;
  isRefreshing: boolean;
}

const NAV_ITEMS: Array<{ id: NavTab; label: string }> = [
  { id: 'scores', label: 'Skorlar' },
  { id: 'live', label: 'Canlı' },
  { id: 'leagues', label: 'Ligler' },
  { id: 'favorites', label: 'Favoriler' },
];

export function Header({
  activeTab,
  onSelectTab,
  onRefresh,
  isRefreshing,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0b0f12]/95 backdrop-blur-sm border-b border-neutral-200 dark:border-neutral-800">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-8">
        <a
          href="#skorlar"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('scores');
          }}
          className="inline-flex items-center gap-2 font-display text-xl font-bold tracking-tight text-neutral-950 dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#137a4b] rounded-sm"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0 text-[#137a4b] dark:text-emerald-400"
          >
            <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="1.75" fill="currentColor" fillOpacity="0.1" />
            <polygon
              points="12,7.3 15.9,10.1 14.4,14.7 9.6,14.7 8.1,10.1"
              fill="currentColor"
            />
            <path
              d="M12 7.3V2.2M15.9 10.1l4.8-1.6M14.4 14.7l3 4.1M9.6 14.7l-3 4.1M8.1 10.1L3.3 8.5"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </svg>
          <span>Skorburda</span>
        </a>

        <nav
          aria-label="Ana gezinme"
          className="flex items-center gap-4 sm:gap-7 overflow-x-auto no-scrollbar"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`relative py-4 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#137a4b] rounded-sm ${
                  isActive
                    ? 'text-neutral-950 dark:text-white'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                }`}
                aria-current={isActive ? 'page' : undefined}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className={`absolute left-0 right-0 bottom-0 h-0.5 ${
                      item.id === 'live' ? 'bg-[#d92b3a]' : 'bg-[#137a4b]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </nav>

        <div className="shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium text-white bg-neutral-900 dark:bg-white dark:text-neutral-950 rounded-md hover:bg-neutral-800 dark:hover:bg-neutral-200 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#137a4b]"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Yenile</span>
          </button>
        </div>
      </div>
    </header>
  );
}
