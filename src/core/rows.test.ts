import { describe, expect, it } from 'vitest';
import { emptyMetrics } from './calc';
import { engr, pick, preset } from './fixtures';
import { curvesDiffer, mergeRows, remake } from './rows';
import { candidateKey, search } from './search';
import type { Candidate, FrontPoint } from './types';

const cand = (crit: number, swift: number, ids: string[] = ['grudge']): Candidate => ({
  points: { crit, spec: 0, swift, prow: 32 - crit - swift },
  pet: 'crit',
  picks: ids.map((id) => pick(id)),
});
const point = (c: Candidate, hit: number, dps: number, ok = true): FrontPoint => ({ cand: c, m: { ...emptyMetrics(), hit, dps }, loss: [], ok });

describe('목록의 줄 — 두 곡선을 한 목록으로', () => {
  it('조건이 없으면 모든 줄이 두 곡선 위에 있고, 곡선은 갈리지 않는다', () => {
    const front = [point(cand(16, 0), 10, 5), point(cand(16, 4), 9, 6)];
    const rows = mergeRows(front, front, null);
    expect(rows).toHaveLength(2);
    expect(rows.every((row) => row.onFree && row.onCond)).toBe(true);
    expect(curvesDiffer(rows)).toBe(false);
  });

  it('같은 후보는 한 줄이 되고, 한 방 순서로 섞인다', () => {
    const a = cand(16, 0);
    const b = cand(10, 6);
    const c = cand(14, 2);
    const d = cand(15, 6);
    // 전체 곡선: a(조건 맞음) · b(조건 밖). 조건 곡선: a · c · d — c와 d는 전체로 보면 지는 세팅이다.
    const free = [point(a, 10, 5), point(b, 8, 7, false)];
    const front = [point(a, 10, 5), point(c, 9, 5.5), point(d, 7, 6)];
    const rows = mergeRows(free, front, null);
    expect(rows.map((row) => row.key)).toEqual([a, c, b, d].map(candidateKey));
    expect(rows.map((row) => [row.onFree, row.onCond])).toEqual([[true, true], [false, true], [true, false], [false, true]]);
    expect(curvesDiffer(rows)).toBe(true);
  });

  it('조건이 걸려 있어도 아무것도 걸러 내지 않으면 곡선은 갈리지 않는다', () => {
    const a = cand(16, 0);
    const b = cand(10, 6);
    // 조건이 있으면 두 배열은 따로 만들어지지만 내용은 같다.
    const rows = mergeRows([point(a, 10, 5), point(b, 8, 7)], [point(a, 10, 5), point(b, 8, 7)], null);
    expect(rows).toHaveLength(2);
    expect(curvesDiffer(rows)).toBe(false);
  });

  it('붙잡아 둔 기준은 곡선에 없어도 제 자리에 끼고, 곡선에 있으면 그 줄을 쓴다', () => {
    const a = cand(16, 0);
    const b = cand(10, 6);
    const lost = cand(12, 2);
    const front = [point(a, 10, 5), point(b, 8, 7)];
    const rows = mergeRows(front, front, point(lost, 9, 5));
    expect(rows.map((row) => row.key)).toEqual([a, lost, b].map(candidateKey));
    expect(rows[1].onFree || rows[1].onCond).toBe(false);
    // 곡선 밖의 기준이 조건에는 맞으면 곡선이 갈린 것은 아니다.
    expect(curvesDiffer(rows)).toBe(false);
    expect(mergeRows(front, front, point(a, 10, 5))).toHaveLength(2);
  });
});

describe('붙잡아 둔 기준을 다시 만들기', () => {
  const ids = ['grudge', 'adrenaline', 'keen-blunt-weapon', 'raid-captain', 'mass-increase'];
  const base = (patch = {}) => preset({ pet: 'crit', slots: [7, 5, 0, 0, 0], engravings: engr(ids), ...patch });
  const top = search(base()).front[0].cand;

  it('탐색이 낸 후보는 그대로 다시 만들어진다', () => {
    const again = remake(base(), top);
    expect(again && candidateKey(again)).toBe(candidateKey(top));
    expect(again?.picks).toEqual(top.picks);
  });

  it('포인트 범위와 조건은 보지 않는다 — 그걸 바꿔 가며 견주려고 붙잡아 두는 것이다', () => {
    const narrow = base({ range: { crit: [0, 4], spec: [0, 0], swift: [12, 16], prow: [0, 16] }, cond: { critMin: 300, atkMin: null, moveMin: null } });
    expect(remake(narrow, top)).not.toBeNull();
  });

  it('유물 단계와 비중은 지금 값으로 고친다', () => {
    const lower = { ...engr(ids), grudge: { book: 1, role: 'candidate' as const, share: 100 } };
    const again = remake(base({ engravings: lower }), top);
    expect(again?.picks.find((item) => item.id === 'grudge')?.book).toBe(1);
    expect(again && candidateKey(again)).toBe(candidateKey(top));
  });

  it('더는 만들 수 없으면 null — 낀 각인이 제외됐거나, 그 칸 단계가 없어졌다', () => {
    const out = { ...engr(ids), [top.picks[0].id]: { book: 4, role: 'excluded' as const, share: 100 } };
    expect(remake(base({ engravings: out }), top)).toBeNull();
    // 7단계 칸에 꽂혀 있던 각인이 있는데 7단계 칸이 없어졌다.
    expect(top.picks.some((item) => item.slotLevel === 7)).toBe(true);
    expect(remake(base({ slots: [5, 5, 0, 0, 0] }), top)).toBeNull();
    // 딜 아닌 각인이 칸을 가져가 딜 각인용 칸이 모자란다.
    expect(remake(base({ utility: 2 }), top)).toBeNull();
    // 포인트 합이 안 맞는 것은 후보가 아니다.
    expect(remake(base(), { ...top, points: { ...top.points, prow: top.points.prow + 1 } })).toBeNull();
  });
});
