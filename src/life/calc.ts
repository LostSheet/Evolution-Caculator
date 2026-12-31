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

/**
 * 같은 시간에 버는 골드 — 같은 처지(기운이 있을 때 · 없을 때)에서 정수를 안 살 때의 몇 배인가.
 * loss: 남는 골드가 음수라 배수로 못 적는다. null: 결정 값이나 기운이 0이라 셈이 안 된다.
 */
export type Pace = number | 'loss' | null;

export interface LifeRow {
  /** 물약을 사는가(기운이 없을 때). 아니면 있는 기운을 캔다(0골드). */
  potion: boolean;
  /** 정수를 사는가. */
  leap: boolean;
  /** 드는 크리스탈과 그 골드 값. */
  crystal: number;
  cost: number;
  /** 결정을 판 골드에서 산 값을 뺀 것. */
  left: number;
  /** 캐는 시간 — 정수 없이 캘 때가 1. */
  time: number;
  pace: Pace;
}

export interface LifeResult {
  /** 수수료를 뗀 결정 1개의 값. */
  net: number;
  /** 한 묶음 몫의 기운으로 얻는 결정 수와 그것을 판 골드. */
  bundleCrystals: number;
  earn: number;
  /** 기운이 있을 때(안 삼 · 정수), 없을 때(물약 · 물약 + 정수) 차례로 넷. */
  rows: LifeRow[];
  /**
   * 이득이 되는 선 — 입력한 기운(`energy`)에 결정이 이보다 많이 나와야 이득이다. 결정 값이나 기운이 0이면 null.
   * leap: 같은 시간에 버는 골드가 1배. potion · both: 산 값을 빼고 남는 골드가 0.
   */
  even: { leap: number | null; potion: number | null; both: number | null };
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
  const countable = input.energy > 0 && net > 0;

  const row = (potion: boolean, leap: boolean): LifeRow => {
    const crystal = (potion ? POTION_BUNDLE_CRYSTAL : 0) + (leap ? LEAP_BUNDLE_CRYSTAL : 0);
    const cost = goldOf(crystal, input.crystalGold);
    const left = earn - cost;
    const time = leap ? 0.5 : 1;
    // 견주는 것은 같은 처지의 정수 없는 줄이다. 물약값이 이미 나간 처지를 공짜 기운과 견주지 않는다.
    const base = potion ? earn - goldOf(POTION_BUNDLE_CRYSTAL, input.crystalGold) : earn;
    let pace: Pace = null;
    if (countable) pace = left < 0 || base <= 0 ? 'loss' : left / time / base;
    return { potion, leap, crystal, cost, left, time, pace };
  };

  // 한 묶음 몫을 본전으로 만드는 판 골드 → 그만한 결정 수 → 입력한 기운 몫으로.
  const scale = countable ? input.energy / BUNDLE_ENERGY / net : null;
  const leapCost = goldOf(LEAP_BUNDLE_CRYSTAL, input.crystalGold);
  const potionCost = goldOf(POTION_BUNDLE_CRYSTAL, input.crystalGold);

  return {
    net,
    bundleCrystals,
    earn,
    rows: [row(false, false), row(false, true), row(true, false), row(true, true)],
    even: {
      // 정수를 쓰면 시간이 절반이다. 남는 골드가 절반보다 많아야 같은 시간에 더 번다: earn − 정수값 = earn / 2.
      leap: scale == null ? null : 2 * leapCost * scale,
      potion: scale == null ? null : potionCost * scale,
      both: scale == null ? null : (potionCost + leapCost) * scale,
    },
  };
}
