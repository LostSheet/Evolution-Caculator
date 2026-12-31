// 생활 물약 · 정수 — SPEC-life.md 2장. 격자표 한 장: 시세 · 획득량 → 10개 묶음 비교 → 본전 획득량.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { comma } from '../ui/format';
import {
  BUNDLE_COUNT,
  BUNDLE_ENERGY,
  evaluate,
  feeOf,
  goldOf,
  ITEM_ENERGY,
  LEAP_BUNDLE_CRYSTAL,
  LEAP_WEEKLY,
  POTION_BUNDLE_CRYSTAL,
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

/** active: 이 도구가 열려 있는가. 닫혀 있을 때도 가려진 채 남아 있어, 돌아오면 그대로다. */
export function LifePage({ active }: { active: boolean }) {
  const [state, setState] = useState<LifeState>(loadState);
  const [apiKey, setApiKey] = useState(loadApiKey);
  /** 키를 적는 중인 글자. null이면 적는 칸이 닫혀 있다. */
  const [draft, setDraft] = useState<string | null>(null);
  const [fetching, setFetching] = useState<Fetching>({ status: 'idle' });
  const requested = useRef(0);
  /** 이번 방문에서 마지막으로 불러 본 때. */
  const triedAt = useRef(0);

  useEffect(() => {
    const timer = setTimeout(() => saveState(state), SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [state]);

  const set = (change: Partial<LifeInput>) => setState((prev) => ({ ...prev, input: { ...prev.input, ...change } }));

  const refresh = useCallback(async (key: string) => {
    const turn = ++requested.current;
    triedAt.current = Date.now();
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

  // 열 때 — 받은 값이 오래됐으면 다시 받는다. 받은 값이 없으면 방문마다 한 번만 받는다:
  // 도구를 오갈 때마다 받으면 손으로 고친 값을 덮고, 실패한 것을 되풀이한다.
  const open = useRef(() => {});
  open.current = () => {
    if (!apiKey) return;
    const { fetchedAt } = state;
    const due = fetchedAt == null ? triedAt.current === 0 : Date.now() - Math.max(fetchedAt, triedAt.current) > STALE_MS;
    if (due) void refresh(apiKey);
  };
  useEffect(() => {
    if (active) open.current();
  }, [active]);

  const commitKey = () => {
    const key = cleanKey(draft ?? '');
    if (!key) return;
    setDraft(null);
    saveApiKey(key);
    setApiKey(key);
    void refresh(key);
  };

  const dropKey = () => {
    requested.current++;
    saveApiKey('');
    setApiKey('');
    setFetching({ status: 'idle' });
  };

  const editPrice = (value: number) => {
    // 불러오는 중에 손으로 고치면 손으로 고친 값이 이긴다.
    requested.current++;
    setFetching({ status: 'idle' });
    setState((prev) => ({ input: { ...prev.input, crystalPrice: value }, fetchedAt: null, yday: null }));
  };

  const { input } = state;
  const result = evaluate(input);
  const net = Math.max(0, input.crystalPrice - feeOf(input.crystalPrice));
  const defaulted = input.energy === YIELD_DEFAULT.energy && input.crystals === YIELD_DEFAULT.crystals;

  // 결정 값이 어디서 왔는가 — 새로고침 단추 앞의 한 토막. 폭이 정해진 자리라 글이 바뀌어도 단추는 안 움직인다.
  let source: ReactNode;
  if (!apiKey) source = 'API 키 필요';
  else if (fetching.status === 'busy') source = '불러오는 중';
  else if (state.fetchedAt != null) {
    source = (
      <>
        최저가 <span className="n">{stamp(state.fetchedAt)}</span>
      </>
    );
  } else source = '직접 입력';

  return (
    <div className={active ? 'life' : 'life off'}>
      <div className="cap-row">
        <h2>시세 · 획득량</h2>
        <span className="cap">
          <i className="swatch" />
          바꿀 수 있는 칸
        </span>
      </div>
      <div className="grid-box">
        <table className="grid-in">
          <colgroup>
            <col className="c-name" />
            <col className="c-from" />
            <col className="c-arrow" />
            <col className="c-to" />
            <col />
          </colgroup>
          <tbody>
            <tr>
              <th>크리스탈</th>
              <td colSpan={2}>
                <span className="n">100</span>개
              </td>
              <td className="in">
                <label className="cell">
                  <CellInput label="크리스탈 100개의 골드 값" value={input.crystalGold} onChange={(value) => set({ crystalGold: value })} />
                </label>
              </td>
              <td className="note">화폐 거래소 구매가 · 직접 입력</td>
            </tr>
            <tr>
              <th>생명의 결정</th>
              <td colSpan={2}>
                <span className="n">100</span>개
              </td>
              <td className="in">
                <label className="cell">
                  <CellInput label="생명의 결정 100개의 골드 값" value={input.crystalPrice} onChange={editPrice} />
                </label>
              </td>
              <td className="note">
                <div className="note-l">
                  <span className="source">{source}</span>
                  <button
                    type="button"
                    className="btn sm"
                    disabled={!apiKey}
                    onClick={() => {
                      if (fetching.status !== 'busy') void refresh(apiKey);
                    }}
                  >
                    새로고침
                  </button>
                  {fetching.status === 'fail' ? (
                    <span className="warn-t" role="status">
                      {ERRORS[fetching.kind]}
                    </span>
                  ) : (
                    <span>
                      수수료 빼고 <span className="n">{comma(net)}</span>
                      {state.yday != null && state.yday > 0 && (
                        <>
                          {' · 어제 평균 '}
                          <span className="n">{comma(state.yday)}</span>
                        </>
                      )}
                    </span>
                  )}
                </div>
              </td>
            </tr>
            <tr>
              <th>획득량</th>
              <td className="in">
                <label className="cell">
                  <small>생명의 기운</small>
                  <CellInput label="태운 생명의 기운" value={input.energy} integer onChange={(value) => set({ energy: value })} />
                </label>
              </td>
              <td className="in arrow">→</td>
              <td className="in">
                <div className="cell step">
                  <small>생명의 결정</small>
                  <button
                    type="button"
                    className="btn n"
                    aria-label={`결정 ${YIELD_STEP}개 줄이기`}
                    title={`${MINUS}${YIELD_STEP}`}
                    disabled={input.crystals <= 0}
                    onClick={() => set({ crystals: Math.max(0, input.crystals - YIELD_STEP) })}
                  >
                    {MINUS}
                  </button>
                  <CellInput label="얻은 생명의 결정" value={input.crystals} onChange={(value) => set({ crystals: value })} />
                  <button
                    type="button"
                    className="btn n"
                    aria-label={`결정 ${YIELD_STEP}개 늘리기`}
                    title={`+${YIELD_STEP}`}
                    onClick={() => set({ crystals: input.crystals + YIELD_STEP })}
                  >
                    +
                  </button>
                </div>
              </td>
              <td className="note">
                <div className="note-l">
                  <span>처음 값 = 채광 실측 · 1회, 물약 1개 단위로 적어도 됨</span>
                  <button type="button" className="btn sm end" disabled={defaulted} onClick={() => set({ ...YIELD_DEFAULT })}>
                    처음 값
                  </button>
                </div>
              </td>
            </tr>
            <tr>
              <th>API 키</th>
              {draft != null ? (
                <>
                  <td className="in" colSpan={2}>
                    <label className="cell">
                      <input
                        className="key"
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
                    </label>
                  </td>
                  <td>
                    <span className="btns">
                      <button type="button" className="btn sm" disabled={!cleanKey(draft)} onClick={commitKey}>
                        저장
                      </button>
                      <button type="button" className="btn sm" onClick={() => setDraft(null)}>
                        취소
                      </button>
                    </span>
                  </td>
                </>
              ) : (
                <>
                  <td colSpan={2}>{apiKey ? <b className="pos">등록됨</b> : <span className="zero">없음</span>}</td>
                  <td>
                    <span className="btns">
                      <button type="button" className="btn sm" onClick={() => setDraft('')}>
                        {apiKey ? '바꾸기' : '넣기'}
                      </button>
                      {apiKey && (
                        <button type="button" className="btn sm" onClick={dropKey}>
                          지우기
                        </button>
                      )}
                    </span>
                  </td>
                </>
              )}
              <td className="note">{apiKey ? '이 브라우저에만 저장' : '로스트아크 개발자 센터에서 발급 · 이 브라우저에만 저장'}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="earn">
        <b className="n">{comma(result.earn)}</b>
        <span>골드</span>
        <span className="cap">
          {BUNDLE_COUNT}개 묶음 = 생명의 기운 <span className="n">{comma(BUNDLE_ENERGY)}</span> → 생명의 결정 <span className="n">{comma(result.bundleCrystals)}</span>개 → 판매 (수수료 제외)
        </span>
      </div>

      <div className="cap-row near">
        <h2>{BUNDLE_COUNT}개 묶음 비교</h2>
        <span className="cap">
          도약의 정수 {BUNDLE_COUNT}개 <span className="n">{LEAP_BUNDLE_CRYSTAL}</span>크리스탈 = <span className="n">{comma(goldOf(LEAP_BUNDLE_CRYSTAL, input.crystalGold))}</span>골드 · 회복물약 {BUNDLE_COUNT}개{' '}
          <span className="n">{POTION_BUNDLE_CRYSTAL}</span>크리스탈 = <span className="n">{comma(goldOf(POTION_BUNDLE_CRYSTAL, input.crystalGold))}</span>골드
        </span>
      </div>
      <div className="grid-box">
        <table className="grid-cmp">
          <colgroup>
            <col className="c-energy" />
            <col className="c-leap" />
            <col className="c-crystal" />
            <col className="c-cost" />
            <col />
            <col className="c-time" />
            <col className="c-rate" />
          </colgroup>
          <thead>
            <tr>
              <th>생명의 기운</th>
              <th>도약의 정수</th>
              <th className="r">크리스탈</th>
              <th className="r">구매값</th>
              <th className="r">남는 골드</th>
              <th className="r">시간</th>
              <th className="r">시간당 수익</th>
            </tr>
          </thead>
          <tbody>
            {result.rows.map((row, index) => (
              <tr key={index} className={index === 2 ? 'cut' : undefined}>
                {!row.leap && (
                  <th className="grp" rowSpan={2}>
                    {row.potion ? `물약 ${BUNDLE_COUNT}개 구매` : '가진 기운'}
                  </th>
                )}
                <th>{row.leap ? `정수 ${BUNDLE_COUNT}개` : '없이'}</th>
                <td className="r n">{row.crystal > 0 ? comma(row.crystal) : <span className="zero">—</span>}</td>
                <td className="r n">{row.cost > 0 ? gold(-row.cost) : <span className="zero">—</span>}</td>
                <td className={`r n res ${row.left < 0 ? 'neg' : ''}`}>{gold(row.left)}</td>
                <td className="r n">{row.time * 100}%</td>
                <Rate row={row} />
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="cap-row">
        <h2>본전 획득량</h2>
        <span className="cap">
          생명의 기운 <span className="n">{comma(input.energy)}</span> 기준
        </span>
      </div>
      <div className="grid-box">
        <table className="grid-even">
          <colgroup>
            <col />
            <col className="c-even" />
            <col className="c-even" />
            <col className="c-gap" />
          </colgroup>
          <thead>
            <tr>
              <th />
              <th className="r">본전</th>
              <th className="r">지금 획득량</th>
              <th className="r">차이</th>
            </tr>
          </thead>
          <tbody>
            <Even label="도약의 정수 · 시간당 수익 ×1.00" value={result.even.leap} now={input.crystals} />
            <Even label="물약 구매 · 남는 골드 0" value={result.even.potion} now={input.crystals} />
          </tbody>
        </table>
      </div>

      <p className="cap foot">
        물약 · 정수 1개 = 생명의 기운 <span className="n">{comma(ITEM_ENERGY)}</span> · 거래소 수수료 5% · 로아샵 주간 물약 묶음 {POTION_WEEKLY}회 · 정수 묶음 {LEAP_WEEKLY}회
      </p>
    </div>
  );
}

/** 칠한 칸 안의 숫자 칸 — 칸 전체가 입력이다. 자릿수 쉼표를 붙여 보이고, 치는 동안에는 친 글자를 그대로 둔다. */
function CellInput({ value, onChange, label, integer = false }: { value: number; onChange: (value: number) => void; label: string; integer?: boolean }) {
  const [text, setText] = useState<string | null>(null);
  const shown = value.toLocaleString('ko-KR', { maximumFractionDigits: 2 });
  return (
    <input
      className="n"
      type="text"
      inputMode="decimal"
      aria-label={label}
      value={text ?? shown}
      onFocus={(event) => {
        setText(shown);
        event.currentTarget.select();
      }}
      onBlur={() => setText(null)}
      onChange={(event) => {
        const next = event.currentTarget.value;
        setText(next);
        const parsed = Number(next.replace(/,/g, '').trim());
        if (Number.isFinite(parsed)) onChange(Math.max(0, integer ? Math.round(parsed) : parsed));
      }}
    />
  );
}

function Rate({ row }: { row: LifeRow }) {
  if (row.rate == null) return <td className="r n zero">—</td>;
  if (row.left < 0) return <td className="r res neg">적자</td>;
  const text = row.rate.toFixed(2);
  // 기준 줄(×1.00)과 그보다 낮은 값은 색을 입히지 않는다 — 금색은 오를 때만.
  return <td className={`r n res ${Number(text) > 1 ? 'pos' : ''}`}>×{text}</td>;
}

function Even({ label, value, now }: { label: string; value: number | null; now: number }) {
  const even = value == null ? null : Math.round(value);
  const gap = even == null ? 0 : Math.round(now) - even;
  return (
    <tr>
      <th>{label}</th>
      <td className="r n res">{even == null ? <span className="zero">—</span> : `${comma(even)}개`}</td>
      <td className="r n">{comma(now)}개</td>
      <td className={`r n res ${gap > 0 ? 'pos' : gap < 0 ? 'neg' : 'zero'}`}>{even == null ? '—' : gap > 0 ? `+${comma(gap)}` : gold(gap)}</td>
    </tr>
  );
}
