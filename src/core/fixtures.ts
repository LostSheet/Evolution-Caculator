// 검산용 프리셋 — SPEC.md 9장. 테스트만 읽는다.
import { noWeights } from './constants';
import { ENGRAVINGS } from './engravings';
import { defaultPreset } from './storage';
import type { Buffs, EngravingSetting, Pick, Preset, Role, Row, Stat } from './types';

let rowSeq = 0;
const rowId = () => `row-${(rowSeq += 1)}`;

export const fixed = (target: Extract<Row, { kind: 'fixed' }>['target'], value: number): Row => ({
  id: rowId(), kind: 'fixed', on: true, label: '', target, value,
});
export const critLink = (bonus: number, share: number | null = null, atCrit = 100, always = false): Row => ({
  id: rowId(), kind: 'crit', on: true, label: '', bonus, share, atCrit, always, noCooldown: false, atCooldown: 0,
});
export const speedLink = (
  source: Extract<Row, { kind: 'speed' }>['source'],
  ratio: number,
  target: Extract<Row, { kind: 'speed' }>['target'],
): Row => ({ id: rowId(), kind: 'speed', on: true, label: '', source, ratio, target });
export const specLink = (bonus: number, atSpec: number, share: number | null = null, stat: Stat = 'spec'): Row => ({
  id: rowId(), kind: 'spec', on: true, label: '', stat, bonus, atSpec, share, noCooldown: false, atCooldown: 0,
});
/** 그 줄이 걸리는 딜이 쿨감을 타지 않게 한다. atCooldown은 딜 비중을 잰 때의 쿨감 %. */
export const still = <T extends Row>(row: T, atCooldown = 0): T => ({ ...row, noCooldown: true, atCooldown });

/** 검산값은 기본 특성 넷이 다 76일 때 잰 것이다(SPEC.md 9장). 앱의 처음 값과 달라도 검산은 이 값으로 한다. */
export const TEST_BASE = { crit: 76, spec: 76, swift: 76, prow: 76 } as const;

/** 검산값은 버프 없이 잰 것이다. 기본 프리셋의 만찬 · 서포터는 꺼 둔다. */
export const NO_BUFFS: Buffs = { feast: 0, food: 'none', weights: noWeights(), synergyCount: { critRate: 0, critHit: 0 } };

export function preset(patch: Partial<Preset>): Preset {
  return { ...defaultPreset('검산'), base: { ...TEST_BASE }, buffs: NO_BUFFS, ...patch };
}

/** 적은 각인만 쓰고(유물 4단계 · 비중 100) 나머지는 전부 제외한다. */
export function engr(ids: string[], role: Role = 'candidate', patch: Partial<EngravingSetting> = {}): Record<string, EngravingSetting> {
  return Object.fromEntries(
    ENGRAVINGS.map((item) => [
      item.id,
      ids.includes(item.id) ? { book: 4, role, share: 100, ...patch } : { book: 0, role: 'excluded' as Role, share: 0 },
    ]),
  );
}

export const pick = (id: string, slotLevel = 0, book = 4, share = 100): Pick => ({ id, book, slotLevel, share });

/** V1·V3·V4가 같이 쓰는 다섯 각인. */
export const FIVE = ['grudge', 'adrenaline', 'keen-blunt-weapon', 'raid-captain', 'mass-increase'];

/** V2와 S1이 같이 쓰는 줄 넷. */
export const speedRows = (): Row[] => [
  fixed('critRate', 9),
  fixed('bothSpeed', 26),
  speedLink('atkSpeed', 120, 'critDamage'),
  speedLink('moveSpeed', 30, 'critRate'),
];
