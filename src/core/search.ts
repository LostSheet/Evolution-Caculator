// 탐색과 프론티어 — SPEC.md 6장.
import { BOOK_MAX, POINT_MAX, POINT_TOTAL, SLOT_COUNT, SPEED_CAP, defaultSupports } from './constants';
import { averageMix, bundle, core, emptyMetrics, evaluateMix, mixCore, scenarios, statValue, type Mix, type Sums } from './calc';
import { ENGRAVINGS, engravingValue, isUsable, settingOf } from './engravings';
import { foodsToTry, withFood } from './foods';
import type { Candidate, FoodId, FrontPoint, Pick, Points, Preset, SearchResult, Stat, SupportSpecs, SupporterId } from './types';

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

/** 각인을 꽂을 칸 단계들 — 높은 것부터. 다섯 칸을 전부 딜 각인에 쓴다. */
export function damageSlots(preset: Preset): number[] {
  return preset.slots
    .map((level) => Math.max(0, Math.round(level)))
    .sort((a, b) => b - a)
    .slice(0, SLOT_COUNT);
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
  return `${p.crit}.${p.spec}.${p.swift}.${p.prow}|${cand.pet}|${picks}${cand.food ? `|${cand.food}` : ''}`;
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

/** 프론티어 하나. 한 방 내림차순으로 세워 두며, 그 순서로 DPS는 오름차순이다. */
interface Front {
  hit: number[];
  dps: number[];
  bundle: number[];
  stats: number[];
}

const newFront = (): Front => ({ hit: [], dps: [], bundle: [], stats: [] });

/** 후보 하나를 프론티어에 내민다. 진 후보는 버리고, 이긴 후보는 자기가 이긴 점들을 밀어낸다. */
function offer(front: Front, hit: number, dps: number, b: number, s: number): void {
  const frontHit = front.hit;
  const frontDps = front.dps;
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
  if (at > 0 && dps <= frontDps[at - 1] * (1 + EPSILON)) return;

  // 한 방이 같고 DPS가 낮은 점은 내가 이긴다.
  let from = at;
  while (from > 0 && frontHit[from - 1] === hit) from -= 1;
  // 한 방이 낮은 점 가운데 DPS도 나를 못 넘는 것들.
  let to = at;
  while (to < frontHit.length && frontDps[to] <= dps * (1 + EPSILON)) to += 1;

  frontHit.splice(from, to - from, hit);
  frontDps.splice(from, to - from, dps);
  front.bundle.splice(from, to - from, b);
  front.stats.splice(from, to - from, s);
}

/**
 * 손해 — 이 세팅(한 방 hit · DPS dps)을 들고 갔을 때, 그 프론티어에는 한 방과 DPS를 둘 다 이만큼 더 올려 주는
 * 세팅이 있다. 프론티어 위의 점이면 0이다. 돌려주는 값은 1 = 100%.
 */
export function lossAgainst(front: { hit: readonly number[]; dps: readonly number[] }, hit: number, dps: number): number {
  if (!(hit > 0) || !(dps > 0)) return 0;
  let best = 1;
  for (let i = 0; i < front.hit.length; i += 1) {
    const both = Math.min(front.hit[i] / hit, front.dps[i] / dps);
    if (both > best) best = both;
  }
  return best - 1;
}

export interface SearchOptions {
  /** 볼 필요가 없는 각인 조합을 걸러 낼지. 기본은 거른다. */
  prune?: boolean;
  /** 서포터의 버프 표. 안 주면 기본값. */
  supports?: SupportSpecs;
}

/** 탐색을 나눠 돌릴 때의 한 몫 — 각인 조합을 of로 나눈 나머지가 index인 것만 본다. */
export interface Part {
  index: number;
  of: number;
}

/** 프론티어 하나를 후보째로 든 것. bundle · stats는 전체 탐색에서의 순번이다 — 몫들을 합칠 때 순서를 되살린다. */
export interface RawFront {
  hit: number[];
  dps: number[];
  bundle: number[];
  stats: number[];
  cands: Candidate[];
}

/** 탐색 한 몫의 결과. finish가 몫들을 합쳐 SearchResult로 만든다. */
export interface Scan {
  /** 만들어 본 후보 수 — 몫이 아니라 전체. */
  count: number;
  /** 있을 수 있는 후보 전부의 수. 걸러 내어 계산하지 않은 것까지 센다. */
  total: number;
  lockedOver: boolean;
  /** 조건을 통과한 후보 수 — 이 몫에서. */
  passed: number;
  /** 조건에 맞는 후보끼리의 프론티어 — 전체 평균. */
  main: RawFront;
  /** 조건을 보지 않은 프론티어. 조건이 하나도 없으면 main과 같아서 따로 세우지 않는다(null). */
  free: RawFront | null;
  /** 서포터마다 — scenarios와 같은 순서. */
  each: { passed: number; front: RawFront; free: RawFront | null }[];
}

/** 조건(최소 치적 · 공속 · 이속) 가운데 어느 것에 걸리는가. 속도는 상한을 적용한 값으로 본다. */
export function condBreaks(cond: Preset['cond'], critRate: number, atk: number, move: number): { crit: boolean; atk: boolean; move: boolean } {
  return {
    crit: cond.critMin != null && critRate < cond.critMin,
    atk: cond.atkMin != null && Math.min(atk, SPEED_CAP) < cond.atkMin,
    move: cond.moveMin != null && Math.min(move, SPEED_CAP) < cond.moveMin,
  };
}

/** 조건에 하나라도 걸리는가. */
export function failsCond(cond: Preset['cond'], critRate: number, atk: number, move: number): boolean {
  const breaks = condBreaks(cond, critRate, atk, move);
  return breaks.crit || breaks.atk || breaks.move;
}

/** 조건이 하나라도 걸려 있는가. */
export const hasCond = (cond: Preset['cond']): boolean => cond.critMin != null || cond.atkMin != null || cond.moveMin != null;

/**
 * 후보를 훑어 프론티어를 세운다. part를 주면 그 몫만 훑는다 — 여러 워커가 나눠 돌리고 finish가 합친다.
 */
export function scan(preset: Preset, options: SearchOptions = {}, part: Part = { index: 0, of: 1 }): Scan {
  const empty = (): RawFront => ({ hit: [], dps: [], bundle: [], stats: [], cands: [] });
  const pool = engravingPool(preset);
  const slots = damageSlots(preset);
  const lockedIndex = pool.flatMap((entry, index) => (entry.locked ? [index] : []));
  const freeIndex = pool.flatMap((entry, index) => (entry.locked ? [] : [index]));
  if (lockedIndex.length > slots.length) return { count: 0, total: 0, lockedOver: true, passed: 0, main: empty(), free: null, each: [] };

  // 같이 가는 서포터마다 한 벌. 둘 이상이면 서포터마다의 프론티어와 전체 평균의 프론티어를 같이 세운다.
  const list = scenarios(preset, options.supports ?? defaultSupports());
  const multi = list.length > 1;
  const mixes = list.map((item) => item.mix);
  const weights = list.map((item) => item.weight);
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
  // 걸러 내기 전의 각인 조합 수. 전체 후보 수를 세는 데 쓴다.
  let sets = 0;
  for (const chosen of combos(freeIndex, pickCount - lockedIndex.length)) {
    const set = [...lockedIndex, ...chosen];
    sets += 1;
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
  // 조건은 섞은 평균으로 본다 — 화면에 보이는 값과 같은 값이다.
  const fails = (critRate: number, atk: number, move: number): boolean =>
    (critMin != null && critRate < critMin) ||
    (atkMin != null && Math.min(atk, SPEED_CAP) < atkMin) ||
    (moveMin != null && Math.min(move, SPEED_CAP) < moveMin);

  const main = newFront();
  const fronts = list.map(() => newFront());
  const passedOf = list.map(() => 0);
  // 조건이 걸려 있으면 조건을 보지 않은 프론티어도 같이 세운다 — 조건이 얼마를 내주게 하는지 견줄 상대다.
  const conditioned = hasCond(preset.cond);
  const freeMain = conditioned ? newFront() : null;
  const freeFronts = conditioned ? list.map(() => newFront()) : null;

  // 서로 다른 경우만 계산한다. 받는 것이 같은 경우는 서포터가 달라도 한 번이면 된다.
  const unique = [...new Set(mixes.flatMap((mix) => mix.states))];
  const ids = mixes.map((mix) => mix.states.map((state) => unique.indexOf(state)));
  const uHit = new Float64Array(unique.length);
  const uDps = new Float64Array(unique.length);
  const uCrit = new Float64Array(unique.length);
  const uAtk = new Float64Array(unique.length);
  const uMove = new Float64Array(unique.length);

  const out = emptyMetrics();
  let passed = 0;

  for (let b = part.index; b < bundles.length; b += part.of) {
    const sums = bundles[b].sums;
    for (let s = 0; s < statSets.length; s += 1) {
      const stats = statSets[s];
      for (let u = 0; u < unique.length; u += 1) {
        core(unique[u], sums, stats.crit, stats.spec, stats.swift, stats.prow, out);
        uHit[u] = out.hit;
        uDps[u] = out.dps;
        uCrit[u] = out.critRate;
        uAtk[u] = out.atk;
        uMove[u] = out.move;
      }
      let allHit = 0;
      let allDps = 0;
      let allCrit = 0;
      let allAtk = 0;
      let allMove = 0;
      for (let i = 0; i < mixes.length; i += 1) {
        const at = ids[i];
        let hit = 0;
        let dps = 0;
        let critRate = 0;
        let atk = 0;
        let move = 0;
        if (at.length === 1) {
          const u = at[0];
          hit = uHit[u];
          dps = uDps[u];
          critRate = uCrit[u];
          atk = uAtk[u];
          move = uMove[u];
        } else {
          const probs = mixes[i].probs;
          for (let j = 0; j < at.length; j += 1) {
            const u = at[j];
            const p = probs[j];
            hit += p * uHit[u];
            dps += p * uDps[u];
            critRate += p * uCrit[u];
            atk += p * uAtk[u];
            move += p * uMove[u];
          }
        }
        atk += mixes[i].atk;
        if (!multi) {
          allHit = hit;
          allDps = dps;
          allCrit = critRate;
          allAtk = atk;
          allMove = move;
          break;
        }
        if (freeFronts) offer(freeFronts[i], hit, dps, b, s);
        if (!fails(critRate, atk, move)) {
          passedOf[i] += 1;
          offer(fronts[i], hit, dps, b, s);
        }
        const w = weights[i];
        allHit += w * hit;
        allDps += w * dps;
        allCrit += w * critRate;
        allAtk += w * atk;
        allMove += w * move;
      }
      if (freeMain) offer(freeMain, allHit, allDps, b, s);
      if (fails(allCrit, allAtk, allMove)) continue;
      passed += 1;
      offer(main, allHit, allDps, b, s);
    }
  }

  const raw = (front: Front): RawFront => ({
    ...front,
    cands: front.hit.map((_, index) => {
      const stats = statSets[front.stats[index]];
      return { points: stats.points, pet: stats.pet, picks: bundles[front.bundle[index]].picks };
    }),
  });
  return {
    count: bundles.length * statSets.length,
    // 걸러 낸 조합은 계산하지 않아도 프론티어에 들 수 없다 — 그래서 결과는 전부를 따진 것과 같다.
    total: sets * levelAssignments(pickCount, slots).length * statSets.length,
    lockedOver: false,
    passed,
    main: raw(main),
    free: freeMain ? raw(freeMain) : null,
    // 서포터가 하나면 전체 평균이 곧 그 서포터다 — 따로 세우지 않았다.
    each: multi
      ? fronts.map((front, i) => ({ passed: passedOf[i], front: raw(front), free: freeFronts ? raw(freeFronts[i]) : null }))
      : [],
  };
}

/** 나눠 훑은 프론티어들을 하나로. 전체 탐색의 순서대로 다시 내밀어, 값이 같은 후보는 한 번에 훑었을 때와 같은 쪽이 선다. */
function mergeFronts(parts: readonly RawFront[]): RawFront {
  if (parts.length === 1) return parts[0];
  const all = parts.flatMap((front) => front.hit.map((hit, i) => ({ hit, dps: front.dps[i], b: front.bundle[i], s: front.stats[i], cand: front.cands[i] })));
  all.sort((x, y) => x.b - y.b || x.s - y.s);
  const merged = newFront();
  // 자리를 되찾을 수 있게 bundle 칸에 all에서의 순번을 넣어 둔다.
  all.forEach((item, index) => offer(merged, item.hit, item.dps, index, 0));
  return {
    hit: merged.hit,
    dps: merged.dps,
    bundle: merged.bundle.map((index) => all[index].b),
    stats: merged.bundle.map((index) => all[index].s),
    cands: merged.bundle.map((index) => all[index].cand),
  };
}

/** 요리 하나를 훑은 몫들. */
export interface FoodScans {
  food: FoodId;
  scans: readonly Scan[];
}

/** 한 방 내림차순으로, 한 방도 DPS도 지지 않는 점만 남긴다. 같으면 먼저 온 것(앞선 요리)이 남는다. */
function pareto(points: readonly FrontPoint[]): FrontPoint[] {
  const sorted = [...points].sort((a, b) => b.m.hit - a.m.hit || b.m.dps - a.m.dps);
  const out: FrontPoint[] = [];
  let best = -Infinity;
  for (const point of sorted) {
    if (point.m.dps <= best * (1 + EPSILON)) continue;
    out.push(point);
    best = point.m.dps;
  }
  return out;
}

/**
 * 훑은 몫들을 합쳐 결과로 만든다. 요리마다 따로 훑은 것이면(FoodScans) 요리마다 끝낸 다음 프론티어를 하나로 합친다 —
 * 합친 프론티어는 요리까지 같이 찾은 것과 같다. 손해는 합친 서포터별 프론티어에 대고 다시 잰다.
 */
export function finish(preset: Preset, options: SearchOptions, scans: readonly Scan[] | readonly FoodScans[]): SearchResult {
  const groups: readonly FoodScans[] =
    scans.length > 0 && 'scans' in scans[0] ? (scans as readonly FoodScans[]) : [{ food: foodsToTry(preset)[0], scans: scans as readonly Scan[] }];
  const parts = groups.map((group) => finishOne(withFood(preset, group.food), options, group.scans, group.food));
  if (parts.length === 1) return parts[0];
  if (parts.some((part) => part.lockedOver)) return { count: 0, total: 0, passed: 0, front: [], free: [], supports: [], lockedOver: true };

  const same = parts.every((part) => part.free === part.front);
  const front = pareto(parts.flatMap((part) => part.front));
  const free = same ? front : pareto(parts.flatMap((part) => part.free));
  const supports = parts[0].supports.map((first, i) => {
    const alike = parts.every((part) => part.supports[i].free === part.supports[i].front);
    const own = pareto(parts.flatMap((part) => part.supports[i].front));
    return {
      key: first.key,
      passed: parts.reduce((acc, part) => acc + part.supports[i].passed, 0),
      front: own,
      free: alike ? own : pareto(parts.flatMap((part) => part.supports[i].free)),
    };
  });

  // 손해 — 그 세팅을 (제 요리째로) 들고 서포터마다 갔을 때, 합친 그 서포터의 프론티어에 얼마나 지는가.
  if (supports.length > 0) {
    const specs = options.supports ?? defaultSupports();
    const lists = new Map(groups.map((group) => [group.food, scenarios(withFood(preset, group.food), specs)]));
    const targets = supports.map((item) => ({ hit: item.front.map((point) => point.m.hit), dps: item.front.map((point) => point.m.dps) }));
    const seen = new Set<FrontPoint>();
    const fix = (point: FrontPoint) => {
      if (seen.has(point)) return;
      seen.add(point);
      const food = point.cand.food as FoodId;
      const eaten = withFood(preset, food);
      point.loss = (lists.get(food) ?? []).map((item, j) => {
        const at = evaluateMix(eaten, point.cand, item.mix);
        return lossAgainst(targets[j], at.hit, at.dps);
      });
    };
    for (const list of [front, free, ...supports.flatMap((item) => [item.front, item.free])]) list.forEach(fix);
  }

  return {
    count: parts.reduce((acc, part) => acc + part.count, 0),
    total: parts.reduce((acc, part) => acc + part.total, 0),
    passed: parts.reduce((acc, part) => acc + part.passed, 0),
    front,
    free,
    supports,
    lockedOver: false,
  };
}

/** 요리 하나를 훑은 몫들을 합쳐 결과로 만든다 — 프론티어의 점마다 화면 값과 서포터마다의 손해를 잰다. */
function finishOne(preset: Preset, options: SearchOptions, scans: readonly Scan[], food: FoodId): SearchResult {
  if (scans.length === 0 || scans.some((item) => item.lockedOver)) {
    return { count: 0, total: 0, passed: 0, front: [], free: [], supports: [], lockedOver: true };
  }
  const list = scenarios(preset, options.supports ?? defaultSupports());
  const multi = list.length > 1 && scans.every((item) => item.each.length === list.length);
  const main = mergeFronts(scans.map((item) => item.main));
  const fronts = multi ? list.map((_, i) => mergeFronts(scans.map((item) => item.each[i].front))) : [];
  // 조건을 보지 않은 프론티어. 조건이 없으면 몫들이 세우지 않았다.
  const conditioned = scans.every((item) => item.free != null);
  const freeMain = conditioned ? mergeFronts(scans.map((item) => item.free as RawFront)) : null;
  const freeFronts =
    conditioned && multi && scans.every((item) => item.each.every((part) => part.free != null))
      ? list.map((_, i) => mergeFronts(scans.map((item) => item.each[i].free as RawFront)))
      : null;

  const scratch = emptyMetrics();
  const probe = emptyMetrics();
  // within이 참이면 조건에 맞는 것끼리 세운 프론티어다 — 다시 따져 보지 않고 맞는 것으로 적는다.
  const pointsOf = (front: RawFront, mix: Mix, within: boolean): FrontPoint[] =>
    front.cands.map((cand) => {
      const sums = bundle(cand.picks);
      const crit = statValue(preset, cand.points, cand.pet, 'crit');
      const spec = statValue(preset, cand.points, cand.pet, 'spec');
      const swift = statValue(preset, cand.points, cand.pet, 'swift');
      const prow = statValue(preset, cand.points, cand.pet, 'prow');
      const m = emptyMetrics();
      mixCore(mix, sums, crit, spec, swift, prow, m, scratch);
      // 이 세팅을 들고 서포터마다 갔을 때의 손해.
      const loss = multi
        ? list.map((item, j) => {
            mixCore(item.mix, sums, crit, spec, swift, prow, probe, scratch);
            return lossAgainst(fronts[j], probe.hit, probe.dps);
          })
        : [];
      return { cand: { ...cand, food }, m, loss, ok: within || !failsCond(preset.cond, m.critRate, m.atk, m.move) };
    });

  const average = averageMix(list);
  const front = pointsOf(main, average, true);
  return {
    count: scans[0].count,
    total: scans[0].total,
    passed: scans.reduce((acc, item) => acc + item.passed, 0),
    front,
    free: freeMain ? pointsOf(freeMain, average, false) : front,
    supports: multi
      ? list.map((item, i) => {
          const own = pointsOf(fronts[i], item.mix, true);
          return {
            key: item.key as SupporterId,
            passed: scans.reduce((acc, part) => acc + part.each[i].passed, 0),
            front: own,
            free: freeFronts ? pointsOf(freeFronts[i], item.mix, false) : own,
          };
        })
      : [],
    lockedOver: false,
  };
}

/** 한 번에 훑고 끝낸다. 화면은 여러 워커로 나눠 돌리고(useSearch), 테스트와 작은 탐색은 이것을 쓴다. */
export function search(preset: Preset, options: SearchOptions = {}): SearchResult {
  return finish(
    preset,
    options,
    foodsToTry(preset).map((food) => ({ food, scans: [scan(withFood(preset, food), options)] })),
  );
}
