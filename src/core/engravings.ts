// 각인 표 — SPEC.md 7장.
//
// 효과 하나는 lo(유물 0단계) · hi(유물 4단계) · s7(칸 7단계의 추가분)을 든다.
//
//   값(각인 단계 k, 칸 단계 L) = lo + (hi − lo) × k / 4 + s7 × L / 7
//
// s7의 출처: 2026-12-24 공개 전투정보실에서 원한(+5.25) · 기습의 대가(+4.75) ·
// 아드레날린(중첩당 +0.83, 6중첩) · 예리한 둔기(+13.15) 넷을 실측했고, 나머지는 같은
// 계열의 값을 적었다. **칸 1~6단계는 직선 보간한 추정값이다** — 실제 표를 얻으면
// engravingValue를 표 조회로 바꾼다.
import { BOOK_MAX, SLOT_MAX } from './constants';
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
  s7: number;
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

const fx = (target: EffectTarget, lo: number, hi: number, s7 = 0): EngravingEffect => ({ target, lo, hi, s7 });
const dealt = (lo: number, hi: number, s7 = 5.25) => [fx('dealt', lo, hi, s7)];
const def = (id: string, name: string, short: string, effects: EngravingEffect[], dir?: Direction): EngravingDef =>
  dir ? { id, name, short, effects, dir } : { id, name, short, effects };

export const ENGRAVINGS: readonly EngravingDef[] = [
  def('grudge', '원한', '원한', dealt(18, 21)),
  def('cursed-doll', '저주받은 인형', '저받', dealt(14, 17)),
  def('hit-master', '타격의 대가', '타대', dealt(14, 17), 'none'),
  // 대가 둘은 "주는 피해 + 방향 성공 시 추가 피해"를 한 수치로 더해 적었다.
  def('ambush-master', '기습의 대가', '기습', dealt(19.8, 22.6, 4.75), 'back'),
  def('master-brawler', '결투의 대가', '결대', dealt(19.8, 22.6, 4.75), 'head'),
  def('mass-increase', '질량 증가', '질증', [...dealt(16, 19), fx('atkSpeed', -10, -10)]),
  def('adrenaline', '아드레날린', '아드', [fx('attackPower', 5.4, 5.4, 4.98), fx('critRate', 14, 20)]),
  // dealt −2는 "10% 확률로 피해 20% 감소"의 기댓값이다.
  def('keen-blunt-weapon', '예리한 둔기', '예둔', [fx('critDamage', 44, 52, 13.15), fx('dealt', -2, -2)]),
  def('raid-captain', '돌격대장', '돌대', [fx('raid', 40, 48, 13.2)]),
  def('precise-dagger', '정밀 단도', '정단', [fx('critRate', 18, 21, 5.25), fx('critDamage', -6, -6)]),
  def('stabilized-status', '안정된 상태', '안상', dealt(14, 17)),
  def('masters-tenacity', '달인의 저력', '달저', dealt(14, 17)),
  def('barricade', '바리케이드', '바리', dealt(14, 17)),
  def('propulsion', '추진력', '추진', dealt(14, 17)),
  def('all-out-attack', '속전속결', '속속', dealt(18, 21)),
  def('super-charge', '슈퍼 차지', '슈차', dealt(18, 21)),
  def('sight-focus', '시선 집중', '시집', dealt(25, 30, 7)),
  def('mp-efficiency-increase', '마나 효율 증가', '마효', [{ ...fx('dealt', 13, 16, 5.25), mana: true }]),
  def('ether-predator', '에테르 포식자', '에포', [fx('attackPower', 12.6, 16.2, 5.4)]),
  def('spirit-absorption', '정기 흡수', '정흡', [fx('bothSpeed', 13, 16, 5.25)]),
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
  return effect.lo + ((effect.hi - effect.lo) * book) / BOOK_MAX + (effect.s7 * slotLevel) / SLOT_MAX;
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
