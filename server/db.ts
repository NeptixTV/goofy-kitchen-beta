// Persistence layer. Uses PostgreSQL when DATABASE_URL is set, otherwise a local JSON file
// (data/goofy-db.json). Both keep an in-memory cache and write through.
import fs from 'node:fs';
import path from 'node:path';
import pg from 'pg';

export type Collection = 'users' | 'sessions' | 'reports' | 'feedback';

export interface Store {
  kind: 'postgres' | 'file';
  init(): Promise<void>;
  get<T>(col: Collection, id: string): T | undefined;
  all<T>(col: Collection): T[];
  put<T>(col: Collection, id: string, doc: T): void;
  del(col: Collection, id: string): void;
  flush(): Promise<void>;
}

class FileStore implements Store {
  kind = 'file' as const;
  private data: Record<Collection, Record<string, unknown>> = { users: {}, sessions: {}, reports: {}, feedback: {} };
  private timer: NodeJS.Timeout | null = null;
  constructor(private file: string) {}
  async init() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    if (fs.existsSync(this.file)) {
      try { this.data = { ...this.data, ...JSON.parse(fs.readFileSync(this.file, 'utf8')) }; }
      catch (e) { console.error('[db] could not parse db file, starting fresh (backup kept)', e); fs.copyFileSync(this.file, this.file + '.bak'); }
    }
  }
  get<T>(col: Collection, id: string) { return this.data[col][id] as T | undefined; }
  all<T>(col: Collection) { return Object.values(this.data[col]) as T[]; }
  put<T>(col: Collection, id: string, doc: T) { this.data[col][id] = doc; this.schedule(); }
  del(col: Collection, id: string) { delete this.data[col][id]; this.schedule(); }
  private schedule() {
    if (this.timer) return;
    this.timer = setTimeout(() => { this.timer = null; void this.flush(); }, 400);
  }
  async flush() {
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data));
    fs.renameSync(tmp, this.file);
  }
}

class PgStore implements Store {
  kind = 'postgres' as const;
  private pool: pg.Pool;
  private cache: Record<Collection, Map<string, unknown>> = { users: new Map(), sessions: new Map(), reports: new Map(), feedback: new Map() };
  private dirty = new Map<string, { col: Collection; id: string; del: boolean }>();
  private timer: NodeJS.Timeout | null = null;
  constructor(url: string) {
    // hosted databases (Neon …) need TLS: sslmode=require in their URL turns it on (with certificate check)
    this.pool = new pg.Pool({ connectionString: url, ssl: process.env.PGSSL === '1' ? { rejectUnauthorized: false } : undefined, max: 4, idleTimeoutMillis: 30000 });
    this.pool.on('error', (e) => console.error('[db] idle client error', e.message));
  }
  async init() {
    await this.pool.query(`CREATE TABLE IF NOT EXISTS goofy_docs (col TEXT NOT NULL, id TEXT NOT NULL, doc JSONB NOT NULL, updated TIMESTAMPTZ DEFAULT now(), PRIMARY KEY (col, id))`);
    const res = await this.pool.query('SELECT col, id, doc FROM goofy_docs');
    for (const r of res.rows) this.cache[r.col as Collection]?.set(r.id, r.doc);
  }
  get<T>(col: Collection, id: string) { return this.cache[col].get(id) as T | undefined; }
  all<T>(col: Collection) { return [...this.cache[col].values()] as T[]; }
  put<T>(col: Collection, id: string, doc: T) { this.cache[col].set(id, doc); this.mark(col, id, false); }
  del(col: Collection, id: string) { this.cache[col].delete(id); this.mark(col, id, true); }
  private mark(col: Collection, id: string, del: boolean) {
    this.dirty.set(col + '/' + id, { col, id, del });
    if (!this.timer) this.timer = setTimeout(() => { this.timer = null; void this.flush(); }, 300);
  }
  async flush() {
    const batch = [...this.dirty.values()];
    this.dirty.clear();
    for (const d of batch) {
      try {
        if (d.del) await this.pool.query('DELETE FROM goofy_docs WHERE col=$1 AND id=$2', [d.col, d.id]);
        else await this.pool.query(
          'INSERT INTO goofy_docs (col, id, doc, updated) VALUES ($1,$2,$3,now()) ON CONFLICT (col,id) DO UPDATE SET doc=EXCLUDED.doc, updated=now()',
          [d.col, d.id, JSON.stringify(this.cache[d.col].get(d.id))],
        );
      } catch (e) {
        console.error('[db] write failed, retrying soon', (e as Error).message);
        // keep newer changes that arrived meanwhile, retry later (e.g. the free database was waking up)
        if (!this.dirty.has(d.col + '/' + d.id)) this.dirty.set(d.col + '/' + d.id, d);
        if (!this.timer) this.timer = setTimeout(() => { this.timer = null; void this.flush(); }, 3000);
      }
    }
  }
}

export async function createStore(): Promise<Store> {
  const url = process.env.DATABASE_URL;
  if (url) {
    const s = new PgStore(url);
    try { await s.init(); console.log('[db] using PostgreSQL'); return s; }
    catch (e) { console.error('[db] PostgreSQL unavailable, falling back to local file store:', (e as Error).message); }
  }
  if (process.env.RENDER) console.warn('[db] WARNING: no database – accounts are lost on every restart. Set DATABASE_URL.');
  const f = new FileStore(path.resolve(process.env.DATA_FILE ?? 'data/goofy-db.json'));
  await f.init();
  console.log('[db] using local file store', path.resolve(process.env.DATA_FILE ?? 'data/goofy-db.json'));
  return f;
}
