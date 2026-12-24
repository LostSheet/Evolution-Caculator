import { describe, expect, it } from 'vitest';
import { bundle, compile, core, emptyMetrics, statValue } from './calc';
import { engravingShort } from './engravings';
import { own, preset, speedRows } from './fixtures';
import { enumerateAllocs, levelAssignments, petOptions, search, usableEngravings } from './search';
import type { FrontPoint, Preset } from './types';

const S1_OWNED = [
  'grudge', 'cursed-doll', 'hit-master', 'mass-increase', 'adrenaline',
  'keen-blunt-weapon', 'raid-captain', 'precise-dagger', 'stabilized-status', 'ambush-master',
];

const s1 = (patch: Partial<Preset> = {}) =>
  preset({ rows: speedRows(), pet: 'auto', direction: 'none', slots: [7, 7, 0, 0, 0], engravings: own(S1_OWNED), ...patch });

const alloc = (point: FrontPoint) => {
  const p = point.cand.points;
  return `치${p.crit} 특${p.spec} 신${p.swift} 기${p.prow} · ${point.cand.pet}`;
};
/** 각인 약칭을 가나다순으로. 칸 7단계에 놓인 것은 ⁷를 붙인다. */
const picks = (point: FrontPoint) =>
  point.cand.picks
    .map((pick) => engravingShort(pick.id) + (pick.slotLevel === 7 ? '⁷' : ''))
    .sort()
    .join(' ');

/** 전 후보를 서로 견준 무식한 판정. (hit, dps) 값의 집합을 돌려준다. */
function bruteFront(p: Preset): Set<string> {
  const compiled = compile(p);
  const { locked, free } = usableEngravings(p);
  const all: [number, number][] = [];
  const out = emptyMetrics();
  const choose = (items: typeof free, n: number): (typeof free)[] =>
    n === 0 ? [[]] : items.flatMap((item, i) => choose(items.slice(i + 1), n - 1).map((rest) => [item, ...rest]));
  const count = Math.min(5, locked.length + free.length);
  for (const chosen of choose(free, count - locked.length)) {
    const set = [...locked, ...chosen];
    for (const levels of levelAssignments(set.length, p.slots)) {
      const sums = bundle(set.map((item, i) => ({ id: item.id, book: item.book, slotLevel: levels[i] })), p.manaShare);
      for (const points of enumerateAllocs(p.range)) {
        for (const pet of petOptions(p.pet)) {
          core(compiled, sums, statValue(p, points, pet, 'crit'), statValue(p, points, pet, 'spec'),
            statValue(p, points, pet, 'swift'), statValue(p, points, pet, 'prow'), out);
          all.push([out.hit, out.dps]);
        }
      }
    }
  }
  const kept = new Set<string>();
  for (const a of all) {
    const beaten = all.some((b) => b[0] >= a[0] && b[1] >= a[1] && (b[0] > a[0] || b[1] > a[1]));
    if (!beaten) kept.add(`${a[0].toFixed(9)}|${a[1].toFixed(9)}`);
  }
  return kept;
}

const frontSet = (front: FrontPoint[]) => new Set(front.map((point) => `${point.m.hit.toFixed(9)}|${point.m.dps.toFixed(9)}`));

describe('탐색과 프론티어 (SPEC 9장)', () => {
  it('S1 — 후보 수 · 프론티어 · 대표 점', () => {
    const started = performance.now();
    const result = search(s1());
    const elapsed = performance.now() - started;

    expect(result.count).toBe(771120);
    expect(result.passed).toBe(771120);
    expect(result.front).toHaveLength(28);

    const first = result.front[0];
    const ratio = (index: number) => {
      const point = result.front[index];
      return [point.m.hit / first.m.hit, point.m.dps / first.m.dps];
    };

    expect(alloc(first)).toBe('치16 특0 신0 기16 · crit');
    expect(picks(first)).toBe('아드⁷ 예둔⁷ 원한 저받 타대');

    expect(alloc(result.front[7])).toBe('치16 특0 신7 기9 · crit');
    expect(picks(result.front[7])).toBe('돌대 아드⁷ 안상⁷ 예둔 원한');
    expect(ratio(7)[0]).toBeCloseTo(0.94368, 5);
    expect(ratio(7)[1]).toBeCloseTo(1.1139, 5);

    expect(alloc(result.front[15])).toBe('치15 특0 신11 기6 · crit');
    expect(picks(result.front[15])).toBe('돌대 아드⁷ 예둔⁷ 원한 질증');
    expect(ratio(15)[0]).toBeCloseTo(0.86744, 5);
    expect(ratio(15)[1]).toBeCloseTo(1.14157, 5);

    expect(alloc(result.front[27])).toBe('치13 특0 신16 기3 · swift');
    expect(picks(result.front[27])).toBe('돌대⁷ 아드⁷ 예둔 원한 질증');
    expect(ratio(27)[0]).toBeCloseTo(0.74834, 5);
    expect(ratio(27)[1]).toBeCloseTo(1.21526, 5);

    // 목표는 1.5초 안쪽이다. 느린 기계를 봐서 여유를 둔다.
    expect(elapsed).toBeLessThan(4000);
    console.log(`S1 ${result.count.toLocaleString()}가지 · ${elapsed.toFixed(0)}ms`);
  });

  it('S1 — 질량 증가 제외', () => {
    const engravings = own(S1_OWNED).map((item) => (item.id === 'mass-increase' ? { ...item, role: 'excluded' as const } : item));
    const result = search(s1({ engravings }));
    expect(result.count).toBe(342720);
    expect(result.front).toHaveLength(28);
    const first = result.front[0];
    const last = result.front[27];
    expect(alloc(last)).toBe('치13 특0 신16 기3 · swift');
    expect(picks(last)).toBe('돌대 아드⁷ 안상⁷ 예둔 원한');
    expect(last.m.hit / first.m.hit).toBeCloseTo(0.73617, 5);
    expect(last.m.dps / first.m.dps).toBeCloseTo(1.19549, 5);
  });

  it('S1 — 공속 최소 20', () => {
    const open = search(s1());
    const result = search(s1({ cond: { critMin: null, atkMin: 20, moveMin: null } }));
    expect(result.passed).toBe(764820);
    expect(frontSet(result.front)).toEqual(frontSet(open.front));
  });

  it('무식한 판정과 같은 집합 — 각인 5 · 칸 0 · 펫 자동', () => {
    const p = preset({
      rows: speedRows(), pet: 'auto',
      engravings: own(['grudge', 'adrenaline', 'keen-blunt-weapon', 'raid-captain', 'mass-increase']),
    });
    const result = search(p);
    expect(result.count).toBe(612);
    expect(result.front).toHaveLength(29);
    expect(frontSet(result.front)).toEqual(bruteFront(p));
  });

  it('무식한 판정과 같은 집합 — 각인 3 · 특화 자유', () => {
    const p = preset({
      rows: speedRows(), pet: 'none', slots: [7, 0, 0, 0, 0],
      range: { crit: [0, 16], spec: [0, 16], swift: [0, 16], prow: [0, 16] },
      engravings: own(['grudge', 'adrenaline', 'keen-blunt-weapon']),
    });
    const result = search(p);
    expect(result.count).toBe(13124);
    expect(result.front).toHaveLength(17);
    expect(frontSet(result.front)).toEqual(bruteFront(p));
  });

  it('방향이 안 맞는 대가는 빠지고, 고정이 5개를 넘으면 계산하지 않는다', () => {
    const back = search(preset({ direction: 'back', engravings: own(['ambush-master', 'hit-master', 'master-brawler']) }));
    expect(back.front.every((point) => point.cand.picks.every((pick) => pick.id === 'ambush-master'))).toBe(true);

    const over = search(preset({ engravings: own(S1_OWNED.slice(0, 6), 'locked') }));
    expect(over.lockedOver).toBe(true);
    expect(over.front).toHaveLength(0);
  });
});
