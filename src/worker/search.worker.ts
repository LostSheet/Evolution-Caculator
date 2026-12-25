// 탐색은 화면을 멈추지 않게 워커에서 돈다. 워커 여럿이 한 몫씩 나눠 훑고, 화면 쪽이 합친다(useSearch).
// 세대 번호는 그대로 돌려주어, 늦게 온 옛 결과를 화면 쪽이 버릴 수 있게 한다.
import { scan, type Part, type Scan } from '../core/search';
import type { Preset, SupportSpecs } from '../core/types';

export interface SearchRequest {
  gen: number;
  preset: Preset;
  supports: SupportSpecs;
  part: Part;
}

export interface SearchResponse {
  gen: number;
  part: Part;
  scan: Scan;
}

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<SearchRequest>) => void) | null;
  postMessage: (message: SearchResponse) => void;
};

scope.onmessage = (event) => {
  const { gen, preset, supports, part } = event.data;
  scope.postMessage({ gen, part, scan: scan(preset, { supports }, part) });
};
