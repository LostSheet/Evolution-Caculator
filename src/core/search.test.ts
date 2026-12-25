import { describe, expect, it } from 'vitest';
import { bundle, compile, core, emptyMetrics, statValue } from './calc';
import { ENGRAVINGS, engravingShort, settingOf } from './engravings';
import { engr, preset, speedRows } from './fixtures';
import { damageSlots, engravingPool, enumerateAllocs, levelAssignments, petOptions, search } from './search';
import type { EngravingSetting, FrontPoint, Preset } from './types';

const S1_OWNED = [
  'grudge', 'cursed-doll', 'hit-master', 'mass-increase', 'adrenaline',
  'keen-blunt-weapon', 'raid-captain', 'precise-dagger', 'stabilized-status',
];

const s1 = (patch: Partial<Preset> = {}) =>
  preset({ rows: speedRows(), pet: 'auto', slots: [7, 7, 0, 0, 0], engravings: engr(S1_OWNED), ...patch });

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

const valueSet = (front: FrontPoint[]) => new Set(front.map((point) => `${point.m.hit.toFixed(9)}|${point.m.dps.toFixed(9)}`));

/** 전 후보를 서로 견준 무식한 판정. (hit, dps) 값의 집합을 돌려준다. */
function bruteFront(p: Preset): Set<string> {
  const compiled = compile(p);
  const pool = engravingPool(p);
  const slots = damageSlots(p);
  const locked = pool.filter((item) => item.locked);
  const free = pool.filter((item) => !item.locked);
  const choose = (items: typeof free, n: number): (typeof free)[] =>
    n === 0 ? [[]] : items.flatMap((item, i) => choose(items.slice(i + 1), n - 1).map((rest) => [item, ...rest]));
  const all: [number, number][] = [];
  const out = emptyMetrics();
  for (const chosen of choose(free, Math.min(slots.length, pool.length) - locked.length)) {
    const set = [...locked, ...chosen];
    for (const levels of levelAssignments(set.length, slots)) {
      const sums = bundle(set.map((item, i) => ({ id: item.id, book: item.book, slotLevel: levels[i], share: item.share })));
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

describe('탐색과 프론티어 (SPEC 9장)', () => {
  it('S1 — 후보 수 · 프론티어 · 대표 점', () => {
    const result = search(s1(), { prune: false });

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
    expect(picks(result.front[7])).toBe('돌대 아드⁷ 예둔 원한 타대⁷'); // 타격의 대가와 안정된 상태는 수치가 같다 — 표에서 앞선 쪽이 선다
    expect(ratio(7)[0]).toBeCloseTo(0.94368, 5);
    expect(ratio(7)[1]).toBeCloseTo(1.1139, 5);

    expect(alloc(result.front[15])).toBe('치15 특0 신11 기6 · crit');
    expect(picks(result.front[15])).toBe('돌대 아드⁷ 예둔⁷ 원한 질증');
    expect(ratio(15)[0]).toBeCloseTo(0.86744, 5);
    expect(ratio(15)[1]).toBeCloseTo(1.14157, 5);

    expect(alloc(result.front[27])).toBe('치13 특0 신16 기3 · swift');
    expect(picks(result.front[27])).toBe('돌대⁷ 아드⁷ 예둔 원한 질증');
    expect(ratio(27)[0]).toBeCloseTo(0.74822, 5);
    expect(ratio(27)[1]).toBeCloseTo(1.21506, 5);
  });

  it('S1 — 걸러 내도 프론티어는 같고, 볼 조합은 준다', () => {
    const full = search(s1(), { prune: false });
    const started = performance.now();
    const pruned = search(s1());
    const elapsed = performance.now() - started;
    expect(valueSet(pruned.front)).toEqual(valueSet(full.front));
    expect(pruned.count).toBeLessThan(full.count);
    expect(elapsed).toBeLessThan(4000);
    console.log(`S1 ${pruned.count.toLocaleString()}가지(걸러 낸 뒤) · ${elapsed.toFixed(0)}ms`);
  });

  it('S1 — 질량 증가 제외', () => {
    const engravings = engr(S1_OWNED.filter((id) => id !== 'mass-increase'));
    const result = search(s1({ engravings }), { prune: false });
    expect(result.count).toBe(342720);
    expect(result.front).toHaveLength(28);
    const first = result.front[0];
    const last = result.front[27];
    expect(alloc(last)).toBe('치13 특0 신16 기3 · swift');
    expect(picks(last)).toBe('돌대 아드⁷ 예둔 원한 타대⁷'); // 타격의 대가와 안정된 상태는 수치가 같다 — 표에서 앞선 쪽이 선다
    expect(last.m.hit / first.m.hit).toBeCloseTo(0.73617, 5);
    expect(last.m.dps / first.m.dps).toBeCloseTo(1.19549, 5);
  });

  it('S1 — 공속 최소 20', () => {
    const open = search(s1(), { prune: false });
    const result = search(s1({ cond: { critMin: null, atkMin: 20, moveMin: null } }), { prune: false });
    expect(result.passed).toBe(764820);
    expect(valueSet(result.front)).toEqual(valueSet(open.front));
  });

  it('무식한 판정과 같은 집합 — 각인 5 · 칸 0 · 펫 자동', () => {
    const p = preset({
      rows: speedRows(), pet: 'auto',
      engravings: engr(['grudge', 'adrenaline', 'keen-blunt-weapon', 'raid-captain', 'mass-increase']),
    });
    const result = search(p);
    expect(result.count).toBe(612);
    expect(result.front).toHaveLength(29);
    expect(valueSet(result.front)).toEqual(bruteFront(p));
  });

  it('무식한 판정과 같은 집합 — 각인 3 · 특화 자유', () => {
    const p = preset({
      rows: speedRows(), pet: 'none', slots: [7, 0, 0, 0, 0],
      range: { crit: [0, 16], spec: [0, 16], swift: [0, 16], prow: [0, 16] },
      engravings: engr(['grudge', 'adrenaline', 'keen-blunt-weapon']),
    });
    const result = search(p);
    expect(result.count).toBe(13124);
    expect(result.front).toHaveLength(17);
    expect(valueSet(result.front)).toEqual(bruteFront(p));
  });

  it('각인 스물하나를 다 켜도 걸러 낸 결과가 전부 본 결과와 같다', () => {
    // 유물 단계와 비중을 각인마다 다르게 주어 우열이 뒤섞이게 한다.
    const engravings: Record<string, EngravingSetting> = Object.fromEntries(
      ENGRAVINGS.map((item, index) => [item.id, { book: index % 5, role: 'candidate' as const, share: 30 + ((index * 17) % 70) }]),
    );
    const p = preset({
      rows: speedRows(), pet: 'swift', slots: [7, 3, 0, 0, 0], engravings,
      range: { crit: [14, 16], spec: [0, 0], swift: [0, 16], prow: [0, 16] },
    });
    const full = search(p, { prune: false });
    const pruned = search(p);
    expect(valueSet(pruned.front)).toEqual(valueSet(full.front));
    expect(pruned.count).toBeLessThan(full.count / 10);
    console.log(`스물하나 ${full.count.toLocaleString()} → ${pruned.count.toLocaleString()}가지`);
  });

  it('고정 · 딜 아닌 각인 · 비중 0', () => {
    // 고정이 칸 수를 넘으면 계산하지 않는다.
    const over = search(preset({ engravings: engr(S1_OWNED.slice(0, 6), 'locked') }));
    expect(over.lockedOver).toBe(true);
    expect(over.front).toHaveLength(0);

    // 딜 아닌 각인 둘이면 딜 각인은 셋, 칸은 단계 높은 것부터 셋(7·7·0)을 쓴다.
    const utility = search(s1({ utility: 2 }));
    expect(utility.front.every((point) => point.cand.picks.length === 3)).toBe(true);
    expect(utility.front.every((point) => point.cand.picks.filter((pick) => pick.slotLevel === 7).length === 2)).toBe(true);
    expect(search(preset({ engravings: engr(S1_OWNED.slice(0, 4), 'locked'), utility: 2 })).lockedOver).toBe(true);

    // 조건부 각인은 비중이 0이면 탐색에 안 들어간다. 대가는 늘 붙는 몫이 있어 남는다.
    const zero = engravingPool(preset({ engravings: engr(['grudge', 'super-charge', 'ambush-master'], 'candidate', { share: 0 }) }));
    expect(zero.map((item) => item.id)).toEqual(['grudge', 'ambush-master']);

    // 고정한 각인은 더 센 각인이 있어도 빠지지 않는다.
    const engravings = { ...engr(['grudge', 'cursed-doll', 'adrenaline', 'keen-blunt-weapon', 'raid-captain', 'mass-increase']),
      'precise-dagger': { book: 0, role: 'locked' as const, share: 0 } };
    const locked = search(preset({ rows: speedRows(), engravings }));
    expect(locked.front.every((point) => point.cand.picks.some((pick) => pick.id === 'precise-dagger'))).toBe(true);
  });

  it('기타 묶음(마나의 흐름)은 후보로 탐색하지 않고, 고정했을 때만 든다', () => {
    // 아무것도 안 적은 프리셋에서 상시 각인은 후보, 마나의 흐름은 제외다.
    expect(settingOf({}, 'grudge').role).toBe('candidate');
    expect(settingOf({}, 'magick-stream').role).toBe('excluded');

    // 후보라고 적혀 있어도 탐색에 넣지 않는다.
    const asCandidate = engr(['grudge', 'adrenaline', 'magick-stream']);
    expect(engravingPool(preset({ engravings: asCandidate })).map((item) => item.id)).toEqual(['grudge', 'adrenaline']);

    // 고정하면 든다 — 쿨감이 붙는다(유물 4단계 10%).
    const fixed = { ...asCandidate, 'magick-stream': { book: 4, role: 'locked' as const, share: 0 } };
    const without = search(preset({ engravings: asCandidate }));
    const withIt = search(preset({ engravings: fixed }));
    expect(withIt.front.every((point) => point.cand.picks.some((pick) => pick.id === 'magick-stream'))).toBe(true);
    const fastest = (list: FrontPoint[]) => list[list.length - 1].m;
    expect(fastest(withIt.front).cdRemain).toBeCloseTo(fastest(without.front).cdRemain * 0.9, 9);
  });
});
