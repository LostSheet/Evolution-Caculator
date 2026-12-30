import { describe, expect, it } from 'vitest';
import { averageMix, compile, evaluate, scenarios } from './calc';
import { applyRateGuess, defaultSupports } from './constants';
import { CORES, CORE_SLOTS, coreCounts, coreOf, coreSteps, coreTotals, defaultCores } from './cores';
import { combine, explain, type Detail } from './explain';
import { NO_BUFFS, fixed, pick, preset } from './fixtures';
import { FOODS, foodOf, weaponPower } from './foods';
import { search } from './search';
import { freshStore, readStore } from './storage';
import type { CoreId, Cores, Preset } from './types';

const LINES = ['critRate', 'critDamage', 'critHit', 'dealt', 'attack', 'linked', 'atk', 'move', 'cooldown'] as const;

/** 항목을 다시 합치면 합계가 나오고, 합계를 곱하면 한 방과 DPS가 나온다. */
function checkExact(d: Detail) {
  for (const key of LINES) expect(combine(d[key]), key).toBeCloseTo(d[key].total, 8);
  const c = d.critRate.total / 100;
  const damage = d.critDamage.total / 100;
  const h = Math.min(c, 1);
  const crit = 1 - h + h * damage * d.critHit.total + Math.max(c - 1, 0) * (damage - 1);
  expect(crit).toBeCloseTo(d.m.critFactor, 8);
  const hit = crit * d.dealt.total * d.attack.total * d.linked.total;
  expect(hit).toBeCloseTo(d.m.hit, 7);
  const left = 1 - d.cooldown.total / 100;
  expect(hit * (d.paced / left + 1 - d.paced)).toBeCloseTo(d.m.dps, 7);
}

const withCores = (patch: Partial<Record<keyof Cores, [CoreId, 'relic' | 'ancient', 10 | 14 | 17 | 18 | 19 | 20]>>): Cores => {
  const cores = defaultCores();
  for (const [slot, value] of Object.entries(patch)) cores[slot as keyof Cores] = { id: value[0], grade: value[1], points: value[2] };
  return cores;
};

describe('계산 내역 (SPEC 5.6)', () => {
  it('기본 프리셋마다, 서포터 하나로 볼 때 항목을 합치면 계산값이 그대로 나온다', () => {
    let seen = 0;
    for (const base of freshStore().presets) {
      const full: Preset = {
        ...base,
        slots: [7, 5, 3, 1, 0],
        buffs: { ...base.buffs, food: 'move3' },
        cores: withCores({ sun: ['nimble', 'ancient', 18], moon: ['crushing', 'relic', 17], star: ['speed', 'relic', 20] }),
      };
      for (const p of [base, full]) {
        const result = search(p);
        const picks = [result.free[0], result.free[result.free.length >> 1], result.free[result.free.length - 1]];
        for (const scenario of scenarios(p, defaultSupports())) {
          if (scenario.mix.states.length !== 1) continue;
          for (const point of picks) {
            const d = explain(p, point.cand, scenario.mix, '서포터');
            expect(d.exact).toBe(true);
            checkExact(d);
            seen += 1;
          }
        }
      }
    }
    expect(seen).toBeGreaterThan(100);
  });

  it('쿨감을 타지 않는 줄 · 쿨감 각인 · 무공 요리 · 계산에 안 들어가는 코어가 있어도 맞는다', () => {
    const p = preset({
      buffs: { ...NO_BUFFS, food: 'weapon2', synergyCount: { critRate: 1, critHit: 2 } },
      cores: withCores({ sun: ['flowing-mana', 'ancient', 20], moon: ['deadly-mark', 'relic', 17], star: ['attack', 'relic', 17] }),
      rows: [
        fixed('critHit', 10),
        fixed('attackPower', 6),
        { id: 'c', kind: 'crit', on: true, label: '비례', bonus: 70, share: 40, atCrit: 80, always: true, noCooldown: true, atCooldown: 10 },
        { id: 's', kind: 'spec', on: true, label: '', stat: 'prow', bonus: 50, atSpec: 1000, share: null, noCooldown: false, atCooldown: 0 },
        { id: 'z', kind: 'spec', on: true, label: '기준 없음', stat: 'spec', bonus: 50, atSpec: 0, share: null, noCooldown: false, atCooldown: 0 },
      ],
    });
    const cand = {
      points: { crit: 10, spec: 0, swift: 8, prow: 14 },
      pet: 'swift' as const,
      picks: ['grudge', 'adrenaline', 'raid-captain', 'magick-stream', 'keen-blunt-weapon'].map((id) => pick(id)),
    };
    const d = explain(p, cand, { states: [compile(p)], probs: [1], atk: 0 }, '서포터');
    checkExact(d);
    expect(d.paced).toBeLessThan(1);
    expect(d.linked.terms.map((term) => term.label)).toEqual(['비례', '특성 비례']);
    expect(d.cooldown.terms[1].label).toBe('마나의 흐름');
    expect(d.critHit.terms.map((term) => term.label)).toContain('치명적인 흔적 코어');
    expect(d.attack.terms.map((term) => term.label)).toContain('요리');
  });

  it('경우가 여럿이면 항목은 평균이고, 합계는 화면에 쓰는 값 그대로다', () => {
    const p = freshStore().presets[0];
    const specs = applyRateGuess(defaultSupports(), true);
    const cand = search(p, { supports: specs }).free[0].cand;
    const d = explain(p, cand, averageMix(scenarios(p, specs)), '서포터 평균');
    expect(d.exact).toBe(false);
    expect(d.m).toEqual(evaluate(p, cand, specs));
    // 더하기만 하는 것들은 평균을 내도 맞는다.
    for (const key of ['critRate', 'critDamage', 'atk', 'move', 'cooldown'] as const) expect(combine(d[key]), key).toBeCloseTo(d[key].total, 8);
  });
});

describe('혼돈 코어와 요리 (SPEC 5.1 · 7.1)', () => {
  const total = (id: CoreId, grade: 'relic' | 'ancient', points: 10 | 14 | 17 | 18 | 19 | 20) =>
    Object.fromEntries(coreTotals(coreOf(id)!, { id, grade, points }).map((item) => [item.target, item.value]));

  it('포인트까지 쌓인 합계', () => {
    expect(total('dazzling', 'relic', 20)).toEqual({ critHit: 1.1 });
    expect(total('dazzling', 'ancient', 17)).toEqual({ critHit: 1.65 });
    expect(total('nimble', 'relic', 17)).toEqual({ critDamage: 4.2, atkSpeed: 3 });
    expect(total('nimble', 'ancient', 20)).toEqual({ critDamage: 8.35, atkSpeed: 4 });
    expect(total('crushing', 'relic', 14)).toEqual({ critRate: 0.65 });
    expect(total('crushing', 'ancient', 20)).toEqual({ critRate: 3.88 });
    expect(total('deadly-mark', 'relic', 14)).toEqual({ critHit: 0.3 });
    expect(total('deadly-mark', 'relic', 20)).toEqual({ critHit: 0.9 });
    expect(total('deadly-mark', 'ancient', 17)).toEqual({ critHit: 1.5 });
    expect(total('speed', 'relic', 10)).toEqual({ atkSpeed: 0.9 });
    expect(total('speed', 'ancient', 20)).toEqual({ atkSpeed: 4.5, moveSpeed: 4.5 });
  });

  it('목록은 게임 그대로 자리마다 여섯이고, 계산에 들어가는 것은 다섯이다', () => {
    const names = (slot: (typeof CORE_SLOTS)[number]) => CORES.filter((item) => item.slot === slot).map((item) => item.name);
    expect(names('sun')).toEqual(['현란한 공격', '안정적인 공격', '재빠른 공격', '신념의 강화', '흐르는 마나', '불굴의 강화']);
    expect(names('moon')).toEqual(['불타는 일격', '흡수의 일격', '부수는 일격', '낙인의 흔적', '강철의 흔적', '치명적인 흔적']);
    expect(names('star')).toEqual(['공격', '무기', '구원', '생명', '속도', '방어']);
    expect(new Set(CORES.map((item) => item.id)).size).toBe(18);
    expect(CORES.filter(coreCounts).map((item) => item.id)).toEqual(['dazzling', 'nimble', 'crushing', 'deadly-mark', 'speed']);
  });

  it('설명에는 계산에 안 넣는 효과도 나온다 — 합계에는 안 들어간다', () => {
    const steps = (id: CoreId, grade: 'relic' | 'ancient') =>
      coreSteps(coreOf(id)!, { id, grade, points: 20 }).map((step) => [step.label, step.values.length, step.rest.map((item) => `${item.label} ${item.value}`.trim()).join(' · ') || null]);
    expect(steps('dazzling', 'ancient')).toEqual([
      ['10P', 1, null],
      ['14P', 0, '적에게 주는 피해 +0.5%'],
      ['17P', 1, '적에게 주는 피해 +1.7%'],
      ['18 · 19 · 20P', 0, '적에게 주는 피해 +0.16%'],
    ]);
    expect(steps('deadly-mark', 'relic')[2]).toEqual(['17P', 1, '무력화 피해량 +4%']);
    // 어느 코어든 네 줄이 다 찬다 — 빠뜨린 효과가 없다.
    for (const def of CORES) for (const grade of ['relic', 'ancient'] as const) expect(steps(def.id, grade), def.name).toHaveLength(4);
  });

  it('등급을 안 고르는 코어는 고대 값을 괄호에 같이 적고, 닿은 포인트가 없다', () => {
    const steps = coreSteps(coreOf('burning')!, null);
    expect(steps.every((step) => !step.reached && step.values.length === 0)).toBe(true);
    expect(steps[2].rest).toEqual([
      { label: '보스 이상 적에게 주는 피해', value: '+1% (고대 +2%)' },
      { label: '화상 피해량', value: '+100% (고대 +150%)' },
    ]);
    // 등급에 따라 다른 것은 17P뿐이다.
    for (const def of CORES) for (const key of ['p10', 'p14', 'p18'] as const) for (const item of def.rest?.[key] ?? []) expect(item.ancient, def.name).toBeUndefined();
    for (const def of CORES) for (const item of def.rest?.p17 ?? []) expect(item.ancient, def.name).toBeDefined();
  });

  it('계산에 안 들어가는 코어는 무엇을 골라도 안 낀 것과 같다', () => {
    const cand = { points: { crit: 12, spec: 0, swift: 4, prow: 16 }, pet: 'crit' as const, picks: [pick('adrenaline'), pick('magick-stream')] };
    const none = evaluate(preset({}), cand);
    for (const def of CORES.filter((item) => !coreCounts(item))) {
      expect(coreTotals(def, { id: def.id, grade: 'ancient', points: 20 }), def.name).toEqual([]);
      expect(evaluate(preset({ cores: withCores({ [def.slot]: [def.id, 'ancient', 20] }) }), cand), def.name).toEqual(none);
    }
  });

  it('등급이 바꾸는 것은 17P에서 더해지는 값뿐이다', () => {
    for (const def of CORES) {
      const at = (grade: 'relic' | 'ancient') => coreSteps(def, { id: def.id, grade, points: 20 });
      at('relic').forEach((step, i) => {
        if (step.label === '17P') expect(step, def.name).not.toEqual(at('ancient')[i]);
        else expect(step, def.name).toEqual(at('ancient')[i]);
      });
    }
  });

  it('코어는 효과 줄의 고정 수치로 적은 것과 같다', () => {
    const cand = { points: { crit: 12, spec: 0, swift: 4, prow: 16 }, pet: 'crit' as const, picks: [pick('grudge'), pick('raid-captain')] };
    const cores = preset({ cores: withCores({ sun: ['nimble', 'ancient', 17], moon: ['crushing', 'relic', 17], star: ['speed', 'relic', 18] }) });
    const rows = preset({ rows: [fixed('atkSpeed', 4 + 3), fixed('critDamage', 7), fixed('critRate', 1.95), fixed('moveSpeed', 3)] });
    expect(evaluate(cores, cand).hit).toBeCloseTo(evaluate(rows, cand).hit, 10);
    expect(evaluate(cores, cand).dps).toBeCloseTo(evaluate(rows, cand).dps, 10);
  });

  it('요리 — 속도는 더하고, 무기 공격력은 제곱근만큼 공격력에 곱한다', () => {
    const cand = { points: { crit: 16, spec: 0, swift: 0, prow: 16 }, pet: 'crit' as const, picks: [pick('adrenaline'), pick('raid-captain')] };
    const at = (food: Preset['buffs']['food']) => evaluate(preset({ buffs: { ...NO_BUFFS, food } }), cand);
    const none = at('none');
    expect(at('atk3').atk - none.atk).toBeCloseTo(3, 10);
    expect(at('atk3').move).toBeCloseTo(none.move, 10);
    expect(at('move3').move - none.move).toBeCloseTo(3, 10);
    expect(at('move3').hit).toBeGreaterThan(none.hit);
    expect(at('weapon1').hit / none.hit).toBeCloseTo(Math.sqrt(1.01), 10);
    expect(at('weapon2').hit / none.hit).toBeCloseTo(Math.sqrt(1.02), 10);
    expect(weaponPower(foodOf(undefined))).toBe(1);
    expect(FOODS).toHaveLength(5);
  });

  it('저장 — 없던 저장분은 없음으로 읽고, 자리에 안 맞는 코어는 버린다', () => {
    const read = (patch: object) => readStore({ presets: [{ id: 'a', name: '가', ...patch }] }).presets[0];
    expect(read({}).cores).toEqual(defaultCores());
    expect(read({ buffs: { feast: 5 } }).buffs.food).toBe('none');
    expect(read({ buffs: { food: 'weapon2' } }).buffs.food).toBe('weapon2');
    expect(read({ buffs: { food: 'cake' } }).buffs.food).toBe('none');
    const sun = { id: 'nimble', grade: 'ancient', points: 18 };
    expect(read({ cores: { sun } }).cores.sun).toEqual(sun);
    expect(read({ cores: { moon: sun } }).cores.moon).toEqual({ id: null, grade: 'ancient', points: 18 });
    // 계산에 안 들어가는 코어도 고른 그대로 남는다.
    const burning = { id: 'burning', grade: 'relic', points: 17 };
    expect(read({ cores: { moon: burning } }).cores.moon).toEqual(burning);
    expect(read({ cores: { star: { id: 'speed', grade: 'hero', points: 15 } } }).cores.star).toEqual({ id: 'speed', grade: 'relic', points: 17 });
  });
});
