import type { Stat } from './types';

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
/** 서포터가 주는 공격·이동 속도 %. */
export const SUPPORT_SPEED = 9;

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
