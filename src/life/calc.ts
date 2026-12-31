// 생활 물약 · 정수 계산 — SPEC-life.md 3장. 순수 TS, React 무관.

/** 물약 1개가 채우는, 정수 1개가 덮는 생명의 기운. */
export const ITEM_ENERGY = 3000;
/** 로아샵이 파는 묶음의 개수. */
export const BUNDLE_COUNT = 10;
/** 한 묶음 몫의 생명의 기운 — 표의 기준. */
export const BUNDLE_ENERGY = ITEM_ENERGY * BUNDLE_COUNT;
/** 로아샵 값(크리스탈)과 주간 구매 횟수. */
export const POTION_BUNDLE_CRYSTAL = 230;
export const LEAP_BUNDLE_CRYSTAL = 100;
export const POTION_WEEKLY = 3;
export const LEAP_WEEKLY = 10;
/** 거래소의 묶음 — 생명의 결정은 100개씩 판다. 화폐 거래소의 크리스탈도 100개가 단위다. */
export const MARKET_BUNDLE = 100;
/** 거래소 수수료(%). 묶음마다 올림한다. */
export const FEE_PERCENT = 5;

export interface LifeInput {
  /** 크리스탈 100개의 골드 값. */
  crystalGold: number;
  /** 생명의 결정 100개의 거래소 값. */
  crystalPrice: number;
  /** 획득량의 기준 — 생명의 기운 이만큼을 태우면 */
  energy: number;
  /** 생명의 결정을 이만큼 얻는다. */
  crystals: number;
}

/** 획득량의 처음 값 — 채광 실측(2026-12-31, 기운 63,417에 결정 11,040개). */
export const YIELD_DEFAULT = { energy: 10000, crystals: 1700 } as const;

export const LIFE_DEFAULT: LifeInput = { crystalGold: 10000, crystalPrice: 586, ...YIELD_DEFAULT };

export interface LifeRow {
  /** 기운을 물약으로 사는가. 아니면 가진 기운이다(0골드). */
  potion: boolean;
  /** 정수를 쓰는가. */
  leap: boolean;
  /** 드는 크리스탈과 그 골드 값. */
  crystal: number;
  cost: number;
  /** 결정을 판 돈에서 구매값을 뺀 것. */
  left: number;
  /** 캐는 시간 — 정수 없이 캘 때가 1. */
  time: number;
  /** 같은 시간에 남는 골드 — 가진 기운을 정수 없이 캘 때가 1. 버는 돈이 없으면 null. */
  rate: number | null;
}

export interface LifeResult {
  /** 수수료를 뗀 결정 1개의 값. */
  net: number;
  /** 한 묶음 몫의 기운으로 얻는 결정 수와 그것을 판 돈. */
  bundleCrystals: number;
  earn: number;
  rows: LifeRow[];
  /**
   * 본전 획득량 — 입력한 기운(`energy`)에 결정이 이만큼 나오면 본전이다. 결정 값이 0이면 null.
   * leap: 정수를 써도 시간당 수익이 그대로(×1.00). potion: 물약을 사서 캐면 남는 골드가 0.
   */
  even: { leap: number | null; potion: number | null };
}

/** 거래소 수수료 — 묶음 값의 5%, 올림, 적어도 1골드. */
export function feeOf(price: number): number {
  if (!(price > 0)) return 0;
  return Math.max(1, Math.ceil((price * FEE_PERCENT) / 100));
}

/** 크리스탈 값을 골드로. */
export function goldOf(crystal: number, crystalGold: number): number {
  return (crystal * Math.max(0, crystalGold)) / MARKET_BUNDLE;
}

export function evaluate(input: LifeInput): LifeResult {
  const price = Math.max(0, input.crystalPrice);
  const net = Math.max(0, price - feeOf(price)) / MARKET_BUNDLE;
  const perEnergy = input.energy > 0 ? Math.max(0, input.crystals) / input.energy : 0;
  const bundleCrystals = BUNDLE_ENERGY * perEnergy;
  const earn = bundleCrystals * net;

  const row = (potion: boolean, leap: boolean): LifeRow => {
    const crystal = (potion ? POTION_BUNDLE_CRYSTAL : 0) + (leap ? LEAP_BUNDLE_CRYSTAL : 0);
    const cost = goldOf(crystal, input.crystalGold);
    const left = earn - cost;
    const time = leap ? 0.5 : 1;
    return { potion, leap, crystal, cost, left, time, rate: earn > 0 ? left / earn / time : null };
  };

  // 한 묶음 몫을 본전으로 만드는 판 돈 → 그만한 결정 수 → 입력한 기운 몫으로.
  const scale = input.energy > 0 && net > 0 ? input.energy / BUNDLE_ENERGY / net : null;
  const leapCost = goldOf(LEAP_BUNDLE_CRYSTAL, input.crystalGold);
  const potionCost = goldOf(POTION_BUNDLE_CRYSTAL, input.crystalGold);

  return {
    net,
    bundleCrystals,
    earn,
    rows: [row(false, false), row(false, true), row(true, false), row(true, true)],
    even: {
      // 정수를 쓰면 시간이 절반이다. 남는 돈이 절반보다 많아야 시간당 수익이 오른다: earn − 정수값 = earn / 2.
      leap: scale == null ? null : 2 * leapCost * scale,
      potion: scale == null ? null : potionCost * scale,
    },
  };
}
