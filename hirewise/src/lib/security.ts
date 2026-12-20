import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

let cached: string | null = null;

/** HIREWISE_SECRET, or in local demo mode a random secret kept in .data/secret. */
export function appSecret(): string {
  if (cached) return cached;
  if (process.env.HIREWISE_SECRET) return (cached = process.env.HIREWISE_SECRET);
  if (process.env.NODE_ENV === 'production' && process.env.SUPABASE_URL) {
    throw new Error('HIREWISE_SECRET must be set in production');
  }
  const dir = path.join(process.cwd(), '.data');
  const file = path.join(dir, 'secret');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(file)) fs.writeFileSync(file, crypto.randomBytes(32).toString('hex'));
  return (cached = fs.readFileSync(file, 'utf8').trim());
}

export function hmac(data: string, secret = appSecret()): string {
  return crypto.createHmac('sha256', secret).update(data).digest('base64url');
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

export function sha256(s: string): string {
  return crypto.createHash('sha256').update(s).digest('hex');
}

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
export function randomToken(len: number): string {
  const bytes = crypto.randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += ALPHABET[bytes[i]! % ALPHABET.length];
  return out;
}

/** hw_live_<32 chars>. Only the SHA-256 hash is stored; the key is shown once. */
export function generateApiKey(): { key: string; prefix: string; last4: string; hash: string } {
  const key = `hw_live_${randomToken(32)}`;
  return { key, prefix: key.slice(0, 12), last4: key.slice(-4), hash: sha256(key) };
}

/** Short-lived signed URL for a resume (default 1 hour), used by the API and webhooks. */
export function signResumeUrl(baseUrl: string, applicantId: string, ttlSeconds = 3600): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = hmac(`resume:${applicantId}:${exp}`);
  return `${baseUrl}/api/v1/resumes/${applicantId}?exp=${exp}&sig=${sig}`;
}

export function verifyResumeSignature(applicantId: string, exp: string | null, sig: string | null): boolean {
  if (!exp || !sig) return false;
  const e = Number(exp);
  if (!Number.isFinite(e) || e < Date.now() / 1000) return false;
  return safeEqual(hmac(`resume:${applicantId}:${e}`), sig);
}

export function isPrivateOrUnsafeHost(hostname: string): boolean {
  const h = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')) return true;
  if (h === '::1' || h === '::' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80:')) return true;
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  return false;
}

export function isAllowedWebhookUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    const localDev = process.env.NODE_ENV !== 'production' && !(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
    if (localDev && u.protocol === 'http:' && (u.hostname === 'localhost' || u.hostname === '127.0.0.1')) return true;
    if (u.protocol !== 'https:') return false;
    return !isPrivateOrUnsafeHost(u.hostname);
  } catch {
    return false;
  }
}

/** X-Hirewise-Signature: sha256=<hex HMAC of the raw body> */
export function webhookSignature(secret: string, body: string): string {
  return 'sha256=' + crypto.createHmac('sha256', secret).update(body).digest('hex');
}

export function appUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3102').replace(/\/$/, '');
}
