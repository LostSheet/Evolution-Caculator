import { describe, expect, it } from 'vitest';
import { cleanKey, pickCrystal, type MarketItem } from './market';
import { freshState, parseState } from './store';

const item = (over: Partial<MarketItem>): MarketItem => ({
  Name: '생명의 결정',
  BundleCount: 100,
  YDayAvgPrice: 590.4,
  RecentPrice: 586,
  CurrentMinPrice: 586,
  ...over,
});

describe('거래소 결과 고르기', () => {
  it('이름이 꼭 같은 것의 최저가와 어제 평균가', () => {
    expect(pickCrystal([item({ Name: '빛나는 생명의 결정', CurrentMinPrice: 9000 }), item({})])).toEqual({ min: 586, yday: 590.4, bundle: 100 });
  });

  it('이름 끝에 공백이 붙어 와도 찾는다 — 거래소가 실제로 그렇게 준다', () => {
    expect(pickCrystal([item({ Name: '생명의 결정 ', YDayAvgPrice: 588.4, CurrentMinPrice: 643 })])).toEqual({ min: 643, yday: 588.4, bundle: 100 });
  });

  it('없으면 null', () => {
    expect(pickCrystal([])).toBeNull();
    expect(pickCrystal(null)).toBeNull();
    expect(pickCrystal([item({ Name: '생명의 결정 주머니' })])).toBeNull();
  });

  it('매물이 없어 최저가가 0이면 쓰지 않는다', () => {
    expect(pickCrystal([item({ CurrentMinPrice: 0 })])).toBeNull();
  });
});

describe('키 다듬기', () => {
  it('앞의 bearer와 공백을 뗀다', () => {
    expect(cleanKey('  bearer abc.def  ')).toBe('abc.def');
    expect(cleanKey('Bearer   abc')).toBe('abc');
    expect(cleanKey('abc')).toBe('abc');
    expect(cleanKey('   ')).toBe('');
  });
});

describe('저장 읽기', () => {
  it('비었거나 깨졌으면 처음 값', () => {
    expect(parseState(null)).toEqual(freshState());
    expect(parseState('{')).toEqual(freshState());
    expect(parseState('null')).toEqual(freshState());
  });

  it('못 읽는 칸만 처음 값으로 메운다', () => {
    const state = parseState(JSON.stringify({ input: { crystalGold: 9800, crystalPrice: -3, energy: 'x' }, fetchedAt: 123 }));
    const fresh = freshState();
    expect(state.input).toEqual({ ...fresh.input, crystalGold: 9800 });
    expect(state.fetchedAt).toBe(123);
    expect(state.yday).toBeNull();
  });
});
