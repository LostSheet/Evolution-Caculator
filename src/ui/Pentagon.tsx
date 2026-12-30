import { engravingName } from '../core/engravings';
import type { Pick } from '../core/types';
import { EngravingIcon } from './icons';

/**
 * 판의 가운데, 각인 구슬이 놓이는 반지름, 칸 단계가 놓이는 안쪽 고리의 반지름(px). styles.css의 .penta와 짝이다.
 */
const CENTER = { x: 122, y: 102 };
const OUTER = 62;
const INNER = 33;

/** 칸마다의 방향 — 게임의 각인 판과 같다: 1번이 맨 위고 시계 방향으로 72도씩. */
const SEATS = Array.from({ length: 5 }, (_, slot) => {
  const angle = ((-90 + 72 * slot) * Math.PI) / 180;
  return { x: Math.cos(angle), y: Math.sin(angle) };
});

/**
 * 고른 세팅의 각인을 게임처럼 놓는다 — 어느 칸에 무엇을 낄지가 그대로 보인다.
 * 안쪽 고리에 칸 단계, 그 바깥에 그 칸에 낄 각인. 이름은 판의 바깥쪽으로 뻗는다 — 안쪽으로 뻗으면 단계나 옆 이름에 닿는다.
 */
export function Pentagon({ slots, picks, placed }: { slots: readonly number[]; picks: readonly Pick[]; placed: ReadonlyMap<string, number> }) {
  return (
    <div className="penta" role="list" aria-label="각인">
      {SEATS.map((seat, slot) => {
        const pick = picks.find((item) => placed.get(item.id) === slot);
        const name = pick ? engravingName(pick.id) : null;
        return (
          <div
            key={slot}
            role="listitem"
            aria-label={`${slot + 1}번 칸 Lv.${slots[slot]} ${name ?? '비어 있음'}`}
            className={`seat ${slots[slot] > 0 ? 'lit' : ''} ${slot === 0 ? 'up' : slot < 3 ? 'east' : 'west'}`}
            style={{ left: CENTER.x + OUTER * seat.x, top: CENTER.y + OUTER * seat.y }}
          >
            <span className="ball">{pick && <EngravingIcon id={pick.id} />}</span>
            <span className="lv n" style={{ left: (INNER - OUTER) * seat.x, top: (INNER - OUTER) * seat.y }}>
              Lv.{slots[slot]}
            </span>
            {name && <span className="nm">{name}</span>}
          </div>
        );
      })}
    </div>
  );
}
