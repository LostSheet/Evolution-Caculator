import { engravingName } from '../core/engravings';
import type { Pick } from '../core/types';
import { EngravingIcon } from './icons';

/**
 * 다섯 칸의 자리(가운데) — 게임의 각인 판과 같다: 1번이 맨 위고 시계 방향이다.
 * in은 칸 단계가 적힌 안쪽 원, out은 그 칸에 낀 각인의 그림. 옆으로 조금 늘린 오각형이다 —
 * 각인 이름이 안쪽 원에 닿지 않을 만큼. 폭 312px일 때의 px이고, 가로는 비율로 놓는다: 칸이 좁으면 옆으로만 줄어든다.
 * styles.css의 .penta와 짝이다.
 */
const SEATS: readonly { in: [number, number]; out: [number, number] }[] = [
  { in: [156, 76], out: [156, 36] },
  { in: [192, 103], out: [262, 84] },
  { in: [178, 144], out: [222, 156] },
  { in: [134, 144], out: [90, 156] },
  { in: [120, 103], out: [50, 84] },
];
const WIDTH = 312;
const x = (px: number): string => `${(px / WIDTH) * 100}%`;

/** 고른 세팅의 각인을 게임처럼 놓는다 — 어느 칸에 무엇을 낄지가 그대로 보인다. */
export function Pentagon({ slots, picks, placed }: { slots: readonly number[]; picks: readonly Pick[]; placed: ReadonlyMap<string, number> }) {
  return (
    <div className="penta" role="list" aria-label="각인">
      <svg width="100%" height="100%" aria-hidden="true">
        {SEATS.map((seat, slot) => (
          <line key={slot} x1={x(seat.in[0])} y1={seat.in[1]} x2={x(seat.out[0])} y2={seat.out[1]} />
        ))}
      </svg>
      {SEATS.map((seat, slot) => {
        const pick = picks.find((item) => placed.get(item.id) === slot);
        const name = pick ? engravingName(pick.id) : null;
        return (
          <div key={slot} role="listitem" aria-label={`${slot + 1}번 칸 Lv.${slots[slot]} ${name ?? '비어 있음'}`}>
            <span className={`lv n ${slots[slot] > 0 ? 'lit' : ''}`} style={{ left: x(seat.in[0]), top: seat.in[1] }}>
              Lv.{slots[slot]}
            </span>
            {pick && (
              <span className={`eng ${slot === 0 ? 'up' : ''}`} style={{ left: x(seat.out[0]), top: seat.out[1] }}>
                <EngravingIcon id={pick.id} />
                <span className="nm">{name}</span>
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}
