import type { MatchState, MatchTracker, TeamMember } from '../domain/match.ts';
import { decodeJsonValue } from '../gep/envelope.ts';

export interface ModeStats {
  assists?: number;
  damageDealt?: number;
  deaths?: number;
  games?: number;
  highestDamage?: number;
  highestKills?: number;
  kills?: number;
  knockdowns?: number;
  longestWinStreak?: number;
  teammatesRespawned?: number;
  teammatesRevived?: number;
  top5s?: number;
  wins?: number;
  winRate?: number;
  averageDamage?: number;
  killDeathRatio?: number;
}

export interface CareerStats {
  level?: number;
  currentXp?: number;
  neededXp?: number;
  totalXp?: number;
  battleRoyale?: ModeStats;
  arenas?: ModeStats;
}

export interface SeasonStats extends ModeStats {
  season?: number;
}

export interface LegendStats {
  legend: string;
  br?: Record<string, number | undefined>;
  arenas?: Record<string, number | undefined>;
}

export interface WeaponStats {
  weapon: string;
  damageDealt?: number;
  headshots?: number;
  hits?: number;
  kills?: number;
  knockdowns?: number;
  level?: number;
  shots?: number;
}

function asObject(value: unknown): Record<string, unknown> | undefined {
  const decoded = decodeJsonValue(value);
  if (decoded && typeof decoded === 'object' && !Array.isArray(decoded)) {
    return decoded as Record<string, unknown>;
  }
  return undefined;
}

function num(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return undefined;
}

function modeStats(value: unknown): ModeStats | undefined {
  const object = asObject(value);
  if (!object) return undefined;
  return {
    assists: num(object.assists),
    damageDealt: num(object.damage_dealt),
    deaths: num(object.deaths),
    games: num(object.games),
    highestDamage: num(object.highest_damage),
    highestKills: num(object.highest_kills),
    kills: num(object.kills),
    knockdowns: num(object.knockdowns),
    longestWinStreak: num(object.longest_win_streak),
    teammatesRespawned: num(object.teammates_respawned),
    teammatesRevived: num(object.teammates_revived),
    top5s: num(object.top_5s),
    wins: num(object.wins),
    winRate: num(object.win_rate),
    averageDamage: num(object.average_damage),
    killDeathRatio: num(object.kill_death_ratio),
  };
}

export function extractCareer(value: unknown): CareerStats | undefined {
  const object = asObject(value);
  if (!object) return undefined;
  return {
    level: num(object.level),
    currentXp: num(object.current_xp),
    neededXp: num(object.needed_xp),
    totalXp: num(object.total_xp),
    battleRoyale: modeStats(object.battle_royale),
    arenas: modeStats(object.arenas),
  };
}

export function extractSeason(value: unknown): SeasonStats | undefined {
  const object = asObject(value);
  if (!object) return undefined;
  return {
    season: num(object.season),
    ...modeStats(object),
  };
}

export function extractLegends(value: unknown): LegendStats[] {
  const decoded = decodeJsonValue(value);
  if (!Array.isArray(decoded)) return [];
  const result: LegendStats[] = [];
  for (const item of decoded) {
    const object = asObject(item);
    if (!object || typeof object.legend !== 'string') continue;
    result.push({
      legend: object.legend,
      br: asNumberMap(object.br),
      arenas: asNumberMap(object.arenas),
    });
  }
  return result;
}

export function extractWeapons(value: unknown): WeaponStats[] {
  const decoded = decodeJsonValue(value);
  if (!Array.isArray(decoded)) return [];
  const result: WeaponStats[] = [];
  for (const item of decoded) {
    const object = asObject(item);
    if (!object || typeof object.weapon !== 'string') continue;
    result.push({
      weapon: object.weapon,
      damageDealt: num(object.damage_dealt),
      headshots: num(object.headshots),
      hits: num(object.hits),
      kills: num(object.kills),
      knockdowns: num(object.knockdowns),
      level: num(object.level),
      shots: num(object.shots),
    });
  }
  return result;
}

function asNumberMap(value: unknown): Record<string, number | undefined> | undefined {
  const object = asObject(value);
  if (!object) return undefined;
  const result: Record<string, number | undefined> = {};
  for (const [key, raw] of Object.entries(object)) {
    result[key] = num(raw);
  }
  return result;
}

export interface StatDelta {
  season?: number;
  fromAt: string;
  toAt: string;
  fields: Record<string, number>;
  warnings: string[];
}

/**
 * 累计值做差只在同一赛季、同一模式内可靠。缺失字段直接跳过，不做补零。
 */
export function computeStatDelta(before: unknown, after: unknown): StatDelta | undefined {
  const from = asObject(before);
  const to = asObject(after);
  if (!from || !to) return undefined;
  const warnings: string[] = [];
  const fromSeason = num(from.season);
  const toSeason = num(to.season);
  if (fromSeason !== toSeason) {
    return { fromAt: '', toAt: '', fields: {}, warnings: ['赛季不一致，拒绝做差'] };
  }
  const fields: Record<string, number> = {};
  const deltaKeys = [
    'kills',
    'damage_dealt',
    'deaths',
    'games',
    'assists',
    'knockdowns',
    'wins',
    'top_5s',
    'teammates_revived',
    'teammates_respawned',
    'highest_damage',
    'highest_kills',
  ];
  for (const key of deltaKeys) {
    const a = num(from[key]);
    const b = num(to[key]);
    if (a === undefined || b === undefined) continue;
    if (b < a) {
      warnings.push(`${key} 出现回退: ${a} -> ${b}`);
      continue;
    }
    fields[key] = b - a;
  }
  return { season: toSeason, fromAt: '', toAt: '', fields, warnings };
}

export interface MatchReport {
  matchId: string;
  startedAt?: string;
  endedAt?: string;
  modeCode?: string;
  modeName?: string;
  mapId?: string;
  mapName?: string;
  phase?: string;
  victory?: boolean;
  teamState?: string;
  reportedDamageDealt?: number;
  tabs?: Record<string, string | number>;
  weapons?: { weapon0?: string; weapon1?: string };
  arenaScore?: { myTeam?: number; enemyTeam?: number };
  localName?: string;
  localLegend?: string;
  summary?: MatchState['summary'];
  counters: MatchState['counters'];
  teamMembers: TeamMember[];
  rosterCount: number;
  killFeedCount: number;
  topDamageTargets: Array<{ name: string; damage: number }>;
  statSampleKeys: string[];
  rankedDelta?: StatDelta;
  unrankedDelta?: StatDelta;
  warnings: string[];
}

export function buildMatchReport(match: MatchState): MatchReport {
  const damageByTarget = new Map<string, number>();
  for (const hit of match.damage) {
    const name = hit.targetName ?? '(unknown)';
    damageByTarget.set(name, (damageByTarget.get(name) ?? 0) + hit.amount);
  }
  const topDamageTargets = [...damageByTarget.entries()]
    .map(([name, damage]) => ({ name, damage }))
    .sort((a, b) => b.damage - a.damage)
    .slice(0, 10);

  const deltaFor = (key: string): StatDelta | undefined => {
    const samples = match.statSamples.filter((sample) => sample.key === key);
    if (samples.length < 2) return undefined;
    return computeStatDelta(samples[0].parsed, samples[samples.length - 1].parsed);
  };

  return {
    matchId: match.matchId,
    startedAt: match.startedAt,
    endedAt: match.endedAt,
    modeCode: match.modeCode,
    modeName: match.modeName,
    mapId: match.mapId,
    mapName: match.mapName,
    phase: match.phase,
    victory: match.victory,
    teamState: match.teamState,
    reportedDamageDealt: match.reportedDamageDealt,
    tabs: match.tabs,
    weapons: match.weapons,
    arenaScore: match.arenaScore,
    localName: match.localName,
    localLegend: match.localLegend,
    summary: match.summary,
    counters: match.counters,
    teamMembers: [...match.team.values()],
    rosterCount: match.roster.size,
    killFeedCount: match.killFeed.length,
    topDamageTargets,
    statSampleKeys: [...new Set(match.statSamples.map((sample) => sample.key))],
    rankedDelta: deltaFor('player_stats_br_ranked_latest'),
    unrankedDelta: deltaFor('player_stats_br_unranked_latest'),
    warnings: [...match.warnings],
  };
}

export interface SessionReport {
  matches: MatchReport[];
  warnings: string[];
  stats: {
    career?: CareerStats;
    rankedLatest?: SeasonStats;
    unrankedLatest?: SeasonStats;
    rankedHistoryCount?: number;
    unrankedHistoryCount?: number;
    legends: LegendStats[];
    weapons: WeaponStats[];
    rankedDelta?: StatDelta;
    unrankedDelta?: StatDelta;
  };
}

export function buildSessionReport(tracker: MatchTracker): SessionReport {
  const matches = tracker.finish().map(buildMatchReport);
  const allSamples = [
    ...tracker.sessionSamples,
    ...tracker.matches.flatMap((match) => match.statSamples),
  ].sort((a, b) => a.seq - b.seq);
  const latest = (key: string): unknown => {
    for (let i = allSamples.length - 1; i >= 0; i -= 1) {
      if (allSamples[i].key === key) return allSamples[i].parsed;
    }
    return undefined;
  };

  const rankedHistory = decodeJsonValue(latest('player_stats_br_ranked_history'));
  const unrankedHistory = decodeJsonValue(latest('player_stats_br_unranked_history'));
  const deltaFor = (key: string): StatDelta | undefined => {
    const samples = allSamples.filter((sample) => sample.key === key);
    if (samples.length < 2) return undefined;
    return computeStatDelta(samples[0].parsed, samples[samples.length - 1].parsed);
  };

  return {
    matches,
    warnings: [...tracker.warnings],
    stats: {
      career: extractCareer(latest('player_stats_career')),
      rankedLatest: extractSeason(latest('player_stats_br_ranked_latest')),
      unrankedLatest: extractSeason(latest('player_stats_br_unranked_latest')),
      rankedHistoryCount: Array.isArray(rankedHistory) ? rankedHistory.length : undefined,
      unrankedHistoryCount: Array.isArray(unrankedHistory) ? unrankedHistory.length : undefined,
      legends: extractLegends(latest('player_stats_legends')),
      weapons: extractWeapons(latest('player_stats_weapons')),
      rankedDelta: deltaFor('player_stats_br_ranked_latest'),
      unrankedDelta: deltaFor('player_stats_br_unranked_latest'),
    },
  };
}
