// 후보 하나의 평가 — SPEC.md 5.3. 탐색의 안쪽 루프와 화면이 같은 core()를 쓴다.
import {
  BASE_CRIT_DAMAGE,
  CRIT_HIT_SYNERGY,
  CRIT_SYNERGY,
  SUPPORTER_IDS,
  CDR_PER_SWIFT,
  CRIT_PER_STAT,
  DEALT_PER_PROW,
  PET_STAT,
  SPEED_CAP,
  SPEED_PER_SWIFT,
  STAT_PER_POINT,
  defaultSupports,
} from './constants';
import { CORE_SLOTS, coreOf, coreTotals } from './cores';
import { ENGRAVING_BY_ID, engravingValue } from './engravings';
import { foodOf, weaponPower } from './foods';
import type { Candidate, Metrics, Pick, Points, Preset, Stat, SupportBuff, SupportSpecs, SupporterId } from './types';

/** 각인들(또는 고정 줄들)이 대상별로 얹는 몫. dealt만 곱이고 나머지는 합이다. */
export interface Sums {
  dealt: number;
  critRate: number;
  critDamage: number;
  critHit: number;
  atkSpeed: number;
  moveSpeed: number;
  bothSpeed: number;
  attackPower: number;
  cooldown: number;
  raid: number;
}

interface SpeedRow {
  fromAtk: boolean;
  ratio: number;
  /** 0 치명타 적중률 · 1 치명타 피해 · 2 주는 피해 */
  target: 0 | 1 | 2;
}

interface LinkedRow {
  bonus: number;
  /** 일부 스킬이면 효과를 걷어낸 몫, 전체면 1. */
  weight: number;
  /** 특성 비례의 기준 수치. 치적 비례에는 안 쓴다. */
  atSpec: number;
  /** 특성 비례가 따라가는 특성 — 0 치명 · 1 특화 · 2 신속 · 3 기량. 치적 비례에는 안 쓴다. */
  stat: 0 | 1 | 2 | 3;
  /** 치적 비례만 — 이 줄이 걸리는 스킬은 늘 치명타다. */
  always: boolean;
  /** 이 줄이 걸리는 딜은 쿨감으로 빨라지지 않는다. */
  still: boolean;
}

/** 서포터의 버프가 켜지고 꺼진 한 가지 경우에 받는 것. 전부 %. */
export interface SupportState {
  atk: number;
  move: number;
  attack: number;
  crit: number;
}

const NO_SUPPORT: SupportState = { atk: 0, move: 0, attack: 0, crit: 0 };

export interface Compiled {
  fixed: Sums;
  /** 치명타 시 피해 시너지의 배수. 자기 쪽 '치명타 시 피해'와는 더하지 않고 곱한다. */
  synergyK: number;
  /** 요리의 무기 공격력이 공격력에 곱해지는 배수. 다른 공격력 %와는 더하지 않고 곱한다. */
  power: number;
  speedRows: SpeedRow[];
  critRows: LinkedRow[];
  specRows: LinkedRow[];
}

export function emptySums(): Sums {
  return {
    dealt: 1,
    critRate: 0,
    critDamage: 0,
    critHit: 0,
    atkSpeed: 0,
    moveSpeed: 0,
    bothSpeed: 0,
    attackPower: 0,
    cooldown: 0,
    raid: 0,
  };
}

export function emptyMetrics(): Metrics {
  return {
    crit: 0,
    spec: 0,
    swift: 0,
    prow: 0,
    critRate: 0,
    critDamage: 0,
    atk: 0,
    move: 0,
    critFactor: 0,
    dealt: 0,
    attack: 0,
    linked: 0,
    hit: 0,
    cdRemain: 0,
    dps: 0,
    cooldown: 0,
  };
}

const num = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) ? value : 0);
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/**
 * 딜 비중에서 그 줄의 효과를 걷어낸 몫.
 *
 * 사용자는 "지금 게임에서 그 스킬이 딜의 몇 %"를 적는다. 그 값에는 이미 보너스가
 * 실려 있으므로, 잰 때의 보너스 b0로 나눠 본래 몫으로 되돌린다.
 */
function shareWeight(sharePercent: number, b0: number): number {
  const s = clamp(num(sharePercent), 0, 100) / 100;
  const stripped = s / (1 + b0);
  const total = 1 - s + stripped;
  return total > 0 ? stripped / total : 0;
}

/** 치명 기댓값 — 다중 치명타까지. c는 치적(1 = 100%), m은 치명타 피해 배수, k는 치명타 시 피해 배수. */
function critExpect(c: number, m: number, k: number): number {
  const h = Math.min(Math.max(c, 0), 1);
  return 1 - h + h * m * k + Math.max(c - 1, 0) * (m - 1);
}

/**
 * 늘 치명타인 스킬의 치명 기댓값이 보통 스킬의 몇 배인가. 치적이 100% 이상이면 1이다.
 * 늘 치명타여도 100%를 넘긴 몫의 다중 치명타는 평소처럼 붙는다고 본다.
 */
function alwaysLift(c: number, m: number, k: number): number {
  const normal = critExpect(c, m, k);
  return normal > 0 ? critExpect(Math.max(c, 1), m, k) / normal : 1;
}

/**
 * 잰 딜 비중(%)을 한 방 기준의 비중으로 바꾼다.
 *
 * 전투에서 잰 비중은 시간으로 잰 것이다. 쿨감을 타지 않는 딜은 남들이 쿨감만큼 더 자주 때리는 동안 제자리라,
 * 잰 비중이 한 방 기준의 비중보다 작게 나온다. 잰 때의 남은 쿨 c로 되돌린다: f = s ÷ (s + c(1 − s)).
 */
function perCycle(sharePercent: number, row: { noCooldown?: boolean; atCooldown?: number }): number {
  if (row.noCooldown !== true) return sharePercent;
  const s = clamp(num(sharePercent), 0, 100) / 100;
  const c = 1 - clamp(num(row.atCooldown), 0, 99) / 100;
  const total = s + c * (1 - s);
  return total > 0 ? (s / total) * 100 : 0;
}

/** 프리셋의 효과 줄을 계산하기 좋은 꼴로 편다. 끈 줄은 버린다. */
export function compile(preset: Preset, support: SupportState = NO_SUPPORT): Compiled {
  const fixed = emptySums();
  const speedRows: SpeedRow[] = [];
  const critRows: LinkedRow[] = [];
  const specRows: LinkedRow[] = [];
  const critPending: Extract<Preset['rows'][number], { kind: 'crit' }>[] = [];

  // 레이드에서 받는 버프 — 만찬 · 요리 · 서포터 · 치명타 시너지.
  fixed.bothSpeed += num(preset.buffs?.feast);
  const food = foodOf(preset.buffs?.food);
  fixed.atkSpeed += food.atkSpeed;
  fixed.moveSpeed += food.moveSpeed;
  const power = weaponPower(food);
  fixed.atkSpeed += support.atk;
  fixed.moveSpeed += support.move;
  fixed.attackPower += support.attack;
  // 시너지는 준 사람 수로 센다. 같은 종류끼리는 더한다 — 치적 9%씩, 치명타 시 피해 8%씩.
  // 서포터가 주는 치적(에아달린의 치명타 저항 감소)도 여기에 더한다.
  const count = preset.buffs?.synergyCount;
  fixed.critRate += support.crit + CRIT_SYNERGY * Math.max(num(count?.critRate), 0);
  // 치명타 시 피해 시너지는 적에게 걸리는 효과다. 시너지끼리 더한 다음, 자기 쪽 것과는 곱한다.
  const synergyK = 1 + (CRIT_HIT_SYNERGY * Math.max(num(count?.critHit), 0)) / 100;

  // 혼돈 코어. 효과 줄의 고정 수치로 적은 것과 같다.
  for (const slot of CORE_SLOTS) {
    const setting = preset.cores?.[slot];
    const def = setting ? coreOf(setting.id) : null;
    if (def) for (const { target, value } of coreTotals(def, setting)) fixed[target] += value;
  }

  for (const row of preset.rows) {
    if (!row.on) continue;
    if (row.kind === 'fixed') {
      fixed[row.target] += num(row.value);
    } else if (row.kind === 'speed') {
      speedRows.push({
        fromAtk: row.source === 'atkSpeed',
        ratio: num(row.ratio),
        target: row.target === 'critRate' ? 0 : row.target === 'critDamage' ? 1 : 2,
      });
    } else if (row.kind === 'crit') {
      critPending.push(row);
    } else {
      const bonus = num(row.bonus);
      const atSpec = num(row.atSpec);
      // 기준 특화가 0이면 나눌 수 없다. 그 줄은 없는 것으로 친다.
      if (!(atSpec > 0)) continue;
      const stat = row.stat === 'crit' ? 0 : row.stat === 'swift' ? 2 : row.stat === 'prow' ? 3 : 1;
      const weight = row.share == null ? 1 : shareWeight(perCycle(row.share, row), bonus / 100);
      specRows.push({ bonus, weight, atSpec, stat, always: false, still: row.noCooldown === true });
    }
  }
  // 치적 비례. 일부 스킬이면 잰 딜 비중에서 이 줄의 효과를 걷어낸다 — 잰 때 그 스킬들은 이미 보너스를 받고 있었고,
  // 항상 치명타라면 남들보다 치명타 기댓값도 높았다. 잰 때의 치명타 피해는 고정 줄과 버프만으로 본다.
  const m0 = Math.max(BASE_CRIT_DAMAGE + fixed.critDamage, 100) / 100;
  const k0 = (1 + fixed.critHit / 100) * synergyK;
  for (const row of critPending) {
    const bonus = num(row.bonus);
    const always = row.always === true;
    let weight = 1;
    if (row.share != null) {
      const at = Math.max(num(row.atCrit), 0);
      const b0 = (bonus * Math.min(at, 100)) / 100 / 100;
      const lift0 = always ? alwaysLift(at / 100, m0, k0) : 1;
      weight = shareWeight(perCycle(row.share, row), lift0 * (1 + b0) - 1);
    }
    critRows.push({ bonus, weight, atSpec: 0, stat: 1, always, still: row.noCooldown === true });
  }
  return { fixed, synergyK, power, speedRows, critRows, specRows };
}

/** 낀 각인들의 몫. 조건부 효과는 각인의 비중만큼만 실린다 — engravingValue 참고. */
export function bundle(picks: readonly Pick[]): Sums {
  const sums = emptySums();
  for (const pick of picks) {
    const item = ENGRAVING_BY_ID.get(pick.id);
    if (!item) continue;
    for (const effect of item.effects) {
      const value = engravingValue(effect, pick.book, pick.slotLevel, pick.share);
      if (effect.target === 'dealt') sums.dealt *= 1 + value / 100;
      else sums[effect.target] += value;
    }
  }
  return sums;
}

export function statValue(preset: Preset, points: Points, pet: Stat | 'none', key: Stat): number {
  return num(preset.base[key]) + STAT_PER_POINT * points[key] + (pet === key ? PET_STAT : 0);
}

/**
 * 계산의 몸통. 탐색이 수십만 번 부르므로 결과를 out에 써 넣고 아무것도 새로 만들지 않는다.
 */
export function core(
  rows: Compiled,
  engr: Sums,
  crit: number,
  spec: number,
  swift: number,
  prow: number,
  out: Metrics,
): void {
  const fixed = rows.fixed;

  // 속도. 화면에는 상한 전 값을, 재료로는 상한 뒤 값을 쓴다.
  const shared = swift * SPEED_PER_SWIFT + fixed.bothSpeed + engr.bothSpeed;
  const atk = shared + fixed.atkSpeed + engr.atkSpeed;
  const move = shared + fixed.moveSpeed + engr.moveSpeed;
  const atkCapped = clamp(atk, 0, SPEED_CAP);
  const moveCapped = clamp(move, 0, SPEED_CAP);

  let critRate = crit * CRIT_PER_STAT + fixed.critRate + engr.critRate;
  let critDamage = BASE_CRIT_DAMAGE + fixed.critDamage + engr.critDamage;
  let dealt = engr.dealt;

  const speedRows = rows.speedRows;
  for (let i = 0; i < speedRows.length; i += 1) {
    const row = speedRows[i];
    const value = ((row.fromAtk ? atkCapped : moveCapped) * row.ratio) / 100;
    if (row.target === 0) critRate += value;
    else if (row.target === 1) critDamage += value;
    else dealt *= 1 + value / 100;
  }

  // 치명 기댓값 — 다중 치명타까지. 치명타 시 피해 k는 치적 100%까지만 붙는다.
  const rate = Math.max(critRate, 0);
  const c = rate / 100;
  const m = Math.max(critDamage, 100) / 100;
  const k = (1 + (fixed.critHit + engr.critHit) / 100) * rows.synergyK;
  const critFactor = critExpect(c, m, k);

  dealt *= 1 + (prow * DEALT_PER_PROW) / 100;
  dealt *= 1 + (moveCapped * (fixed.raid + engr.raid)) / 10000;

  let linked = 1;
  // 쿨감을 타는 딜의 몫. 쿨감을 타지 않는 줄이 자기 몫(효과까지 받은 뒤의 비중)만큼 덜어 낸다.
  let paced = 1;
  const critRows = rows.critRows;
  if (critRows.length > 0) {
    const reach = Math.min(rate, 100) / 100;
    // 늘 치명타인 스킬은 치명 기댓값부터 다르다. 그 몫만 따로 곱해 준다.
    const lift = critFactor > 0 ? critExpect(Math.max(c, 1), m, k) / critFactor : 1;
    for (let i = 0; i < critRows.length; i += 1) {
      const row = critRows[i];
      const gain = (row.always ? lift : 1) * (1 + (row.bonus * reach) / 100) - 1;
      const factor = 1 + row.weight * gain;
      linked *= factor;
      if (row.still && factor > 0) paced *= 1 - (row.weight * (1 + gain)) / factor;
    }
  }
  const specRows = rows.specRows;
  for (let i = 0; i < specRows.length; i += 1) {
    const row = specRows[i];
    const value = row.stat === 0 ? crit : row.stat === 2 ? swift : row.stat === 3 ? prow : spec;
    const gain = (row.bonus * value) / row.atSpec / 100;
    const factor = 1 + row.weight * gain;
    linked *= factor;
    if (row.still && factor > 0) paced *= 1 - (row.weight * (1 + gain)) / factor;
  }

  const attack = (1 + (fixed.attackPower + engr.attackPower) / 100) * rows.power;
  const hit = critFactor * dealt * attack * linked;
  const cdRemain = (1 - (swift * CDR_PER_SWIFT) / 100) * (1 - (fixed.cooldown + engr.cooldown) / 100);

  out.crit = crit;
  out.spec = spec;
  out.swift = swift;
  out.prow = prow;
  out.critRate = critRate;
  out.critDamage = critDamage;
  out.atk = atk;
  out.move = move;
  out.critFactor = critFactor;
  out.dealt = dealt;
  out.attack = attack;
  out.linked = linked;
  out.hit = hit;
  out.cdRemain = cdRemain;
  // 쿨감을 타는 몫만 쿨감만큼 빨라진다. 나머지는 쿨이 얼마든 제 속도다.
  out.dps = cdRemain > 0 ? hit * (paced / cdRemain + (1 - paced)) : 0;
  out.cooldown = (1 - cdRemain) * 100;
}

/** 확률로 섞을 경우들. probs의 합은 1이다. */
export interface Mix {
  states: Compiled[];
  probs: number[];
  /** 경우들에 넣지 않고 따로 얹는 공격 속도 %(평균). 공격 속도가 딜을 못 바꿀 때만 0이 아니다. */
  atk: number;
}

/** 서포터 한 명과 갈 때 — 그 서포터의 버프가 켜지고 꺼진 경우들. 서포터가 없으면 key가 null이다. */
export interface Scenario {
  key: SupporterId | null;
  /** 전체 평균에서의 몫. 다 더하면 1이다. */
  weight: number;
  mix: Mix;
}

/**
 * 버프들이 켜지고 꺼진 경우를 다 편다. 버프끼리는 따로 켜지고 꺼진다고 본다.
 *
 * 속도를 평균 내지 않고 경우를 가르는 까닭: 속도에는 상한(40%)이 있어서, 버프가 켜졌을 때만 상한에 닿는 세팅은
 * 평균 낸 속도로 계산하면 실제보다 좋게 나온다.
 *
 * 유효율이 100%인 버프는 늘 켜진 것이라 가르지 않는다.
 *
 * 공격 속도는 그것을 따라가는 효과 줄이 있을 때만 딜을 바꾼다. 그런 줄이 없으면(atkMatters가 거짓) 공격 속도는
 * 경우에 넣지 않고 평균만 따로 낸다 — 화면의 공격 속도는 어차피 평균이고, 갈라 볼 경우가 그만큼 준다.
 */
function supportStates(buffs: readonly SupportBuff[], atkMatters: boolean): { states: { state: SupportState; p: number }[]; atk: number } {
  let states: { state: SupportState; p: number }[] = [{ state: { atk: 0, move: 0, attack: 0, crit: 0 }, p: 1 }];
  let atk = 0;
  for (const buff of buffs) {
    const rate = clamp(num(buff.rate), 0, 100) / 100;
    if (rate <= 0) continue;
    const on: SupportState = { atk: num(buff.atk), move: num(buff.move), attack: num(buff.attack), crit: num(buff.crit) };
    if (!atkMatters) {
      atk += on.atk * rate;
      on.atk = 0;
    }
    if (on.atk === 0 && on.move === 0 && on.attack === 0 && on.crit === 0) continue;
    if (rate >= 1) {
      // 이미 갈린 경우들 전부에 얹는다.
      for (const item of states) {
        item.state.atk += on.atk;
        item.state.move += on.move;
        item.state.attack += on.attack;
        item.state.crit += on.crit;
      }
      continue;
    }
    states = states.flatMap((item) => [
      {
        state: { atk: item.state.atk + on.atk, move: item.state.move + on.move, attack: item.state.attack + on.attack, crit: item.state.crit + on.crit },
        p: item.p * rate,
      },
      { state: { ...item.state }, p: item.p * (1 - rate) },
    ]);
  }
  return { states, atk };
}

/**
 * 가중치가 0이 아닌 서포터마다 한 벌. 하나도 없으면 서포터 없이 가는 한 벌만 낸다.
 * 받는 것이 같은 경우는 서포터가 달라도 같은 Compiled를 나눠 쓴다 — 탐색이 그것을 한 번만 계산한다.
 */
export function scenarios(preset: Preset, specs: SupportSpecs): Scenario[] {
  const weights = preset.buffs?.weights;
  const used = SUPPORTER_IDS.filter((id) => num(weights?.[id]) > 0);
  if (used.length === 0) return [{ key: null, weight: 1, mix: { states: [compile(preset)], probs: [1], atk: 0 } }];
  const atkMatters = preset.rows.some((row) => row.on && row.kind === 'speed' && row.source === 'atkSpeed');
  const total = used.reduce((acc, id) => acc + num(weights[id]), 0);
  const made = new Map<string, Compiled>();
  const compiled = (state: SupportState): Compiled => {
    const key = `${state.atk}|${state.move}|${state.attack}|${state.crit}`;
    let item = made.get(key);
    if (!item) {
      item = compile(preset, state);
      made.set(key, item);
    }
    return item;
  };
  return used.map((id) => {
    const { states, atk } = supportStates(specs[id] ?? [], atkMatters);
    return {
      key: id,
      weight: num(weights[id]) / total,
      mix: { states: states.map((item) => compiled(item.state)), probs: states.map((item) => item.p), atk },
    };
  });
}

/** 전체 평균 — 서포터들의 경우를 가중치만큼씩 한데 섞는다. */
export function averageMix(list: readonly Scenario[]): Mix {
  if (list.length === 1) return list[0].mix;
  const states: Compiled[] = [];
  const probs: number[] = [];
  let atk = 0;
  for (const item of list) {
    item.mix.states.forEach((state, index) => {
      states.push(state);
      probs.push(item.weight * item.mix.probs[index]);
    });
    atk += item.weight * item.mix.atk;
  }
  return { states, probs, atk };
}

const METRIC_KEYS = Object.keys(emptyMetrics()) as (keyof Metrics)[];

/**
 * 경우들을 확률로 섞은 평균을 out에 쓴다. 한 방과 DPS뿐 아니라 치적 · 속도 같은 화면 값도 평균이다.
 * 경우가 하나면 core와 같다. scratch는 중간 계산에 쓰는 빈 칸이다.
 */
export function mixCore(
  mix: Mix,
  engr: Sums,
  crit: number,
  spec: number,
  swift: number,
  prow: number,
  out: Metrics,
  scratch: Metrics,
): void {
  const states = mix.states;
  if (states.length === 1) {
    core(states[0], engr, crit, spec, swift, prow, out);
  } else {
    for (const key of METRIC_KEYS) out[key] = 0;
    for (let i = 0; i < states.length; i += 1) {
      core(states[i], engr, crit, spec, swift, prow, scratch);
      const p = mix.probs[i];
      for (const key of METRIC_KEYS) out[key] += p * scratch[key];
    }
  }
  out.atk += mix.atk;
}

export function evaluateMix(preset: Preset, cand: Candidate, mix: Mix): Metrics {
  const out = emptyMetrics();
  mixCore(
    mix,
    bundle(cand.picks),
    statValue(preset, cand.points, cand.pet, 'crit'),
    statValue(preset, cand.points, cand.pet, 'spec'),
    statValue(preset, cand.points, cand.pet, 'swift'),
    statValue(preset, cand.points, cand.pet, 'prow'),
    out,
    emptyMetrics(),
  );
  return out;
}

/** 후보 하나를 전체 평균으로 잰다. 서포터가 하나면 그 서포터로, 없으면 서포터 없이. */
export function evaluate(preset: Preset, cand: Candidate, specs: SupportSpecs = defaultSupports()): Metrics {
  return evaluateMix(preset, cand, averageMix(scenarios(preset, specs)));
}
