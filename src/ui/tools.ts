// 도구 고르기 — SPEC-life.md 1장. 라우터 없이 주소의 `#` 뒤만 본다(GitHub Pages는 경로를 못 나눈다).
import { useSyncExternalStore } from 'react';

export type ToolId = 'stat' | 'life';

export const TOOLS: readonly { id: ToolId; name: string; hash: string }[] = [
  { id: 'stat', name: '특성·각인 계산기', hash: '#/' },
  { id: 'life', name: '생활 물약·정수', hash: '#/life' },
];

export function toolOf(hash: string): ToolId {
  return hash.replace(/^#\/?/, '').split(/[/?]/)[0] === 'life' ? 'life' : 'stat';
}

const subscribe = (notify: () => void) => {
  window.addEventListener('hashchange', notify);
  return () => window.removeEventListener('hashchange', notify);
};

/** 지금 열린 도구. 주소가 바뀌면 따라 바뀐다. */
export function useTool(): ToolId {
  return useSyncExternalStore(subscribe, () => toolOf(window.location.hash));
}
