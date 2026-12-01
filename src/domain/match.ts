import type { GepEvent, GepInfo, ParsedRecord } from '../gep/types.ts';
import { decodeJsonValue } from '../gep/envelope.ts';

export interface TeamMember {
  slot: string;
  name?: string;
  state?: string;
  legend?: string;
  isLocal?: boolean;
  isLead?: boolean;
  selectionOrder?: number;
}

export interface RosterMember {
  key: string;
  name?: string;
  teamId?: string;
  platformHw?: number;
  platformSw?: number;
  platformId?: string;
  originId?: string;
  isTeammate?: boolean;
  isLocal?: boolean;
  state?: string;
}

export interface DamageRecord {
  at: string;
  targetName?: string;
  amount: number;
  armor?: boolean;
  headshot?: boolean;
  grenade?: boolean;
}

export interface KillFeedRecord {
  at: string;
  attackerName?: string;
  victimName?: string;
  weaponName?: string;
  action?: string;
  action2?: string;
}

export interface StatSample {
  at: string;
  seq: number;
  key: string;
  parsed: unknown;
}

export interface MatchCounters {
  kills: number;
  knockdowns: number;
  assists: number;
  damageDealt: number;
  damageEvents: number;
  knockedOut: number;
  deaths: number;
  healedFromKo: number;
  respawns: number;
}

export interface MatchSummary {
  rank?: number;
  teams?: number;
  squadKills?: number;
  raw?: unknown;
}

export interface MatchState {
  matchId: string;
  startedAt?: string;
  endedAt?: string;
  modeCode?: string;
  modeName?: string;
  mapId?: string;
  mapName?: string;
  phase?: string;
  active?: boolean;
  teamState?: string;
  localName?: string;
  localLegend?: string;
  victory?: boolean;
  reportedDamageDealt?: number;
  tabs?: Record<string, string | number>;
  weapons?: { weapon0?: string; weapon1?: string };
  arenaScore?: { myTeam?: number; enemyTeam?: number };
  counters: MatchCounters;
  team: Map<string, TeamMember>;
  roster: Map<string, RosterMember>;
  damage: DamageRecord[];
  killFeed: KillFeedRecord[];
  summary?: MatchSummary;
  statSamples: StatSample[];
  warnings: string[];
}

function newCounters(): MatchCounters {
  return {
    kills: 0,
    knockdowns: 0,
    assists: 0,
    damageDealt: 0,
    damageEvents: 0,
    knockedOut: 0,
    deaths: 0,
    healedFromKo: 0,
    respawns: 0,
  };
}

function createMatch(matchId: string, at: string): MatchState {
  return {
    matchId,
    startedAt: at,
    counters: newCounters(),
    team: new Map(),
    roster: new Map(),
    damage: [],
    killFeed: [],
    statSamples: [],
    warnings: [],
  };
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return undefined;
}

function asNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return undefined;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function asBool(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') {
    return value;
  }
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
}

function decodedObject(value: unknown): Record<string, unknown> | undefined {
  return asRecord(decodeJsonValue(value));
}

export class MatchTracker {
  readonly matches: MatchState[] = [];
  readonly warnings: string[] = [];
  readonly sessionSamples: StatSample[] = [];
  private current?: MatchState;

  ingest(parsed: ParsedRecord): void {
    for (const info of parsed.infos) {
      this.handleInfo(info, parsed);
    }
    for (const event of parsed.events) {
      this.handleEvent(event, parsed);
    }
  }

  finish(): MatchState[] {
    this.archiveCurrent();
    return this.matches;
  }

  private ensureMatch(at: string): MatchState {
    if (!this.current) {
      this.current = createMatch('unknown', at);
    }
    return this.current;
  }

  private currentMatch(): MatchState | undefined {
    return this.current;
  }

  private archiveCurrent(): void {
    if (!this.current) {
      return;
    }
    if (!this.matches.includes(this.current)) {
      this.matches.push(this.current);
    }
    this.current = undefined;
  }

  private switchMatch(matchId: string, at: string): void {
    if (this.current && this.current.matchId === 'unknown') {
      this.current.matchId = matchId;
      return;
    }
    if (this.current && this.current.matchId !== matchId) {
      this.archiveCurrent();
    }
    if (!this.current) {
      this.current = createMatch(matchId, at);
    }
  }

  private handleInfo(info: GepInfo, parsed: ParsedRecord): void {
    const at = parsed.record.receivedAt;
    const value = info.parsed;

    if (info.key === 'pseudo_match_id') {
      const matchId = asString(value) ?? info.value;
      this.switchMatch(matchId, at);
      return;
    }

    if (info.category === 'player_stats' && info.key.startsWith('player_stats')) {
      const sample: StatSample = { at, seq: parsed.record.seq, key: info.key, parsed: value };
      const match = this.currentMatch();
      if (match) {
        match.statSamples.push(sample);
      } else {
        this.sessionSamples.push(sample);
      }
      return;
    }

    if (info.key === 'match_summary') {
      const object = decodedObject(value);
      if (!object) {
        this.ensureMatch(at).warnings.push(`match_summary 无法解析: ${info.value}`);
        return;
      }
      const match = this.currentMatch();
      if (!match) {
        this.warnings.push('收到 match_summary 但没有进行中的对局');
        return;
      }
      match.summary = {
        rank: asNumber(object.rank),
        teams: asNumber(object.teams),
        squadKills: asNumber(object.squadKills),
        raw: object,
      };
      return;
    }

    if (info.key === 'victory') {
      const match = this.currentMatch();
      if (match) match.victory = asBool(value);
      return;
    }

    if (info.key === 'totalDamageDealt' && info.category === 'me') {
      const match = this.currentMatch();
      if (match) {
        match.reportedDamageDealt = asNumber(value) ?? asNumber(info.value);
      }
      return;
    }

    if (info.key === 'tabs') {
      const object = decodedObject(value);
      const match = this.currentMatch();
      if (!match || !object) return;
      const tabs: Record<string, string | number> = {};
      for (const [key, raw] of Object.entries(object)) {
        tabs[key] = asNumber(raw) ?? asString(raw) ?? String(raw);
      }
      match.tabs = tabs;
      return;
    }

    if (info.key === 'weapons' && info.category === 'me') {
      const object = decodedObject(value);
      const match = this.currentMatch();
      if (!match || !object) return;
      match.weapons = {
        weapon0: asString(object.weapon0),
        weapon1: asString(object.weapon1),
      };
      return;
    }

    if (info.key === 'arena_score') {
      const object = decodedObject(value);
      const match = this.currentMatch();
      if (!match || !object) return;
      match.arenaScore = {
        myTeam: asNumber(object.my_team),
        enemyTeam: asNumber(object.enemy_team),
      };
      return;
    }

    if (info.key === 'match_state' && info.category === 'game_info') {
      if (value === 'active') {
        const match = this.ensureMatch(at);
        match.active = true;
        if (!match.startedAt) {
          match.startedAt = at;
        }
      } else if (this.current) {
        this.current.active = false;
      }
      return;
    }

    if (info.key === 'phase' && info.category === 'game_info') {
      const match = this.currentMatch();
      if (match) match.phase = asString(value);
      return;
    }

    if (info.key === 'player' && info.category === 'game_info') {
      const object = decodedObject(value);
      const match = this.currentMatch();
      if (match) {
        match.localName = asString(object?.player_name) ?? asString(object?.in_game_player_name) ?? match.localName;
      }
      return;
    }

    if (info.category === 'game_info' && info.key === 'name') {
      const match = this.currentMatch();
      if (match) match.localName = asString(value) ?? info.value;
      return;
    }

    if (info.key === 'game_mode' || info.key === 'mode_name') {
      const match = this.currentMatch();
      if (!match) return;
      if (info.key === 'game_mode') match.modeCode = asString(value) ?? info.value;
      else match.modeName = asString(value) ?? info.value;
      return;
    }

    if (info.key === 'map_id' || info.key === 'map_name') {
      const match = this.currentMatch();
      if (!match) return;
      if (info.key === 'map_id') match.mapId = asString(value) ?? info.value;
      else match.mapName = asString(value) ?? info.value;
      return;
    }

    if (info.key.startsWith('legendSelect_')) {
      const object = decodedObject(value);
      if (!object) return;
      const match = this.currentMatch();
      if (!match) return;
      const member: TeamMember = {
        slot: info.key,
        name: asString(object.playerName),
        legend: asString(object.legendName),
        isLocal: asBool(object.is_local),
        isLead: asBool(object.lead),
        selectionOrder: asNumber(object.selectionOrder),
      };
      match.team.set(info.key, { ...match.team.get(info.key), ...member });
      if (member.isLocal) match.localLegend = member.legend;
      return;
    }

    if (info.key.startsWith('teammate_')) {
      const object = decodedObject(value);
      if (!object) return;
      const match = this.currentMatch();
      if (!match) return;
      const name = asString(object.name) ?? asString(object.player);
      const existingEntry = [...match.team.entries()].find(
        ([key, member]) => key.startsWith('legendSelect_') && name !== undefined && member.name === name,
      );
      const targetKey = existingEntry ? existingEntry[0] : info.key;
      match.team.set(targetKey, {
        ...match.team.get(targetKey),
        slot: targetKey,
        name: name ?? match.team.get(targetKey)?.name,
        state: asString(object.state),
        isLocal: name !== undefined && name === match.localName ? true : match.team.get(targetKey)?.isLocal,
      });
      return;
    }

    if (info.key === 'team_info') {
      const object = decodedObject(value);
      if (!object) return;
      const match = this.currentMatch();
      if (!match) return;
      match.teamState = asString(object.team_state);
      return;
    }

    if (info.key.startsWith('roster_')) {
      const object = decodedObject(value);
      if (!object) return;
      const match = this.currentMatch();
      if (!match) return;
      match.roster.set(info.key, {
        key: info.key,
        name: asString(object.name),
        teamId: object.team_id === undefined ? undefined : String(object.team_id),
        platformHw: asNumber(object.platform_hw),
        platformSw: asNumber(object.platform_sw),
        platformId: object.platform_id === undefined ? undefined : String(object.platform_id),
        originId: object.origin_id === undefined ? undefined : String(object.origin_id),
        isTeammate: asBool(object.isTeammate),
        isLocal: asBool(object.is_local) ?? object.is_local === '1',
        state: asString(object.state),
      });
      return;
    }
  }

  private handleEvent(event: GepEvent, parsed: ParsedRecord): void {
    const at = parsed.record.receivedAt;
    const match = this.ensureMatch(at);

    switch (event.name) {
      case 'match_start': {
        const target = this.current && this.current.matchId !== 'unknown' ? this.current : this.ensureMatch(at);
        target.startedAt = at;
        return;
      }
      case 'match_end': {
        match.endedAt = at;
        return;
      }
      case 'kill':
        this.applyKillCounter(match, event.data, 'kills');
        return;
      case 'knockdown':
        match.counters.knockdowns += 1;
        return;
      case 'assist':
        this.applyKillCounter(match, event.data, 'assists');
        return;
      case 'damage': {
        const object = decodedObject(event.data);
        if (!object) {
          match.warnings.push(`damage 数据无法解析: ${JSON.stringify(event.data)}`);
          return;
        }
        const amount = asNumber(object.damageAmount) ?? 0;
        match.counters.damageDealt += amount;
        match.counters.damageEvents += 1;
        match.damage.push({
          at,
          targetName: asString(object.targetName),
          amount,
          armor: asBool(object.armor),
          headshot: asBool(object.headshot),
          grenade: asBool(object.grenade),
        });
        return;
      }
      case 'knocked_out':
        match.counters.knockedOut += 1;
        return;
      case 'death':
        match.counters.deaths += 1;
        return;
      case 'healed_from_ko':
        match.counters.healedFromKo += 1;
        return;
      case 'respawn':
        match.counters.respawns += 1;
        return;
      case 'kill_feed': {
        const object = decodedObject(event.data);
        if (!object) return;
        match.killFeed.push({
          at,
          attackerName: asString(object.attackerName),
          victimName: asString(object.victimName),
          weaponName: object.weaponName === null ? undefined : asString(object.weaponName),
          action: asString(object.action),
          action2: object.action2 === null ? undefined : asString(object.action2),
        });
        return;
      }
      default:
        return;
    }
  }

  private applyKillCounter(match: MatchState, data: unknown, field: 'kills' | 'assists'): void {
    if (typeof data === 'number' && Number.isFinite(data)) {
      match.counters[field] = Math.max(match.counters[field], data);
      return;
    }
    if (typeof data === 'string' && data.trim() !== '' && Number.isFinite(Number(data))) {
      match.counters[field] = Math.max(match.counters[field], Number(data));
      return;
    }
    const object = decodedObject(data);
    if (object) {
      match.counters[field] += 1;
      return;
    }
    match.counters[field] += 1;
  }
}
