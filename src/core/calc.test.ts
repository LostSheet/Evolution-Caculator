import { describe, expect, it } from 'vitest';
import { evaluate } from './calc';
import { applyRateGuess, defaultSupports, noWeights } from './constants';
import { ENGRAVING_BY_ID, engravingValue } from './engravings';
import { FIVE, NO_BUFFS, critLink, fixed, pick, preset, specLink, speedLink, speedRows, still } from './fixtures';
import type { Metrics, SupporterId } from './types';

/** 짧은 버프의 유효율을 가동률로 채운 버프 표. 처음 값은 그 버프들이 0이다. */
const GUESSED = applyRateGuess(defaultSupports(), true);

/** 그 서포터 하나와만 간다. */
const only = (id: SupporterId) => ({ ...noWeights(), [id]: 1 });

function close(actual: Metrics, expected: Partial<Metrics>) {
  for (const [key, value] of Object.entries(expected)) {
    const digits = key === 'critRate' || key === 'critDamage' || key === 'atk' || key === 'move' ? 4 : 6;
    expect(actual[key as keyof Metrics], key).toBeCloseTo(value as number, digits);
  }
}

describe('후보 하나의 평가 (SPEC 9장)', () => {
  it('V1 — 고정 줄만', () => {
    const p = preset({ rows: [fixed('critRate', 9), fixed('bothSpeed', 14)] });
    const m = evaluate(p, { points: { crit: 16, spec: 0, swift: 8, prow: 8 }, pet: 'crit', picks: FIVE.map((id) => pick(id)) });
    close(m, {
      critRate: 94.7123, critDamage: 252, atk: 19.0489, move: 29.0489,
      critFactor: 2.439626, dealt: 2.010685, attack: 1.054, hit: 5.170207, cdRemain: 0.811889, dps: 6.368124,
    });
  });

  it('V2 — 속도 연동 · 칸 단계 · 각인 단계', () => {
    const p = preset({ rows: speedRows() });
    const m = evaluate(p, {
      points: { crit: 16, spec: 0, swift: 8, prow: 8 },
      pet: 'swift',
      picks: [
        pick('grudge', 7),
        pick('adrenaline'),
        pick('keen-blunt-weapon', 7, 2),
        pick('raid-captain'),
        pick('mass-increase', 3),
      ],
    });
    close(m, {
      critRate: 100.9857, critDamage: 301.7071, atk: 33.7975, move: 43.7975,
      critFactor: 3.036953, dealt: 2.236205, attack: 1.054, hit: 7.157977, cdRemain: 0.77753, dps: 9.206042,
    });
  });

  it('V3 — 치적 연동 · 치명타 시 피해 · 다중 치명타', () => {
    const p = preset({
      rows: [fixed('critRate', 24), fixed('critHit', 8), fixed('bothSpeed', 14), critLink(55), critLink(150, 25, 100)],
    });
    const picks = FIVE.map((id) => pick(id));
    close(evaluate(p, { points: { crit: 16, spec: 0, swift: 0, prow: 16 }, pet: 'prow', picks }), {
      critRate: 103.9857, critFactor: 2.782183, dealt: 2.310172, linked: 1.823529,
      hit: 12.353308, cdRemain: 0.98368, dps: 12.558261,
    });
    close(evaluate(p, { points: { crit: 10, spec: 0, swift: 6, prow: 16 }, pet: 'prow', picks }), {
      critRate: 82.5111, critFactor: 2.420511, dealt: 2.416647, linked: 1.665497,
      hit: 10.268449, cdRemain: 0.854836, dps: 12.01218,
    });
  });

  it('V4 — 특화 연동', () => {
    const p = preset({ rows: [fixed('critRate', 9), fixed('bothSpeed', 14), specLink(225.76, 1835, 65)] });
    const picks = FIVE.map((id) => pick(id));
    close(evaluate(p, { points: { crit: 16, spec: 16, swift: 0, prow: 0 }, pet: 'spec', picks }), {
      dealt: 1.547696, linked: 1.820172, hit: 6.985279,
    });
    close(evaluate(p, { points: { crit: 16, spec: 12, swift: 0, prow: 4 }, pet: 'spec', picks }), {
      dealt: 1.720986, linked: 1.641486, hit: 7.004868,
    });
  });

  it('조건부 각인은 비중만큼만 실린다', () => {
    const points = { crit: 16, spec: 0, swift: 8, prow: 8 };
    const hit = (...picks: ReturnType<typeof pick>[]) => evaluate(preset({}), { points, pet: 'crit', picks }).hit;
    const base = hit(pick('grudge'));
    // 마나 효율 증가: 유물 4단계 16% + 칸 7단계 5.25% = 21.25%
    expect(hit(pick('grudge'), pick('mp-efficiency-increase', 7, 4, 100)) / base).toBeCloseTo(1.2125, 9);
    expect(hit(pick('grudge'), pick('mp-efficiency-increase', 7, 4, 60)) / base).toBeCloseTo(1 + 0.6 * 0.2125, 9);
    expect(hit(pick('grudge'), pick('mp-efficiency-increase', 7, 4, 0)) / base).toBeCloseTo(1, 9);
    // 대가: 주는 피해 7.6%는 늘 붙고, 방향 성공 시의 15%만 비중을 탄다.
    expect(hit(pick('grudge'), pick('ambush-master', 0, 4, 100)) / base).toBeCloseTo(1.226, 9);
    expect(hit(pick('grudge'), pick('ambush-master', 0, 4, 80)) / base).toBeCloseTo(1 + 0.076 + 0.8 * 0.15, 9);
    expect(hit(pick('grudge'), pick('ambush-master', 7, 0, 0)) / base).toBeCloseTo(1 + 0.048 + 0.0475, 9);
    // 상시 각인은 비중과 무관하다.
    expect(hit(pick('grudge', 0, 4, 0))).toBeCloseTo(base, 12);
  });

  it('특성 연동 — 특화가 아닌 특성도 따라간다', () => {
    // 신속 1당 주는 피해 +0.15% → 신속 1000일 때 +150%.
    const at = (swift: number, ...rows: ReturnType<typeof fixed>[]) =>
      evaluate(preset({ rows }), { points: { crit: 16, spec: 0, swift, prow: 16 - swift }, pet: 'none' as const, picks: [] });
    for (const swift of [0, 7, 16]) {
      const plain = at(swift);
      const value = 76 + 100 * swift;
      expect(at(swift, specLink(150, 1000, null, 'swift')).hit / plain.hit).toBeCloseTo(1 + 0.0015 * value, 9);
      // 일부 스킬: 기준 수치(1000)에서 잰 딜 비중 60%에서 효과를 걷어낸 몫만큼만 실린다.
      const weight = (0.6 / 2.5) / (1 - 0.6 + 0.6 / 2.5);
      expect(at(swift, specLink(150, 1000, 60, 'swift')).linked).toBeCloseTo(1 + weight * 0.0015 * value, 9);
      // 다른 특성을 고르면 그 특성을 따라간다.
      expect(at(swift, specLink(150, 1000, null, 'prow')).linked).toBeCloseTo(1 + 0.0015 * (76 + 100 * (16 - swift)), 9);
      expect(at(swift, specLink(150, 1000, null, 'crit')).linked).toBeCloseTo(1 + 0.0015 * 1676, 9);
      expect(at(swift, specLink(150, 1000)).linked).toBeCloseTo(1 + 0.0015 * 76, 9);
    }
  });

  it('쿨감을 타지 않는 딜 — 그 몫은 쿨이 줄어도 빨라지지 않는다', () => {
    const at = (swift: number, ...rows: ReturnType<typeof fixed>[]) =>
      evaluate(preset({ rows }), { points: { crit: 16, spec: 0, swift, prow: 16 - swift }, pet: 'none' as const, picks: [] });
    /** 시간으로 잰 딜 가운데 쿨감을 타지 않는 몫. */
    const timeShare = (m: Metrics) => {
      const speed = m.dps / m.hit;
      const paced = (speed - 1) / (1 / m.cdRemain - 1);
      return (1 - paced) / speed;
    };

    for (const swift of [0, 8, 16]) {
      const plain = at(swift);
      // 꺼져 있으면 전과 같다: DPS = 한 방 ÷ 남은 쿨.
      expect(plain.dps).toBeCloseTo(plain.hit / plain.cdRemain, 9);
      // 전체가 쿨감을 타지 않으면 DPS는 한 방 그대로다.
      const all = at(swift, still(specLink(0, 1000, null, 'swift')));
      expect(all.hit).toBeCloseTo(plain.hit, 9);
      expect(all.dps).toBeCloseTo(all.hit, 9);
      // 절반(쿨감 0%에서 잰 비중)이면 절반만 빨라진다. 한 방은 그대로다.
      const half = at(swift, still(specLink(0, 1000, 50, 'swift')));
      expect(half.hit).toBeCloseTo(plain.hit, 9);
      expect(half.dps).toBeCloseTo(half.hit * (0.5 / half.cdRemain + 0.5), 9);
    }

    // 잰 비중은 시간으로 잰 것이다. 쿨감 20%에서 60%로 쟀다면, 같은 쿨감으로 다시 쟀을 때 60%가 나와야 한다.
    // 신속 8 · 펫 없음이면 신속 수치는 876이다.
    const measured = at(8);
    const cooldown = measured.cooldown;
    expect(timeShare(at(8, still(specLink(0, 1000, 60, 'swift'), cooldown)))).toBeCloseTo(0.6, 9);
    // 신속에 비례하는 보너스가 같이 걸려도 마찬가지다(기준 수치가 잰 때의 신속).
    expect(timeShare(at(8, still(specLink(131.4, 876, 60, 'swift'), cooldown)))).toBeCloseTo(0.6, 9);
    // 신속이 달라지면 그 딜의 몫도 달라진다 — 보너스가 커지는 만큼 늘고, 남들이 빨라지는 만큼 준다.
    const low = timeShare(at(0, still(specLink(131.4, 876, 60, 'swift'), cooldown)));
    const high = timeShare(at(16, still(specLink(131.4, 876, 60, 'swift'), cooldown)));
    expect(low).toBeLessThan(0.6);
    expect(high).toBeGreaterThan(0.6);

    // 치적 연동 줄에서도 같다.
    const crit = at(8, still(critLink(0, 50, 100)));
    expect(crit.dps).toBeCloseTo(crit.hit * (0.5 / crit.cdRemain + 0.5), 9);
  });

  it('항상 치명타 — 그 줄이 걸리는 스킬은 치적과 관계없이 터진다', () => {
    const cand = { points: { crit: 8, spec: 0, swift: 0, prow: 16 }, pet: 'none' as const, picks: [] };
    const run = (...rows: ReturnType<typeof fixed>[]) => evaluate(preset({ rows: [fixed('critDamage', -60), ...rows] }), cand);
    const plain = run();
    const c = plain.critRate / 100;
    const m = plain.critDamage / 100;
    expect(m).toBeCloseTo(1.4, 9);
    expect(c).toBeGreaterThan(0.2);
    expect(c).toBeLessThan(0.5);

    // 보통 스킬의 기댓값은 1 + c(m − 1), 늘 터지는 스킬은 m. 치적 1%당 0.7%는 거기에 곱해진다.
    const lift = m / (1 + c * (m - 1));
    expect(run(critLink(0, null, 100, true)).hit / plain.hit).toBeCloseTo(lift, 9);
    expect(run(critLink(70, null, 100, true)).hit / plain.hit).toBeCloseTo(lift * (1 + 0.7 * c), 9);
    // 체크를 끄면 보너스만 남는다.
    expect(run(critLink(70)).hit / plain.hit).toBeCloseTo(1 + 0.7 * c, 9);

    // 일부 스킬: 지금 치적에서 잰 딜 비중 60%라면, 효과를 걷어낸 몫은 그보다 작다. 넣고 다시 재면 60%로 돌아와야 한다.
    const gain = lift * (1 + 0.7 * c);
    const part = run(critLink(70, 60, plain.critRate, true)).hit / plain.hit;
    expect(part).toBeCloseTo(1 / (1 - 0.6 + 0.6 / gain), 9);
    const weight = (part - 1) / (gain - 1);
    expect((weight * gain) / (1 - weight + weight * gain)).toBeCloseTo(0.6, 9);

    // 치적이 100%를 넘으면 늘 터지는 것과 차이가 없다.
    const over = (...rows: ReturnType<typeof fixed>[]) => evaluate(preset({ rows: [fixed('critRate', 100), ...rows] }), cand).hit;
    expect(over(critLink(70, 60, 120, true))).toBeCloseTo(over(critLink(70, 60, 120)), 9);
  });

  it('버프 — 만찬 · 서포터 · 치명타 시너지', () => {
    const cand = { points: { crit: 16, spec: 0, swift: 8, prow: 8 }, pet: 'crit' as const, picks: [pick('raid-captain'), pick('adrenaline')] };
    const plain = evaluate(preset({}), cand);
    const withBuffs = (buffs: Partial<typeof NO_BUFFS>) => evaluate(preset({ buffs: { ...NO_BUFFS, ...buffs } }), cand);

    // 만찬과 바드: 지원 효과가 공격·이동 속도 9. 천상의 연주(공격 속도 8)는 유효율 0에서 시작한다.
    const bard = withBuffs({ feast: 5, weights: only('bard') });
    expect(bard.atk - plain.atk).toBeCloseTo(14, 9);
    // 가동률로 채우면 그 몫이 붙는다 — 8 × 59%.
    const filled = evaluate(preset({ buffs: { ...NO_BUFFS, feast: 5, weights: only('bard') } }), cand, GUESSED);
    expect(filled.atk - plain.atk).toBeCloseTo(14 + 8 * 0.59, 9);
    expect(bard.move - plain.move).toBeCloseTo(14, 9);
    expect(bard.critRate).toBeCloseTo(plain.critRate, 9);
    expect(withBuffs({ feast: 6 }).move - plain.move).toBeCloseTo(6, 9);

    // 에아달린: 공속 20 · 이속 10 · 치명타 저항 −9.
    const eadalin = withBuffs({ weights: only('eadalin') });
    expect(eadalin.atk - plain.atk).toBeCloseTo(20, 9);
    expect(eadalin.move - plain.move).toBeCloseTo(10, 9);
    expect(eadalin.critRate - plain.critRate).toBeCloseTo(9, 9);
    // 시너지는 준 사람 수로 센다. 치적은 9%씩 더하고, 에아달린의 것도 한 개로 센다.
    const syn = (critRate: number, critHit = 0) => ({ critRate, critHit });
    expect(withBuffs({ synergyCount: syn(1) }).critRate - plain.critRate).toBeCloseTo(9, 9);
    expect(withBuffs({ synergyCount: syn(2) }).critRate - plain.critRate).toBeCloseTo(18, 9);
    expect(withBuffs({ weights: only('eadalin'), synergyCount: syn(1) }).critRate - plain.critRate).toBeCloseTo(18, 9);

    // 치명타 시 피해 시너지는 8%씩 더해, 치적 100%까지만 붙는 k에 들어간다. 치명타 피해는 안 건드린다.
    const expected = (m: Metrics, k: number) => {
      const c = Math.min(m.critRate, 100) / 100;
      const cd = m.critDamage / 100;
      return 1 - c + c * cd * k + Math.max(m.critRate / 100 - 1, 0) * (cd - 1);
    };
    const two = withBuffs({ synergyCount: syn(0, 2) });
    expect(two.critDamage).toBeCloseTo(plain.critDamage, 9);
    expect(two.critFactor).toBeCloseTo(expected(plain, 1.16), 9);

    // 자기 쪽 '치명타 시 피해'(고정 수치 줄)와는 더하지 않고 곱한다.
    const own = evaluate(preset({ rows: [fixed('critHit', 10)], buffs: { ...NO_BUFFS, synergyCount: syn(0, 1) } }), cand);
    expect(own.critFactor).toBeCloseTo(expected(plain, 1.1 * 1.08), 9);

    // 아자키엘: 공이속 10 · 공격력 7(아드레날린의 5.4와 같은 묶음이라 더해진다).
    const azakiel = withBuffs({ weights: only('azakiel') });
    expect(azakiel.atk - plain.atk).toBeCloseTo(10, 9);
    expect(azakiel.attack).toBeCloseTo(1 + (5.4 + 7) / 100, 9);
  });

  it('서포터 — 유효율이 100% 아래인 버프는 켜진 경우와 꺼진 경우를 따로 계산해 섞는다', () => {
    // 돌격대장은 이동 속도를 주는 피해로 바꾼다. 신속 8이면 이속이 15%쯤이라, 홀리나이트의 신성한 보호(이속 24.6%)가
    // 꺼져 있으면 24%, 켜지면 상한 40%를 넘는다.
    const cand = { points: { crit: 16, spec: 0, swift: 8, prow: 8 }, pet: 'none' as const, picks: [pick('raid-captain')] };
    const withMove = (move: number) => evaluate(preset({ rows: [fixed('moveSpeed', move)] }), cand);
    const holy = evaluate(preset({ buffs: { ...NO_BUFFS, weights: only('holyknight') } }), cand, GUESSED);
    // 처음 값(유효율 0)에서는 지원 효과만 받는다 — 꺼진 경우와 같다.
    expect(evaluate(preset({ buffs: { ...NO_BUFFS, weights: only('holyknight') } }), cand).hit).toBeCloseTo(withMove(9).hit, 9);
    const on = withMove(9 + 24.6);
    const off = withMove(9);
    expect(on.move).toBeGreaterThan(40);
    expect(holy.hit).toBeCloseTo(0.67 * on.hit + 0.33 * off.hit, 9);
    expect(holy.dps).toBeCloseTo(0.67 * on.dps + 0.33 * off.dps, 9);
    expect(holy.move).toBeCloseTo(0.67 * on.move + 0.33 * off.move, 9);
    // 속도를 평균 내서 한 번에 계산하면 더 좋게 나온다 — 켜졌을 때 상한을 넘겨 버려진 몫까지 셈에 들어가서다.
    expect(withMove(9 + 24.6 * 0.67).hit).toBeGreaterThan(holy.hit * 1.01);
    // 공격 속도만 주는 천상의 축복(8% · 유효율 53%)은 딜을 못 바꾸니 평균만 얹는다.
    expect(holy.atk - evaluate(preset({}), cand).atk).toBeCloseTo(9 + 8 * 0.53, 9);
  });

  it('서포터 — 공격 속도를 따라가는 줄이 있으면 공속 버프도 경우를 가른다', () => {
    const cand = { points: { crit: 8, spec: 0, swift: 16, prow: 8 }, pet: 'swift' as const, picks: [] };
    const link = () => speedLink('atkSpeed', 150, 'critRate');
    // 신속 16 + 펫이면 공속이 31.5%다. 지원 효과 9%로 이미 상한이고, 천상의 연주는 넘치는 몫이라 치적을 못 올린다.
    const withAtk = (atk: number) => evaluate(preset({ rows: [link(), fixed('atkSpeed', atk), fixed('moveSpeed', 9)] }), cand);
    const bard = evaluate(preset({ rows: [link()], buffs: { ...NO_BUFFS, weights: only('bard') } }), cand, GUESSED);
    expect(bard.hit).toBeCloseTo(0.59 * withAtk(17).hit + 0.41 * withAtk(9).hit, 9);
    expect(bard.critRate).toBeCloseTo(withAtk(9).critRate, 9);
    // 신속 0이면 상한까지 멀어, 켜진 동안은 치적이 8 × 1.5 = 12 더 높다.
    const slow = { ...cand, points: { crit: 16, spec: 0, swift: 0, prow: 16 }, pet: 'none' as const };
    const at = (rows: ReturnType<typeof fixed>[], buffs = NO_BUFFS) => evaluate(preset({ rows: [link(), ...rows], buffs }), slow, GUESSED);
    const mixed = at([], { ...NO_BUFFS, weights: only('bard') });
    const up = at([fixed('atkSpeed', 17), fixed('moveSpeed', 9)]);
    const down = at([fixed('atkSpeed', 9), fixed('moveSpeed', 9)]);
    expect(up.critRate - down.critRate).toBeCloseTo(12, 9);
    expect(mixed.critRate).toBeCloseTo(0.59 * up.critRate + 0.41 * down.critRate, 9);
    expect(mixed.hit).toBeCloseTo(0.59 * up.hit + 0.41 * down.hit, 9);
  });

  it('서포터 — 전체 평균은 서포터마다의 값을 가중치로 평균 낸다. 버프 표를 고치면 그 값으로 계산한다', () => {
    const cand = { points: { crit: 12, spec: 0, swift: 8, prow: 12 }, pet: 'crit' as const, picks: [pick('raid-captain'), pick('adrenaline')] };
    const at = (weights: Record<SupporterId, number>, specs = GUESSED) =>
      evaluate(preset({ buffs: { ...NO_BUFFS, weights } }), cand, specs);
    const e = at(only('eadalin'));
    const a = at(only('azakiel'));
    const h = at(only('holyknight'));
    const mix = at({ ...noWeights(), eadalin: 3, azakiel: 1, holyknight: 4 });
    for (const key of ['hit', 'dps', 'critRate', 'atk', 'move', 'attack'] as const) {
      expect(mix[key], key).toBeCloseTo((3 * e[key] + 1 * a[key] + 4 * h[key]) / 8, 9);
    }
    // 가중치가 전부 0이면 서포터 없이 간다.
    expect(at(noWeights()).atk).toBeCloseTo(e.atk - 20, 9);

    // 저무는 달의 유효율을 90 → 40으로 낮추면 도화가와 갈 때의 이속이 그만큼 내려간다.
    const specs = defaultSupports();
    const moon = specs.artist.find((buff) => buff.id === 'setting-moon');
    if (!moon) throw new Error('저무는 달이 없다');
    const before = at(only('artist'), defaultSupports());
    moon.rate = 40;
    const after = at(only('artist'), specs);
    expect(before.move - after.move).toBeCloseTo(10 * 0.5, 9);
    expect(after.hit).toBeLessThan(before.hit);
    // 유효율 0은 없는 버프, 100은 늘 켜진 버프다.
    moon.rate = 0;
    expect(at(only('artist'), specs).move).toBeCloseTo(before.move - 9, 9);
    moon.rate = 100;
    expect(at(only('artist'), specs).move).toBeCloseTo(before.move + 1, 9);
  });

  it('각인 수치 — 유물 단계는 4등분, 칸 단계는 게임 툴팁의 표', () => {
    const value = (id: string, index: number, book: number, slot: number) =>
      engravingValue(ENGRAVING_BY_ID.get(id)!.effects[index], book, slot);
    expect(value('grudge', 0, 2, 5)).toBeCloseTo(19.5 + 3.75, 9);
    expect(value('cursed-doll', 0, 4, 7)).toBeCloseTo(22.25, 9); // 툴팁의 최종 적용 효과
    expect(value('hit-master', 0, 2, 7)).toBeCloseTo(20.75, 9); // 툴팁의 최종 적용 효과
    expect(value('ambush-master', 0, 4, 3)).toBeCloseTo(22.6 + 2.05, 9);
    expect(value('keen-blunt-weapon', 0, 0, 1)).toBeCloseTo(44 + 1.9, 9);
    expect(value('raid-captain', 0, 4, 7)).toBeCloseTo(48 + 13.15, 9);
    expect(value('adrenaline', 0, 0, 4)).toBeCloseTo((0.9 + 0.48) * 6, 9); // 공격력, 6중첩
    expect(value('adrenaline', 1, 3, 7)).toBeCloseTo(18.5, 9); // 치적은 칸 강화와 무관
    expect(value('precise-dagger', 0, 1, 0)).toBeCloseTo(18.75, 9);
    expect(value('ether-predator', 0, 4, 7)).toBeCloseTo((0.54 + 0.18) * 30, 9); // 공격력, 30중첩
    expect(value('sight-focus', 0, 2, 3)).toBeCloseTo(27.5 + 3, 9);
    expect(value('spirit-absorption', 0, 0, 0)).toBeCloseTo(13, 9);
    expect(value('barricade', 0, 1, 0)).toBeCloseTo(14.75, 9); // 툴팁의 최종 적용 효과
  });

  it('끈 줄은 없는 것으로 친다', () => {
    const rows = [fixed('critRate', 9), { ...critLink(55), on: false }];
    const cand = { points: { crit: 16, spec: 0, swift: 8, prow: 8 }, pet: 'crit' as const, picks: FIVE.map((id) => pick(id)) };
    expect(evaluate(preset({ rows }), cand).hit).toBeCloseTo(evaluate(preset({ rows: [fixed('critRate', 9)] }), cand).hit, 12);
  });
});
