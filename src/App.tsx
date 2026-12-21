import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { LeaguesView } from './components/LeaguesView';
import { MatchDetailPanel } from './components/MatchDetailPanel';
import { MatchRow } from './components/MatchRow';
import { MatchToolbar } from './components/MatchToolbar';
import { SetupState } from './components/SetupState';
import { TeamLogo } from './components/TeamLogo';
import { ApiRequestError, fetchApiStatus, fetchMatches } from './lib/api';
import { formatClockTr, formatLongDateTr, getTodayIso } from './lib/dateUtils';
import type { MatchFilter, MatchSummary, NavTab } from './types/football';

const FAVORITES_KEY = 'skorburda_favorites_v1';
const THEME_KEY = 'skorburda_theme_v1';
const AUTO_REFRESH_MS = 30_000;

const LEAGUE_PRIORITY = [
  'süper lig',
  'super lig',
  '1. lig',
  'türkiye kupası',
  'champions league',
  'europa league',
  'conference league',
  'premier league',
  'la liga',
  'serie a',
  'bundesliga',
  'ligue 1',
];

function leaguePriorityScore(name: string, country?: string): number {
  const combined = `${country || ''} ${name}`.toLowerCase();
  const idx = LEAGUE_PRIORITY.findIndex((kw) => combined.includes(kw));
  return idx === -1 ? 999 : idx;
}

function loadFavorites(): string[] {
  try {
    const raw = localStorage.getItem(FAVORITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export default function App() {
  const todayIso = useMemo(() => getTodayIso('Europe/Istanbul'), []);
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
    } catch {
      // ignore storage errors
    }
    return false;
  });

  const [apiConfigured, setApiConfigured] = useState<boolean | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  const [activeTab, setActiveTab] = useState<NavTab>('scores');
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [filter, setFilter] = useState<MatchFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);

  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [loadingMatches, setLoadingMatches] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [lastFetchedAt, setLastFetchedAt] = useState<string | null>(null);

  const [favorites, setFavorites] = useState<string[]>(loadFavorites);
  const [selectedMatch, setSelectedMatch] = useState<MatchSummary | null>(null);

  const activeRequestRef = useRef<AbortController | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', isDark ? '#0b0f12' : '#ffffff');
    }
    try {
      localStorage.setItem(THEME_KEY, isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  useEffect(() => {
    try {
      localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
    } catch {
      // ignore
    }
  }, [favorites]);

  const checkHealth = useCallback(async () => {
    setCheckingHealth(true);
    try {
      const status = await fetchApiStatus();
      setApiConfigured(status.configured);
      if (!status.configured) {
        setErrorCode('API_KEY_MISSING');
        setErrorMessage(
          'Canlı maç verilerini göstermek için sunucu ortamında LIVE_FOOTBALL_API_KEY tanımlanmalıdır.'
        );
      } else {
        setErrorCode(null);
        setErrorMessage(null);
      }
    } catch {
      setApiConfigured(false);
      setErrorMessage('Sunucu bağlantı durumu kontrol edilemedi.');
    } finally {
      setCheckingHealth(false);
    }
  }, []);

  useEffect(() => {
    checkHealth();
  }, [checkHealth]);

  const loadMatches = useCallback(
    async (dateIso: string, mode: 'initial' | 'refresh' = 'initial') => {
      activeRequestRef.current?.abort();
      const controller = new AbortController();
      activeRequestRef.current = controller;

      if (mode === 'initial') setLoadingMatches(true);
      else setIsRefreshing(true);

      setErrorMessage(null);
      setErrorCode(null);

      try {
        const res = await fetchMatches(
          dateIso,
          'Europe/Istanbul',
          controller.signal,
          mode === 'refresh'
        );
        setMatches(res.matches);
        setLastFetchedAt(res.fetchedAt);
        setSelectedMatch((prev) => {
          if (!prev) return null;
          return res.matches.find((m) => m.id === prev.id) ?? prev;
        });
      } catch (err) {
        if (controller.signal.aborted) return;
        if (err instanceof ApiRequestError) {
          setErrorCode(err.code);
          setErrorMessage(err.message);
          if (err.code === 'API_KEY_MISSING') {
            setApiConfigured(false);
          }
        } else {
          setErrorMessage('Maç verileri alınamadı. Lütfen tekrar deneyin.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoadingMatches(false);
          setIsRefreshing(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    if (apiConfigured !== true) return;
    loadMatches(selectedDate, 'initial');
    return () => {
      activeRequestRef.current?.abort();
    };
  }, [apiConfigured, selectedDate, loadMatches]);

  useEffect(() => {
    if (apiConfigured !== true || !autoRefresh || selectedDate !== todayIso || activeTab === 'leagues') {
      return;
    }
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      loadMatches(selectedDate, 'refresh');
    }, AUTO_REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [apiConfigured, autoRefresh, selectedDate, todayIso, activeTab, loadMatches]);

  const handleSelectTab = (tab: NavTab) => {
    setActiveTab(tab);
    if (tab === 'live') {
      setSelectedDate(todayIso);
      setFilter('live');
    } else if (tab === 'scores') {
      setFilter('all');
    }
  };

  const handleToggleFavorite = (matchId: string) => {
    setFavorites((prev) =>
      prev.includes(matchId) ? prev.filter((id) => id !== matchId) : [...prev, matchId]
    );
  };

  const handleRefresh = () => {
    if (!apiConfigured) {
      checkHealth();
      return;
    }
    loadMatches(selectedDate, 'refresh');
  };

  const counts = useMemo(() => {
    let live = 0;
    let upcoming = 0;
    let ft = 0;
    for (const m of matches) {
      if (m.status === 'live' || m.status === 'ht') live++;
      else if (m.status === 'upcoming') upcoming++;
      else if (m.status === 'ft') ft++;
    }
    return { all: matches.length, live, upcoming, ft };
  }, [matches]);

  const visibleMatches = useMemo(() => {
    const favSet = new Set(favorites);
    const q = searchQuery.trim().toLowerCase();

    return matches.filter((m) => {
      if (activeTab === 'favorites' && !favSet.has(m.id)) return false;

      if (activeTab === 'live' || filter === 'live') {
        if (m.status !== 'live' && m.status !== 'ht') return false;
      } else if (filter === 'upcoming') {
        if (m.status !== 'upcoming') return false;
      } else if (filter === 'ft') {
        if (m.status !== 'ft') return false;
      }

      if (q) {
        const hay = `${m.home.name} ${m.away.name} ${m.leagueName} ${m.leagueCountry || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [matches, favorites, activeTab, filter, searchQuery]);

  const groupedLeagues = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        leagueId: string;
        leagueName: string;
        leagueCountry?: string;
        leagueLogo?: string;
        matches: MatchSummary[];
      }
    >();

    for (const m of visibleMatches) {
      const key = `${m.leagueId}::${m.leagueName}`;
      const existing = map.get(key);
      if (existing) {
        existing.matches.push(m);
      } else {
        map.set(key, {
          key,
          leagueId: m.leagueId,
          leagueName: m.leagueName,
          leagueCountry: m.leagueCountry,
          leagueLogo: m.leagueLogo,
          matches: [m],
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      const pa = leaguePriorityScore(a.leagueName, a.leagueCountry);
      const pb = leaguePriorityScore(b.leagueName, b.leagueCountry);
      if (pa !== pb) return pa - pb;
      return a.leagueName.localeCompare(b.leagueName, 'tr');
    });
  }, [visibleMatches]);

  const favSet = useMemo(() => new Set(favorites), [favorites]);

  return (
    <div className="min-h-[100dvh] w-full overflow-x-clip flex flex-col bg-[#f6f7f8] dark:bg-[#0b0f12] text-[#11161b] dark:text-[#eef1f4] transition-colors">
      <Header
        activeTab={activeTab}
        onSelectTab={handleSelectTab}
        onRefresh={handleRefresh}
        isRefreshing={isRefreshing || checkingHealth}
      />

      {apiConfigured === null ? (
        <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-10 space-y-4">
          <div className="h-12 rounded-lg bg-neutral-200/70 dark:bg-neutral-800/50 animate-pulse" />
          <div className="h-64 rounded-lg bg-neutral-200/70 dark:bg-neutral-800/50 animate-pulse" />
        </main>
      ) : apiConfigured === false ? (
        <main className="flex-1">
          <SetupState
            onRetry={checkHealth}
            isChecking={checkingHealth}
            errorMessage={errorMessage}
          />
        </main>
      ) : activeTab === 'leagues' ? (
        <main className="flex-1">
          <LeaguesView />
        </main>
      ) : (
        <>
          <MatchToolbar
            selectedDate={selectedDate}
            todayIso={todayIso}
            onChangeDate={(date) => {
              setSelectedDate(date);
              if (activeTab === 'live' && date !== todayIso) {
                setActiveTab('scores');
                setFilter('all');
              }
            }}
            filter={activeTab === 'live' ? 'live' : filter}
            onChangeFilter={(nextFilter) => {
              setFilter(nextFilter);
              if (activeTab === 'live' && nextFilter !== 'live') {
                setActiveTab('scores');
              }
            }}
            searchQuery={searchQuery}
            onChangeSearch={setSearchQuery}
            autoRefresh={autoRefresh}
            onToggleAutoRefresh={() => setAutoRefresh((v) => !v)}
            isDark={isDark}
            onToggleTheme={() => setIsDark((v) => !v)}
            counts={counts}
            showDateStrip={activeTab !== 'live'}
          />

          <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 py-6">
            <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <h1 className="font-display text-2xl font-bold tracking-tight text-neutral-950 dark:text-white">
                  {activeTab === 'live'
                    ? 'Canlı Maçlar'
                    : activeTab === 'favorites'
                    ? 'Favori Maçlar'
                    : 'Maç Skorları'}
                </h1>
                <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 capitalize">
                  {formatLongDateTr(selectedDate)}
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums normal-case">
                    {visibleMatches.length} maç
                  </span>
                </p>
              </div>
              {lastFetchedAt && (
                <p className="text-xs text-neutral-500 dark:text-neutral-400 font-mono tabular-nums">
                  Son güncelleme: {formatClockTr(lastFetchedAt)}
                </p>
              )}
            </div>

            <div
              className={`grid gap-6 items-start ${
                selectedMatch ? 'lg:grid-cols-[1fr_430px] xl:grid-cols-[1fr_460px]' : 'grid-cols-1'
              }`}
            >
              <div className="space-y-4 min-w-0">
                {loadingMatches ? (
                  <div className="space-y-4" aria-busy="true">
                    {[1, 2, 3].map((group) => (
                      <div
                        key={group}
                        className="bg-white dark:bg-[#11161b] border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden"
                      >
                        <div className="h-11 bg-neutral-100 dark:bg-neutral-800/60 border-b border-neutral-200 dark:border-neutral-800" />
                        {[1, 2, 3].map((row) => (
                          <div
                            key={row}
                            className="h-14 px-4 flex items-center gap-3 border-b last:border-b-0 border-neutral-100 dark:border-neutral-800/70"
                          >
                            <div className="w-12 h-4 rounded bg-neutral-200/70 dark:bg-neutral-800 animate-pulse" />
                            <div className="flex-1 h-4 rounded bg-neutral-200/70 dark:bg-neutral-800 animate-pulse" />
                            <div className="w-8 h-4 rounded bg-neutral-200/70 dark:bg-neutral-800 animate-pulse" />
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                ) : errorMessage && errorCode !== 'API_KEY_MISSING' ? (
                  <div className="bg-white dark:bg-[#11161b] border border-neutral-200 dark:border-neutral-800 rounded-lg p-10 text-center space-y-3">
                    <p className="text-sm font-medium text-[#d92b3a] dark:text-rose-400">
                      {errorMessage}
                    </p>
                    <button
                      type="button"
                      onClick={() => loadMatches(selectedDate, 'initial')}
                      className="px-4 py-2 text-sm font-medium bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 rounded-md hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors cursor-pointer"
                    >
                      Tekrar Dene
                    </button>
                  </div>
                ) : groupedLeagues.length === 0 ? (
                  <div className="bg-white dark:bg-[#11161b] border border-neutral-200 dark:border-neutral-800 rounded-lg p-12 text-center space-y-3">
                    <h2 className="font-display text-lg font-semibold text-neutral-900 dark:text-white">
                      Gösterilecek maç bulunamadı
                    </h2>
                    <p className="text-sm text-neutral-500 dark:text-neutral-400 max-w-md mx-auto">
                      {activeTab === 'favorites'
                        ? 'Maç satırlarındaki yıldız simgesine tıklayarak favorilerinize maç ekleyebilirsiniz.'
                        : activeTab === 'live' || filter === 'live'
                        ? 'Şu anda canlı oynanan bir karşılaşma bulunmuyor. Tüm günün programını inceleyebilirsiniz.'
                        : 'Seçili tarih veya arama filtresiyle eşleşen bir karşılaşma yok.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('scores');
                        setFilter('all');
                        setSearchQuery('');
                      }}
                      className="px-4 py-2 text-sm font-medium border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-200 rounded-md hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
                    >
                      Tüm maçları göster
                    </button>
                  </div>
                ) : (
                  groupedLeagues.map((group) => (
                    <section
                      key={group.key}
                      className="bg-white dark:bg-[#11161b] border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden"
                    >
                      <div className="px-4 py-2.5 bg-neutral-50 dark:bg-neutral-900/60 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <TeamLogo
                            src={group.leagueLogo}
                            name={group.leagueName}
                            size="sm"
                            variant="league"
                          />
                          <div className="flex items-center gap-2 min-w-0 text-sm">
                            <h2 className="font-semibold text-neutral-900 dark:text-neutral-100 truncate">
                              {group.leagueName}
                            </h2>
                            {group.leagueCountry && (
                              <>
                                <span
                                  aria-hidden="true"
                                  className="text-neutral-300 dark:text-neutral-600 hidden sm:inline"
                                >
                                  ·
                                </span>
                                <span className="text-xs text-neutral-500 dark:text-neutral-400 truncate hidden sm:inline">
                                  {group.leagueCountry}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                        <span className="font-mono tabular-nums text-xs text-neutral-400 shrink-0">
                          {group.matches.length}
                        </span>
                      </div>

                      <div>
                        {group.matches.map((match) => (
                          <MatchRow
                            key={match.id}
                            match={match}
                            isFavorite={favSet.has(match.id)}
                            isSelected={selectedMatch?.id === match.id}
                            onToggleFavorite={handleToggleFavorite}
                            onSelect={setSelectedMatch}
                          />
                        ))}
                      </div>
                    </section>
                  ))
                )}
              </div>

              {selectedMatch && (
                <>
                  <div className="hidden lg:block sticky top-[72px]">
                    <MatchDetailPanel
                      match={selectedMatch}
                      isFavorite={favSet.has(selectedMatch.id)}
                      onToggleFavorite={handleToggleFavorite}
                      onClose={() => setSelectedMatch(null)}
                    />
                  </div>

                  <div
                    className="lg:hidden fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
                    role="dialog"
                    aria-modal="true"
                    aria-label="Maç merkezi"
                    onClick={() => setSelectedMatch(null)}
                  >
                    <div
                      className="w-full max-w-lg max-h-[88vh] bg-white dark:bg-[#11161b] rounded-t-xl sm:rounded-lg overflow-hidden shadow-2xl"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <MatchDetailPanel
                        match={selectedMatch}
                        isFavorite={favSet.has(selectedMatch.id)}
                        onToggleFavorite={handleToggleFavorite}
                        onClose={() => setSelectedMatch(null)}
                      />
                    </div>
                  </div>
                </>
              )}
            </div>
          </main>
        </>
      )}

      <Footer />
    </div>
  );
}
