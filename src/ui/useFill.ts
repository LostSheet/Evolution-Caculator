import { useLayoutEffect, useState } from 'react';

/**
 * 요소의 위 끝에서 화면 아래 끝까지의 높이를 그 요소의 `--fill`에 적는다.
 *
 * 결과 칸은 화면에 붙어 있고 목록은 그 안에서 따로 스크롤한다. 그러려면 칸의 아래 끝이 늘 화면 아래
 * 끝이어야 한다 — 맨 위에서는 머리만큼 짧고, 머리가 스크롤로 사라지면 그만큼 길어진다.
 * `100vh`로 잡으면 맨 위에서 목록의 끝이 화면 밖으로 나간다. 이 높이는 CSS만으로는 못 적는다.
 */
export function useFill(): (node: HTMLElement | null) => void {
  const [node, setNode] = useState<HTMLElement | null>(null);

  useLayoutEffect(() => {
    if (!node) return;
    const apply = () => {
      const top = Math.max(0, node.getBoundingClientRect().top);
      node.style.setProperty('--fill', `${Math.round(document.documentElement.clientHeight - top)}px`);
    };
    apply();
    // 머리가 줄바꿈으로 높아질 때도 다시 잰다.
    const observer = new ResizeObserver(apply);
    observer.observe(document.body);
    window.addEventListener('scroll', apply, { passive: true });
    window.addEventListener('resize', apply);
    return () => {
      observer.disconnect();
      window.removeEventListener('scroll', apply);
      window.removeEventListener('resize', apply);
    };
  }, [node]);

  return setNode;
}
