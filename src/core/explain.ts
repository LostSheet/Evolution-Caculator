// 계산 내역 — SPEC.md 5.6. calc.ts의 core()가 낸 값을 어떤 항목들이 만들었는지 풀어 적는다.
// 값을 새로 정하지 않는다: 항목을 다시 합치면 core()의 값이 나와야 한다(explain.test.ts).
import { bundle, compile, evaluateMix, statValue, type Compiled, type Mix } from './calc';
import {
  BASE_CRIT_DAMAGE,
  CDR_PER_SWIFT,
  CRIT_HIT_SYNERGY,
  CRIT_PER_STAT,
  CRIT_SYNERGY,
  DEALT_PER_PROW,
  ROW_KIND_LABEL,
  SPEED_CAP,
  SPEED_PER_SWIFT,
  STAT_LABEL,
} from './constants';
import { CORE_SLOTS, coreOf, coreTotals, type CoreTarget } from './cores';
import { engravingName } from './engravings';
import { foodOf } from './foods';
import type { Candidate, FixedTarget, Metrics, Preset, Row, Stat } from './types';

/**
 * 항목 하나. 합치는 법은 셋이다:
 * add — 더한다(%), mul — 곱한다(배수), cut — 남은 쿨에서 깎는다(%).
 */
export interface Term {
  label: string;
  kind: 'add' | 'mul' | 'cut';
  value: number;
}

export interface Line {
  /** percent면 항목들의 합(또는 깎인 몫)이 %로, times면 (1 + 더한 것) × 곱한 것이 배수로 나온다. */
  unit: 'percent' | 'times';
  total: number;
  terms: Term[];
}

export interface Detail {
  m: Metrics;
  /**
   * 경우가 하나면 참 — 항목을 합친 값이 그대로 결과다. 서포터가 여럿이거나 버프가 켜지고 꺼지면 거짓이고,
   * 그때 항목과 배수는 경우들의 평균이라 곱해도 한 방과 꼭 같지는 않다.
   */
  exact: boolean;
  critRate: Line;
  critDamage: Line;
  critHit: Line;
  dealt: Line;
  attack: Line;
  linked: Line;
  atk: Line;
  move: Line;
  cooldown: Line;
  /** 쿨감을 타는 딜의 몫. 1이면 전부 탄다. */
  paced: number;
}

type LineKey = 'critRate' | 'critDamage' | 'critHit' | 'dealt' | 'attack' | 'linked' | 'atk' | 'move' | 'cooldown';
type Terms = Record<LineKey, Term[]>;

const rowName = (row: Row): string => row.label.trim() || ROW_KIND_LABEL[row.kind];
const clampSpeed = (value: number): number => Math.min(SPEED_CAP, Math.max(0, value));

/** 한 가지 경우의 항목들. 항목의 수와 순서는 경우가 달라도 같다 — 0인 항목은 나중에 거른다. */
function termsOf(preset: Preset, cand: Candidate, state: Compiled, plain: Compiled, support: string): { terms: Terms; paced: number } {
  const stat = (key: Stat) => statValue(preset, cand.points, cand.pet, key);
  const statName = (key: Stat) => `${STAT_LABEL[key]} ${Math.round(stat(key)).toLocaleString('ko-KR')}`;
  const terms: Terms = { critRate: [], critDamage: [], critHit: [], dealt: [], attack: [], linked: [], atk: [], move: [], cooldown: [] };
  const add = (key: LineKey, label: string, value: number) => terms[key].push({ label, kind: 'add', value });
  const mul = (key: LineKey, label: string, value: number) => terms[key].push({ label, kind: 'mul', value });

  const food = foodOf(preset.buffs.food);
  const cores = CORE_SLOTS.flatMap((slot) => {
    const def = coreOf(preset.cores[slot].id);
    return def ? [{ name: `${def.name} 코어`, totals: coreTotals(def, preset.cores[slot]) }] : [];
  });
  const picks = cand.picks.map((pick) => ({ name: engravingName(pick.id), sums: bundle([pick]) }));
  const on = preset.rows.filter((row) => row.on);

  // 코어 · 효과 줄 · 각인이 같은 꼴로 얹는 것들.
  const common = (key: LineKey, core: CoreTarget, fixed: readonly FixedTarget[], sums: readonly (keyof (typeof picks)[number]['sums'])[]) => {
    for (const item of cores) for (const total of item.totals) if (total.target === core) add(key, item.name, total.value);
    for (const row of on) if (row.kind === 'fixed' && fixed.includes(row.target)) add(key, rowName(row), row.value);
    for (const pick of picks) add(key, pick.name, sums.reduce((acc, name) => acc + pick.sums[name], 0));
  };

  // 속도 — 다른 것들의 재료라 먼저 낸다.
  const swift = stat('swift');
  for (const key of ['atk', 'move'] as const) {
    const own = key === 'atk' ? 'atkSpeed' : 'moveSpeed';
    add(key, statName('swift'), swift * SPEED_PER_SWIFT);
    add(key, '만찬', preset.buffs.feast);
    add(key, '요리', food[own]);
    common(key, own, [own, 'bothSpeed'], [own, 'bothSpeed']);
    add(key, support, state.fixed[own] - plain.fixed[own]);
  }
  const sum = (key: LineKey) => terms[key].reduce((acc, term) => acc + term.value, 0);
  const atkCapped = clampSpeed(sum('atk'));
  const moveCapped = clampSpeed(sum('move'));
  const speedRows = on.flatMap((row) =>
    row.kind === 'speed' ? [{ name: rowName(row), target: row.target, value: ((row.source === 'atkSpeed' ? atkCapped : moveCapped) * row.ratio) / 100 }] : [],
  );

  const { critRate: rateCount, critHit: hitCount } = preset.buffs.synergyCount;
  add('critRate', statName('crit'), stat('crit') * CRIT_PER_STAT);
  add('critRate', `시너지 ${rateCount}개`, CRIT_SYNERGY * Math.max(rateCount, 0));
  common('critRate', 'critRate', ['critRate'], ['critRate']);
  for (const row of speedRows) if (row.target === 'critRate') add('critRate', row.name, row.value);
  add('critRate', support, state.fixed.critRate - plain.fixed.critRate);

  add('critDamage', '기본', BASE_CRIT_DAMAGE);
  common('critDamage', 'critDamage', ['critDamage'], ['critDamage']);
  for (const row of speedRows) if (row.target === 'critDamage') add('critDamage', row.name, row.value);

  common('critHit', 'critHit', ['critHit'], ['critHit']);
  mul('critHit', `시너지 ${hitCount}개`, 1 + (CRIT_HIT_SYNERGY * Math.max(hitCount, 0)) / 100);

  mul('dealt', statName('prow'), 1 + (stat('prow') * DEALT_PER_PROW) / 100);
  for (const pick of picks) {
    mul('dealt', pick.name, pick.sums.dealt);
    mul('dealt', pick.name, 1 + (moveCapped * pick.sums.raid) / 10000);
  }
  for (const row of speedRows) if (row.target === 'dealt') mul('dealt', row.name, 1 + row.value / 100);

  common('attack', 'attackPower', ['attackPower'], ['attackPower']);
  add('attack', support, state.fixed.attackPower - plain.fixed.attackPower);
  mul('attack', '요리', state.power);

  // 비례 줄 — calc.ts의 core()와 같은 식이다. compile이 버린 줄(기준 수치 0)은 여기서도 건너뛴다.
  const c = Math.max(sum('critRate'), 0) / 100;
  const damage = Math.max(sum('critDamage'), 100) / 100;
  const k = (1 + terms.critHit.reduce((acc, term) => acc + (term.kind === 'add' ? term.value : 0), 0) / 100) * state.synergyK;
  const expect = (rate: number) => 1 - Math.min(rate, 1) + Math.min(rate, 1) * damage * k + Math.max(rate - 1, 0) * (damage - 1);
  const normal = expect(c);
  const lift = normal > 0 ? expect(Math.max(c, 1)) / normal : 1;
  const values = [stat('crit'), stat('spec'), swift, stat('prow')] as const;
  let paced = 1;
  const link = (name: string, row: Compiled['critRows'][number], gain: number) => {
    const factor = 1 + row.weight * gain;
    mul('linked', name, factor);
    if (row.still && factor > 0) paced *= 1 - (row.weight * (1 + gain)) / factor;
  };
  const critNames = on.flatMap((row) => (row.kind === 'crit' ? [rowName(row)] : []));
  const specNames = on.flatMap((row) => (row.kind === 'spec' && row.atSpec > 0 ? [rowName(row)] : []));
  state.critRows.forEach((row, i) => link(critNames[i], row, (row.always ? lift : 1) * (1 + (row.bonus * Math.min(c, 1)) / 100) - 1));
  state.specRows.forEach((row, i) => link(specNames[i], row, (row.bonus * values[row.stat]) / row.atSpec / 100));

  // 쿨감. 신속의 것과 나머지는 곱으로, 나머지끼리는 합으로 쌓인다.
  terms.cooldown.push({ label: statName('swift'), kind: 'cut', value: swift * CDR_PER_SWIFT });
  const rest = [
    ...cores.flatMap((item) => item.totals.filter((total) => total.target === 'cooldown').map((total) => ({ name: item.name, value: total.value }))),
    ...picks.filter((pick) => pick.sums.cooldown !== 0).map((pick) => ({ name: pick.name, value: pick.sums.cooldown })),
  ];
  terms.cooldown.push({ label: rest.map((item) => item.name).join(' + '), kind: 'cut', value: rest.reduce((acc, item) => acc + item.value, 0) });

  return { terms, paced };
}

/** 항목들을 합친 값. */
export function combine(line: Pick<Line, 'unit' | 'terms'>): number {
  const added = line.terms.reduce((acc, term) => acc + (term.kind === 'add' ? term.value : 0), 0);
  if (line.unit === 'times') return line.terms.reduce((acc, term) => acc * (term.kind === 'mul' ? term.value : 1), 1 + added / 100);
  if (line.terms.some((term) => term.kind === 'cut')) return (1 - line.terms.reduce((acc, term) => acc * (1 - term.value / 100), 1)) * 100;
  return added;
}

/**
 * 후보 하나의 계산 내역. mix는 보고 있는 보기의 것이고, support는 그 서포터의 몫에 붙일 이름이다.
 * 경우가 여럿이면 항목마다 경우들의 평균을 낸다. 합계는 늘 화면에 쓰는 값(evaluateMix) 그대로다.
 */
export function explain(preset: Preset, cand: Candidate, mix: Mix, support: string): Detail {
  const m = evaluateMix(preset, cand, mix);
  const plain = compile(preset);
  const cases = mix.states.map((state) => termsOf(preset, cand, state, plain, support));
  const line = (key: LineKey, unit: Line['unit'], total: number | null): Line => {
    const terms = cases[0].terms[key].map((term, i) => ({
      ...term,
      value: cases.reduce((acc, item, at) => acc + mix.probs[at] * item.terms[key][i].value, 0),
    }));
    // 공격 속도가 딜을 못 바꿀 때 서포터의 공격 속도는 경우에 안 들고 평균만 따로 온다(calc.ts의 Mix.atk).
    if (key === 'atk') terms[terms.length - 1].value += mix.atk;
    const kept = terms.filter((term) => Math.abs(term.value - (term.kind === 'mul' ? 1 : 0)) > 1e-9);
    return { unit, terms: kept, total: total ?? combine({ unit, terms: kept }) };
  };
  return {
    m,
    exact: mix.states.length === 1,
    critRate: line('critRate', 'percent', m.critRate),
    critDamage: line('critDamage', 'percent', m.critDamage),
    critHit: line('critHit', 'times', null),
    dealt: line('dealt', 'times', m.dealt),
    attack: line('attack', 'times', m.attack),
    linked: line('linked', 'times', m.linked),
    atk: line('atk', 'percent', m.atk),
    move: line('move', 'percent', m.move),
    cooldown: line('cooldown', 'percent', m.cooldown),
    paced: cases.reduce((acc, item, at) => acc + mix.probs[at] * item.paced, 0),
  };
}
