// 요리 — SPEC.md 5.1. 한 번에 하나만 먹는다. 만찬과는 같이 걸린다.
import type { FoodId } from './types';

export interface FoodDef {
  id: FoodId;
  /** 고르는 단추의 글자. */
  label: string;
  /** 공격 속도 · 이동 속도 %. */
  atkSpeed: number;
  moveSpeed: number;
  /** 무기 공격력 %. 공격력은 무기 공격력의 제곱근을 따라간다. */
  weapon: number;
}

export const FOODS: readonly FoodDef[] = [
  { id: 'none', label: '없음', atkSpeed: 0, moveSpeed: 0, weapon: 0 },
  // 에아달린의 축복 · 베르닐 와인 — 둘 다 실링으로 산다.
  { id: 'atk3', label: '공속 3%', atkSpeed: 3, moveSpeed: 0, weapon: 0 },
  { id: 'move3', label: '이속 3%', atkSpeed: 0, moveSpeed: 3, weapon: 0 },
  // 명장 요리 — [진미] 1%, [특선] 2%.
  { id: 'weapon1', label: '무공 1%', atkSpeed: 0, moveSpeed: 0, weapon: 1 },
  { id: 'weapon2', label: '무공 2%', atkSpeed: 0, moveSpeed: 0, weapon: 2 },
];

export const foodOf = (id: FoodId | undefined): FoodDef => FOODS.find((item) => item.id === id) ?? FOODS[0];

/**
 * 무기 공격력 %가 공격력에 곱해지는 배수. 공격력 = √(힘민지 × 무기 공격력 ÷ 6)이라 제곱근만 남는다 —
 * 캐릭터의 스펙과 무관하다.
 */
export const weaponPower = (food: FoodDef): number => Math.sqrt(1 + food.weapon / 100);
