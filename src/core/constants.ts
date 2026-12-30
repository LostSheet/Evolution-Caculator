import type { Row, Stat, SupportBuff, SupportSpecs, SupporterId } from './types';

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
/** 계수 — 아무것도 없을 때의 한 방을 이만큼으로 본다. */
export const COEF_UNIT = 1000;
/** 공격·이동 속도 증가량 상한 %. */
export const SPEED_CAP = 40;
export const BASE_CRIT_DAMAGE = 200;
/** 치적 시너지 한 개(치명타 저항 감소)가 올려 주는 치명타 적중률 %. */
export const CRIT_SYNERGY = 9;
/** 치명타 시 피해 시너지 한 개(치명타 공격에 받는 피해 증가) %. 2부에서도 8%다. */
export const CRIT_HIT_SYNERGY = 8;
/** 시너지 한 종류를 줄 수 있는 사람 수 — 파티가 넷이다. */
export const SYNERGY_MAX = 4;

export const SUPPORTER_IDS: readonly SupporterId[] = ['bard', 'holyknight', 'valkyrie', 'artist', 'eadalin', 'azakiel'];

export const SUPPORTER_LABEL: Record<SupporterId, string> = {
  bard: '바드',
  holyknight: '홀리나이트',
  valkyrie: '발키리',
  artist: '도화가',
  eadalin: '에아달린',
  azakiel: '아자키엘',
};

/** 사람이 하는 서포터 직업. 나머지 둘은 동료다. */
export const HUMAN_SUPPORTERS: readonly SupporterId[] = ['bard', 'holyknight', 'valkyrie', 'artist'];

/** 가중치의 위 끝. */
export const WEIGHT_MAX = 9;

const buff = (id: string, label: string, atk: number, move: number, attack: number, crit: number, rate: number): SupportBuff => ({
  id,
  label,
  atk,
  move,
  attack,
  crit,
  rate,
});

/** 2부에서 서포터 직업 넷이 같이 받은 지원 효과 — 전투 중 3분간 공격 및 이동 속도 9%. 사실상 늘 걸려 있다. */
const common = (): SupportBuff => buff('common', '지원 효과', 9, 9, 0, 0, 100);

/**
 * 서포터가 주는 것 가운데 특성·각인의 순위를 바꾸는 것만 — 공격 속도 · 이동 속도 · 공격력 · 치명타 적중률.
 * 화면에서 고칠 수 있고, 여기 값은 처음 깔리는 값이다.
 *
 * 유효율은 전투 분석기의 그 값이다. 처음 값은 **확실한 것만** 켠다:
 * - 지속이 재사용보다 길어 늘 걸려 있는 버프는 100.
 * - 저무는 달은 90 — 전투 분석기로 잰 글들에서 널리 알려진 값이다.
 * - 나머지 짧은 버프는 0. 잰 자료가 없다. 쿨타임으로 셈한 가동률(RATE_GUESS)은 사용자가 고를 때만 채운다.
 *
 * - 바드 '천상의 연주': 8초간 공격 속도 8%(재사용 27초).
 * - 홀리나이트 '천상의 축복': 8초간 공격 속도 8%(재사용 30초). '신성한 보호'의 가벼운 발걸음: 10초간 이동 속도 24.6%(재사용 30초).
 * - 발키리 '숭고한 도약': 8초간 공격 속도 8%(재사용 36초). '빛의 해방': 60초간 이동 속도 8%.
 * - 도화가 '난치기': 밟고 있는 동안 공격 속도 8%(길어야 6초, 재사용 24초). '저무는 달': 10초간 이동 속도 10%.
 * - 동료 에아달린 '찬란한 축복': 40초간 공격 속도 20% · 이동 속도 10%, 치명타 저항 9% 감소(재사용 17초).
 * - 동료 아자키엘 '천공의 율법': 36초간 공격·이동 속도 10%, 딜러의 공격력 7%(재사용 12초).
 */
export function defaultSupports(): SupportSpecs {
  return {
    bard: [common(), buff('heavenly-tune', '천상의 연주', 8, 0, 0, 0, 0)],
    holyknight: [common(), buff('heavenly-blessing', '천상의 축복', 8, 0, 0, 0, 0), buff('holy-protection', '신성한 보호', 0, 24.6, 0, 0, 0)],
    valkyrie: [common(), buff('sublime-leap', '숭고한 도약', 8, 0, 0, 0, 0), buff('light-release', '빛의 해방', 0, 8, 0, 0, 100)],
    artist: [common(), buff('orchid', '난치기', 8, 0, 0, 0, 0), buff('setting-moon', '저무는 달', 0, 10, 0, 0, 90)],
    eadalin: [buff('radiant-blessing', '찬란한 축복', 20, 10, 0, 9, 100)],
    azakiel: [buff('sky-law', '천공의 율법', 10, 10, 7, 0, 100)],
  };
}

/**
 * 짧은 버프의 가동률 % — 서포터의 쿨감을 50%로 보고 `지속 ÷ (재사용 × 0.5)`로 셈한 값이다.
 * 잰 유효율이 아니라서 처음에는 쓰지 않는다(유효율 0). 화면의 체크로 한 번에 채우거나 비운다.
 * 난치기는 밟고 있어야 받으니 이 값이 위쪽 끝이다.
 */
export const RATE_GUESS: Partial<Record<SupporterId, Record<string, number>>> = {
  bard: { 'heavenly-tune': 59 },
  holyknight: { 'heavenly-blessing': 53, 'holy-protection': 67 },
  valkyrie: { 'sublime-leap': 44 },
  artist: { orchid: 50 },
};

/** 짧은 버프의 유효율을 가동률로 채우거나(on) 0으로 비운다. 다른 숫자는 건드리지 않는다. */
export function applyRateGuess(specs: SupportSpecs, on: boolean): SupportSpecs {
  const out = {} as SupportSpecs;
  for (const id of SUPPORTER_IDS) {
    const guess = RATE_GUESS[id];
    out[id] = specs[id].map((item) => (guess && item.id in guess ? { ...item, rate: on ? guess[item.id] : 0 } : item));
  }
  return out;
}

/** 짧은 버프의 유효율이 전부 가동률 그대로인가. */
export function usesRateGuess(specs: SupportSpecs): boolean {
  return SUPPORTER_IDS.every((id) => {
    const guess = RATE_GUESS[id];
    return !guess || specs[id].every((item) => !(item.id in guess) || item.rate === guess[item.id]);
  });
}

/** 가중치를 전부 0으로 — 서포터 없이. */
export function noWeights(): Record<SupporterId, number> {
  return { bard: 0, holyknight: 0, valkyrie: 0, artist: 0, eadalin: 0, azakiel: 0 };
}

export const SLOT_COUNT = 5;
export const SLOT_MAX = 7;
export const BOOK_MAX = 4;

export const STATS: readonly Stat[] = ['crit', 'spec', 'swift', 'prow'];

/**
 * 포인트를 안 준 특성 수치의 처음 값. 캐릭터가 달라도 같고(계정 공용), 쓰는 사람이 화면에서 고친다.
 */
export const BASE_DEFAULT: Readonly<Record<Stat, number>> = { crit: 76, spec: 75, swift: 77, prow: 79 };

export const STAT_LABEL: Record<Stat, string> = {
  crit: '치명',
  spec: '특화',
  swift: '신속',
  prow: '기량',
};

/** 효과 줄의 종류 이름. */
export const ROW_KIND_LABEL: Record<Row['kind'], string> = {
  fixed: '고정 수치',
  crit: '치적 비례',
  speed: '속도 비례',
  spec: '특성 비례',
};

export const STAT_SHORT: Record<Stat, string> = {
  crit: '치',
  spec: '특',
  swift: '신',
  prow: '기',
};
