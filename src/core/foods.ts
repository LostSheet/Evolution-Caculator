// 요리 — SPEC.md 5.1. 한 번에 하나만 먹는다. 만찬과는 같이 걸린다.
import type { Candidate, FoodChoice, FoodId, Preset } from './types';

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

/** 'auto'는 아직 정해지지 않은 것이라 없음으로 읽힌다 — 계산하기 전에 withFood나 settle로 정해 준다. */
export const foodOf = (id: FoodChoice | undefined): FoodDef => FOODS.find((item) => item.id === id) ?? FOODS[0];

/**
 * 탐색이 견줄 요리들. 요리를 정해 두었으면 그것 하나다.
 * 자동이면 무공 2% · 이속 3%를 견준다 — 무공 1%와 없음은 무공 2%에 늘 진다(다른 것이 다 같고 공격력만 낮다).
 * 공속 3%는 공격 속도가 딜이나 조건에 닿을 때만 넣는다: 공격 속도를 재료로 쓰는 속도 비례 줄이 켜져 있거나, 공속 최소 조건이 있을 때.
 */
export function foodsToTry(preset: Preset): FoodId[] {
  const choice = preset.buffs?.food ?? 'none';
  if (choice !== 'auto') return [foodOf(choice).id];
  const atkMatters = preset.cond?.atkMin != null || preset.rows.some((row) => row.on && row.kind === 'speed' && row.source === 'atkSpeed');
  return atkMatters ? ['weapon2', 'move3', 'atk3'] : ['weapon2', 'move3'];
}

/** 요리를 하나로 정한 프리셋. */
export const withFood = (preset: Preset, food: FoodId): Preset => (preset.buffs.food === food ? preset : { ...preset, buffs: { ...preset.buffs, food } });

/** 그 후보가 먹는 요리로 정한 프리셋 — 후보 하나를 재거나 풀어 적을 때 쓴다. */
export const settle = (preset: Preset, cand: Pick<Candidate, 'food'> | null): Preset => withFood(preset, cand?.food ?? foodsToTry(preset)[0]);

/**
 * 무기 공격력 %가 공격력에 곱해지는 배수. 공격력 = √(힘민지 × 무기 공격력 ÷ 6)이라 제곱근만 남는다 —
 * 캐릭터의 스펙과 무관하다.
 */
export const weaponPower = (food: FoodDef): number => Math.sqrt(1 + food.weapon / 100);
