export type MatchStatus =
  | 'live'
  | 'ht'
  | 'ft'
  | 'upcoming'
  | 'postponed'
  | 'cancelled'
  | 'other';

export type NavTab = 'scores' | 'live' | 'leagues' | 'favorites';

export type MatchFilter = 'all' | 'live' | 'upcoming' | 'ft';

export type DataProviderId = 'espn-public' | 'live-football-api';

export interface ApiStatusResponse {
  configured: boolean;
  provider: DataProviderId;
  providerLabel: string;
  defaultTimezone: string;
  liveFootballApiConfigured: boolean;
}

export interface ApiErrorPayload {
  ok: false;
  code: 'API_KEY_MISSING' | 'UPSTREAM_ERROR' | 'INVALID_PARAM' | 'RATE_LIMIT' | 'NOT_FOUND';
  message: string;
  status?: number;
}

export interface TeamSummary {
  id: string;
  name: string;
  logo?: string;
}

export interface MatchScore {
  home: number | null;
  away: number | null;
  htHome?: number | null;
  htAway?: number | null;
  penHome?: number | null;
  penAway?: number | null;
}

export interface MatchSummary {
  id: string;
  leagueId: string;
  leagueName: string;
  leagueCountry?: string;
  leagueLogo?: string;
  round?: string;
  status: MatchStatus;
  statusText: string;
  rawStatus: string;
  minute?: string | null;
  kickoffTime?: string | null;
  kickoffIso?: string | null;
  matchDate?: string | null;
  venue?: string | null;
  home: TeamSummary;
  away: TeamSummary;
  score: MatchScore;
  redCards?: {
    home: number;
    away: number;
  };
}

export interface MatchesPayload {
  ok: true;
  provider: DataProviderId;
  date: string;
  timezone: string;
  fetchedAt: string;
  creditsRemaining: number | null;
  matches: MatchSummary[];
}

export interface SearchPayload {
  ok: true;
  query: string;
  fetchedAt: string;
  leagues: LeagueItem[];
  teams?: TeamSummary[];
  matches: MatchSummary[];
}

export interface LeagueItem {
  id: string;
  name: string;
  country?: string;
  logo?: string;
  type?: string;
  season?: string;
}

export interface LeaguesPayload {
  ok: true;
  provider: DataProviderId;
  fetchedAt: string;
  creditsRemaining: number | null;
  leagues: LeagueItem[];
}

export type MatchEventType =
  | 'goal'
  | 'own_goal'
  | 'penalty'
  | 'missed_penalty'
  | 'yellow'
  | 'red'
  | 'yellow_red'
  | 'sub'
  | 'var'
  | 'other';

export interface MatchEvent {
  id: string;
  minute: string;
  side: 'home' | 'away' | 'neutral';
  type: MatchEventType;
  player: string;
  assist?: string;
  detail?: string;
}

export interface MatchStat {
  label: string;
  home: string;
  away: string;
  homePct: number;
  awayPct: number;
}

export interface MatchDetailsPayload {
  ok: true;
  matchId: string;
  match: MatchSummary | null;
  events: MatchEvent[];
  stats: MatchStat[];
  referee?: string | null;
  venue?: string | null;
  attendance?: string | null;
  creditsRemaining: number | null;
  fetchedAt: string;
}

export interface LineupPlayer {
  id?: string;
  name: string;
  number?: string;
  position?: string;
  grid?: string;
}

export interface TeamLineup {
  name: string;
  formation?: string;
  coach?: string;
  starting: LineupPlayer[];
  substitutes: LineupPlayer[];
}

export interface LineupsPayload {
  ok: true;
  matchId: string;
  home: TeamLineup | null;
  away: TeamLineup | null;
  creditsRemaining: number | null;
  fetchedAt: string;
}

export interface H2HMatch {
  id: string;
  date: string;
  league?: string;
  homeName: string;
  awayName: string;
  homeScore: number | null;
  awayScore: number | null;
  result?: 'W' | 'D' | 'L';
}

export interface TeamFormGroup {
  teamName: string;
  matches: H2HMatch[];
}

export interface H2HPayload {
  ok: true;
  matchId: string;
  summary: {
    homeWins: number;
    draws: number;
    awayWins: number;
    total: number;
  };
  matches: H2HMatch[];
  teamForms?: TeamFormGroup[];
  creditsRemaining: number | null;
  fetchedAt: string;
}

export interface StandingRow {
  rank: number;
  teamId: string;
  teamName: string;
  teamLogo?: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
  form?: string[];
  description?: string;
}

export interface StandingsPayload {
  ok: true;
  leagueId: string;
  leagueName?: string;
  season?: string;
  rows: StandingRow[];
  creditsRemaining: number | null;
  fetchedAt: string;
}

export interface TeamFixtureItem extends MatchSummary {
  result?: 'W' | 'D' | 'L';
  isHome?: boolean;
  canOpenDetails?: boolean;
}

export interface TeamSplitRecord {
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
}

export interface TeamHighlightMatch {
  score: string;
  opponent: string;
  isHome: boolean;
  date: string | null;
}

export interface TeamStatsSummary {
  leagueName?: string;
  leagueId?: string;
  rank?: number | null;
  points?: number | null;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  ppg: number | null;
  winRatePct: number;
  avgGoalsFor: number;
  avgGoalsAgainst: number;
  home: TeamSplitRecord | null;
  away: TeamSplitRecord | null;
  seasonAll: {
    played: number;
    won: number;
    drawn: number;
    lost: number;
    goalsFor: number;
    goalsAgainst: number;
    cleanSheets: number;
    failedToScore: number;
    btts: number;
    avgGoalsFor: number;
    avgGoalsAgainst: number;
    form: Array<'W' | 'D' | 'L'>;
    streakLabel: string | null;
    biggestWin: TeamHighlightMatch | null;
    heaviestLoss: TeamHighlightMatch | null;
  };
}

export interface TeamFixturesPayload {
  ok: true;
  teamId: string;
  teamName: string;
  teamLogo?: string;
  recordSummary?: string;
  standingSummary?: string;
  fetchedAt: string;
  stats?: TeamStatsSummary;
  upcoming: TeamFixtureItem[];
  past: TeamFixtureItem[];
}
