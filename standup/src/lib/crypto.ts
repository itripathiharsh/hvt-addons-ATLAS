import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";

export const uid = () => randomUUID();

const B62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
export function randomToken(len = 32): string {
  const bytes = randomBytes(len);
  let s = "";
  for (let i = 0; i < len; i++) s += B62[bytes[i] % 62];
  return s;
}

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export function hmac(secret: string, payload: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

export const API_KEY_PREFIX = "su_live_";
export function newApiKey(): { key: string; prefix: string; hash: string } {
  const key = API_KEY_PREFIX + randomToken(32);
  return { key, prefix: key.slice(0, 12), hash: sha256(key) };
}
