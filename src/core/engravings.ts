// 각인 표 — SPEC.md 7장.
//
// 효과 하나는 lo(유물 0단계) · hi(유물 4단계) · slot(칸 1~7단계의 추가분)을 든다.
//
//   값(유물 단계 k, 칸 단계 L) = lo + (hi − lo) × k / 4 + slot[L − 1]
//
// 수치의 출처는 2026-12-25 게임 안 각인 툴팁이다. 툴팁이 '기본 · 유물 단계별 추가 ·
// 각인 슬롯 업그레이드 효과'를 따로 적어 준다. 직접 본 각인은 열다섯 —
// 원한 · 마나 효율 증가 · 달인의 저력 · 저주받은 인형 · 정밀 단도 · 타격의 대가 ·
// 안정된 상태 · 질량 증가 · 아드레날린 · 돌격대장 · 기습의 대가 · 결투의 대가 · 예리한 둔기 ·
// 속전속결 · 슈퍼 차지.
//
// 칸 수치는 옛 어빌리티 스톤 Lv.4 값을 8등분해 7단계까지 쓴 것이고, 게임이 0.05(중첩형은
// 0.01) 단위로 반올림해 적는다. 그래서 직선이 아닌 표가 있다 — 적힌 값을 그대로 옮긴다.
// 못 본 각인(바리케이드 · 추진력 · 시선 집중 · 에테르 포식자 · 정기 흡수)은 같은 규칙으로
// 채운 추정값이다.
import { BOOK_MAX } from './constants';
import type { Direction } from './types';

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
  /** 마나를 쓰는 스킬에만 붙는다 — 마나 스킬 딜 비중만큼만 센다. */
  mana?: boolean;
}

export interface EngravingDef {
  id: string;
  name: string;
  short: string;
  effects: EngravingEffect[];
  /** 이 방향일 때만 쓸 수 있다. */
  dir?: Direction;
}

const NONE: readonly number[] = [];
/** 옛 스톤 6.00 계열 — 단계당 0.75. */
const SLOT_075: readonly number[] = [0.75, 1.5, 2.25, 3, 3.75, 4.5, 5.25];
/** 옛 스톤 5.40 계열 — 대가 둘. */
const SLOT_MASTER: readonly number[] = [0.7, 1.35, 2.05, 2.7, 3.4, 4.05, 4.75];
/** 옛 스톤 15.00 계열 — 예리한 둔기 · 돌격대장. */
const SLOT_15: readonly number[] = [1.9, 3.75, 5.65, 7.5, 9.4, 11.25, 13.15];
/** 아드레날린 — 중첩당 0.12 · 0.24 · 0.36 · 0.48 · 0.59 · 0.71 · 0.83에 6중첩. */
const SLOT_ADRENALINE: readonly number[] = [0.72, 1.44, 2.16, 2.88, 3.54, 4.26, 4.98];
/** 추정 — 시선 집중(옛 스톤 8.00). */
const SLOT_SIGHT: readonly number[] = [1, 2, 3, 4, 5, 6, 7];
/** 추정 — 에테르 포식자(중첩당 옛 스톤 0.20, 30중첩). */
const SLOT_ETHER: readonly number[] = [0.9, 1.5, 2.4, 3, 3.9, 4.5, 5.4];

const fx = (target: EffectTarget, lo: number, hi: number, slot: readonly number[] = NONE): EngravingEffect => ({
  target, lo, hi, slot,
});
const dealt = (lo: number, hi: number, slot: readonly number[] = SLOT_075) => [fx('dealt', lo, hi, slot)];
const def = (id: string, name: string, short: string, effects: EngravingEffect[], dir?: Direction): EngravingDef =>
  dir ? { id, name, short, effects, dir } : { id, name, short, effects };

export const ENGRAVINGS: readonly EngravingDef[] = [
  def('grudge', '원한', '원한', dealt(18, 21)),
  def('cursed-doll', '저주받은 인형', '저받', dealt(14, 17)),
  def('hit-master', '타격의 대가', '타대', dealt(14, 17), 'none'),
  // 대가 둘은 "주는 피해 4.8~7.6% + 방향 성공 시 추가 15%"를 한 수치로 더해 적었다.
  // 유물 단계와 칸 강화는 앞쪽(주는 피해)만 올린다.
  def('ambush-master', '기습의 대가', '기습', dealt(19.8, 22.6, SLOT_MASTER), 'back'),
  def('master-brawler', '결투의 대가', '결대', dealt(19.8, 22.6, SLOT_MASTER), 'head'),
  def('mass-increase', '질량 증가', '질증', [...dealt(16, 19), fx('atkSpeed', -10, -10)]),
  def('adrenaline', '아드레날린', '아드', [fx('attackPower', 5.4, 5.4, SLOT_ADRENALINE), fx('critRate', 14, 20)]),
  // dealt −2는 "일정 확률(10%)로 피해 20% 감소"의 기댓값이다.
  def('keen-blunt-weapon', '예리한 둔기', '예둔', [fx('critDamage', 44, 52, SLOT_15), fx('dealt', -2, -2)]),
  def('raid-captain', '돌격대장', '돌대', [fx('raid', 40, 48, SLOT_15)]),
  def('precise-dagger', '정밀 단도', '정단', [fx('critRate', 18, 21, SLOT_075), fx('critDamage', -6, -6)]),
  def('stabilized-status', '안정된 상태', '안상', dealt(14, 17)),
  def('masters-tenacity', '달인의 저력', '달저', dealt(14, 17)),
  def('barricade', '바리케이드', '바리', dealt(14, 17)),
  def('propulsion', '추진력', '추진', dealt(14, 17)),
  def('all-out-attack', '속전속결', '속속', dealt(18, 21)),
  def('super-charge', '슈퍼 차지', '슈차', dealt(18, 21)),
  def('sight-focus', '시선 집중', '시집', dealt(25, 30, SLOT_SIGHT)),
  def('mp-efficiency-increase', '마나 효율 증가', '마효', [{ ...fx('dealt', 13, 16, SLOT_075), mana: true }]),
  def('ether-predator', '에테르 포식자', '에포', [fx('attackPower', 12.6, 16.2, SLOT_ETHER)]),
  def('spirit-absorption', '정기 흡수', '정흡', [fx('bothSpeed', 13, 16, SLOT_075)]),
  def('magick-stream', '마나의 흐름', '마흐', [fx('cooldown', 7, 10)]),
  // 효과 없는 각인 — 자리만 차지한다.
  def('awakening', '각성', '각성', []),
  def('necromancy', '강령술', '강령', []),
  def('fortified-shield', '강화 방패', '강방', []),
  def('drops-of-ether', '구슬동자', '구동', []),
  def('strong-will', '굳은 의지', '굳의', []),
  def('vital-point-hit', '급소 타격', '급타', []),
  def('emergency-rescue', '긴급 구조', '긴구', []),
  def('lightning-fury', '번개의 분노', '번분', []),
  def('broken-bone', '부러진 뼈', '부뼈', []),
  def('fortitude', '불굴', '불굴', []),
  def('divine-protection', '여신의 가호', '여가', []),
  def('crisis-evasion', '위기 모면', '위모', []),
  def('expert', '전문의', '전문', []),
  def('heavy-armor', '중갑 착용', '중갑', []),
  def('max-mp-increase', '최대 마나 증가', '최마', []),
  def('master-of-escape', '탈출의 명수', '탈명', []),
  def('explosive-expert', '폭발물 전문가', '폭전', []),
];

export const ENGRAVING_BY_ID: ReadonlyMap<string, EngravingDef> = new Map(ENGRAVINGS.map((e) => [e.id, e]));

export function engravingValue(effect: EngravingEffect, book: number, slotLevel: number): number {
  const fromSlot = slotLevel > 0 ? (effect.slot[Math.round(slotLevel) - 1] ?? 0) : 0;
  return effect.lo + ((effect.hi - effect.lo) * book) / BOOK_MAX + fromSlot;
}

/** 방향이 맞는가. 방향 칸이 없는 각인은 언제나 맞다. */
export function directionFits(id: string, direction: Direction): boolean {
  const dir = ENGRAVING_BY_ID.get(id)?.dir;
  return !dir || dir === direction;
}

export function engravingName(id: string): string {
  return ENGRAVING_BY_ID.get(id)?.name ?? id;
}

export function engravingShort(id: string): string {
  return ENGRAVING_BY_ID.get(id)?.short ?? id;
}
