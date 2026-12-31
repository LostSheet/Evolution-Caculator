// 도구 고르기 — SPEC-life.md 1장. 라우터 없이 주소의 `#` 뒤만 본다(GitHub Pages는 경로를 못 나눈다).
import { useLayoutEffect, useRef, useSyncExternalStore } from 'react';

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

/**
 * 스크롤 자리를 도구마다 따로 둔다. 두 화면의 길이가 달라서, 그냥 두면 긴 쪽에서 내려 둔 자리가
 * 짧은 쪽에서 잘리고 돌아와도 되살아나지 않는다. 처음 여는 도구는 맨 위에서 시작한다.
 */
export function useToolScroll(tool: ToolId): void {
  const kept = useRef(new Map<ToolId, number>());
  const shown = useRef(tool);

  useLayoutEffect(() => {
    if (shown.current !== tool) {
      shown.current = tool;
      window.scrollTo(0, kept.current.get(tool) ?? 0);
    }
    const keep = () => {
      kept.current.set(tool, window.scrollY);
    };
    window.addEventListener('scroll', keep, { passive: true });
    return () => window.removeEventListener('scroll', keep);
  }, [tool]);
}
