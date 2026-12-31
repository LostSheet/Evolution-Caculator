// 탐색은 화면을 멈추지 않게 워커에서 돈다. 워커 여럿이 한 몫씩 나눠 훑고, 화면 쪽이 합친다(useSearch).
// 세대 번호는 그대로 돌려주어, 늦게 온 옛 결과를 화면 쪽이 버릴 수 있게 한다.
import { scan, type Part, type Scan } from '../core/search';
import { withFood } from '../core/foods';
import type { FoodId, Preset, SupportSpecs } from '../core/types';

export interface SearchRequest {
  gen: number;
  preset: Preset;
  supports: SupportSpecs;
  /** 이번에 훑을 요리. 요리마다 한 번씩 훑는다(search.ts의 finish). */
  food: FoodId;
  part: Part;
}

export interface SearchResponse {
  gen: number;
  food: FoodId;
  part: Part;
  scan: Scan;
}

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<SearchRequest>) => void) | null;
  postMessage: (message: SearchResponse) => void;
};

scope.onmessage = (event) => {
  const { gen, preset, supports, food, part } = event.data;
  scope.postMessage({ gen, food, part, scan: scan(withFood(preset, food), { supports }, part) });
};
