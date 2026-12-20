// Regression tests for bugs found while checking the flows end to end (December 2026).
import { describe, expect, it } from 'vitest';
import { decideAttribution } from '@/lib/domain/attribution';
import { isLaterDuplicate, referralTransition } from '@/lib/domain/applications';
import { isJobExpired } from '@/lib/format';
import { sanitizeHtml } from '@/lib/services/jobs';

const NOW = new Date('2026-12-19T07:00:00Z');
const ananya = { id: 'ananya', email: 'ananya@sahyadri.example', active: true };

describe('attribution ignores the application being attributed', () => {
  // Bug: the apply flow inserts the applicant first, then attributes. The new row (no referral_id yet)
  // counted as "already applied directly", so no link-based referral was ever credited.
  const justInserted = { id: 'app-new', email: 'tara@example.com', created_at: NOW.toISOString(), referral_id: null };

  it('credits the referrer when the only matching application is the current one', () => {
    const d = decideAttribution({
      candidateEmail: 'tara@example.com',
      now: NOW,
      referrals: [],
      applicants: [justInserted],
      referrer: ananya,
      currentApplicantId: 'app-new',
    });
    expect(d).toEqual({ kind: 'create', referrerId: 'ananya' });
  });

  it('still refuses credit when there is a genuine earlier direct application', () => {
    const earlier = { id: 'app-old', email: 'tara@example.com', created_at: new Date(NOW.getTime() - 5 * 86_400_000).toISOString(), referral_id: null };
    const d = decideAttribution({
      candidateEmail: 'tara@example.com',
      now: NOW,
      referrals: [],
      applicants: [earlier, justInserted],
      referrer: ananya,
      currentApplicantId: 'app-new',
    });
    expect(d).toEqual({ kind: 'none', reason: 'already_applied' });
  });
});

describe('post-insert duplicate guard', () => {
  // Bug: the race check sorted every application for (job, email), withdrawn ones included, so a
  // candidate who had withdrawn could never apply again: their new application was deleted.
  const withdrawn = { id: 'a1', job_id: 'job', email: 'kabir@example.com', status: 'withdrawn' as const, created_at: '2026-11-01T00:00:00Z' };
  const fresh = { id: 'a2', job_id: 'job', email: 'kabir@example.com', status: 'received' as const, created_at: '2026-12-19T00:00:00Z' };

  it('keeps a new application after a withdrawal', () => {
    expect(isLaterDuplicate([withdrawn, fresh], 'job', 'kabir@example.com', 'a2')).toBe(false);
  });

  it('drops the later of two concurrent active applications', () => {
    const twin = { ...fresh, id: 'a3', created_at: '2026-12-19T00:00:01Z' };
    expect(isLaterDuplicate([fresh, twin], 'job', 'KABIR@example.com ', 'a3')).toBe(true);
    expect(isLaterDuplicate([fresh, twin], 'job', 'kabir@example.com', 'a2')).toBe(false);
  });
});

describe('referral follows the applicant status', () => {
  // Bug: once a referral reached "hired"/"bonus_pending" it was frozen, so an offer that fell
  // through before joining still paid the referrer.
  it('drops a pending bonus when the hire is withdrawn or rejected', () => {
    expect(referralTransition('bonus_pending', 'withdrawn')).toBe('not_selected');
    expect(referralTransition('hired', 'rejected')).toBe('not_selected');
  });
  it('never touches a bonus that was already paid', () => {
    expect(referralTransition('bonus_paid', 'withdrawn')).toBeNull();
    expect(referralTransition('bonus_paid', 'hired')).toBeNull();
  });
  it('works out the bonus once, on the first hire', () => {
    expect(referralTransition('in_process', 'hired')).toBe('hire');
    expect(referralTransition('bonus_pending', 'hired')).toBeNull();
  });
  it('maps review states to in process and skips no-op updates', () => {
    expect(referralTransition('submitted', 'received')).toBe('in_process');
    expect(referralTransition('in_process', 'shortlisted')).toBeNull();
  });
});

describe('closing day stays open', () => {
  // Bug: the apply page compared "2026-12-19" with a full ISO timestamp as strings, so a role whose
  // last day was today showed "no longer accepting applications" while the job page said open.
  it('treats a date-only valid_through as open until the end of that day in IST', () => {
    expect(isJobExpired('2026-12-19', new Date('2026-12-19T12:00:00Z'))).toBe(false);
    expect(isJobExpired('2026-12-19', new Date('2026-12-19T18:31:00Z'))).toBe(true);
  });
});

describe('job description sanitiser', () => {
  it('drops attributes and unknown tags from Atlas HTML', () => {
    expect(sanitizeHtml('<p onclick="x()">Hi <a href="javascript:1">there</a></p><script>alert(1)</script>')).toBe('<p>Hi there</p>');
  });
});
