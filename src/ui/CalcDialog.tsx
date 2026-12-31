import { useEffect, useRef, type ReactNode } from 'react';
import { SPEED_CAP } from '../core/constants';
import type { Detail, Line, Term } from '../core/explain';
import { coef, percent, plain, signed } from './format';

const times = (value: number): string => `×${value.toFixed(3)}`;

/** 항목 하나의 값 — 더하는 것은 `+15`, 곱하는 것은 `×1.480`, 쿨은 `1.65%`. */
function termText(term: Term, unit: Line['unit'], first: boolean): string {
  if (term.kind === 'mul') return times(term.value);
  if (term.kind === 'cut') return `${plain(term.value)}%`;
  if (unit === 'times') return signed(term.value, 2);
  return first && term.label === '기본' ? plain(term.value) : `${term.value > 0 ? '+' : ''}${plain(term.value)}`;
}

/** 항목 한 줄 — 이름은 왼쪽, 값은 오른쪽에 줄을 맞춘다. */
function Item({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className="ci">
      <span>{label}</span>
      <span className="n">{value}</span>
    </div>
  );
}

function Items({ line }: { line: Line }) {
  return (
    <>
      {line.terms.map((term, index) => (
        <Item key={index} label={term.label} value={termText(term, line.unit, index === 0)} />
      ))}
    </>
  );
}

/** 한 방에 곱해지는 배수 하나의 덩어리 — 머리에 이름과 합계, 아래에 그것을 만든 것들. */
function Block({ name, total, children }: { name: string; total: ReactNode; children: ReactNode }) {
  return (
    <div className="cb">
      <div className="ch">
        <span>{name}</span>
        <span className="n">{total}</span>
      </div>
      {children}
    </div>
  );
}

/** 덩어리 안의 작은 덩어리 — 그 배수의 재료가 되는 값. 세로선으로 한 단 들인다. */
function Sub({ name, total, children }: { name: string; total: string; children: ReactNode }) {
  return (
    <div className="cs">
      <div className="csh">
        <span>{name}</span>
        <span className="n">{total}</span>
      </div>
      {children}
    </div>
  );
}

const capped = (value: number) => (value > SPEED_CAP ? <Item label="상한" value={`${SPEED_CAP}%`} /> : null);

/**
 * 계산 내역 — 선택한 세팅의 한 방과 DPS가 어떤 항목들에서 나왔는지(explain.ts).
 * 맨 위에 결론(한 방 = 네 배수의 곱)을 두고, 배수마다 덩어리로 나눠 그것을 만든 항목을 세로로 적는다.
 * 경우가 여럿이면(전체 평균 보기 등) 배수가 경우들의 평균이라 곱해도 한 방과 꼭 같지 않다 — 그때는 `≈`로 잇는다.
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
  const hasHit = detail.critHit.terms.length > 0;
  const linked = detail.linked.terms.length > 0;
  const factors = [
    { name: '치명 기댓값', value: m.critFactor },
    { name: '주는 피해', value: m.dealt },
    { name: '공격력', value: m.attack },
    ...(linked ? [{ name: '비례 효과', value: m.linked }] : []),
  ];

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
          <div className="csum">
            <div className="res">
              <span className="k">한 방</span>
              <span className="v n">{coef(m.hit)}</span>
            </div>
            {factors.map((factor, index) => (
              <div key={factor.name} className="fac">
                <span className="op">{index > 0 ? '×' : exact ? '=' : '≈'}</span>
                <span>
                  <span className="k">{factor.name}</span>
                  <span className="v n">{times(factor.value)}</span>
                </span>
              </div>
            ))}
            {!exact && <span className="avg">경우마다 셈한 값의 평균</span>}
          </div>

          <div className="ccols">
            <div>
              <Block name="치명 기댓값" total={times(m.critFactor)}>
                <Sub name="치명타 적중률" total={percent(m.critRate, 2)}>
                  <Items line={detail.critRate} />
                </Sub>
                <Sub name="치명타 피해" total={percent(m.critDamage, 2)}>
                  <Items line={detail.critDamage} />
                </Sub>
                {hasHit && (
                  <Sub name="치명타 시 피해" total={times(detail.critHit.total)}>
                    <Items line={detail.critHit} />
                  </Sub>
                )}
                {exact && (
                  <div className="cx">
                    <Item label={`치명타 ${plain(Math.min(rate, 100))}%`} value={`${times(damage)}${hasHit ? ` ${times(detail.critHit.total)}` : ''}`} />
                    {rate < 100 && <Item label={`비치명타 ${plain(100 - rate)}%`} value="×1.000" />}
                    {rate > 100 && <Item label={`다중 치명타 ${plain(rate - 100)}%`} value={times(damage - 1)} />}
                  </div>
                )}
              </Block>
            </div>
            <div>
              <Block name="주는 피해" total={times(m.dealt)}>
                <Items line={detail.dealt} />
              </Block>
              <Block name="공격력" total={times(m.attack)}>
                <Items line={detail.attack} />
              </Block>
              {linked && (
                <Block name="비례 효과" total={times(m.linked)}>
                  <Items line={detail.linked} />
                </Block>
              )}
            </div>
          </div>

          <div className="ccols foot">
            <div>
              <Block name="DPS" total={coef(m.dps)}>
                <Item label="한 방" value={coef(m.hit)} />
                <Sub name="쿨타임 감소" total={percent(m.cooldown, 2)}>
                  <Items line={detail.cooldown} />
                </Sub>
                {exact && (
                  <div className="cx">
                    <Item label="남은 쿨" value={`÷ ${m.cdRemain.toFixed(4)}`} />
                    {detail.paced < 1 - 1e-9 && <Item label="쿨감을 타는 딜" value={`${plain(detail.paced * 100)}%`} />}
                  </div>
                )}
              </Block>
            </div>
            <div>
              <Block name="속도" total={null}>
                <Sub name="공격 속도" total={percent(m.atk, 2)}>
                  <Items line={detail.atk} />
                  {capped(m.atk)}
                </Sub>
                <Sub name="이동 속도" total={percent(m.move, 2)}>
                  <Items line={detail.move} />
                  {capped(m.move)}
                </Sub>
              </Block>
            </div>
          </div>
        </div>
      </div>
    </dialog>
  );
}
