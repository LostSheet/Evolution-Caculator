// 탐색과 프론티어 — SPEC.md 6장.
import { POINT_MAX, POINT_TOTAL, SLOT_COUNT, SPEED_CAP } from './constants';
import { bundle, compile, core, emptyMetrics, statValue, type Sums } from './calc';
import { directionFits } from './engravings';
import type { Candidate, FrontPoint, Owned, Pick, Points, Preset, SearchResult, Stat } from './types';

/** 프론티어에 담을 때의 여유. DPS가 이만큼도 안 크면 같은 것으로 친다. */
const EPSILON = 1e-12;

const PET_ORDER: readonly Stat[] = ['crit', 'spec', 'swift', 'prow'];

function clampPoint(value: number): number {
  return Math.min(POINT_MAX, Math.max(0, Math.round(Number.isFinite(value) ? value : 0)));
}

/** 범위 안에서 합이 정확히 32인 모든 배분. 순서: 치명 ↑, 특화 ↑, 신속 ↑, 기량은 나머지. */
export function enumerateAllocs(range: Preset['range']): Points[] {
  const lo = (key: Stat) => clampPoint(range[key][0]);
  const hi = (key: Stat) => clampPoint(range[key][1]);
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
 * 각인 n개를 다섯 칸 중 n칸에 놓는 경우들 — 각인 순서대로의 칸 단계 나열.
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

/** 쓸 수 있는 각인 — 제외가 아니고 방향이 맞는 것. */
export function usableEngravings(preset: Preset): { locked: Owned[]; free: Owned[] } {
  const usable = preset.engravings.filter(
    (item) => item.role !== 'excluded' && directionFits(item.id, preset.direction),
  );
  return {
    locked: usable.filter((item) => item.role === 'locked'),
    free: usable.filter((item) => item.role !== 'locked'),
  };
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

export function search(preset: Preset): SearchResult {
  const { locked, free } = usableEngravings(preset);
  if (locked.length > SLOT_COUNT) return { count: 0, passed: 0, front: [], lockedOver: true };

  const compiled = compile(preset);
  const allocs = enumerateAllocs(preset.range);
  const pets = petOptions(preset.pet);
  const slots = preset.slots.map((level) => Math.max(0, Math.round(level)));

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
  const pickCount = Math.min(SLOT_COUNT, locked.length + free.length);
  const bundles: { picks: Pick[]; sums: Sums }[] = [];
  for (const chosen of combos(free, pickCount - locked.length)) {
    const set = [...locked, ...chosen];
    for (const levels of levelAssignments(set.length, slots)) {
      const picks = set.map((item, index) => ({ id: item.id, book: item.book, slotLevel: levels[index] }));
      bundles.push({ picks, sums: bundle(picks, preset.manaShare) });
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
