import { useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { signed } from './format';

export interface ChartPoint {
  /** 한 방, 기준 대비 %. */
  x: number;
  /** DPS, 기준 대비 %. */
  y: number;
}

interface Props {
  /** 목록의 줄 전부 — 두 곡선의 점과, 있으면 곡선 밖의 기준. */
  points: ChartPoint[];
  /** 곡선 — points의 번호를 한 방 순서대로. 조건이 걸려 있으면 조건에 맞는 것끼리의 곡선이다. */
  curve: number[];
  /** 전체 곡선(조건을 보지 않은 것) — 곡선과 갈릴 때만. 흐리게 그린다. */
  outer: number[] | null;
  /** 조건 밖의 점 — 작고 흐리게 그린다. */
  faint: boolean[];
  selected: number;
  /** 기준인 점. 선택한 세팅과 다르면 테두리로 표시한다. */
  base: number;
  ghost: ChartPoint[] | null;
  /** 꺾이는 점들의 번호(points의 순서대로)와, 이웃한 둘 사이 구간에 달 꼬리표. */
  knees: { index: number[]; labels: string[] } | null;
  /** 그림의 높이. 안 주면 PLOT_HEIGHT — 옆 칸(선택한 세팅)에 줄이 하나 더 설 때만 그만큼 키운다. */
  plotHeight?: number;
  onSelect: (index: number) => void;
}

const PAD = { left: 52, right: 18, top: 28, bottom: 46 };
/** 그림 칸의 높이. 늘 이 높이다 — 기준이나 조건이 바뀌어도 아래 목록이 움직이지 않게. styles.css의 --top-h와 맞춘다. */
const PLOT_HEIGHT = 310;
/** 눈금 사이가 이보다 좁아지지 않게 한다. */
const MIN_TICK_GAP = 46;
const TICK_STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100];

function ticks(low: number, high: number, step: number): number[] {
  const out: number[] = [];
  for (let value = Math.ceil(low / step - 1e-9) * step; value <= high + 1e-9; value += step) {
    out.push(Number(value.toFixed(6)));
  }
  return out;
}

const tickLabel = (value: number, step: number): string => (value === 0 ? '0' : signed(value, step < 1 ? 1 : 0));

/**
 * 한 방 × DPS 곡선.
 *
 * 가로 1%와 세로 1%의 화면 길이가 같다 — 눈금 단위 하나(unit)로 두 축을 다 그린다.
 * 그림 칸의 크기는 늘 같다. 칸이 남는 쪽은 범위를 넓혀 채울 뿐 단위는 따로 늘이지 않는다.
 */
export function Chart({ points, curve, outer, faint, selected, base, ghost, knees, onSelect, plotHeight: tall = PLOT_HEIGHT }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(560);
  const [hover, setHover] = useState<number | null>(null);

  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    // 처음 한 번은 바로 잰다. 관찰자의 첫 알림을 기다리면 그때까지 어림한 폭으로 그려져 옆 칸을 덮는다.
    setWidth(Math.max(300, Math.floor(element.getBoundingClientRect().width)));
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(300, Math.floor(entry.contentRect.width))));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const view = useMemo(() => {
    const all = [...points, ...(ghost ?? [])];
    let x0 = Math.min(...all.map((p) => p.x)) - 1;
    let x1 = Math.max(...all.map((p) => p.x)) + 1;
    let y0 = Math.min(...all.map((p) => p.y)) - 1;
    let y1 = Math.max(...all.map((p) => p.y)) + 1;

    const plotWidth = width - PAD.left - PAD.right;
    const unit = Math.min(plotWidth / (x1 - x0), tall / (y1 - y0));

    const spareY = tall / unit - (y1 - y0);
    y0 -= spareY / 2;
    y1 += spareY / 2;
    const spareX = plotWidth / unit - (x1 - x0);
    x0 -= spareX / 2;
    x1 += spareX / 2;

    const step = TICK_STEPS.find((candidate) => candidate * unit >= MIN_TICK_GAP) ?? 100;
    return {
      x0, x1, y0, y1, unit, step, plotWidth,
      plotHeight: tall,
      height: tall + PAD.top + PAD.bottom,
      sx: (x: number) => PAD.left + (x - x0) * unit,
      sy: (y: number) => PAD.top + (y1 - y) * unit,
    };
  }, [points, ghost, width, tall]);

  const { sx, sy } = view;
  const bottom = PAD.top + view.plotHeight;
  const right = PAD.left + view.plotWidth;
  const path = (list: ChartPoint[]) => list.map((p) => `${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
  /** 바깥 곡선 — 조건을 보지 않은 전체 곡선. 두 곡선이 갈리지 않으면 곡선 그 자체다. */
  const edge = (outer ?? curve).map((index) => points[index]);

  const nearest = (event: MouseEvent<SVGSVGElement>): number | null => {
    if (points.length === 0) return null;
    const rect = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - rect.left;
    const py = event.clientY - rect.top;
    let best = 0;
    let bestDistance = Infinity;
    points.forEach((p, index) => {
      const distance = (sx(p.x) - px) ** 2 + (sy(p.y) - py) ** 2;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = index;
      }
    });
    return best;
  };

  const hovered = hover != null && hover < points.length ? points[hover] : null;
  const tip = hovered ? `한 방 ${signed(hovered.x)} · DPS ${signed(hovered.y)}` : '';
  const tipWidth = tip.length * 7.4 + 16;

  return (
    <div className="chart" ref={box}>
      <svg
        className="chart-svg"
        width={width}
        height={view.height}
        viewBox={`0 0 ${width} ${view.height}`}
        role="img"
        aria-label="한 방과 DPS의 프론티어"
        onMouseMove={(event) => setHover(nearest(event))}
        onMouseLeave={() => setHover(null)}
        onClick={(event) => {
          const index = nearest(event);
          if (index != null) onSelect(index);
        }}
      >
        {ticks(view.x0, view.x1, view.step).map((value) => (
          <g key={`x${value}`}>
            <line className={value === 0 ? 'ax0' : 'ax'} x1={sx(value)} x2={sx(value)} y1={PAD.top} y2={bottom} />
            <text className="tick n" x={sx(value)} y={bottom + 18} textAnchor="middle">
              {tickLabel(value, view.step)}
            </text>
          </g>
        ))}
        {ticks(view.y0, view.y1, view.step).map((value) => (
          <g key={`y${value}`}>
            <line className={value === 0 ? 'ax0' : 'ax'} x1={PAD.left} x2={right} y1={sy(value)} y2={sy(value)} />
            <text className="tick n" x={PAD.left - 8} y={sy(value) + 4} textAnchor="end">
              {tickLabel(value, view.step)}
            </text>
          </g>
        ))}
        <text className="axis" x={right} y={bottom + 38} textAnchor="end">
          한 방
        </text>
        <text className="axis" x={PAD.left} y={PAD.top - 12}>
          DPS
        </text>

        {ghost && ghost.length > 0 && <polyline className="ghost" points={path(ghost)} />}

        {/* 면은 바깥 곡선(전체 곡선) 아래에 칠한다 — 있을 수 있는 세팅이 전부 그 안에 있다. */}
        {edge.length > 1 && (
          <polygon
            className="area"
            points={`${path(edge)} ${sx(edge[edge.length - 1].x).toFixed(1)},${bottom} ${sx(edge[0].x).toFixed(1)},${bottom}`}
          />
        )}
        {outer && <polyline className="ln outer" points={path(edge)} />}
        <polyline className="ln" points={path(curve.map((index) => points[index]))} />
        {points.map((p, index) => (
          <circle
            key={index}
            className={`vx ${faint[index] ? 'faint' : ''} ${index === selected ? 'on' : ''} ${index === base ? 'base' : ''} ${index === hover ? 'hv' : ''}`}
            cx={sx(p.x)}
            cy={sy(p.y)}
            r={index === selected ? 5 : faint[index] && index !== base ? 3 : 4}
          />
        ))}

        {/* 꺾이는 점을 잇는 선과 구간마다의 쿨딜비. 두 축의 1% 길이가 같아서, 이 선의 기울기가 곧 쿨딜비다. */}
        {knees && knees.index.length > 1 && knees.index.every((index) => index < points.length) && (
          <g>
            <polyline className="hull" points={path(knees.index.map((index) => points[index]))} />
            {knees.index.map((index) => (
              <circle key={index} className="knee-ring" cx={sx(points[index].x)} cy={sy(points[index].y)} r={8} />
            ))}
            {knees.labels.map((label, k) => {
              const a = points[knees.index[k]];
              const b = points[knees.index[k + 1]];
              return (
                <text
                  key={k}
                  className="hull-t n"
                  x={Math.min((sx(a.x) + sx(b.x)) / 2 + 8, right - 44)}
                  y={Math.max((sy(a.y) + sy(b.y)) / 2 - 9, PAD.top + 12)}
                >
                  {label}
                </text>
              );
            })}
          </g>
        )}

        {hovered && (
          <g className="tip" transform={`translate(${Math.min(Math.max(sx(hovered.x) - tipWidth / 2, 2), width - tipWidth - 2)} ${Math.max(sy(hovered.y) - 34, 2)})`}>
            <rect width={tipWidth} height={22} />
            <text className="n" x={tipWidth / 2} y={15} textAnchor="middle">
              {tip}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
