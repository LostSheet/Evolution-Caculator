import { describe, expect, it } from 'vitest';
import { evaluate, feeOf, goldOf, LIFE_DEFAULT, type LifeInput } from './calc';

// SPEC-life.md 5장의 검산값 — 크리스탈 100개 10,050골드, 결정 100개 586골드, 기운 10,000에 결정 1,700개.
const SAMPLE: LifeInput = { crystalGold: 10050, crystalPrice: 586, energy: 10000, crystals: 1700 };

describe('수수료', () => {
  it('5%를 올림한다', () => {
    expect(feeOf(586)).toBe(30);
    expect(feeOf(600)).toBe(30);
    expect(feeOf(601)).toBe(31);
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

  it('기운 30,000으로 얻는 결정과 판 돈', () => {
    expect(result.net).toBeCloseTo(5.56, 9);
    expect(result.bundleCrystals).toBeCloseTo(5100, 6);
    expect(result.earn).toBeCloseTo(28356, 6);
  });

  it('가진 기운 — 정수 없이', () => {
    const [row] = result.rows;
    expect(row).toMatchObject({ potion: false, leap: false, crystal: 0, cost: 0, time: 1 });
    expect(row.left).toBeCloseTo(28356, 6);
    expect(row.rate).toBeCloseTo(1, 9);
  });

  it('가진 기운 — 정수 10개', () => {
    const row = result.rows[1];
    expect(row).toMatchObject({ potion: false, leap: true, crystal: 100, time: 0.5 });
    expect(row.cost).toBeCloseTo(10050, 6);
    expect(row.left).toBeCloseTo(18306, 6);
    expect(row.rate).toBeCloseTo(1.29115, 4);
  });

  it('물약 10개 구매 — 정수 없이', () => {
    const row = result.rows[2];
    expect(row).toMatchObject({ potion: true, leap: false, crystal: 230, time: 1 });
    expect(row.cost).toBeCloseTo(23115, 6);
    expect(row.left).toBeCloseTo(5241, 6);
    expect(row.rate).toBeCloseTo(0.1848, 4);
  });

  it('물약 10개 구매 — 정수 10개', () => {
    const row = result.rows[3];
    expect(row).toMatchObject({ potion: true, leap: true, crystal: 330, time: 0.5 });
    expect(row.cost).toBeCloseTo(33165, 6);
    expect(row.left).toBeCloseTo(-4809, 6);
    expect(row.rate).toBeLessThan(0);
  });
});

describe('본전 획득량', () => {
  it('입력한 기운 몫으로 낸다', () => {
    const { even } = evaluate(SAMPLE);
    expect(even.leap).toBeCloseTo(1205.036, 2);
    expect(even.potion).toBeCloseTo(1385.79, 2);
  });

  it('기준 기운을 바꿔도 같은 비율이다', () => {
    const { even } = evaluate({ ...SAMPLE, energy: 3000, crystals: 510 });
    expect(even.leap).toBeCloseTo(361.51, 2);
    expect(even.potion).toBeCloseTo(415.74, 2);
  });

  it('본전 획득량을 넣으면 정말 본전이다', () => {
    const { even } = evaluate(SAMPLE);
    const atLeap = evaluate({ ...SAMPLE, crystals: even.leap! });
    expect(atLeap.rows[1].rate).toBeCloseTo(1, 9);
    const atPotion = evaluate({ ...SAMPLE, crystals: even.potion! });
    expect(atPotion.rows[2].left).toBeCloseTo(0, 6);
  });
});

describe('빈 값', () => {
  it('결정 값이 0이면 시간당 수익도 본전도 없다', () => {
    const result = evaluate({ ...SAMPLE, crystalPrice: 0 });
    expect(result.earn).toBe(0);
    expect(result.rows.every((row) => row.rate == null)).toBe(true);
    expect(result.even).toEqual({ leap: null, potion: null });
  });

  it('기준 기운이 0이면 얻는 것이 없다', () => {
    const result = evaluate({ ...SAMPLE, energy: 0 });
    expect(result.bundleCrystals).toBe(0);
    expect(result.even).toEqual({ leap: null, potion: null });
  });

  it('처음 값으로도 계산이 선다', () => {
    const result = evaluate(LIFE_DEFAULT);
    expect(result.earn).toBeGreaterThan(0);
    expect(result.rows).toHaveLength(4);
  });
});
