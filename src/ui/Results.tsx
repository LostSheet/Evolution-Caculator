import { useEffect, useMemo, useRef, useState } from 'react';
import { averageMix, evaluateMix, scenarios, type Mix } from '../core/calc';
import { foodOf, settle } from '../core/foods';
import { STATS, STAT_LABEL, STAT_SHORT, SUPPORTER_LABEL } from '../core/constants';
import { engravingName, engravingShort } from '../core/engravings';
import { explain } from '../core/explain';
import { curvesDiffer, mergeRows, remake } from '../core/rows';
import { candidateKey, condBreaks, failsCond, lossAgainst } from '../core/search';
import { kneePoints, tradeFrom, tradeRatio } from '../core/trade';
import type { Candidate, FrontPoint, Metrics, Preset, Stat, SupportSpecs, SupporterId } from '../core/types';
import { CalcDialog } from './CalcDialog';
import { Chart } from './Chart';
import { Hint, Seg } from './controls';
import { coef, comma, percent, relative, signed, tone, tradeText } from './format';
import { Glyph } from './glyphs';
import { Pentagon } from './Pentagon';
import { useFill } from './useFill';
import { useSearch } from './useSearch';

const petLabel = (pet: Stat | 'none') => (pet === 'none' ? '없음' : STAT_LABEL[pet]);
const petShort = (pet: Stat | 'none') => (pet === 'none' ? '—' : STAT_SHORT[pet]);

/**
 * 후보의 각인을 실제 칸 번호에 놓는다.
 *
 * 탐색은 칸 단계만 정한다. 단계가 같은 칸은 번호가 작은 것부터 채우되, 견줄 상대(기준)에서
 * 그 각인이 이미 맞는 단계의 칸에 있으면 그 자리에 둔다 — 안 옮겨도 되는 것을 옮기라고
 * 하지 않으려는 것이다.
 */
function placeSlots(cand: Candidate, slots: readonly number[], like: ReadonlyMap<string, number> | null): Map<string, number> {
  const placed = new Map<string, number>();
  const used = new Set<number>();
  for (const pick of cand.picks) {
    const there = like?.get(pick.id);
    if (there != null && slots[there] === pick.slotLevel && !used.has(there)) {
      placed.set(pick.id, there);
      used.add(there);
    }
  }
  for (const pick of cand.picks) {
    if (placed.has(pick.id)) continue;
    const slot = slots.findIndex((level, index) => level === pick.slotLevel && !used.has(index));
    if (slot >= 0) {
      placed.set(pick.id, slot);
      used.add(slot);
    }
  }
  return placed;
}

/** 기준에서 이 후보로 가려면 바꿀 것. */
function changes(from: Candidate, fromSlots: ReadonlyMap<string, number>, to: Candidate, toSlots: ReadonlyMap<string, number>): string[] {
  const out: string[] = [];
  for (const key of STATS) {
    if (from.points[key] !== to.points[key]) out.push(`${STAT_LABEL[key]} ${from.points[key]}→${to.points[key]}`);
  }
  if (from.pet !== to.pet) out.push(`펫 ${petLabel(from.pet)}→${petLabel(to.pet)}`);
  const next = new Set(to.picks.map((pick) => pick.id));
  for (const pick of from.picks) if (!next.has(pick.id)) out.push(`−${engravingName(pick.id)}`);
  for (const pick of to.picks) if (!fromSlots.has(pick.id)) out.push(`+${engravingName(pick.id)}`);
  for (const pick of to.picks) {
    const was = fromSlots.get(pick.id);
    const now = toSlots.get(pick.id);
    if (was != null && now != null && was !== now) out.push(`${engravingName(pick.id)} ${was + 1}번→${now + 1}번 칸`);
  }
  return out;
}

function Picks({ cand, baseIds }: { cand: Candidate; baseIds: ReadonlySet<string> | null }) {
  return (
    <span className="picks">
      {cand.picks.map((pick) => (
        <span key={pick.id} className={baseIds && !baseIds.has(pick.id) ? 'new' : ''}>
          {engravingShort(pick.id)}
          {pick.slotLevel > 0 && <sup className="n">{pick.slotLevel}</sup>}
        </span>
      ))}
    </span>
  );
}

/** 기준 줄에는 계수를, 나머지 줄에는 기준과 견준 %를 적는다. */
function Delta({ value, own, isBase }: { value: number; own: number; isBase: boolean }) {
  if (isBase) return <td className="n">{coef(own)}</td>;
  return <td className={`n ${tone(value)}`}>{signed(value)}</td>;
}

/** 선택한 세팅의 한 방 · DPS — 계수와, 기준이 아니면 기준과 견준 %. */
function Coef({ own, base }: { own: number; base: number | null }) {
  const gap = base == null ? null : relative(own, base);
  return (
    <dd className="n">
      {coef(own)}
      {gap != null && <small className={tone(gap)}> {signed(gap)}</small>}
    </dd>
  );
}

/** 곡선의 양 끝 — 가장 센 한 방과 가장 높은 DPS. */
const peaks = (points: readonly { hit: number; dps: number }[]) => ({
  hit: Math.max(...points.map((point) => point.hit)),
  dps: Math.max(...points.map((point) => point.dps)),
});

/** 조건을 어긴 칸은 주황으로 — 그 줄이 왜 조건 밖인지가 값에서 읽힌다. */
function NumberCells({ m, cond }: { m: Metrics; cond: Preset['cond'] }) {
  const breaks = condBreaks(cond, m.critRate, m.atk, m.move);
  return (
    <>
      <td className={`n ${breaks.crit ? 'bad' : ''}`}>{percent(m.critRate)}</td>
      <td className={`n ${breaks.atk ? 'bad' : m.atk < 0 ? 'neg' : ''}`}>{percent(m.atk)}</td>
      <td className={`n ${breaks.move ? 'bad' : ''}`}>{percent(m.move)}</td>
      <td className="n">{percent(m.cooldown)}</td>
    </>
  );
}

const allocText = (cand: Candidate) => STATS.map((key) => cand.points[key]).join(' · ');

/** 서포터마다의 손해 줄이 서면 위쪽 칸이 그만큼 높아진다(styles.css의 .results.grid.multi). 곡선도 같이 키운다. */
const PLOT_TALL = 338;

/** 무엇을 놓고 보는가 — 서포터 전부의 평균, 또는 서포터 한 명. */
type View = 'avg' | SupporterId;

/** 서포터들 가운데 가장 큰 손해 %. */
const worstLoss = (point: FrontPoint): number => Math.max(0, ...point.loss) * 100;

/** 손해 값 하나. 0이면 흐리게. */
function Loss({ value }: { value: number }) {
  return <span className={`n ${tone(value) === 'zero' ? 'zero' : ''}`}>{percent(value)}</span>;
}

export function Results({ preset, supports }: { preset: Preset; supports: SupportSpecs }) {
  const { busy, result } = useSearch(preset, supports);
  const [view, setView] = useState<View>('avg');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  // 사용자가 '기준으로'를 눌러 고른 기준. 세팅째로 기억해서, 조건이나 범위를 바꿔 곡선에서 빠져도 그대로 남는다.
  // 고른 것이 없으면 전체 곡선의 한 방 1등이 기준이고, 그때는 1등이 바뀌면 기준도 따라간다.
  const [picked, setPicked] = useState<Candidate | null>(null);
  const [ghost, setGhost] = useState<{ hit: number; dps: number }[] | null>(null);
  const [explaining, setExplaining] = useState(false);
  const fill = useFill();
  const listBox = useRef<HTMLDivElement>(null);

  // 서포터가 둘 이상일 때만 서포터마다의 결과가 있다. 보던 서포터가 빠지면 전체 평균으로 돌아간다.
  const active = useMemo(() => result?.supports.find((item) => item.key === view) ?? null, [result, view]);
  // 조건에 맞는 것끼리의 곡선과, 조건을 보지 않은 전체 곡선. 조건이 없으면 둘은 같은 배열이다.
  const front = useMemo(() => active?.front ?? result?.front ?? [], [result, active]);
  const free = useMemo(() => active?.free ?? result?.free ?? [], [result, active]);

  // 보고 있는 보기의 값으로 잰다 — 전체 평균이면 평균으로, 서포터 하나면 그 서포터로.
  // 요리가 자동이면 후보마다 먹는 요리가 다르다 — 후보를 잴 때는 그 후보의 요리로 정한 프리셋과 경우들을 쓴다.
  const list = useMemo(() => scenarios(preset, supports), [preset, supports]);
  const eaten = useMemo(() => {
    const cache = new Map<string, { preset: Preset; list: ReturnType<typeof scenarios> }>();
    return (cand: Candidate) => {
      const own = settle(preset, cand);
      let hit = cache.get(own.buffs.food);
      if (!hit) cache.set(own.buffs.food, (hit = { preset: own, list: scenarios(own, supports) }));
      return hit;
    };
  }, [preset, supports]);
  const mixOf = useMemo(
    () =>
      (cand: Candidate): Mix => {
        const own = eaten(cand).list;
        return (active && own.find((item) => item.key === active.key)?.mix) ?? averageMix(own);
      },
    [eaten, active],
  );

  // 고른 기준을 지금 프리셋에서 다시 만든다. 못 만들면(칸 단계가 바뀌었거나 낀 각인이 제외됐다) 없는 것으로 친다.
  const pinned = useMemo(() => (picked ? remake(preset, picked) : null), [picked, preset]);
  const pinnedKey = pinned ? candidateKey(pinned) : null;

  const rows = useMemo(() => {
    // 고른 기준이 두 곡선 어디에도 없으면 따로 재서 목록에 끼운다.
    let extra: FrontPoint | null = null;
    if (pinned && pinnedKey && result && ![...free, ...front].some((point) => candidateKey(point.cand) === pinnedKey)) {
      const own = eaten(pinned);
      const m = evaluateMix(own.preset, pinned, mixOf(pinned));
      const loss = result.supports.map((other) => {
        const theirs = own.list.find((item) => item.key === other.key);
        if (!theirs) return 0;
        const at = evaluateMix(own.preset, pinned, theirs.mix);
        return lossAgainst({ hit: other.front.map((point) => point.m.hit), dps: other.front.map((point) => point.m.dps) }, at.hit, at.dps);
      });
      extra = { cand: pinned, m, loss, ok: !failsCond(preset.cond, m.critRate, m.atk, m.move) };
    }
    return mergeRows(free, front, extra);
  }, [free, front, pinned, pinnedKey, result, preset, eaten, mixOf]);

  const keys = useMemo(() => rows.map((row) => row.key), [rows]);
  const selected = Math.max(selectedKey ? keys.indexOf(selectedKey) : -1, 0);
  // 고른 기준이 없으면 전체 곡선의 한 방 1등 — 조건을 걸어도 조건 없는 1등과 견주게 된다.
  const topKey = free.length > 0 ? candidateKey(free[0].cand) : null;
  const baseIndex = Math.max(keys.indexOf(pinnedKey ?? topKey ?? ''), 0);

  // ↑/↓로 줄을 옮긴다. 입력 칸에 포커스가 있을 때는 끼어들지 않는다.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      const target = event.target as HTMLElement | null;
      if (target && (/^(INPUT|SELECT|TEXTAREA)$/.test(target.tagName) || target.isContentEditable)) return;
      if (keys.length === 0) return;
      event.preventDefault();
      const next = Math.min(keys.length - 1, Math.max(0, selected + (event.key === 'ArrowDown' ? 1 : -1)));
      setSelectedKey(keys[next]);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [keys, selected]);

  // 곡선이나 ↑/↓로 고른 줄이 목록의 보이는 범위 밖이면 목록만 움직여 보이게 한다. 페이지는 건드리지 않는다.
  useEffect(() => {
    const box = listBox.current;
    const row = box?.querySelector<HTMLElement>('tbody tr.on');
    if (!box || !row || box.scrollHeight <= box.clientHeight) return;
    const head = box.querySelector('thead')?.getBoundingClientRect().height ?? 0;
    const top = box.getBoundingClientRect().top + box.clientTop;
    const at = row.getBoundingClientRect();
    if (at.top < top + head) box.scrollTop -= top + head - at.top;
    else if (at.bottom > top + box.clientHeight) box.scrollTop += at.bottom - (top + box.clientHeight);
  }, [keys, selected]);

  if (!result) {
    return (
      <section ref={fill} className="results" aria-label="결과">
        <p className="empty">계산 중</p>
      </section>
    );
  }

  // 손해를 잰 서포터들 — 점마다의 loss와 같은 순서다.
  const lossKeys = result.supports.map((item) => item.key);
  const multi = lossKeys.length > 0;
  const views = multi && (
    <div className="views">
      <Seg
        label="보기"
        value={active ? active.key : 'avg'}
        options={[{ value: 'avg' as View, label: '전체 평균' }, ...lossKeys.map((key) => ({ value: key as View, label: SUPPORTER_LABEL[key] }))]}
        onChange={setView}
      />
    </div>
  );

  if (rows.length === 0) {
    return (
      <section ref={fill} className={`results ${busy ? 'busy' : ''}`} aria-label="결과">
        {views}
        <p className="empty">조건에 맞는 세팅이 없습니다.</p>
      </section>
    );
  }

  const base = rows[baseIndex].point;
  const shownRow = rows[selected];
  const shown = shownRow.point;
  const shownIsBase = selected === baseIndex;
  const explicit = pinnedKey != null;
  const baseIds = new Set(base.cand.picks.map((pick) => pick.id));
  const rel = (m: { hit: number; dps: number }) => ({ x: relative(m.hit, base.m.hit), y: relative(m.dps, base.m.dps) });

  // 두 곡선이 갈릴 때만 따로 그리고 표시한다. 조건이 없거나 아무것도 걸러 내지 않으면 곡선은 하나다.
  const differs = curvesDiffer(rows);
  // 조건 칸은 두 곡선이 갈릴 때, 그리고 붙잡아 둔 기준만 조건 밖일 때에도 선다.
  const showCond = differs || rows.some((row) => !row.point.ok);
  const curve = rows.flatMap((row, index) => (row.onCond ? [index] : []));
  const outerAt = rows.flatMap((row, index) => (row.onFree ? [index] : []));

  // 꺾이는 점과 그 사이 구간의 쿨딜비. 기준과 무관하다 — 전체 곡선의 생김새에서 나오고, 곡선에만 그린다.
  const kneeAt = kneePoints(outerAt.map((index) => rows[index].point.m));
  const knees = kneeAt.map((k) => outerAt[k]);
  const kneeLabels = knees.slice(1).map((index, k) => tradeText(tradeRatio(rows[knees[k]].point.m, rows[index].point.m)));

  const basePlaced = placeSlots(base.cand, preset.slots, null);
  const placed = shownIsBase ? basePlaced : placeSlots(shown.cand, preset.slots, basePlaced);
  const todo = shownIsBase ? [] : changes(base.cand, basePlaced, shown.cand, placed);

  // 비교선을 그어 둔 뒤 무엇을 바꾸면, 한 방 1등끼리 · DPS 1등끼리 얼마나 달라졌는가.
  const now = peaks(curve.map((index) => rows[index].point.m));
  const was = ghost ? peaks(ghost) : null;
  const moved = was ? { hit: relative(now.hit, was.hit), dps: relative(now.dps, was.dps) } : null;

  // 계산 내역의 서포터 몫에 붙일 이름 — 보고 있는 서포터, 하나뿐이면 그 서포터, 아니면 평균.
  const alone = active?.key ?? (list.length === 1 ? list[0].key : null);
  const viewName = alone ? SUPPORTER_LABEL[alone] : multi ? '전체 평균' : null;

  return (
    <section ref={fill} className={`results grid ${multi ? 'multi' : ''} ${busy ? 'busy' : ''}`} aria-label="결과">
      {views}
      <div className="res-top">
        <div className="chart-box">
          <div className="bar">
            <h2>곡선</h2>
            <span className="cap">{explicit ? '고른 기준 대비' : '한 방 1등 대비'}</span>
            {/* 고른 기준은 조건을 바꿔도 남는다. 풀면 다시 한 방 1등을 따라간다. */}
            {explicit && (
              <button type="button" className="btn sm" onClick={() => setPicked(null)}>
                기준 풀기
              </button>
            )}
            <button
              type="button"
              className="btn sm"
              onClick={() => setGhost(ghost ? null : curve.map((index) => ({ hit: rows[index].point.m.hit, dps: rows[index].point.m.dps })))}
            >
              {ghost ? '비교선 지우기' : '비교선'}
            </button>
            {/* 곡선 위의 `1 : n`이 무엇인지 — 눌러야 뜬다. 구간이 그려질 때만 둔다. */}
            {knees.length > 1 && (
              <Hint label="쿨딜비">
                <p>
                  곡선 위의 <b className="n">1 : 2</b> 같은 숫자는 그 구간의 쿨딜비입니다. DPS 1%를 얻는 데 한 방 2%를 내준다는 뜻입니다.
                </p>
                <p>
                  금색 고리는 쿨딜비가 눈에 띄게 달라지는 점이고, 금색 점선은 이웃한 두 고리를 이은 것입니다. 가로와 세로의 1% 길이가 같아서 점선의 기울기가 곧
                  쿨딜비입니다. 점선이 누울수록 숫자가 큽니다.
                </p>
                <p>1 : 2면 쿨이 줄어 늘어난 시전 기회의 2/3를 실제로 써야 본전입니다. 1 : 1이면 절반, 1 : 3이면 3/4입니다.</p>
                <p>고리 사이의 점은 점선보다 아래에 있습니다. 구간 중간에서 멈추면 그 구간의 쿨딜비보다 나쁜 조건으로 바꾼 셈입니다.</p>
                <p>기준과 무관한 값입니다. 목록의 쿨딜비 열은 기준과 견준 값이라 이 숫자와 다릅니다.</p>
              </Hint>
            )}
            {/* 곡선은 있을 수 있는 후보 전부를 따진 결과다. 그 수를 적는다. */}
            <span className="count">
              전수 조사 <span className="n">{comma(result.total)}</span>가지
            </span>
          </div>
          <Chart
            points={rows.map((row) => rel(row.point.m))}
            curve={curve}
            outer={differs ? outerAt : null}
            faint={rows.map((row) => !row.point.ok)}
            selected={selected}
            base={baseIndex}
            ghost={ghost ? ghost.map(rel) : null}
            knees={{ index: knees, labels: kneeLabels }}
            plotHeight={multi ? PLOT_TALL : undefined}
            onSelect={(index) => setSelectedKey(keys[index])}
          />
          {moved && (
            <p className="moved">
              비교선 대비 한 방 <b className={`n ${tone(moved.hit)}`}>{signed(moved.hit)}</b> · DPS <b className={`n ${tone(moved.dps)}`}>{signed(moved.dps)}</b>
            </p>
          )}
          {busy && <span className="working">계산 중</span>}
        </div>

        <div className="list-box" ref={listBox}>
          <table className="list">
            <thead>
              <tr>
                {showCond && <th className="c">조건</th>}
                <th className="l">치 · 특 · 신 · 기</th>
                <th className="c">펫</th>
                <th>한 방</th>
                <th>DPS</th>
                <th>쿨딜비</th>
                {multi && (
                  <th>
                    <Hint label="최대 손해">
                      <p>이 줄의 세팅을 그대로 들고 다른 서포터와 갔을 때, 가장 손해가 큰 서포터에서의 손해입니다.</p>
                      <p>손해 1%는 그 서포터와 갈 때 한 방과 DPS를 둘 다 1% 더 올려 주는 세팅이 따로 있다는 뜻입니다. 0%면 그 서포터와 갈 때도 최선입니다.</p>
                      <p>작을수록 어디로 가든 무방한 세팅입니다. 서포터마다의 값은 선택한 세팅의 손해 줄에 나옵니다.</p>
                    </Hint>
                  </th>
                )}
                <th>치적</th>
                <th>공속</th>
                <th>이속</th>
                <th>쿨감</th>
                <th className="l">각인</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, index) => {
                const item = row.point;
                const isBase = index === baseIndex;
                const at = rel(item.m);
                // 조건 밖의 줄은 흐리게. 기준은 견줄 상대라 흐리게 하지 않는다 — 조건 칸의 ✕와 어긴 값의 색으로 읽힌다.
                const tag = !row.onFree && !row.onCond ? '곡선 아래' : null;
                return (
                  <tr
                    key={row.key}
                    className={`${index === selected ? 'on' : ''} ${isBase ? 'base' : ''} ${!item.ok && !isBase ? 'out' : ''}`}
                    aria-selected={index === selected}
                    onClick={() => setSelectedKey(row.key)}
                  >
                    {showCond && <td className={`c ${item.ok ? 'ok' : 'no'}`}>{item.ok ? '✓' : '✕'}</td>}
                    <td className="n l">
                      {allocText(item.cand)}
                      {tag && <span className="tag">{tag}</span>}
                    </td>
                    <td className="c">{petShort(item.cand.pet)}</td>
                    <Delta value={at.x} own={item.m.hit} isBase={isBase} />
                    <Delta value={at.y} own={item.m.dps} isBase={isBase} />
                    {/* 옆의 두 값(기준 대비 한 방 · DPS)을 나눈 것. 줄마다 암산하던 일을 대신한다. */}
                    <td className={`n ${isBase ? 'zero' : 'ratio'}`}>{isBase ? '기준' : tradeText(tradeFrom(base.m, item.m))}</td>
                    {/* 이 세팅을 들고 다른 서포터와 갔을 때, 가장 손해가 큰 곳에서의 손해. 기준과는 무관하다. 조건 밖의 줄에는 적지 않는다. */}
                    {multi && <td>{item.ok ? <Loss value={worstLoss(item)} /> : <span className="zero">—</span>}</td>}
                    <NumberCells m={item.m} cond={preset.cond} />
                    <td className="l">
                      <Picks cand={item.cand} baseIds={isBase ? null : baseIds} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="detail">
        <h2>
          선택한 세팅
          <button type="button" className="btn sm ic" aria-label="계산 내역" title="계산 내역" onClick={() => setExplaining(true)}>
            <Glyph name="glass" />
          </button>
          {/* 지금 기준이 한 방 1등을 따라가는 중이면, 그 줄에서도 눌러서 붙잡아 둘 수 있다. */}
          <button
            type="button"
            className={`btn sm end ${shownIsBase ? '' : 'key'}`}
            disabled={explicit && shownIsBase}
            onClick={() => setPicked(shown.cand)}
          >
            기준으로
          </button>
        </h2>
        <div className="d-top">
          <table className="d-stats">
            <thead>
              <tr>
                <th>특성</th>
                <th className="r">포인트</th>
                <th className="r">수치</th>
              </tr>
            </thead>
            <tbody>
              {STATS.map((key) => (
                <tr key={key}>
                  <td>{STAT_LABEL[key]}</td>
                  <td className="n r pts">{shown.cand.points[key]}</td>
                  <td className="n r dim">{comma(shown.m[key])}</td>
                </tr>
              ))}
              <tr>
                <td>펫</td>
                <td className="r" colSpan={2}>
                  {petLabel(shown.cand.pet)}
                </td>
              </tr>
              <tr>
                <td>요리</td>
                <td className="r" colSpan={2}>
                  {foodOf(eaten(shown.cand).preset.buffs.food).label}
                </td>
              </tr>
            </tbody>
          </table>

          <div className="d-picks-w">
            <Pentagon slots={preset.slots} picks={shown.cand.picks} placed={placed} />
          </div>
        </div>

        <dl className="d-nums">
          <div>
            <dt>한 방</dt>
            <Coef own={shown.m.hit} base={shownIsBase ? null : base.m.hit} />
          </div>
          <div>
            <dt>DPS</dt>
            <Coef own={shown.m.dps} base={shownIsBase ? null : base.m.dps} />
          </div>
          <div>
            <dt>쿨감</dt>
            <dd className="n">{percent(shown.m.cooldown)}</dd>
          </div>
          <div>
            <dt>치적</dt>
            <dd className="n">{percent(shown.m.critRate)}</dd>
          </div>
          <div>
            <dt>치피</dt>
            <dd className="n">{percent(shown.m.critDamage)}</dd>
          </div>
          <div>
            <dt>공속</dt>
            <dd className={`n ${shown.m.atk < 0 ? 'neg' : ''}`}>{percent(shown.m.atk)}</dd>
          </div>
          <div>
            <dt>이속</dt>
            <dd className="n">{percent(shown.m.move)}</dd>
          </div>
          {/* 기준과 맞바꾸는 조건. 판단은 하지 않고 값만 준다. */}
          <div className="wide">
            <dt>쿨딜비</dt>
            <dd className={`n ${shownIsBase ? 'zero' : ''}`}>{shownIsBase ? '기준' : tradeText(tradeFrom(base.m, shown.m))}</dd>
            <dt>시전 기회</dt>
            <dd className={`n ${shownIsBase ? 'zero' : ''}`}>
              {shownIsBase ? '기준' : signed(relative(base.m.cdRemain, shown.m.cdRemain), 0)}
            </dd>
            <dt>본전 시전</dt>
            <dd className={`n ${shownIsBase ? 'zero' : ''}`}>
              {shownIsBase ? '기준' : signed(relative(base.m.hit, shown.m.hit), 0)}
            </dd>
          </div>
          {/* 서포터마다의 손해 — 그 서포터와 갈 때, 한 방과 DPS를 둘 다 이만큼 더 주는 세팅이 따로 있다. */}
          {multi && (
            <div className="wide loss">
              <dt>손해</dt>
              <dd>
                {lossKeys.map((key, index) => (
                  <span key={key} className="pair">
                    {SUPPORTER_LABEL[key]}
                    <Loss value={(shown.loss[index] ?? 0) * 100} />
                  </span>
                ))}
              </dd>
            </div>
          )}
        </dl>

        {/* 선택한 세팅 칸의 남은 높이를 다 쓴다. 칸의 높이가 고정이라, 내용이 늘어도 아래 목록은 안 밀린다. */}
        <div className="todo">
          <h3>기준과 다른 것</h3>
          {shownIsBase ? (
            <span className="zero">기준</span>
          ) : todo.length === 0 ? (
            <span className="zero">같음</span>
          ) : (
            <ul>
              {todo.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
      {explaining && (
        <CalcDialog
          title={[allocText(shown.cand), `펫 ${petLabel(shown.cand.pet)}`, `요리 ${foodOf(eaten(shown.cand).preset.buffs.food).label}`, ...(viewName ? [viewName] : [])].join(' · ')}
          detail={explain(eaten(shown.cand).preset, shown.cand, mixOf(shown.cand), alone ? SUPPORTER_LABEL[alone] : '서포터 평균')}
          onClose={() => setExplaining(false)}
        />
      )}
    </section>
  );
}
