import { useEffect, useMemo, useRef, useState } from 'react';
import { foodsToTry } from '../core/foods';
import { finish, type Scan } from '../core/search';
import type { FoodId, Preset, SearchResult, SupportSpecs } from '../core/types';
import type { SearchRequest, SearchResponse } from '../worker/search.worker';

/** 입력이 멎고 이만큼 지나야 다시 계산한다. */
const DEBOUNCE_MS = 150;

/** 나눠 돌릴 워커 수. 화면이 쓸 코어 하나는 남기고, 너무 잘게 나누지는 않는다. */
const WORKERS = Math.min(8, Math.max(1, (typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4) - 1));

/** 탐색에 실제로 쓰이는 것만 추린다. 이름과 라벨이 바뀌어도 다시 돌지 않게. */
function searchInput(preset: Preset): Preset {
  return {
    ...preset,
    name: '',
    rows: preset.rows.filter((row) => row.on).map((row) => ({ ...row, id: '', label: '' })),
  };
}

interface Slot {
  worker: Worker;
  busy: boolean;
}

const spawn = (): Slot => ({
  worker: new Worker(new URL('../worker/search.worker.ts', import.meta.url), { type: 'module' }),
  busy: false,
});

export function useSearch(preset: Preset, supports: SupportSpecs): { busy: boolean; result: SearchResult | null } {
  const input = useMemo(() => searchInput(preset), [preset]);
  // 서포터의 버프 표가 바뀌어도 다시 돈다.
  const key = useMemo(() => JSON.stringify([{ ...input, id: '' }, supports]), [input, supports]);

  const [result, setResult] = useState<SearchResult | null>(null);
  const [doneKey, setDoneKey] = useState<string | null>(null);
  const pool = useRef<Slot[]>([]);
  const generation = useRef(0);
  const latest = useRef({ preset: input, supports });
  latest.current = { preset: input, supports };

  useEffect(() => {
    const timer = setTimeout(() => {
      generation.current += 1;
      const gen = generation.current;
      const job = latest.current;
      // 돌고 있던 계산은 버린다 — 결과가 와도 쓸 데가 없다. 쉬고 있는 워커는 그대로 다시 쓴다.
      const slots = Array.from({ length: WORKERS }, (_, index) => {
        const old = pool.current[index];
        if (old && !old.busy) return old;
        old?.worker.terminate();
        return spawn();
      });
      pool.current = slots;

      // 요리마다 한 번씩 훑는다. 워커 하나가 요리 수만큼 몫을 차례로 받는다.
      const foods = foodsToTry(job.preset);
      const scans = new Map<FoodId, Scan[]>(foods.map((food) => [food, []]));
      let left = foods.length * slots.length;
      slots.forEach((slot, index) => {
        slot.busy = true;
        let mine = foods.length;
        slot.worker.onmessage = (event: MessageEvent<SearchResponse>) => {
          mine -= 1;
          if (mine === 0) slot.busy = false;
          if (event.data.gen !== gen) return;
          scans.get(event.data.food)?.push(event.data.scan);
          left -= 1;
          if (left > 0) return;
          // 몫들이 다 왔다. 합치는 일은 프론티어의 점 몇백 개만 다루니 여기서 해도 가볍다.
          setResult(finish(job.preset, { supports: job.supports }, foods.map((food) => ({ food, scans: scans.get(food) ?? [] }))));
          setDoneKey(key);
        };
        for (const food of foods) {
          const request: SearchRequest = { gen, ...job, food, part: { index, of: slots.length } };
          slot.worker.postMessage(request);
        }
      });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [key]);

  useEffect(
    () => () => {
      for (const slot of pool.current) slot.worker.terminate();
      pool.current = [];
    },
    [],
  );

  return { busy: doneKey !== key, result };
}
