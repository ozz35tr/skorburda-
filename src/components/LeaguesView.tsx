import { ChevronRight, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { fetchLeagues, fetchStandings } from '../lib/api';
import { normalizeSearchText } from '../lib/searchUtils';
import type { LeagueItem, StandingsPayload, TeamSummary } from '../types/football';
import { StandingsTable } from './StandingsTable';
import { TeamLogo } from './TeamLogo';

const TUNNEL_IMAGE = '/src/assets/images/matchday_tunnel_light_1797853326207.jpg';

const PRIORITY_KEYWORDS = [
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

function getLeaguePriority(league: LeagueItem): number {
  const lower = `${league.country || ''} ${league.name}`.toLowerCase();
  const idx = PRIORITY_KEYWORDS.findIndex((kw) => lower.includes(kw));
  return idx === -1 ? 999 : idx;
}

interface LeaguesViewProps {
  initialLeagueId?: string | null;
  onSelectTeam?: (team: TeamSummary) => void;
  favoriteTeamIds?: Set<string>;
  onToggleFavoriteTeam?: (team: TeamSummary) => void;
}

export function LeaguesView({
  initialLeagueId,
  onSelectTeam,
  favoriteTeamIds,
  onToggleFavoriteTeam,
}: LeaguesViewProps) {
  const [leagues, setLeagues] = useState<LeagueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedLeague, setSelectedLeague] = useState<LeagueItem | null>(null);
  const [standings, setStandings] = useState<StandingsPayload | null>(null);
  const [standingsLoading, setStandingsLoading] = useState(false);
  const [standingsError, setStandingsError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetchLeagues(controller.signal)
      .then((res) => {
        const sorted = [...res.leagues].sort(
          (a, b) => getLeaguePriority(a) - getLeaguePriority(b) || a.name.localeCompare(b.name, 'tr')
        );
        setLeagues(sorted);
        if (sorted.length > 0) {
          const initial = initialLeagueId
            ? sorted.find((l) => l.id === initialLeagueId)
            : undefined;
          setSelectedLeague(initial || sorted[0]);
        }
      })
      .catch((err) => {
        if (!controller.signal.aborted) {
          setError(err instanceof Error ? err.message : 'Lig listesi alınamadı.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!selectedLeague) return;
    const controller = new AbortController();
    setStandingsLoading(true);
    setStandingsError(null);
    setStandings(null);
    fetchStandings(selectedLeague.id, controller.signal)
      .then((res) => setStandings(res))
      .catch((err) => {
        if (!controller.signal.aborted) {
          setStandingsError(
            err instanceof Error ? err.message : 'Puan durumu alınamadı.'
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setStandingsLoading(false);
      });
    return () => controller.abort();
  }, [selectedLeague]);

  useEffect(() => {
    if (!initialLeagueId || leagues.length === 0) return;
    const match = leagues.find((l) => l.id === initialLeagueId);
    if (match) setSelectedLeague(match);
  }, [initialLeagueId, leagues]);

  const filtered = useMemo(() => {
    const q = normalizeSearchText(search);
    if (!q) return leagues.slice(0, 80);
    return leagues
      .filter((lg) =>
        normalizeSearchText(`${lg.name} ${lg.country || ''}`).includes(q)
      )
      .slice(0, 80);
  }, [leagues, search]);

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-6 space-y-6">
      <div className="relative rounded-lg overflow-hidden h-36 sm:h-44 flex items-end bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
        {!imgFailed ? (
          <img
            src={TUNNEL_IMAGE}
            alt="Gün ışığında stadyum oyuncu tüneli"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-neutral-900 to-[#133324]"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/20"
        />
        <div className="relative z-10 p-5 sm:p-7 text-white">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Ligler ve Puan Durumları
          </h1>
          <p className="text-xs sm:text-sm text-neutral-200 mt-1">
            Bir lig seçerek sıralamayı görün; herhangi bir takıma tıklayarak sezon fikstürünü açın.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6">
          <div className="h-96 rounded-lg bg-neutral-200/70 dark:bg-neutral-800/50 animate-pulse" />
          <div className="h-96 rounded-lg bg-neutral-200/70 dark:bg-neutral-800/50 animate-pulse" />
        </div>
      ) : error ? (
        <div className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#11161b] rounded-lg p-10 text-center">
          <p className="text-sm text-[#d92b3a] dark:text-rose-400">{error}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6 items-start">
          <div className="bg-white dark:bg-[#11161b] border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden">
            <div className="p-3 border-b border-neutral-200 dark:border-neutral-800">
              <div className="relative">
                <Search
                  className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Lig veya ülke ara"
                  aria-label="Lig veya ülke ara"
                  className="w-full h-9 pl-9 pr-3 text-sm rounded-md border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-900 text-neutral-900 dark:text-neutral-100 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#137a4b]"
                />
              </div>
            </div>
            <ul className="max-h-[520px] overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800/70">
              {filtered.length === 0 ? (
                <li className="p-6 text-center text-sm text-neutral-500">
                  Aramanızla eşleşen lig bulunamadı.
                </li>
              ) : (
                filtered.map((lg) => {
                  const active = selectedLeague?.id === lg.id;
                  return (
                    <li key={lg.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedLeague(lg)}
                        className={`w-full px-3.5 py-2.5 flex items-center gap-3 text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#e6f2ec] dark:bg-emerald-950/40 text-neutral-950 dark:text-white'
                            : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/40 text-neutral-800 dark:text-neutral-200'
                        }`}
                      >
                        <TeamLogo
                          src={lg.logo}
                          name={lg.name}
                          size="sm"
                          variant="league"
                        />
                        <div className="min-w-0 flex-1">
                          <span className="block text-sm font-medium truncate">
                            {lg.name}
                          </span>
                          {lg.country && (
                            <span className="block text-[11px] text-neutral-500 dark:text-neutral-400 truncate">
                              {lg.country}
                            </span>
                          )}
                        </div>
                        <ChevronRight
                          className={`w-4 h-4 shrink-0 ${
                            active
                              ? 'text-[#137a4b] dark:text-emerald-400'
                              : 'text-neutral-300 dark:text-neutral-600'
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
          </div>

          <div className="bg-white dark:bg-[#11161b] border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden">
            <div className="px-4 py-3.5 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {selectedLeague && (
                  <TeamLogo
                    src={selectedLeague.logo}
                    name={selectedLeague.name}
                    size="md"
                    variant="league"
                  />
                )}
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-bold text-neutral-950 dark:text-white truncate">
                    {selectedLeague?.name || 'Puan Durumu'}
                  </h2>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    {[selectedLeague?.country, standings?.season]
                      .filter(Boolean)
                      .join(' · ') || 'Güncel sezon tablosu'}
                  </p>
                </div>
              </div>
            </div>

            {standingsLoading ? (
              <div className="p-5 space-y-2.5" aria-busy="true">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div
                    key={n}
                    className="h-9 rounded bg-neutral-100 dark:bg-neutral-800/70 animate-pulse"
                  />
                ))}
              </div>
            ) : standingsError ? (
              <div className="p-8 text-center text-sm text-[#d92b3a] dark:text-rose-400">
                {standingsError}
              </div>
            ) : standings ? (
              standings.leagueId === 'tur.cup' && standings.rows.length === 0 ? (
                <div className="p-8 text-center space-y-1.5">
                  <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
                    Ziraat Türkiye Kupası eleme usulü oynanmaktadır.
                  </p>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    Tek maçlı eleme turlarında puan tablosu bulunmamaktadır. Güncel kupa maçlarını Skorlar sekmesinden canlı takip edebilirsiniz.
                  </p>
                </div>
              ) : (
                <StandingsTable
                  rows={standings.rows}
                  onSelectTeam={onSelectTeam}
                  favoriteTeamIds={favoriteTeamIds}
                  onToggleFavoriteTeam={onToggleFavoriteTeam}
                />
              )
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}
