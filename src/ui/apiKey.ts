// 로스트아크 API 키 — 머리의 단추와 생활 화면이 같이 본다(SPEC-life.md 2장). 한 곳에서 바꾸면 둘 다 따라간다.
import { useSyncExternalStore } from 'react';
import { loadApiKey, saveApiKey } from '../life/store';

export interface ApiKeyState {
  /** 저장된 키. 없으면 빈 글자. */
  key: string;
  /** 이번 방문에서 저장하거나 지운 횟수 — 같은 키를 다시 저장해도 바뀐 것을 알 수 있게. */
  saves: number;
  /** 머리의 키 창이 열려 있는가. 생활 화면의 `API 키 넣기`도 같은 창을 연다. */
  open: boolean;
}

let state: ApiKeyState = { key: loadApiKey(), saves: 0, open: false };
const listeners = new Set<() => void>();

const change = (next: Partial<ApiKeyState>) => {
  state = { ...state, ...next };
  listeners.forEach((notify) => notify());
};

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
};

export const useApiKey = (): ApiKeyState => useSyncExternalStore(subscribe, () => state);

/** 키를 저장한다. 빈 글자면 지운다. */
export function setApiKey(key: string): void {
  saveApiKey(key);
  change({ key, saves: state.saves + 1 });
}

export function showKeyMenu(open: boolean): void {
  if (state.open !== open) change({ open });
}
