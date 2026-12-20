// First-touch referral cookie, set by middleware when someone opens /c/<org>/r/<code>.
// Edge-safe (no Node APIs). The 90-day credit window itself is enforced server-side.
export function refCookieName(orgSlug: string): string {
  return `hw_ref_${orgSlug.replace(/[^a-z0-9-]/gi, '')}`;
}
export const REF_COOKIE_MAX_AGE = 60 * 60 * 24 * 90;
