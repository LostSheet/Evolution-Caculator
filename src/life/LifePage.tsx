// 생활 물약 · 정수 — SPEC-life.md 2장. 왼쪽에 시세와 획득량, 오른쪽에 한 묶음의 비교.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Hint, NumInput } from '../ui/controls';
import { comma } from '../ui/format';
import {
  BUNDLE_COUNT,
  BUNDLE_ENERGY,
  evaluate,
  feeOf,
  ITEM_ENERGY,
  LEAP_WEEKLY,
  POTION_WEEKLY,
  YIELD_DEFAULT,
  type LifeInput,
  type LifeRow,
} from './calc';
import { cleanKey, fetchCrystalPrice, MarketError, type MarketErrorKind } from './market';
import { loadApiKey, loadState, saveApiKey, saveState, type LifeState } from './store';
import './life.css';

const SAVE_DELAY_MS = 300;
/** 받은 지 이만큼 지난 값은 화면을 열 때 다시 받는다. */
const STALE_MS = 10 * 60 * 1000;
/** 획득량의 − + 한 번. */
const YIELD_STEP = 50;
const MINUS = '\u2212';

const ERRORS: Record<MarketErrorKind, string> = {
  key: 'API 키가 맞지 않습니다.',
  limit: '요청이 많습니다. 1분 뒤에 다시 누르세요.',
  down: '로스트아크 점검 중입니다.',
  none: '거래소에서 생명의 결정을 찾지 못했습니다.',
  net: '불러오지 못했습니다.',
};

type Fetching = { status: 'idle' } | { status: 'busy' } | { status: 'fail'; kind: MarketErrorKind };

const stamp = (at: number): string => {
  const date = new Date(at);
  const two = (value: number) => String(value).padStart(2, '0');
  return `${date.getMonth() + 1}/${date.getDate()} ${two(date.getHours())}:${two(date.getMinutes())}`;
};

/** 골드 — 음수에는 진짜 빼기 기호. */
const gold = (value: number): string => `${value < 0 ? MINUS : ''}${comma(Math.abs(value))}`;

export function LifePage() {
  const [state, setState] = useState<LifeState>(loadState);
  const [apiKey, setApiKey] = useState(loadApiKey);
  /** 키를 적는 중인 글자. null이면 적는 칸이 닫혀 있다. */
  const [draft, setDraft] = useState<string | null>(null);
  const [fetching, setFetching] = useState<Fetching>({ status: 'idle' });
  const requested = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => saveState(state), SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [state]);

  const set = (change: Partial<LifeInput>) => setState((prev) => ({ ...prev, input: { ...prev.input, ...change } }));

  const refresh = useCallback(async (key: string) => {
    const turn = ++requested.current;
    setFetching({ status: 'busy' });
    try {
      const price = await fetchCrystalPrice(key);
      if (turn !== requested.current) return;
      setState((prev) => ({ input: { ...prev.input, crystalPrice: price.min }, fetchedAt: Date.now(), yday: price.yday }));
      setFetching({ status: 'idle' });
    } catch (error) {
      if (turn !== requested.current) return;
      setFetching({ status: 'fail', kind: error instanceof MarketError ? error.kind : 'net' });
    }
  }, []);

  // 화면을 열 때 — 키가 있고 받은 값이 없거나 오래됐으면 한 번 받는다.
  useEffect(() => {
    const { fetchedAt } = loadState();
    const key = loadApiKey();
    if (key && (fetchedAt == null || Date.now() - fetchedAt > STALE_MS)) void refresh(key);
  }, [refresh]);

  const commitKey = () => {
    const key = cleanKey(draft ?? '');
    setDraft(null);
    if (!key) return;
    saveApiKey(key);
    setApiKey(key);
    void refresh(key);
  };

  const { input } = state;
  const result = evaluate(input);
  const net = input.crystalPrice - feeOf(input.crystalPrice);
  const defaulted = input.energy === YIELD_DEFAULT.energy && input.crystals === YIELD_DEFAULT.crystals;

  return (
    <div className="cols">
      <section className="setup">
        <div className="sec">
          <h2>시세</h2>
          <table className="stat-t life-in">
            <tbody>
              <tr>
                <th>크리스탈</th>
                <td className="lbl">100개</td>
                <td>
                  <NumInput className="wide" label="크리스탈 100개의 골드 값" value={input.crystalGold} min={0} onChange={(value) => set({ crystalGold: value ?? 0 })} />
                </td>
                <td className="lbl">골드</td>
              </tr>
              <tr>
                <th>생명의 결정</th>
                <td className="lbl">100개</td>
                <td>
                  <NumInput
                    className="wide"
                    label="생명의 결정 100개의 골드 값"
                    value={input.crystalPrice}
                    min={0}
                    onChange={(value) => setState((prev) => ({ input: { ...prev.input, crystalPrice: value ?? 0 }, fetchedAt: null, yday: null }))}
                  />
                </td>
                <td className="lbl">
                  골드 <span className="cap">수수료 빼고 <span className="n">{comma(Math.max(0, net))}</span></span>
                </td>
              </tr>
            </tbody>
          </table>
          <div className="line">
            <button type="button" className="btn sm" disabled={!apiKey || fetching.status === 'busy'} onClick={() => void refresh(apiKey)}>
              거래소 최저가
            </button>
            {fetching.status === 'busy' && <span className="cap">불러오는 중</span>}
            {fetching.status === 'fail' && <span className="cap warn-t">{ERRORS[fetching.kind]}</span>}
            {fetching.status === 'idle' && state.fetchedAt != null && (
              <span className="cap">
                <span className="n">{stamp(state.fetchedAt)}</span>
                {state.yday != null && state.yday > 0 && (
                  <>
                    {' · 어제 평균 '}
                    <span className="n">{comma(state.yday)}</span>
                  </>
                )}
              </span>
            )}
            {fetching.status === 'idle' && state.fetchedAt == null && !apiKey && <span className="cap">API 키를 넣으면 불러옵니다</span>}
          </div>
        </div>

        <div className="sec">
          <h2>
            <Hint label="획득량">
              <p>생명의 기운을 태운 만큼과 그동안 얻은 생명의 결정 수. 1회 · 물약 1개 · 게이지 한 줄, 어느 단위로 적어도 된다.</p>
              <p>
                처음 값 <b className="n">10,000 → 1,700</b>은 채광 실측(2026-12-31)이다. 벌목 · 낚시는 더 낮게 나온다는 보고가 있다.
              </p>
            </Hint>
            {/* 늘 그려 둔다 — 고칠 때 생겼다 사라지면 줄 높이가 흔들린다 */}
            <button type="button" className="btn sm end" disabled={defaulted} onClick={() => set({ ...YIELD_DEFAULT })}>
              처음 값
            </button>
          </h2>
          <div className="line">
            <span className="lbl">생명의 기운</span>
            <NumInput className="wide" label="태운 생명의 기운" value={input.energy} min={0} integer onChange={(value) => set({ energy: value ?? 0 })} />
            <span className="lbl">→</span>
            <span className="lbl">생명의 결정</span>
            <button type="button" className="btn sm ic n" aria-label={`결정 ${YIELD_STEP}개 줄이기`} title={`${MINUS}${YIELD_STEP}`} disabled={input.crystals <= 0} onClick={() => set({ crystals: Math.max(0, input.crystals - YIELD_STEP) })}>
              {MINUS}
            </button>
            <NumInput className="wide" label="얻은 생명의 결정" value={input.crystals} min={0} onChange={(value) => set({ crystals: value ?? 0 })} />
            <button type="button" className="btn sm ic n" aria-label={`결정 ${YIELD_STEP}개 늘리기`} title={`+${YIELD_STEP}`} onClick={() => set({ crystals: input.crystals + YIELD_STEP })}>
              +
            </button>
          </div>
        </div>

        <div className="sec">
          <h2>
            <Hint label="API 키">
              <p>로스트아크 개발자 센터(developer-lostark.game.onstove.com)에서 받는 키. 생명의 결정의 거래소 최저가를 불러오는 데 쓴다.</p>
              <p>이 브라우저에만 저장하고, 로스트아크 서버로만 보낸다.</p>
            </Hint>
          </h2>
          {draft == null ? (
            <div className="line">
              <span className={apiKey ? 'pos' : 'lbl'}>{apiKey ? '등록됨' : '없음'}</span>
              <button type="button" className="btn sm" onClick={() => setDraft('')}>
                {apiKey ? '바꾸기' : '넣기'}
              </button>
              {apiKey && (
                <button
                  type="button"
                  className="btn sm"
                  onClick={() => {
                    saveApiKey('');
                    setApiKey('');
                    setFetching({ status: 'idle' });
                  }}
                >
                  지우기
                </button>
              )}
            </div>
          ) : (
            <div className="line">
              <input
                className="txt life-key"
                type="password"
                aria-label="API 키"
                autoComplete="off"
                autoFocus
                value={draft}
                onChange={(event) => setDraft(event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') commitKey();
                  if (event.key === 'Escape') setDraft(null);
                }}
              />
              <button type="button" className="btn sm key" disabled={!cleanKey(draft)} onClick={commitKey}>
                저장
              </button>
              <button type="button" className="btn sm" onClick={() => setDraft(null)}>
                취소
              </button>
            </div>
          )}
        </div>
      </section>

      <section className="life-res">
        <div className="life-big">
          <b className="n">{comma(result.earn)}</b>
          <span>골드</span>
          <span className="cap">
            {BUNDLE_COUNT}개 묶음 · 생명의 기운 <span className="n">{comma(BUNDLE_ENERGY)}</span> → 생명의 결정 <span className="n">{comma(result.bundleCrystals)}</span>개
          </span>
        </div>

        <table className="life-t">
          <thead>
            <tr>
              <th className="l">생명의 기운</th>
              <th className="l">도약의 정수</th>
              <th>크리스탈</th>
              <th>구매값</th>
              <th>남는 골드</th>
              <th>시간</th>
              <th>
                <Hint label="시간당 수익">
                  <p>같은 시간을 캤을 때 남는 골드. 가진 기운을 정수 없이 캘 때가 ×1.00이다.</p>
                  <p>정수를 쓰면 시간은 절반이 되고, 남는 골드에서 정수값이 빠진다.</p>
                </Hint>
              </th>
            </tr>
          </thead>
          <tbody>
            {result.rows.map((row, index) => (
              <tr key={index} className={index === 2 ? 'cut' : undefined}>
                {!row.leap && (
                  <th className="l grp" rowSpan={2}>
                    {row.potion ? `물약 ${BUNDLE_COUNT}개 구매` : '가진 기운'}
                  </th>
                )}
                <th className="l">{row.leap ? `정수 ${BUNDLE_COUNT}개` : '없이'}</th>
                <td className="n">{row.crystal > 0 ? comma(row.crystal) : '—'}</td>
                <td className="n">{row.cost > 0 ? gold(-row.cost) : '—'}</td>
                <td className={`n res ${row.left < 0 ? 'neg' : ''}`}>{gold(row.left)}</td>
                <td className="n">{row.time * 100}%</td>
                <Rate row={row} />
              </tr>
            ))}
          </tbody>
        </table>

        <h2 className="life-h">
          <Hint label="본전 획득량">
            <p>
              왼쪽에 적은 생명의 기운 <b className="n">{comma(input.energy)}</b>에 생명의 결정이 이만큼 나오면 본전이다. 이보다 많이 나오면 이득이다.
            </p>
            <p>정수는 시간당 수익이 ×1.00이 되는 곳, 물약은 사서 캤을 때 남는 골드가 0이 되는 곳이다.</p>
          </Hint>
          <span className="cap">
            생명의 기운 <span className="n">{comma(input.energy)}</span> 기준
          </span>
        </h2>
        <table className="life-t even">
          <thead>
            <tr>
              <th className="l" />
              <th>본전</th>
              <th>지금 획득량</th>
              <th>차이</th>
            </tr>
          </thead>
          <tbody>
            <Even label="도약의 정수" value={result.even.leap} now={input.crystals} />
            <Even label="물약 구매" value={result.even.potion} now={input.crystals} />
          </tbody>
        </table>

        <p className="cap life-foot">
          물약 · 정수 1개 = 생명의 기운 <span className="n">{comma(ITEM_ENERGY)}</span> · 거래소 수수료 5% · 로아샵 주간 물약 묶음 {POTION_WEEKLY}회 · 정수 묶음 {LEAP_WEEKLY}회
        </p>
      </section>
    </div>
  );
}

function Rate({ row }: { row: LifeRow }) {
  if (row.rate == null) return <td className="n zero">—</td>;
  if (row.left < 0) return <td className="res neg">적자</td>;
  const text = `×${row.rate.toFixed(2)}`;
  // 기준 줄(×1.00)과 그보다 낮은 값은 색을 입히지 않는다 — 금색은 오를 때만.
  return <td className={`n res ${Number(row.rate.toFixed(2)) > 1 ? 'pos' : ''}`}>{text}</td>;
}

function Even({ label, value, now }: { label: string; value: number | null; now: number }) {
  if (value == null) {
    return (
      <tr>
        <th className="l">{label}</th>
        <td className="n zero" colSpan={3}>
          —
        </td>
      </tr>
    );
  }
  const even = Math.round(value);
  const gap = Math.round(now) - even;
  return (
    <tr>
      <th className="l">{label}</th>
      <td className="n res">{comma(even)}개</td>
      <td className="n">{comma(now)}개</td>
      <td className={`n res ${gap > 0 ? 'pos' : gap < 0 ? 'neg' : 'zero'}`}>{gap > 0 ? `+${comma(gap)}` : gold(gap)}</td>
    </tr>
  );
}
