import { Star } from 'lucide-react';
import type { MatchSummary } from '../types/football';
import { TeamLogo } from './TeamLogo';

interface MatchRowProps {
  match: MatchSummary;
  isFavorite: boolean;
  isSelected: boolean;
  showDate?: boolean;
  onToggleFavorite: (matchId: string) => void;
  onSelect: (match: MatchSummary) => void;
}

function formatShortDateTr(dateIso?: string | null): string | null {
  if (!dateIso || !/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return null;
  const [y, m, d] = dateIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  return new Intl.DateTimeFormat('tr-TR', {
    day: '2-digit',
    month: 'short',
    timeZone: 'UTC',
  })
    .format(dt)
    .replace('.', '');
}

export function MatchRow({
  match,
  isFavorite,
  isSelected,
  showDate = false,
  onToggleFavorite,
  onSelect,
}: MatchRowProps) {
  const isLive = match.status === 'live';
  const isHT = match.status === 'ht';
  const isFinished = match.status === 'ft';
  const hasScore = match.score.home !== null && match.score.away !== null;
  const homeWon =
    hasScore &&
    (match.score.home ?? 0) > (match.score.away ?? 0) &&
    (isFinished || isLive || isHT);
  const awayWon =
    hasScore &&
    (match.score.away ?? 0) > (match.score.home ?? 0) &&
    (isFinished || isLive || isHT);

  const shortDate = showDate ? formatShortDateTr(match.matchDate) : null;
  const htText =
    match.score.htHome !== null &&
    match.score.htHome !== undefined &&
    match.score.htAway !== null &&
    match.score.htAway !== undefined
      ? `İY ${match.score.htHome}-${match.score.htAway}`
      : null;

  return (
    <div
      className={`group flex items-center gap-2 sm:gap-3 px-3 sm:px-4 min-h-[56px] py-2 border-b last:border-b-0 border-neutral-100 dark:border-neutral-800/70 transition-colors ${
        isSelected
          ? 'bg-[#e6f2ec]/70 dark:bg-emerald-950/30'
          : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/40'
      }`}
    >
      <button
        type="button"
        onClick={() => onToggleFavorite(match.id)}
        aria-label={isFavorite ? 'Favorilerden çıkar' : 'Favorilere ekle'}
        aria-pressed={isFavorite}
        className={`w-9 h-9 inline-flex items-center justify-center rounded-md shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#137a4b] ${
          isFavorite
            ? 'text-amber-500'
            : 'text-neutral-300 dark:text-neutral-600 hover:text-amber-500'
        }`}
      >
        <Star
          className="w-4 h-4"
          fill={isFavorite ? 'currentColor' : 'none'}
          aria-hidden="true"
        />
      </button>

      <button
        type="button"
        onClick={() => onSelect(match)}
        className="flex-1 min-w-0 flex items-center gap-3 sm:gap-4 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#137a4b] rounded-sm py-1"
      >
        <div className="w-[56px] sm:w-[66px] shrink-0 flex flex-col items-start">
          {shortDate && (
            <span className="font-mono tabular-nums text-[10px] text-neutral-500 dark:text-neutral-400 leading-tight mb-0.5 whitespace-nowrap">
              {shortDate}
            </span>
          )}
          {isLive ? (
            <span className="inline-flex items-center gap-1.5 font-mono tabular-nums text-xs font-semibold text-[#d92b3a]">
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-[#d92b3a] animate-pulse"
              />
              {match.statusText}
            </span>
          ) : isHT ? (
            <span className="font-mono text-xs font-semibold text-amber-600 dark:text-amber-400">
              {match.statusText}
            </span>
          ) : isFinished ? (
            <span className="font-mono text-xs font-medium text-neutral-500 dark:text-neutral-400">
              {match.statusText}
            </span>
          ) : (
            <span className="font-mono tabular-nums text-xs font-medium text-neutral-700 dark:text-neutral-300">
              {match.statusText}
            </span>
          )}
          {!shortDate && htText && (
            <span className="font-mono tabular-nums text-[11px] text-neutral-400 dark:text-neutral-500 mt-0.5 whitespace-nowrap">
              {htText}
            </span>
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <TeamLogo src={match.home.logo} name={match.home.name} size="sm" />
              <span
                className={`text-sm truncate ${
                  homeWon
                    ? 'font-semibold text-neutral-950 dark:text-white'
                    : isFinished && awayWon
                    ? 'font-normal text-neutral-500 dark:text-neutral-400'
                    : 'font-medium text-neutral-900 dark:text-neutral-100'
                }`}
              >
                {match.home.name}
              </span>
              {(match.redCards?.home ?? 0) > 0 && (
                <span
                  title="Kırmızı kart"
                  aria-label={`${match.redCards?.home} kırmızı kart`}
                  className="w-2 h-3 rounded-[1px] bg-[#d92b3a] inline-block shrink-0"
                />
              )}
            </div>
            <span
              className={`font-mono tabular-nums text-sm w-6 text-right shrink-0 ${
                isLive
                  ? 'font-bold text-[#d92b3a]'
                  : homeWon
                  ? 'font-bold text-neutral-950 dark:text-white'
                  : 'font-medium text-neutral-700 dark:text-neutral-300'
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
                  awayWon
                    ? 'font-semibold text-neutral-950 dark:text-white'
                    : isFinished && homeWon
                    ? 'font-normal text-neutral-500 dark:text-neutral-400'
                    : 'font-medium text-neutral-900 dark:text-neutral-100'
                }`}
              >
                {match.away.name}
              </span>
              {(match.redCards?.away ?? 0) > 0 && (
                <span
                  title="Kırmızı kart"
                  aria-label={`${match.redCards?.away} kırmızı kart`}
                  className="w-2 h-3 rounded-[1px] bg-[#d92b3a] inline-block shrink-0"
                />
              )}
            </div>
            <span
              className={`font-mono tabular-nums text-sm w-6 text-right shrink-0 ${
                isLive
                  ? 'font-bold text-[#d92b3a]'
                  : awayWon
                  ? 'font-bold text-neutral-950 dark:text-white'
                  : 'font-medium text-neutral-700 dark:text-neutral-300'
              }`}
            >
              {hasScore ? match.score.away : '—'}
            </span>
          </div>
        </div>
      </button>
    </div>
  );
}
