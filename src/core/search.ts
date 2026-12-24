// 탐색과 프론티어 — SPEC.md 6장.
import { BOOK_MAX, POINT_MAX, POINT_TOTAL, SLOT_COUNT, SPEED_CAP } from './constants';
import { bundle, compile, core, emptyMetrics, statValue, type Sums } from './calc';
import { ENGRAVINGS, engravingValue, isUsable, settingOf } from './engravings';
import type { Candidate, FrontPoint, Pick, Points, Preset, SearchResult, Stat } from './types';

/** 프론티어에 담을 때의 여유. DPS가 이만큼도 안 크면 같은 것으로 친다. */
const EPSILON = 1e-12;

const PET_ORDER: readonly Stat[] = ['crit', 'spec', 'swift', 'prow'];

const whole = (value: number, low: number, high: number): number =>
  Math.min(high, Math.max(low, Math.round(Number.isFinite(value) ? value : 0)));

/** 범위 안에서 합이 정확히 32인 모든 배분. 순서: 치명 ↑, 특화 ↑, 신속 ↑, 기량은 나머지. */
export function enumerateAllocs(range: Preset['range']): Points[] {
  const lo = (key: Stat) => whole(range[key][0], 0, POINT_MAX);
  const hi = (key: Stat) => whole(range[key][1], 0, POINT_MAX);
  const out: Points[] = [];
  for (let crit = lo('crit'); crit <= hi('crit'); crit += 1) {
    for (let spec = lo('spec'); spec <= hi('spec'); spec += 1) {
      for (let swift = lo('swift'); swift <= hi('swift'); swift += 1) {
        const prow = POINT_TOTAL - crit - spec - swift;
        if (prow >= lo('prow') && prow <= hi('prow')) out.push({ crit, spec, swift, prow });
      }
    }
  }
  return out;
}

function combos<T>(items: readonly T[], count: number): T[][] {
  if (count === 0) return [[]];
  const out: T[][] = [];
  for (let i = 0; i + count <= items.length; i += 1) {
    for (const rest of combos(items.slice(i + 1), count - 1)) out.push([items[i], ...rest]);
  }
  return out;
}

/**
 * 각인 n개를 칸들 중 n칸에 놓는 경우들 — 각인 순서대로의 칸 단계 나열.
 * 나열이 같으면 같은 배치다(단계가 같은 칸은 서로 바꿔도 값이 같다).
 */
export function levelAssignments(count: number, slots: readonly number[]): number[][] {
  const seen = new Set<string>();
  const out: number[][] = [];
  const used = new Array<boolean>(slots.length).fill(false);
  const acc: number[] = [];
  const walk = (index: number) => {
    if (index === count) {
      const key = acc.join(',');
      if (!seen.has(key)) {
        seen.add(key);
        out.push(acc.slice());
      }
      return;
    }
    for (let s = 0; s < slots.length; s += 1) {
      if (used[s]) continue;
      used[s] = true;
      acc.push(slots[s]);
      walk(index + 1);
      acc.pop();
      used[s] = false;
    }
  };
  walk(0);
  return out;
}

export interface PoolItem {
  id: string;
  book: number;
  share: number;
  locked: boolean;
}

/** 탐색에 넣을 각인들 — 제외가 아니고, 값을 낼 수 있는 것. 순서는 각인 표 그대로다. */
export function engravingPool(preset: Preset): PoolItem[] {
  return ENGRAVINGS.flatMap((item) => {
    const setting = settingOf(preset.engravings, item.id);
    if (!isUsable(item, setting)) return [];
    return [{ id: item.id, book: whole(setting.book, 0, BOOK_MAX), share: setting.share, locked: setting.role === 'locked' }];
  });
}

export function utilityCount(preset: Preset): number {
  return whole(preset.utility, 0, SLOT_COUNT);
}

/** 딜 각인이 쓸 칸 단계들. 딜과 무관한 각인은 단계가 낮은 칸부터 가져간다고 본다. */
export function damageSlots(preset: Preset): number[] {
  return preset.slots
    .map((level) => Math.max(0, Math.round(level)))
    .sort((a, b) => b - a)
    .slice(0, SLOT_COUNT - utilityCount(preset));
}

export function petOptions(pet: Preset['pet']): (Stat | 'none')[] {
  if (pet === 'auto') return [...PET_ORDER];
  return [pet];
}

/** 같은 후보인지 가리는 열쇠. 배분 · 펫 · 각인 · 칸 단계가 같으면 같다. */
export function candidateKey(cand: Candidate): string {
  const picks = cand.picks
    .map((pick) => `${pick.id}@${pick.slotLevel}`)
    .sort()
    .join('+');
  const p = cand.points;
  return `${p.crit}.${p.spec}.${p.swift}.${p.prow}|${cand.pet}|${picks}`;
}

/**
 * 볼 필요가 없는 각인 조합을 걸러 낸다.
 *
 * 주는 피해만 올리는 각인끼리는 값이 큰 쪽이 언제나 이긴다 — 같은 칸에 바꿔 꽂으면 다른
 * 수치는 그대로고 주는 피해만 커지기 때문이다. 그래서 "약한 것을 끼고 강한 것을 남겨 둔"
 * 조합은 프론티어에 들 수 없다. 고정한 각인은 사용자가 정한 것이라 건드리지 않는다.
 *
 * 칸 단계에 따라 우열이 뒤집힐 수 있어서, 쓸 수 있는 칸 단계 전부에서 같거나 커야
 * 이긴 것으로 친다. 완전히 같으면 표에서 앞선 쪽이 이긴다.
 */
function dominators(pool: readonly PoolItem[], levels: readonly number[]): number[][] {
  const distinct = [...new Set(levels)];
  const profiles = pool.map((entry) => {
    const item = ENGRAVINGS.find((candidate) => candidate.id === entry.id);
    if (!item || item.effects.some((effect) => effect.target !== 'dealt')) return null;
    return distinct.map((level) =>
      item.effects.reduce((acc, effect) => acc * (1 + engravingValue(effect, entry.book, level, entry.share) / 100), 1),
    );
  });
  return pool.map((_, j) => {
    const mine = profiles[j];
    if (!mine || pool[j].locked) return [];
    const out: number[] = [];
    profiles.forEach((other, i) => {
      if (i === j || !other) return;
      let notWorse = true;
      let better = false;
      for (let k = 0; k < mine.length; k += 1) {
        if (other[k] < mine[k]) notWorse = false;
        if (other[k] > mine[k]) better = true;
      }
      if (notWorse && (better || i < j)) out.push(i);
    });
    return out;
  });
}

export function search(preset: Preset, options: { prune?: boolean } = {}): SearchResult {
  const pool = engravingPool(preset);
  const slots = damageSlots(preset);
  const lockedIndex = pool.flatMap((entry, index) => (entry.locked ? [index] : []));
  const freeIndex = pool.flatMap((entry, index) => (entry.locked ? [] : [index]));
  if (lockedIndex.length > slots.length) return { count: 0, passed: 0, front: [], lockedOver: true };

  const compiled = compile(preset);
  const allocs = enumerateAllocs(preset.range);
  const pets = petOptions(preset.pet);

  // 배분 × 펫 — 특성 수치를 미리 세워 둔다.
  const statSets: { points: Points; pet: Stat | 'none'; crit: number; spec: number; swift: number; prow: number }[] = [];
  for (const points of allocs) {
    for (const pet of pets) {
      statSets.push({
        points,
        pet,
        crit: statValue(preset, points, pet, 'crit'),
        spec: statValue(preset, points, pet, 'spec'),
        swift: statValue(preset, points, pet, 'swift'),
        prow: statValue(preset, points, pet, 'prow'),
      });
    }
  }

  // 각인 조합 × 칸 배치 — 각인의 몫을 미리 더해 둔다.
  const pickCount = Math.min(slots.length, pool.length);
  const beaten = options.prune === false ? null : dominators(pool, slots);
  const bundles: { picks: Pick[]; sums: Sums }[] = [];
  for (const chosen of combos(freeIndex, pickCount - lockedIndex.length)) {
    const set = [...lockedIndex, ...chosen];
    if (beaten && set.some((j) => beaten[j].some((i) => !set.includes(i)))) continue;
    for (const levels of levelAssignments(set.length, slots)) {
      const picks = set.map((index, order) => ({
        id: pool[index].id,
        book: pool[index].book,
        slotLevel: levels[order],
        share: pool[index].share,
      }));
      bundles.push({ picks, sums: bundle(picks) });
    }
  }

  const { critMin, atkMin, moveMin } = preset.cond;

  // 프론티어. 한 방 내림차순으로 세워 두며, 그 순서로 DPS는 오름차순이다.
  const frontHit: number[] = [];
  const frontDps: number[] = [];
  const frontBundle: number[] = [];
  const frontStats: number[] = [];

  const out = emptyMetrics();
  let passed = 0;

  for (let b = 0; b < bundles.length; b += 1) {
    const sums = bundles[b].sums;
    for (let s = 0; s < statSets.length; s += 1) {
      const stats = statSets[s];
      core(compiled, sums, stats.crit, stats.spec, stats.swift, stats.prow, out);
      if (critMin != null && out.critRate < critMin) continue;
      if (atkMin != null && Math.min(out.atk, SPEED_CAP) < atkMin) continue;
      if (moveMin != null && Math.min(out.move, SPEED_CAP) < moveMin) continue;
      passed += 1;

      const hit = out.hit;
      const dps = out.dps;
      // 한 방이 나보다 작은 첫 자리. 그 앞은 전부 한 방이 같거나 크다.
      let low = 0;
      let high = frontHit.length;
      while (low < high) {
        const mid = (low + high) >> 1;
        if (frontHit[mid] >= hit) low = mid + 1;
        else high = mid;
      }
      const at = low;
      // 앞 구간의 DPS 최대는 바로 앞 점이 든다. 그걸 못 넘으면 진 것이다.
      if (at > 0 && dps <= frontDps[at - 1] * (1 + EPSILON)) continue;

      // 한 방이 같고 DPS가 낮은 점은 내가 이긴다.
      let from = at;
      while (from > 0 && frontHit[from - 1] === hit) from -= 1;
      // 한 방이 낮은 점 가운데 DPS도 나를 못 넘는 것들.
      let to = at;
      while (to < frontHit.length && frontDps[to] <= dps * (1 + EPSILON)) to += 1;

      frontHit.splice(from, to - from, hit);
      frontDps.splice(from, to - from, dps);
      frontBundle.splice(from, to - from, b);
      frontStats.splice(from, to - from, s);
    }
  }

  const front: FrontPoint[] = frontHit.map((_, index) => {
    const stats = statSets[frontStats[index]];
    const picked = bundles[frontBundle[index]];
    const m = emptyMetrics();
    core(compiled, picked.sums, stats.crit, stats.spec, stats.swift, stats.prow, m);
    return { cand: { points: stats.points, pet: stats.pet, picks: picked.picks }, m };
  });

  return { count: bundles.length * statSets.length, passed, front, lockedOver: false };
}
