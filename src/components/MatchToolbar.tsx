import { Bell, BellOff, ChevronLeft, ChevronRight, Moon, Search, Sun, X } from 'lucide-react';
import { getDateStrip, shiftDateIso } from '../lib/dateUtils';
import type { NotificationPermissionState } from '../lib/notifications';
import type { MatchFilter } from '../types/football';

interface MatchToolbarProps {
  selectedDate: string;
  todayIso: string;
  onChangeDate: (dateIso: string) => void;
  filter: MatchFilter;
  onChangeFilter: (filter: MatchFilter) => void;
  searchQuery: string;
  onChangeSearch: (value: string) => void;
  onSubmitSearch?: (value: string) => void;
  isSearching?: boolean;
  autoRefresh: boolean;
  onToggleAutoRefresh: () => void;
  notificationsEnabled: boolean;
  notificationPermission: NotificationPermissionState;
  onToggleNotifications: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  counts: {
    all: number;
    live: number;
    upcoming: number;
    ft: number;
  };
  showDateStrip: boolean;
}

export function MatchToolbar({
  selectedDate,
  todayIso,
  onChangeDate,
  filter,
  onChangeFilter,
  searchQuery,
  onChangeSearch,
  onSubmitSearch,
  isSearching = false,
  autoRefresh,
  onToggleAutoRefresh,
  notificationsEnabled,
  notificationPermission,
  onToggleNotifications,
  isDark,
  onToggleTheme,
  counts,
  showDateStrip,
}: MatchToolbarProps) {
  const days = getDateStrip(selectedDate, todayIso);

  const filterButtons: Array<{ id: MatchFilter; label: string; count: number }> = [
    { id: 'all', label: 'Tümü', count: counts.all },
    { id: 'live', label: 'Canlı', count: counts.live },
    { id: 'upcoming', label: 'Yaklaşan', count: counts.upcoming },
    { id: 'ft', label: 'Biten', count: counts.ft },
  ];

  return (
    <section
      aria-label="Maç filtreleri ve tarih seçimi"
      className="border-b border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#11161b]"
    >
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6">
        {showDateStrip && (
          <div className="py-3 flex items-center justify-between gap-2 border-b border-neutral-100 dark:border-neutral-800/80">
            <button
              type="button"
              onClick={() => onChangeDate(shiftDateIso(selectedDate, -1))}
              aria-label="Önceki gün"
              className="w-10 h-10 inline-flex items-center justify-center rounded-md text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#137a4b]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
              {days.map((day) => {
                const isSelected = day.iso === selectedDate;
                return (
                  <button
                    key={day.iso}
                    type="button"
                    onClick={() => onChangeDate(day.iso)}
                    className={`min-w-[68px] px-3 py-1.5 rounded-md text-center transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#137a4b] ${
                      isSelected
                        ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                        : 'text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                    }`}
                  >
                    <span className="block text-[11px] font-medium capitalize leading-tight">
                      {day.topLabel}
                    </span>
                    <span
                      className={`block font-mono tabular-nums text-[12px] mt-0.5 ${
                        isSelected
                          ? 'text-neutral-200 dark:text-neutral-700'
                          : 'text-neutral-500 dark:text-neutral-400'
                      }`}
                    >
                      {day.bottomLabel}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {selectedDate !== todayIso && (
                <button
                  type="button"
                  onClick={() => onChangeDate(todayIso)}
                  className="hidden sm:inline-flex px-3 py-2 text-xs font-medium text-[#137a4b] dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  Bugüne dön
                </button>
              )}
              <button
                type="button"
                onClick={() => onChangeDate(shiftDateIso(selectedDate, 1))}
                aria-label="Sonraki gün"
                className="w-10 h-10 inline-flex items-center justify-center rounded-md text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#137a4b]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div className="py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="grid grid-cols-4 sm:flex sm:items-center gap-1 p-1 bg-neutral-100 dark:bg-neutral-900 rounded-md w-full sm:w-fit">
            {filterButtons.map((btn) => {
              const isActive = filter === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => onChangeFilter(btn.id)}
                  className={`px-2 sm:px-3 py-1.5 text-xs sm:text-sm font-medium rounded-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#137a4b] ${
                    isActive
                      ? btn.id === 'live'
                        ? 'bg-[#d92b3a] text-white shadow-xs'
                        : 'bg-white dark:bg-neutral-800 text-neutral-950 dark:text-white shadow-xs'
                      : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-950 dark:hover:text-white'
                  }`}
                >
                  <span>{btn.label}</span>
                  <span
                    className={`font-mono tabular-nums text-[11px] ${
                      isActive
                        ? btn.id === 'live'
                          ? 'text-white/90'
                          : 'text-neutral-500 dark:text-neutral-400'
                        : 'text-neutral-400 dark:text-neutral-500'
                    }`}
                  >
                    {btn.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 flex-wrap lg:flex-nowrap">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSubmitSearch?.(searchQuery);
              }}
              className="relative flex items-center w-full basis-full sm:basis-auto sm:w-80 sm:flex-none min-w-0 gap-1.5"
              role="search"
            >
              <div className="relative flex-1 min-w-0">
                <Search
                  className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onChangeSearch(e.target.value)}
                  placeholder="Takım veya lig ara"
                  aria-label="Takım veya lig ara"
                  enterKeyHint="search"
                  className="w-full h-10 pl-9 pr-8 text-sm rounded-md border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#137a4b] focus:border-transparent"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => onChangeSearch('')}
                    aria-label="Aramayı temizle"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <button
                type="submit"
                disabled={isSearching || searchQuery.trim().length < 2}
                className="h-10 px-3.5 text-xs font-semibold rounded-md bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 hover:bg-neutral-800 dark:hover:bg-neutral-200 disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#137a4b]"
              >
                {isSearching ? 'Aranıyor…' : 'Ara'}
              </button>
            </form>

            <button
              type="button"
              onClick={onToggleAutoRefresh}
              aria-pressed={autoRefresh}
              className={`h-10 px-3 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#137a4b] ${
                autoRefresh
                  ? 'border-[#137a4b]/40 bg-[#e6f2ec] text-[#137a4b] dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                  : 'border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              Oto yenile: {autoRefresh ? 'Açık (5s)' : 'Kapalı'}
            </button>

            <button
              type="button"
              onClick={onToggleNotifications}
              aria-pressed={notificationsEnabled}
              title={
                notificationPermission === 'denied'
                  ? 'Tarayıcı bildirim izni engelli; uygulama içi uyarılar aktif edilebilir'
                  : 'Favori maçlar için gol ve maç başlangıcı bildirimleri'
              }
              className={`h-10 px-3 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#137a4b] ${
                notificationsEnabled
                  ? 'border-[#137a4b]/40 bg-[#e6f2ec] text-[#137a4b] dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                  : 'border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              {notificationsEnabled ? (
                <Bell className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <BellOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>{notificationsEnabled ? 'Bildirim: Açık' : 'Bildirimler'}</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Açık temaya geç' : 'Koyu temaya geç'}
              className="w-10 h-10 inline-flex items-center justify-center rounded-md border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#137a4b]"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
