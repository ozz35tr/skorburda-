import type {
  ApiErrorPayload,
  ApiStatusResponse,
  H2HPayload,
  LeaguesPayload,
  LineupsPayload,
  MatchDetailsPayload,
  MatchesPayload,
  SearchPayload,
  StandingsPayload,
  TeamFixturesPayload,
} from '../types/football';

export class ApiRequestError extends Error {
  code: ApiErrorPayload['code'];
  status: number;

  constructor(payload: ApiErrorPayload, status: number) {
    super(payload.message);
    this.name = 'ApiRequestError';
    this.code = payload.code;
    this.status = status;
  }
}

async function requestJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    throw new ApiRequestError(
      {
        ok: false,
        code: 'UPSTREAM_ERROR',
        message: 'Sunucudan geçerli bir yanıt alınamadı.',
      },
      response.status
    );
  }

  if (!response.ok) {
    const errObj = data as Partial<ApiErrorPayload> | null;
    throw new ApiRequestError(
      {
        ok: false,
        code: errObj?.code || 'UPSTREAM_ERROR',
        message:
          errObj?.message || 'Veri alınırken beklenmeyen bir hata oluştu.',
      },
      response.status
    );
  }

  return data as T;
}

export function fetchApiStatus(signal?: AbortSignal): Promise<ApiStatusResponse> {
  return requestJson<ApiStatusResponse>('/api/health', signal);
}

export function fetchMatches(
  date: string,
  timezone = 'Europe/Istanbul',
  signal?: AbortSignal,
  fresh = false
): Promise<MatchesPayload> {
  const params = new URLSearchParams({ date, timezone, lang: 'tr' });
  if (fresh) params.set('fresh', '1');
  return requestJson<MatchesPayload>(`/api/matches?${params.toString()}`, signal);
}

export function fetchSearch(
  query: string,
  signal?: AbortSignal
): Promise<SearchPayload> {
  const params = new URLSearchParams({ q: query });
  return requestJson<SearchPayload>(`/api/search?${params.toString()}`, signal);
}

export function fetchLeagues(signal?: AbortSignal): Promise<LeaguesPayload> {
  return requestJson<LeaguesPayload>('/api/leagues', signal);
}

export function fetchStandings(
  leagueId: string,
  signal?: AbortSignal
): Promise<StandingsPayload> {
  const params = new URLSearchParams({ league_id: leagueId });
  return requestJson<StandingsPayload>(`/api/standings?${params.toString()}`, signal);
}

export function fetchMatchDetails(
  matchId: string,
  signal?: AbortSignal
): Promise<MatchDetailsPayload> {
  return requestJson<MatchDetailsPayload>(
    `/api/match/${encodeURIComponent(matchId)}/details`,
    signal
  );
}

export function fetchMatchLineups(
  matchId: string,
  signal?: AbortSignal
): Promise<LineupsPayload> {
  return requestJson<LineupsPayload>(
    `/api/match/${encodeURIComponent(matchId)}/lineups`,
    signal
  );
}

export function fetchMatchH2H(
  matchId: string,
  signal?: AbortSignal
): Promise<H2HPayload> {
  return requestJson<H2HPayload>(
    `/api/match/${encodeURIComponent(matchId)}/h2h`,
    signal
  );
}

export function fetchTeamFixtures(
  teamId: string,
  signal?: AbortSignal
): Promise<TeamFixturesPayload> {
  return requestJson<TeamFixturesPayload>(
    `/api/team/${encodeURIComponent(teamId)}/fixtures`,
    signal
  );
}
