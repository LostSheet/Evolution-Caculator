import { describe, expect, it } from 'vitest';
import { defaultPreset, readStore, sanitizePreset, withBooks } from './storage';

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
