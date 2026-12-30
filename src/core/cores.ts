// 아크 그리드의 혼돈 코어 — SPEC.md 7.1. 특성 · 각인의 순위를 바꾸는 효과가 있는 코어만 든다.
import type { CoreGrade, CoreId, CorePoints, CoreSetting, CoreSlot, Cores } from './types';

/** 코어가 올리는 것. 전부 %이고, 효과 줄의 고정 수치와 똑같이 더한다. */
export type CoreTarget = 'critRate' | 'critDamage' | 'critHit' | 'atkSpeed' | 'moveSpeed' | 'attackPower' | 'cooldown';

export interface CoreDef {
  id: CoreId;
  slot: CoreSlot;
  name: string;
  /**
   * 그 포인트에서 **더해지는** 값. 17P만 등급에 따라 다르다: [유물, 고대].
   * p18은 18 · 19 · 20P에서 한 번씩 더해진다.
   */
  p10?: Partial<Record<CoreTarget, number>>;
  p14?: Partial<Record<CoreTarget, number>>;
  p17?: Partial<Record<CoreTarget, readonly [relic: number, ancient: number]>>;
  p18?: Partial<Record<CoreTarget, number>>;
}

export const CORE_SLOTS: readonly CoreSlot[] = ['sun', 'moon', 'star'];
export const CORE_SLOT_LABEL: Record<CoreSlot, string> = { sun: '해', moon: '달', star: '별' };
export const CORE_GRADES: readonly CoreGrade[] = ['relic', 'ancient'];
export const CORE_GRADE_LABEL: Record<CoreGrade, string> = { relic: '유물', ancient: '고대' };
/** 효과가 열리는 포인트. 그 사이의 포인트는 바로 아래 것과 같다. */
export const CORE_POINTS: readonly CorePoints[] = [10, 14, 17, 18, 19, 20];

export const CORE_TARGET_LABEL: Record<CoreTarget, string> = {
  critRate: '치명타 적중률',
  critDamage: '치명타 피해',
  critHit: '치명타 시 피해',
  atkSpeed: '공속',
  moveSpeed: '이속',
  attackPower: '공격력',
  cooldown: '쿨감',
};
const TARGETS = Object.keys(CORE_TARGET_LABEL) as CoreTarget[];

export const CORES: readonly CoreDef[] = [
  { id: 'dazzling', slot: 'sun', name: '현란한 공격', p10: { critHit: 0.55 }, p17: { critHit: [0.55, 1.1] } },
  {
    id: 'nimble',
    slot: 'sun',
    name: '재빠른 공격',
    p10: { atkSpeed: 1 },
    p14: { critDamage: 1.4 },
    p17: { atkSpeed: [2, 3], critDamage: [2.8, 5.6] },
    p18: { critDamage: 0.45 },
  },
  { id: 'flowing-mana', slot: 'sun', name: '흐르는 마나', p14: { cooldown: 0.4 }, p17: { cooldown: [0.8, 1.6] }, p18: { cooldown: 0.13 } },
  { id: 'crushing', slot: 'moon', name: '부수는 일격', p14: { critRate: 0.65 }, p17: { critRate: [1.3, 2.6] }, p18: { critRate: 0.21 } },
  { id: 'attack', slot: 'star', name: '공격', p14: { attackPower: 0.55 }, p17: { attackPower: [1.1, 1.65] }, p18: { attackPower: 0.16 } },
  {
    id: 'speed',
    slot: 'star',
    name: '속도',
    p10: { atkSpeed: 0.9 },
    p14: { moveSpeed: 0.9 },
    p17: { atkSpeed: [1.8, 2.7], moveSpeed: [1.8, 2.7] },
    p18: { atkSpeed: 0.3, moveSpeed: 0.3 },
  },
];

export const coreOf = (id: CoreId | null): CoreDef | null => CORES.find((item) => item.id === id) ?? null;

/** 처음 값 — 셋 다 '그 외'(앱과 무관한 코어). 등급과 포인트는 코어를 골랐을 때 보일 값이다. */
export const defaultCores = (): Cores => ({
  sun: { id: null, grade: 'relic', points: 17 },
  moon: { id: null, grade: 'relic', points: 17 },
  star: { id: null, grade: 'relic', points: 17 },
});

export interface CoreStep {
  label: string;
  /** 이 포인트에 닿았는가. */
  reached: boolean;
  values: { target: CoreTarget; value: number }[];
}

/** 포인트마다 더해지는 것. 18 · 19 · 20P는 값이 같아 한 줄로 묶는다 — value는 1P에 한 번씩이다. */
export function coreSteps(def: CoreDef, setting: CoreSetting): CoreStep[] {
  const at = setting.grade === 'ancient' ? 1 : 0;
  const list = (source: Partial<Record<CoreTarget, number | readonly [number, number]>> | undefined) =>
    TARGETS.flatMap((target) => {
      const value = source?.[target];
      if (value == null) return [];
      return [{ target, value: typeof value === 'number' ? value : value[at] }];
    });
  return [
    { label: '10P', reached: setting.points >= 10, values: list(def.p10) },
    { label: '14P', reached: setting.points >= 14, values: list(def.p14) },
    { label: '17P', reached: setting.points >= 17, values: list(def.p17) },
    { label: '18 · 19 · 20P', reached: setting.points >= 18, values: list(def.p18) },
  ].filter((step) => step.values.length > 0);
}

/** 고른 등급과 포인트에서 받는 합계. */
export function coreTotals(def: CoreDef, setting: CoreSetting): { target: CoreTarget; value: number }[] {
  const sums = new Map<CoreTarget, number>();
  for (const step of coreSteps(def, setting)) {
    if (!step.reached) continue;
    const times = step.label.startsWith('18') ? setting.points - 17 : 1;
    for (const { target, value } of step.values) sums.set(target, (sums.get(target) ?? 0) + value * times);
  }
  return TARGETS.flatMap((target) => {
    const value = sums.get(target);
    return value == null ? [] : [{ target, value: Number(value.toFixed(4)) }];
  });
}
