import { describe, expect, it } from 'vitest';
import { evaluate } from './calc';
import { FIVE, critLink, fixed, pick, preset, specLink, speedRows } from './fixtures';
import type { Metrics } from './types';

function close(actual: Metrics, expected: Partial<Metrics>) {
  for (const [key, value] of Object.entries(expected)) {
    const digits = key === 'critRate' || key === 'critDamage' || key === 'atk' || key === 'move' ? 4 : 6;
    expect(actual[key as keyof Metrics], key).toBeCloseTo(value as number, digits);
  }
}

describe('후보 하나의 평가 (SPEC 9장)', () => {
  it('V1 — 고정 줄만', () => {
    const p = preset({ rows: [fixed('critRate', 9), fixed('bothSpeed', 14)] });
    const m = evaluate(p, { points: { crit: 16, spec: 0, swift: 8, prow: 8 }, pet: 'crit', picks: FIVE.map((id) => pick(id)) });
    close(m, {
      critRate: 94.7123, critDamage: 252, atk: 19.0489, move: 29.0489,
      critFactor: 2.439626, dealt: 2.010685, attack: 1.054, hit: 5.170207, cdRemain: 0.811889, dps: 6.368124,
    });
  });

  it('V2 — 속도 연동 · 칸 단계 · 각인 단계', () => {
    const p = preset({ rows: speedRows() });
    const m = evaluate(p, {
      points: { crit: 16, spec: 0, swift: 8, prow: 8 },
      pet: 'swift',
      picks: [
        pick('grudge', 7),
        pick('adrenaline'),
        pick('keen-blunt-weapon', 7, 2),
        pick('raid-captain'),
        pick('mass-increase', 3),
      ],
    });
    close(m, {
      critRate: 100.9857, critDamage: 301.7071, atk: 33.7975, move: 43.7975,
      critFactor: 3.036953, dealt: 2.236205, attack: 1.054, hit: 7.157977, cdRemain: 0.77753, dps: 9.206042,
    });
  });

  it('V3 — 치적 연동 · 치명타 시 피해 · 다중 치명타', () => {
    const p = preset({
      rows: [fixed('critRate', 24), fixed('critHit', 8), fixed('bothSpeed', 14), critLink(55), critLink(150, 25, 100)],
    });
    const picks = FIVE.map((id) => pick(id));
    close(evaluate(p, { points: { crit: 16, spec: 0, swift: 0, prow: 16 }, pet: 'prow', picks }), {
      critRate: 103.9857, critFactor: 2.782183, dealt: 2.310172, linked: 1.823529,
      hit: 12.353308, cdRemain: 0.98368, dps: 12.558261,
    });
    close(evaluate(p, { points: { crit: 10, spec: 0, swift: 6, prow: 16 }, pet: 'prow', picks }), {
      critRate: 82.5111, critFactor: 2.420511, dealt: 2.416647, linked: 1.665497,
      hit: 10.268449, cdRemain: 0.854836, dps: 12.01218,
    });
  });

  it('V4 — 특화 연동', () => {
    const p = preset({ rows: [fixed('critRate', 9), fixed('bothSpeed', 14), specLink(225.76, 1835, 65)] });
    const picks = FIVE.map((id) => pick(id));
    close(evaluate(p, { points: { crit: 16, spec: 16, swift: 0, prow: 0 }, pet: 'spec', picks }), {
      dealt: 1.547696, linked: 1.820172, hit: 6.985279,
    });
    close(evaluate(p, { points: { crit: 16, spec: 12, swift: 0, prow: 4 }, pet: 'spec', picks }), {
      dealt: 1.720986, linked: 1.641486, hit: 7.004868,
    });
  });

  it('마나 효율 증가는 마나 스킬 딜 비중만큼만 실린다', () => {
    const cand = { points: { crit: 16, spec: 0, swift: 8, prow: 8 }, pet: 'crit' as const, picks: [pick('grudge'), pick('mp-efficiency-increase', 7)] };
    const without = evaluate(preset({}), { ...cand, picks: [pick('grudge')] }).hit;
    // 유물 4단계 16% + 칸 7단계 5.25% = 21.25%
    expect(evaluate(preset({ manaShare: 100 }), cand).hit / without).toBeCloseTo(1.2125, 9);
    expect(evaluate(preset({ manaShare: 60 }), cand).hit / without).toBeCloseTo(1 + 0.6 * 0.2125, 9);
    expect(evaluate(preset({ manaShare: 0 }), cand).hit / without).toBeCloseTo(1, 9);
    // 다른 각인은 비중과 무관하다.
    expect(evaluate(preset({ manaShare: 0 }), { ...cand, picks: [pick('grudge')] }).hit).toBeCloseTo(without, 12);
  });

  it('끈 줄은 없는 것으로 친다', () => {
    const rows = [fixed('critRate', 9), { ...critLink(55), on: false }];
    const cand = { points: { crit: 16, spec: 0, swift: 8, prow: 8 }, pet: 'crit' as const, picks: FIVE.map((id) => pick(id)) };
    expect(evaluate(preset({ rows }), cand).hit).toBeCloseTo(evaluate(preset({ rows: [fixed('critRate', 9)] }), cand).hit, 12);
  });
});
