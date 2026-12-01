import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { RawRecord, SessionMeta } from '../gep/types.ts';

export interface CollectorOptions {
  rootDir: string;
  host?: string;
  port?: number;
}

interface HelloMessage {
  type: 'hello';
  sessionId: string;
  meta?: SessionMeta;
}

interface RecordsMessage {
  type: 'records';
  sessionId: string;
  records: RawRecord[];
}

interface RecordMessage {
  type: 'record';
  sessionId: string;
  record: RawRecord;
}

type IncomingMessage = HelloMessage | RecordsMessage | RecordMessage | RawRecord;

function safeSessionId(sessionId: string): string {
  const cleaned = sessionId.replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 120);
  return cleaned.length > 0 ? cleaned : 'session';
}

class SessionWriter {
  readonly dir: string;
  private readonly rawPath: string;
  private readonly metaPath: string;
  private chain: Promise<void> = Promise.resolve();

  constructor(rootDir: string, sessionId: string) {
    this.dir = path.join(rootDir, safeSessionId(sessionId));
    this.rawPath = path.join(this.dir, 'raw.jsonl');
    this.metaPath = path.join(this.dir, 'meta.json');
  }

  private enqueue(task: () => Promise<void>): Promise<void> {
    const next = this.chain.then(task, task);
    this.chain = next.catch(() => undefined);
    return next;
  }

  async ensureDir(): Promise<void> {
    await fs.mkdir(this.dir, { recursive: true });
  }

  append(records: RawRecord[]): Promise<void> {
    if (records.length === 0) return this.chain;
    const text = records.map((record) => JSON.stringify(record)).join('\n') + '\n';
    return this.enqueue(async () => {
      await this.ensureDir();
      await fs.appendFile(this.rawPath, text, 'utf8');
    });
  }

  writeMeta(meta: SessionMeta): Promise<void> {
    return this.enqueue(async () => {
      await this.ensureDir();
      let existing: SessionMeta | undefined;
      try {
        existing = JSON.parse(await fs.readFile(this.metaPath, 'utf8')) as SessionMeta;
      } catch {
        existing = undefined;
      }
      const merged = { ...existing, ...meta };
      const temp = `${this.metaPath}.tmp`;
      await fs.writeFile(temp, JSON.stringify(merged, null, 2), 'utf8');
      await fs.rename(temp, this.metaPath);
    });
  }

  flush(): Promise<void> {
    return this.chain;
  }
}

export interface CollectorHandle {
  server: http.Server;
  port: number;
  rootDir: string;
  close: () => Promise<void>;
}

async function readBody(request: http.IncomingMessage, limitBytes: number): Promise<string> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buffer.length;
    if (size > limitBytes) {
      throw new Error('body too large');
    }
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}

export async function startCollector(options: CollectorOptions): Promise<CollectorHandle> {
  const rootDir = path.resolve(options.rootDir);
  const host = options.host ?? '127.0.0.1';
  const writers = new Map<string, SessionWriter>();

  const writerFor = (sessionId: string): SessionWriter => {
    const key = safeSessionId(sessionId);
    let writer = writers.get(key);
    if (!writer) {
      writer = new SessionWriter(rootDir, sessionId);
      writers.set(key, writer);
    }
    return writer;
  };

  const server = http.createServer(async (request, response) => {
    const origin = request.headers.origin ?? '*';
    response.setHeader('Access-Control-Allow-Origin', origin);
    response.setHeader('Access-Control-Allow-Headers', 'content-type');
    response.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');

    if (request.method === 'OPTIONS') {
      response.writeHead(204);
      response.end();
      return;
    }

    if (request.method === 'GET' && request.url === '/health') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ ok: true, sessions: writers.size, rootDir }));
      return;
    }

    if (request.method === 'GET' && request.url === '/sessions') {
      const entries = await fs.readdir(rootDir, { withFileTypes: true }).catch(() => []);
      const sessions = entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ sessions }));
      return;
    }

    if (request.method !== 'POST' || request.url !== '/ingest') {
      response.writeHead(404, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ ok: false, error: 'not found' }));
      return;
    }

    let accepted = 0;
    const errors: string[] = [];
    try {
      const body = await readBody(request, 32 * 1024 * 1024);
      const items: unknown[] = [];
      for (const line of body.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          items.push(JSON.parse(trimmed));
        } catch (error) {
          errors.push(`invalid json line: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      for (const item of items) {
        try {
          const message = item as IncomingMessage;
          if ('type' in message && message.type === 'hello') {
            const writer = writerFor(message.sessionId);
            await writer.writeMeta({
              sessionId: message.sessionId,
              startedAt: message.meta?.startedAt ?? new Date().toISOString(),
              ...message.meta,
            });
            accepted += 1;
            continue;
          }
          if ('type' in message && message.type === 'records') {
            await writerFor(message.sessionId).append(message.records);
            accepted += message.records.length;
            continue;
          }
          if ('type' in message && message.type === 'record') {
            await writerFor(message.sessionId).append([message.record]);
            accepted += 1;
            continue;
          }
          if ('sessionId' in message && 'raw' in message) {
            await writerFor(message.sessionId).append([message as RawRecord]);
            accepted += 1;
            continue;
          }
          errors.push(`unknown message: ${JSON.stringify(item).slice(0, 200)}`);
        } catch (error) {
          errors.push(error instanceof Error ? error.message : String(error));
        }
      }
    } catch (error) {
      response.writeHead(400, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : String(error) }));
      return;
    }

    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ ok: errors.length === 0, accepted, errors }));
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port ?? 8787, host, () => resolve());
  });

  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : options.port ?? 8787;

  return {
    server,
    port,
    rootDir,
    close: async () => {
      await Promise.all([...writers.values()].map((writer) => writer.flush()));
      await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
    },
  };
}
