import { describe, expect, it } from 'vitest';
import { kneePoints, tradeFrom, tradeRatio, type Pair } from './trade';

/** 한 방이 step마다 lost만큼 줄고 DPS가 gained만큼 느는 점들을 잇는다. */
function walk(steps: readonly [lost: number, gained: number][]): Pair[] {
  const out: Pair[] = [{ hit: 1, dps: 1 }];
  for (const [lost, gained] of steps) {
    const last = out[out.length - 1];
    out.push({ hit: last.hit * (1 - lost), dps: last.dps * (1 + gained) });
  }
  return out;
}

describe('쿨딜비', () => {
  it('DPS 1%에 한 방 2%면 2 — 어느 쪽을 먼저 넘겨도 같다', () => {
    const a = { hit: 1, dps: 1 };
    const b = { hit: 0.98, dps: 1.01 };
    expect(tradeRatio(a, b)).toBeCloseTo(2, 9);
    expect(tradeRatio(b, a)).toBeCloseTo(2, 9);
  });

  it('주고받는 것이 없으면 null', () => {
    expect(tradeRatio({ hit: 1, dps: 1 }, { hit: 0.9, dps: 0.9 })).toBeNull();
    expect(tradeRatio({ hit: 1, dps: 1 }, { hit: 0.9, dps: 1 })).toBeNull();
    expect(tradeRatio({ hit: 1, dps: 1 }, { hit: 1, dps: 1 })).toBeNull();
  });
});

describe('기준에서 본 쿨딜비', () => {
  const top = { hit: 1, dps: 1 };
  const low = { hit: 0.98, dps: 1.01 };

  it('보이는 두 값을 그대로 나눈다', () => {
    // 기준이 한 방이 높은 쪽: 한 방 −2% · DPS +1% → 2. tradeRatio와 같다.
    expect(tradeFrom(top, low)).toBeCloseTo(2, 9);
    expect(tradeFrom(top, low)).toBeCloseTo(tradeRatio(top, low)!, 9);
    // 기준이 DPS가 높은 쪽: 한 방 +2.04% · DPS −0.99% → 2.06. 분모가 달라 조금 다르다.
    expect(tradeFrom(low, top)).toBeCloseTo((1 / 0.98 - 1) / (1 - 1 / 1.01), 9);
  });

  it('주고받는 것이 없으면 null', () => {
    expect(tradeFrom(top, { hit: 0.9, dps: 0.9 })).toBeNull();
    expect(tradeFrom(top, { hit: 0.9, dps: 1 })).toBeNull();
    expect(tradeFrom(top, top)).toBeNull();
  });
});

describe('꺾이는 점', () => {
  it('점이 없거나 하나면 그대로', () => {
    expect(kneePoints([])).toEqual([]);
    expect(kneePoints([{ hit: 1, dps: 1 }])).toEqual([0]);
  });

  it('쿨딜비가 한결같으면 양 끝만 남는다', () => {
    const points = walk(Array.from({ length: 10 }, () => [0.02, 0.01] as [number, number]));
    expect(kneePoints(points)).toEqual([0, 10]);
  });

  it('싸다가 비싸지는 곳에서 꺾인다', () => {
    // 넷째 점까지는 1 : 1, 그 뒤로는 1 : 4.
    const points = walk([[0.01, 0.01], [0.01, 0.01], [0.01, 0.01], [0.02, 0.005], [0.02, 0.005], [0.02, 0.005]]);
    const knees = kneePoints(points);
    expect(knees).toEqual([0, 3, 6]);
    expect(tradeRatio(points[0], points[3])).toBeCloseTo(0.98, 1);
    expect(tradeRatio(points[3], points[6])).toBeCloseTo(3.9, 1);
  });

  it('안쪽으로 처진 구간의 점은 꼭짓점이 아니다', () => {
    // 비싸다가 싸지면(뒤로 갈수록 유리하면) 중간 점은 양 끝을 잇는 선보다 아래다.
    const points = walk([[0.02, 0.005], [0.02, 0.005], [0.01, 0.01], [0.01, 0.01]]);
    expect(kneePoints(points)).toEqual([0, 4]);
  });

  it('1할 안쪽의 차이는 꺾인 것으로 치지 않는다', () => {
    const slight = walk([[0.02, 0.0100], [0.02, 0.0100], [0.02, 0.0095], [0.02, 0.0095]]);
    expect(kneePoints(slight)).toEqual([0, 4]);
    const clear = walk([[0.02, 0.0100], [0.02, 0.0100], [0.02, 0.0070], [0.02, 0.0070]]);
    expect(kneePoints(clear)).toEqual([0, 2, 4]);
  });
});
