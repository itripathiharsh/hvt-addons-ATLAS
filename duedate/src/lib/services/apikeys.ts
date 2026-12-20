/** API keys: `dd_live_` + 40 random chars. Only the SHA-256 hash is stored; the key is shown once. */
import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { db } from '../data/db';
import { nowTimestampIST } from '../dates';
import { newId } from '../ids';
import type { ApiKey } from '../data/types';

export const KEY_PREFIX = 'dd_live_';

export const hashKey = (key: string) => createHash('sha256').update(key).digest('hex');

export async function createApiKey(orgId: string, name: string, createdBy: string | null): Promise<{ key: string; row: ApiKey }> {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = randomBytes(40);
  const body = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
  const key = `${KEY_PREFIX}${body}`;
  const row: ApiKey = {
    id: newId(), org_id: orgId, name: name.trim() || 'Untitled key', key_hash: hashKey(key), prefix: KEY_PREFIX, last4: key.slice(-4),
    created_by: createdBy, last_used_at: null, revoked_at: null, created_at: nowTimestampIST(),
  };
  await db().insert('api_keys', row);
  return { key, row };
}

/** Resolve a Bearer token to its org. Returns null for unknown or revoked keys. */
export async function authenticateKey(authHeader: string | null): Promise<ApiKey | null> {
  const m = /^Bearer\s+(\S+)$/i.exec(authHeader ?? '');
  if (!m || !m[1].startsWith(KEY_PREFIX)) return null;
  const [row] = await db().list('api_keys', { key_hash: hashKey(m[1]) });
  if (!row || row.revoked_at) return null;
  await db().update('api_keys', row.id, { last_used_at: nowTimestampIST() });
  return row;
}
