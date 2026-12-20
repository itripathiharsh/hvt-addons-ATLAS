import { describe, expect, it } from 'vitest';
import { evaluateKnockout, findDuplicate, fromAtlasStage, publicStatus, rateLimit, referralStatusFor, sniffResume } from '@/lib/domain/applications';

describe('duplicate application detection', () => {
  const existing = [
    { job_id: 'backend', email: 'priya.nair@example.com', status: 'in_review' as const },
    { job_id: 'design', email: 'sneha@example.com', status: 'received' as const },
    { job_id: 'android', email: 'kabir@example.com', status: 'withdrawn' as const },
  ];

  it('flags the same email for the same job', () => {
    expect(findDuplicate(existing, 'backend', 'priya.nair@example.com')).not.toBeNull();
  });

  it('ignores case and surrounding spaces', () => {
    expect(findDuplicate(existing, 'backend', '  Priya.Nair@EXAMPLE.com ')).not.toBeNull();
  });

  it('allows the same person to apply for a different job', () => {
    expect(findDuplicate(existing, 'design', 'priya.nair@example.com')).toBeNull();
  });

  it('allows a new application after a withdrawal', () => {
    expect(findDuplicate(existing, 'android', 'kabir@example.com')).toBeNull();
  });
});

describe('resume checks by content', () => {
  const pdf = new Uint8Array(Buffer.from('%PDF-1.4\n...'));
  const docx = new Uint8Array(Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('....word/document.xml....')]));

  it('accepts a real PDF and DOCX', () => {
    expect(sniffResume(pdf, 'cv.pdf')).toMatchObject({ ok: true, ext: 'pdf' });
    expect(sniffResume(docx, 'cv.docx')).toMatchObject({ ok: true, ext: 'docx' });
  });

  it('rejects a renamed file', () => {
    expect(sniffResume(new Uint8Array(Buffer.from('MZ\x90\x00 not a pdf')), 'cv.pdf')).toEqual({ ok: false, error: 'bad_type' });
    expect(sniffResume(pdf, 'cv.exe')).toEqual({ ok: false, error: 'bad_type' });
  });

  it('rejects empty and oversized files', () => {
    expect(sniffResume(new Uint8Array(), 'cv.pdf')).toEqual({ ok: false, error: 'missing' });
    expect(sniffResume(new Uint8Array(5 * 1024 * 1024 + 1), 'cv.pdf')).toEqual({ ok: false, error: 'too_large' });
  });
});

describe('knockouts, rate limits and status mapping', () => {
  it('flags notice periods over the limit', () => {
    expect(evaluateKnockout({ op: 'gt', value: 90, flag: 'Notice > 90 days' }, '120')).toBe(true);
    expect(evaluateKnockout({ op: 'gt', value: 90, flag: '' }, '60')).toBe(false);
    expect(evaluateKnockout({ op: 'eq', value: 'no', flag: '' }, 'No')).toBe(true);
  });

  it('limits applications per IP within the window', () => {
    const store = new Map<string, number[]>();
    const opts = { limit: 2, windowMs: 1000, store };
    expect(rateLimit('ip', { ...opts, now: 0 }).ok).toBe(true);
    expect(rateLimit('ip', { ...opts, now: 10 }).ok).toBe(true);
    expect(rateLimit('ip', { ...opts, now: 20 }).ok).toBe(false);
    expect(rateLimit('ip', { ...opts, now: 1500 }).ok).toBe(true);
  });

  it('maps Atlas stages and hides rejection detail from referrers and candidates', () => {
    expect(fromAtlasStage('technical')).toBe('shortlisted');
    expect(fromAtlasStage('Hired')).toBe('hired');
    expect(fromAtlasStage('banana')).toBeNull();
    expect(referralStatusFor('rejected')).toBe('not_selected');
    expect(publicStatus('rejected')).toBe('Closed');
  });
});
