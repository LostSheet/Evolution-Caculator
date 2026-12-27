import { describe, expect, it } from 'vitest';
import { applyRateGuess, defaultSupports } from './constants';
import { ENGRAVINGS, defaultSetting, settingOf } from './engravings';
import { engravingPool, search } from './search';
import {
  addPreset,
  defaultPreset,
  duplicatePreset,
  freshStore,
  missingDefaults,
  movePreset,
  readStore,
  removePreset,
  renamePreset,
  restoreDefaults,
  sanitizePreset,
  supportEdits,
  withBase,
  withBooks,
  type Store,
} from './storage';

const buffsOf = (buffs: unknown) => sanitizePreset({ id: 'a', name: '가', buffs })?.buffs;

describe('저장 꼴 옮기기 — 시너지', () => {
  it('준 사람 수로 든 것은 그대로 읽고, 범위를 벗어나면 자른다', () => {
    expect(buffsOf({ synergyCount: { critRate: 2, critHit: 1 } })?.synergyCount).toEqual({ critRate: 2, critHit: 1 });
    expect(buffsOf({ synergyCount: { critRate: 9, critHit: -1 } })?.synergyCount).toEqual({ critRate: 4, critHit: 0 });
  });

  it('켬/끔으로 들던 치명타 시너지는 한 개가 된다', () => {
    expect(buffsOf({ critSynergy: true })?.synergyCount).toEqual({ critRate: 1, critHit: 0 });
    expect(buffsOf({ critSynergy: false })?.synergyCount).toEqual({ critRate: 0, critHit: 0 });
  });

  it('%로 들던 것은 한 개의 값으로 나눠 개수로 옮기고, 치피는 버린다', () => {
    expect(buffsOf({ synergy: { critRate: 18, critDamage: 10, critHit: 8 } })?.synergyCount).toEqual({ critRate: 2, critHit: 1 });
    expect(buffsOf({ synergy: { critRate: 0, critDamage: 0, critHit: 0 } })?.synergyCount).toEqual({ critRate: 0, critHit: 0 });
  });
});

describe('유물 단계는 전체가 같이 쓴다', () => {
  const setting = (book: number, role = 'candidate', share = 0) => ({ book, role, share });

  it('프리셋의 유물 단계를 공용 값에 맞추고, 역할과 비중은 건드리지 않는다', () => {
    const preset = { ...defaultPreset('가'), engravings: { grudge: { book: 1, role: 'locked' as const, share: 0 }, 'hit-master': { book: 0, role: 'excluded' as const, share: 80 } } };
    const out = withBooks(preset, { grudge: 4, adrenaline: 2 });
    expect(out.engravings.grudge).toEqual({ book: 4, role: 'locked', share: 0 });
    expect(out.engravings['hit-master']).toEqual({ book: 0, role: 'excluded', share: 80 });
    // 프리셋이 안 건드린 각인도 유물 단계가 있으면 기본 설정으로 생긴다.
    expect(out.engravings.adrenaline).toEqual({ book: 2, role: 'candidate', share: 0 });
    expect(out.engravings['cursed-doll']).toBeUndefined();
  });

  it('공용 값이 없던 저장분은 프리셋들 가운데 가장 높은 단계로 맞춘다', () => {
    const store = readStore({
      activeId: 'b',
      presets: [
        { id: 'a', name: '가', engravings: { grudge: setting(4), 'cursed-doll': setting(0), 'hit-master': setting(2, 'candidate', 100) } },
        { id: 'b', name: '나', engravings: { grudge: setting(2, 'locked'), 'cursed-doll': setting(4), 'hit-master': setting(2, 'excluded', 30) } },
      ],
    });
    expect(store.books.grudge).toBe(4);
    expect(store.books['cursed-doll']).toBe(4);
    expect(store.books['hit-master']).toBe(2);
    expect(store.books.adrenaline).toBe(0);
    expect(store.presets[0].engravings['cursed-doll']).toEqual(setting(4));
    expect(store.presets[1].engravings.grudge).toEqual(setting(4, 'locked'));
    expect(store.presets[1].engravings['hit-master']).toEqual(setting(2, 'excluded', 30));
    expect(store.activeId).toBe('b');
  });

  it('공용 값이 있으면 그것을 따른다', () => {
    const store = readStore({
      books: { grudge: 3, 'cursed-doll': 9 },
      presets: [{ id: 'a', name: '가', engravings: { grudge: setting(4), 'cursed-doll': setting(0) } }],
    });
    expect(store.books.grudge).toBe(3);
    expect(store.books['cursed-doll']).toBe(4);
    expect(store.presets[0].engravings.grudge.book).toBe(3);
    expect(store.presets[0].engravings['cursed-doll'].book).toBe(4);
  });
});

describe('기타 묶음의 각인', () => {
  const read = (role: string) =>
    sanitizePreset({ id: 'a', name: '가', engravings: { 'magick-stream': { book: 2, role, share: 0 }, grudge: { book: 4, role, share: 0 } } })?.engravings;

  it('후보로 저장돼 있던 것은 제외로 옮긴다. 고정과 제외는 그대로다', () => {
    expect(read('candidate')?.['magick-stream'].role).toBe('excluded');
    expect(read('candidate')?.grudge.role).toBe('candidate');
    expect(read('locked')?.['magick-stream'].role).toBe('locked');
    expect(read('excluded')?.['magick-stream'].role).toBe('excluded');
  });
});

describe('서포터', () => {
  const weights = (buffs: unknown) => buffsOf(buffs)?.weights;
  const none = { bard: 0, holyknight: 0, valkyrie: 0, artist: 0, eadalin: 0, azakiel: 0 };

  it('가중치는 그대로 읽고, 범위를 벗어나면 자른다', () => {
    expect(weights({ weights: { bard: 2, eadalin: 5 } })).toEqual({ ...none, bard: 2, eadalin: 5 });
    expect(weights({ weights: { bard: 99, eadalin: -3, artist: 1.6 } })).toEqual({ ...none, bard: 9, artist: 2 });
  });

  it('하나만 고르던 옛 저장분 — 고른 서포터에 1점. 파티 서포터는 서포터 직업 넷에', () => {
    expect(weights({ support: 'eadalin' })).toEqual({ ...none, eadalin: 1 });
    expect(weights({ support: 'azakiel' })).toEqual({ ...none, azakiel: 1 });
    expect(weights({ support: 'party' })).toEqual({ ...none, bard: 1, holyknight: 1, valkyrie: 1, artist: 1 });
    expect(weights({ support: true })).toEqual({ ...none, bard: 1, holyknight: 1, valkyrie: 1, artist: 1 });
    expect(weights({ support: 'none' })).toEqual(none);
    expect(weights({})).toEqual(none);
  });

  it('버프 표는 저장소에 한 벌 — 없으면 처음 값, 있으면 숫자만 가져온다', () => {
    const fresh = readStore({ presets: [{ id: 'a', name: '가' }] });
    // 짧은 버프(난치기)는 유효율 0에서 시작하고, 저무는 달은 90이다.
    expect(fresh.supports.artist.map((buff) => [buff.id, buff.move, buff.rate])).toEqual([['common', 9, 100], ['orchid', 0, 0], ['setting-moon', 10, 90]]);
    expect(fresh.supports.holyknight.map((buff) => buff.rate)).toEqual([100, 0, 0]);
    expect(fresh.supports.eadalin[0]).toMatchObject({ atk: 20, move: 10, crit: 9, rate: 100 });

    const saved = readStore({
      version: 2,
      supports: {
        artist: [{ id: 'setting-moon', label: '바꾼 이름', move: 12, rate: 140 }, { id: 'gone', move: 99, rate: 50 }],
        eadalin: 'broken',
      },
      presets: [{ id: 'a', name: '가' }],
    });
    const moon = saved.supports.artist[2];
    // 이름과 버프의 목록은 코드의 것, 숫자는 저장분의 것. 유효율은 0~100으로 자른다.
    expect(moon).toMatchObject({ id: 'setting-moon', label: '저무는 달', move: 12, rate: 100, atk: 0 });
    expect(saved.supports.artist).toHaveLength(3);
    expect(saved.supports.eadalin[0].atk).toBe(20);
  });

  it('저장분에는 고친 숫자만 든다 — 처음 값이 바뀌면 안 고친 칸은 따라간다', () => {
    expect(supportEdits(defaultSupports())).toEqual({});
    const specs = defaultSupports();
    specs.artist[2].rate = 70;
    specs.eadalin[0].atk = 18;
    specs.eadalin[0].crit = 0;
    const edits = supportEdits(specs);
    expect(edits).toEqual({ artist: [{ id: 'setting-moon', rate: 70 }], eadalin: [{ id: 'radiant-blessing', atk: 18, crit: 0 }] });
    // 다시 읽으면 고친 꼴 그대로다.
    expect(readStore({ version: 2, supports: edits, presets: [{ id: 'a', name: '가' }] }).supports).toEqual(specs);
    // 가동률로 채운 것도 고친 것이다.
    expect(supportEdits(applyRateGuess(defaultSupports(), true)).holyknight).toEqual([
      { id: 'heavenly-blessing', rate: 53 },
      { id: 'holy-protection', rate: 67 },
    ]);
  });

  it('2 앞의 저장분은 버프 표를 통째로 들었다 — 버리고 처음 값에서 시작한다', () => {
    const old = readStore({
      version: 1,
      supports: { holyknight: [{ id: 'holy-protection', atk: 0, move: 24.6, attack: 0, crit: 0, rate: 67 }], artist: [{ id: 'setting-moon', rate: 40 }] },
      presets: [{ id: 'a', name: '가' }],
    });
    expect(old.supports).toEqual(defaultSupports());
    expect(old.version).toBe(2);
  });
});

describe('특성 기본값은 전체가 같이 쓴다', () => {
  const base = (crit: number, spec = 76, swift = 76, prow = 76) => ({ crit, spec, swift, prow });

  it('프리셋의 기본값을 공용 값에 맞춘다. 다른 것은 건드리지 않는다', () => {
    const preset = { ...defaultPreset('가'), base: base(90), pet: 'swift' as const };
    const out = withBase(preset, base(76, 80));
    expect(out.base).toEqual(base(76, 80));
    expect(out.pet).toBe('swift');
    expect(out.name).toBe('가');
  });

  it('공용 값이 없던 저장분 — 특성마다 가장 많이 적힌 값, 수가 같으면 보고 있던 프리셋의 값', () => {
    const store = readStore({
      activeId: 'c',
      presets: [
        { id: 'a', name: '가', base: base(76, 76, 76, 100) },
        { id: 'b', name: '나', base: base(76, 76, 90, 76) },
        { id: 'c', name: '다', base: base(120, 76, 90, 50) },
      ],
    });
    // 치명 76이 둘, 신속 90이 둘. 기량은 셋이 다 달라 보고 있던 '다'의 50.
    expect(store.base).toEqual(base(76, 76, 90, 50));
    for (const preset of store.presets) expect(preset.base).toEqual(store.base);
  });

  it('공용 값이 있으면 그것을 따른다. 빠지거나 깨진 칸과 처음 만든 저장소는 처음 값(76 · 75 · 77 · 79)이다', () => {
    const store = readStore({ base: { crit: 80, spec: -5, swift: 'x' }, presets: [{ id: 'a', name: '가', base: base(200) }] });
    expect(store.base).toEqual(base(80, 0, 77, 79));
    expect(store.presets[0].base).toEqual(store.base);
    expect(readStore({ presets: [{ id: 'a', name: '가' }] }).base).toEqual(base(76, 75, 77, 79));
    expect(freshStore().base).toEqual(base(76, 75, 77, 79));
    for (const preset of freshStore().presets) expect(preset.base).toEqual(base(76, 75, 77, 79));
  });
});

describe('처음 여는 저장소', () => {
  const store = freshStore();

  it('직업마다의 프리셋이 깔려 있다 — 트레이서와 발키리가 맨 위', () => {
    expect(store.presets.map((preset) => preset.name)).toEqual([
      '셀레스티얼 보우 트레이서', '빛의 기사 발키리', '질풍노도 기상술사', '상소 서머너',
      '만월 소울이터', '업화 가나', '환각 환수사', '역천 기공',
    ]);
    expect(store.activeId).toBe(store.presets[0].id);
    expect(new Set(store.presets.map((preset) => preset.id)).size).toBe(store.presets.length);
    // 줄의 id도 프리셋 안에서 겹치지 않는다.
    for (const preset of store.presets) expect(new Set(preset.rows.map((row) => row.id)).size).toBe(preset.rows.length);
  });

  it('유물 단계는 모든 각인이 4다', () => {
    for (const def of ENGRAVINGS) expect(store.books[def.id], def.id).toBe(4);
    for (const preset of store.presets) {
      for (const def of ENGRAVINGS) expect(preset.engravings[def.id].book, `${preset.name} ${def.id}`).toBe(4);
    }
  });

  it('깔린 프리셋은 전부 계산이 된다', () => {
    for (const preset of store.presets) {
      const result = search(preset, { supports: store.supports });
      expect(result.lockedOver, preset.name).toBe(false);
      expect(result.free.length, preset.name).toBeGreaterThan(0);
    }
  });

  it('다시 읽어도 같은 저장소다', () => {
    const again = readStore(JSON.parse(JSON.stringify(store)));
    expect(again.presets).toEqual(store.presets);
    expect(again.books).toEqual(store.books);
  });
});

describe('처음부터 제외해 두는 각인', () => {
  it('에테르 포식자는 제외에서 시작한다. 다른 상시 각인은 후보다', () => {
    const role = (id: string) => defaultSetting(ENGRAVINGS.find((item) => item.id === id)).role;
    expect(role('ether-predator')).toBe('excluded');
    expect(role('magick-stream')).toBe('excluded');
    for (const id of ['grudge', 'cursed-doll', 'mass-increase', 'adrenaline', 'keen-blunt-weapon', 'raid-captain', 'precise-dagger', 'spirit-absorption']) {
      expect(role(id), id).toBe('candidate');
    }
    // 아무것도 안 적은 프리셋의 탐색에 에테르 포식자는 없다.
    expect(settingOf({}, 'ether-predator').role).toBe('excluded');
    expect(engravingPool(defaultPreset('가')).some((item) => item.id === 'ether-predator')).toBe(false);
  });

  it('후보로 적어 둔 저장분은 그대로 후보다', () => {
    const preset = sanitizePreset({ id: 'a', name: '가', engravings: { 'ether-predator': { book: 4, role: 'candidate', share: 0 } } });
    expect(preset?.engravings['ether-predator'].role).toBe('candidate');
  });
});

describe('프리셋 목록 다루기', () => {
  const start = (): Store => {
    const store = freshStore();
    return { ...store, books: { ...store.books, grudge: 2 }, base: { ...store.base, crit: 90 } };
  };
  const names = (store: Store) => store.presets.map((preset) => preset.name);

  it('새 프리셋은 맨 끝에 서고 열린다. 전체 공용 값을 입고 온다', () => {
    const store = addPreset(start());
    const made = store.presets[store.presets.length - 1];
    expect(made.name).toBe('새 프리셋');
    expect(store.activeId).toBe(made.id);
    expect(made.base.crit).toBe(90);
    expect(made.engravings.grudge.book).toBe(2);
    // 이름이 겹치면 번호가 붙는다.
    expect(names(addPreset(store)).slice(-1)).toEqual(['새 프리셋 2']);
  });

  it('복제는 바로 뒤에 끼고 열린다', () => {
    const before = start();
    const store = duplicatePreset(before, before.presets[1].id);
    expect(names(store).slice(0, 4)).toEqual(['셀레스티얼 보우 트레이서', '빛의 기사 발키리', '빛의 기사 발키리 사본', '질풍노도 기상술사']);
    expect(store.activeId).toBe(store.presets[2].id);
    expect(store.presets[2].id).not.toBe(store.presets[1].id);
    expect(store.presets[2].rows.map((row) => row.id)).not.toEqual(store.presets[1].rows.map((row) => row.id));
    expect(duplicatePreset(before, '없는 것')).toBe(before);
  });

  it('이름 바꾸기 — 앞뒤 공백은 떼고, 빈 이름은 받지 않는다', () => {
    const before = start();
    const id = before.presets[2].id;
    expect(renamePreset(before, id, '  내 기상  ').presets[2].name).toBe('내 기상');
    expect(renamePreset(before, id, '   ')).toBe(before);
  });

  it('지우기 — 열려 있던 것을 지우면 앞의 것이 열리고, 마지막 하나는 못 지운다', () => {
    const before = { ...start(), activeId: 'summoner' };
    const gone = removePreset(before, 'summoner');
    expect(names(gone)).not.toContain('상소 서머너');
    expect(gone.activeId).toBe('aeromancer');
    // 다른 것을 지우면 열려 있는 것은 그대로다.
    expect(removePreset(before, 'tracer').activeId).toBe('summoner');
    // 맨 앞을 지우면 새 맨 앞이 열린다.
    expect(removePreset({ ...before, activeId: 'tracer' }, 'tracer').activeId).toBe('valkyrie');
    let last = before;
    for (const preset of before.presets.slice(1)) last = removePreset(last, preset.id);
    expect(last.presets).toHaveLength(1);
    expect(removePreset(last, last.presets[0].id)).toBe(last);
  });

  it('옮기기 — 한 칸씩, 끝에서는 그대로', () => {
    const before = start();
    expect(names(movePreset(before, 'valkyrie', -1)).slice(0, 2)).toEqual(['빛의 기사 발키리', '셀레스티얼 보우 트레이서']);
    expect(names(movePreset(before, 'tracer', 1)).slice(0, 2)).toEqual(['빛의 기사 발키리', '셀레스티얼 보우 트레이서']);
    expect(movePreset(before, 'tracer', -1)).toBe(before);
    expect(movePreset(before, 'soulfist', 1)).toBe(before);
    expect(movePreset(before, 'valkyrie', -1).activeId).toBe(before.activeId);
  });

  it('기본 프리셋 불러오기 — 이름이 없는 것만 끝에 더하고, 있던 것은 건드리지 않는다', () => {
    const before = start();
    expect(missingDefaults(before)).toHaveLength(0);
    expect(restoreDefaults(before)).toBe(before);

    // 하나는 지우고, 하나는 이름을 바꿨다. 이름을 바꾼 것은 없는 것으로 쳐서 새로 더한다(id가 겹치지 않게).
    const changed = renamePreset(removePreset(before, 'soulfist'), 'tracer', '내 트레이서');
    expect(missingDefaults(changed).map((preset) => preset.name)).toEqual(['셀레스티얼 보우 트레이서', '역천 기공']);
    const restored = restoreDefaults(changed);
    expect(names(restored).slice(-2)).toEqual(['셀레스티얼 보우 트레이서', '역천 기공']);
    expect(names(restored)[0]).toBe('내 트레이서');
    expect(restored.activeId).toBe(changed.activeId);
    expect(new Set(restored.presets.map((preset) => preset.id)).size).toBe(restored.presets.length);
    // 전체 공용 값을 입고 온다.
    expect(restored.presets[restored.presets.length - 1].engravings.grudge.book).toBe(2);
    expect(restored.presets[restored.presets.length - 1].base.crit).toBe(90);
  });
});

