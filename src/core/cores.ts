// 아크 그리드의 혼돈 코어 — SPEC.md 7.1. 목록은 게임 그대로 자리마다 여섯이고, 계산은 치명타 · 속도가 붙은 것만 한다.
import type { CoreGrade, CoreId, CorePoints, CoreSetting, CoreSlot, Cores } from './types';

/** 코어가 올리는 것. 전부 %이고, 효과 줄의 고정 수치와 똑같이 더한다. */
export type CoreTarget = 'critRate' | 'critDamage' | 'critHit' | 'atkSpeed' | 'moveSpeed';

/** 계산에 안 넣는 효과. 설명에만 흐리게 적는다. ancient는 고대에서 값이 다를 때만(17P) 있다. */
export interface CoreRest {
  label: string;
  value?: string;
  ancient?: string;
}

export interface CoreDef {
  id: CoreId;
  slot: CoreSlot;
  name: string;
  /**
   * 그 포인트에서 **더해지는** 값. 17P만 등급에 따라 다르다: [유물, 고대].
   * p18은 18 · 19 · 20P에서 한 번씩 더해진다. 넷 다 없으면 계산에 안 들어가는 코어다(coreCounts).
   */
  p10?: Partial<Record<CoreTarget, number>>;
  p14?: Partial<Record<CoreTarget, number>>;
  p17?: Partial<Record<CoreTarget, readonly [relic: number, ancient: number]>>;
  p18?: Partial<Record<CoreTarget, number>>;
  /** 계산에 안 넣는 효과. 계산에 들어가는 코어에도 같이 붙어 있을 수 있다. */
  rest?: { p10?: readonly CoreRest[]; p14?: readonly CoreRest[]; p17?: readonly CoreRest[]; p18?: readonly CoreRest[] };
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
};
const TARGETS = Object.keys(CORE_TARGET_LABEL) as CoreTarget[];

/** 자리마다 게임에 나오는 순서 그대로다. 고르거나 빼지 않는다. */
export const CORES: readonly CoreDef[] = [
  {
    id: 'dazzling',
    slot: 'sun',
    name: '현란한 공격',
    p10: { critHit: 0.55 },
    p17: { critHit: [0.55, 1.1] },
    rest: {
      p14: [{ label: '적에게 주는 피해', value: '+0.5%' }],
      p17: [{ label: '적에게 주는 피해', value: '+1.2%', ancient: '+1.7%' }],
      p18: [{ label: '적에게 주는 피해', value: '+0.16%' }],
    },
  },
  {
    id: 'steady',
    slot: 'sun',
    name: '안정적인 공격',
    rest: {
      p10: [{ label: '받는 피해', value: '−0.5%' }],
      p14: [{ label: '추가 피해', value: '+0.7%' }],
      p17: [{ label: '받는 피해', value: '−1%', ancient: '−2%' }, { label: '추가 피해', value: '+1.4%', ancient: '+2.8%' }],
      p18: [{ label: '추가 피해', value: '+0.23%' }],
    },
  },
  {
    id: 'nimble',
    slot: 'sun',
    name: '재빠른 공격',
    p10: { atkSpeed: 1 },
    p14: { critDamage: 1.4 },
    p17: { atkSpeed: [2, 3], critDamage: [2.8, 5.6] },
    p18: { critDamage: 0.45 },
  },
  {
    id: 'conviction',
    slot: 'sun',
    name: '신념의 강화',
    rest: {
      p10: [{ label: '아이덴티티 게이지 획득량', value: '+0.6%' }],
      p14: [{ label: '아군 피해량 강화 효과', value: '+0.7%' }],
      p17: [{ label: '아군 피해량 강화 효과', value: '+1.2%', ancient: '+2.8%' }, { label: '아이덴티티 게이지 획득량', value: '+1.4%', ancient: '+1.8%' }],
      p18: [{ label: '아군 피해량 강화 효과', value: '+0.2%' }],
    },
  },
  {
    id: 'flowing-mana',
    slot: 'sun',
    name: '흐르는 마나',
    rest: {
      p10: [{ label: '최대 마나', value: '+80' }],
      p14: [{ label: '재사용 대기시간(이동기 · 기상기 · 각성기 제외)', value: '−0.4%' }],
      p17: [{ label: '재사용 대기시간', value: '−0.8%', ancient: '−1.6%' }, { label: '최대 마나', value: '+160', ancient: '+240' }],
      p18: [{ label: '재사용 대기시간', value: '−0.13%' }],
    },
  },
  {
    id: 'fortitude',
    slot: 'sun',
    name: '불굴의 강화',
    rest: {
      p10: [{ label: '기상기 재사용 대기시간', value: '−3%' }],
      p14: [{ label: '아군 공격력 강화 효과', value: '+0.55%' }],
      p17: [{ label: '아군 공격력 강화 효과', value: '+1.1%', ancient: '+2.2%' }, { label: '기상기 재사용 대기시간', value: '−6%', ancient: '−9%' }],
      p18: [{ label: '아군 공격력 강화 효과', value: '+0.15%' }],
    },
  },

  {
    id: 'burning',
    slot: 'moon',
    name: '불타는 일격',
    rest: {
      p10: [{ label: '공격 적중 시 6초 동안 화상 피해(보스 이상)' }],
      p14: [{ label: '보스 이상 적에게 주는 피해', value: '+0.5%' }],
      p17: [{ label: '보스 이상 적에게 주는 피해', value: '+1%', ancient: '+2%' }, { label: '화상 피해량', value: '+100%', ancient: '+150%' }],
      p18: [{ label: '보스 이상 적에게 주는 피해', value: '+0.16%' }],
    },
  },
  {
    id: 'absorbing',
    slot: 'moon',
    name: '흡수의 일격',
    rest: {
      p10: [{ label: '공격 적중 시 생명력 2,000 회복(20초에 1회)' }],
      p14: [{ label: '적에게 주는 피해', value: '+0.5%' }],
      p17: [{ label: '적에게 주는 피해', value: '+1%', ancient: '+2%' }, { label: '생명력 회복', value: '+1,000', ancient: '+2,000' }],
      p18: [{ label: '적에게 주는 피해', value: '+0.16%' }],
    },
  },
  {
    id: 'crushing',
    slot: 'moon',
    name: '부수는 일격',
    p14: { critRate: 0.65 },
    p17: { critRate: [1.3, 2.6] },
    p18: { critRate: 0.21 },
    rest: {
      p10: [{ label: '부위 파괴 1레벨 공격(30초에 1회)' }],
      p17: [{ label: '부위 파괴 재발동 대기시간', value: '−10초', ancient: '−15초' }],
    },
  },
  {
    id: 'brand-mark',
    slot: 'moon',
    name: '낙인의 흔적',
    rest: {
      p10: [{ label: '낙인 대상이 받는 피해(15초)', value: '+0.1%' }],
      p14: [{ label: '낙인력', value: '+1.2%' }],
      p17: [{ label: '낙인력', value: '+2.4%', ancient: '+3.6%' }, { label: '낙인 대상이 받는 피해', value: '+0.2%', ancient: '+0.4%' }],
      p18: [{ label: '낙인력', value: '+0.4%' }],
    },
  },
  {
    id: 'steel-mark',
    slot: 'moon',
    name: '강철의 흔적',
    rest: {
      p10: [{ label: '대상의 방어력(6초)', value: '−0.2%' }],
      p14: [{ label: '자신의 방어력', value: '+1.2%' }],
      p17: [{ label: '자신의 방어력', value: '+2.4%', ancient: '+3.6%' }, { label: '대상의 방어력', value: '−0.4%', ancient: '−0.8%' }],
      p18: [{ label: '자신의 방어력', value: '+0.4%' }],
    },
  },
  // 대상이 자신과 파티원에게 입는 치명타 피해량 — 치명타 시 피해와 같은 자리에 더한다.
  {
    id: 'deadly-mark',
    slot: 'moon',
    name: '치명적인 흔적',
    p10: { critHit: 0.3 },
    p17: { critHit: [0.6, 1.2] },
    rest: {
      p14: [{ label: '무력화 피해량', value: '+2%' }],
      p17: [{ label: '무력화 피해량', value: '+4%', ancient: '+6%' }],
      p18: [{ label: '무력화 피해량', value: '+0.6%' }],
    },
  },

  {
    id: 'attack',
    slot: 'star',
    name: '공격',
    rest: {
      p10: [{ label: '공격력', value: '+900' }],
      p14: [{ label: '공격력', value: '+0.55%' }],
      p17: [{ label: '공격력', value: '+1.1%', ancient: '+1.65%' }, { label: '공격력', value: '+1,800', ancient: '+2,700' }],
      p18: [{ label: '공격력', value: '+0.16%' }],
    },
  },
  {
    id: 'weapon',
    slot: 'star',
    name: '무기',
    rest: {
      p10: [{ label: '무기 공격력', value: '+1,300' }],
      p14: [{ label: '무기 공격력', value: '+0.75%' }],
      p17: [{ label: '무기 공격력', value: '+1.5%', ancient: '+2.25%' }, { label: '무기 공격력', value: '+2,600', ancient: '+3,900' }],
      p18: [{ label: '무기 공격력', value: '+0.23%' }],
    },
  },
  {
    id: 'salvation',
    slot: 'star',
    name: '구원',
    rest: {
      p10: [{ label: '아군 회복 효과', value: '+1.2%' }],
      p14: [{ label: '아군 보호막 효과', value: '+1.2%' }],
      p17: [{ label: '아군 회복 효과', value: '+2.4%', ancient: '+3.6%' }, { label: '아군 보호막 효과', value: '+2.4%', ancient: '+3.6%' }],
      p18: [{ label: '아군 회복 · 보호막 효과', value: '+0.4%' }],
    },
  },
  {
    id: 'life',
    slot: 'star',
    name: '생명',
    rest: {
      p10: [{ label: '체력', value: '+420' }],
      p14: [{ label: '최대 생명력', value: '+900' }],
      p17: [{ label: '최대 생명력', value: '+1,800', ancient: '+2,700' }, { label: '체력', value: '+840', ancient: '+1,260' }],
      p18: [{ label: '체력', value: '+140' }],
    },
  },
  {
    id: 'speed',
    slot: 'star',
    name: '속도',
    p10: { atkSpeed: 0.9 },
    p14: { moveSpeed: 0.9 },
    p17: { atkSpeed: [1.8, 2.7], moveSpeed: [1.8, 2.7] },
    p18: { atkSpeed: 0.3, moveSpeed: 0.3 },
  },
  {
    id: 'defense',
    slot: 'star',
    name: '방어',
    rest: {
      p10: [{ label: '물리 방어력', value: '+750' }],
      p14: [{ label: '마법 방어력', value: '+750' }],
      p17: [{ label: '물리 방어력', value: '+1,500', ancient: '+2,250' }, { label: '마법 방어력', value: '+1,500', ancient: '+2,250' }],
      p18: [{ label: '물리 · 마법 방어력', value: '+250' }],
    },
  },
];

/** 계산에 들어가는 코어인가 — 치명타나 속도가 붙어 있는가. */
export const coreCounts = (def: CoreDef): boolean => [def.p10, def.p14, def.p17, def.p18].some((step) => step != null);

export const coreOf = (id: CoreId | null): CoreDef | null => CORES.find((item) => item.id === id) ?? null;

/** 처음 값 — 셋 다 '없음'. 등급과 포인트는 계산에 들어가는 코어를 골랐을 때 보일 값이다. */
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
  /** 같은 포인트에서 붙지만 계산에 안 넣는 것. */
  rest: { label: string; value: string }[];
}

/**
 * 포인트마다 더해지는 것. 18 · 19 · 20P는 값이 같아 한 줄로 묶는다 — value는 1P에 한 번씩이다.
 * setting이 null이면 등급도 포인트도 안 고른 것(계산에 안 들어가는 코어)이다: 고대 값을 괄호에 같이 적고, 닿은 포인트가 없다.
 */
export function coreSteps(def: CoreDef, setting: CoreSetting | null): CoreStep[] {
  const at = setting?.grade === 'ancient' ? 1 : 0;
  const points = setting?.points ?? 0;
  const text = (item: CoreRest): { label: string; value: string } => {
    if (item.value == null || item.ancient == null) return { label: item.label, value: item.value ?? '' };
    if (!setting) return { label: item.label, value: `${item.value} (고대 ${item.ancient})` };
    return { label: item.label, value: at === 1 ? item.ancient : item.value };
  };
  const list = (source: Partial<Record<CoreTarget, number | readonly [number, number]>> | undefined) =>
    TARGETS.flatMap((target) => {
      const value = source?.[target];
      if (value == null) return [];
      return [{ target, value: typeof value === 'number' ? value : value[at] }];
    });
  return [
    { label: '10P', reached: points >= 10, values: list(def.p10), rest: (def.rest?.p10 ?? []).map(text) },
    { label: '14P', reached: points >= 14, values: list(def.p14), rest: (def.rest?.p14 ?? []).map(text) },
    { label: '17P', reached: points >= 17, values: list(def.p17), rest: (def.rest?.p17 ?? []).map(text) },
    { label: '18 · 19 · 20P', reached: points >= 18, values: list(def.p18), rest: (def.rest?.p18 ?? []).map(text) },
  ].filter((step) => step.values.length > 0 || step.rest.length > 0);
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
