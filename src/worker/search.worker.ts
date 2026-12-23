// 탐색은 화면을 멈추지 않게 워커에서 돈다. 세대 번호는 그대로 돌려주어, 늦게 온
// 옛 결과를 화면 쪽이 버릴 수 있게 한다.
import { search } from '../core/search';
import type { Preset, SearchResult } from '../core/types';

export interface SearchRequest {
  gen: number;
  preset: Preset;
}

export interface SearchResponse {
  gen: number;
  result: SearchResult;
}

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<SearchRequest>) => void) | null;
  postMessage: (message: SearchResponse) => void;
};

scope.onmessage = (event) => {
  const { gen, preset } = event.data;
  scope.postMessage({ gen, result: search(preset) });
};
