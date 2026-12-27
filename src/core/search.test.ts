import { describe, expect, it } from 'vitest';
import { averageMix, bundle, emptyMetrics, evaluate, mixCore, scenarios, statValue, type Mix } from './calc';
import { applyRateGuess, defaultSupports, noWeights } from './constants';
import { ENGRAVINGS, engravingShort, settingOf } from './engravings';
import { NO_BUFFS, engr, preset, speedRows } from './fixtures';
import {
  candidateKey,
  condBreaks,
  damageSlots,
  engravingPool,
  enumerateAllocs,
  failsCond,
  finish,
  levelAssignments,
  lossAgainst,
  petOptions,
  scan,
  search,
} from './search';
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

/** 전 후보를 서로 견준 무식한 판정. (hit, dps) 값의 집합을 돌려준다. mix를 안 주면 전체 평균으로 잰다. */
function bruteFront(p: Preset, mix: Mix = averageMix(scenarios(p, defaultSupports()))): Set<string> {
  const pool = engravingPool(p);
  const slots = damageSlots(p);
  const locked = pool.filter((item) => item.locked);
  const free = pool.filter((item) => !item.locked);
  const choose = (items: typeof free, n: number): (typeof free)[] =>
    n === 0 ? [[]] : items.flatMap((item, i) => choose(items.slice(i + 1), n - 1).map((rest) => [item, ...rest]));
  const all: [number, number][] = [];
  const out = emptyMetrics();
  const scratch = emptyMetrics();
  for (const chosen of choose(free, Math.min(slots.length, pool.length) - locked.length)) {
    const set = [...locked, ...chosen];
    for (const levels of levelAssignments(set.length, slots)) {
      const sums = bundle(set.map((item, i) => ({ id: item.id, book: item.book, slotLevel: levels[i], share: item.share })));
      for (const points of enumerateAllocs(p.range)) {
        for (const pet of petOptions(p.pet)) {
          mixCore(mix, sums, statValue(p, points, pet, 'crit'), statValue(p, points, pet, 'spec'),
            statValue(p, points, pet, 'swift'), statValue(p, points, pet, 'prow'), out, scratch);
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
    expect(result.total).toBe(771120);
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
    // 걸러 내도 전체 후보 수는 그대로다 — 화면에는 이 수를 적는다.
    expect(pruned.total).toBe(771120);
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
    expect(over.total).toBe(0);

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

describe('여러 서포터', () => {
  /** 각인 5 · 칸 7 하나 · 펫 자동. 돌격대장이 있어 이속 버프가 순위를 흔든다. */
  const base = (weights: Record<string, number>, patch: Partial<Preset> = {}) =>
    preset({
      pet: 'auto', slots: [7, 0, 0, 0, 0],
      engravings: engr(['grudge', 'adrenaline', 'keen-blunt-weapon', 'raid-captain', 'mass-increase', 'cursed-doll']),
      buffs: { ...NO_BUFFS, feast: 5, weights: { ...noWeights(), ...weights } },
      ...patch,
    });
  const three = { holyknight: 1, eadalin: 2, azakiel: 1 };
  /** 짧은 버프를 가동률로 채운 버프 표 — 홀리나이트가 켜지고 꺼진 경우로 갈린다. 처음 값에서는 안 갈린다. */
  const GUESSED = { supports: applyRateGuess(defaultSupports(), true) };

  it('서포터가 하나거나 없으면 따로 낼 것이 없다', () => {
    expect(search(base({})).supports).toHaveLength(0);
    const one = search(base({ artist: 3 }));
    expect(one.supports).toHaveLength(0);
    expect(one.front.every((point) => point.loss.length === 0)).toBe(true);
    // 가중치의 크기는 서포터가 하나일 때는 아무것도 안 바꾼다.
    expect(valueSet(one.front)).toEqual(valueSet(search(base({ artist: 1 })).front));
  });

  it('서포터마다의 프론티어는 그 서포터 하나만 두고 돌린 것과 같다', () => {
    const result = search(base(three), GUESSED);
    expect(result.supports.map((view) => view.key)).toEqual(['holyknight', 'eadalin', 'azakiel']);
    for (const view of result.supports) {
      const alone = search(base({ [view.key]: 1 }), GUESSED);
      expect(valueSet(view.front), view.key).toEqual(valueSet(alone.front));
      expect(view.passed).toBe(alone.passed);
    }
  });

  it('전체 평균의 프론티어 — 가중 평균 낸 값으로 무식하게 견준 것과 같다', () => {
    const p = base(three);
    const result = search(p, GUESSED);
    // 서포터마다의 프론티어도 같은 식으로 확인한다. 홀리나이트는 버프가 켜지고 꺼진 경우를 섞은 값이다.
    const list = scenarios(p, GUESSED.supports);
    expect(list[0].mix.states.length).toBe(2);
    expect(scenarios(p, defaultSupports())[0].mix.states.length).toBe(1);
    expect(valueSet(result.front)).toEqual(bruteFront(p, averageMix(list)));
    result.supports.forEach((view, index) => expect(valueSet(view.front), view.key).toEqual(bruteFront(p, list[index].mix)));
    // 가중치를 바꾸면 평균의 프론티어가 달라진다 — 에아달린에 몰면 에아달린의 프론티어가 된다.
    const tilted = search(base({ holyknight: 1, eadalin: 9, azakiel: 1 }), GUESSED);
    expect(valueSet(tilted.front)).not.toEqual(valueSet(result.front));
  });

  it('손해 — 자기 서포터의 프론티어 위에서는 0, 다른 서포터에서는 그 프론티어까지의 거리', () => {
    const p = base(three);
    const result = search(p, GUESSED);
    result.supports.forEach((view, index) => {
      for (const point of view.front) expect(point.loss[index]).toBeLessThan(1e-9);
    });
    // 손해가 0이 아닌 점이 있어야 견줄 것이 있다.
    const worst = (point: FrontPoint) => Math.max(...point.loss);
    expect(Math.max(...result.front.map(worst))).toBeGreaterThan(0.001);

    // 평균 프론티어의 점마다: 그 세팅을 서포터 하나와만 들고 간 값에서, 그 서포터의 프론티어가 둘 다 얼마나 더 주는가.
    for (const point of result.front) {
      result.supports.forEach((view, index) => {
        const alone = evaluate(base({ [view.key]: 1 }), point.cand, GUESSED.supports);
        const manual = Math.max(0, ...view.front.map((other) => Math.min(other.m.hit / alone.hit, other.m.dps / alone.dps) - 1));
        expect(point.loss[index]).toBeCloseTo(manual, 9);
      });
    }
  });

  it('손해의 셈 — 둘 다 올려 주는 폭 가운데 가장 큰 것', () => {
    const front = { hit: [10, 9, 8], dps: [5, 6, 7] };
    expect(lossAgainst(front, 10, 5)).toBe(0);
    // (9, 5)는 (10, 5)에게 한 방만 지고, (9, 6)에게 DPS만 진다 — 둘 다 올려 주는 점은 없다.
    expect(lossAgainst(front, 9, 5)).toBe(0);
    // (8, 5)는 (9, 6)이 한 방 12.5% · DPS 20%를 더 준다 — 둘 다는 12.5%.
    expect(lossAgainst(front, 8, 5)).toBeCloseTo(0.125, 12);
    expect(lossAgainst({ hit: [], dps: [] }, 8, 5)).toBe(0);
  });

  it('조건은 보기마다 그 보기의 평균으로 본다', () => {
    // 치적 최소 — 에아달린과 갈 때만 9%를 더 받는다.
    const open = search(base({ eadalin: 1, azakiel: 1 }));
    const tight = search(base({ eadalin: 1, azakiel: 1 }, { cond: { critMin: 60, atkMin: null, moveMin: null } }));
    const [eadalin, azakiel] = tight.supports;
    expect(eadalin.passed).toBeGreaterThan(azakiel.passed);
    expect(tight.passed).toBeLessThan(eadalin.passed);
    expect(tight.passed).toBeGreaterThan(azakiel.passed);
    expect(open.passed).toBe(open.count);
    for (const point of eadalin.front) expect(point.m.critRate).toBeGreaterThanOrEqual(60);
    for (const point of tight.front) expect(point.m.critRate).toBeGreaterThanOrEqual(60);
  });

  it('여러 몫으로 나눠 훑고 합쳐도 한 번에 훑은 것과 같다', () => {
    const same = (p: Preset, options = {}) => {
      const whole = search(p, options);
      for (const of of [2, 3, 7]) {
        const parts = Array.from({ length: of }, (_, index) => scan(p, options, { index, of }));
        const joined = finish(p, options, parts);
        expect(joined.count).toBe(whole.count);
        expect(joined.total).toBe(whole.total);
        expect(joined.passed).toBe(whole.passed);
        // 값만이 아니라 후보까지 같아야 한다 — 값이 같은 후보가 여럿이면 표에서 앞선 쪽이 선다.
        const keys = (front: FrontPoint[]) => front.map((point) => `${candidateKey(point.cand)} ${point.m.hit} ${point.m.dps} ${point.loss.join(',')}`);
        expect(keys(joined.front)).toEqual(keys(whole.front));
        expect(keys(joined.free)).toEqual(keys(whole.free));
        expect(joined.supports.map((view) => [view.key, view.passed, keys(view.front), keys(view.free)])).toEqual(
          whole.supports.map((view) => [view.key, view.passed, keys(view.front), keys(view.free)]),
        );
      }
    };
    same(base(three, { cond: { critMin: 55, atkMin: null, moveMin: null } }), GUESSED);
    // S1에는 수치가 똑같은 각인이 둘 있다(타격의 대가 · 안정된 상태).
    same(s1());
    same(s1({ buffs: { ...NO_BUFFS, weights: { ...noWeights(), bard: 1, artist: 2 } } }));
    // 고정이 칸 수를 넘으면 몫이 몇이든 계산하지 않는다.
    const over = preset({ engravings: engr(S1_OWNED.slice(0, 6), 'locked') });
    expect(finish(over, {}, [scan(over, {}, { index: 0, of: 2 }), scan(over, {}, { index: 1, of: 2 })]).lockedOver).toBe(true);
  });
});

describe('전체 곡선과 조건 곡선', () => {
  const value = (point: FrontPoint) => `${point.m.hit.toFixed(9)}|${point.m.dps.toFixed(9)}`;

  it('조건이 없으면 둘은 같은 것이고, 모든 점이 조건에 맞는다', () => {
    const result = search(s1());
    expect(result.free).toBe(result.front);
    expect(result.front.every((point) => point.ok)).toBe(true);
  });

  it('조건이 걸리면 — 전체 곡선은 조건 없이 돌린 것, 조건 곡선은 조건에 맞는 것끼리', () => {
    const open = search(s1());
    // 프론티어의 가운데 치적을 조건으로 건다. 낮은 쪽 절반이 조건 밖이 된다.
    const rates = open.front.map((point) => point.m.critRate).sort((a, b) => a - b);
    const critMin = rates[Math.floor(rates.length / 2)] + 0.01;
    const tight = search(s1({ cond: { critMin, atkMin: null, moveMin: null } }));

    expect(valueSet(tight.free)).toEqual(valueSet(open.front));
    for (const point of tight.front) {
      expect(point.ok).toBe(true);
      expect(point.m.critRate).toBeGreaterThanOrEqual(critMin);
    }
    for (const point of tight.free) expect(point.ok).toBe(point.m.critRate >= critMin);
    expect(tight.free.some((point) => !point.ok)).toBe(true);
    expect(tight.free.some((point) => point.ok)).toBe(true);

    // 전체 곡선의 점 가운데 조건에 맞는 것은 조건 곡선에도 있다.
    const within = new Set(tight.front.map(value));
    for (const point of tight.free.filter((item) => item.ok)) expect(within.has(value(point))).toBe(true);
    // 조건 곡선에만 있는 점 — 전체로 보면 지지만 조건에 맞는 것끼리는 안 지는 세팅 — 이 있다.
    const free = new Set(tight.free.map(value));
    expect(tight.front.some((point) => !free.has(value(point)))).toBe(true);
    // 조건 곡선은 조건에 맞는 후보만 놓고 무식하게 견준 것과 같다 — 조건만 걸고 돌린 예전 결과가 곧 그것이다.
    expect(tight.passed).toBeLessThan(open.passed);
  });

  it('서포터마다도 전체 곡선이 따로 선다', () => {
    const weights = { ...noWeights(), eadalin: 1, azakiel: 1 };
    const make = (critMin: number | null) =>
      preset({
        pet: 'auto', slots: [7, 0, 0, 0, 0],
        engravings: engr(['grudge', 'adrenaline', 'keen-blunt-weapon', 'raid-captain', 'mass-increase', 'cursed-doll']),
        buffs: { ...NO_BUFFS, feast: 5, weights },
        cond: { critMin, atkMin: null, moveMin: null },
      });
    const open = search(make(null));
    const tight = search(make(60));
    expect(valueSet(tight.free)).toEqual(valueSet(open.front));
    tight.supports.forEach((view, index) => {
      expect(valueSet(view.free), view.key).toEqual(valueSet(open.supports[index].front));
      for (const point of view.free) expect(point.ok).toBe(point.m.critRate >= 60);
    });
    // 조건이 없을 때는 서포터마다도 같은 배열이다.
    for (const view of open.supports) expect(view.free).toBe(view.front);
  });
});

describe('조건에 걸리는 칸', () => {
  const cond = { critMin: 90, atkMin: 20, moveMin: null };

  it('어긴 조건만 가리킨다. 걸지 않은 조건은 어길 수 없다', () => {
    expect(condBreaks(cond, 84.7, 39.2, 0)).toEqual({ crit: true, atk: false, move: false });
    expect(condBreaks(cond, 95.4, 12, 0)).toEqual({ crit: false, atk: true, move: false });
    expect(condBreaks(cond, 95.4, 39.2, 0)).toEqual({ crit: false, atk: false, move: false });
    expect(condBreaks({ critMin: null, atkMin: null, moveMin: null }, 0, 0, 0)).toEqual({ crit: false, atk: false, move: false });
  });

  it('속도는 상한(40)을 적용한 값으로 본다', () => {
    expect(condBreaks({ critMin: null, atkMin: 45, moveMin: 45 }, 0, 60, 60)).toEqual({ crit: false, atk: true, move: true });
  });

  it('하나라도 걸리면 조건 밖이다', () => {
    expect(failsCond(cond, 84.7, 39.2, 0)).toBe(true);
    expect(failsCond(cond, 95.4, 39.2, 0)).toBe(false);
  });
});
