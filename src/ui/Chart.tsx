import { useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { signed } from './format';

export interface ChartPoint {
  /** 한 방, 기준 대비 %. */
  x: number;
  /** DPS, 기준 대비 %. */
  y: number;
}

interface Props {
  points: ChartPoint[];
  selected: number;
  current: ChartPoint | null;
  ghost: ChartPoint[] | null;
  onSelect: (index: number) => void;
}

const PAD = { left: 52, right: 18, top: 28, bottom: 46 };
const MAX_PLOT_HEIGHT = 360;
const MIN_PLOT_HEIGHT = 220;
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
 * 그림 칸이 남으면 범위를 넓혀 채울 뿐 단위는 따로 늘이지 않는다.
 */
export function Chart({ points, selected, current, ghost, onSelect }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(560);
  const [hover, setHover] = useState<number | null>(null);

  useLayoutEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(300, Math.floor(entry.contentRect.width))));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const view = useMemo(() => {
    const all = [...points, ...(current ? [current] : []), ...(ghost ?? [])];
    let x0 = Math.min(...all.map((p) => p.x)) - 1;
    let x1 = Math.max(...all.map((p) => p.x)) + 1;
    let y0 = Math.min(...all.map((p) => p.y)) - 1;
    let y1 = Math.max(...all.map((p) => p.y)) + 1;

    const plotWidth = width - PAD.left - PAD.right;
    const unit = Math.min(plotWidth / (x1 - x0), MAX_PLOT_HEIGHT / (y1 - y0));

    let plotHeight = (y1 - y0) * unit;
    if (plotHeight < MIN_PLOT_HEIGHT) {
      const extra = (MIN_PLOT_HEIGHT / unit - (y1 - y0)) / 2;
      y0 -= extra;
      y1 += extra;
      plotHeight = MIN_PLOT_HEIGHT;
    }
    const spare = plotWidth / unit - (x1 - x0);
    if (spare > 0) {
      x0 -= spare / 2;
      x1 += spare / 2;
    }

    const step = TICK_STEPS.find((candidate) => candidate * unit >= MIN_TICK_GAP) ?? 100;
    return {
      x0, x1, y0, y1, unit, step, plotWidth, plotHeight,
      height: plotHeight + PAD.top + PAD.bottom,
      sx: (x: number) => PAD.left + (x - x0) * unit,
      sy: (y: number) => PAD.top + (y1 - y) * unit,
    };
  }, [points, current, ghost, width]);

  const { sx, sy } = view;
  const bottom = PAD.top + view.plotHeight;
  const right = PAD.left + view.plotWidth;
  const path = (list: ChartPoint[]) => list.map((p) => `${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');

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

        {points.length > 1 && (
          <polygon
            className="area"
            points={`${path(points)} ${sx(points[points.length - 1].x).toFixed(1)},${bottom} ${sx(points[0].x).toFixed(1)},${bottom}`}
          />
        )}
        <polyline className="ln" points={path(points)} />
        {points.map((p, index) => (
          <circle
            key={index}
            className={`vx ${index === selected ? 'on' : ''} ${index === hover ? 'hv' : ''}`}
            cx={sx(p.x)}
            cy={sy(p.y)}
            r={index === selected ? 5 : 4}
          />
        ))}

        {current && (
          <g className="me">
            <rect
              x={sx(current.x) - 5}
              y={sy(current.y) - 5}
              width={10}
              height={10}
              transform={`rotate(45 ${sx(current.x)} ${sy(current.y)})`}
            />
            <text x={sx(current.x) + 10} y={sy(current.y) + 4}>
              내 세팅
            </text>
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
