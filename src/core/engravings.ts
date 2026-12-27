// 각인 표 — SPEC.md 7장.
//
// 효과 하나는 lo(유물 0단계) · hi(유물 4단계) · slot(칸 1~7단계의 추가분)을 든다.
//
//   값(유물 단계 k, 칸 단계 L) = lo + (hi − lo) × k / 4 + slot[L − 1]
//
// 수치의 출처는 2026-12-25 게임 안 각인 툴팁이다. 툴팁이 '기본 · 유물 단계별 추가 ·
// 각인 슬롯 업그레이드 효과'를 따로 적어 준다. 아래 각인 스물을 전부 직접 봤다.
//
// 칸 수치는 옛 어빌리티 스톤 Lv.4 값을 8등분해 7단계까지 쓴 것이고, 게임이 0.05(중첩형은
// 0.01) 단위로 반올림해 적는다. 그래서 직선이 아닌 표가 있다 — 적힌 값을 그대로 옮긴다.
//
// 딜 각인은 누구나 유물 0단계로 갖고 있다. 그래서 목록은 처음부터 전부 깔려 있고,
// 사용자는 쓸지 말지와 유물 단계만 정한다. 툴팁에 "어떤 공격에만"이라는 조건이 적힌
// 각인은 그 공격의 딜 비중(또는 그 상태의 유지율)을 받는다.
import { BOOK_MAX } from './constants';
import type { EngravingSetting } from './types';

export type EffectTarget =
  | 'dealt'
  | 'atkSpeed'
  | 'moveSpeed'
  | 'bothSpeed'
  | 'attackPower'
  | 'critRate'
  | 'critDamage'
  | 'raid'
  | 'cooldown';

export interface EngravingEffect {
  target: EffectTarget;
  lo: number;
  hi: number;
  /** 칸 1~7단계의 추가분. 칸 강화가 이 효과를 안 올리면 비어 있다. */
  slot: readonly number[];
  /** 조건이 맞는 딜에만 붙는다 — 값 전체에 비중을 곱한다. */
  cond?: boolean;
  /** 조건이 맞을 때만 더 붙는 몫 — 비중을 곱해 더한다. 대가 각인의 방향 성공 시 15%. */
  condAdd?: number;
}

/**
 * 상시 · 스킬 조건 · 방향 조건 · 상태 조건 · 기타. 가운데 셋은 비중 칸이 있다.
 * 기타는 딜 각인으로 치지 않는 것이다 — 후보로 탐색하지 않고, 사용자가 고정했을 때만 계산에 든다.
 */
export type EngravingGroup = 'always' | 'skill' | 'direction' | 'state' | 'other';

export interface EngravingDef {
  id: string;
  name: string;
  short: string;
  group: EngravingGroup;
  effects: EngravingEffect[];
}

export const GROUP_ORDER: readonly EngravingGroup[] = ['always', 'skill', 'direction', 'state', 'other'];

/** 묶음 이름과, 비중 칸에 적는 것. */
export const GROUP_LABEL: Record<EngravingGroup, { name: string; share: string }> = {
  always: { name: '상시', share: '' },
  skill: { name: '스킬 조건', share: '그 스킬의 딜 비중' },
  direction: { name: '방향 조건', share: '그 방향의 딜 비중' },
  state: { name: '상태 조건', share: '유지율' },
  other: { name: '기타', share: '' },
};

const NONE: readonly number[] = [];
/** 옛 스톤 6.00 계열 — 단계당 0.75. */
const SLOT_075: readonly number[] = [0.75, 1.5, 2.25, 3, 3.75, 4.5, 5.25];
/** 옛 스톤 5.40 계열 — 대가 둘. */
const SLOT_MASTER: readonly number[] = [0.7, 1.35, 2.05, 2.7, 3.4, 4.05, 4.75];
/** 옛 스톤 15.00 계열 — 예리한 둔기 · 돌격대장. */
const SLOT_15: readonly number[] = [1.9, 3.75, 5.65, 7.5, 9.4, 11.25, 13.15];
/** 아드레날린 — 중첩당 0.12 · 0.24 · 0.36 · 0.48 · 0.59 · 0.71 · 0.83에 6중첩. */
const SLOT_ADRENALINE: readonly number[] = [0.72, 1.44, 2.16, 2.88, 3.54, 4.26, 4.98];
/** 시선 집중. */
const SLOT_SIGHT: readonly number[] = [1, 2, 3, 4, 5, 6, 7];
/** 에테르 포식자 — 중첩당 0.03 · 0.05 · 0.08 · 0.10 · 0.13 · 0.15 · 0.18에 30중첩. */
const SLOT_ETHER: readonly number[] = [0.9, 1.5, 2.4, 3, 3.9, 4.5, 5.4];

const fx = (target: EffectTarget, lo: number, hi: number, slot: readonly number[] = NONE): EngravingEffect => ({
  target, lo, hi, slot,
});
const dealt = (lo: number, hi: number, slot: readonly number[] = SLOT_075) => [fx('dealt', lo, hi, slot)];
/** 조건이 맞는 딜에만 붙는 주는 피해. */
const partial = (lo: number, hi: number, slot: readonly number[] = SLOT_075): EngravingEffect[] => [
  { ...fx('dealt', lo, hi, slot), cond: true },
];
/** 대가 — 주는 피해 4.8~7.6%는 늘 붙고, 방향 성공 시의 15%만 비중을 탄다. */
const master = (): EngravingEffect[] => [{ ...fx('dealt', 4.8, 7.6, SLOT_MASTER), condAdd: 15 }];
const def = (id: string, name: string, short: string, group: EngravingGroup, effects: EngravingEffect[]): EngravingDef => ({
  id, name, short, group, effects,
});

export const ENGRAVINGS: readonly EngravingDef[] = [
  def('grudge', '원한', '원한', 'always', dealt(18, 21)),
  def('cursed-doll', '저주받은 인형', '저받', 'always', dealt(14, 17)),
  def('mass-increase', '질량 증가', '질증', 'always', [...dealt(16, 19), fx('atkSpeed', -10, -10)]),
  def('adrenaline', '아드레날린', '아드', 'always', [fx('attackPower', 5.4, 5.4, SLOT_ADRENALINE), fx('critRate', 14, 20)]),
  // dealt −2는 "일정 확률(10%)로 피해 20% 감소"의 기댓값이다.
  def('keen-blunt-weapon', '예리한 둔기', '예둔', 'always', [fx('critDamage', 44, 52, SLOT_15), fx('dealt', -2, -2)]),
  def('raid-captain', '돌격대장', '돌대', 'always', [fx('raid', 40, 48, SLOT_15)]),
  def('precise-dagger', '정밀 단도', '정단', 'always', [fx('critRate', 18, 21, SLOT_075), fx('critDamage', -6, -6)]),
  def('ether-predator', '에테르 포식자', '에포', 'always', [fx('attackPower', 12.6, 16.2, SLOT_ETHER)]),
  def('spirit-absorption', '정기 흡수', '정흡', 'always', [fx('bothSpeed', 13, 16, SLOT_075)]),

  def('mp-efficiency-increase', '마나 효율 증가', '마효', 'skill', partial(13, 16)),
  def('super-charge', '슈퍼 차지', '슈차', 'skill', partial(18, 21)),
  def('all-out-attack', '속전속결', '속속', 'skill', partial(18, 21)),
  def('sight-focus', '시선 집중', '시집', 'skill', partial(25, 30, SLOT_SIGHT)),

  def('hit-master', '타격의 대가', '타대', 'direction', partial(14, 17)),
  def('ambush-master', '기습의 대가', '기습', 'direction', master()),
  def('master-brawler', '결투의 대가', '결대', 'direction', master()),

  def('stabilized-status', '안정된 상태', '안상', 'state', partial(14, 17)),
  def('masters-tenacity', '달인의 저력', '달저', 'state', partial(14, 17)),
  def('barricade', '바리케이드', '바리', 'state', partial(14, 17)),
  // 이동기를 쓴 뒤 5초 동안만 붙는다 — 어떤 스킬이냐가 아니라 그 상태를 얼마나 유지하느냐다.
  def('propulsion', '추진력', '추진', 'state', partial(14, 17)),

  // 쿨감 각인. 딜 각인으로 치지 않아 후보에 넣지 않는다 — 쓰는 직업은 고정해서 본다.
  def('magick-stream', '마나의 흐름', '마흐', 'other', [fx('cooldown', 7, 10)]),
];

export const ENGRAVING_BY_ID: ReadonlyMap<string, EngravingDef> = new Map(ENGRAVINGS.map((e) => [e.id, e]));

/** 비중 칸이 있는 각인인가. */
export function hasShare(item: EngravingDef): boolean {
  return item.group !== 'always' && item.group !== 'other';
}

/** 후보로 둘 수 있는 각인인가. 기타 묶음은 고정 아니면 제외뿐이다. */
export function canBeCandidate(item: EngravingDef): boolean {
  return item.group !== 'other';
}

/**
 * 잘 안 쓰여서 처음부터 제외해 두는 각인. 쓰려면 역할을 후보로 바꾸면 된다.
 * 에테르 포식자 — 에테르를 주워 중첩을 쌓아야 해서 레이드에서 유지하기 어렵다.
 */
const OFF_BY_DEFAULT: ReadonlySet<string> = new Set(['ether-predator']);

/** 처음 열었을 때의 설정. 상시는 후보, 조건부는 비중 0(안 씀), 기타와 잘 안 쓰이는 것은 제외에서 시작한다. */
export function defaultSetting(item?: EngravingDef): EngravingSetting {
  const off = item != null && (!canBeCandidate(item) || OFF_BY_DEFAULT.has(item.id));
  return { book: 0, role: off ? 'excluded' : 'candidate', share: 0 };
}

export function settingOf(engravings: Record<string, EngravingSetting>, id: string): EngravingSetting {
  return engravings[id] ?? defaultSetting(ENGRAVING_BY_ID.get(id));
}

/**
 * 탐색에 넣을 각인인가. 제외한 것과, 조건부인데 비중이 0이라 아무 값도 못 내는 것은 뺀다.
 * 대가 둘은 비중이 0이어도 늘 붙는 몫이 있어 남는다.
 */
export function isUsable(item: EngravingDef, setting: EngravingSetting): boolean {
  if (setting.role === 'excluded') return false;
  if (setting.role === 'locked') return true;
  if (!canBeCandidate(item)) return false;
  const dead = item.effects.every((effect) => effect.cond === true);
  return !(dead && !(setting.share > 0));
}

export function engravingValue(effect: EngravingEffect, book: number, slotLevel: number, share = 100): number {
  const fromSlot = slotLevel > 0 ? (effect.slot[Math.round(slotLevel) - 1] ?? 0) : 0;
  const base = effect.lo + ((effect.hi - effect.lo) * book) / BOOK_MAX + fromSlot;
  const ratio = Math.min(100, Math.max(0, share)) / 100;
  return (effect.cond ? base * ratio : base) + (effect.condAdd ? effect.condAdd * ratio : 0);
}

export function engravingName(id: string): string {
  return ENGRAVING_BY_ID.get(id)?.name ?? id;
}

export function engravingShort(id: string): string {
  return ENGRAVING_BY_ID.get(id)?.short ?? id;
}
