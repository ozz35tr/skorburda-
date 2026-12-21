import { ArrowUpRight } from 'lucide-react';
import type {
  MatchSummary,
  TeamFixturesPayload,
  TeamSplitRecord,
} from '../types/football';
import { TeamLogo } from './TeamLogo';

interface TeamStatsPanelProps {
  data: TeamFixturesPayload;
  onSelectMatch?: (match: MatchSummary) => void;
}

function formTile(res: 'W' | 'D' | 'L'): { letter: string; cls: string; title: string } {
  if (res === 'W') {
    return { letter: 'G', cls: 'bg-[#137a4b] text-white', title: 'Galibiyet' };
  }
  if (res === 'D') {
    return {
      letter: 'B',
      cls: 'bg-neutral-400 dark:bg-neutral-600 text-white',
      title: 'Beraberlik',
    };
  }
  return { letter: 'M', cls: 'bg-[#d92b3a] text-white', title: 'Mağlubiyet' };
}

function formatShortDate(dateIso?: string | null): string {
  if (!dateIso || !/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) return '—';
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

function SplitBar({ label, split }: { label: string; split: TeamSplitRecord }) {
  const total = Math.max(split.played, 1);
  const wPct = (split.won / total) * 100;
  const dPct = (split.drawn / total) * 100;
  const lPct = (split.lost / total) * 100;
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-medium text-neutral-900 dark:text-neutral-100">{label}</span>
        <div className="flex items-center gap-2 font-mono tabular-nums text-neutral-600 dark:text-neutral-400">
          <span>
            {split.played} O
          </span>
          <span className="text-neutral-300 dark:text-neutral-600" aria-hidden="true">
            ·
          </span>
          <span>
            <span className="text-[#137a4b] dark:text-emerald-400 font-semibold">
              {split.won}G
            </span>{' '}
            {split.drawn}B{' '}
            <span className="text-[#d92b3a] dark:text-rose-400 font-semibold">
              {split.lost}M
            </span>
          </span>
          <span className="text-neutral-300 dark:text-neutral-600 hidden sm:inline" aria-hidden="true">
            ·
          </span>
          <span className="hidden sm:inline">
            {split.goalsFor}:{split.goalsAgainst}
          </span>
        </div>
      </div>
      <div className="h-2 w-full rounded-full overflow-hidden flex bg-neutral-100 dark:bg-neutral-800 gap-px">
        {wPct > 0 && (
          <div className="h-full bg-[#137a4b] dark:bg-emerald-500" style={{ width: `${wPct}%` }} />
        )}
        {dPct > 0 && (
          <div className="h-full bg-neutral-400 dark:bg-neutral-500" style={{ width: `${dPct}%` }} />
        )}
        {lPct > 0 && (
          <div className="h-full bg-[#d92b3a] dark:bg-rose-500" style={{ width: `${lPct}%` }} />
        )}
      </div>
    </div>
  );
}

export function TeamStatsPanel({ data, onSelectMatch }: TeamStatsPanelProps) {
  const stats = data.stats;
  const nextMatch = data.upcoming[0] ?? null;

  if (!stats) {
    return (
      <div className="p-8 text-center text-sm text-neutral-500 dark:text-neutral-400">
        Bu takım için istatistik verisi henüz bulunmuyor.
      </div>
    );
  }

  const season = stats.seasonAll;
  const cleanSheetPct =
    season.played > 0 ? Math.round((season.cleanSheets / season.played) * 100) : 0;
  const bttsPct =
    season.played > 0 ? Math.round((season.btts / season.played) * 100) : 0;
  const ftsPct =
    season.played > 0 ? Math.round((season.failedToScore / season.played) * 100) : 0;

  return (
    <div className="p-4 sm:p-5 space-y-5">
      <div className="grid grid-cols-2 sm:grid-cols-4 border border-neutral-200 dark:border-neutral-800 rounded-md divide-y sm:divide-y-0 sm:divide-x divide-neutral-200 dark:divide-neutral-800">
        <div className="p-3 sm:p-3.5">
          <span className="block text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
            {stats.rank ? 'Lig Sırası / Puan' : 'Oynanan / Gal.'}
          </span>
          <span className="mt-1 block font-mono tabular-nums text-lg font-bold text-neutral-950 dark:text-white">
            {stats.rank && stats.points !== null
              ? `${stats.rank}. · ${stats.points}P`
              : `${stats.played} · ${stats.won}G`}
          </span>
          {stats.leagueName && (
            <span className="block text-[11px] text-neutral-400 dark:text-neutral-500 truncate mt-0.5">
              {stats.leagueName}
            </span>
          )}
        </div>

        <div className="p-3 sm:p-3.5 border-l sm:border-l-0 border-neutral-200 dark:border-neutral-800">
          <span className="block text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
            Lig Derecesi
          </span>
          <span className="mt-1 block font-mono tabular-nums text-lg font-bold text-neutral-950 dark:text-white">
            {stats.won}G {stats.drawn}B {stats.lost}M
          </span>
          <span className="block text-[11px] font-mono tabular-nums text-neutral-400 dark:text-neutral-500 mt-0.5">
            {stats.played} maç · %{stats.winRatePct} gal.
          </span>
        </div>

        <div className="p-3 sm:p-3.5">
          <span className="block text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
            Averaj (A:Y)
          </span>
          <span
            className={`mt-1 block font-mono tabular-nums text-lg font-bold ${
              stats.goalDiff > 0
                ? 'text-[#137a4b] dark:text-emerald-400'
                : stats.goalDiff < 0
                ? 'text-[#d92b3a] dark:text-rose-400'
                : 'text-neutral-950 dark:text-white'
            }`}
          >
            {stats.goalDiff > 0 ? `+${stats.goalDiff}` : stats.goalDiff}
          </span>
          <span className="block text-[11px] font-mono tabular-nums text-neutral-400 dark:text-neutral-500 mt-0.5">
            {stats.goalsFor} atılan · {stats.goalsAgainst} yenen
          </span>
        </div>

        <div className="p-3 sm:p-3.5 border-l sm:border-l-0 border-neutral-200 dark:border-neutral-800">
          <span className="block text-[11px] font-medium text-neutral-500 dark:text-neutral-400">
            {stats.ppg !== null ? 'Maç Başı Puan' : 'Maç Başı Gol'}
          </span>
          <span className="mt-1 block font-mono tabular-nums text-lg font-bold text-neutral-950 dark:text-white">
            {stats.ppg !== null
              ? stats.ppg.toFixed(2).replace('.', ',')
              : stats.avgGoalsFor.toFixed(2).replace('.', ',')}
          </span>
          <span className="block text-[11px] font-mono tabular-nums text-neutral-400 dark:text-neutral-500 mt-0.5">
            {stats.avgGoalsFor.toFixed(2).replace('.', ',')} at. /{' '}
            {stats.avgGoalsAgainst.toFixed(2).replace('.', ',')} yen.
          </span>
        </div>
      </div>

      {season.form.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 py-3 border-y border-neutral-100 dark:border-neutral-800/80">
          <div>
            <span className="block text-xs font-semibold text-neutral-900 dark:text-neutral-100">
              Son {season.form.length} Maç Formu
            </span>
            {season.streakLabel && (
              <span className="block text-[11px] text-neutral-500 dark:text-neutral-400 mt-0.5">
                {season.streakLabel} (tüm kulvarlar)
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {season.form.map((res, idx) => {
              const info = formTile(res);
              return (
                <span
                  key={`${data.teamId}-form-${idx}`}
                  title={info.title}
                  className={`w-7 h-7 rounded-sm text-xs font-bold inline-flex items-center justify-center ${info.cls}`}
                >
                  {info.letter}
                </span>
              );
            })}
          </div>
        </div>
      )}

      {(stats.home || stats.away) && (
        <div className="space-y-3">
          <h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
            İç Saha ve Deplasman Dengesi
          </h3>
          <div className="space-y-3">
            {stats.home && <SplitBar label="İç Saha" split={stats.home} />}
            {stats.away && <SplitBar label="Deplasman" split={stats.away} />}
          </div>
        </div>
      )}

      {season.played > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
              Gol ve Savunma Özeti
            </h3>
            <span className="text-[11px] text-neutral-400 dark:text-neutral-500 font-mono tabular-nums">
              {season.played} resmi/hazırlık maçı
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div className="p-3 rounded-md bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200/70 dark:border-neutral-800">
              <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">
                Maç başı gol
              </span>
              <span className="mt-0.5 block font-mono tabular-nums text-base font-bold text-neutral-950 dark:text-white">
                {season.avgGoalsFor.toFixed(2).replace('.', ',')}
              </span>
              <span className="block text-[11px] font-mono tabular-nums text-neutral-400">
                Toplam {season.goalsFor} gol
              </span>
            </div>

            <div className="p-3 rounded-md bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200/70 dark:border-neutral-800">
              <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">
                Maç başı yenen
              </span>
              <span className="mt-0.5 block font-mono tabular-nums text-base font-bold text-neutral-950 dark:text-white">
                {season.avgGoalsAgainst.toFixed(2).replace('.', ',')}
              </span>
              <span className="block text-[11px] font-mono tabular-nums text-neutral-400">
                Toplam {season.goalsAgainst} gol
              </span>
            </div>

            <div className="p-3 rounded-md bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200/70 dark:border-neutral-800">
              <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">
                Gol yemediği maç
              </span>
              <span className="mt-0.5 block font-mono tabular-nums text-base font-bold text-[#137a4b] dark:text-emerald-400">
                {season.cleanSheets}
              </span>
              <span className="block text-[11px] font-mono tabular-nums text-neutral-400">
                Maçların %{cleanSheetPct}’i
              </span>
            </div>

            <div className="p-3 rounded-md bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200/70 dark:border-neutral-800">
              <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">
                Karşılıklı gol (KG)
              </span>
              <span className="mt-0.5 block font-mono tabular-nums text-base font-bold text-neutral-950 dark:text-white">
                {season.btts}
              </span>
              <span className="block text-[11px] font-mono tabular-nums text-neutral-400">
                Maçların %{bttsPct}’i
              </span>
            </div>

            <div className="p-3 rounded-md bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200/70 dark:border-neutral-800">
              <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">
                Gol atamadığı maç
              </span>
              <span className="mt-0.5 block font-mono tabular-nums text-base font-bold text-neutral-950 dark:text-white">
                {season.failedToScore}
              </span>
              <span className="block text-[11px] font-mono tabular-nums text-neutral-400">
                Maçların %{ftsPct}’i
              </span>
            </div>

            <div className="p-3 rounded-md bg-neutral-50 dark:bg-neutral-900/60 border border-neutral-200/70 dark:border-neutral-800">
              <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">
                Toplam karne
              </span>
              <span className="mt-0.5 block font-mono tabular-nums text-base font-bold text-neutral-950 dark:text-white">
                {season.won}G-{season.drawn}B-{season.lost}M
              </span>
              <span className="block text-[11px] font-mono tabular-nums text-neutral-400">
                Tüm kulvarlar
              </span>
            </div>
          </div>
        </div>
      )}

      {(season.biggestWin || season.heaviestLoss) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {season.biggestWin && (
            <div className="px-3.5 py-2.5 rounded-md border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0">
                <span className="block text-[11px] text-neutral-400 dark:text-neutral-500">
                  En farklı galibiyet
                </span>
                <span className="block font-medium text-neutral-900 dark:text-neutral-100 truncate mt-0.5">
                  {season.biggestWin.isHome ? 'vs' : '@'} {season.biggestWin.opponent}
                </span>
              </div>
              <div className="text-right shrink-0">
                <span className="block font-mono tabular-nums text-sm font-bold text-[#137a4b] dark:text-emerald-400">
                  {season.biggestWin.score}
                </span>
                {season.biggestWin.date && (
                  <span className="block text-[10px] font-mono text-neutral-400">
                    {formatShortDate(season.biggestWin.date)}
                  </span>
                )}
              </div>
            </div>
          )}

          {season.heaviestLoss && (
            <div className="px-3.5 py-2.5 rounded-md border border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0">
                <span className="block text-[11px] text-neutral-400 dark:text-neutral-500">
                  En farklı mağlubiyet
                </span>
                <span className="block font-medium text-neutral-900 dark:text-neutral-100 truncate mt-0.5">
                  {season.heaviestLoss.isHome ? 'vs' : '@'} {season.heaviestLoss.opponent}
                </span>
              </div>
              <div className="text-right shrink-0">
                <span className="block font-mono tabular-nums text-sm font-bold text-[#d92b3a] dark:text-rose-400">
                  {season.heaviestLoss.score}
                </span>
                {season.heaviestLoss.date && (
                  <span className="block text-[10px] font-mono text-neutral-400">
                    {formatShortDate(season.heaviestLoss.date)}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {nextMatch && (
        <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800/80">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
              Sıradaki Maç
            </h3>
            <span className="text-[11px] text-neutral-400 dark:text-neutral-500">
              {nextMatch.leagueName}
            </span>
          </div>
          {onSelectMatch && nextMatch.canOpenDetails !== false ? (
            <button
              type="button"
              onClick={() => onSelectMatch(nextMatch)}
              className="w-full p-3 rounded-md border border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800/40 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-14 shrink-0 font-mono tabular-nums text-xs">
                  <span className="block font-semibold text-neutral-900 dark:text-white">
                    {formatShortDate(nextMatch.matchDate)}
                  </span>
                  <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">
                    {nextMatch.status === 'live' ? nextMatch.statusText : nextMatch.kickoffTime || 'Planlı'}
                  </span>
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 min-w-0 text-sm">
                    <TeamLogo src={nextMatch.home.logo} name={nextMatch.home.name} size="sm" />
                    <span className="truncate font-medium text-neutral-900 dark:text-neutral-100">
                      {nextMatch.home.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 min-w-0 text-sm">
                    <TeamLogo src={nextMatch.away.logo} name={nextMatch.away.name} size="sm" />
                    <span className="truncate font-medium text-neutral-900 dark:text-neutral-100">
                      {nextMatch.away.name}
                    </span>
                  </div>
                </div>
              </div>
              <ArrowUpRight className="w-4 h-4 text-neutral-400 shrink-0" aria-hidden="true" />
            </button>
          ) : (
            <div className="p-3 rounded-md border border-neutral-200 dark:border-neutral-800 flex items-center gap-3 text-sm">
              <div className="w-14 shrink-0 font-mono tabular-nums text-xs">
                <span className="block font-semibold text-neutral-900 dark:text-white">
                  {formatShortDate(nextMatch.matchDate)}
                </span>
                <span className="block text-[11px] text-neutral-500 dark:text-neutral-400">
                  {nextMatch.kickoffTime || 'Planlı'}
                </span>
              </div>
              <span className="truncate font-medium text-neutral-900 dark:text-neutral-100">
                {nextMatch.home.name} — {nextMatch.away.name}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
