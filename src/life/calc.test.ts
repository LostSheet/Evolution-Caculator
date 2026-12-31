import { describe, expect, it } from 'vitest';
import { evaluate, feeOf, goldOf, LIFE_DEFAULT, type LifeInput } from './calc';

// SPEC-life.md 5장의 검산값 — 크리스탈 100개 10,050골드, 결정 100개 643골드, 기운 10,000에 결정 1,750개.
const SAMPLE: LifeInput = { crystalGold: 10050, crystalPrice: 643, energy: 10000, crystals: 1750 };

describe('수수료', () => {
  it('5%를 올림한다', () => {
    expect(feeOf(586)).toBe(30);
    expect(feeOf(600)).toBe(30);
    expect(feeOf(601)).toBe(31);
    expect(feeOf(643)).toBe(33);
  });

  it('적어도 1골드다', () => {
    expect(feeOf(1)).toBe(1);
    expect(feeOf(0)).toBe(0);
  });
});

describe('크리스탈 값', () => {
  it('100개 값에서 비례로 구한다', () => {
    expect(goldOf(100, 10050)).toBe(10050);
    expect(goldOf(230, 10050)).toBeCloseTo(23115, 6);
  });
});

describe('한 묶음', () => {
  const result = evaluate(SAMPLE);

  it('기운 30,000으로 얻는 결정과 판 골드', () => {
    expect(result.net).toBeCloseTo(6.1, 9);
    expect(result.bundleCrystals).toBeCloseTo(5250, 6);
    expect(result.earn).toBeCloseTo(32025, 6);
  });

  it('기운이 있을 때 — 안 삼', () => {
    const [row] = result.rows;
    expect(row).toMatchObject({ potion: false, leap: false, crystal: 0, cost: 0, time: 1 });
    expect(row.left).toBeCloseTo(32025, 6);
    expect(row.pace).toBeCloseTo(1, 9);
  });

  it('기운이 있을 때 — 정수 10개', () => {
    const row = result.rows[1];
    expect(row).toMatchObject({ potion: false, leap: true, crystal: 100, time: 0.5 });
    expect(row.cost).toBeCloseTo(10050, 6);
    expect(row.left).toBeCloseTo(21975, 6);
    expect(row.pace).toBeCloseTo(1.37237, 4);
  });

  it('기운이 없을 때 — 물약 10개', () => {
    const row = result.rows[2];
    expect(row).toMatchObject({ potion: true, leap: false, crystal: 230, time: 1 });
    expect(row.cost).toBeCloseTo(23115, 6);
    expect(row.left).toBeCloseTo(8910, 6);
    expect(row.pace).toBeCloseTo(1, 9);
  });

  it('기운이 없을 때 — 물약 + 정수 10개씩', () => {
    const row = result.rows[3];
    expect(row).toMatchObject({ potion: true, leap: true, crystal: 330, time: 0.5, pace: 'loss' });
    expect(row.cost).toBeCloseTo(33165, 6);
    expect(row.left).toBeCloseTo(-1140, 6);
  });
});

describe('같은 시간에 버는 골드', () => {
  it('물약 + 정수는 물약만 샀을 때와 견준다', () => {
    // 기운 10,000에 결정 3,000개 — 판 골드 54,900, 물약만 31,785, 물약 + 정수 21,735.
    const { rows } = evaluate({ ...SAMPLE, crystals: 3000 });
    expect(rows[2].left).toBeCloseTo(31785, 6);
    expect(rows[3].left).toBeCloseTo(21735, 6);
    expect(rows[3].pace).toBeCloseTo((21735 * 2) / 31785, 9);
  });

  it('남는 골드가 음수면 손해다 — 물약만 사도 음수면 둘 다', () => {
    const { rows } = evaluate({ ...SAMPLE, crystals: 1000 });
    expect(rows[2].left).toBeLessThan(0);
    expect(rows[2].pace).toBe('loss');
    expect(rows[3].pace).toBe('loss');
  });

  it('결정이 하나도 안 나오면 산 만큼 손해다', () => {
    const { rows } = evaluate({ ...SAMPLE, crystals: 0 });
    expect(rows[1].left).toBeCloseTo(-10050, 6);
    expect(rows[1].pace).toBe('loss');
  });
});

describe('이득이 되는 선', () => {
  it('입력한 기운 몫으로 낸다', () => {
    const { even } = evaluate(SAMPLE);
    expect(even.leap).toBeCloseTo(1098.36, 2);
    expect(even.potion).toBeCloseTo(1263.11, 2);
    expect(even.both).toBeCloseTo(1812.3, 2);
  });

  it('기준 기운을 바꿔도 같은 비율이다', () => {
    const { even } = evaluate({ ...SAMPLE, energy: 3000, crystals: 525 });
    expect(even.leap).toBeCloseTo(329.51, 2);
    expect(even.potion).toBeCloseTo(378.93, 2);
    expect(even.both).toBeCloseTo(543.69, 2);
  });

  it('선만큼 넣으면 정말 본전이다', () => {
    const { even } = evaluate(SAMPLE);
    expect(evaluate({ ...SAMPLE, crystals: even.leap! }).rows[1].pace).toBeCloseTo(1, 9);
    expect(evaluate({ ...SAMPLE, crystals: even.potion! }).rows[2].left).toBeCloseTo(0, 6);
    expect(evaluate({ ...SAMPLE, crystals: even.both! }).rows[3].left).toBeCloseTo(0, 6);
  });
});

describe('빈 값', () => {
  it('결정 값이 0이면 견줄 것도 선도 없다', () => {
    const result = evaluate({ ...SAMPLE, crystalPrice: 0 });
    expect(result.earn).toBe(0);
    expect(result.rows.every((row) => row.pace == null)).toBe(true);
    expect(result.even).toEqual({ leap: null, potion: null, both: null });
  });

  it('기준 기운이 0이면 얻는 것이 없다', () => {
    const result = evaluate({ ...SAMPLE, energy: 0 });
    expect(result.bundleCrystals).toBe(0);
    expect(result.rows.every((row) => row.pace == null)).toBe(true);
    expect(result.even).toEqual({ leap: null, potion: null, both: null });
  });

  it('처음 값으로도 계산이 선다', () => {
    const result = evaluate(LIFE_DEFAULT);
    expect(result.earn).toBeGreaterThan(0);
    expect(result.rows).toHaveLength(4);
  });
});
