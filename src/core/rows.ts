// 목록의 줄 — SPEC.md 4.4 · 4.5. 전체 곡선과 조건 곡선의 점을 한 목록으로 섞고, 붙잡아 둔 기준을 다시 만든다.
import { BOOK_MAX, POINT_MAX, POINT_TOTAL } from './constants';
import { ENGRAVING_BY_ID, isUsable, settingOf } from './engravings';
import { candidateKey, damageSlots } from './search';
import type { Candidate, FrontPoint, Preset } from './types';

export interface Row {
  point: FrontPoint;
  key: string;
  /** 전체 곡선(조건을 보지 않은 프론티어) 위에 있다. */
  onFree: boolean;
  /** 조건 곡선(조건에 맞는 것끼리의 프론티어) 위에 있다. */
  onCond: boolean;
}

/**
 * 두 곡선의 점을 한 방 내림차순으로 한 목록에 섞는다. 같은 후보는 한 줄이다.
 * extra는 어느 곡선에도 없는 붙잡아 둔 기준 — 있으면 제 자리(한 방 순서)에 끼운다.
 * 조건이 없으면 free와 front가 같은 배열이라, 모든 줄이 두 곡선 위에 있다.
 */
export function mergeRows(free: readonly FrontPoint[], front: readonly FrontPoint[], extra: FrontPoint | null): Row[] {
  const byKey = new Map<string, Row>();
  const rows: Row[] = [];
  const put = (point: FrontPoint, onFree: boolean, onCond: boolean) => {
    const key = candidateKey(point.cand);
    const row = byKey.get(key);
    if (row) {
      row.onFree ||= onFree;
      row.onCond ||= onCond;
      return;
    }
    const made: Row = { point, key, onFree, onCond };
    byKey.set(key, made);
    rows.push(made);
  };
  for (const point of free) put(point, true, false);
  for (const point of front) put(point, false, true);
  if (extra) put(extra, false, false);
  // 한 방이 같으면 DPS가 높은 쪽이 먼저. 그래도 같으면 넣은 순서 그대로다(sort는 순서를 지킨다).
  return rows.sort((a, b) => b.point.m.hit - a.point.m.hit || b.point.m.dps - a.point.m.dps);
}

/** 두 곡선이 갈리는가 — 조건 밖의 줄이 있거나, 조건 곡선에만 있는 줄이 있다. */
export function curvesDiffer(rows: readonly Row[]): boolean {
  return rows.some((row) => (row.onFree && !row.point.ok) || (row.onCond && !row.onFree));
}

/**
 * 붙잡아 둔 기준을 지금 프리셋에서 다시 만든다. 못 만들면 null — 그때는 기준이 한 방 1등으로 돌아간다.
 *
 * 만들 수 있다는 것은: 낀 각인이 전부 지금도 쓸 수 있고(제외가 아니고 값이 있다), 각인이 놓인 칸 단계들이
 * 지금의 딜 각인용 칸에 그대로 있다는 뜻이다. 포인트 범위와 조건(최소 치적 등)은 보지 않는다 —
 * 범위나 조건을 바꿔 가며 같은 세팅과 견주는 것이 기준을 붙잡아 두는 까닭이다.
 * 유물 단계와 비중은 지금 프리셋의 값으로 고쳐서 돌려준다.
 */
export function remake(preset: Preset, cand: Candidate): Candidate | null {
  const points = cand.points;
  const values = [points.crit, points.spec, points.swift, points.prow];
  if (values.some((value) => !Number.isInteger(value) || value < 0 || value > POINT_MAX)) return null;
  if (values.reduce((acc, value) => acc + value, 0) !== POINT_TOTAL) return null;

  const left = damageSlots(preset);
  const picks: Candidate['picks'] = [];
  for (const pick of cand.picks) {
    const item = ENGRAVING_BY_ID.get(pick.id);
    if (!item) return null;
    const setting = settingOf(preset.engravings, pick.id);
    if (!isUsable(item, setting)) return null;
    const slot = left.indexOf(pick.slotLevel);
    if (slot < 0) return null;
    left.splice(slot, 1);
    picks.push({ id: pick.id, book: Math.min(BOOK_MAX, Math.max(0, Math.round(setting.book))), slotLevel: pick.slotLevel, share: setting.share });
  }
  return { points: { ...points }, pet: cand.pet, picks, ...(cand.food ? { food: cand.food } : {}) };
}
