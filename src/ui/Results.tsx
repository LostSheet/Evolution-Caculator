import { useEffect, useMemo, useState } from 'react';
import { compile, evaluate } from '../core/calc';
import { BOOK_MAX, POINT_MAX, POINT_TOTAL, STATS, STAT_LABEL, STAT_SHORT } from '../core/constants';
import { engravingName, engravingShort } from '../core/engravings';
import { candidateKey } from '../core/search';
import type { Candidate, Current, Metrics, Preset, Stat } from '../core/types';
import { Chart } from './Chart';
import { comma, percent, relative, signed, tone } from './format';
import { useSearch } from './useSearch';

const petLabel = (pet: Stat | 'none') => (pet === 'none' ? '없음' : STAT_LABEL[pet]);
const petShort = (pet: Stat | 'none') => (pet === 'none' ? '—' : STAT_SHORT[pet]);

/** 지금 세팅을 후보 꼴로. 합이 32가 아니면 없는 것으로 친다. */
function currentCandidate(preset: Preset): Candidate | null {
  const current = preset.current;
  if (!current) return null;
  const sum = STATS.reduce((total, key) => total + current.points[key], 0);
  if (sum !== POINT_TOTAL) return null;
  if (STATS.some((key) => current.points[key] < 0 || current.points[key] > POINT_MAX)) return null;
  const picks = current.picks.flatMap((pick) => {
    const owned = preset.engravings.find((item) => item.id === pick.id);
    return owned ? [{ id: pick.id, book: owned.book, slotLevel: preset.slots[pick.slot] ?? 0 }] : [];
  });
  return { points: current.points, pet: current.pet, picks };
}

/**
 * 후보의 각인을 실제 칸 번호에 놓는다.
 *
 * 탐색은 칸 단계만 정한다. 단계가 같은 칸은 번호가 작은 것부터 채우되, 지금 세팅에서
 * 그 각인이 이미 맞는 단계의 칸에 있으면 그 자리에 둔다 — 안 옮겨도 되는 것을 옮기라고
 * 하지 않으려는 것이다.
 */
function placeSlots(cand: Candidate, slots: readonly number[], current: Current | null): Map<string, number> {
  const placed = new Map<string, number>();
  const used = new Set<number>();
  for (const pick of cand.picks) {
    const now = current?.picks.find((item) => item.id === pick.id)?.slot;
    if (now != null && slots[now] === pick.slotLevel && !used.has(now)) {
      placed.set(pick.id, now);
      used.add(now);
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

/** 지금 세팅에서 이 후보로 가려면 바꿀 것. */
function changes(preset: Preset, cand: Candidate, placed: Map<string, number>): string[] {
  const current = preset.current;
  if (!current) return [];
  const out: string[] = [];
  for (const key of STATS) {
    if (current.points[key] !== cand.points[key]) out.push(`${STAT_LABEL[key]} ${current.points[key]}→${cand.points[key]}`);
  }
  if (current.pet !== cand.pet) out.push(`펫 ${petLabel(current.pet)}→${petLabel(cand.pet)}`);
  const now = new Map(current.picks.map((pick) => [pick.id, pick.slot]));
  const next = new Set(cand.picks.map((pick) => pick.id));
  for (const id of now.keys()) if (!next.has(id)) out.push(`−${engravingName(id)}`);
  for (const pick of cand.picks) if (!now.has(pick.id)) out.push(`+${engravingName(pick.id)}`);
  for (const pick of cand.picks) {
    const from = now.get(pick.id);
    const to = placed.get(pick.id);
    if (from != null && to != null && from !== to) out.push(`${engravingName(pick.id)} ${from + 1}번→${to + 1}번 칸`);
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

function Delta({ value, isBase }: { value: number; isBase: boolean }) {
  if (isBase) return <td className="n zero">기준</td>;
  return <td className={`n ${tone(value)}`}>{signed(value)}</td>;
}

function NumberCells({ m }: { m: Metrics }) {
  return (
    <>
      <td className="n">{percent(m.critRate)}</td>
      <td className={`n ${m.atk < 0 ? 'neg' : ''}`}>{percent(m.atk)}</td>
      <td className="n">{percent(m.move)}</td>
      <td className="n">{percent(m.cooldown)}</td>
    </>
  );
}

const allocText = (cand: Candidate) => STATS.map((key) => cand.points[key]).join(' · ');

export function Results({ preset }: { preset: Preset }) {
  const { busy, result } = useSearch(preset);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [ghost, setGhost] = useState<{ hit: number; dps: number }[] | null>(null);

  const front = useMemo(() => result?.front ?? [], [result]);
  const keys = useMemo(() => front.map((point) => candidateKey(point.cand)), [front]);
  const found = selectedKey ? keys.indexOf(selectedKey) : -1;
  const selected = found >= 0 ? found : 0;

  const currentCand = useMemo(() => currentCandidate(preset), [preset]);
  const currentM = useMemo(
    () => (currentCand ? evaluate(preset, currentCand, compile(preset)) : null),
    [preset, currentCand],
  );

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

  if (preset.engravings.length === 0) {
    return (
      <section className="results" aria-label="결과">
        <p className="empty">각인을 넣으면 곡선이 섭니다.</p>
      </section>
    );
  }
  if (!result) {
    return (
      <section className="results" aria-label="결과">
        <p className="empty">계산 중</p>
      </section>
    );
  }
  if (front.length === 0) {
    return (
      <section className={`results ${busy ? 'busy' : ''}`} aria-label="결과">
        <p className="empty">조건에 맞는 세팅이 없습니다.</p>
      </section>
    );
  }

  const point = front[selected];
  const base = currentM ?? point.m;
  const baseIds = new Set((currentCand ?? point.cand).picks.map((pick) => pick.id));
  const rel = (m: { hit: number; dps: number }) => ({ x: relative(m.hit, base.hit), y: relative(m.dps, base.dps) });
  const placed = placeSlots(point.cand, preset.slots, preset.current);
  const todo = currentCand ? changes(preset, point.cand, placed) : [];
  const ordered = [...point.cand.picks].sort((a, b) => (placed.get(a.id) ?? 9) - (placed.get(b.id) ?? 9));

  return (
    <section className={`results grid ${busy ? 'busy' : ''}`} aria-label="결과">
      <div className="res-top">
        <div className="chart-box">
          <div className="bar">
            <h2>곡선</h2>
            <button
              type="button"
              className="btn sm"
              onClick={() => setGhost(ghost ? null : front.map((item) => ({ hit: item.m.hit, dps: item.m.dps })))}
            >
              {ghost ? '비교선 지우기' : '비교선'}
            </button>
            <span className="count n">{comma(result.count)}가지</span>
          </div>
          <Chart
            points={front.map((item) => rel(item.m))}
            selected={selected}
            current={currentM ? rel(currentM) : null}
            ghost={ghost ? ghost.map(rel) : null}
            onSelect={(index) => setSelectedKey(keys[index])}
          />
          {busy && <span className="working">계산 중</span>}
        </div>

        <div className="list-box">
          <table className="list">
            <thead>
              <tr>
                <th className="l">치 · 특 · 신 · 기</th>
                <th>펫</th>
                <th>한 방</th>
                <th>DPS</th>
                <th>치적</th>
                <th>공속</th>
                <th>이속</th>
                <th>쿨감</th>
                <th className="l">각인</th>
              </tr>
            </thead>
            <tbody>
              {currentCand && currentM && (
                <tr className="pin">
                  <td className="n l">
                    <span className="tag">지금</span>
                    {allocText(currentCand)}
                  </td>
                  <td>{petShort(currentCand.pet)}</td>
                  <Delta value={0} isBase />
                  <Delta value={0} isBase />
                  <NumberCells m={currentM} />
                  <td className="l">
                    <Picks cand={currentCand} baseIds={null} />
                  </td>
                </tr>
              )}
              {front.map((item, index) => {
                const isBase = !currentM && index === selected;
                const at = rel(item.m);
                return (
                  <tr
                    key={keys[index]}
                    className={index === selected ? 'on' : ''}
                    aria-selected={index === selected}
                    onClick={() => setSelectedKey(keys[index])}
                  >
                    <td className="n l">{allocText(item.cand)}</td>
                    <td>{petShort(item.cand.pet)}</td>
                    <Delta value={at.x} isBase={isBase} />
                    <Delta value={at.y} isBase={isBase} />
                    <NumberCells m={item.m} />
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
        <h2>고른 점</h2>
        <div className="d-grid">
          <dl className="d-stats">
            {STATS.map((key) => (
              <div key={key}>
                <dt>{STAT_LABEL[key]}</dt>
                <dd className="n">
                  <b>{point.cand.points[key]}</b>
                  <span>{comma(point.m[key])}</span>
                </dd>
              </div>
            ))}
            <div>
              <dt>펫</dt>
              <dd>{petLabel(point.cand.pet)}</dd>
            </div>
          </dl>

          <table className="d-picks">
            <tbody>
              {ordered.map((pick) => {
                const slot = placed.get(pick.id);
                return (
                  <tr key={pick.id}>
                    <td className="n dim">{slot != null ? `${slot + 1}번 칸` : '—'}</td>
                    <td className="n dim">{pick.slotLevel}단계</td>
                    <td>{engravingName(pick.id)}</td>
                    <td className="n dim">{pick.book < BOOK_MAX ? `각인 ${pick.book}단계` : ''}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <dl className="d-nums">
            <div>
              <dt>한 방</dt>
              <dd className={`n ${tone(relative(point.m.hit, base.hit))}`}>{currentM ? signed(relative(point.m.hit, base.hit)) : '기준'}</dd>
            </div>
            <div>
              <dt>DPS</dt>
              <dd className={`n ${tone(relative(point.m.dps, base.dps))}`}>{currentM ? signed(relative(point.m.dps, base.dps)) : '기준'}</dd>
            </div>
            <div>
              <dt>치적</dt>
              <dd className="n">{percent(point.m.critRate)}</dd>
            </div>
            <div>
              <dt>치피</dt>
              <dd className="n">{percent(point.m.critDamage)}</dd>
            </div>
            <div>
              <dt>공속</dt>
              <dd className={`n ${point.m.atk < 0 ? 'neg' : ''}`}>{percent(point.m.atk)}</dd>
            </div>
            <div>
              <dt>이속</dt>
              <dd className="n">{percent(point.m.move)}</dd>
            </div>
            <div>
              <dt>쿨감</dt>
              <dd className="n">{percent(point.m.cooldown)}</dd>
            </div>
          </dl>
        </div>

        {currentCand && (
          <div className="todo">
            <h3>바꿀 것</h3>
            {todo.length === 0 ? (
              <span className="zero">같음</span>
            ) : (
              <ul>
                {todo.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
