import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  H2HMatch,
  LeagueItem,
  LineupPlayer,
  MatchEvent,
  MatchEventType,
  MatchStat,
  MatchStatus,
  MatchSummary,
  StandingRow,
  TeamLineup,
} from './src/types/football.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const UPSTREAM_BASE = 'https://live-football-api.com/api/v1';
const DEFAULT_TIMEZONE = 'Europe/Istanbul';
const CACHE_MAX_ENTRIES = 300;
const REQUEST_TIMEOUT_MS = 12000;

interface CacheEntry {
  expiresAt: number;
  data: unknown;
}

const cache = new Map<string, CacheEntry>();

function getCached(key: string): unknown | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry.data;
}

function setCached(key: string, data: unknown, ttlMs: number): void {
  if (cache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  cache.set(key, { expiresAt: Date.now() + ttlMs, data });
}

function getApiKey(): string {
  return (process.env.LIVE_FOOTBALL_API_KEY || '').trim();
}

function safeHttpUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

function asString(value: unknown): string | undefined {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value);
  }
  return undefined;
}

function asNumber(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const cleaned = value.trim();
    if (!cleaned) return null;
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function isValidDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isValidId(value: string): boolean {
  return /^[a-zA-Z0-9_-]{1,32}$/.test(value);
}

function isValidTimezone(value: string): boolean {
  return /^[A-Za-z0-9_+\-/]{1,40}$/.test(value);
}

function getTodayDateString(timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (year && month && day) return `${year}-${month}-${day}`;
  } catch {
    // Fallback below
  }
  return new Date().toISOString().slice(0, 10);
}

function extractCredits(payload: unknown): number | null {
  const rec = asRecord(payload);
  if (!rec) return null;
  const credits =
    asNumber(rec.credits_remaining) ??
    asNumber(rec.remaining_credits) ??
    asNumber(asRecord(rec.meta)?.credits_remaining);
  return credits;
}

function formatTimeFromIso(iso: string | undefined, timeZone: string): string | null {
  if (!iso) return null;
  const matchHHMM = iso.match(/^(\d{1,2}:\d{2})$/);
  if (matchHHMM) return matchHHMM[1].padStart(5, '0');
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(parsed);
  } catch {
    return parsed.toISOString().slice(11, 16);
  }
}

function classifyStatus(
  rawStatusInput: string | undefined,
  minuteInput: string | undefined,
  kickoffTime: string | null
): { status: MatchStatus; statusText: string; rawStatus: string } {
  const raw = (rawStatusInput || '').trim();
  const upper = raw.toUpperCase();
  const minClean = (minuteInput || '').replace(/['\s]+/g, '');

  if (
    upper === 'HT' ||
    upper === 'HALF TIME' ||
    upper === 'HALFTIME' ||
    upper === 'HALF-TIME' ||
    upper === 'BT'
  ) {
    return { status: 'ht', statusText: 'İY', rawStatus: raw || 'HT' };
  }

  if (
    upper === 'FT' ||
    upper === 'AET' ||
    upper === 'PEN' ||
    upper === 'FINISHED' ||
    upper === 'ENDED' ||
    upper === 'FULL TIME' ||
    upper === 'FULL-TIME' ||
    upper === 'AWD' ||
    upper === 'WO'
  ) {
    const text = upper === 'AET' ? 'UZ' : upper === 'PEN' ? 'PEN' : 'MS';
    return { status: 'ft', statusText: text, rawStatus: raw || 'FT' };
  }

  if (
    upper === 'PST' ||
    upper === 'POSTPONED' ||
    upper === 'SUSP' ||
    upper === 'SUSPENDED' ||
    upper === 'INT' ||
    upper === 'INTERRUPTED'
  ) {
    return { status: 'postponed', statusText: 'Ert.', rawStatus: raw || 'PST' };
  }

  if (upper === 'CANC' || upper === 'CANCELLED' || upper === 'ABD' || upper === 'ABANDONED') {
    return { status: 'cancelled', statusText: 'İpt.', rawStatus: raw || 'CANC' };
  }

  if (
    upper === 'LIVE' ||
    upper === 'IN PLAY' ||
    upper === 'INPLAY' ||
    upper === '1H' ||
    upper === '2H' ||
    upper === 'ET' ||
    upper === 'P' ||
    upper === 'EXTRA TIME' ||
    upper === 'PENALTIES' ||
    upper.includes('HALF') ||
    /^\d{1,3}(\+\d{1,2})?'?$/.test(upper)
  ) {
    const displayMin = minClean
      ? `${minClean}'`
      : /^\d{1,3}(\+\d{1,2})?'?$/.test(upper)
      ? `${upper.replace("'", '')}'`
      : 'Canlı';
    return { status: 'live', statusText: displayMin, rawStatus: raw || 'LIVE' };
  }

  if (
    upper === 'NS' ||
    upper === 'NOT STARTED' ||
    upper === 'SCHEDULED' ||
    upper === 'UPCOMING' ||
    upper === 'TIMED' ||
    upper === 'TBD' ||
    upper === ''
  ) {
    return {
      status: 'upcoming',
      statusText: kickoffTime || 'Planlı',
      rawStatus: raw || 'NS',
    };
  }

  return { status: 'other', statusText: raw || '—', rawStatus: raw };
}

function normalizeTeam(raw: unknown, fallbackName = 'Takım') {
  const rec = asRecord(raw);
  if (!rec) {
    return {
      id: '',
      name: asString(raw) || fallbackName,
    };
  }
  return {
    id: asString(rec.id ?? rec.team_id) || '',
    name: asString(rec.name ?? rec.team_name ?? rec.short_name) || fallbackName,
    logo: safeHttpUrl(rec.logo ?? rec.badge ?? rec.image ?? rec.crest),
  };
}

function normalizeMatch(
  raw: unknown,
  fallbackLeague: { id?: string; name?: string; country?: string; logo?: string } = {},
  timeZone = DEFAULT_TIMEZONE
): MatchSummary | null {
  const rec = asRecord(raw);
  if (!rec) return null;

  const id = asString(rec.id ?? rec.match_id ?? rec.fixture_id);
  if (!id) return null;

  const leagueRec = asRecord(rec.league ?? rec.competition ?? rec.tournament);
  const leagueId =
    asString(leagueRec?.id ?? rec.league_id ?? fallbackLeague.id) || 'other';
  const leagueName =
    asString(
      leagueRec?.name ?? rec.league_name ?? rec.competition_name ?? fallbackLeague.name
    ) || 'Diğer Ligler';
  const leagueCountry = asString(
    leagueRec?.country ?? rec.country ?? rec.league_country ?? fallbackLeague.country
  );
  const leagueLogo = safeHttpUrl(
    leagueRec?.logo ?? rec.league_logo ?? leagueRec?.flag ?? fallbackLeague.logo
  );
  const round = asString(leagueRec?.round ?? rec.round ?? rec.stage);

  const home = normalizeTeam(
    rec.home ?? rec.home_team ?? rec.localteam ?? asRecord(rec.teams)?.home,
    asString(rec.home_name ?? rec.home_team_name) || 'Ev Sahibi'
  );
  const away = normalizeTeam(
    rec.away ?? rec.away_team ?? rec.visitorteam ?? asRecord(rec.teams)?.away,
    asString(rec.away_name ?? rec.away_team_name) || 'Deplasman'
  );

  const scoreRec = asRecord(rec.score ?? rec.goals ?? rec.scores);
  const ftScoreRec = asRecord(scoreRec?.fulltime ?? scoreRec?.ft);
  const htScoreRec = asRecord(scoreRec?.halftime ?? scoreRec?.ht);
  const penScoreRec = asRecord(scoreRec?.penalty ?? scoreRec?.penalties);

  const homeScore =
    asNumber(scoreRec?.home ?? ftScoreRec?.home ?? rec.home_score ?? rec.goals_home) ??
    null;
  const awayScore =
    asNumber(scoreRec?.away ?? ftScoreRec?.away ?? rec.away_score ?? rec.goals_away) ??
    null;

  const htHome = asNumber(htScoreRec?.home ?? scoreRec?.ht_home ?? rec.ht_home) ?? null;
  const htAway = asNumber(htScoreRec?.away ?? scoreRec?.ht_away ?? rec.ht_away) ?? null;
  const penHome = asNumber(penScoreRec?.home ?? scoreRec?.pen_home) ?? null;
  const penAway = asNumber(penScoreRec?.away ?? scoreRec?.pen_away) ?? null;

  const kickoffIso =
    asString(rec.kickoff ?? rec.date ?? rec.start_time ?? rec.datetime ?? rec.timestamp) ||
    null;
  const kickoffTime =
    asString(rec.time ?? rec.match_time) ||
    formatTimeFromIso(kickoffIso || undefined, timeZone);

  const minuteRaw = asString(
    rec.minute ??
      rec.elapsed ??
      rec.match_minute ??
      asRecord(rec.status)?.elapsed ??
      asRecord(rec.time)?.elapsed
  );
  const statusRaw = asString(
    asRecord(rec.status)?.short ??
      asRecord(rec.status)?.long ??
      rec.status ??
      rec.match_status ??
      rec.state
  );

  const { status, statusText, rawStatus } = classifyStatus(
    statusRaw,
    minuteRaw,
    kickoffTime
  );

  const venueRec = asRecord(rec.venue ?? rec.stadium);
  const venue = asString(venueRec?.name ?? rec.venue_name ?? rec.venue ?? rec.stadium) || null;

  const redRec = asRecord(rec.red_cards ?? rec.redcards);
  const redHome = asNumber(redRec?.home ?? rec.home_red_cards) ?? 0;
  const redAway = asNumber(redRec?.away ?? rec.away_red_cards) ?? 0;

  return {
    id,
    leagueId,
    leagueName,
    leagueCountry,
    leagueLogo,
    round,
    status,
    statusText,
    rawStatus,
    minute: minuteRaw || null,
    kickoffTime,
    kickoffIso,
    venue,
    home,
    away,
    score: {
      home: status === 'upcoming' ? null : homeScore,
      away: status === 'upcoming' ? null : awayScore,
      htHome,
      htAway,
      penHome,
      penAway,
    },
    redCards: redHome > 0 || redAway > 0 ? { home: redHome, away: redAway } : undefined,
  };
}

function extractMatchesArray(payload: unknown, timeZone: string): MatchSummary[] {
  const rec = asRecord(payload);
  const dataNode = asRecord(rec?.data) ?? rec;
  const matches: MatchSummary[] = [];

  const candidateList =
    (Array.isArray(dataNode?.matches) && dataNode.matches) ||
    (Array.isArray(dataNode?.fixtures) && dataNode.fixtures) ||
    (Array.isArray(dataNode?.events) && dataNode.events) ||
    (Array.isArray(rec?.data) && rec.data) ||
    (Array.isArray(payload) && payload) ||
    null;

  if (candidateList) {
    for (const item of candidateList) {
      const itemRec = asRecord(item);
      if (itemRec && Array.isArray(itemRec.matches)) {
        const leagueMeta = {
          id: asString(itemRec.league_id ?? itemRec.id),
          name: asString(itemRec.league_name ?? itemRec.name),
          country: asString(itemRec.country),
          logo: safeHttpUrl(itemRec.logo ?? itemRec.league_logo),
        };
        for (const sub of itemRec.matches) {
          const m = normalizeMatch(sub, leagueMeta, timeZone);
          if (m) matches.push(m);
        }
      } else {
        const m = normalizeMatch(item, {}, timeZone);
        if (m) matches.push(m);
      }
    }
    return matches;
  }

  const leaguesNode = dataNode?.leagues ?? dataNode?.competitions;
  if (Array.isArray(leaguesNode)) {
    for (const lg of leaguesNode) {
      const lgRec = asRecord(lg);
      if (!lgRec) continue;
      const leagueMeta = {
        id: asString(lgRec.id ?? lgRec.league_id),
        name: asString(lgRec.name ?? lgRec.league_name),
        country: asString(lgRec.country),
        logo: safeHttpUrl(lgRec.logo ?? lgRec.flag),
      };
      const subMatches = Array.isArray(lgRec.matches)
        ? lgRec.matches
        : Array.isArray(lgRec.fixtures)
        ? lgRec.fixtures
        : [];
      for (const sub of subMatches) {
        const m = normalizeMatch(sub, leagueMeta, timeZone);
        if (m) matches.push(m);
      }
    }
  }

  return matches;
}

function normalizeLeagues(payload: unknown): LeagueItem[] {
  const rec = asRecord(payload);
  const dataNode = asRecord(rec?.data);
  const list =
    (Array.isArray(dataNode?.leagues) && dataNode.leagues) ||
    (Array.isArray(dataNode?.competitions) && dataNode.competitions) ||
    (Array.isArray(rec?.data) && rec.data) ||
    (Array.isArray(rec?.leagues) && rec.leagues) ||
    (Array.isArray(payload) && payload) ||
    [];

  const result: LeagueItem[] = [];
  for (const item of list) {
    const lg = asRecord(item);
    if (!lg) continue;
    const nestedLeague = asRecord(lg.league);
    const countryRec = asRecord(lg.country);
    const id = asString(nestedLeague?.id ?? lg.id ?? lg.league_id);
    const name = asString(nestedLeague?.name ?? lg.name ?? lg.league_name);
    if (!id || !name) continue;
    result.push({
      id,
      name,
      country: asString(countryRec?.name ?? lg.country ?? lg.country_name),
      logo: safeHttpUrl(nestedLeague?.logo ?? lg.logo ?? lg.image ?? countryRec?.flag),
      type: asString(nestedLeague?.type ?? lg.type),
      season: asString(lg.season ?? lg.current_season),
    });
  }
  return result;
}

function classifyEventType(rawType: string, detail: string): MatchEventType {
  const combined = `${rawType} ${detail}`.toLowerCase();
  if (combined.includes('own goal') || combined.includes('kendi kalesine') || combined.includes('og')) {
    return 'own_goal';
  }
  if (combined.includes('missed') && combined.includes('pen')) {
    return 'missed_penalty';
  }
  if (combined.includes('pen')) {
    return 'penalty';
  }
  if (combined.includes('goal') || combined.includes('gol')) {
    return 'goal';
  }
  if (combined.includes('second yellow') || combined.includes('yellowred') || combined.includes('2. sarı')) {
    return 'yellow_red';
  }
  if (combined.includes('red') || combined.includes('kırmızı')) {
    return 'red';
  }
  if (combined.includes('yellow') || combined.includes('sarı') || combined.includes('card')) {
    return 'yellow';
  }
  if (combined.includes('sub') || combined.includes('değiş')) {
    return 'sub';
  }
  if (combined.includes('var')) {
    return 'var';
  }
  return 'other';
}

const STAT_LABEL_TR: Record<string, string> = {
  possession: 'Topla Oynama',
  ball_possession: 'Topla Oynama',
  'ball possession': 'Topla Oynama',
  shots: 'Toplam Şut',
  total_shots: 'Toplam Şut',
  'total shots': 'Toplam Şut',
  shots_on_target: 'İsabetli Şut',
  'shots on goal': 'İsabetli Şut',
  'shots on target': 'İsabetli Şut',
  shots_off_target: 'İsabetsiz Şut',
  'shots off goal': 'İsabetsiz Şut',
  corners: 'Korner',
  corner_kicks: 'Korner',
  'corner kicks': 'Korner',
  fouls: 'Faul',
  offsides: 'Ofsayt',
  yellow_cards: 'Sarı Kart',
  'yellow cards': 'Sarı Kart',
  red_cards: 'Kırmızı Kart',
  'red cards': 'Kırmızı Kart',
  saves: 'Kaleci Kurtarışı',
  goalkeeper_saves: 'Kaleci Kurtarışı',
  passes: 'Toplam Pas',
  'total passes': 'Toplam Pas',
  passes_accurate: 'İsabetli Pas',
  'passes accurate': 'İsabetli Pas',
  dangerous_attacks: 'Tehlikeli Atak',
  attacks: 'Atak',
  expected_goals: 'Gol Beklentisi (xG)',
  xg: 'Gol Beklentisi (xG)',
};

function translateStatLabel(raw: string): string {
  const key = raw.trim().toLowerCase();
  return STAT_LABEL_TR[key] || raw;
}

function parseStatPair(label: string, homeRaw: unknown, awayRaw: unknown): MatchStat | null {
  const home = asString(homeRaw);
  const away = asString(awayRaw);
  if (home === undefined && away === undefined) return null;
  const hStr = home ?? '0';
  const aStr = away ?? '0';
  const hNum = parseFloat(hStr.replace('%', '')) || 0;
  const aNum = parseFloat(aStr.replace('%', '')) || 0;
  const total = hNum + aNum;
  const homePct = total > 0 ? Math.round((hNum / total) * 100) : 50;
  const awayPct = total > 0 ? 100 - homePct : 50;
  return {
    label: translateStatLabel(label),
    home: hStr,
    away: aStr,
    homePct,
    awayPct,
  };
}

function normalizeEvents(dataNode: Record<string, unknown>, homeId: string, awayId: string): MatchEvent[] {
  const list =
    (Array.isArray(dataNode.events) && dataNode.events) ||
    (Array.isArray(dataNode.timeline) && dataNode.timeline) ||
    (Array.isArray(dataNode.incidents) && dataNode.incidents) ||
    [];

  const result: MatchEvent[] = [];
  for (let i = 0; i < list.length; i++) {
    const ev = asRecord(list[i]);
    if (!ev) continue;
    const rawTime =
      asString(asRecord(ev.time)?.elapsed ?? ev.minute ?? ev.time ?? ev.elapsed) || '';
    const extraTime = asNumber(asRecord(ev.time)?.extra ?? ev.extra_minute);
    const minute = rawTime
      ? extraTime
        ? `${rawTime}+${extraTime}'`
        : `${rawTime.replace("'", '')}'`
      : '—';

    const teamRec = asRecord(ev.team);
    const evTeamId = asString(teamRec?.id ?? ev.team_id);
    const sideStr = (asString(ev.side ?? ev.team_side) || '').toLowerCase();
    let side: 'home' | 'away' | 'neutral' = 'neutral';
    if (sideStr === 'home' || sideStr === 'local') side = 'home';
    else if (sideStr === 'away' || sideStr === 'visitor') side = 'away';
    else if (evTeamId && homeId && evTeamId === homeId) side = 'home';
    else if (evTeamId && awayId && evTeamId === awayId) side = 'away';

    const rawType = asString(ev.type ?? ev.event_type ?? ev.kind) || '';
    const detail = asString(ev.detail ?? ev.description ?? ev.result) || '';
    const playerRec = asRecord(ev.player);
    const assistRec = asRecord(ev.assist ?? ev.secondary_player);
    const player =
      asString(playerRec?.name ?? ev.player_name ?? ev.player ?? ev.scorer) || 'Oyuncu';
    const assist = asString(assistRec?.name ?? ev.assist_name ?? ev.assist);

    result.push({
      id: asString(ev.id) || `ev-${i}`,
      minute,
      side,
      type: classifyEventType(rawType, detail),
      player,
      assist,
      detail: detail || undefined,
    });
  }
  return result;
}

function normalizeStats(dataNode: Record<string, unknown>): MatchStat[] {
  const statsNode = dataNode.statistics ?? dataNode.stats;
  const stats: MatchStat[] = [];

  if (Array.isArray(statsNode)) {
    // Check if shape is [{ type/label, home, away }]
    const firstRec = asRecord(statsNode[0]);
    if (firstRec && ('home' in firstRec || 'away' in firstRec || 'home_value' in firstRec)) {
      for (const item of statsNode) {
        const rec = asRecord(item);
        if (!rec) continue;
        const label = asString(rec.type ?? rec.label ?? rec.name ?? rec.stat);
        if (!label) continue;
        const pair = parseStatPair(label, rec.home ?? rec.home_value, rec.away ?? rec.away_value);
        if (pair) stats.push(pair);
      }
      return stats;
    }

    // Check if shape is two team entries [{ team, statistics: [{ type, value }] }, ...]
    if (statsNode.length >= 2) {
      const t0 = asRecord(statsNode[0]);
      const t1 = asRecord(statsNode[1]);
      const s0 = Array.isArray(t0?.statistics) ? t0.statistics : [];
      const s1 = Array.isArray(t1?.statistics) ? t1.statistics : [];
      const map1 = new Map<string, unknown>();
      for (const entry of s1) {
        const er = asRecord(entry);
        const key = asString(er?.type ?? er?.name);
        if (key) map1.set(key, er?.value);
      }
      for (const entry of s0) {
        const er = asRecord(entry);
        const key = asString(er?.type ?? er?.name);
        if (!key) continue;
        const pair = parseStatPair(key, er?.value, map1.get(key));
        if (pair) stats.push(pair);
      }
    }
  } else {
    const obj = asRecord(statsNode);
    if (obj) {
      for (const [key, val] of Object.entries(obj)) {
        const vr = asRecord(val);
        if (vr && ('home' in vr || 'away' in vr)) {
          const pair = parseStatPair(key, vr.home, vr.away);
          if (pair) stats.push(pair);
        }
      }
    }
  }

  return stats;
}

function normalizePlayerList(rawList: unknown): LineupPlayer[] {
  if (!Array.isArray(rawList)) return [];
  const players: LineupPlayer[] = [];
  for (const item of rawList) {
    const rec = asRecord(item);
    if (!rec) continue;
    const nested = asRecord(rec.player) ?? rec;
    const name = asString(nested.name ?? nested.player_name);
    if (!name) continue;
    players.push({
      id: asString(nested.id ?? nested.player_id),
      name,
      number: asString(nested.number ?? nested.jersey_number ?? nested.shirt_number),
      position: asString(nested.pos ?? nested.position),
      grid: asString(nested.grid),
    });
  }
  return players;
}

function normalizeTeamLineup(raw: unknown, fallbackName: string): TeamLineup | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const teamRec = asRecord(rec.team);
  const coachRec = asRecord(rec.coach ?? rec.manager);
  const starting = normalizePlayerList(rec.starting ?? rec.startXI ?? rec.lineup ?? rec.players);
  const substitutes = normalizePlayerList(rec.substitutes ?? rec.bench ?? rec.subs);
  if (starting.length === 0 && substitutes.length === 0) return null;
  return {
    name: asString(teamRec?.name ?? rec.team_name ?? rec.name) || fallbackName,
    formation: asString(rec.formation),
    coach: asString(coachRec?.name ?? rec.coach_name ?? rec.coach),
    starting,
    substitutes,
  };
}

function normalizeH2H(payload: unknown): {
  summary: { homeWins: number; draws: number; awayWins: number; total: number };
  matches: H2HMatch[];
} {
  const rec = asRecord(payload);
  const dataNode = asRecord(rec?.data) ?? rec ?? {};
  const list =
    (Array.isArray(dataNode.matches) && dataNode.matches) ||
    (Array.isArray(dataNode.h2h) && dataNode.h2h) ||
    (Array.isArray(dataNode.fixtures) && dataNode.fixtures) ||
    (Array.isArray(rec?.data) && rec.data) ||
    [];

  const matches: H2HMatch[] = [];
  let homeWins = 0;
  let draws = 0;
  let awayWins = 0;

  for (let i = 0; i < list.length; i++) {
    const item = asRecord(list[i]);
    if (!item) continue;
    const home = normalizeTeam(item.home ?? item.home_team, 'Ev Sahibi');
    const away = normalizeTeam(item.away ?? item.away_team, 'Deplasman');
    const scoreRec = asRecord(item.score ?? item.goals);
    const homeScore = asNumber(scoreRec?.home ?? item.home_score);
    const awayScore = asNumber(scoreRec?.away ?? item.away_score);
    const leagueRec = asRecord(item.league ?? item.competition);
    matches.push({
      id: asString(item.id ?? item.match_id) || `h2h-${i}`,
      date: asString(item.date ?? item.match_date ?? item.kickoff) || '—',
      league: asString(leagueRec?.name ?? item.league_name),
      homeName: home.name,
      awayName: away.name,
      homeScore,
      awayScore,
    });
    if (homeScore !== null && awayScore !== null) {
      if (homeScore > awayScore) homeWins++;
      else if (homeScore < awayScore) awayWins++;
      else draws++;
    }
  }

  const summaryRec = asRecord(dataNode.summary);
  return {
    summary: {
      homeWins: asNumber(summaryRec?.home_wins ?? summaryRec?.homeWins) ?? homeWins,
      draws: asNumber(summaryRec?.draws) ?? draws,
      awayWins: asNumber(summaryRec?.away_wins ?? summaryRec?.awayWins) ?? awayWins,
      total: asNumber(summaryRec?.total) ?? matches.length,
    },
    matches,
  };
}

function normalizeStandings(payload: unknown): {
  leagueName?: string;
  season?: string;
  rows: StandingRow[];
} {
  const rec = asRecord(payload);
  const dataNode = asRecord(rec?.data) ?? rec ?? {};
  const leagueRec = asRecord(dataNode.league);
  const leagueName = asString(leagueRec?.name ?? dataNode.league_name);
  const season = asString(leagueRec?.season ?? dataNode.season);

  let rawRows: unknown[] = [];
  if (Array.isArray(dataNode.standings)) {
    rawRows = Array.isArray(dataNode.standings[0])
      ? (dataNode.standings[0] as unknown[])
      : dataNode.standings;
  } else if (Array.isArray(dataNode.table)) {
    rawRows = dataNode.table;
  } else if (Array.isArray(leagueRec?.standings)) {
    rawRows = Array.isArray(leagueRec.standings[0])
      ? (leagueRec.standings[0] as unknown[])
      : leagueRec.standings;
  } else if (Array.isArray(rec?.data)) {
    rawRows = rec.data;
  }

  const rows: StandingRow[] = [];
  for (let i = 0; i < rawRows.length; i++) {
    const r = asRecord(rawRows[i]);
    if (!r) continue;
    const teamRec = asRecord(r.team);
    const allRec = asRecord(r.all ?? r.stats);
    const goalsRec = asRecord(allRec?.goals ?? r.goals);
    const teamName = asString(teamRec?.name ?? r.team_name ?? r.name);
    if (!teamName) continue;

    const played = asNumber(allRec?.played ?? r.played ?? r.mp ?? r.matches_played) ?? 0;
    const won = asNumber(allRec?.win ?? allRec?.won ?? r.won ?? r.win ?? r.w) ?? 0;
    const drawn = asNumber(allRec?.draw ?? allRec?.drawn ?? r.drawn ?? r.draw ?? r.d) ?? 0;
    const lost = asNumber(allRec?.lose ?? allRec?.lost ?? r.lost ?? r.loss ?? r.l) ?? 0;
    const goalsFor = asNumber(goalsRec?.for ?? r.goals_for ?? r.gf ?? r.scored) ?? 0;
    const goalsAgainst = asNumber(goalsRec?.against ?? r.goals_against ?? r.ga ?? r.conceded) ?? 0;
    const goalDiff = asNumber(r.goalsDiff ?? r.goal_diff ?? r.gd) ?? goalsFor - goalsAgainst;
    const points = asNumber(r.points ?? r.pts) ?? won * 3 + drawn;
    const formRaw = asString(r.form);
    const form = formRaw
      ? formRaw
          .replace(/[^WDLGMBwdlgmb]/g, '')
          .toUpperCase()
          .split('')
          .slice(-5)
      : Array.isArray(r.form)
      ? (r.form as unknown[]).map((f) => String(f).toUpperCase()).slice(-5)
      : undefined;

    rows.push({
      rank: asNumber(r.rank ?? r.position ?? r.pos) ?? i + 1,
      teamId: asString(teamRec?.id ?? r.team_id) || '',
      teamName,
      teamLogo: safeHttpUrl(teamRec?.logo ?? r.team_logo ?? r.logo),
      played,
      won,
      drawn,
      lost,
      goalsFor,
      goalsAgainst,
      goalDiff,
      points,
      form,
      description: asString(r.description ?? r.note),
    });
  }

  return { leagueName, season, rows };
}

async function callUpstream(
  endpoint: string,
  params: Record<string, string>,
  cacheKey: string,
  ttlMs: number
): Promise<
  | { ok: true; data: unknown; fromCache: boolean }
  | { ok: false; status: number; code: string; message: string }
> {
  const apiKey = getApiKey();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      code: 'API_KEY_MISSING',
      message:
        'Canlı maç verileri için sunucu ortamında LIVE_FOOTBALL_API_KEY tanımlanmalıdır.',
    };
  }

  const cached = getCached(cacheKey);
  if (cached) {
    return { ok: true, data: cached, fromCache: true };
  }

  const url = new URL(`${UPSTREAM_BASE}/${endpoint}`);
  url.searchParams.set('api_key', apiKey);
  for (const [k, v] of Object.entries(params)) {
    if (v) url.searchParams.set(k, v);
  }

  try {
    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    const text = await response.text();
    let json: unknown = null;
    try {
      json = JSON.parse(text);
    } catch {
      return {
        ok: false,
        status: 502,
        code: 'UPSTREAM_ERROR',
        message: 'Veri sağlayıcısından geçersiz yanıt alındı.',
      };
    }

    const jsonRec = asRecord(json);
    if (!response.ok || jsonRec?.success === false) {
      const status =
        response.status === 429
          ? 429
          : response.status === 401 || response.status === 403
          ? 502
          : response.status >= 400
          ? response.status
          : 502;
      const upstreamMsg = asString(jsonRec?.message ?? jsonRec?.error);
      return {
        ok: false,
        status,
        code: status === 429 ? 'RATE_LIMIT' : 'UPSTREAM_ERROR',
        message:
          upstreamMsg ||
          'Canlı maç verisi alınamadı. API anahtarınızı ve kredi bakiyenizi kontrol edin.',
      };
    }

    setCached(cacheKey, json, ttlMs);
    return { ok: true, data: json, fromCache: false };
  } catch (err) {
    const isTimeout = err instanceof Error && err.name === 'TimeoutError';
    return {
      ok: false,
      status: isTimeout ? 504 : 502,
      code: 'UPSTREAM_ERROR',
      message: isTimeout
        ? 'Canlı veri sağlayıcısı zaman aşımına uğradı. Lütfen tekrar deneyin.'
        : 'live-football-api.com bağlantısı kurulamadı. Lütfen tekrar deneyin.',
    };
  }
}

export const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer-when-downgrade');
  next();
});

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      configured: Boolean(getApiKey()),
      provider: 'live-football-api.com',
      defaultTimezone: DEFAULT_TIMEZONE,
    });
  });

  app.get('/api/matches', async (req: Request, res: Response) => {
    const tzRaw = typeof req.query.timezone === 'string' ? req.query.timezone.trim() : DEFAULT_TIMEZONE;
    const timezone = isValidTimezone(tzRaw) ? tzRaw : DEFAULT_TIMEZONE;

    const dateRaw =
      typeof req.query.date === 'string' && req.query.date.trim()
        ? req.query.date.trim()
        : getTodayDateString(timezone);

    if (!isValidDate(dateRaw)) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_PARAM',
        message: 'Geçersiz tarih biçimi (YYYY-AA-GG bekleniyor).',
      });
      return;
    }

    const langRaw = typeof req.query.lang === 'string' ? req.query.lang.trim() : 'tr';
    const lang = langRaw === 'en' ? 'en' : 'tr';
    const today = getTodayDateString(timezone);
    const ttlMs = dateRaw === today ? 15_000 : 5 * 60_000;
    const cacheKey = `matches:${dateRaw}:${timezone}:${lang}`;

    const result = await callUpstream(
      'matches',
      { date: dateRaw, lang, timezone },
      cacheKey,
      ttlMs
    );

    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        code: result.code,
        message: result.message,
        status: result.status,
      });
      return;
    }

    const matches = extractMatchesArray(result.data, timezone);
    res.json({
      ok: true,
      date: dateRaw,
      timezone,
      fetchedAt: new Date().toISOString(),
      creditsRemaining: extractCredits(result.data),
      matches,
    });
  });

  app.get('/api/leagues', async (_req: Request, res: Response) => {
    const result = await callUpstream(
      'leagues',
      { lang: 'tr' },
      'leagues:tr',
      60 * 60_000
    );
    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        code: result.code,
        message: result.message,
        status: result.status,
      });
      return;
    }
    res.json({
      ok: true,
      fetchedAt: new Date().toISOString(),
      creditsRemaining: extractCredits(result.data),
      leagues: normalizeLeagues(result.data),
    });
  });

  app.get('/api/standings', async (req: Request, res: Response) => {
    const leagueId = typeof req.query.league_id === 'string' ? req.query.league_id.trim() : '';
    if (!isValidId(leagueId)) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_PARAM',
        message: 'Geçerli bir lig kimliği gerekli.',
      });
      return;
    }
    const season = typeof req.query.season === 'string' ? req.query.season.trim() : '';
    const params: Record<string, string> = { league_id: leagueId, lang: 'tr' };
    if (season && /^\d{4}(-\d{4})?$/.test(season)) {
      params.season = season;
    }
    const result = await callUpstream(
      'league_standings',
      params,
      `standings:${leagueId}:${params.season || 'current'}`,
      5 * 60_000
    );
    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        code: result.code,
        message: result.message,
        status: result.status,
      });
      return;
    }
    const normalized = normalizeStandings(result.data);
    res.json({
      ok: true,
      leagueId,
      leagueName: normalized.leagueName,
      season: normalized.season,
      rows: normalized.rows,
      creditsRemaining: extractCredits(result.data),
      fetchedAt: new Date().toISOString(),
    });
  });

  app.get('/api/match/:matchId/details', async (req: Request, res: Response) => {
    const matchId = req.params.matchId || '';
    if (!isValidId(matchId)) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_PARAM',
        message: 'Geçerli bir maç kimliği gerekli.',
      });
      return;
    }
    const result = await callUpstream(
      'live_match_details',
      { match_id: matchId, lang: 'tr' },
      `details:${matchId}`,
      15_000
    );
    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        code: result.code,
        message: result.message,
        status: result.status,
      });
      return;
    }
    const rec = asRecord(result.data);
    const dataNode = asRecord(rec?.data) ?? rec ?? {};
    const matchRec = asRecord(dataNode.match ?? dataNode.fixture) ?? dataNode;
    const match = normalizeMatch(matchRec, {}, DEFAULT_TIMEZONE);
    const events = normalizeEvents(
      dataNode,
      match?.home.id || '',
      match?.away.id || ''
    );
    const stats = normalizeStats(dataNode);

    res.json({
      ok: true,
      matchId,
      match,
      events,
      stats,
      referee: asString(dataNode.referee ?? matchRec.referee) || null,
      venue: asString(asRecord(dataNode.venue)?.name ?? dataNode.venue ?? match?.venue) || null,
      attendance: asString(dataNode.attendance) || null,
      creditsRemaining: extractCredits(result.data),
      fetchedAt: new Date().toISOString(),
    });
  });

  app.get('/api/match/:matchId/lineups', async (req: Request, res: Response) => {
    const matchId = req.params.matchId || '';
    if (!isValidId(matchId)) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_PARAM',
        message: 'Geçerli bir maç kimliği gerekli.',
      });
      return;
    }
    const result = await callUpstream(
      'lineups',
      { match_id: matchId, lang: 'tr' },
      `lineups:${matchId}`,
      2 * 60_000
    );
    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        code: result.code,
        message: result.message,
        status: result.status,
      });
      return;
    }
    const rec = asRecord(result.data);
    const dataNode = asRecord(rec?.data) ?? rec ?? {};
    let home: TeamLineup | null = null;
    let away: TeamLineup | null = null;

    if (Array.isArray(dataNode.lineups) && dataNode.lineups.length >= 2) {
      home = normalizeTeamLineup(dataNode.lineups[0], 'Ev Sahibi');
      away = normalizeTeamLineup(dataNode.lineups[1], 'Deplasman');
    } else if (Array.isArray(rec?.data) && rec.data.length >= 2) {
      home = normalizeTeamLineup(rec.data[0], 'Ev Sahibi');
      away = normalizeTeamLineup(rec.data[1], 'Deplasman');
    } else {
      home = normalizeTeamLineup(dataNode.home ?? dataNode.home_team, 'Ev Sahibi');
      away = normalizeTeamLineup(dataNode.away ?? dataNode.away_team, 'Deplasman');
    }

    res.json({
      ok: true,
      matchId,
      home,
      away,
      creditsRemaining: extractCredits(result.data),
      fetchedAt: new Date().toISOString(),
    });
  });

  app.get('/api/match/:matchId/h2h', async (req: Request, res: Response) => {
    const matchId = req.params.matchId || '';
    if (!isValidId(matchId)) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_PARAM',
        message: 'Geçerli bir maç kimliği gerekli.',
      });
      return;
    }
    const result = await callUpstream(
      'h2h',
      { match_id: matchId, lang: 'tr' },
      `h2h:${matchId}`,
      10 * 60_000
    );
    if (!result.ok) {
      res.status(result.status).json({
        ok: false,
        code: result.code,
        message: result.message,
        status: result.status,
      });
      return;
    }
    const h2h = normalizeH2H(result.data);
    res.json({
      ok: true,
      matchId,
      summary: h2h.summary,
      matches: h2h.matches,
      creditsRemaining: extractCredits(result.data),
      fetchedAt: new Date().toISOString(),
    });
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({
      ok: false,
      code: 'NOT_FOUND',
      message: 'API uç noktası bulunamadı.',
    });
  });

export default app;

async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Skorburda sunucusu hazır: http://localhost:${port}`);
  });
}

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('Sunucu başlatılamadı:', err);
    process.exit(1);
  });
}
