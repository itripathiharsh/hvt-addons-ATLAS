import { getStore } from "./db";
import type { ApiKey, Organisation } from "./db/types";
import { newToken, sha256, uid } from "./util";

export const KEY_PREFIX = "pu_live_";

/** Creates a key. The raw key is returned once and never stored; only its sha256 is kept. */
export async function createApiKey(orgId: string, name: string): Promise<{ key: ApiKey; raw: string }> {
  const raw = `${KEY_PREFIX}${newToken(24)}`;
  const key: ApiKey = {
    id: uid(),
    orgId,
    name: name.trim() || "Atlas",
    prefix: raw.slice(0, KEY_PREFIX.length + 4),
    hash: sha256(raw),
    createdAt: new Date().toISOString(),
    lastUsedAt: null,
    revokedAt: null,
  };
  await getStore().insert("api_keys", [key]);
  return { key, raw };
}

export async function revokeApiKey(orgId: string, id: string) {
  const store = getStore();
  const k = await store.get("api_keys", id);
  if (k && k.orgId === orgId) await store.update("api_keys", id, { revokedAt: new Date().toISOString() });
}

export async function authenticate(header: string | null): Promise<{ org: Organisation; key: ApiKey } | null> {
  const m = /^Bearer\s+(\S+)$/i.exec(header ?? "");
  if (!m || !m[1].startsWith(KEY_PREFIX)) return null;
  const store = getStore();
  const hash = sha256(m[1]);
  const key = (await store.all("api_keys", { hash }))[0];
  if (!key || key.revokedAt) return null;
  const org = await store.get("organisations", key.orgId);
  if (!org) return null;
  await store.update("api_keys", key.id, { lastUsedAt: new Date().toISOString() });
  return { org, key };
}
