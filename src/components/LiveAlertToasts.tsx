import { Bell, CircleDot, Play, X } from 'lucide-react';
import type { MatchSummary } from '../types/football';

export interface ToastAlertItem {
  id: string;
  kind: 'goal' | 'kickoff' | 'info' | 'warn';
  title: string;
  body: string;
  match?: MatchSummary;
}

interface LiveAlertToastsProps {
  items: ToastAlertItem[];
  onDismiss: (id: string) => void;
  onSelectMatch: (match: MatchSummary) => void;
}

export function LiveAlertToasts({
  items,
  onDismiss,
  onSelectMatch,
}: LiveAlertToastsProps) {
  if (items.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Canlı bildirimler"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:bottom-5 sm:w-[360px] z-50 flex flex-col gap-2 pointer-events-none pb-[env(safe-area-inset-bottom)]"
    >
      {items.map((item) => {
        const isGoal = item.kind === 'goal';
        const isKickoff = item.kind === 'kickoff';
        const icon = isGoal ? (
          <CircleDot
            className="w-4 h-4 text-[#137a4b] dark:text-emerald-400 shrink-0 mt-0.5"
            aria-hidden="true"
          />
        ) : isKickoff ? (
          <Play
            className="w-4 h-4 text-[#d92b3a] shrink-0 mt-0.5"
            aria-hidden="true"
          />
        ) : (
          <Bell
            className={`w-4 h-4 shrink-0 mt-0.5 ${
              item.kind === 'warn'
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-[#137a4b] dark:text-emerald-400'
            }`}
            aria-hidden="true"
          />
        );

        const content = (
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            {icon}
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-neutral-950 dark:text-white leading-tight">
                {item.title}
              </p>
              <p className="text-xs text-neutral-600 dark:text-neutral-300 mt-0.5 leading-snug">
                {item.body}
              </p>
            </div>
          </div>
        );

        return (
          <div
            key={item.id}
            className={`pointer-events-auto bg-white dark:bg-[#11161b] border rounded-lg shadow-lg p-3.5 flex items-start gap-2 transition-colors ${
              isGoal
                ? 'border-[#137a4b]/50 dark:border-emerald-700'
                : isKickoff
                ? 'border-[#d92b3a]/40 dark:border-rose-800'
                : 'border-neutral-200 dark:border-neutral-700'
            }`}
          >
            {item.match ? (
              <button
                type="button"
                onClick={() => {
                  onSelectMatch(item.match as MatchSummary);
                  onDismiss(item.id);
                }}
                className="flex-1 min-w-0 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#137a4b] rounded-sm"
              >
                {content}
              </button>
            ) : (
              content
            )}
            <button
              type="button"
              onClick={() => onDismiss(item.id)}
              aria-label="Bildirimi kapat"
              className="p-1 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 rounded-sm shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
