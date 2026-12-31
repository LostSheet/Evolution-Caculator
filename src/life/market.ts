// 거래소 값 불러오기 — SPEC-life.md 4장. 로스트아크 공식 API를 브라우저에서 바로 부른다(서버가 없다).

const API = 'https://developer-lostark.game.onstove.com';
export const CRYSTAL_NAME = '생명의 결정';
/** 거래소의 생활 분류. 여기서 못 찾으면 다른 분류를 차례로 본다. */
const LIFE_CATEGORY = 90000;

export interface MarketItem {
  Name: string;
  BundleCount: number;
  YDayAvgPrice: number;
  RecentPrice: number;
  CurrentMinPrice: number;
}

export interface MarketPrice {
  /** 묶음(`bundle`개)의 지금 최저가와 어제 평균가. */
  min: number;
  yday: number;
  bundle: number;
}

/** key: 키가 틀렸다 · limit: 요청이 많다 · down: 점검 · none: 물건이 없다 · net: 그 밖(연결 등). */
export type MarketErrorKind = 'key' | 'limit' | 'down' | 'none' | 'net';

export class MarketError extends Error {
  constructor(readonly kind: MarketErrorKind) {
    super(kind);
  }
}

/** 붙여 넣은 키에서 앞의 `bearer`와 공백을 뗀다. */
export function cleanKey(raw: string): string {
  return raw.trim().replace(/^bearer\s+/i, '').trim();
}

/**
 * 검색 결과에서 이름이 꼭 같은 것을 고른다 — 이름이 겹치는 다른 물건을 집지 않게.
 * 앞뒤 공백은 떼고 견준다: 거래소가 이 물건의 이름을 `생명의 결정 `(끝에 공백)으로 돌려준다(2027-01-01 확인).
 */
export function pickCrystal(items: readonly MarketItem[] | null | undefined): MarketPrice | null {
  const item = items?.find((entry) => entry.Name.trim() === CRYSTAL_NAME && entry.BundleCount > 0 && entry.CurrentMinPrice > 0);
  return item ? { min: item.CurrentMinPrice, yday: item.YDayAvgPrice, bundle: item.BundleCount } : null;
}

async function call(key: string, path: string, body?: unknown): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, {
      method: body == null ? 'GET' : 'POST',
      headers: {
        accept: 'application/json',
        authorization: `bearer ${key}`,
        ...(body == null ? {} : { 'content-type': 'application/json' }),
      },
      body: body == null ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new MarketError('net');
  }
  if (response.status === 401 || response.status === 403) throw new MarketError('key');
  if (response.status === 429) throw new MarketError('limit');
  if (response.status === 503) throw new MarketError('down');
  if (!response.ok) throw new MarketError('net');
  try {
    return await response.json();
  } catch {
    throw new MarketError('net');
  }
}

async function search(key: string, category: number): Promise<MarketPrice | null> {
  const data = (await call(key, '/markets/items', {
    Sort: 'GRADE',
    CategoryCode: category,
    ItemName: CRYSTAL_NAME,
    PageNo: 1,
    SortCondition: 'ASC',
  })) as { Items?: MarketItem[] } | null;
  return pickCrystal(data?.Items);
}

export async function fetchCrystalPrice(rawKey: string): Promise<MarketPrice> {
  const key = cleanKey(rawKey);
  if (!key) throw new MarketError('key');

  const found = await search(key, LIFE_CATEGORY);
  if (found) return found;

  // 분류가 바뀌었을 수 있다 — 거래소의 큰 분류를 받아 하나씩 찾는다.
  const options = (await call(key, '/markets/options')) as { Categories?: { Code: number }[] } | null;
  for (const category of options?.Categories ?? []) {
    if (category.Code === LIFE_CATEGORY) continue;
    const other = await search(key, category.Code);
    if (other) return other;
  }
  throw new MarketError('none');
}
