import type { GepEvent, GepInfo, ParsedRecord, RawRecord } from './types.ts';

/**
 * GEP 经常把对象序列化成字符串再塞进 value。这里只对对象和数组做二次解析，
 * 数字字符串保持原样，避免把 '15' 之类的值误判为结构。
 */
export function decodeJsonValue(value: unknown): unknown {
  if (typeof value !== 'string') {
    return value;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return value;
  }
  const first = trimmed[0];
  if (first === '"') {
    try {
      const once = JSON.parse(trimmed);
      if (typeof once !== 'string') return value;
      const nested = once.trim();
      if (nested.startsWith('{') || nested.startsWith('[')) {
        return JSON.parse(nested);
      }
      return once;
    } catch {
      return value;
    }
  }
  if (first !== '{' && first !== '[') {
    return value;
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    return value;
  }
}

function parseObject(raw: string): Record<string, unknown> | undefined {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function collectEvents(payload: Record<string, unknown>, feature?: string): GepEvent[] {
  const source = payload.events;
  if (!Array.isArray(source)) {
    return [];
  }
  const events: GepEvent[] = [];
  for (const item of source) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const event = item as Record<string, unknown>;
    if (typeof event.name !== 'string') {
      continue;
    }
    events.push({
      name: event.name,
      data: event.data,
      feature: typeof payload.feature === 'string' ? payload.feature : feature,
    });
  }
  return events;
}

function collectInfos(payload: Record<string, unknown>, feature?: string): GepInfo[] {
  const candidate = payload.info ?? payload.res;
  const root = candidate;
  if (!root || typeof root !== 'object' || Array.isArray(root)) {
    return [];
  }
  const nested = (root as Record<string, unknown>).info;
  const categories = nested && typeof nested === 'object' && !Array.isArray(nested)
    ? nested as Record<string, unknown>
    : root as Record<string, unknown>;
  const infos: GepInfo[] = [];
  for (const [category, value] of Object.entries(categories)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      continue;
    }
    for (const [key, rawValue] of Object.entries(value as Record<string, unknown>)) {
      const text = typeof rawValue === 'string' ? rawValue : JSON.stringify(rawValue);
      infos.push({
        feature: typeof payload.feature === 'string' ? payload.feature : feature,
        category,
        key,
        value: text,
        parsed: decodeJsonValue(rawValue),
      });
    }
  }
  return infos;
}

export function parseRecord(record: RawRecord): ParsedRecord {
  const payload = parseObject(record.raw);
  if (!payload) {
    return {
      record,
      events: [],
      infos: [],
      ok: false,
      error: 'raw is not a JSON object',
    };
  }

  const events = collectEvents(payload, record.feature);
  const infos = collectInfos(payload, record.feature);
  const ok = events.length > 0 || infos.length > 0 || payload.success === true;

  return {
    record,
    events,
    infos,
    ok,
    error: ok ? undefined : 'no events or info found',
  };
}

export function parseRecordLine(line: string): ParsedRecord {
  const record = JSON.parse(line) as RawRecord;
  return parseRecord(record);
}
