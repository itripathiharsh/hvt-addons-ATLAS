import { describe, expect, it } from "vitest";
import { enps, favourable, scaleScore } from "@/lib/scoring";

describe("eNPS maths", () => {
  it("is % promoters (9–10) minus % detractors (0–6)", () => {
    // 5 promoters, 3 passives, 2 detractors out of 10 → 50% − 20% = +30
    expect(enps([10, 9, 9, 10, 9, 8, 7, 8, 6, 0])).toMatchObject({ score: 30, promoters: 5, passives: 3, detractors: 2, n: 10 });
  });

  it("treats 7 and 8 as passive and 6 as detractor", () => {
    expect(enps([7, 8])?.score).toBe(0);
    expect(enps([6])?.score).toBe(-100);
    expect(enps([9])?.score).toBe(100);
  });

  it("ranges from -100 to +100", () => {
    expect(enps([0, 1, 2, 3, 4, 5, 6])?.score).toBe(-100);
    expect(enps([9, 10, 10])?.score).toBe(100);
  });

  it("ignores skipped and out-of-range answers", () => {
    expect(enps([null, undefined, 10, 11, -1, 2])).toMatchObject({ score: 0, n: 2 });
    expect(enps([])).toBeNull();
    expect(enps([null])).toBeNull();
  });

  it("rounds to a whole number and never returns -0", () => {
    // 1 promoter, 1 detractor, 1 passive → 0
    expect(Object.is(enps([10, 0, 7])?.score, -0)).toBe(false);
    // 2 promoters, 1 detractor of 3 → 33.33 → 33
    expect(enps([10, 9, 3])?.score).toBe(33);
    // 1 promoter, 2 detractors of 3 → -33.33 → -33
    expect(enps([10, 3, 3])?.score).toBe(-33);
  });
});

describe("theme scores", () => {
  it("maps 1–5 to 0–100", () => {
    expect(scaleScore([1])).toBe(0);
    expect(scaleScore([3])).toBe(50);
    expect(scaleScore([5])).toBe(100);
    expect(scaleScore([4, 5])).toBe(88); // mean 4.5 → 87.5 → 88
    expect(scaleScore([])).toBeNull();
  });

  it("% favourable counts 4s and 5s", () => {
    expect(favourable([1, 2, 4, 5])).toBe(50);
  });
});
