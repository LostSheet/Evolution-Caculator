export type Stat = 'crit' | 'spec' | 'swift' | 'prow';
export type Pet = Stat | 'auto' | 'none';
export type Direction = 'none' | 'back' | 'head';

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

export interface Owned {
  id: string;
  book: number; // 각인 단계 0~4
  role: Role;
}

export type Slots = [number, number, number, number, number];
export type Points = Record<Stat, number>;

export interface Current {
  points: Points;
  pet: Stat | 'none';
  /** slot은 칸 번호(0~4). */
  picks: { id: string; slot: number }[];
}

export interface Preset {
  id: string;
  name: string;
  base: Record<Stat, number>;
  range: Record<Stat, [number, number]>;
  pet: Pet;
  direction: Direction;
  rows: Row[];
  slots: Slots;
  engravings: Owned[];
  /** 마나 스킬 딜 비중 %. 마나를 쓰는 스킬에만 붙는 각인(마나 효율 증가)이 이만큼만 실린다. */
  manaShare: number;
  cond: { critMin: number | null; atkMin: number | null; moveMin: number | null };
  current: Current | null;
}

/** 후보가 낀 각인 하나. slotLevel은 그 각인이 놓인 칸의 단계다. */
export interface Pick {
  id: string;
  book: number;
  slotLevel: number;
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
