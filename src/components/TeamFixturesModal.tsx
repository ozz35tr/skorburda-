import { CalendarDays, Star, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { fetchTeamFixtures } from '../lib/api';
import type {
  MatchSummary,
  TeamFixtureItem,
  TeamFixturesPayload,
  TeamSummary,
} from '../types/football';
import { TeamLogo } from './TeamLogo';
import { TeamStatsPanel } from './TeamStatsPanel';

type FixtureTab = 'stats' | 'upcoming' | 'past' | 'all';

interface TeamFixturesModalProps {
  team: TeamSummary;
  isFavoriteTeam: boolean;
  onToggleFavoriteTeam: (team: TeamSummary) => void;
  favoriteIds: Set<string>;
  onToggleFavorite: (matchId: string) => void;
  onSelectMatch: (match: MatchSummary) => void;
  onClose: () => void;
  initialTab?: FixtureTab;
}

function formatFixtureDate(dateIso?: string | null): { dayMonth: string; weekday: string } {
  if (!dateIso || !/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
    return { dayMonth: '—', weekday: '' };
  }
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const dayMonth = new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  })
    .format(dt)
    .replace('.', '');
  const weekday = new Intl.DateTimeFormat('tr-TR', {
    weekday: 'short',
    timeZone: 'UTC',
  })
    .format(dt)
    .replace('.', '');
  return { dayMonth, weekday };
}

function translateStandingSummary(summary?: string): string | null {
  if (!summary) return null;
  const match = summary.match(/^(\d+)(?:st|nd|rd|th)\s+in\s+(.+)$/i);
  if (!match) return summary;
  const rank = match[1];
  const leagueMap: Record<string, string> = {
    'Turkish Super Lig': 'Trendyol Süper Lig',
    'English Premier League': 'Premier League',
    'Spanish LALIGA': 'La Liga',
    'Italian Serie A': 'Serie A',
    'German Bundesliga': 'Bundesliga',
    'French Ligue 1': 'Ligue 1',
    'Dutch Eredivisie': 'Eredivisie',
    'Portuguese Primeira Liga': 'Liga Portugal',
  };
  const league = leagueMap[match[2]] || match[2];
  return `${league} · ${rank}. sıra`;
}

function formatRecordTurkish(record?: string): string | null {
  if (!record) return null;
  const parts = record.split('-').map((x) => x.trim());
  if (parts.length !== 3 || parts.some((p) => !/^\d+$/.test(p))) return record;
  return `${parts[0]}G ${parts[1]}B ${parts[2]}M`;
}

function resultBadgeMeta(result?: 'W' | 'D' | 'L'): { letter: string; cls: string; title: string } | null {
  if (result === 'W') {
    return { letter: 'G', cls: 'bg-[#137a4b] text-white', title: 'Galibiyet' };
  }
  if (result === 'D') {
    return { letter: 'B', cls: 'bg-neutral-400 dark:bg-neutral-600 text-white', title: 'Beraberlik' };
  }
  if (result === 'L') {
    return { letter: 'M', cls: 'bg-[#d92b3a] text-white', title: 'Mağlubiyet' };
  }
  return null;
}

export function TeamFixturesModal({
  team,
  isFavoriteTeam,
  onToggleFavoriteTeam,
  favoriteIds,
  onToggleFavorite,
  onSelectMatch,
  onClose,
  initialTab,
}: TeamFixturesModalProps) {
  const [data, setData] = useState<TeamFixturesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);
  const [tab, setTab] = useState<FixtureTab>(initialTab || 'upcoming');
  const [leagueFilter, setLeagueFilter] = useState<string>('all');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setData(null);
    setLeagueFilter('all');

    fetchTeamFixtures(team.id, controller.signal)
      .then((res) => {
        setData(res);
        setTab(initialTab || (res.upcoming.length > 0 ? 'upcoming' : 'past'));
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error ? err.message : 'Takım fikstürü yüklenemedi.'
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [team.id, retryNonce]);

  const allFixtures = useMemo<TeamFixtureItem[]>(() => {
    if (!data) return [];
    const combined = [...data.upcoming, ...data.past];
    return combined.sort((a, b) => {
      const ta = a.kickoffIso ? Date.parse(a.kickoffIso) : 0;
      const tb = b.kickoffIso ? Date.parse(b.kickoffIso) : 0;
      return ta - tb;
    });
  }, [data]);

  const competitions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of allFixtures) {
      if (!map.has(item.leagueId)) {
        map.set(item.leagueId, item.leagueName);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [allFixtures]);

  const displayedFixtures = useMemo(() => {
    if (!data) return [];
    const base =
      tab === 'upcoming' ? data.upcoming : tab === 'past' ? data.past : allFixtures;
    if (leagueFilter === 'all') return base;
    return base.filter((f) => f.leagueId === leagueFilter);
  }, [data, tab, allFixtures, leagueFilter]);

  const standingLine = translateStandingSummary(data?.standingSummary);
  const recordLine = formatRecordTurkish(data?.recordSummary);
  const subtitleParts = [standingLine, recordLine].filter(Boolean);

  const tabs: Array<{ id: FixtureTab; label: string; count?: number }> = [
    { id: 'stats', label: 'İstatistikler' },
    { id: 'upcoming', label: 'Gelecek Maçlar', count: data?.upcoming.length ?? 0 },
    { id: 'past', label: 'Oynanan Maçlar', count: data?.past.length ?? 0 },
    { id: 'all', label: 'Tümü', count: allFixtures.length },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${data?.teamName || team.name} fikstürü`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90dvh] sm:max-h-[85vh] bg-white dark:bg-[#11161b] border border-neutral-200 dark:border-neutral-800 rounded-t-xl sm:rounded-lg overflow-hidden shadow-2xl flex flex-col pb-[env(safe-area-inset-bottom)] sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3 shrink-0 bg-neutral-50/70 dark:bg-neutral-900/40">
          <div className="flex items-center gap-3.5 min-w-0">
            <TeamLogo
              src={data?.teamLogo || team.logo}
              name={data?.teamName || team.name}
              size="lg"
            />
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-bold tracking-tight text-neutral-950 dark:text-white truncate">
                {data?.teamName || team.name}
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5 truncate">
                {subtitleParts.length > 0
                  ? subtitleParts.join(' · ')
                  : 'Sezon fikstürü ve maç sonuçları'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                onToggleFavoriteTeam({
                  id: team.id,
                  name: data?.teamName || team.name,
                  logo: data?.teamLogo || team.logo,
                })
              }
              aria-label={isFavoriteTeam ? 'Takımı favorilerden çıkar' : 'Takımı favorilere ekle'}
              aria-pressed={isFavoriteTeam}
              className={`h-9 px-3 inline-flex items-center gap-1.5 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isFavoriteTeam
                  ? 'border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                  : 'border-neutral-200 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 hover:text-amber-600 hover:border-amber-300 dark:hover:border-amber-700'
              }`}
            >
              <Star
                className={`w-3.5 h-3.5 ${isFavoriteTeam ? 'text-amber-500' : ''}`}
                fill={isFavoriteTeam ? 'currentColor' : 'none'}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">
                {isFavoriteTeam ? 'Favorilerde' : 'Favoriye ekle'}
              </span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fikstür penceresini kapat"
              className="w-9 h-9 inline-flex items-center justify-center rounded-md text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-200/70 dark:hover:bg-neutral-800 transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div
          role="tablist"
          aria-label="Fikstür sekmeleri"
          className="px-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0"
        >
          {tabs.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`relative px-2.5 py-3 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active
                    ? 'text-neutral-950 dark:text-white'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                <span>{item.label}</span>
                {data && item.count !== undefined && (
                  <span className="font-mono tabular-nums text-[11px] text-neutral-400 dark:text-neutral-500">
                    {item.count}
                  </span>
                )}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-1 right-1 bottom-0 h-0.5 bg-[#137a4b]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {!loading && !error && tab !== 'stats' && competitions.length > 1 && (
          <div className="px-4 py-2.5 border-b border-neutral-100 dark:border-neutral-800/80 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 bg-white dark:bg-[#11161b]">
            <button
              type="button"
              onClick={() => setLeagueFilter('all')}
              className={`px-2.5 py-1 text-xs font-medium rounded-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                leagueFilter === 'all'
                  ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                  : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
              }`}
            >
              Tüm Turnuvalar
            </button>
            {competitions.map((comp) => {
              const active = leagueFilter === comp.id;
              return (
                <button
                  key={comp.id}
                  type="button"
                  onClick={() => setLeagueFilter(comp.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-950'
                      : 'text-neutral-600 dark:text-neutral-400 hover:bg-neutral-100 dark:hover:bg-neutral-800'
                  }`}
                >
                  {comp.name}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="p-5 space-y-3" aria-busy="true">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="h-14 rounded-md bg-neutral-100 dark:bg-neutral-800/70 animate-pulse"
                />
              ))}
            </div>
          ) : error ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm font-medium text-[#d92b3a] dark:text-rose-400">
                {error}
              </p>
              <button
                type="button"
                onClick={() => setRetryNonce((n) => n + 1)}
                className="px-4 py-2 text-xs font-medium bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 rounded-md hover:bg-neutral-800 dark:hover:bg-neutral-200 transition-colors cursor-pointer"
              >
                Tekrar Dene
              </button>
            </div>
          ) : tab === 'stats' && data ? (
            <TeamStatsPanel data={data} onSelectMatch={onSelectMatch} />
          ) : displayedFixtures.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <CalendarDays
                className="w-8 h-8 text-neutral-300 dark:text-neutral-600 mx-auto"
                aria-hidden="true"
              />
              <p className="text-sm text-neutral-500 dark:text-neutral-400">
                Bu görünümde gösterilecek maç bulunamadı.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-neutral-100 dark:divide-neutral-800/70">
              {displayedFixtures.map((match) => {
                const { dayMonth, weekday } = formatFixtureDate(match.matchDate);
                const isLive = match.status === 'live';
                const isHT = match.status === 'ht';
                const isFinished = match.status === 'ft';
                const hasScore = match.score.home !== null && match.score.away !== null;
                const isFav = favoriteIds.has(match.id);
                const badge = resultBadgeMeta(match.result);
                const isHomeTarget = match.home.id === team.id;
                const isAwayTarget = match.away.id === team.id;
                const clickable = match.canOpenDetails !== false;

                const rowContent = (
                  <>
                    <div className="w-[62px] sm:w-[70px] shrink-0 flex flex-col items-start">
                      <span className="font-mono tabular-nums text-[11px] font-medium text-neutral-700 dark:text-neutral-300 leading-tight whitespace-nowrap">
                        {dayMonth}
                      </span>
                      <span className="text-[11px] text-neutral-400 dark:text-neutral-500 capitalize leading-tight mt-0.5 whitespace-nowrap">
                        {isLive ? (
                          <span className="text-[#d92b3a] font-mono font-semibold">
                            {match.statusText}
                          </span>
                        ) : isHT ? (
                          <span className="text-amber-600 dark:text-amber-400 font-mono font-semibold">
                            İY
                          </span>
                        ) : isFinished ? (
                          'MS'
                        ) : (
                          [weekday, match.kickoffTime].filter(Boolean).join(' ')
                        )}
                      </span>
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <span className="block text-[11px] text-neutral-400 dark:text-neutral-500 truncate">
                        {match.leagueName}
                      </span>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <TeamLogo src={match.home.logo} name={match.home.name} size="sm" />
                          <span
                            className={`text-sm truncate ${
                              isHomeTarget
                                ? 'font-semibold text-neutral-950 dark:text-white'
                                : 'font-normal text-neutral-700 dark:text-neutral-300'
                            }`}
                          >
                            {match.home.name}
                          </span>
                        </div>
                        <span
                          className={`font-mono tabular-nums text-sm w-6 text-right shrink-0 ${
                            isLive
                              ? 'font-bold text-[#d92b3a]'
                              : hasScore
                              ? 'font-semibold text-neutral-900 dark:text-white'
                              : 'text-neutral-400'
                          }`}
                        >
                          {hasScore ? match.score.home : '—'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <TeamLogo src={match.away.logo} name={match.away.name} size="sm" />
                          <span
                            className={`text-sm truncate ${
                              isAwayTarget
                                ? 'font-semibold text-neutral-950 dark:text-white'
                                : 'font-normal text-neutral-700 dark:text-neutral-300'
                            }`}
                          >
                            {match.away.name}
                          </span>
                        </div>
                        <span
                          className={`font-mono tabular-nums text-sm w-6 text-right shrink-0 ${
                            isLive
                              ? 'font-bold text-[#d92b3a]'
                              : hasScore
                              ? 'font-semibold text-neutral-900 dark:text-white'
                              : 'text-neutral-400'
                          }`}
                        >
                          {hasScore ? match.score.away : '—'}
                        </span>
                      </div>
                    </div>

                    <div className="w-6 shrink-0 flex items-center justify-center">
                      {badge && (
                        <span
                          title={badge.title}
                          className={`w-5 h-5 rounded-sm text-[10px] font-bold inline-flex items-center justify-center ${badge.cls}`}
                        >
                          {badge.letter}
                        </span>
                      )}
                    </div>
                  </>
                );

                return (
                  <div
                    key={match.id}
                    className={`flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-2.5 transition-colors ${
                      clickable ? 'hover:bg-neutral-50 dark:hover:bg-neutral-800/40' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(match.id)}
                      aria-label={isFav ? 'Favorilerden çıkar' : 'Favorilere ekle'}
                      aria-pressed={isFav}
                      className={`w-8 h-8 inline-flex items-center justify-center rounded-md shrink-0 transition-colors cursor-pointer ${
                        isFav
                          ? 'text-amber-500'
                          : 'text-neutral-300 dark:text-neutral-600 hover:text-amber-500'
                      }`}
                    >
                      <Star
                        className="w-4 h-4"
                        fill={isFav ? 'currentColor' : 'none'}
                        aria-hidden="true"
                      />
                    </button>

                    {clickable ? (
                      <button
                        type="button"
                        onClick={() => onSelectMatch(match)}
                        className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#137a4b] rounded-sm py-0.5"
                      >
                        {rowContent}
                      </button>
                    ) : (
                      <div className="flex-1 min-w-0 flex items-center gap-3 py-0.5">
                        {rowContent}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
