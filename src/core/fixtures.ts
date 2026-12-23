// 검산용 프리셋 — SPEC.md 9장. 테스트만 읽는다.
import { defaultPreset } from './storage';
import type { Owned, Pick, Preset, Row } from './types';

let rowSeq = 0;
const rowId = () => `row-${(rowSeq += 1)}`;

export const fixed = (target: Extract<Row, { kind: 'fixed' }>['target'], value: number): Row => ({
  id: rowId(), kind: 'fixed', on: true, label: '', target, value,
});
export const critLink = (bonus: number, share: number | null = null, atCrit = 100): Row => ({
  id: rowId(), kind: 'crit', on: true, label: '', bonus, share, atCrit,
});
export const speedLink = (
  source: Extract<Row, { kind: 'speed' }>['source'],
  ratio: number,
  target: Extract<Row, { kind: 'speed' }>['target'],
): Row => ({ id: rowId(), kind: 'speed', on: true, label: '', source, ratio, target });
export const specLink = (bonus: number, atSpec: number, share: number | null = null): Row => ({
  id: rowId(), kind: 'spec', on: true, label: '', bonus, atSpec, share,
});

export function preset(patch: Partial<Preset>): Preset {
  return { ...defaultPreset('검산'), ...patch };
}

export const own = (ids: string[], role: Owned['role'] = 'candidate'): Owned[] =>
  ids.map((id) => ({ id, book: 4, role }));

export const pick = (id: string, slotLevel = 0, book = 4): Pick => ({ id, book, slotLevel });

/** V1·V3·V4가 같이 쓰는 다섯 각인. */
export const FIVE = ['grudge', 'adrenaline', 'keen-blunt-weapon', 'raid-captain', 'mass-increase'];

/** V2와 S1이 같이 쓰는 줄 넷. */
export const speedRows = (): Row[] => [
  fixed('critRate', 9),
  fixed('bothSpeed', 26),
  speedLink('atkSpeed', 120, 'critDamage'),
  speedLink('moveSpeed', 30, 'critRate'),
];
