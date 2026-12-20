import { describe, expect, it } from 'vitest';
import {
  computeDueDate, monthlyPeriod, quarterlyPeriod, halfYearlyPeriod, annualPeriod, periodsForFY, periodFromLabel,
  type DueRule,
} from '../src/lib/engine/rules';
import { STARTER_RULES } from '../src/lib/engine/starter-pack';

const rule = (due_rule: DueRule) => ({ due_rule });
const tdsDeposit = rule({ type: 'day_of_next_month', day: 7, exceptions: [{ period_month: 3, date: '04-30' }] });
const tdsReturn = rule({ type: 'quarter_end_offset', quarters: { Q1: '07-31', Q2: '10-31', Q3: '01-31', Q4: '05-31' } });

describe('day_of_next_month', () => {
  const pf = rule({ type: 'day_of_next_month', day: 15 });

  it('puts November’s PF on 15 December', () => {
    expect(computeDueDate(pf, monthlyPeriod(2026, 11))).toBe('2026-12-15');
  });

  it('rolls December into January of the next calendar year', () => {
    expect(computeDueDate(pf, monthlyPeriod(2026, 12))).toBe('2027-01-15');
    expect(computeDueDate(tdsDeposit, monthlyPeriod(2026, 12))).toBe('2027-01-07');
  });

  it('crosses the financial-year boundary (March → April)', () => {
    expect(computeDueDate(pf, monthlyPeriod(2027, 3))).toBe('2027-04-15');
  });

  describe('month ends', () => {
    const lastDay = rule({ type: 'day_of_next_month', day: 31 });
    const last = rule({ type: 'day_of_next_month', day: 'last' });

    it('clamps day 31 to 30 in 30-day months', () => {
      expect(computeDueDate(lastDay, monthlyPeriod(2026, 3))).toBe('2026-04-30');
      expect(computeDueDate(lastDay, monthlyPeriod(2026, 5))).toBe('2026-06-30');
      expect(computeDueDate(lastDay, monthlyPeriod(2026, 8))).toBe('2026-09-30');
      expect(computeDueDate(lastDay, monthlyPeriod(2026, 10))).toBe('2026-11-30');
    });

    it('keeps day 31 in 31-day months', () => {
      expect(computeDueDate(lastDay, monthlyPeriod(2026, 11))).toBe('2026-12-31');
      expect(computeDueDate(lastDay, monthlyPeriod(2026, 12))).toBe('2027-01-31');
      expect(computeDueDate(lastDay, monthlyPeriod(2026, 6))).toBe('2026-07-31');
    });

    it("'last' means the next month's final day", () => {
      expect(computeDueDate(last, monthlyPeriod(2026, 1))).toBe('2026-02-28');
      expect(computeDueDate(last, monthlyPeriod(2026, 3))).toBe('2026-04-30');
      expect(computeDueDate(last, monthlyPeriod(2026, 11))).toBe('2026-12-31');
    });

    it('clamps days 29 and 30 in February', () => {
      expect(computeDueDate(rule({ type: 'day_of_next_month', day: 30 }), monthlyPeriod(2027, 1))).toBe('2027-02-28');
      expect(computeDueDate(rule({ type: 'day_of_next_month', day: 29 }), monthlyPeriod(2027, 1))).toBe('2027-02-28');
    });

    it('does not shift a normal day in February', () => {
      expect(computeDueDate(pf, monthlyPeriod(2027, 1))).toBe('2027-02-15');
    });
  });

  describe('leap years', () => {
    const last = rule({ type: 'day_of_next_month', day: 31 });
    it('gives 29 Feb in a leap year (2028)', () => {
      expect(computeDueDate(last, monthlyPeriod(2028, 1))).toBe('2028-02-29');
      expect(computeDueDate(rule({ type: 'day_of_next_month', day: 29 }), monthlyPeriod(2028, 1))).toBe('2028-02-29');
    });
    it('gives 28 Feb in a common year (2027)', () => {
      expect(computeDueDate(last, monthlyPeriod(2027, 1))).toBe('2027-02-28');
    });
    it('treats century years correctly (2100 is not leap, 2000 is)', () => {
      expect(computeDueDate(last, monthlyPeriod(2100, 1))).toBe('2100-02-28');
      expect(computeDueDate(last, monthlyPeriod(2000, 1))).toBe('2000-02-29');
    });
    it('periods ending in a leap February end on the 29th', () => {
      expect(monthlyPeriod(2028, 2).end).toBe('2028-02-29');
      expect(computeDueDate(pf, monthlyPeriod(2028, 2))).toBe('2028-03-15');
    });
    it('clamps a fixed 02-29 to 28 Feb in common years', () => {
      const r = rule({ type: 'fixed_annual', date: '02-29', anchor: 'period_start' });
      expect(computeDueDate(r, annualPeriod(2026))).toBe('2027-02-28');
      expect(computeDueDate(r, annualPeriod(2027))).toBe('2028-02-29');
    });
  });

  describe('the March exception for TDS deposit', () => {
    it('makes March’s TDS due on 30 April, not 7 April', () => {
      expect(computeDueDate(tdsDeposit, monthlyPeriod(2027, 3))).toBe('2027-04-30');
      expect(computeDueDate(tdsDeposit, monthlyPeriod(2026, 3))).toBe('2026-04-30');
    });
    it('leaves every other month on the 7th', () => {
      const fy = periodsForFY('monthly', 2026);
      const dates = fy.map((p) => computeDueDate(tdsDeposit, p));
      expect(dates).toEqual([
        '2026-05-07', '2026-06-07', '2026-07-07', '2026-08-07', '2026-09-07', '2026-10-07',
        '2026-11-07', '2026-12-07', '2027-01-07', '2027-02-07', '2027-03-07', '2027-04-30',
      ]);
    });
    it('applies only to the matching period month (February stays on 7 March)', () => {
      expect(computeDueDate(tdsDeposit, monthlyPeriod(2027, 2))).toBe('2027-03-07');
    });
  });
});

describe('quarter_end_offset', () => {
  it('maps each FY quarter of 24Q/26Q to its due date', () => {
    expect(computeDueDate(tdsReturn, quarterlyPeriod(2026, 1))).toBe('2026-07-31');
    expect(computeDueDate(tdsReturn, quarterlyPeriod(2026, 2))).toBe('2026-10-31');
  });

  it('crosses the calendar year for Q3 (Oct–Dec → 31 Jan next year)', () => {
    expect(computeDueDate(tdsReturn, quarterlyPeriod(2026, 3))).toBe('2027-01-31');
  });

  it('puts Q4 (Jan–Mar) in May of the same calendar year', () => {
    expect(quarterlyPeriod(2026, 4).start).toBe('2027-01-01');
    expect(quarterlyPeriod(2026, 4).end).toBe('2027-03-31');
    expect(computeDueDate(tdsReturn, quarterlyPeriod(2026, 4))).toBe('2027-05-31');
  });

  it('anchors on the period start for in-quarter instalments (advance tax)', () => {
    const adv = rule({ type: 'quarter_end_offset', anchor: 'period_start', quarters: { Q1: '06-15', Q2: '09-15', Q3: '12-15', Q4: '03-15' } });
    expect(periodsForFY('quarterly', 2026).map((p) => computeDueDate(adv, p))).toEqual([
      '2026-06-15', '2026-09-15', '2026-12-15', '2027-03-15',
    ]);
  });

  it('rejects non-quarterly periods', () => {
    expect(() => computeDueDate(tdsReturn, monthlyPeriod(2026, 4))).toThrow();
  });
});

describe('fixed_annual', () => {
  it('puts Form 16 for FY2026-27 on 15 June 2027 (after the FY ends)', () => {
    expect(computeDueDate(rule({ type: 'fixed_annual', date: '06-15' }), annualPeriod(2026))).toBe('2027-06-15');
  });
  it('with period_start anchor lands inside the FY', () => {
    expect(computeDueDate(rule({ type: 'fixed_annual', date: '01-15', anchor: 'period_start' }), annualPeriod(2026))).toBe('2027-01-15');
    expect(computeDueDate(rule({ type: 'fixed_annual', date: '04-01', anchor: 'period_start' }), annualPeriod(2026))).toBe('2026-04-01');
  });
});

describe('half_yearly', () => {
  const lwf = rule({ type: 'half_yearly', dates: ['07-15', '01-15'] });
  it('H1 (Apr–Sep) → 15 Jul, H2 (Oct–Mar) → 15 Jan next year', () => {
    expect(computeDueDate(lwf, halfYearlyPeriod(2026, 1))).toBe('2026-07-15');
    expect(computeDueDate(lwf, halfYearlyPeriod(2026, 2))).toBe('2027-01-15');
  });
  it('with period_end anchor lands after the half closes', () => {
    const r = rule({ type: 'half_yearly', dates: ['10-31', '04-30'], anchor: 'period_end' });
    expect(computeDueDate(r, halfYearlyPeriod(2026, 1))).toBe('2026-10-31');
    expect(computeDueDate(r, halfYearlyPeriod(2026, 2))).toBe('2027-04-30');
  });
});

describe('event rules', () => {
  it('have no calendar due date', () => {
    expect(computeDueDate(rule({ type: 'event' }), annualPeriod(2026))).toBeNull();
    expect(periodsForFY('event', 2026)).toEqual([]);
  });
});

describe('periods', () => {
  it('builds a 12-month FY from April to March', () => {
    const p = periodsForFY('monthly', 2026);
    expect(p[0].label).toBe('2026-04');
    expect(p[11].label).toBe('2027-03');
    expect(p.every((x) => x.fyStartYear === 2026)).toBe(true);
  });
  it('round-trips labels', () => {
    for (const label of ['2026-11', '2026-Q3', '2026-H2', 'FY2026-27']) {
      expect(periodFromLabel(label).label).toBe(label);
    }
    expect(() => periodFromLabel('nonsense')).toThrow();
  });
  it('labels FY2099-00 correctly at the century', () => {
    expect(annualPeriod(2099).label).toBe('FY2099-00');
  });
});

describe('starter pack sanity', () => {
  it('every non-event rule produces a date for every period of FY2026-27', () => {
    for (const r of STARTER_RULES) {
      for (const p of periodsForFY(r.frequency, 2026)) {
        const d = computeDueDate(r, p);
        expect(d, `${r.key} ${p.label}`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(d! > p.start, `${r.key} ${p.label} due after period start`).toBe(true);
      }
    }
  });
  it('no starter rule claims to be verified', () => {
    expect(STARTER_RULES.every((r) => r.verified_on === null)).toBe(true);
  });
});
