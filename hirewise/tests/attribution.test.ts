import { describe, expect, it } from 'vitest';
import { activeReferralFor, creditedUntil, decideAttribution, isWithinWindow } from '@/lib/domain/attribution';
import type { Referral } from '@/lib/types';

const NOW = new Date('2026-12-16T10:00:00Z');
const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000);

function ref(p: Partial<Referral> & { daysAgo: number }): Referral {
  const created = daysAgo(p.daysAgo);
  return {
    id: p.id ?? `ref-${p.daysAgo}-${p.referrer_id ?? 'x'}`,
    org_id: 'org',
    job_id: null,
    referrer_id: p.referrer_id ?? 'ananya',
    link_id: null,
    candidate_email: p.candidate_email ?? 'arjun@example.com',
    candidate_name: 'Arjun',
    applicant_id: null,
    note: null,
    resume_path: null,
    status: p.status ?? 'submitted',
    credited_until: p.credited_until ?? creditedUntil(created),
    bonus_amount: null,
    hired_on: null,
    bonus_payable_on: null,
    bonus_due_notified_at: null,
    paid_on: null,
    created_at: created.toISOString(),
    updated_at: created.toISOString(),
  };
}

const ananya = { id: 'ananya', email: 'ananya@sahyadri.example', active: true };
const rohan = { id: 'rohan', email: 'rohan@sahyadri.example', active: true };

describe('credit window', () => {
  it('runs 90 days from the referral', () => {
    expect(creditedUntil(new Date('2026-12-16T10:00:00Z'))).toBe('2027-03-16');
  });

  it('includes the last day and excludes the day after', () => {
    const r = ref({ daysAgo: 0, credited_until: '2026-12-16' });
    expect(isWithinWindow(r, NOW)).toBe(true);
    expect(isWithinWindow(r, new Date('2026-12-17T00:00:01Z'))).toBe(false);
  });
});

describe('first touch within 90 days', () => {
  it('credits the earliest active referral, not a later one', () => {
    const first = ref({ daysAgo: 30, referrer_id: 'ananya', id: 'first' });
    const second = ref({ daysAgo: 5, referrer_id: 'rohan', id: 'second' });
    const d = decideAttribution({ candidateEmail: 'arjun@example.com', now: NOW, referrals: [second, first], applicants: [], referrer: rohan });
    expect(d).toEqual({ kind: 'existing', referral: first });
  });

  it('matches the email case-insensitively and ignores spaces', () => {
    const first = ref({ daysAgo: 10, candidate_email: 'Arjun@Example.com' });
    expect(activeReferralFor('  arjun@example.COM ', [first], NOW)?.id).toBe(first.id);
  });

  it('lets a new referrer take credit once the earlier window has passed', () => {
    const old = ref({ daysAgo: 120, referrer_id: 'ananya' });
    const d = decideAttribution({ candidateEmail: 'arjun@example.com', now: NOW, referrals: [old], applicants: [], referrer: rohan });
    expect(d).toEqual({ kind: 'create', referrerId: 'rohan' });
  });

  it('treats day 90 as still inside the window', () => {
    const r = ref({ daysAgo: 90 });
    expect(activeReferralFor('arjun@example.com', [r], NOW)).not.toBeNull();
    expect(activeReferralFor('arjun@example.com', [ref({ daysAgo: 91 })], NOW)).toBeNull();
  });

  it('ignores expired referrals', () => {
    const r = ref({ daysAgo: 10, status: 'expired' });
    const d = decideAttribution({ candidateEmail: 'arjun@example.com', now: NOW, referrals: [r], applicants: [], referrer: rohan });
    expect(d.kind).toBe('create');
  });

  it('keeps credit with the first referrer even after a rejection, inside the window', () => {
    const r = ref({ daysAgo: 20, status: 'not_selected', referrer_id: 'ananya' });
    const d = decideAttribution({ candidateEmail: 'arjun@example.com', now: NOW, referrals: [r], applicants: [], referrer: rohan });
    expect(d.kind).toBe('existing');
  });

  it('does not credit anyone for a direct application with no link', () => {
    const d = decideAttribution({ candidateEmail: 'arjun@example.com', now: NOW, referrals: [], applicants: [], referrer: null });
    expect(d).toEqual({ kind: 'none', reason: 'no_referrer' });
  });

  it('blocks self-referrals', () => {
    const d = decideAttribution({ candidateEmail: 'ANANYA@sahyadri.example', now: NOW, referrals: [], applicants: [], referrer: ananya });
    expect(d).toEqual({ kind: 'none', reason: 'self_referral' });
  });

  it('gives no credit to deactivated employees', () => {
    const d = decideAttribution({ candidateEmail: 'arjun@example.com', now: NOW, referrals: [], applicants: [], referrer: { ...ananya, active: false } });
    expect(d).toEqual({ kind: 'none', reason: 'inactive_referrer' });
  });

  it('does not credit a referral that comes after the candidate already applied directly', () => {
    const d = decideAttribution({
      candidateEmail: 'arjun@example.com',
      now: NOW,
      referrals: [],
      applicants: [{ email: 'arjun@example.com', created_at: daysAgo(3).toISOString(), referral_id: null }],
      referrer: ananya,
    });
    expect(d).toEqual({ kind: 'none', reason: 'already_applied' });
  });

  it('allows a referral when the direct application is older than the window', () => {
    const d = decideAttribution({
      candidateEmail: 'arjun@example.com',
      now: NOW,
      referrals: [],
      applicants: [{ email: 'arjun@example.com', created_at: daysAgo(200).toISOString(), referral_id: null }],
      referrer: ananya,
    });
    expect(d).toEqual({ kind: 'create', referrerId: 'ananya' });
  });
});
