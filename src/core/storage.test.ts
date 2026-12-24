import { describe, expect, it } from 'vitest';
import { sanitizePreset } from './storage';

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
