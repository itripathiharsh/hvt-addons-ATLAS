/** Proof files are private. Links are HMAC-signed and expire after 10 minutes. */
import 'server-only';
import { sign, verifySig } from './auth';

export const LINK_TTL_SECONDS = 600;

export function signedFileUrl(fileId: string, now = Date.now()): string {
  const exp = Math.floor(now / 1000) + LINK_TTL_SECONDS;
  return `/api/files/${fileId}?exp=${exp}&sig=${sign(`file:${fileId}:${exp}`)}`;
}

export function checkFileSig(fileId: string, exp: string | null, sig: string | null, now = Date.now()): boolean {
  if (!exp || !sig || !/^\d+$/.test(exp)) return false;
  if (Number(exp) < Math.floor(now / 1000)) return false;
  return verifySig(`file:${fileId}:${exp}`, sig);
}
