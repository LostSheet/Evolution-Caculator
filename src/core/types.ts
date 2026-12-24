export type Stat = 'crit' | 'spec' | 'swift' | 'prow';
export type Pet = Stat | 'auto' | 'none';

export type FixedTarget =
  | 'critRate'
  | 'critDamage'
  | 'critHit'
  | 'atkSpeed'
  | 'moveSpeed'
  | 'bothSpeed'
  | 'attackPower';

export type SpeedSource = 'atkSpeed' | 'moveSpeed';
export type SpeedTarget = 'critRate' | 'critDamage' | 'dealt';

export type Row =
  | { id: string; kind: 'fixed'; on: boolean; label: string; target: FixedTarget; value: number }
  | { id: string; kind: 'crit'; on: boolean; label: string; bonus: number; share: number | null; atCrit: number }
  | { id: string; kind: 'speed'; on: boolean; label: string; source: SpeedSource; ratio: number; target: SpeedTarget }
  | { id: string; kind: 'spec'; on: boolean; label: string; bonus: number; atSpec: number; share: number | null };

export type Role = 'candidate' | 'locked' | 'excluded';

/** 각인 하나의 설정. 딜 각인은 처음부터 전부 목록에 있다. */
export interface EngravingSetting {
  /** 유물 단계 0~4. */
  book: number;
  role: Role;
  /** 조건부 각인이 걸리는 딜의 비중 %(또는 유지율). 상시 각인은 안 쓴다. */
  share: number;
}

export type Supporter = 'none' | 'party' | 'eadalin' | 'azakiel';

/** 레이드에서 받는 버프. */
export interface Buffs {
  /** 만찬의 공격·이동 속도 %. */
  feast: 0 | 5 | 6;
  /** 같이 가는 서포터 — 파티의 서포터 직업이거나 동료 모드의 동료. */
  support: Supporter;
  /**
   * 파티에서 받는 치명타 관련 시너지 %. 특성·각인의 순위를 바꾸는 시너지는 이 셋이다.
   * 치적은 같은 효과(치명타 저항 감소)끼리 겹치지 않아, 에아달린이 주는 9%와는 큰 쪽 하나만 센다.
   */
  synergy: { critRate: number; critDamage: number; critHit: number };
}

export type Slots = [number, number, number, number, number];
export type Points = Record<Stat, number>;

export interface Preset {
  id: string;
  name: string;
  base: Record<Stat, number>;
  range: Record<Stat, [number, number]>;
  pet: Pet;
  buffs: Buffs;
  rows: Row[];
  slots: Slots;
  /** 각인 id → 설정. 없는 id는 기본값으로 읽는다. */
  engravings: Record<string, EngravingSetting>;
  /** 딜과 무관한 각인이 차지하는 칸 수 0~5. 단계가 낮은 칸부터 가져간다고 본다. */
  utility: number;
  cond: { critMin: number | null; atkMin: number | null; moveMin: number | null };
}

/** 후보가 낀 각인 하나. slotLevel은 그 각인이 놓인 칸의 단계다. */
export interface Pick {
  id: string;
  book: number;
  slotLevel: number;
  /** 조건부 효과에 곱할 비중 %. */
  share: number;
}

export interface Candidate {
  points: Points;
  pet: Stat | 'none';
  picks: Pick[];
}

export interface Metrics {
  crit: number;
  spec: number;
  swift: number;
  prow: number;
  critRate: number;
  critDamage: number;
  /** 상한 적용 전의 공격·이동 속도 증가량. */
  atk: number;
  move: number;
  critFactor: number;
  dealt: number;
  attack: number;
  linked: number;
  hit: number;
  cdRemain: number;
  dps: number;
  /** 화면에 보이는 쿨타임 감소 %. */
  cooldown: number;
}

export interface FrontPoint {
  cand: Candidate;
  m: Metrics;
}

export interface SearchResult {
  /** 만들어 본 후보 수. */
  count: number;
  /** 조건을 통과한 후보 수. */
  passed: number;
  front: FrontPoint[];
  /** 고정 각인이 5개를 넘으면 계산하지 않는다. */
  lockedOver: boolean;
}
