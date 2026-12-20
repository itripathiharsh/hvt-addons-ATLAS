/** Local demo store: a JSON file in .data/db.json, plus proof files in .data/uploads. */
import fs from 'node:fs';
import path from 'node:path';
import { TABLE_NAMES, type TableName, type Tables } from './types';
import { UNIQUE_KEYS, matches, type Db, type FileStore, type Where } from './util';
import { buildSeed } from './seed';

type Data = { [K in TableName]: Tables[K][] } & { _meta: { seeded_on: string; version: number } };

// DUEDATE_DATA_DIR lets tests run against a throwaway store instead of the demo data.
const DATA_DIR = process.env.DUEDATE_DATA_DIR || path.join(process.cwd(), '.data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');

export class LocalStore implements Db {
  readonly kind = 'local' as const;
  private data: Data | null = null;
  private mtime = 0;

  private load(): Data {
    if (!fs.existsSync(DB_FILE)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      const seed = buildSeed() as Data;
      this.write(seed);
      return seed;
    }
    const stat = fs.statSync(DB_FILE);
    if (!this.data || stat.mtimeMs !== this.mtime) {
      const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) as Data;
      for (const t of TABLE_NAMES) if (!parsed[t]) (parsed as Record<string, unknown>)[t] = [];
      this.data = parsed;
      this.mtime = stat.mtimeMs;
    }
    return this.data;
  }

  private write(data: Data) {
    const tmp = `${DB_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 1));
    fs.renameSync(tmp, DB_FILE);
    this.data = data;
    this.mtime = fs.statSync(DB_FILE).mtimeMs;
  }

  async list<T extends TableName>(table: T, where?: Where<Tables[T]>): Promise<Tables[T][]> {
    const rows = this.load()[table] as Tables[T][];
    return structuredClone(rows.filter((r) => matches(r, where)));
  }

  async get<T extends TableName>(table: T, id: string): Promise<Tables[T] | null> {
    const row = (this.load()[table] as Tables[T][]).find((r) => (r as { id: string }).id === id);
    return row ? structuredClone(row) : null;
  }

  async insert<T extends TableName>(table: T, rows: Tables[T] | Tables[T][]): Promise<void> {
    const data = this.load();
    const list = data[table] as Tables[T][];
    const incoming = Array.isArray(rows) ? rows : [rows];
    for (const row of incoming) {
      for (const key of UNIQUE_KEYS[table] ?? []) {
        const clash = list.some((r) => key.every((k) => (r as unknown as Record<string, unknown>)[k] === (row as unknown as Record<string, unknown>)[k]));
        if (clash) throw new UniqueViolation(table, key);
      }
      list.push(structuredClone(row));
    }
    this.write(data);
  }

  async update<T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>): Promise<Tables[T]> {
    const data = this.load();
    const list = data[table] as Tables[T][];
    const idx = list.findIndex((r) => (r as { id: string }).id === id);
    if (idx < 0) throw new Error(`${table} ${id} not found`);
    if (table === 'audit_log') throw new Error('audit_log is append-only');
    list[idx] = { ...list[idx], ...structuredClone(patch) };
    this.write(data);
    return structuredClone(list[idx]);
  }

  async remove<T extends TableName>(table: T, id: string): Promise<void> {
    if (table === 'audit_log') throw new Error('audit_log is append-only');
    const data = this.load();
    (data as unknown as Record<string, unknown[]>)[table] = (data[table] as { id: string }[]).filter((r) => r.id !== id);
    this.write(data);
  }

  files(): FileStore {
    return {
      async put(p, bytes) {
        const full = safeJoin(UPLOAD_DIR, p);
        fs.mkdirSync(path.dirname(full), { recursive: true });
        fs.writeFileSync(full, bytes);
      },
      async get(p) {
        const full = safeJoin(UPLOAD_DIR, p);
        if (!fs.existsSync(full)) {
          // Seeded demo proofs have no real file: serve a labelled placeholder PDF.
          return p.startsWith('seed/') ? { bytes: placeholderPdf(path.basename(p)), mime: 'application/pdf' } : null;
        }
        return { bytes: new Uint8Array(fs.readFileSync(full)), mime: guessMime(full) };
      },
    };
  }
}

export class UniqueViolation extends Error {
  constructor(table: string, key: string[]) {
    super(`unique violation on ${table} (${key.join(', ')})`);
    this.name = 'UniqueViolation';
  }
}

function safeJoin(base: string, p: string): string {
  const full = path.resolve(base, p);
  if (!full.startsWith(path.resolve(base) + path.sep)) throw new Error('Invalid path');
  return full;
}

function guessMime(p: string): string {
  const ext = path.extname(p).toLowerCase();
  return ({ '.pdf': 'application/pdf', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' } as Record<string, string>)[ext] ?? 'application/octet-stream';
}

/** A one-page PDF that says it is a demo placeholder. */
function placeholderPdf(name: string): Uint8Array {
  const text = `Duedate demo proof (fictional) - ${name.replace(/[()\\]/g, '')}`;
  const stream = `BT /F1 14 Tf 60 760 Td (${text}) Tj 0 -24 Td (Seeded sample file. Not a real challan or acknowledgement.) Tj ET`;
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ];
  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objs.forEach((o, i) => { offsets.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(out);
}
