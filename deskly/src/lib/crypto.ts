import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";

export const uid = () => randomUUID();

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

const B62 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
// Crockford-ish: no 0/O, 1/I/L, so a guard can type it from a phone screen.
const PASS_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

function randomFrom(alphabet: string, n: number): string {
  const bytes = randomBytes(n * 2);
  let out = "";
  for (let i = 0; i < n; i++) out += alphabet[bytes.readUInt16BE(i * 2) % alphabet.length];
  return out;
}

/** `dk_live_` + 32 base62 chars (~190 bits). Only its hash is stored. */
export function newApiKey(): { key: string; prefix: string; hash: string } {
  const key = `dk_live_${randomFrom(B62, 32)}`;
  return { key, prefix: key.slice(0, 12), hash: sha256(key) };
}

/** A visitor pass code like "K7QM-2XPD-9AHT" (~59 bits). Only its hash is stored. */
export function newPassCode(): { code: string; hash: string } {
  const raw = randomFrom(PASS_ALPHABET, 12);
  const code = `${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
  return { code, hash: hashPassCode(code) };
}

/** Normalise what a guard typed or a scanner read (a pass URL or a bare code). */
export function normalisePassCode(input: string): string {
  let s = input.trim();
  const m = s.match(/\/pass\/([^/?#\s]+)/);
  if (m) {
    try {
      s = decodeURIComponent(m[1]);
    } catch {
      s = m[1];
    }
  }
  s = s.toUpperCase().replace(/[^0-9A-Z]/g, "");
  return s.length === 12 ? `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}` : s;
}

export function hashPassCode(code: string): string {
  return sha256(`pass:${normalisePassCode(code)}`);
}

export const newDisplayToken = () => randomFrom(B62, 24);
