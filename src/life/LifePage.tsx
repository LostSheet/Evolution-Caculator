// 생활 물약 · 정수 — SPEC-life.md 2장. 격자표 한 장: 시세 · 획득량 → 10개씩 사면(사는 것마다 한 줄).
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { showKeyMenu, useApiKey } from '../ui/apiKey';
import { Hint } from '../ui/controls';
import { comma } from '../ui/format';
import {
  BUNDLE_COUNT,
  BUNDLE_ENERGY,
  evaluate,
  FEE_PERCENT,
  feeOf,
  ITEM_ENERGY,
  LEAP_WEEKLY,
  POTION_WEEKLY,
  YIELD_DEFAULT,
  type LifeInput,
  type LifeRow,
} from './calc';
import { fetchCrystalPrice, MarketError, type MarketErrorKind } from './market';
import { loadState, saveState, type LifeState } from './store';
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

/** 만으로 떨어지면 만으로 — 10,000은 1만, 3,000은 3,000. */
const units = (value: number): string => (value > 0 && value % 10000 === 0 ? `${comma(value / 10000)}만` : comma(value));

/** active: 이 도구가 열려 있는가. 닫혀 있을 때도 가려진 채 남아 있어, 돌아오면 그대로다. */
export function LifePage({ active }: { active: boolean }) {
  const [state, setState] = useState<LifeState>(loadState);
  const { key: apiKey, saves } = useApiKey();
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

  /** 부르던 것을 버린다 — 늦게 온 답이 지금 값을 덮지 않게. */
  const forget = useCallback(() => {
    requested.current++;
    setFetching({ status: 'idle' });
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

  // 머리의 창에서 키를 저장하면 바로 받고, 지우면 부르던 것을 버린다.
  const handled = useRef(saves);
  useEffect(() => {
    if (handled.current === saves) return;
    handled.current = saves;
    if (apiKey) void refresh(apiKey);
    else forget();
  }, [saves, apiKey, refresh, forget]);

  const editPrice = (value: number) => {
    // 불러오는 중에 손으로 고치면 손으로 고친 값이 이긴다.
    forget();
    setState((prev) => ({ input: { ...prev.input, crystalPrice: value }, fetchedAt: null, yday: null }));
  };

  const { input } = state;
  const result = evaluate(input);
  const [none, leap, potion, both] = result.rows;
  const net = Math.max(0, input.crystalPrice - feeOf(input.crystalPrice));
  const defaulted = input.energy === YIELD_DEFAULT.energy && input.crystals === YIELD_DEFAULT.crystals;

  // 결정 값이 어디서 왔는가 — 새로고침 단추 앞의 한 토막. 폭이 정해진 자리라 글이 바뀌어도 단추는 안 움직인다.
  let source: ReactNode = '직접 입력 중';
  if (fetching.status === 'busy') source = '불러오는 중';
  else if (state.fetchedAt != null) {
    source = (
      <>
        거래소 최저가 <span className="n">{stamp(state.fetchedAt)}</span>
      </>
    );
  }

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
              <th>
                <Pic id="crystal" />
                크리스탈
              </th>
              <td colSpan={2}>
                <span className="n">100</span>개
              </td>
              <td className="in">
                <label className="cell">
                  <CellInput label="크리스탈 100개의 골드 값" value={input.crystalGold} onChange={(value) => set({ crystalGold: value })} />
                  <Pic id="gold" />
                </label>
              </td>
              <td className="note">화폐 거래소 구매가 · 직접 입력</td>
            </tr>
            <tr>
              <th>
                <Pic id="life-crystal" />
                생명의 결정
              </th>
              <td colSpan={2}>
                <span className="n">100</span>개
              </td>
              <td className="in">
                <label className="cell">
                  <CellInput label="생명의 결정 100개의 골드 값" value={input.crystalPrice} onChange={editPrice} />
                  <Pic id="gold" />
                </label>
              </td>
              <td className="note">
                <div className="note-l">
                  {apiKey ? (
                    <>
                      <span className="source">{source}</span>
                      <button
                        type="button"
                        className="btn sm"
                        onClick={() => {
                          if (fetching.status !== 'busy') void refresh(apiKey);
                        }}
                      >
                        새로고침
                      </button>
                    </>
                  ) : (
                    <>
                      <span>직접 입력 중</span>
                      <button type="button" className="btn sm" onClick={() => showKeyMenu(true)}>
                        API 키 넣기
                      </button>
                    </>
                  )}
                  {fetching.status === 'fail' ? (
                    <span className="fail" role="status">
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
              <th>
                <Hint label="획득량" width={340}>
                  <p>
                    생명의 기운 <span className="n">{units(input.energy)}</span>에 결정이 이보다 많이 나와야 이득이에요.
                  </p>
                  <ul className="life-lines">
                    <Line value={result.even.leap} now={input.crystals}>
                      <Pic id="leap" />
                      정수
                    </Line>
                    <Line value={result.even.potion} now={input.crystals}>
                      <Pic id="potion" />
                      물약
                    </Line>
                    <Line value={result.even.both} now={input.crystals}>
                      물약 + 정수
                    </Line>
                  </ul>
                </Hint>
              </th>
              <td className="in">
                <label className="cell">
                  <small>생명의 기운</small>
                  <CellInput label="태운 생명의 기운" value={input.energy} integer onChange={(value) => set({ energy: value })} />
                </label>
              </td>
              <td className="in arrow">→</td>
              <td className="in">
                <div className="cell step">
                  <small>
                    <Pic id="life-crystal" />
                    결정
                  </small>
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
                  <span>
                    처음 값 <span className="n">{comma(YIELD_DEFAULT.crystals)}</span> = 채광 실측
                  </span>
                  <button type="button" className="btn sm" disabled={defaulted} onClick={() => set({ ...YIELD_DEFAULT })}>
                    처음 값
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="cap-row">
        <h2>{BUNDLE_COUNT}개씩 사면</h2>
        <span className="cap">
          물약 {BUNDLE_COUNT}개 = 정수 {BUNDLE_COUNT}개 = 생명의 기운 <span className="n">{comma(BUNDLE_ENERGY)}</span> 분량
        </span>
      </div>
      {/* 아래 표의 `결정 판 골드`가 어디서 나온 숫자인지 */}
      <div className="flow">
        <span>
          생명의 기운 <b className="n">{comma(BUNDLE_ENERGY)}</b>을 다 캐면
        </span>
        <i>→</i>
        <span>
          <Pic id="life-crystal" />
          생명의 결정 <b className="n">{comma(result.bundleCrystals)}</b>개
        </span>
        <i>→</i>
        <span>
          거래소에 팔면 <b className="n">{comma(result.earn)}</b>
          <Pic id="gold" /> <span className="cap">수수료 {FEE_PERCENT}% 뺌</span>
        </span>
      </div>
      <div className="grid-box">
        <table className="grid-buy">
          <colgroup>
            <col className="c-buy" />
            <col className="c-crystal" />
            <col className="c-earn" />
            <col className="c-cost" />
            <col className="c-left" />
            <col className="c-time" />
            <col />
          </colgroup>
          <thead>
            <tr>
              <th>사는 것</th>
              <th className="r">
                <Pic id="crystal" />
                크리스탈
              </th>
              <th className="r">결정 판 골드</th>
              <th className="r">
                <i className="op n">{MINUS}</i>산 값
              </th>
              <th className="r">
                <i className="op n">=</i>남는 골드
              </th>
              <th className="r">캐는 시간</th>
              <th className="r">
                같은 시간에
                <br />
                버는 골드
              </th>
            </tr>
          </thead>
          <tbody>
            <Band>기운이 있을 때 — 정수를 쓸까</Band>
            <Row row={none} earn={result.earn}>
              안 삼
            </Row>
            <Row row={leap} earn={result.earn}>
              <Pic id="leap" />
              <span className="epic">정수 {BUNDLE_COUNT}개</span>
            </Row>
          </tbody>
          <tbody>
            <Band>기운이 없을 때 — 물약을 살까</Band>
            <Row row={potion} earn={result.earn}>
              <Pic id="potion" />
              <span className="rare">물약 {BUNDLE_COUNT}개</span>
            </Row>
            <Row row={both} earn={result.earn}>
              <Pic id="potion" />
              <span className="rare">물약</span> + <span className="epic">정수</span> {BUNDLE_COUNT}개씩
            </Row>
          </tbody>
        </table>
      </div>

      <p className="cap foot">
        물약 · 정수 1개 = 생명의 기운 <span className="n">{comma(ITEM_ENERGY)}</span> · 로아샵 주간 물약 묶음 {POTION_WEEKLY}회 · 정수 묶음 {LEAP_WEEKLY}회
      </p>
    </div>
  );
}

/** 이름 앞의 게임 그림 — 이름을 대신하지 않으니 읽어 주지 않는다(alt 비움). 출처는 SPEC.md 7장. */
function Pic({ id }: { id: 'gold' | 'crystal' | 'life-crystal' | 'potion' | 'leap' }) {
  return <img className="pic" src={`${import.meta.env.BASE_URL}icons/life/${id}.png`} alt="" width={26} height={26} />;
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

/** 이득이 되는 선 하나 — 지금 획득량이 넘겼으면 초록, 아니면 빨강. */
function Line({ value, now, children }: { value: number | null; now: number; children: ReactNode }) {
  if (value == null) {
    return (
      <li>
        {children}
        <b className="n">—</b>
      </li>
    );
  }
  return (
    <li className={now > value ? 'plus' : 'minus'}>
      {children}
      {/* "이보다 많이"에 맞게 내림한다 — 1,263.1이면 1,264개부터 이득이다 */}
      <b className="n">{comma(Math.floor(value))}개</b>
    </li>
  );
}

/** 표를 가로지르는 띠 — 아래 두 줄의 처지. */
function Band({ children }: { children: ReactNode }) {
  return (
    <tr className="band">
      <th colSpan={7} scope="rowgroup">
        {children}
      </th>
    </tr>
  );
}

/** 사는 것 하나 — 왼쪽부터 읽으면 식이다: 결정 판 골드 − 산 값 = 남는 골드. */
function Row({ row, earn, children }: { row: LifeRow; earn: number; children: ReactNode }) {
  const left = Math.round(row.left);
  // 물약을 살 때만 부호를 붙인다. 기운이 있을 때는 남는 만큼이 그냥 벌이다.
  const sign = row.potion && left > 0 ? '+' : '';
  const tone = left < 0 ? 'minus' : sign ? 'plus' : '';
  return (
    <tr>
      <th scope="row">{children}</th>
      <td className="r n">{row.crystal > 0 ? comma(row.crystal) : <span className="dash">—</span>}</td>
      <td className="r n">{comma(earn)}</td>
      <td className="r n minus">{row.crystal > 0 ? gold(-row.cost) : <span className="dash">—</span>}</td>
      <td className={`r n res ${tone}`}>
        {sign}
        {gold(left)}
      </td>
      <td className="r">{row.leap ? '절반' : '그대로'}</td>
      <PaceCell row={row} />
    </tr>
  );
}

function PaceCell({ row }: { row: LifeRow }) {
  if (!row.leap) return <td className="r dash">기준</td>;
  if (row.pace == null) return <td className="r dash">—</td>;
  if (row.pace === 'loss') return <td className="r res minus">손해</td>;
  return <td className={`r n res ${row.pace > 1 ? 'plus' : row.pace < 1 ? 'minus' : ''}`}>{row.pace.toFixed(2)}배</td>;
}
