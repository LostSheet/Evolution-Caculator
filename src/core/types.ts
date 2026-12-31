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
  // always — 이 줄이 걸리는 스킬은 치명타 적중률과 관계없이 늘 치명타다.
  // noCooldown — 이 줄이 걸리는 딜은 쿨감으로 빨라지지 않는다(오래 남는 소환수 등). atCooldown은 딜 비중을 잰 때의 쿨감 %.
  | { id: string; kind: 'crit'; on: boolean; label: string; bonus: number; share: number | null; atCrit: number; always: boolean; noCooldown: boolean; atCooldown: number }
  | { id: string; kind: 'speed'; on: boolean; label: string; source: SpeedSource; ratio: number; target: SpeedTarget }
  // 특성 비례. 종류 이름은 처음에 특화만 받던 때의 것이다 — stat이 따라갈 특성이고, atSpec은 그 특성의 기준 수치다.
  | { id: string; kind: 'spec'; on: boolean; label: string; stat: Stat; bonus: number; atSpec: number; share: number | null; noCooldown: boolean; atCooldown: number };

export type Role = 'candidate' | 'locked' | 'excluded';

/** 각인 하나의 설정. 딜 각인은 처음부터 전부 목록에 있다. */
export interface EngravingSetting {
  /** 유물 단계 0~4. */
  book: number;
  role: Role;
  /** 조건부 각인이 걸리는 딜의 비중 %(또는 유지율). 상시 각인은 안 쓴다. */
  share: number;
}

/** 같이 가는 서포터 — 파티의 서포터 직업 넷과 동료 둘. */
export type SupporterId = 'bard' | 'holyknight' | 'valkyrie' | 'artist' | 'eadalin' | 'azakiel';

/** 서포터가 거는 버프 하나. 한 버프에 든 효과들은 같이 켜지고 같이 꺼진다. */
export interface SupportBuff {
  id: string;
  label: string;
  /** 공격 속도 %. */
  atk: number;
  /** 이동 속도 %. */
  move: number;
  /** 공격력 %. */
  attack: number;
  /** 치명타 적중률 %. */
  crit: number;
  /** 유효율 % — 내 딜 가운데 이 버프가 걸린 채로 들어간 몫. */
  rate: number;
}

/** 서포터마다의 버프 표. 프리셋이 아니라 저장소에 한 벌만 둔다 — 캐릭터가 바뀌어도 서포터는 같다. */
export type SupportSpecs = Record<SupporterId, SupportBuff[]>;

/** 레이드에서 받는 버프. */
export interface Buffs {
  /** 만찬의 공격·이동 속도 %. */
  feast: 0 | 5 | 6;
  /** 개인 요리. 만찬과 같이 걸린다. 'auto'면 탐색이 고른다. */
  food: FoodChoice;
  /**
   * 서포터마다의 가중치. 0이면 같이 가지 않는 서포터다.
   * 전체 평균은 이 값으로 가중해서 내고, 손해는 0이 아닌 서포터 전부에서 본다.
   */
  weights: Record<SupporterId, number>;
  /**
   * 파티에서 받는 치명타 관련 시너지를 **준 사람 수**로 든다. 특성·각인의 순위를 바꾸는 시너지는 이 둘이다.
   * 치적은 한 개에 9%, 치명타 시 피해는 한 개에 8%. 치명타 피해(치피) 시너지는 게임에 없다.
   */
  synergyCount: { critRate: number; critHit: number };
}

/** 요리 — 없음 · 공속 3% · 이속 3% · 무기 공격력 1% · 2%. */
export type FoodId = 'none' | 'atk3' | 'move3' | 'weapon1' | 'weapon2';
/** 요리 설정 — 'auto'면 앱이 요리까지 같이 찾는다(펫의 자동과 같다). */
export type FoodChoice = FoodId | 'auto';

/** 혼돈 코어의 자리 — 해 · 달 · 별. */
export type CoreSlot = 'sun' | 'moon' | 'star';
export type CoreId =
  | 'dazzling' | 'steady' | 'nimble' | 'conviction' | 'flowing-mana' | 'fortitude'
  | 'burning' | 'absorbing' | 'crushing' | 'brand-mark' | 'steel-mark' | 'deadly-mark'
  | 'attack' | 'weapon' | 'salvation' | 'life' | 'speed' | 'defense';
export type CoreGrade = 'relic' | 'ancient';
export type CorePoints = 10 | 14 | 17 | 18 | 19 | 20;

/** 한 자리에 낀 코어. id가 null이면 코어를 안 낀 자리('없음')다. */
export interface CoreSetting {
  id: CoreId | null;
  grade: CoreGrade;
  points: CorePoints;
}
export type Cores = Record<CoreSlot, CoreSetting>;

export type Slots = [number, number, number, number, number];
export type Points = Record<Stat, number>;

export interface Preset {
  id: string;
  name: string;
  base: Record<Stat, number>;
  range: Record<Stat, [number, number]>;
  pet: Pet;
  buffs: Buffs;
  /** 혼돈 코어. 직업 전용인 질서 코어는 효과 줄에 적는다. */
  cores: Cores;
  rows: Row[];
  slots: Slots;
  /** 각인 id → 설정. 없는 id는 기본값으로 읽는다. */
  engravings: Record<string, EngravingSetting>;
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
  /** 이 세팅이 먹는 요리. 탐색이 낸 후보에는 늘 있다. 없으면 프리셋의 요리다. */
  food?: FoodId;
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
  /** 보고 있는 보기에서의 값. 버프가 켜지고 꺼진 경우들을 유효율로 섞은 평균이다. */
  m: Metrics;
  /** 서포터마다의 손해(1 = 100%) — SearchResult.supports와 같은 순서. 서포터가 둘 이상일 때만 찬다. */
  loss: number[];
  /** 조건(최소 치적 · 공속 · 이속)에 맞는가. 조건이 없으면 늘 참이다. */
  ok: boolean;
}

/** 서포터 한 명과만 갈 때의 결과. */
export interface SupportView {
  key: SupporterId;
  passed: number;
  /** 조건에 맞는 것끼리의 프론티어. */
  front: FrontPoint[];
  /** 조건을 보지 않은 프론티어. 조건이 없으면 front와 같은 배열이다. */
  free: FrontPoint[];
}

export interface SearchResult {
  /** 만들어 본 후보 수. */
  count: number;
  /**
   * 있을 수 있는 후보 전부의 수 — 배분 × 펫 × 각인 조합 × 칸 배치. 걸러 내어 계산하지 않은 조합까지 센다.
   * 걸러 낸 조합은 프론티어에 들 수 없으므로, 결과는 이 전부를 따진 것과 같다.
   */
  total: number;
  /** 조건을 통과한 후보 수 — 전체 평균에서. */
  passed: number;
  /** 전체 평균의 프론티어 — **조건에 맞는 것끼리**. 서포터가 하나거나 없으면 그대로 그 결과다. */
  front: FrontPoint[];
  /**
   * 조건을 보지 않은 프론티어(전체 곡선). 조건이 얼마를 내주게 하는지 견줄 상대다.
   * 조건이 없으면 front와 같은 배열이다. 조건에 맞는 점은 front에도 들어 있다.
   */
  free: FrontPoint[];
  /** 가중치가 0이 아닌 서포터가 둘 이상일 때만 — 서포터마다의 프론티어. */
  supports: SupportView[];
  /** 고정 각인이 5개를 넘으면 계산하지 않는다. */
  lockedOver: boolean;
}
