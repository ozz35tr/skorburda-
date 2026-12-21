import { Star } from 'lucide-react';
import type { StandingRow, TeamSummary } from '../types/football';
import { TeamLogo } from './TeamLogo';

interface StandingsTableProps {
  rows: StandingRow[];
  highlightTeamIds?: string[];
  onSelectTeam?: (team: TeamSummary) => void;
  favoriteTeamIds?: Set<string>;
  onToggleFavoriteTeam?: (team: TeamSummary) => void;
}

function getFormLabel(char: string): { letter: string; cls: string } {
  const upper = char.toUpperCase();
  if (upper === 'W' || upper === 'G') {
    return {
      letter: 'G',
      cls: 'bg-[#137a4b] text-white',
    };
  }
  if (upper === 'D' || upper === 'B') {
    return {
      letter: 'B',
      cls: 'bg-neutral-400 dark:bg-neutral-600 text-white',
    };
  }
  return {
    letter: 'M',
    cls: 'bg-[#d92b3a] text-white',
  };
}

export function StandingsTable({
  rows,
  highlightTeamIds = [],
  onSelectTeam,
  favoriteTeamIds,
  onToggleFavoriteTeam,
}: StandingsTableProps) {
  if (rows.length === 0) {
    return (
      <div className="p-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
        Bu lig için puan durumu verisi bulunamadı.
      </div>
    );
  }

  const highlightSet = new Set(highlightTeamIds.filter(Boolean));

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse text-sm">
        <thead>
          <tr className="border-b border-neutral-200 dark:border-neutral-800 text-[12px] font-medium text-neutral-500 dark:text-neutral-400">
            <th className="py-2.5 pl-4 pr-2 w-10">#</th>
            <th className="py-2.5 px-2">Takım</th>
            <th className="py-2.5 px-2 text-right w-10">O</th>
            <th className="py-2.5 px-2 text-right w-10">G</th>
            <th className="py-2.5 px-2 text-right w-10">B</th>
            <th className="py-2.5 px-2 text-right w-10">M</th>
            <th className="py-2.5 px-2 text-right w-16 hidden sm:table-cell">A:Y</th>
            <th className="py-2.5 px-2 text-right w-12">AV</th>
            <th className="py-2.5 px-2 text-right w-12 font-semibold text-neutral-900 dark:text-white">
              P
            </th>
            <th className="py-2.5 pl-2 pr-4 text-right hidden md:table-cell w-28">
              Form
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const isHighlighted = highlightSet.has(row.teamId);
            return (
              <tr
                key={`${row.rank}-${row.teamId || row.teamName}`}
                className={`border-b last:border-b-0 border-neutral-100 dark:border-neutral-800/70 transition-colors ${
                  isHighlighted
                    ? 'bg-[#e6f2ec]/70 dark:bg-emerald-950/30'
                    : 'hover:bg-neutral-50 dark:hover:bg-neutral-800/35'
                }`}
              >
                <td className="py-2.5 pl-4 pr-2 font-mono tabular-nums text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                  {row.rank}
                </td>
                <td className="py-2.5 px-2">
                  <div className="flex items-center gap-1.5 min-w-[140px] max-w-full">
                    {onToggleFavoriteTeam && /^\d+$/.test(row.teamId) && (
                      <button
                        type="button"
                        onClick={() =>
                          onToggleFavoriteTeam({
                            id: row.teamId,
                            name: row.teamName,
                            logo: row.teamLogo,
                          })
                        }
                        aria-label={
                          favoriteTeamIds?.has(row.teamId)
                            ? `${row.teamName} favorilerden çıkar`
                            : `${row.teamName} favorilere ekle`
                        }
                        aria-pressed={Boolean(favoriteTeamIds?.has(row.teamId))}
                        className={`p-1 rounded-sm shrink-0 transition-colors cursor-pointer ${
                          favoriteTeamIds?.has(row.teamId)
                            ? 'text-amber-500'
                            : 'text-neutral-300 dark:text-neutral-600 hover:text-amber-500'
                        }`}
                      >
                        <Star
                          className="w-3.5 h-3.5"
                          fill={favoriteTeamIds?.has(row.teamId) ? 'currentColor' : 'none'}
                          aria-hidden="true"
                        />
                      </button>
                    )}
                    {onSelectTeam && /^\d+$/.test(row.teamId) ? (
                      <button
                        type="button"
                        onClick={() =>
                          onSelectTeam({
                            id: row.teamId,
                            name: row.teamName,
                            logo: row.teamLogo,
                          })
                        }
                        title={`${row.teamName} fikstürünü gör`}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#137a4b] rounded-sm"
                      >
                        <TeamLogo src={row.teamLogo} name={row.teamName} size="sm" />
                        <span className="truncate font-medium text-neutral-900 dark:text-neutral-100 group-hover:text-[#137a4b] dark:group-hover:text-emerald-400 group-hover:underline">
                          {row.teamName}
                        </span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <TeamLogo src={row.teamLogo} name={row.teamName} size="sm" />
                        <span className="truncate font-medium text-neutral-900 dark:text-neutral-100">
                          {row.teamName}
                        </span>
                      </div>
                    )}
                  </div>
                </td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-xs text-neutral-600 dark:text-neutral-400">
                  {row.played}
                </td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-xs text-neutral-600 dark:text-neutral-400">
                  {row.won}
                </td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-xs text-neutral-600 dark:text-neutral-400">
                  {row.drawn}
                </td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-xs text-neutral-600 dark:text-neutral-400">
                  {row.lost}
                </td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-xs text-neutral-500 dark:text-neutral-400 hidden sm:table-cell">
                  {row.goalsFor}:{row.goalsAgainst}
                </td>
                <td
                  className={`py-2.5 px-2 text-right font-mono tabular-nums text-xs ${
                    row.goalDiff > 0
                      ? 'text-[#137a4b] dark:text-emerald-400'
                      : row.goalDiff < 0
                      ? 'text-[#d92b3a] dark:text-rose-400'
                      : 'text-neutral-500'
                  }`}
                >
                  {row.goalDiff > 0 ? `+${row.goalDiff}` : row.goalDiff}
                </td>
                <td className="py-2.5 px-2 text-right font-mono tabular-nums text-sm font-bold text-neutral-950 dark:text-white">
                  {row.points}
                </td>
                <td className="py-2.5 pl-2 pr-4 hidden md:table-cell">
                  {row.form && row.form.length > 0 ? (
                    <div className="flex items-center justify-end gap-1">
                      {row.form.map((f, idx) => {
                        const info = getFormLabel(f);
                        return (
                          <span
                            key={`${row.teamName}-f-${idx}`}
                            title={
                              info.letter === 'G'
                                ? 'Galibiyet'
                                : info.letter === 'B'
                                ? 'Beraberlik'
                                : 'Mağlubiyet'
                            }
                            className={`w-4 h-4 rounded-sm text-[10px] font-semibold inline-flex items-center justify-center ${info.cls}`}
                          >
                            {info.letter}
                          </span>
                        );
                      })}
                    </div>
                  ) : (
                    <span className="block text-right text-xs text-neutral-400">—</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
