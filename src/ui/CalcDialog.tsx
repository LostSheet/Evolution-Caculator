import { useEffect, useRef, type ReactNode } from 'react';
import { COEF_UNIT, SPEED_CAP } from '../core/constants';
import type { Detail, Line, Term } from '../core/explain';
import { coef, comma, percent, plain, signed } from './format';

const times = (value: number): string => `×${value.toFixed(3)}`;

/** 항목 하나의 값 — 더하는 것은 `+15`, 곱하는 것은 `×1.480`, 쿨은 `1.65%`. */
function termText(term: Term, unit: Line['unit'], first: boolean): string {
  if (term.kind === 'mul') return times(term.value);
  if (term.kind === 'cut') return `${plain(term.value)}%`;
  if (unit === 'times') return signed(term.value, 2);
  return first && term.label === '기본' ? plain(term.value) : `${term.value > 0 ? '+' : ''}${plain(term.value)}`;
}

function Terms({ line, children }: { line: Line; children?: ReactNode }) {
  return (
    <>
      {line.terms.map((term, index) => (
        <span key={index} className="tm">
          {term.label} <b className="n">{termText(term, line.unit, index === 0)}</b>
        </span>
      ))}
      {children}
    </>
  );
}

/** 합계 한 줄. sub는 다른 줄의 재료가 되는 값이라 안쪽으로 들인다. */
function Entry({ name, total, sub = false, rule = false, children }: { name: string; total: string; sub?: boolean; rule?: boolean; children: ReactNode }) {
  return (
    <tr className={`${sub ? 'sub' : ''} ${rule ? 'rule' : ''}`}>
      <th scope="row">{name}</th>
      <td className="n">{total}</td>
      <td className="tms">{children}</td>
    </tr>
  );
}

const cap = (value: number) =>
  value > SPEED_CAP ? (
    <span className="tm">
      상한 <b className="n">{SPEED_CAP}%</b>
    </span>
  ) : null;

/**
 * 계산 내역 — 선택한 세팅의 한 방과 DPS가 어떤 항목들에서 나왔는지. 항목을 합치면 왼쪽의 합계가 나온다(explain.ts).
 * 경우가 여럿이면(전체 평균 보기 등) 평균이라 곱한 식은 적지 않는다.
 */
export function CalcDialog({ title, detail, onClose }: { title: string; detail: Detail; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  const { m, exact } = detail;
  const rate = Math.max(m.critRate, 0);
  const damage = Math.max(m.critDamage, 100) / 100;
  const averaged = <span className="tm">경우마다 셈한 값의 평균</span>;
  const linked = detail.linked.terms.length > 0;

  return (
    <dialog
      ref={dialog}
      className="pm calc"
      aria-label="계산 내역"
      onClose={onClose}
      onMouseDown={(event) => {
        if (event.target === dialog.current) dialog.current?.close();
      }}
    >
      <div className="pm-in">
        <h2>
          계산 내역
          <span className="cap n">{title}</span>
          <button type="button" className="x end" aria-label="닫기" onClick={() => dialog.current?.close()}>
            ×
          </button>
        </h2>
        <div className="calc-b">
          <table>
            <tbody>
              <Entry name="치명타 적중률" total={percent(m.critRate, 2)} sub>
                <Terms line={detail.critRate} />
              </Entry>
              <Entry name="치명타 피해" total={percent(m.critDamage, 2)} sub>
                <Terms line={detail.critDamage} />
              </Entry>
              {detail.critHit.terms.length > 0 && (
                <Entry name="치명타 시 피해" total={times(detail.critHit.total)} sub>
                  <Terms line={detail.critHit} />
                </Entry>
              )}
              <Entry name="치명 기댓값" total={times(m.critFactor)}>
                {exact ? (
                  <>
                    <span className="tm">
                      치명타 <b className="n">{plain(Math.min(rate, 100))}%</b> <b className="n">{times(damage)}</b>
                      {detail.critHit.terms.length > 0 && <b className="n"> {times(detail.critHit.total)}</b>}
                    </span>
                    {rate < 100 && (
                      <span className="tm">
                        비치명타 <b className="n">{plain(100 - rate)}%</b>
                      </span>
                    )}
                    {rate > 100 && (
                      <span className="tm">
                        다중 치명타 <b className="n">{plain(rate - 100)}%</b> <b className="n">{times(damage - 1)}</b>
                      </span>
                    )}
                  </>
                ) : (
                  averaged
                )}
              </Entry>
              <Entry name="주는 피해" total={times(m.dealt)} rule>
                <Terms line={detail.dealt} />
              </Entry>
              <Entry name="공격력" total={times(m.attack)}>
                <Terms line={detail.attack} />
              </Entry>
              {linked && (
                <Entry name="비례 효과" total={times(m.linked)}>
                  <Terms line={detail.linked} />
                </Entry>
              )}
              <Entry name="한 방" total={coef(m.hit)} rule>
                {exact ? (
                  <span className="tm">
                    <b className="n">
                      {[m.critFactor, m.dealt, m.attack, ...(linked ? [m.linked] : [])].map((value) => value.toFixed(3)).join(' × ')}
                    </b>{' '}
                    × <span className="n">{comma(COEF_UNIT)}</span>
                  </span>
                ) : (
                  averaged
                )}
              </Entry>
              <Entry name="공격 속도" total={percent(m.atk, 2)} sub rule>
                <Terms line={detail.atk}>{cap(m.atk)}</Terms>
              </Entry>
              <Entry name="이동 속도" total={percent(m.move, 2)} sub>
                <Terms line={detail.move}>{cap(m.move)}</Terms>
              </Entry>
              <Entry name="쿨타임 감소" total={percent(m.cooldown, 2)} sub>
                <Terms line={detail.cooldown} />
              </Entry>
              <Entry name="DPS" total={coef(m.dps)}>
                {exact ? (
                  <>
                    <span className="tm">
                      한 방 <b className="n">{coef(m.hit)}</b> ÷ 남은 쿨 <b className="n">{m.cdRemain.toFixed(4)}</b>
                    </span>
                    {detail.paced < 1 - 1e-9 && (
                      <span className="tm">
                        쿨감을 타는 딜 <b className="n">{plain(detail.paced * 100)}%</b>
                      </span>
                    )}
                  </>
                ) : (
                  averaged
                )}
              </Entry>
            </tbody>
          </table>
        </div>
      </div>
    </dialog>
  );
}
