export type RawSource =
  | 'onNewEvents'
  | 'onInfoUpdates2'
  | 'getInfo'
  | 'onError'
  | 'registration';

export interface RawRecord {
  seq: number;
  sessionId: string;
  receivedAt: string;
  monotonicMs: number;
  source: RawSource;
  feature?: string;
  raw: string;
  parseOk?: boolean;
  parseError?: string;
}

export interface GepEvent {
  name: string;
  data: unknown;
  feature?: string;
}

export interface GepInfo {
  feature?: string;
  category: string;
  key: string;
  value: string;
  parsed: unknown;
}

export interface ParsedRecord {
  record: RawRecord;
  events: GepEvent[];
  infos: GepInfo[];
  ok: boolean;
  error?: string;
}

export interface SessionMeta {
  sessionId: string;
  startedAt?: string;
  endedAt?: string;
  appVersion?: string;
  manifestVersion?: string;
  overwolfVersion?: string;
  gepVersion?: string;
  apexVersion?: string;
  platform?: string;
  os?: string;
  elevated?: boolean;
  obituariesOn?: boolean;
  notes?: string;
  [key: string]: unknown;
}
