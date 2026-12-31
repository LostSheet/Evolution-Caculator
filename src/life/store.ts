// 생활 계산의 저장 — SPEC-life.md 2장. 특성·각인 계산기의 저장(`arkcalc.v3`)과 칸을 따로 쓴다.
import { LIFE_DEFAULT, type LifeInput } from './calc';

const KEY = 'loalife.v1';
/** API 키는 값과 따로 둔다 — 값을 지우거나 내보내도 키가 따라가지 않게. */
const API_KEY = 'loalife.key';

export interface LifeState {
  input: LifeInput;
  /** 거래소에서 결정 값을 받아 온 때(ms). 받은 적이 없거나 그 뒤에 손으로 고쳤으면 null. */
  fetchedAt: number | null;
  /** 그때의 어제 평균가. */
  yday: number | null;
}

export function freshState(): LifeState {
  return { input: { ...LIFE_DEFAULT }, fetchedAt: null, yday: null };
}

const amount = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;

/** 저장된 것을 읽는다. 못 읽는 칸은 처음 값으로 메운다. */
export function parseState(raw: string | null): LifeState {
  const fresh = freshState();
  if (!raw) return fresh;
  try {
    const data = JSON.parse(raw) as { input?: Partial<Record<keyof LifeInput, unknown>>; fetchedAt?: unknown; yday?: unknown } | null;
    const input = data?.input ?? {};
    return {
      input: {
        crystalGold: amount(input.crystalGold, fresh.input.crystalGold),
        crystalPrice: amount(input.crystalPrice, fresh.input.crystalPrice),
        energy: amount(input.energy, fresh.input.energy),
        crystals: amount(input.crystals, fresh.input.crystals),
      },
      fetchedAt: typeof data?.fetchedAt === 'number' ? data.fetchedAt : null,
      yday: typeof data?.yday === 'number' ? data.yday : null,
    };
  } catch {
    return fresh;
  }
}

export function loadState(): LifeState {
  try {
    return parseState(localStorage.getItem(KEY));
  } catch {
    return freshState();
  }
}

export function saveState(state: LifeState): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* 저장이 막힌 브라우저에서는 이번 방문 동안만 유지된다 */
  }
}

export function loadApiKey(): string {
  try {
    return localStorage.getItem(API_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveApiKey(key: string): void {
  try {
    if (key) localStorage.setItem(API_KEY, key);
    else localStorage.removeItem(API_KEY);
  } catch {
    /* 저장이 막히면 이번 방문 동안만 쓴다 */
  }
}
