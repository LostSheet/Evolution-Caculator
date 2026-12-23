import { useEffect, useMemo, useRef, useState } from 'react';
import type { Preset, SearchResult } from '../core/types';
import type { SearchRequest, SearchResponse } from '../worker/search.worker';

/** 입력이 멎고 이만큼 지나야 다시 계산한다. */
const DEBOUNCE_MS = 150;

/** 탐색에 실제로 쓰이는 것만 추린다. 이름 · 라벨 · 지금 세팅이 바뀌어도 다시 돌지 않게. */
function searchInput(preset: Preset): Preset {
  return {
    ...preset,
    name: '',
    current: null,
    rows: preset.rows.filter((row) => row.on).map((row) => ({ ...row, id: '', label: '' })),
  };
}

export function useSearch(preset: Preset): { busy: boolean; result: SearchResult | null } {
  const input = useMemo(() => searchInput(preset), [preset]);
  const key = useMemo(() => JSON.stringify({ ...input, id: '' }), [input]);

  const [result, setResult] = useState<SearchResult | null>(null);
  const [doneKey, setDoneKey] = useState<string | null>(null);
  const worker = useRef<Worker | null>(null);
  const generation = useRef(0);
  const latest = useRef(input);
  latest.current = input;

  useEffect(() => {
    const timer = setTimeout(() => {
      // 돌고 있던 계산은 버린다. 결과가 와도 쓸 데가 없다.
      worker.current?.terminate();
      const next = new Worker(new URL('../worker/search.worker.ts', import.meta.url), { type: 'module' });
      worker.current = next;
      generation.current += 1;
      const gen = generation.current;
      next.onmessage = (event: MessageEvent<SearchResponse>) => {
        if (event.data.gen !== gen) return;
        setResult(event.data.result);
        setDoneKey(key);
      };
      const request: SearchRequest = { gen, preset: latest.current };
      next.postMessage(request);
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [key]);

  useEffect(
    () => () => {
      worker.current?.terminate();
    },
    [],
  );

  return { busy: doneKey !== key, result };
}
