import type { MatchStatus, MatchSummary } from '../types/football';

export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export interface MatchSnapshot {
  status: MatchStatus;
  homeScore: number | null;
  awayScore: number | null;
}

export interface MatchAlertEvent {
  id: string;
  kind: 'goal' | 'kickoff';
  title: string;
  body: string;
  match: MatchSummary;
}

export function getNotificationPermission(): NotificationPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission || 'denied';
  }
}

export function sendBrowserNotification(
  title: string,
  body: string,
  options?: { tag?: string; icon?: string }
): boolean {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }
  try {
    const safeIcon =
      options?.icon && /^https?:\/\//i.test(options.icon) ? options.icon : undefined;
    const notif = new Notification(title, {
      body,
      tag: options?.tag,
      icon: safeIcon,
      lang: 'tr',
    });
    notif.onclick = () => {
      try {
        window.focus();
      } catch {
        // ignore focus errors
      }
      notif.close();
    };
    window.setTimeout(() => {
      try {
        notif.close();
      } catch {
        // ignore
      }
    }, 6000);
    return true;
  } catch {
    // Some mobile browsers / sandboxed iframes restrict direct Notification construction
    return false;
  }
}

export function buildMatchSnapshotMap(matches: MatchSummary[]): Map<string, MatchSnapshot> {
  const map = new Map<string, MatchSnapshot>();
  for (const m of matches) {
    map.set(m.id, {
      status: m.status,
      homeScore: m.score.home,
      awayScore: m.score.away,
    });
  }
  return map;
}

export function detectFavoriteMatchAlerts(
  prevMap: Map<string, MatchSnapshot>,
  nextMatches: MatchSummary[],
  favMatchIds: Set<string>,
  favTeamIds: Set<string>,
  sentKeys: Set<string>
): MatchAlertEvent[] {
  const alerts: MatchAlertEvent[] = [];
  if (prevMap.size === 0 || (favMatchIds.size === 0 && favTeamIds.size === 0)) {
    return alerts;
  }

  for (const match of nextMatches) {
    const isWatched =
      favMatchIds.has(match.id) ||
      favTeamIds.has(match.home.id) ||
      favTeamIds.has(match.away.id);
    if (!isWatched) continue;

    const prev = prevMap.get(match.id);
    if (!prev) continue;

    // 1. Match kickoff alert
    if (prev.status === 'upcoming' && (match.status === 'live' || match.status === 'ht')) {
      const kickoffKey = `kickoff:${match.id}`;
      if (!sentKeys.has(kickoffKey)) {
        sentKeys.add(kickoffKey);
        alerts.push({
          id: kickoffKey,
          kind: 'kickoff',
          title: 'Maç Başladı',
          body: `${match.home.name} - ${match.away.name} (${match.leagueName})`,
          match,
        });
      }
    }

    // 2. Goal alert (score increased compared to previous snapshot)
    const nextHome = match.score.home;
    const nextAway = match.score.away;
    const isScoreState =
      match.status === 'live' || match.status === 'ht' || match.status === 'ft';

    if (isScoreState && nextHome !== null && nextAway !== null) {
      const prevHome = prev.homeScore ?? 0;
      const prevAway = prev.awayScore ?? 0;
      const homeScored = nextHome > prevHome;
      const awayScored = nextAway > prevAway;

      if (homeScored || awayScored) {
        const goalKey = `goal:${match.id}:${nextHome}-${nextAway}`;
        if (!sentKeys.has(goalKey)) {
          sentKeys.add(goalKey);
          const scorer =
            homeScored && !awayScored
              ? match.home.name
              : awayScored && !homeScored
              ? match.away.name
              : `${match.home.name} - ${match.away.name}`;
          const scoreLine = `${match.home.name} ${nextHome}-${nextAway} ${match.away.name}`;
          alerts.push({
            id: goalKey,
            kind: 'goal',
            title: `GOL! ${scorer}`,
            body: `${scoreLine} · ${match.statusText} · ${match.leagueName}`,
            match,
          });
        }
      }
    }
  }

  return alerts;
}
