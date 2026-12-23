import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type {
  DataProviderId,
  H2HMatch,
  LeagueItem,
  LineupPlayer,
  MatchEvent,
  MatchEventType,
  MatchStat,
  MatchStatus,
  MatchSummary,
  StandingRow,
  TeamFixtureItem,
  TeamFormGroup,
  TeamHighlightMatch,
  TeamLineup,
  TeamSplitRecord,
  TeamStatsSummary,
  TeamSummary,
} from './src/types/football.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const LFA_BASE = 'https://live-football-api.com/api/v1';
const ESPN_SITE_BASE = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
const ESPN_API_BASE = 'https://site.api.espn.com/apis/v2/sports/soccer';
const LIVESCORE_API_BASE = 'https://prod-public-api.livescore.com/v1/api/app';
const LIVESCORE_IMG_BASE = 'https://lsm-static-prod.livescore.com/medium/';
const TUR_CUP_LEAGUE: LeagueItem = {
  id: 'tur.cup',
  name: 'Ziraat Türkiye Kupası',
  country: 'Türkiye',
};
const DEFAULT_TIMEZONE = 'Europe/Istanbul';
const CACHE_MAX_ENTRIES = 400;
const REQUEST_TIMEOUT_MS = 12000;

interface EspnLeagueDef {
  slug: string;
  name: string;
  country: string;
  logo?: string;
}

const ESPN_LEAGUES: EspnLeagueDef[] = [
  { slug: 'tur.1', name: 'Trendyol Süper Lig', country: 'Türkiye' },
  { slug: 'tur.2', name: 'Trendyol 1. Lig', country: 'Türkiye' },
  { slug: 'uefa.champions', name: 'UEFA Şampiyonlar Ligi', country: 'Avrupa' },
  { slug: 'uefa.europa', name: 'UEFA Avrupa Ligi', country: 'Avrupa' },
  { slug: 'uefa.europa.conf', name: 'UEFA Konferans Ligi', country: 'Avrupa' },
  { slug: 'uefa.nations', name: 'UEFA Uluslar Ligi', country: 'Avrupa' },
  { slug: 'eng.1', name: 'Premier League', country: 'İngiltere' },
  { slug: 'eng.2', name: 'Championship', country: 'İngiltere' },
  { slug: 'esp.1', name: 'La Liga', country: 'İspanya' },
  { slug: 'ita.1', name: 'Serie A', country: 'İtalya' },
  { slug: 'ger.1', name: 'Bundesliga', country: 'Almanya' },
  { slug: 'fra.1', name: 'Ligue 1', country: 'Fransa' },
  { slug: 'ned.1', name: 'Eredivisie', country: 'Hollanda' },
  { slug: 'por.1', name: 'Liga Portugal', country: 'Portekiz' },
  { slug: 'bel.1', name: 'Pro League', country: 'Belçika' },
  { slug: 'sco.1', name: 'Premiership', country: 'İskoçya' },
  { slug: 'gre.1', name: 'Super League', country: 'Yunanistan' },
  { slug: 'eng.fa', name: 'FA Cup', country: 'İngiltere' },
  { slug: 'eng.league_cup', name: 'EFL Cup', country: 'İngiltere' },
  { slug: 'esp.copa_del_rey', name: 'Copa del Rey', country: 'İspanya' },
  { slug: 'ita.coppa_italia', name: 'Coppa Italia', country: 'İtalya' },
  { slug: 'ger.dfb_pokal', name: 'DFB-Pokal', country: 'Almanya' },
  { slug: 'fra.coupe_de_france', name: 'Coupe de France', country: 'Fransa' },
];

const ESPN_LEAGUE_MAP = new Map<string, EspnLeagueDef>(
  ESPN_LEAGUES.map((l) => [l.slug, l])
);

interface CacheEntry {
  expiresAt: number;
  fetchedAt: string;
  data: unknown;
}

const cache = new Map<string, CacheEntry>();

function getCachedEntry(key: string): CacheEntry | null {
  const entry = cache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    cache.delete(key);
    return null;
  }
  return entry;
}

function getCached(key: string): unknown | null {
  return getCachedEntry(key)?.data ?? null;
}

function setCached(key: string, data: unknown, ttlMs: number): string {
  if (cache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) cache.delete(oldestKey);
  }
  const fetchedAt = new Date().toISOString();
  cache.set(key, { expiresAt: Date.now() + ttlMs, fetchedAt, data });
  return fetchedAt;
}

function getLfaApiKey(): string {
  return (process.env.LIVE_FOOTBALL_API_KEY || '').trim();
}

function useLfaProvider(): boolean {
  return process.env.USE_LIVE_FOOTBALL_API === 'true' && Boolean(getLfaApiKey());
}

function getActiveProvider(): DataProviderId {
  return useLfaProvider() ? 'live-football-api' : 'espn-public';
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

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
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
  return /^[a-zA-Z0-9._-]{1,64}$/.test(value);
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

function formatTimeFromIso(
  iso: string | undefined,
  timeZone: string,
  dateHint?: string
): string | null {
  if (!iso) return null;
  const matchHHMM = iso.match(/^(\d{1,2}):(\d{2})$/);
  let parsed: Date;
  if (matchHHMM) {
    const hh = matchHHMM[1].padStart(2, '0');
    const mm = matchHHMM[2];
    const baseDate = dateHint && isValidDate(dateHint) ? dateHint : getTodayDateString('UTC');
    parsed = new Date(`${baseDate}T${hh}:${mm}:00Z`);
  } else {
    parsed = new Date(iso);
  }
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

function parseEspnCompositeId(rawId: string): { slug: string; eventId: string } | null {
  const parts = rawId.split('__');
  if (parts.length !== 2) return null;
  const [slug, eventId] = parts;
  if (!ESPN_LEAGUE_MAP.has(slug)) return null;
  if (!/^\d{4,15}$/.test(eventId)) return null;
  return { slug, eventId };
}

function classifyEspnStatus(
  statusObj: Record<string, unknown> | null,
  kickoffTime: string | null
): { status: MatchStatus; statusText: string; rawStatus: string; minute: string | null } {
  const typeObj = asRecord(statusObj?.type);
  const state = (asString(typeObj?.state) || '').toLowerCase();
  const name = (asString(typeObj?.name) || '').toUpperCase();
  const shortDetail = asString(typeObj?.shortDetail) || '';
  const displayClock = asString(statusObj?.displayClock) || '';

  if (name.includes('HALFTIME') || shortDetail.toUpperCase() === 'HT') {
    return { status: 'ht', statusText: 'İY', rawStatus: name || 'HT', minute: '45' };
  }
  if (name.includes('POSTPONED')) {
    return { status: 'postponed', statusText: 'Ert.', rawStatus: name, minute: null };
  }
  if (name.includes('CANCEL') || name.includes('ABANDON')) {
    return { status: 'cancelled', statusText: 'İpt.', rawStatus: name, minute: null };
  }
  if (state === 'in') {
    const cleanMin = (displayClock || shortDetail).replace(/\s+/g, '');
    return {
      status: 'live',
      statusText: cleanMin || 'Canlı',
      rawStatus: name || 'IN',
      minute: cleanMin || null,
    };
  }
  if (state === 'post') {
    const text = name.includes('PEN') ? 'PEN' : name.includes('AET') ? 'UZ' : 'MS';
    return { status: 'ft', statusText: text, rawStatus: name || 'FT', minute: null };
  }
  return {
    status: 'upcoming',
    statusText: kickoffTime || 'Planlı',
    rawStatus: name || 'NS',
    minute: null,
  };
}

function normalizeEspnEvent(
  eventRaw: unknown,
  leagueDef: EspnLeagueDef,
  leagueLogo: string | undefined,
  timeZone: string
): MatchSummary | null {
  const ev = asRecord(eventRaw);
  if (!ev) return null;
  const eventId = asString(ev.id);
  if (!eventId) return null;

  const comp = asRecord(asArray(ev.competitions)[0]);
  const competitors = asArray(comp?.competitors).map(asRecord).filter(Boolean) as Array<
    Record<string, unknown>
  >;
  if (competitors.length < 2) return null;

  const homeComp =
    competitors.find((c) => asString(c.homeAway)?.toLowerCase() === 'home') ||
    competitors[0];
  const awayComp =
    competitors.find((c) => asString(c.homeAway)?.toLowerCase() === 'away') ||
    competitors[1];

  const homeTeam = asRecord(homeComp.team);
  const awayTeam = asRecord(awayComp.team);

  const kickoffIso = asString(comp?.date ?? ev.date) || null;
  const kickoffTime = formatTimeFromIso(kickoffIso || undefined, timeZone);

  const statusObj = asRecord(comp?.status ?? ev.status);
  const { status, statusText, rawStatus, minute } = classifyEspnStatus(
    statusObj,
    kickoffTime
  );

  const homeScore = status === 'upcoming' ? null : asNumber(homeComp.score);
  const awayScore = status === 'upcoming' ? null : asNumber(awayComp.score);

  const detailsArr = asArray(comp?.details);
  let redHome = 0;
  let redAway = 0;
  const homeTeamId = asString(homeTeam?.id) || '';
  const awayTeamId = asString(awayTeam?.id) || '';
  for (const d of detailsArr) {
    const dr = asRecord(d);
    if (!dr) continue;
    const isRed = dr.redCard === true;
    if (!isRed) continue;
    const tId = asString(asRecord(dr.team)?.id);
    if (tId && tId === homeTeamId) redHome++;
    else if (tId && tId === awayTeamId) redAway++;
  }

  const venueObj = asRecord(comp?.venue);
  const venue = asString(venueObj?.fullName ?? venueObj?.displayName) || null;

  const seasonObj = asRecord(ev.season);
  const round = asString(seasonObj?.slug) || undefined;

  let matchDate: string | null = null;
  if (kickoffIso) {
    const parsedDt = new Date(kickoffIso);
    if (!Number.isNaN(parsedDt.getTime())) {
      try {
        const parts = new Intl.DateTimeFormat('en-CA', {
          timeZone,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
        }).formatToParts(parsedDt);
        const y = parts.find((p) => p.type === 'year')?.value;
        const m = parts.find((p) => p.type === 'month')?.value;
        const d = parts.find((p) => p.type === 'day')?.value;
        if (y && m && d) matchDate = `${y}-${m}-${d}`;
      } catch {
        matchDate = kickoffIso.slice(0, 10);
      }
    }
  }

  return {
    id: `${leagueDef.slug}__${eventId}`,
    leagueId: leagueDef.slug,
    leagueName: leagueDef.name,
    leagueCountry: leagueDef.country,
    leagueLogo: safeHttpUrl(leagueLogo ?? leagueDef.logo),
    round: round && !/^\d+$/.test(round) ? round.replace(/-/g, ' ') : undefined,
    status,
    statusText,
    rawStatus,
    minute,
    kickoffTime,
    kickoffIso,
    matchDate,
    venue,
    home: {
      id: homeTeamId,
      name: asString(homeTeam?.displayName ?? homeTeam?.shortDisplayName ?? homeTeam?.name) || 'Ev Sahibi',
      logo: safeHttpUrl(homeTeam?.logo ?? asRecord(asArray(homeTeam?.logos)[0])?.href),
    },
    away: {
      id: awayTeamId,
      name: asString(awayTeam?.displayName ?? awayTeam?.shortDisplayName ?? awayTeam?.name) || 'Deplasman',
      logo: safeHttpUrl(awayTeam?.logo ?? asRecord(asArray(awayTeam?.logos)[0])?.href),
    },
    score: {
      home: homeScore,
      away: awayScore,
    },
    redCards: redHome > 0 || redAway > 0 ? { home: redHome, away: redAway } : undefined,
  };
}

async function fetchEspnJson(url: string, cacheKey: string, ttlMs: number): Promise<unknown> {
  const cached = getCached(cacheKey);
  if (cached) return cached;

  const res = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`ESPN HTTP ${res.status}`);
  }
  const data = await res.json();
  setCached(cacheKey, data, ttlMs);
  return data;
}

const ESPN_STAT_MAP: Array<{ key: string; label: string; isPct?: boolean }> = [
  { key: 'possessionPct', label: 'Topla Oynama', isPct: true },
  { key: 'totalShots', label: 'Toplam Şut' },
  { key: 'shotsOnTarget', label: 'İsabetli Şut' },
  { key: 'blockedShots', label: 'Engellenen Şut' },
  { key: 'wonCorners', label: 'Korner' },
  { key: 'foulsCommitted', label: 'Faul' },
  { key: 'offsides', label: 'Ofsayt' },
  { key: 'saves', label: 'Kaleci Kurtarışı' },
  { key: 'totalPasses', label: 'Toplam Pas' },
  { key: 'accuratePasses', label: 'İsabetli Pas' },
  { key: 'totalTackles', label: 'Müdahale' },
  { key: 'yellowCards', label: 'Sarı Kart' },
  { key: 'redCards', label: 'Kırmızı Kart' },
];

function classifyEventType(rawType: string, detail: string): MatchEventType {
  const combined = `${rawType} ${detail}`.toLowerCase();
  if (combined.includes('own goal') || combined.includes('own-goal') || combined.includes('kendi kalesine')) {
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
  if (
    combined.includes('second yellow') ||
    combined.includes('yellowred') ||
    combined.includes('yellow-red') ||
    combined.includes('2. sarı')
  ) {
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

function normalizeEspnSummary(
  payload: unknown,
  leagueDef: EspnLeagueDef,
  eventId: string,
  timeZone: string
): {
  match: MatchSummary | null;
  events: MatchEvent[];
  stats: MatchStat[];
  lineups: { home: TeamLineup | null; away: TeamLineup | null };
  teamForms: TeamFormGroup[];
  referee: string | null;
  venue: string | null;
  attendance: string | null;
} {
  const root = asRecord(payload) ?? {};
  const header = asRecord(root.header);
  const comp = asRecord(asArray(header?.competitions)[0]);
  const competitors = asArray(comp?.competitors).map(asRecord).filter(Boolean) as Array<
    Record<string, unknown>
  >;
  const homeComp =
    competitors.find((c) => asString(c.homeAway)?.toLowerCase() === 'home') ||
    competitors[0] ||
    null;
  const awayComp =
    competitors.find((c) => asString(c.homeAway)?.toLowerCase() === 'away') ||
    competitors[1] ||
    null;

  const homeTeam = asRecord(homeComp?.team);
  const awayTeam = asRecord(awayComp?.team);
  const homeId = asString(homeTeam?.id) || '';
  const awayId = asString(awayTeam?.id) || '';
  const homeName = asString(homeTeam?.displayName ?? homeTeam?.name) || 'Ev Sahibi';
  const awayName = asString(awayTeam?.displayName ?? awayTeam?.name) || 'Deplasman';

  const kickoffIso = asString(comp?.date) || null;
  const kickoffTime = formatTimeFromIso(kickoffIso || undefined, timeZone);
  const statusInfo = classifyEspnStatus(asRecord(comp?.status), kickoffTime);
  const gameInfo = asRecord(root.gameInfo);
  const venue = asString(asRecord(gameInfo?.venue)?.fullName) || null;
  const officials = asArray(gameInfo?.officials)
    .map((o) => asString(asRecord(o)?.displayName))
    .filter(Boolean) as string[];
  const referee = officials[0] || null;
  const attendance = asString(gameInfo?.attendance) || null;

  const match: MatchSummary | null = homeComp && awayComp
    ? {
        id: `${leagueDef.slug}__${eventId}`,
        leagueId: leagueDef.slug,
        leagueName: leagueDef.name,
        leagueCountry: leagueDef.country,
        status: statusInfo.status,
        statusText: statusInfo.statusText,
        rawStatus: statusInfo.rawStatus,
        minute: statusInfo.minute,
        kickoffTime,
        kickoffIso,
        venue,
        home: {
          id: homeId,
          name: homeName,
          logo: safeHttpUrl(asRecord(asArray(homeTeam?.logos)[0])?.href ?? homeTeam?.logo),
        },
        away: {
          id: awayId,
          name: awayName,
          logo: safeHttpUrl(asRecord(asArray(awayTeam?.logos)[0])?.href ?? awayTeam?.logo),
        },
        score: {
          home: statusInfo.status === 'upcoming' ? null : asNumber(homeComp.score),
          away: statusInfo.status === 'upcoming' ? null : asNumber(awayComp.score),
        },
      }
    : null;

  // Events
  const events: MatchEvent[] = [];
  for (let i = 0; i < asArray(root.keyEvents).length; i++) {
    const ev = asRecord(asArray(root.keyEvents)[i]);
    if (!ev) continue;
    const typeObj = asRecord(ev.type);
    const rawType = `${asString(typeObj?.type) || ''} ${asString(typeObj?.text) || ''}`;
    const shortText = asString(ev.shortText) || '';
    const fullText = asString(ev.text) || '';
    const clockVal = asString(asRecord(ev.clock)?.displayValue) || '—';
    const evTeamId = asString(asRecord(ev.team)?.id);
    const side: 'home' | 'away' | 'neutral' =
      evTeamId && evTeamId === homeId
        ? 'home'
        : evTeamId && evTeamId === awayId
        ? 'away'
        : 'neutral';

    const participants = asArray(ev.participants);
    const p0 = asString(asRecord(asRecord(participants[0])?.athlete)?.displayName);
    const p1 = asString(asRecord(asRecord(participants[1])?.athlete)?.displayName);

    const evType = classifyEventType(rawType, fullText);
    events.push({
      id: asString(ev.id) || `ev-${i}`,
      minute: clockVal,
      side,
      type: evType,
      player: p0 || shortText || 'Oyuncu',
      assist: p1 && evType !== 'sub' ? p1 : undefined,
      detail:
        evType === 'sub' && p1
          ? `Yerine giren: ${p0 || ''}, Çıkan: ${p1}`.trim()
          : undefined,
    });
  }

  // Stats
  const boxTeams = asArray(asRecord(root.boxscore)?.teams)
    .map(asRecord)
    .filter(Boolean) as Array<Record<string, unknown>>;
  const stats: MatchStat[] = [];
  if (boxTeams.length >= 2) {
    const homeBox =
      boxTeams.find((t) => asString(asRecord(t.team)?.id) === homeId) || boxTeams[0];
    const awayBox =
      boxTeams.find((t) => asString(asRecord(t.team)?.id) === awayId) || boxTeams[1];

    const hMap = new Map<string, string>();
    const aMap = new Map<string, string>();
    for (const st of asArray(homeBox.statistics)) {
      const sr = asRecord(st);
      const k = asString(sr?.name);
      const v = asString(sr?.displayValue);
      if (k && v !== undefined) hMap.set(k, v);
    }
    for (const st of asArray(awayBox.statistics)) {
      const sr = asRecord(st);
      const k = asString(sr?.name);
      const v = asString(sr?.displayValue);
      if (k && v !== undefined) aMap.set(k, v);
    }

    for (const def of ESPN_STAT_MAP) {
      const hRaw = hMap.get(def.key);
      const aRaw = aMap.get(def.key);
      if (hRaw === undefined && aRaw === undefined) continue;
      const hNum = parseFloat((hRaw || '0').replace('%', '')) || 0;
      const aNum = parseFloat((aRaw || '0').replace('%', '')) || 0;
      const total = hNum + aNum;
      const homePct = total > 0 ? Math.round((hNum / total) * 100) : 50;
      stats.push({
        label: def.label,
        home: def.isPct ? `${hRaw || '0'}%` : hRaw || '0',
        away: def.isPct ? `${aRaw || '0'}%` : aRaw || '0',
        homePct,
        awayPct: 100 - homePct,
      });
    }
  }

  // Lineups
  const rosters = asArray(root.rosters)
    .map(asRecord)
    .filter(Boolean) as Array<Record<string, unknown>>;
  const buildLineup = (r: Record<string, unknown> | undefined, fallbackName: string): TeamLineup | null => {
    if (!r) return null;
    const teamRec = asRecord(r.team);
    const starting: LineupPlayer[] = [];
    const substitutes: LineupPlayer[] = [];
    for (const item of asArray(r.roster)) {
      const pr = asRecord(item);
      if (!pr) continue;
      const athlete = asRecord(pr.athlete);
      const name = asString(athlete?.displayName ?? athlete?.fullName);
      if (!name) continue;
      const player: LineupPlayer = {
        id: asString(athlete?.id),
        name,
        number: asString(pr.jersey),
        position: asString(asRecord(pr.position)?.abbreviation),
      };
      if (pr.starter === true) starting.push(player);
      else substitutes.push(player);
    }
    if (starting.length === 0 && substitutes.length === 0) return null;
    return {
      name: asString(teamRec?.displayName ?? teamRec?.name) || fallbackName,
      formation: asString(r.formation),
      starting,
      substitutes,
    };
  };

  const homeRoster = rosters.find((r) => asString(asRecord(r.team)?.id) === homeId) || rosters[0];
  const awayRoster = rosters.find((r) => asString(asRecord(r.team)?.id) === awayId) || rosters[1];

  // Recent 5 games form
  const teamForms: TeamFormGroup[] = [];
  for (const grp of asArray(root.lastFiveGames)) {
    const gr = asRecord(grp);
    if (!gr) continue;
    const tName = asString(asRecord(gr.team)?.displayName ?? asRecord(gr.team)?.name);
    if (!tName) continue;
    const list: H2HMatch[] = [];
    for (let i = 0; i < asArray(gr.events).length; i++) {
      const me = asRecord(asArray(gr.events)[i]);
      if (!me) continue;
      const opponent = asString(asRecord(me.opponent)?.displayName) || 'Rakip';
      const atVs = asString(me.atVs) || 'vs';
      const scoreStr = asString(me.score) || '';
      const scoreMatch = scoreStr.match(/(\d+)\s*[-:]\s*(\d+)/);
      const rawDate = asString(me.gameDate) || '';
      const dateShort = rawDate ? rawDate.slice(0, 10) : '—';
      const grRes = (asString(me.gameResult) || '').toUpperCase();
      const result: 'W' | 'D' | 'L' | undefined =
        grRes === 'W' || grRes === 'D' || grRes === 'L' ? grRes : undefined;

      // ESPN lastFiveGames lists the winning score first rather than home-away order.
      let homeScore: number | null = null;
      let awayScore: number | null = null;
      if (scoreMatch) {
        const a = Number(scoreMatch[1]);
        const b = Number(scoreMatch[2]);
        const high = Math.max(a, b);
        const low = Math.min(a, b);
        let teamScore = a;
        let oppScore = b;
        if (result === 'W') {
          teamScore = high;
          oppScore = low;
        } else if (result === 'L') {
          teamScore = low;
          oppScore = high;
        } else if (result === 'D') {
          teamScore = a;
          oppScore = a;
        }
        if (atVs === '@') {
          homeScore = oppScore;
          awayScore = teamScore;
        } else {
          homeScore = teamScore;
          awayScore = oppScore;
        }
      }

      list.push({
        id: asString(me.id) || `f-${i}`,
        date: dateShort,
        league: asString(me.leagueName),
        homeName: atVs === '@' ? opponent : tName,
        awayName: atVs === '@' ? tName : opponent,
        homeScore,
        awayScore,
        result,
      });
    }
    if (list.length > 0) {
      teamForms.push({ teamName: tName, matches: list });
    }
  }

  return {
    match,
    events,
    stats,
    lineups: {
      home: buildLineup(homeRoster, homeName),
      away: buildLineup(awayRoster, awayName),
    },
    teamForms,
    referee,
    venue,
    attendance,
  };
}

function normalizeEspnStandings(payload: unknown, slug: string): {
  leagueName?: string;
  season?: string;
  rows: StandingRow[];
} {
  const root = asRecord(payload) ?? {};
  const leagueDef = ESPN_LEAGUE_MAP.get(slug);
  const child = asRecord(asArray(root.children)[0]) ?? root;
  const firstSeason = asRecord(asArray(root.seasons)[0]);
  const season = asString(
    firstSeason?.displayName ??
      firstSeason?.seasonYears ??
      asRecord(child.season)?.displayName ??
      asRecord(root.season)?.year
  );
  const entries = asArray(asRecord(child.standings)?.entries);

  const rows: StandingRow[] = [];
  for (let i = 0; i < entries.length; i++) {
    const entry = asRecord(entries[i]);
    if (!entry) continue;
    const team = asRecord(entry.team);
    const name = asString(team?.displayName ?? team?.name);
    if (!name) continue;
    const statMap = new Map<string, number>();
    for (const st of asArray(entry.stats)) {
      const sr = asRecord(st);
      const k = asString(sr?.name);
      const v = asNumber(sr?.value);
      if (k && v !== null) statMap.set(k, v);
    }

    const played = statMap.get('gamesPlayed') ?? 0;
    const won = statMap.get('wins') ?? 0;
    const drawn = statMap.get('ties') ?? 0;
    const lost = statMap.get('losses') ?? 0;
    const goalsFor = statMap.get('pointsFor') ?? 0;
    const goalsAgainst = statMap.get('pointsAgainst') ?? 0;
    const goalDiff = statMap.get('pointDifferential') ?? goalsFor - goalsAgainst;
    const points = statMap.get('points') ?? won * 3 + drawn;
    const rank = statMap.get('rank') ?? i + 1;

    rows.push({
      rank,
      teamId: asString(team?.id) || '',
      teamName: name,
      teamLogo: safeHttpUrl(asRecord(asArray(team?.logos)[0])?.href ?? team?.logo),
      played,
      won,
      drawn,
      lost,
      goalsFor,
      goalsAgainst,
      goalDiff,
      points,
    });
  }

  rows.sort((a, b) => a.rank - b.rank || b.points - a.points || b.goalDiff - a.goalDiff);

  return {
    leagueName: leagueDef?.name || asString(root.name),
    season,
    rows,
  };
}

// ============================================================
// Optional Upgraded Provider: live-football-api.com (when key set)
// ============================================================

function extractCredits(payload: unknown): number | null {
  const rec = asRecord(payload);
  if (!rec) return null;
  return (
    asNumber(rec.credits_remaining) ??
    asNumber(rec.remaining_credits) ??
    asNumber(asRecord(rec.meta)?.credits_remaining)
  );
}

function classifyLfaStatus(
  rawStatusInput: string | undefined,
  minuteInput: string | undefined,
  kickoffTime: string | null
): { status: MatchStatus; statusText: string; rawStatus: string } {
  const raw = (rawStatusInput || '').trim();
  const upper = raw.toUpperCase();
  const minClean = (minuteInput || '').replace(/['\s]+/g, '');

  if (upper === 'HT' || upper === 'HALF TIME' || upper === 'HALFTIME' || upper === 'BT') {
    return { status: 'ht', statusText: 'İY', rawStatus: raw || 'HT' };
  }
  if (
    upper === 'FT' ||
    upper === 'AET' ||
    upper === 'PEN' ||
    upper === 'FINISHED' ||
    upper === 'ENDED' ||
    upper === 'FULL TIME'
  ) {
    return {
      status: 'ft',
      statusText: upper === 'AET' ? 'UZ' : upper === 'PEN' ? 'PEN' : 'MS',
      rawStatus: raw || 'FT',
    };
  }
  if (upper === 'PST' || upper === 'POSTPONED' || upper === 'SUSP' || upper === 'INT') {
    return { status: 'postponed', statusText: 'Ert.', rawStatus: raw || 'PST' };
  }
  if (upper === 'CANC' || upper === 'CANCELLED' || upper === 'ABD') {
    return { status: 'cancelled', statusText: 'İpt.', rawStatus: raw || 'CANC' };
  }
  if (
    upper === 'LIVE' ||
    upper === 'IN PLAY' ||
    upper === 'INPLAY' ||
    upper === '1H' ||
    upper === '2H' ||
    upper === 'ET' ||
    /^\d{1,3}(\+\d{1,2})?'?$/.test(upper)
  ) {
    const displayMin = minClean
      ? `${minClean}'`
      : /^\d{1,3}(\+\d{1,2})?'?$/.test(upper)
      ? `${upper.replace("'", '')}'`
      : 'Canlı';
    return { status: 'live', statusText: displayMin, rawStatus: raw || 'LIVE' };
  }
  if (upper === 'NS' || upper === 'SCHEDULED' || upper === 'UPCOMING' || upper === '') {
    return { status: 'upcoming', statusText: kickoffTime || 'Planlı', rawStatus: raw || 'NS' };
  }
  return { status: 'other', statusText: raw || '—', rawStatus: raw };
}

function normalizeLfaTeam(raw: unknown, fallbackName = 'Takım') {
  const rec = asRecord(raw);
  if (!rec) return { id: '', name: asString(raw) || fallbackName };
  return {
    id: asString(rec.id ?? rec.team_id) || '',
    name: asString(rec.name ?? rec.team_name ?? rec.short_name) || fallbackName,
    logo: safeHttpUrl(rec.logo ?? rec.badge ?? rec.image ?? rec.crest),
  };
}

function normalizeLfaMatch(
  raw: unknown,
  fallbackLeague: { id?: string; name?: string; country?: string; logo?: string } = {},
  timeZone = DEFAULT_TIMEZONE,
  dateHint?: string
): MatchSummary | null {
  const rec = asRecord(raw);
  if (!rec) return null;
  const id = asString(rec.id ?? rec.match_id ?? rec.fixture_id);
  if (!id) return null;

  const leagueRec = asRecord(rec.league ?? rec.competition);
  const home = normalizeLfaTeam(
    rec.home ?? rec.home_team ?? asRecord(rec.teams)?.home,
    asString(rec.home_name) || 'Ev Sahibi'
  );
  const away = normalizeLfaTeam(
    rec.away ?? rec.away_team ?? asRecord(rec.teams)?.away,
    asString(rec.away_name) || 'Deplasman'
  );
  const scoreRec = asRecord(rec.score ?? rec.goals);
  const kickoffIso = asString(rec.kickoff ?? rec.date ?? rec.start_time) || null;
  const timeField = asString(rec.time ?? rec.match_time);
  const kickoffTime = formatTimeFromIso(kickoffIso || timeField, timeZone, dateHint);
  const minuteRaw = asString(rec.minute ?? rec.elapsed ?? asRecord(rec.status)?.elapsed);
  const statusRaw = asString(asRecord(rec.status)?.short ?? rec.status ?? rec.match_status);
  const { status, statusText, rawStatus } = classifyLfaStatus(statusRaw, minuteRaw, kickoffTime);

  return {
    id,
    leagueId: asString(leagueRec?.id ?? rec.league_id ?? fallbackLeague.id) || 'other',
    leagueName: asString(leagueRec?.name ?? rec.league_name ?? fallbackLeague.name) || 'Diğer Ligler',
    leagueCountry: asString(leagueRec?.country ?? rec.country ?? fallbackLeague.country),
    leagueLogo: safeHttpUrl(leagueRec?.logo ?? rec.league_logo ?? fallbackLeague.logo),
    round: asString(leagueRec?.round ?? rec.round),
    status,
    statusText,
    rawStatus,
    minute: minuteRaw || null,
    kickoffTime,
    kickoffIso,
    venue: asString(asRecord(rec.venue)?.name ?? rec.venue) || null,
    home,
    away,
    score: {
      home: status === 'upcoming' ? null : asNumber(scoreRec?.home ?? rec.home_score),
      away: status === 'upcoming' ? null : asNumber(scoreRec?.away ?? rec.away_score),
      htHome: asNumber(asRecord(scoreRec?.halftime)?.home ?? rec.ht_home),
      htAway: asNumber(asRecord(scoreRec?.halftime)?.away ?? rec.ht_away),
    },
  };
}

function extractLfaMatches(payload: unknown, timeZone: string, dateHint?: string): MatchSummary[] {
  const rec = asRecord(payload);
  const dataNode = asRecord(rec?.data) ?? rec;
  const list =
    (Array.isArray(dataNode?.matches) && dataNode.matches) ||
    (Array.isArray(dataNode?.fixtures) && dataNode.fixtures) ||
    (Array.isArray(rec?.data) && rec.data) ||
    [];
  const out: MatchSummary[] = [];
  for (const item of list) {
    const ir = asRecord(item);
    if (ir && Array.isArray(ir.matches)) {
      const meta = {
        id: asString(ir.league_id ?? ir.id),
        name: asString(ir.league_name ?? ir.name),
        country: asString(ir.country),
        logo: safeHttpUrl(ir.logo ?? ir.league_logo),
      };
      for (const sub of ir.matches) {
        const m = normalizeLfaMatch(sub, meta, timeZone, dateHint);
        if (m) out.push(m);
      }
    } else {
      const m = normalizeLfaMatch(item, {}, timeZone, dateHint);
      if (m) out.push(m);
    }
  }
  return out;
}

async function callLfaUpstream(
  endpoint: string,
  params: Record<string, string>,
  cacheKey: string,
  ttlMs: number
): Promise<
  | { ok: true; data: unknown }
  | { ok: false; status: number; code: string; message: string }
> {
  const apiKey = getLfaApiKey();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      code: 'API_KEY_MISSING',
      message: 'LIVE_FOOTBALL_API_KEY tanımlı değil.',
    };
  }
  const cached = getCached(cacheKey);
  if (cached) return { ok: true, data: cached };

  const url = new URL(`${LFA_BASE}/${endpoint}`);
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
    const json = await response.json();
    const jr = asRecord(json);
    if (!response.ok || jr?.success === false) {
      return {
        ok: false,
        status: response.status >= 400 ? response.status : 502,
        code: response.status === 429 ? 'RATE_LIMIT' : 'UPSTREAM_ERROR',
        message: asString(jr?.message ?? jr?.error) || 'Canlı veri sağlayıcısından yanıt alınamadı.',
      };
    }
    setCached(cacheKey, json, ttlMs);
    return { ok: true, data: json };
  } catch {
    return {
      ok: false,
      status: 502,
      code: 'UPSTREAM_ERROR',
      message: 'live-football-api.com bağlantısı kurulamadı.',
    };
  }
}

// ============================================================
// LiveScore Public API — Ziraat Türkiye Kupası (keyless)
// ============================================================

function parseTurCupId(rawId: string): string | null {
  const m = rawId.match(/^tur_cup__(\d{4,15})$/);
  return m ? m[1] : null;
}

async function fetchLiveScoreJson(url: string, cacheKey: string, ttlMs: number): Promise<unknown> {
  const cached = getCached(cacheKey);
  if (cached !== null) return cached;
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      'User-Agent':
        'Mozilla/5.0 (compatible; Skorburda/1.0; +https://skorburda.local)',
    },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`LIVESCORE_${response.status}`);
  }
  const json = await response.json();
  setCached(cacheKey, json, ttlMs);
  return json;
}

function parseLiveScoreEsd(
  esdRaw: unknown,
  isUtc: boolean
): { matchDate: string | null; kickoffTime: string | null; kickoffIso: string | null } {
  const str = asString(esdRaw);
  if (!str || !/^\d{14}$/.test(str)) {
    return { matchDate: null, kickoffTime: null, kickoffIso: null };
  }
  const y = str.slice(0, 4);
  const mo = str.slice(4, 6);
  const d = str.slice(6, 8);
  const hh = str.slice(8, 10);
  const mm = str.slice(10, 12);
  const ss = str.slice(12, 14);

  if (!isUtc) {
    // /date/soccer/{YYYYMMDD}/3 returns timestamps already in UTC+3 (TSİ)
    const kickoffIso = `${y}-${mo}-${d}T${hh}:${mm}:${ss}+03:00`;
    return {
      matchDate: `${y}-${mo}-${d}`,
      kickoffTime: `${hh}:${mm}`,
      kickoffIso,
    };
  }

  // /scoreboard/soccer/{Eid} returns UTC timestamps
  const dt = new Date(`${y}-${mo}-${d}T${hh}:${mm}:${ss}Z`);
  if (Number.isNaN(dt.getTime())) {
    return { matchDate: null, kickoffTime: null, kickoffIso: null };
  }
  const iso = dt.toISOString();
  let matchDate = iso.slice(0, 10);
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: DEFAULT_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(dt);
    const py = parts.find((p) => p.type === 'year')?.value;
    const pm = parts.find((p) => p.type === 'month')?.value;
    const pd = parts.find((p) => p.type === 'day')?.value;
    if (py && pm && pd) matchDate = `${py}-${pm}-${pd}`;
  } catch {
    // Keep UTC date fallback
  }
  return {
    matchDate,
    kickoffTime: formatTimeFromIso(iso, DEFAULT_TIMEZONE),
    kickoffIso: iso,
  };
}

function classifyLiveScoreStatus(
  epsRaw: unknown,
  eprRaw: unknown,
  kickoffTime: string | null
): { status: MatchStatus; statusText: string; rawStatus: string; minute: string | null } {
  const eps = (asString(epsRaw) || '').trim();
  const upper = eps.toUpperCase();
  const epr = asNumber(eprRaw);

  if (upper === 'HT') {
    return { status: 'ht', statusText: 'İY', rawStatus: eps, minute: 'İY' };
  }
  if (upper === 'FT' || upper === 'FINISHED') {
    return { status: 'ft', statusText: 'MS', rawStatus: eps, minute: null };
  }
  if (upper === 'AET') {
    return { status: 'ft', statusText: 'UZ', rawStatus: eps, minute: null };
  }
  if (upper === 'AP' || upper === 'PEN') {
    return { status: 'ft', statusText: 'PEN', rawStatus: eps, minute: null };
  }
  if (upper.startsWith('POSTP') || upper === 'PPD') {
    return { status: 'postponed', statusText: 'Ert.', rawStatus: eps, minute: null };
  }
  if (upper.startsWith('CANC') || upper === 'ABD' || upper === 'AWARDED') {
    return { status: 'cancelled', statusText: 'İpt.', rawStatus: eps, minute: null };
  }
  if (upper === 'NS' || upper === '' || upper === 'TBD') {
    return {
      status: 'upcoming',
      statusText: kickoffTime || '--:--',
      rawStatus: eps || 'NS',
      minute: null,
    };
  }
  if (/^\d{1,3}(\+\d{1,2})?'?$/.test(eps) || epr === 1) {
    const cleanMin = eps.includes("'") ? eps : /^\d/.test(eps) ? `${eps}'` : 'CANLI';
    return { status: 'live', statusText: cleanMin, rawStatus: eps, minute: cleanMin };
  }
  if (epr === 2) {
    return { status: 'ft', statusText: 'MS', rawStatus: eps, minute: null };
  }
  return {
    status: 'upcoming',
    statusText: kickoffTime || eps || '--:--',
    rawStatus: eps,
    minute: null,
  };
}

function buildLiveScoreLogo(imgRaw: unknown): string | undefined {
  const img = asString(imgRaw);
  if (!img) return undefined;
  const cleaned = img.replace(/^\/+/, '');
  return safeHttpUrl(`${LIVESCORE_IMG_BASE}${cleaned}`);
}

function translateTurCupRound(stageName: string | undefined): string {
  if (!stageName) return 'Ziraat Türkiye Kupası';
  const lower = stageName.toLowerCase();
  if (lower.includes('qualification')) return 'Eleme Turu';
  if (lower.includes('round of 16')) return 'Son 16 Turu';
  if (lower.includes('quarter')) return 'Çeyrek Final';
  if (lower.includes('semi')) return 'Yarı Final';
  if (lower.includes('final')) return 'Final';
  if (lower.includes('group')) {
    const grp = stageName.match(/group\s+([a-z0-9]+)/i);
    return grp ? `Grup ${grp[1].toUpperCase()}` : 'Grup Aşaması';
  }
  return stageName.replace(/turkiye cup:?\s*/i, '').trim() || 'Eleme Turu';
}

function normalizeLiveScoreCupEvent(
  evRaw: unknown,
  stageRaw: Record<string, unknown> | null,
  isUtc: boolean
): MatchSummary | null {
  const ev = asRecord(evRaw);
  if (!ev) return null;
  const eid = asString(ev.Eid);
  if (!eid || !/^\d{4,15}$/.test(eid)) return null;

  const t1 = asRecord(asArray(ev.T1)[0]);
  const t2 = asRecord(asArray(ev.T2)[0]);
  const homeName = asString(t1?.Nm);
  const awayName = asString(t2?.Nm);
  if (!homeName || !awayName) return null;

  const homeRawId = asString(t1?.ID) || '';
  const awayRawId = asString(t2?.ID) || '';

  const timeInfo = parseLiveScoreEsd(ev.Esd, isUtc);
  const statusInfo = classifyLiveScoreStatus(ev.Eps, ev.Epr, timeInfo.kickoffTime);

  const isPre = statusInfo.status === 'upcoming' || statusInfo.status === 'postponed' || statusInfo.status === 'cancelled';
  const homeScore = isPre ? null : asNumber(ev.Tr1);
  const awayScore = isPre ? null : asNumber(ev.Tr2);
  const htHome = isPre ? null : asNumber(ev.Trh1);
  const htAway = isPre ? null : asNumber(ev.Trh2);

  return {
    id: `tur_cup__${eid}`,
    leagueId: TUR_CUP_LEAGUE.id,
    leagueName: TUR_CUP_LEAGUE.name,
    leagueCountry: TUR_CUP_LEAGUE.country,
    round: translateTurCupRound(asString(stageRaw?.Snm)),
    status: statusInfo.status,
    statusText: statusInfo.statusText,
    rawStatus: statusInfo.rawStatus,
    minute: statusInfo.minute,
    kickoffTime: timeInfo.kickoffTime,
    kickoffIso: timeInfo.kickoffIso,
    matchDate: timeInfo.matchDate,
    venue: null,
    home: {
      id: homeRawId ? `ls_${homeRawId}` : '',
      name: homeName,
      logo: buildLiveScoreLogo(t1?.Img),
    },
    away: {
      id: awayRawId ? `ls_${awayRawId}` : '',
      name: awayName,
      logo: buildLiveScoreLogo(t2?.Img),
    },
    score: {
      home: homeScore,
      away: awayScore,
      htHome,
      htAway,
    },
  };
}

async function fetchTurkishCupMatches(
  compactDate: string,
  ttlMs: number,
  forceFresh = false
): Promise<MatchSummary[]> {
  const url = `${LIVESCORE_API_BASE}/date/soccer/${compactDate}/3?MD=1&countryCode=TR`;
  const cacheKey = `ls:turcup:${compactDate}`;
  if (forceFresh) cache.delete(cacheKey);
  const json = await fetchLiveScoreJson(url, cacheKey, ttlMs);
  const root = asRecord(json);
  const out: MatchSummary[] = [];

  for (const stageItem of asArray(root?.Stages)) {
    const stage = asRecord(stageItem);
    if (!stage) continue;
    const ccd = (asString(stage.Ccd) || '').toLowerCase();
    const label = `${asString(stage.Snm) || ''} ${asString(stage.Scd) || ''}`.toLowerCase();
    if (ccd !== 'turkey' || !/(cup|kupa)/.test(label)) continue;
    for (const ev of asArray(stage.Events)) {
      const m = normalizeLiveScoreCupEvent(ev, stage, false);
      if (m) out.push(m);
    }
  }
  return out;
}

function formatLiveScoreMinute(inc: Record<string, unknown>): string {
  const min = asNumber(inc.Min);
  const minEx = asNumber(inc.MinEx);
  if (min === null) return '';
  if (minEx !== null && minEx > 0) return `${min}+${minEx}'`;
  return `${min}'`;
}

function mapLiveScoreIncidentType(it: number | null): MatchEventType | null {
  switch (it) {
    case 36:
      return 'goal';
    case 37:
      return 'penalty';
    case 38:
    case 40:
      return 'missed_penalty';
    case 39:
      return 'own_goal';
    case 43:
      return 'yellow';
    case 44:
      return 'yellow_red';
    case 45:
      return 'red';
    default:
      return null;
  }
}

function parseLiveScoreIncidents(
  incidentsPayload: unknown,
  scoreboardPayload: unknown
): MatchEvent[] {
  const incRoot = asRecord(incidentsPayload);
  const sbRoot = asRecord(scoreboardPayload);
  const rawIncs = asRecord(incRoot?.Incs) ?? asRecord(sbRoot?.['Incs-s']);
  if (!rawIncs) return [];

  const events: MatchEvent[] = [];
  const halfKeys = Object.keys(rawIncs).sort((a, b) => Number(a) - Number(b));

  for (const halfKey of halfKeys) {
    const items = asArray(rawIncs[halfKey]);
    for (let idx = 0; idx < items.length; idx++) {
      const item = asRecord(items[idx]);
      if (!item) continue;
      const sideNum = asNumber(item.Nm);
      const side: 'home' | 'away' | 'neutral' =
        sideNum === 1 ? 'home' : sideNum === 2 ? 'away' : 'neutral';

      const nested = asArray(item.Incs);
      if (nested.length > 0) {
        let primaryEvent: MatchEvent | null = null;
        let assistName: string | undefined;
        for (const subRaw of nested) {
          const sub = asRecord(subRaw);
          if (!sub) continue;
          const itCode = asNumber(sub.IT);
          const pName =
            asString(sub.Pn) ||
            [asString(sub.Fn), asString(sub.Ln)].filter(Boolean).join(' ') ||
            'Oyuncu';
          if (itCode === 63) {
            assistName = pName;
            continue;
          }
          const mappedType = mapLiveScoreIncidentType(itCode);
          if (!mappedType) continue;
          const subSideNum = asNumber(sub.Nm);
          const subSide: 'home' | 'away' | 'neutral' =
            subSideNum === 1 ? 'home' : subSideNum === 2 ? 'away' : side;
          primaryEvent = {
            id: `ls-${halfKey}-${idx}-${itCode}`,
            minute: formatLiveScoreMinute(sub) || formatLiveScoreMinute(item),
            side: subSide,
            type: mappedType,
            player: pName,
          };
        }
        if (primaryEvent) {
          if (assistName) primaryEvent.assist = assistName;
          events.push(primaryEvent);
        }
        continue;
      }

      const itCode = asNumber(item.IT);
      const mappedType = mapLiveScoreIncidentType(itCode);
      if (!mappedType) continue;
      const pName =
        asString(item.Pn) ||
        [asString(item.Fn), asString(item.Ln)].filter(Boolean).join(' ') ||
        'Oyuncu';
      events.push({
        id: `ls-${halfKey}-${idx}-${itCode}`,
        minute: formatLiveScoreMinute(item),
        side,
        type: mappedType,
        player: pName,
      });
    }
  }

  return events;
}

function mapLiveScorePosition(posRaw: string | undefined): string | undefined {
  if (!posRaw) return undefined;
  const p = posRaw.toLowerCase();
  if (p.includes('goal')) return 'KL';
  if (p.includes('defend')) return 'DF';
  if (p.includes('midfield')) return 'OS';
  if (p.includes('forward') || p.includes('attack') || p.includes('strik')) return 'FV';
  if (p === 'substitute') return undefined;
  return posRaw.slice(0, 3).toUpperCase();
}

function parseLiveScoreLineups(
  lineupsPayload: unknown,
  scoreboardPayload: unknown
): { home: TeamLineup | null; away: TeamLineup | null } {
  const luRoot = asRecord(lineupsPayload);
  const sbRoot = asRecord(scoreboardPayload);
  const luArr = asArray(luRoot?.Lu);
  if (luArr.length === 0) return { home: null, away: null };

  const homeName = asString(asRecord(asArray(sbRoot?.T1)[0])?.Nm) || 'Ev Sahibi';
  const awayName = asString(asRecord(asArray(sbRoot?.T2)[0])?.Nm) || 'Deplasman';

  const buildSide = (entryRaw: unknown, fallbackName: string): TeamLineup | null => {
    const entry = asRecord(entryRaw);
    if (!entry) return null;
    const foArr = asArray(entry.Fo)
      .map((n) => asNumber(n))
      .filter((n): n is number => n !== null);
    const formation = foArr.length > 0 ? foArr.join('-') : undefined;

    const starting: LineupPlayer[] = [];
    const substitutes: LineupPlayer[] = [];
    for (const pRaw of asArray(entry.Ps)) {
      const p = asRecord(pRaw);
      if (!p) continue;
      const name =
        [asString(p.Fn), asString(p.Ln)].filter(Boolean).join(' ') ||
        asString(p.Snm) ||
        asString(p.Pn);
      if (!name) continue;
      const pon = asString(p.Pon);
      const isStarter = Boolean(asString(p.Fp)) && pon?.toLowerCase() !== 'substitute';
      const player: LineupPlayer = {
        id: asString(p.Pid ?? p.Aid),
        name,
        number: asString(p.Snu),
        position: mapLiveScorePosition(pon),
        grid: asString(p.Fp),
      };
      if (isStarter) {
        starting.push(player);
      } else {
        substitutes.push(player);
      }
    }
    if (starting.length === 0 && substitutes.length === 0) return null;
    return { name: fallbackName, formation, starting, substitutes };
  };

  let home: TeamLineup | null = null;
  let away: TeamLineup | null = null;
  for (const item of luArr) {
    const rec = asRecord(item);
    const tnb = asNumber(rec?.Tnb);
    if (tnb === 1) home = buildSide(rec, homeName);
    else if (tnb === 2) away = buildSide(rec, awayName);
  }
  return { home, away };
}

async function handleTurCupDetails(eventId: string) {
  const [sbRes, incRes, infoRes] = await Promise.allSettled([
    fetchLiveScoreJson(
      `${LIVESCORE_API_BASE}/scoreboard/soccer/${eventId}?locale=tr`,
      `ls:sb:${eventId}`,
      15_000
    ),
    fetchLiveScoreJson(
      `${LIVESCORE_API_BASE}/incidents/soccer/${eventId}?locale=tr`,
      `ls:inc:${eventId}`,
      15_000
    ),
    fetchLiveScoreJson(
      `${LIVESCORE_API_BASE}/info/soccer/${eventId}`,
      `ls:info:${eventId}`,
      10 * 60_000
    ),
  ]);

  if (sbRes.status !== 'fulfilled') {
    throw sbRes.reason;
  }

  const sb = asRecord(sbRes.value);
  const incData = incRes.status === 'fulfilled' ? incRes.value : null;
  const infoData = infoRes.status === 'fulfilled' ? asRecord(infoRes.value) : null;

  const match = normalizeLiveScoreCupEvent(sb, asRecord(sb?.Stg), true);
  const events = parseLiveScoreIncidents(incData, sb);

  const refs = asArray(infoData?.Refs);
  const refName = refs.length > 0 ? asString(asRecord(refs[0])?.Nm) || null : null;

  return {
    match,
    events,
    stats: [] as MatchStat[],
    referee: refName,
    venue: null as string | null,
    attendance: null as string | null,
  };
}

async function handleTurCupLineups(eventId: string) {
  const [luRes, sbRes] = await Promise.allSettled([
    fetchLiveScoreJson(
      `${LIVESCORE_API_BASE}/lineups/soccer/${eventId}`,
      `ls:lu:${eventId}`,
      60_000
    ),
    fetchLiveScoreJson(
      `${LIVESCORE_API_BASE}/scoreboard/soccer/${eventId}?locale=tr`,
      `ls:sb:${eventId}`,
      15_000
    ),
  ]);
  if (luRes.status !== 'fulfilled') {
    return { home: null, away: null };
  }
  const sbData = sbRes.status === 'fulfilled' ? sbRes.value : null;
  return parseLiveScoreLineups(luRes.value, sbData);
}

// ============================================================
// Express Application
// ============================================================

export const app = express();
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer-when-downgrade');
  next();
});

app.get('/api/health', (_req: Request, res: Response) => {
  const provider = getActiveProvider();
  res.json({
    configured: true,
    provider,
    providerLabel:
      provider === 'live-football-api'
        ? 'live-football-api.com'
        : 'Canlı Futbol Veri Akışı (Açık API)',
    defaultTimezone: DEFAULT_TIMEZONE,
    liveFootballApiConfigured: Boolean(getLfaApiKey()),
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

  const today = getTodayDateString(timezone);
  const ttlMs = dateRaw === today ? 5_000 : 5 * 60_000;

  if (useLfaProvider()) {
    const lfaResult = await callLfaUpstream(
      'matches',
      { date: dateRaw, lang: 'tr', timezone },
      `lfa:matches:${dateRaw}:${timezone}`,
      ttlMs
    );
    if (lfaResult.ok) {
      res.json({
        ok: true,
        provider: 'live-football-api',
        date: dateRaw,
        timezone,
        fetchedAt: new Date().toISOString(),
        creditsRemaining: extractCredits(lfaResult.data),
        matches: extractLfaMatches(lfaResult.data, timezone, dateRaw),
      });
      return;
    }
  }

  const forceFresh = req.query.fresh === '1';

  // Primary keyless real-time provider: ESPN public soccer API
  const compactDate = dateRaw.replace(/-/g, '');
  const cacheKey = `espn:matches:${compactDate}:${timezone}`;
  const cachedEntry = getCachedEntry(cacheKey);
  const ageMs = cachedEntry ? Date.now() - Date.parse(cachedEntry.fetchedAt) : Infinity;
  if (cachedEntry && (!forceFresh || ageMs < 3_000)) {
    res.json({
      ok: true,
      provider: 'espn-public',
      date: dateRaw,
      timezone,
      fetchedAt: cachedEntry.fetchedAt,
      creditsRemaining: null,
      matches: cachedEntry.data as MatchSummary[],
    });
    return;
  }

  const [espnSettled, turCupResult] = await Promise.all([
    Promise.allSettled(
      ESPN_LEAGUES.map(async (lg) => {
        const url = `${ESPN_SITE_BASE}/${lg.slug}/scoreboard?dates=${compactDate}`;
        const sbKey = `espn:sb:${lg.slug}:${compactDate}`;
        if (forceFresh) cache.delete(sbKey);
        const json = await fetchEspnJson(url, sbKey, ttlMs);
        const root = asRecord(json);
        const leagueLogo = safeHttpUrl(
          asRecord(asArray(asRecord(asArray(root?.leagues)[0])?.logos)[0])?.href
        );
        const out: MatchSummary[] = [];
        for (const ev of asArray(root?.events)) {
          const m = normalizeEspnEvent(ev, lg, leagueLogo, timezone);
          if (m) out.push(m);
        }
        return out;
      })
    ),
    fetchTurkishCupMatches(compactDate, ttlMs, forceFresh)
      .then((list) => ({ ok: true as const, list }))
      .catch(() => ({ ok: false as const, list: [] as MatchSummary[] })),
  ]);

  const matches: MatchSummary[] = [];
  let succeeded = 0;
  for (const r of espnSettled) {
    if (r.status === 'fulfilled') {
      succeeded++;
      matches.push(...r.value);
    }
  }
  if (turCupResult.ok) {
    succeeded++;
    matches.push(...turCupResult.list);
  }

  if (succeeded === 0) {
    res.status(502).json({
      ok: false,
      code: 'UPSTREAM_ERROR',
      message: 'Canlı maç verileri şu anda alınamıyor. Lütfen kısa süre sonra tekrar deneyin.',
    });
    return;
  }

  const fetchedAt = setCached(cacheKey, matches, ttlMs);
  res.json({
    ok: true,
    provider: 'espn-public',
    date: dateRaw,
    timezone,
    fetchedAt,
    creditsRemaining: null,
    matches,
  });
});

function normalizeSearchStr(input: string): string {
  return input
    .replace(/İ/g, 'i')
    .replace(/I/g, 'i')
    .replace(/ı/g, 'i')
    .replace(/Ş/g, 's')
    .replace(/ş/g, 's')
    .replace(/Ğ/g, 'g')
    .replace(/ğ/g, 'g')
    .replace(/Ü/g, 'u')
    .replace(/ü/g, 'u')
    .replace(/Ö/g, 'o')
    .replace(/ö/g, 'o')
    .replace(/Ç/g, 'c')
    .replace(/ç/g, 'c')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function shiftIsoDate(dateIso: string, deltaDays: number): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + deltaDays)).toISOString().slice(0, 10);
}

app.get('/api/search', async (req: Request, res: Response) => {
  const rawQ = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 60) : '';
  const qNorm = normalizeSearchStr(rawQ);
  if (qNorm.length < 2) {
    res.status(400).json({
      ok: false,
      code: 'INVALID_PARAM',
      message: 'Arama için en az 2 karakter girin.',
    });
    return;
  }

  const matchingLeagues: LeagueItem[] = [
    ...ESPN_LEAGUES.map((l) => ({
      id: l.slug,
      name: l.name,
      country: l.country,
    })),
    TUR_CUP_LEAGUE,
  ].filter((l) => {
    const searchable =
      l.id === TUR_CUP_LEAGUE.id
        ? `${l.name} ${l.country || ''} ztk turkiye kupasi kupa`
        : `${l.name} ${l.country || ''}`;
    return normalizeSearchStr(searchable).includes(qNorm);
  });

  const today = getTodayDateString(DEFAULT_TIMEZONE);
  const windowCacheKey = `espn:searchwindow:${today}`;
  let allMatches = getCached(windowCacheKey) as MatchSummary[] | null;

  if (!allMatches) {
    const offsets = [-3, -2, -1, 0, 1, 2, 3];
    const searchLeagues = ESPN_LEAGUES.slice(0, 14);
    const jobs: Array<Promise<MatchSummary[]>> = [];

    for (const offset of offsets) {
      const dateIso = shiftIsoDate(today, offset);
      const compactDate = dateIso.replace(/-/g, '');
      const ttlMs = offset === 0 ? 30_000 : 10 * 60_000;
      jobs.push(
        fetchTurkishCupMatches(compactDate, ttlMs, false).catch(() => [])
      );
      for (const lg of searchLeagues) {
        const url = `${ESPN_SITE_BASE}/${lg.slug}/scoreboard?dates=${compactDate}`;
        const sbKey = `espn:sb:${lg.slug}:${compactDate}`;
        jobs.push(
          fetchEspnJson(url, sbKey, ttlMs)
            .then((json) => {
              const root = asRecord(json);
              const leagueLogo = safeHttpUrl(
                asRecord(asArray(asRecord(asArray(root?.leagues)[0])?.logos)[0])?.href
              );
              const out: MatchSummary[] = [];
              for (const ev of asArray(root?.events)) {
                const m = normalizeEspnEvent(ev, lg, leagueLogo, DEFAULT_TIMEZONE);
                if (m) out.push(m);
              }
              return out;
            })
            .catch(() => [])
        );
      }
    }

    const settled = await Promise.all(jobs);
    const dedup = new Map<string, MatchSummary>();
    for (const list of settled) {
      for (const m of list) {
        if (!dedup.has(m.id)) dedup.set(m.id, m);
      }
    }
    allMatches = Array.from(dedup.values()).sort((a, b) => {
      const ta = a.kickoffIso ? Date.parse(a.kickoffIso) : 0;
      const tb = b.kickoffIso ? Date.parse(b.kickoffIso) : 0;
      return ta - tb;
    });
    setCached(windowCacheKey, allMatches, 3 * 60_000);
  }

  const matchingMatches = allMatches
    .filter((m) =>
      normalizeSearchStr(
        `${m.home.name} ${m.away.name} ${m.leagueName} ${m.leagueCountry || ''}`
      ).includes(qNorm)
    )
    .slice(0, 50);

  const teamDedup = new Map<string, TeamSummary>();
  for (const m of allMatches) {
    for (const t of [m.home, m.away]) {
      if (!/^\d{1,12}$/.test(t.id) || teamDedup.has(t.id)) continue;
      if (normalizeSearchStr(t.name).includes(qNorm)) {
        teamDedup.set(t.id, { id: t.id, name: t.name, logo: t.logo });
        if (teamDedup.size >= 6) break;
      }
    }
    if (teamDedup.size >= 6) break;
  }

  res.json({
    ok: true,
    query: rawQ,
    fetchedAt: new Date().toISOString(),
    leagues: matchingLeagues,
    teams: Array.from(teamDedup.values()),
    matches: matchingMatches,
  });
});

const EXTRA_LEAGUE_NAMES: Record<string, string> = {
  'tur.cup': 'Türkiye Kupası',
  'club.friendly': 'Hazırlık Maçı',
  'uefa.champions_qual': 'UEFA Şampiyonlar Ligi Elemeleri',
  'uefa.europa_qual': 'UEFA Avrupa Ligi Elemeleri',
  'uefa.europa.conf_qual': 'UEFA Konferans Ligi Elemeleri',
  'uefa.super_cup': 'UEFA Süper Kupası',
  'esp.super_cup': 'İspanya Süper Kupası',
  'ita.super_cup': 'İtalya Süper Kupası',
  'ger.super_cup': 'Almanya Süper Kupası',
  'fra.super_cup': 'Fransa Süper Kupası',
  'eng.community_shield': 'Community Shield',
  'fifa.cwc': 'FIFA Kulüpler Dünya Kupası',
};

function extractEspnScore(value: unknown): number | null {
  const direct = asNumber(value);
  if (direct !== null) return direct;
  const rec = asRecord(value);
  if (!rec) return null;
  return asNumber(rec.value ?? rec.displayValue);
}

function getEspnMatchDateString(kickoffIso: string | null, timeZone: string): string | null {
  if (!kickoffIso) return null;
  const parsedDt = new Date(kickoffIso);
  if (Number.isNaN(parsedDt.getTime())) return null;
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(parsedDt);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    return kickoffIso.slice(0, 10);
  }
  return kickoffIso.slice(0, 10);
}

function normalizeEspnScheduleEvent(
  eventRaw: unknown,
  teamId: string,
  timeZone: string
): TeamFixtureItem | null {
  const ev = asRecord(eventRaw);
  if (!ev) return null;
  const eventId = asString(ev.id);
  if (!eventId) return null;

  const comp = asRecord(asArray(ev.competitions)[0]);
  const competitors = asArray(comp?.competitors).map(asRecord).filter(Boolean) as Array<
    Record<string, unknown>
  >;
  if (competitors.length < 2) return null;

  const homeComp =
    competitors.find((c) => asString(c.homeAway)?.toLowerCase() === 'home') ||
    competitors[0];
  const awayComp =
    competitors.find((c) => asString(c.homeAway)?.toLowerCase() === 'away') ||
    competitors[1];

  const homeTeam = asRecord(homeComp.team);
  const awayTeam = asRecord(awayComp.team);
  const homeId = asString(homeTeam?.id) || '';
  const awayId = asString(awayTeam?.id) || '';
  const homeName = asString(homeTeam?.displayName ?? homeTeam?.shortDisplayName ?? homeTeam?.name) || 'Ev Sahibi';
  const awayName = asString(awayTeam?.displayName ?? awayTeam?.shortDisplayName ?? awayTeam?.name) || 'Deplasman';
  const homeLogo = safeHttpUrl(asRecord(asArray(homeTeam?.logos)[0])?.href ?? homeTeam?.logo);
  const awayLogo = safeHttpUrl(asRecord(asArray(awayTeam?.logos)[0])?.href ?? awayTeam?.logo);

  const kickoffIso = asString(comp?.date ?? ev.date) || null;
  const kickoffTime = formatTimeFromIso(kickoffIso || undefined, timeZone);
  const matchDate = getEspnMatchDateString(kickoffIso, timeZone);
  const statusObj = asRecord(comp?.status ?? ev.status);
  const { status, statusText, rawStatus, minute } = classifyEspnStatus(statusObj, kickoffTime);

  const homeScore = status === 'upcoming' ? null : extractEspnScore(homeComp.score);
  const awayScore = status === 'upcoming' ? null : extractEspnScore(awayComp.score);

  const leagueObj = asRecord(ev.league);
  const rawSlug = asString(leagueObj?.slug) || 'other';
  const knownLeague = ESPN_LEAGUE_MAP.get(rawSlug);
  const leagueName =
    knownLeague?.name ||
    EXTRA_LEAGUE_NAMES[rawSlug] ||
    asString(leagueObj?.name ?? asRecord(ev.season)?.displayName) ||
    'Diğer Turnuva';
  const leagueCountry = knownLeague?.country;
  const canOpenDetails = Boolean(knownLeague);

  const isHome = homeId === teamId ? true : awayId === teamId ? false : undefined;
  let result: 'W' | 'D' | 'L' | undefined;
  if (status === 'ft' && homeScore !== null && awayScore !== null && isHome !== undefined) {
    const teamScore = isHome ? homeScore : awayScore;
    const oppScore = isHome ? awayScore : homeScore;
    if (teamScore > oppScore) result = 'W';
    else if (teamScore < oppScore) result = 'L';
    else result = 'D';
  }

  const venueObj = asRecord(comp?.venue);
  const venue = asString(venueObj?.fullName ?? venueObj?.displayName) || null;

  return {
    id: `${rawSlug}__${eventId}`,
    leagueId: rawSlug,
    leagueName,
    leagueCountry,
    status,
    statusText,
    rawStatus,
    minute,
    kickoffTime,
    kickoffIso,
    matchDate,
    venue,
    home: { id: homeId, name: homeName, logo: homeLogo },
    away: { id: awayId, name: awayName, logo: awayLogo },
    score: { home: homeScore, away: awayScore },
    isHome,
    result,
    canOpenDetails,
  };
}

function buildStreakLabel(formNewestFirst: Array<'W' | 'D' | 'L'>): string | null {
  if (formNewestFirst.length === 0) return null;
  const first = formNewestFirst[0];
  let sameCount = 0;
  for (const r of formNewestFirst) {
    if (r === first) sameCount++;
    else break;
  }
  if (first === 'W' && sameCount >= 2) {
    return `${sameCount} maçlık galibiyet serisi`;
  }
  if (first === 'L' && sameCount >= 2) {
    return `${sameCount} maçtır kaybediyor`;
  }
  if (first === 'D' && sameCount >= 2) {
    return `${sameCount} maçtır berabere kalıyor`;
  }
  let unbeaten = 0;
  for (const r of formNewestFirst) {
    if (r === 'W' || r === 'D') unbeaten++;
    else break;
  }
  if (unbeaten >= 3) {
    return `${unbeaten} maçtır yenilmiyor`;
  }
  let winless = 0;
  for (const r of formNewestFirst) {
    if (r === 'L' || r === 'D') winless++;
    else break;
  }
  if (winless >= 3) {
    return `${winless} maçtır kazanamıyor`;
  }
  if (first === 'W') return 'Son maçını kazandı';
  if (first === 'D') return 'Son maçta berabere kaldı';
  return 'Son maçını kaybetti';
}

function buildTeamStats(
  teamInfoRec: Record<string, unknown> | null,
  teamId: string,
  pastMatches: TeamFixtureItem[]
): TeamStatsSummary {
  const defaultLeague = asRecord(teamInfoRec?.defaultLeague);
  const leagueSlug = asString(defaultLeague?.slug);
  const knownLeague = leagueSlug ? ESPN_LEAGUE_MAP.get(leagueSlug) : undefined;
  const leagueName =
    knownLeague?.name ||
    (leagueSlug ? EXTRA_LEAGUE_NAMES[leagueSlug] : undefined) ||
    asString(defaultLeague?.name);

  const recordItems = asArray(asRecord(teamInfoRec?.record)?.items);
  const overallItem = asRecord(recordItems[0]);
  const statMap = new Map<string, number>();
  for (const s of asArray(overallItem?.stats)) {
    const sr = asRecord(s);
    const name = asString(sr?.name);
    const val = asNumber(sr?.value);
    if (name && val !== null) statMap.set(name, val);
  }

  let sPlayed = 0;
  let sWon = 0;
  let sDrawn = 0;
  let sLost = 0;
  let sGf = 0;
  let sGa = 0;
  let cleanSheets = 0;
  let failedToScore = 0;
  let btts = 0;
  const resultsNewestFirst: Array<'W' | 'D' | 'L'> = [];
  let biggestWin: TeamHighlightMatch | null = null;
  let biggestWinDiff = 0;
  let biggestWinGf = -1;
  let heaviestLoss: TeamHighlightMatch | null = null;
  let heaviestLossDiff = 0;
  let heaviestLossGa = -1;

  for (const m of pastMatches) {
    if (m.status !== 'ft') continue;
    if (m.score.home === null || m.score.away === null) continue;
    const isHome = m.home.id === teamId ? true : m.away.id === teamId ? false : m.isHome;
    if (isHome === undefined) continue;

    const gf = isHome ? m.score.home : m.score.away;
    const ga = isHome ? m.score.away : m.score.home;
    const opponent = isHome ? m.away.name : m.home.name;
    sPlayed++;
    sGf += gf;
    sGa += ga;
    if (ga === 0) cleanSheets++;
    if (gf === 0) failedToScore++;
    if (gf > 0 && ga > 0) btts++;

    const diff = gf - ga;
    if (diff > 0) {
      sWon++;
      resultsNewestFirst.push('W');
      if (diff > biggestWinDiff || (diff === biggestWinDiff && gf > biggestWinGf)) {
        biggestWinDiff = diff;
        biggestWinGf = gf;
        biggestWin = {
          score: `${gf}-${ga}`,
          opponent,
          isHome,
          date: m.matchDate ?? null,
        };
      }
    } else if (diff < 0) {
      sLost++;
      resultsNewestFirst.push('L');
      const absDiff = Math.abs(diff);
      if (absDiff > heaviestLossDiff || (absDiff === heaviestLossDiff && ga > heaviestLossGa)) {
        heaviestLossDiff = absDiff;
        heaviestLossGa = ga;
        heaviestLoss = {
          score: `${gf}-${ga}`,
          opponent,
          isHome,
          date: m.matchDate ?? null,
        };
      }
    } else {
      sDrawn++;
      resultsNewestFirst.push('D');
    }
  }

  const officialPlayed = statMap.get('gamesPlayed') ?? null;
  const played = officialPlayed !== null && officialPlayed > 0 ? officialPlayed : sPlayed;
  const won = officialPlayed !== null ? (statMap.get('wins') ?? sWon) : sWon;
  const drawn = officialPlayed !== null ? (statMap.get('ties') ?? sDrawn) : sDrawn;
  const lost = officialPlayed !== null ? (statMap.get('losses') ?? sLost) : sLost;
  const goalsFor = officialPlayed !== null ? (statMap.get('pointsFor') ?? sGf) : sGf;
  const goalsAgainst = officialPlayed !== null ? (statMap.get('pointsAgainst') ?? sGa) : sGa;
  const goalDiff =
    officialPlayed !== null
      ? (statMap.get('pointDifferential') ?? goalsFor - goalsAgainst)
      : goalsFor - goalsAgainst;
  const points = statMap.get('points') ?? null;
  const rank = statMap.get('rank') ?? null;

  const homePlayed = statMap.get('homeGamesPlayed');
  const awayPlayed = statMap.get('awayGamesPlayed');

  const home: TeamSplitRecord | null =
    homePlayed !== undefined
      ? {
          played: homePlayed,
          won: statMap.get('homeWins') ?? 0,
          drawn: statMap.get('homeTies') ?? 0,
          lost: statMap.get('homeLosses') ?? 0,
          goalsFor: statMap.get('homePointsFor') ?? 0,
          goalsAgainst: statMap.get('homePointsAgainst') ?? 0,
        }
      : null;

  const away: TeamSplitRecord | null =
    awayPlayed !== undefined
      ? {
          played: awayPlayed,
          won: statMap.get('awayWins') ?? 0,
          drawn: statMap.get('awayTies') ?? 0,
          lost: statMap.get('awayLosses') ?? 0,
          goalsFor: statMap.get('awayPointsFor') ?? 0,
          goalsAgainst: statMap.get('awayPointsAgainst') ?? 0,
        }
      : null;

  const round2 = (n: number) => Math.round(n * 100) / 100;

  return {
    leagueName,
    leagueId: leagueSlug,
    rank,
    points,
    played,
    won,
    drawn,
    lost,
    goalsFor,
    goalsAgainst,
    goalDiff,
    ppg: played > 0 && points !== null ? round2(points / played) : null,
    winRatePct: played > 0 ? Math.round((won / played) * 100) : 0,
    avgGoalsFor: played > 0 ? round2(goalsFor / played) : 0,
    avgGoalsAgainst: played > 0 ? round2(goalsAgainst / played) : 0,
    home,
    away,
    seasonAll: {
      played: sPlayed,
      won: sWon,
      drawn: sDrawn,
      lost: sLost,
      goalsFor: sGf,
      goalsAgainst: sGa,
      cleanSheets,
      failedToScore,
      btts,
      avgGoalsFor: sPlayed > 0 ? round2(sGf / sPlayed) : 0,
      avgGoalsAgainst: sPlayed > 0 ? round2(sGa / sPlayed) : 0,
      form: resultsNewestFirst.slice(0, 5).reverse(),
      streakLabel: buildStreakLabel(resultsNewestFirst),
      biggestWin,
      heaviestLoss,
    },
  };
}

app.get('/api/team/:teamId/fixtures', async (req: Request, res: Response) => {
  const teamId = typeof req.params.teamId === 'string' ? req.params.teamId.trim() : '';
  if (!/^\d{1,12}$/.test(teamId)) {
    res.status(400).json({
      ok: false,
      code: 'INVALID_PARAM',
      message: 'Geçerli bir takım kimliği gerekli.',
    });
    return;
  }

  const cacheKey = `espn:teamfixtures:v2:${teamId}`;
  const cached = getCachedEntry(cacheKey);
  if (cached) {
    res.json(cached.data);
    return;
  }

  try {
    const [pastJson, futureJson, infoJson] = await Promise.all([
      fetchEspnJson(
        `${ESPN_SITE_BASE}/all/teams/${teamId}/schedule`,
        `espn:teamsched:past:${teamId}`,
        2 * 60_000
      ),
      fetchEspnJson(
        `${ESPN_SITE_BASE}/all/teams/${teamId}/schedule?fixture=true`,
        `espn:teamsched:fut:${teamId}`,
        2 * 60_000
      ).catch(() => null),
      fetchEspnJson(
        `${ESPN_SITE_BASE}/all/teams/${teamId}`,
        `espn:teaminfo:${teamId}`,
        5 * 60_000
      ).catch(() => null),
    ]);

    const pastRoot = asRecord(pastJson);
    const futureRoot = asRecord(futureJson);
    const infoRoot = asRecord(infoJson);
    const teamInfoRec = asRecord(infoRoot?.team);
    const teamRec = asRecord(pastRoot?.team) ?? asRecord(futureRoot?.team) ?? teamInfoRec;
    const teamName = asString(teamRec?.displayName ?? teamRec?.name ?? teamInfoRec?.displayName) || 'Takım';
    const teamLogo = safeHttpUrl(
      teamRec?.logo ??
        asRecord(asArray(teamRec?.logos)[0])?.href ??
        asRecord(asArray(teamInfoRec?.logos)[0])?.href
    );
    const recordSummary = asString(teamRec?.recordSummary);
    const standingSummary = asString(teamRec?.standingSummary ?? teamInfoRec?.standingSummary);

    const byId = new Map<string, TeamFixtureItem>();
    for (const ev of asArray(pastRoot?.events)) {
      const item = normalizeEspnScheduleEvent(ev, teamId, DEFAULT_TIMEZONE);
      if (item && !byId.has(item.id)) byId.set(item.id, item);
    }
    for (const ev of asArray(futureRoot?.events)) {
      const item = normalizeEspnScheduleEvent(ev, teamId, DEFAULT_TIMEZONE);
      if (item) {
        const existing = byId.get(item.id);
        if (!existing || item.status === 'live' || item.status === 'ht') {
          byId.set(item.id, item);
        }
      }
    }

    const upcoming: TeamFixtureItem[] = [];
    const past: TeamFixtureItem[] = [];
    for (const item of byId.values()) {
      if (item.status === 'ft' || item.status === 'cancelled') {
        past.push(item);
      } else {
        upcoming.push(item);
      }
    }

    upcoming.sort((a, b) => {
      const ta = a.kickoffIso ? Date.parse(a.kickoffIso) : Number.MAX_SAFE_INTEGER;
      const tb = b.kickoffIso ? Date.parse(b.kickoffIso) : Number.MAX_SAFE_INTEGER;
      return ta - tb;
    });
    past.sort((a, b) => {
      const ta = a.kickoffIso ? Date.parse(a.kickoffIso) : 0;
      const tb = b.kickoffIso ? Date.parse(b.kickoffIso) : 0;
      return tb - ta;
    });

    const stats = buildTeamStats(teamInfoRec, teamId, past);

    const payload = {
      ok: true,
      teamId,
      teamName,
      teamLogo,
      recordSummary,
      standingSummary,
      fetchedAt: new Date().toISOString(),
      stats,
      upcoming,
      past,
    };
    setCached(cacheKey, payload, 2 * 60_000);
    res.json(payload);
  } catch {
    res.status(502).json({
      ok: false,
      code: 'UPSTREAM_ERROR',
      message: 'Takım fikstürü şu anda alınamıyor. Lütfen tekrar deneyin.',
    });
  }
});

app.get('/api/leagues', async (_req: Request, res: Response) => {
  if (useLfaProvider()) {
    const lfaResult = await callLfaUpstream('leagues', { lang: 'tr' }, 'lfa:leagues:tr', 60 * 60_000);
    if (lfaResult.ok) {
      const rec = asRecord(lfaResult.data);
      const dataNode = asRecord(rec?.data);
      const list = asArray(dataNode?.leagues ?? rec?.data);
      const leagues: LeagueItem[] = [];
      for (const item of list) {
        const lg = asRecord(item);
        const nested = asRecord(lg?.league);
        const id = asString(nested?.id ?? lg?.id ?? lg?.league_id);
        const name = asString(nested?.name ?? lg?.name ?? lg?.league_name);
        if (!id || !name) continue;
        leagues.push({
          id,
          name,
          country: asString(asRecord(lg?.country)?.name ?? lg?.country),
          logo: safeHttpUrl(nested?.logo ?? lg?.logo),
        });
      }
      if (leagues.length > 0) {
        res.json({
          ok: true,
          provider: 'live-football-api',
          fetchedAt: new Date().toISOString(),
          creditsRemaining: extractCredits(lfaResult.data),
          leagues,
        });
        return;
      }
    }
  }

  const leaguesList: LeagueItem[] = [];
  for (const l of ESPN_LEAGUES) {
    leaguesList.push({
      id: l.slug,
      name: l.name,
      country: l.country,
    });
    if (l.slug === 'tur.2') {
      leaguesList.push(TUR_CUP_LEAGUE);
    }
  }

  res.json({
    ok: true,
    provider: 'espn-public',
    fetchedAt: new Date().toISOString(),
    creditsRemaining: null,
    leagues: leaguesList,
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

  if (leagueId === TUR_CUP_LEAGUE.id) {
    res.json({
      ok: true,
      leagueId: TUR_CUP_LEAGUE.id,
      leagueName: TUR_CUP_LEAGUE.name,
      season: '2026-27 Eleme Turu',
      rows: [],
      creditsRemaining: null,
      fetchedAt: new Date().toISOString(),
    });
    return;
  }

  if (ESPN_LEAGUE_MAP.has(leagueId)) {
    try {
      const json = await fetchEspnJson(
        `${ESPN_API_BASE}/${leagueId}/standings`,
        `espn:standings:${leagueId}`,
        5 * 60_000
      );
      const normalized = normalizeEspnStandings(json, leagueId);
      res.json({
        ok: true,
        leagueId,
        leagueName: normalized.leagueName,
        season: normalized.season,
        rows: normalized.rows,
        creditsRemaining: null,
        fetchedAt: new Date().toISOString(),
      });
      return;
    } catch {
      res.status(502).json({
        ok: false,
        code: 'UPSTREAM_ERROR',
        message: 'Bu lig için puan durumu şu anda alınamıyor.',
      });
      return;
    }
  }

  const lfaResult = await callLfaUpstream(
    'league_standings',
    { league_id: leagueId, lang: 'tr' },
    `lfa:standings:${leagueId}`,
    5 * 60_000
  );
  if (!lfaResult.ok) {
    res.status(lfaResult.status).json({
      ok: false,
      code: lfaResult.code,
      message: lfaResult.message,
      status: lfaResult.status,
    });
    return;
  }

  const rec = asRecord(lfaResult.data);
  const dataNode = asRecord(rec?.data) ?? {};
  const rawRows = asArray(dataNode.standings ?? dataNode.table);
  const rows: StandingRow[] = [];
  for (let i = 0; i < rawRows.length; i++) {
    const r = asRecord(rawRows[i]);
    if (!r) continue;
    const teamRec = asRecord(r.team);
    const name = asString(teamRec?.name ?? r.team_name ?? r.name);
    if (!name) continue;
    const played = asNumber(r.played ?? asRecord(r.all)?.played) ?? 0;
    const won = asNumber(r.won ?? r.win ?? asRecord(r.all)?.win) ?? 0;
    const drawn = asNumber(r.drawn ?? r.draw ?? asRecord(r.all)?.draw) ?? 0;
    const lost = asNumber(r.lost ?? r.lose ?? asRecord(r.all)?.lose) ?? 0;
    const gf = asNumber(r.goals_for ?? r.gf) ?? 0;
    const ga = asNumber(r.goals_against ?? r.ga) ?? 0;
    rows.push({
      rank: asNumber(r.rank ?? r.position) ?? i + 1,
      teamId: asString(teamRec?.id ?? r.team_id) || '',
      teamName: name,
      teamLogo: safeHttpUrl(teamRec?.logo ?? r.team_logo),
      played,
      won,
      drawn,
      lost,
      goalsFor: gf,
      goalsAgainst: ga,
      goalDiff: asNumber(r.goal_diff ?? r.gd) ?? gf - ga,
      points: asNumber(r.points ?? r.pts) ?? won * 3 + drawn,
    });
  }
  res.json({
    ok: true,
    leagueId,
    leagueName: asString(dataNode.league_name),
    season: asString(dataNode.season),
    rows,
    creditsRemaining: extractCredits(lfaResult.data),
    fetchedAt: new Date().toISOString(),
  });
});

async function handleEspnSummary(matchId: string) {
  const parsed = parseEspnCompositeId(matchId);
  if (!parsed) return null;
  const leagueDef = ESPN_LEAGUE_MAP.get(parsed.slug);
  if (!leagueDef) return null;
  const json = await fetchEspnJson(
    `${ESPN_SITE_BASE}/${parsed.slug}/summary?event=${parsed.eventId}`,
    `espn:summary:${parsed.slug}:${parsed.eventId}`,
    20_000
  );
  return normalizeEspnSummary(json, leagueDef, parsed.eventId, DEFAULT_TIMEZONE);
}

app.get('/api/match/:matchId/details', async (req: Request, res: Response) => {
  const matchId = req.params.matchId || '';
  if (!isValidId(matchId)) {
    res.status(400).json({ ok: false, code: 'INVALID_PARAM', message: 'Geçerli bir maç kimliği gerekli.' });
    return;
  }

  const turCupEventId = parseTurCupId(matchId);
  if (turCupEventId) {
    try {
      const details = await handleTurCupDetails(turCupEventId);
      if (!details.match) {
        res.status(404).json({ ok: false, code: 'NOT_FOUND', message: 'Maç bulunamadı.' });
        return;
      }
      res.json({
        ok: true,
        matchId,
        match: details.match,
        events: details.events,
        stats: details.stats,
        referee: details.referee,
        venue: details.venue,
        attendance: details.attendance,
        creditsRemaining: null,
        fetchedAt: new Date().toISOString(),
      });
      return;
    } catch {
      res.status(502).json({
        ok: false,
        code: 'UPSTREAM_ERROR',
        message: 'Maç detayları şu anda alınamıyor.',
      });
      return;
    }
  }

  if (matchId.includes('__')) {
    try {
      const summary = await handleEspnSummary(matchId);
      if (!summary) {
        res.status(404).json({ ok: false, code: 'NOT_FOUND', message: 'Maç bulunamadı.' });
        return;
      }
      res.json({
        ok: true,
        matchId,
        match: summary.match,
        events: summary.events,
        stats: summary.stats,
        referee: summary.referee,
        venue: summary.venue,
        attendance: summary.attendance,
        creditsRemaining: null,
        fetchedAt: new Date().toISOString(),
      });
      return;
    } catch {
      res.status(502).json({
        ok: false,
        code: 'UPSTREAM_ERROR',
        message: 'Maç detayları şu anda alınamıyor.',
      });
      return;
    }
  }

  const lfaResult = await callLfaUpstream(
    'live_match_details',
    { match_id: matchId, lang: 'tr' },
    `lfa:details:${matchId}`,
    15_000
  );
  if (!lfaResult.ok) {
    res.status(lfaResult.status).json({
      ok: false,
      code: lfaResult.code,
      message: lfaResult.message,
      status: lfaResult.status,
    });
    return;
  }
  const rec = asRecord(lfaResult.data);
  const dataNode = asRecord(rec?.data) ?? {};
  const match = normalizeLfaMatch(asRecord(dataNode.match) ?? dataNode, {}, DEFAULT_TIMEZONE);
  res.json({
    ok: true,
    matchId,
    match,
    events: [],
    stats: [],
    referee: asString(dataNode.referee) || null,
    venue: asString(dataNode.venue ?? match?.venue) || null,
    attendance: asString(dataNode.attendance) || null,
    creditsRemaining: extractCredits(lfaResult.data),
    fetchedAt: new Date().toISOString(),
  });
});

app.get('/api/match/:matchId/lineups', async (req: Request, res: Response) => {
  const matchId = req.params.matchId || '';
  if (!isValidId(matchId)) {
    res.status(400).json({ ok: false, code: 'INVALID_PARAM', message: 'Geçerli bir maç kimliği gerekli.' });
    return;
  }

  const turCupEventId = parseTurCupId(matchId);
  if (turCupEventId) {
    try {
      const lineups = await handleTurCupLineups(turCupEventId);
      res.json({
        ok: true,
        matchId,
        home: lineups.home,
        away: lineups.away,
        creditsRemaining: null,
        fetchedAt: new Date().toISOString(),
      });
      return;
    } catch {
      res.status(502).json({
        ok: false,
        code: 'UPSTREAM_ERROR',
        message: 'Kadrolar şu anda alınamıyor.',
      });
      return;
    }
  }

  if (matchId.includes('__')) {
    try {
      const summary = await handleEspnSummary(matchId);
      if (!summary) {
        res.status(404).json({ ok: false, code: 'NOT_FOUND', message: 'Maç bulunamadı.' });
        return;
      }
      res.json({
        ok: true,
        matchId,
        home: summary.lineups.home,
        away: summary.lineups.away,
        creditsRemaining: null,
        fetchedAt: new Date().toISOString(),
      });
      return;
    } catch {
      res.status(502).json({
        ok: false,
        code: 'UPSTREAM_ERROR',
        message: 'Kadrolar şu anda alınamıyor.',
      });
      return;
    }
  }

  const lfaResult = await callLfaUpstream(
    'lineups',
    { match_id: matchId, lang: 'tr' },
    `lfa:lineups:${matchId}`,
    2 * 60_000
  );
  if (!lfaResult.ok) {
    res.status(lfaResult.status).json({
      ok: false,
      code: lfaResult.code,
      message: lfaResult.message,
      status: lfaResult.status,
    });
    return;
  }
  res.json({
    ok: true,
    matchId,
    home: null,
    away: null,
    creditsRemaining: extractCredits(lfaResult.data),
    fetchedAt: new Date().toISOString(),
  });
});

app.get('/api/match/:matchId/h2h', async (req: Request, res: Response) => {
  const matchId = req.params.matchId || '';
  if (!isValidId(matchId)) {
    res.status(400).json({ ok: false, code: 'INVALID_PARAM', message: 'Geçerli bir maç kimliği gerekli.' });
    return;
  }

  const turCupEventId = parseTurCupId(matchId);
  if (turCupEventId) {
    res.json({
      ok: true,
      matchId,
      summary: { homeWins: 0, draws: 0, awayWins: 0, total: 0 },
      matches: [],
      teamForms: [],
      creditsRemaining: null,
      fetchedAt: new Date().toISOString(),
    });
    return;
  }

  if (matchId.includes('__')) {
    try {
      const summary = await handleEspnSummary(matchId);
      if (!summary) {
        res.status(404).json({ ok: false, code: 'NOT_FOUND', message: 'Maç bulunamadı.' });
        return;
      }
      res.json({
        ok: true,
        matchId,
        summary: { homeWins: 0, draws: 0, awayWins: 0, total: 0 },
        matches: [],
        teamForms: summary.teamForms,
        creditsRemaining: null,
        fetchedAt: new Date().toISOString(),
      });
      return;
    } catch {
      res.status(502).json({
        ok: false,
        code: 'UPSTREAM_ERROR',
        message: 'Form ve rekabet verileri şu anda alınamıyor.',
      });
      return;
    }
  }

  const lfaResult = await callLfaUpstream(
    'h2h',
    { match_id: matchId, lang: 'tr' },
    `lfa:h2h:${matchId}`,
    10 * 60_000
  );
  if (!lfaResult.ok) {
    res.status(lfaResult.status).json({
      ok: false,
      code: lfaResult.code,
      message: lfaResult.message,
      status: lfaResult.status,
    });
    return;
  }
  res.json({
    ok: true,
    matchId,
    summary: { homeWins: 0, draws: 0, awayWins: 0, total: 0 },
    matches: [],
    creditsRemaining: extractCredits(lfaResult.data),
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
