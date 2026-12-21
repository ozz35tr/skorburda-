import { ArrowRightLeft, CircleDot, ShieldAlert, Star, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  fetchMatchDetails,
  fetchMatchH2H,
  fetchMatchLineups,
  fetchStandings,
} from '../lib/api';
import type {
  H2HPayload,
  LineupsPayload,
  MatchDetailsPayload,
  MatchEvent,
  MatchSummary,
  StandingsPayload,
  TeamSummary,
} from '../types/football';
import { StandingsTable } from './StandingsTable';
import { TeamLogo } from './TeamLogo';

type DetailTab = 'events' | 'stats' | 'lineups' | 'h2h' | 'standings';

interface MatchDetailPanelProps {
  match: MatchSummary;
  isFavorite: boolean;
  onToggleFavorite: (matchId: string) => void;
  onSelectTeam?: (team: TeamSummary) => void;
  favoriteTeamIds?: Set<string>;
  onToggleFavoriteTeam?: (team: TeamSummary) => void;
  onClose: () => void;
}

function EventIcon({ type }: { type: MatchEvent['type'] }) {
  if (type === 'goal' || type === 'penalty' || type === 'own_goal') {
    return (
      <CircleDot
        className={`w-4 h-4 shrink-0 ${
          type === 'own_goal'
            ? 'text-[#d92b3a]'
            : 'text-[#137a4b] dark:text-emerald-400'
        }`}
        aria-hidden="true"
      />
    );
  }
  if (type === 'yellow') {
    return (
      <span
        aria-label="Sarı kart"
        className="w-2.5 h-3.5 rounded-[1px] bg-amber-400 inline-block shrink-0"
      />
    );
  }
  if (type === 'red' || type === 'yellow_red') {
    return (
      <span
        aria-label="Kırmızı kart"
        className="w-2.5 h-3.5 rounded-[1px] bg-[#d92b3a] inline-block shrink-0"
      />
    );
  }
  if (type === 'sub') {
    return (
      <ArrowRightLeft
        className="w-3.5 h-3.5 text-neutral-500 shrink-0"
        aria-hidden="true"
      />
    );
  }
  return (
    <ShieldAlert
      className="w-3.5 h-3.5 text-neutral-400 shrink-0"
      aria-hidden="true"
    />
  );
}

function eventTypeText(type: MatchEvent['type']): string {
  switch (type) {
    case 'goal':
      return 'Gol';
    case 'own_goal':
      return 'Kendi Kalesine';
    case 'penalty':
      return 'Penaltı Golü';
    case 'missed_penalty':
      return 'Kaçan Penaltı';
    case 'yellow':
      return 'Sarı Kart';
    case 'red':
      return 'Kırmızı Kart';
    case 'yellow_red':
      return '2. Sarıdan Kırmızı';
    case 'sub':
      return 'Değişiklik';
    case 'var':
      return 'VAR';
    default:
      return 'Olay';
  }
}

export function MatchDetailPanel({
  match,
  isFavorite,
  onToggleFavorite,
  onSelectTeam,
  favoriteTeamIds,
  onToggleFavoriteTeam,
  onClose,
}: MatchDetailPanelProps) {
  const [tab, setTab] = useState<DetailTab>('events');
  const [details, setDetails] = useState<MatchDetailsPayload | null>(null);
  const [lineups, setLineups] = useState<LineupsPayload | null>(null);
  const [h2h, setH2h] = useState<H2HPayload | null>(null);
  const [standings, setStandings] = useState<StandingsPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  useEffect(() => {
    setDetails(null);
    setLineups(null);
    setH2h(null);
    setStandings(null);
    setTab('events');
    setError(null);
    setRetryNonce(0);
  }, [match.id]);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setError(null);
      if (tab === 'events' || tab === 'stats') {
        if (details) return;
        setLoading(true);
        try {
          const data = await fetchMatchDetails(match.id, controller.signal);
          setDetails(data);
        } catch (err) {
          if (!controller.signal.aborted) {
            setError(err instanceof Error ? err.message : 'Maç detayları yüklenemedi.');
          }
        } finally {
          if (!controller.signal.aborted) setLoading(false);
        }
      } else if (tab === 'lineups') {
        if (lineups) return;
        setLoading(true);
        try {
          const data = await fetchMatchLineups(match.id, controller.signal);
          setLineups(data);
        } catch (err) {
          if (!controller.signal.aborted) {
            setError(err instanceof Error ? err.message : 'Kadrolar yüklenemedi.');
          }
        } finally {
          if (!controller.signal.aborted) setLoading(false);
        }
      } else if (tab === 'h2h') {
        if (h2h) return;
        setLoading(true);
        try {
          const data = await fetchMatchH2H(match.id, controller.signal);
          setH2h(data);
        } catch (err) {
          if (!controller.signal.aborted) {
            setError(err instanceof Error ? err.message : 'İkili rekabet verisi yüklenemedi.');
          }
        } finally {
          if (!controller.signal.aborted) setLoading(false);
        }
      } else if (tab === 'standings') {
        if (standings || !match.leagueId || match.leagueId === 'other') return;
        setLoading(true);
        try {
          const data = await fetchStandings(match.leagueId, controller.signal);
          setStandings(data);
        } catch (err) {
          if (!controller.signal.aborted) {
            setError(err instanceof Error ? err.message : 'Puan durumu yüklenemedi.');
          }
        } finally {
          if (!controller.signal.aborted) setLoading(false);
        }
      }
    }

    load();
    return () => controller.abort();
  }, [tab, match.id, match.leagueId, details, lineups, h2h, standings, retryNonce]);

  const activeMatch = details?.match ?? match;
  const hasScore =
    activeMatch.score.home !== null && activeMatch.score.away !== null;
  const isLive = activeMatch.status === 'live';

  const tabs: Array<{ id: DetailTab; label: string }> = [
    { id: 'events', label: 'Olaylar' },
    { id: 'stats', label: 'İstatistik' },
    { id: 'lineups', label: 'Kadrolar' },
    { id: 'h2h', label: 'Rekabet' },
    { id: 'standings', label: 'Puan Durumu' },
  ];

  return (
    <aside
      aria-label="Maç merkezi"
      className="bg-white dark:bg-[#11161b] border border-neutral-200 dark:border-neutral-800 rounded-lg overflow-hidden flex flex-col max-h-[calc(100vh-88px)]"
    >
      <div className="px-4 py-3 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-2">
        <div className="min-w-0 flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400">
          <span className="font-medium text-neutral-900 dark:text-neutral-100 truncate">
            {activeMatch.leagueName}
          </span>
          {activeMatch.round && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate">{activeMatch.round}</span>
            </>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onToggleFavorite(match.id)}
            aria-label={isFavorite ? 'Favorilerden çıkar' : 'Favorilere ekle'}
            className={`w-9 h-9 inline-flex items-center justify-center rounded-md transition-colors cursor-pointer ${
              isFavorite
                ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/30'
                : 'text-neutral-400 hover:text-amber-500 hover:bg-neutral-100 dark:hover:bg-neutral-800'
            }`}
          >
            <Star className="w-4 h-4" fill={isFavorite ? 'currentColor' : 'none'} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Maç detayını kapat"
            className="w-9 h-9 inline-flex items-center justify-center rounded-md text-neutral-500 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="px-5 py-6 border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-neutral-900/40">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="flex flex-col items-center text-center gap-1.5 min-w-0">
            {onSelectTeam && /^\d+$/.test(activeMatch.home.id) ? (
              <button
                type="button"
                onClick={() => onSelectTeam(activeMatch.home)}
                title={`${activeMatch.home.name} fikstürünü gör`}
                className="flex flex-col items-center text-center gap-2 min-w-0 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#137a4b] rounded-md p-1"
              >
                <TeamLogo src={activeMatch.home.logo} name={activeMatch.home.name} size="lg" />
                <span className="text-sm font-semibold text-neutral-950 dark:text-white leading-tight line-clamp-2 group-hover:text-[#137a4b] dark:group-hover:text-emerald-400 group-hover:underline">
                  {activeMatch.home.name}
                </span>
              </button>
            ) : (
              <div className="flex flex-col items-center text-center gap-2 min-w-0">
                <TeamLogo src={activeMatch.home.logo} name={activeMatch.home.name} size="lg" />
                <span className="text-sm font-semibold text-neutral-950 dark:text-white leading-tight line-clamp-2">
                  {activeMatch.home.name}
                </span>
              </div>
            )}
            {onToggleFavoriteTeam && /^\d+$/.test(activeMatch.home.id) && (
              <button
                type="button"
                onClick={() => onToggleFavoriteTeam(activeMatch.home)}
                aria-pressed={Boolean(favoriteTeamIds?.has(activeMatch.home.id))}
                className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-sm transition-colors cursor-pointer ${
                  favoriteTeamIds?.has(activeMatch.home.id)
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-neutral-400 hover:text-amber-600 dark:hover:text-amber-400'
                }`}
              >
                <Star
                  className="w-3 h-3"
                  fill={favoriteTeamIds?.has(activeMatch.home.id) ? 'currentColor' : 'none'}
                  aria-hidden="true"
                />
                <span>{favoriteTeamIds?.has(activeMatch.home.id) ? 'Favoride' : 'Takip et'}</span>
              </button>
            )}
          </div>

          <div className="flex flex-col items-center justify-center min-w-[92px]">
            <div
              className={`font-mono tabular-nums text-3xl font-bold tracking-tight ${
                isLive ? 'text-[#d92b3a]' : 'text-neutral-950 dark:text-white'
              }`}
            >
              {hasScore
                ? `${activeMatch.score.home} - ${activeMatch.score.away}`
                : activeMatch.kickoffTime || '— : —'}
            </div>
            <div className="mt-1.5 flex items-center gap-1.5 text-xs font-medium">
              {isLive ? (
                <span className="inline-flex items-center gap-1.5 text-[#d92b3a] font-mono tabular-nums">
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-[#d92b3a] animate-pulse"
                  />
                  Canlı · {activeMatch.statusText}
                </span>
              ) : (
                <span className="text-neutral-500 dark:text-neutral-400">
                  {activeMatch.statusText}
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col items-center text-center gap-1.5 min-w-0">
            {onSelectTeam && /^\d+$/.test(activeMatch.away.id) ? (
              <button
                type="button"
                onClick={() => onSelectTeam(activeMatch.away)}
                title={`${activeMatch.away.name} fikstürünü gör`}
                className="flex flex-col items-center text-center gap-2 min-w-0 group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#137a4b] rounded-md p-1"
              >
                <TeamLogo src={activeMatch.away.logo} name={activeMatch.away.name} size="lg" />
                <span className="text-sm font-semibold text-neutral-950 dark:text-white leading-tight line-clamp-2 group-hover:text-[#137a4b] dark:group-hover:text-emerald-400 group-hover:underline">
                  {activeMatch.away.name}
                </span>
              </button>
            ) : (
              <div className="flex flex-col items-center text-center gap-2 min-w-0">
                <TeamLogo src={activeMatch.away.logo} name={activeMatch.away.name} size="lg" />
                <span className="text-sm font-semibold text-neutral-950 dark:text-white leading-tight line-clamp-2">
                  {activeMatch.away.name}
                </span>
              </div>
            )}
            {onToggleFavoriteTeam && /^\d+$/.test(activeMatch.away.id) && (
              <button
                type="button"
                onClick={() => onToggleFavoriteTeam(activeMatch.away)}
                aria-pressed={Boolean(favoriteTeamIds?.has(activeMatch.away.id))}
                className={`inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded-sm transition-colors cursor-pointer ${
                  favoriteTeamIds?.has(activeMatch.away.id)
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-neutral-400 hover:text-amber-600 dark:hover:text-amber-400'
                }`}
              >
                <Star
                  className="w-3 h-3"
                  fill={favoriteTeamIds?.has(activeMatch.away.id) ? 'currentColor' : 'none'}
                  aria-hidden="true"
                />
                <span>{favoriteTeamIds?.has(activeMatch.away.id) ? 'Favoride' : 'Takip et'}</span>
              </button>
            )}
          </div>
        </div>

        {(details?.venue || activeMatch.venue || details?.referee) && (
          <div className="mt-4 pt-3 border-t border-neutral-200/70 dark:border-neutral-800 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs text-neutral-500 dark:text-neutral-400">
            {(details?.venue || activeMatch.venue) && (
              <span>{details?.venue || activeMatch.venue}</span>
            )}
            {(details?.venue || activeMatch.venue) && details?.referee && (
              <span aria-hidden="true">·</span>
            )}
            {details?.referee && <span>Hakem: {details.referee}</span>}
          </div>
        )}
      </div>

      <div
        role="tablist"
        aria-label="Maç detay sekmeleri"
        className="flex items-center gap-1 px-2 border-b border-neutral-200 dark:border-neutral-800 overflow-x-auto no-scrollbar shrink-0"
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
              className={`relative px-3 py-3 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active
                  ? 'text-neutral-950 dark:text-white'
                  : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
              }`}
            >
              {item.label}
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute left-2 right-2 bottom-0 h-0.5 bg-[#137a4b]"
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="flex-1 overflow-y-auto">
        {loading && (
          <div className="p-5 space-y-3" aria-busy="true">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-9 rounded-md bg-neutral-100 dark:bg-neutral-800/70 animate-pulse"
              />
            ))}
          </div>
        )}

        {!loading && error && (
          <div className="p-6 text-center space-y-3">
            <p className="text-sm text-[#d92b3a] dark:text-rose-400">{error}</p>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setRetryNonce((n) => n + 1);
              }}
              className="px-4 py-2 text-xs font-medium bg-neutral-900 dark:bg-white text-white dark:text-neutral-950 rounded-md cursor-pointer"
            >
              Tekrar Dene
            </button>
          </div>
        )}

        {!loading && !error && tab === 'events' && (
          <div className="p-4">
            {details && details.events.length > 0 ? (
              <ol className="divide-y divide-neutral-100 dark:divide-neutral-800/70">
                {details.events.map((ev) => (
                  <li
                    key={ev.id}
                    className="py-2.5 flex items-start gap-3 text-sm"
                  >
                    <span className="font-mono tabular-nums text-xs font-semibold text-neutral-500 dark:text-neutral-400 w-10 shrink-0 pt-0.5">
                      {ev.minute}
                    </span>
                    <div className="pt-0.5">
                      <EventIcon type={ev.type} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-neutral-900 dark:text-neutral-100">
                          {ev.player}
                        </span>
                        <span className="text-xs text-neutral-500 dark:text-neutral-400">
                          {eventTypeText(ev.type)}
                        </span>
                      </div>
                      {(ev.assist || ev.detail) && (
                        <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                          {[ev.assist && `Asist: ${ev.assist}`, ev.detail]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                    </div>
                    <span className="text-[11px] text-neutral-400 shrink-0 pt-0.5">
                      {ev.side === 'home' ? 'Ev' : ev.side === 'away' ? 'Dep' : ''}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="py-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
                Henüz kayıtlı maç olayı bulunmuyor.
              </p>
            )}
          </div>
        )}

        {!loading && !error && tab === 'stats' && (
          <div className="p-5 space-y-4">
            {details && details.stats.length > 0 ? (
              details.stats.map((st) => (
                <div key={st.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono tabular-nums font-semibold text-neutral-900 dark:text-white w-14">
                      {st.home}
                    </span>
                    <span className="text-neutral-600 dark:text-neutral-400 text-center flex-1">
                      {st.label}
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-neutral-900 dark:text-white w-14 text-right">
                      {st.away}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full overflow-hidden flex bg-neutral-100 dark:bg-neutral-800 gap-0.5">
                    <div
                      className="h-full bg-[#137a4b] dark:bg-emerald-500"
                      style={{ width: `${st.homePct}%` }}
                    />
                    <div
                      className="h-full bg-neutral-400 dark:bg-neutral-600"
                      style={{ width: `${st.awayPct}%` }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <p className="py-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
                Bu maç için istatistik verisi henüz paylaşılmadı.
              </p>
            )}
          </div>
        )}

        {!loading && !error && tab === 'lineups' && (
          <div className="p-4">
            {lineups && (lineups.home || lineups.away) ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                {[lineups.home, lineups.away].map((team, idx) =>
                  team ? (
                    <div key={team.name + idx} className="space-y-3">
                      <div className="border-b border-neutral-200 dark:border-neutral-800 pb-2">
                        <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                          {team.name}
                        </h3>
                        <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                          {[team.formation && `Diziliş: ${team.formation}`, team.coach && `T.D.: ${team.coach}`]
                            .filter(Boolean)
                            .join(' · ') || 'İlk 11'}
                        </p>
                      </div>
                      <ul className="space-y-1.5">
                        {team.starting.map((player, pIdx) => (
                          <li
                            key={`${player.id || player.name}-${pIdx}`}
                            className="flex items-center gap-2 text-xs py-1"
                          >
                            <span className="font-mono tabular-nums text-neutral-400 w-5 text-right shrink-0">
                              {player.number || '—'}
                            </span>
                            <span className="text-neutral-900 dark:text-neutral-100 font-medium truncate">
                              {player.name}
                            </span>
                            {player.position && (
                              <span className="ml-auto text-[11px] text-neutral-400 shrink-0">
                                {player.position}
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                      {team.substitutes.length > 0 && (
                        <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800">
                          <h4 className="text-xs font-medium text-neutral-500 dark:text-neutral-400 mb-2">
                            Yedekler
                          </h4>
                          <ul className="space-y-1">
                            {team.substitutes.map((player, sIdx) => (
                              <li
                                key={`sub-${player.id || player.name}-${sIdx}`}
                                className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-400 py-0.5"
                              >
                                <span className="font-mono tabular-nums text-neutral-400 w-5 text-right shrink-0">
                                  {player.number || '—'}
                                </span>
                                <span className="truncate">{player.name}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  ) : null
                )}
              </div>
            ) : (
              <p className="py-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
                Bu maç için kadro bilgisi henüz açıklanmadı.
              </p>
            )}
          </div>
        )}

        {!loading && !error && tab === 'h2h' && (
          <div className="p-4 space-y-5">
            {h2h && h2h.matches.length > 0 && (
              <>
                <div className="grid grid-cols-3 border border-neutral-200 dark:border-neutral-800 rounded-md divide-x divide-neutral-200 dark:divide-neutral-800 text-center py-3">
                  <div>
                    <span className="block font-mono tabular-nums text-lg font-bold text-neutral-950 dark:text-white">
                      {h2h.summary.homeWins}
                    </span>
                    <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      Ev Gal.
                    </span>
                  </div>
                  <div>
                    <span className="block font-mono tabular-nums text-lg font-bold text-neutral-700 dark:text-neutral-300">
                      {h2h.summary.draws}
                    </span>
                    <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      Beraberlik
                    </span>
                  </div>
                  <div>
                    <span className="block font-mono tabular-nums text-lg font-bold text-neutral-950 dark:text-white">
                      {h2h.summary.awayWins}
                    </span>
                    <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
                      Dep Gal.
                    </span>
                  </div>
                </div>

                <ul className="divide-y divide-neutral-100 dark:divide-neutral-800/70">
                  {h2h.matches.map((hm) => (
                    <li key={hm.id} className="py-2.5 text-xs space-y-1">
                      <div className="text-neutral-400 flex items-center gap-1.5">
                        <span className="font-mono tabular-nums">{hm.date}</span>
                        {hm.league && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{hm.league}</span>
                          </>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="text-neutral-900 dark:text-neutral-100 truncate">
                          {hm.homeName} — {hm.awayName}
                        </span>
                        <span className="font-mono tabular-nums font-semibold text-neutral-950 dark:text-white shrink-0">
                          {hm.homeScore !== null && hm.awayScore !== null
                            ? `${hm.homeScore} - ${hm.awayScore}`
                            : '—'}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {h2h && h2h.teamForms && h2h.teamForms.length > 0 && (
              <div className="space-y-5">
                {h2h.teamForms.map((tf) => (
                  <div key={tf.teamName} className="space-y-2">
                    <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-2">
                      <h3 className="text-sm font-semibold text-neutral-950 dark:text-white">
                        {tf.teamName}
                      </h3>
                      <span className="text-xs text-neutral-500 dark:text-neutral-400">
                        Son {tf.matches.length} maç
                      </span>
                    </div>
                    <ul className="divide-y divide-neutral-100 dark:divide-neutral-800/70">
                      {tf.matches.map((fm) => {
                        const resMeta =
                          fm.result === 'W'
                            ? { text: 'G', cls: 'bg-[#137a4b] text-white' }
                            : fm.result === 'D'
                            ? { text: 'B', cls: 'bg-neutral-400 dark:bg-neutral-600 text-white' }
                            : fm.result === 'L'
                            ? { text: 'M', cls: 'bg-[#d92b3a] text-white' }
                            : null;
                        return (
                          <li key={fm.id} className="py-2 flex items-center gap-2.5 text-xs">
                            <span className="font-mono tabular-nums text-neutral-400 shrink-0 w-[72px]">
                              {fm.date}
                            </span>
                            <span className="flex-1 min-w-0 truncate text-neutral-800 dark:text-neutral-200">
                              {fm.homeName} — {fm.awayName}
                            </span>
                            <span className="font-mono tabular-nums font-semibold text-neutral-950 dark:text-white shrink-0">
                              {fm.homeScore !== null && fm.awayScore !== null
                                ? `${fm.homeScore}-${fm.awayScore}`
                                : '—'}
                            </span>
                            {resMeta && (
                              <span
                                className={`w-5 h-5 rounded-sm text-[10px] font-bold inline-flex items-center justify-center shrink-0 ${resMeta.cls}`}
                              >
                                {resMeta.text}
                              </span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            )}

            {(!h2h ||
              (h2h.matches.length === 0 &&
                (!h2h.teamForms || h2h.teamForms.length === 0))) && (
              <p className="py-10 text-center text-sm text-neutral-500 dark:text-neutral-400">
                İkili rekabet veya form geçmişi bulunamadı.
              </p>
            )}
          </div>
        )}

        {!loading && !error && tab === 'standings' && (
          <div>
            {!match.leagueId || match.leagueId === 'other' ? (
              <p className="py-10 px-4 text-center text-sm text-neutral-500 dark:text-neutral-400">
                Bu karşılaşma için lig puan durumu bilgisi mevcut değil.
              </p>
            ) : standings ? (
              <StandingsTable
                rows={standings.rows}
                highlightTeamIds={[match.home.id, match.away.id]}
                onSelectTeam={onSelectTeam}
                favoriteTeamIds={favoriteTeamIds}
                onToggleFavoriteTeam={onToggleFavoriteTeam}
              />
            ) : (
              <p className="py-10 px-4 text-center text-sm text-neutral-500 dark:text-neutral-400">
                Puan durumu yükleniyor…
              </p>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
