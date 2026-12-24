import type { Stat, Supporter } from './types';

/** 치명 1당 치명타 적중률 %. */
export const CRIT_PER_STAT = 0.03579099;
/** 신속 1당 공격·이동 속도 %. */
export const SPEED_PER_SWIFT = 0.0171791;
/** 신속 1당 쿨타임 감소 %. */
export const CDR_PER_SWIFT = 0.0214739;
/** 기량 1당 적에게 주는 피해 %. 게임 표기는 100당 2.86%. */
export const DEALT_PER_PROW = 0.0286;

export const STAT_PER_POINT = 100;
export const PET_STAT = 160;
export const POINT_TOTAL = 32;
export const POINT_MAX = 16;
/** 공격·이동 속도 증가량 상한 %. */
export const SPEED_CAP = 40;
export const BASE_CRIT_DAMAGE = 200;
/** 치적 시너지 한 개(치명타 저항 감소)가 올려 주는 치명타 적중률 %. */
export const CRIT_SYNERGY = 9;
/** 치명타 시 피해 시너지 한 개(치명타 공격에 받는 피해 증가) %. 2부에서도 8%다. */
export const CRIT_HIT_SYNERGY = 8;
/** 시너지 한 종류를 줄 수 있는 사람 수 — 파티가 넷이다. */
export const SYNERGY_MAX = 4;

/**
 * 서포터가 주는 것 가운데 특성·각인의 순위를 바꾸는 것만.
 *
 * - 파티 서포터(바드 · 도화가 · 홀리나이트 · 발키리): 2부에서 넷 다 같은 지원 효과를 받았다 —
 *   전투 중 3분간 공격 및 이동 속도 9%. 사실상 늘 걸려 있다.
 * - 동료 에아달린 '찬란한 축복': 40초간 공격 속도 20% · 이동 속도 10%, 치명타 저항 9% 감소(재사용 17초).
 * - 동료 아자키엘 '천공의 율법': 36초간 공격·이동 속도 10%, 딜러의 공격력 7%(재사용 12초).
 */
export const SUPPORTERS: Record<Supporter, { label: string; atk: number; move: number; attack: number; crit: boolean }> = {
  none: { label: '없음', atk: 0, move: 0, attack: 0, crit: false },
  party: { label: '파티 서포터', atk: 9, move: 9, attack: 0, crit: false },
  eadalin: { label: '동료 에아달린', atk: 20, move: 10, attack: 0, crit: true },
  azakiel: { label: '동료 아자키엘', atk: 10, move: 10, attack: 7, crit: false },
};

export const SLOT_COUNT = 5;
export const SLOT_MAX = 7;
export const BOOK_MAX = 4;

export const STATS: readonly Stat[] = ['crit', 'spec', 'swift', 'prow'];

export const STAT_LABEL: Record<Stat, string> = {
  crit: '치명',
  spec: '특화',
  swift: '신속',
  prow: '기량',
};

export const STAT_SHORT: Record<Stat, string> = {
  crit: '치',
  spec: '특',
  swift: '신',
  prow: '기',
};
