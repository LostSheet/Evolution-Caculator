<script>
  import { formatNumber, percentDelta } from "../core/util.js";
  import { createParetoFront } from "../core/search.js";
  import { calculateMetrics } from "../core/metrics.js";
  import { sweepCeiling, ceilingLabel } from "../core/ceiling.js";
  import { chartAxis } from "../core/axes.js";
  import { cooldownRange, cooldownColor } from "../ramp.js";
  import { app, currentSignature, resultPool, focusResult, anchorState } from "../store.svelte.js";

  // 눈금 글자가 들어갈 만큼만. 예전에는 왼쪽을 78이나 비워 두었다.
  const PAD = { top: 40, right: 24, bottom: 50, left: 58 };

  /**
   * 그림 칸의 가로 : 세로는 고정이다.
   *
   * 예전에는 높이를 430에 못 박고 가로는 화면 폭을 따랐다. 그러면 같은 곡선이
   * 넓은 모니터에서는 납작하게(4 : 1 넘게), 좁은 창에서는 가파르게 보인다 —
   * 기울기가 곧 "DPS를 얼마 얻고 한 방을 얼마 내주나"인데, 그게 창 크기에 따라
   * 달라 보이면 그림을 믿을 수가 없다. 폭이 바뀌면 크기만 바뀌고 모양은 그대로다.
   */
  const PLOT_RATIO = 2.5;

  let width = $state(900);
  let hovered = $state(null);

  const xAxis = $derived(chartAxis(app.chartX, "dpsIndex"));
  const yAxis = $derived(chartAxis(app.chartY, "damageIndex"));

  // 내 세팅 — 표의 0번 행과 같은 기준이다. 같은 함수로 세워야 두 화면의
  // 퍼센트가 어긋나지 않는다.
  const anchor = $derived(calculateMetrics(anchorState()));

  // 지수 축은 내 세팅 대비 %로 그린다. 기준이 없으면(불러오기 전) 원값으로.
  const baseOf = axis => {
    if (!axis.relative) return null;
    const value = anchor?.[axis.key];
    return Number.isFinite(value) && value > 0 ? value : null;
  };
  const xBase = $derived(baseOf(xAxis));
  const yBase = $derived(baseOf(yAxis));
  const xOf = point => (xBase ? percentDelta(point[xAxis.key], xBase) : point[xAxis.key]);
  const yOf = point => (yBase ? percentDelta(point[yAxis.key], yBase) : point[yAxis.key]);

  // 축을 바꿀 때마다 다시 탐색할 수는 없으니, 탐색이 남긴 점들 위에서 그 축의
  // 프론트를 다시 그린다. 탐색이 무엇을 남길지는 정해진 축이 정했으므로,
  // 낯선 축 조합에서는 곡선이 성길 수 있다.
  const pool = $derived(resultPool());

  const front = $derived.by(() => {
    if (pool.length === 0) return [];
    const build = createParetoFront(xAxis.key, yAxis.key);
    pool.forEach(entry => build.offer(entry));
    return build.items;
  });
  const signature = $derived(currentSignature());

  const home = $derived.by(() => {
    const x = xOf(anchor), y = yOf(anchor);
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
  });

  const plotW = $derived(Math.max(10, width - PAD.left - PAD.right));
  const plotH = $derived(plotW / PLOT_RATIO);
  const height = $derived(Math.round(plotH + PAD.top + PAD.bottom));

  // 예전에는 이웃 두 점의 기울기가 급한 곳에 고리를 둘렀는데, 그 기울기는
  // 점 사이 간격에 좌우돼서 촘촘한 자리마다 고리가 붙었다. 지금은 한계 스윕이
  // 정한 '가장 넓은 구간'을 가진 점 하나만 표시한다. 추천 카드가 고르는 것과
  // 같은 점이라, 두 화면이 다른 곳을 가리키는 일이 없다.
  // 한계 스윕은 '한 방 딜 × DPS' 곡선의 개념이다. 다른 축에서는 안 그린다.
  const onDefaultAxes = $derived(xAxis.key === "dpsIndex" && yAxis.key === "damageIndex");
  const sweep = $derived(onDefaultAxes ? sweepCeiling(front) : { segments: [], byId: new Map(), championId: null });

  const headline = $derived.by(() => {
    if (!sweep.championId) return null;
    const point = front.find(p => p.id === sweep.championId);
    if (!point) return null;
    return { point, label: ceilingLabel(sweep, point.id) };
  });

  /**
   * 데이터 끝에서 그림 칸 끝까지 비워 둘 자리 — 퍼센트가 아니라 픽셀이다.
   *
   * 비율로 비우면 곡선 폭이 좁을 때 여백도 같이 좁아져서, 맨 위 점에 붙는
   * '한계' 말풍선이 그림 칸을 뚫고 올라가 세로축 제목과 겹쳤다. 말풍선은
   * 글자라 늘 같은 높이가 필요하다.
   */
  const ROOM = { left: 18, right: 18, bottom: 16 };
  const roomTop = $derived(headline ? 64 : 18);

  function fit(min, max, lowPx, highPx, lengthPx) {
    const span = max - min || Math.abs(max) * 0.02 || 1;
    const usable = lengthPx - lowPx - highPx;
    // 그림이 너무 작으면 픽셀 여백을 못 댄다 — 비율로 물러선다.
    if (!(usable > lengthPx * 0.3)) return { lo: min - span * 0.08, hi: max + span * 0.14 };
    const perPx = span / usable;
    const mid = (min + max) / 2;
    // 점이 하나뿐이면(폭 0) 가운데에 둔다.
    const lo = max > min ? min : mid - span / 2;
    const hi = max > min ? max : mid + span / 2;
    return { lo: lo - lowPx * perPx, hi: hi + highPx * perPx };
  }

  /**
   * 범위는 곡선과 내 세팅으로만 잡는다.
   *
   * 예전에는 순위권 점까지 다 넣었다. 대난투·쿨감 순위에서 온 몇 개가 곡선과
   * 동떨어진 왼쪽 아래에 앉아 있으면 가로축이 그리로 끌려가고, 정작 곡선은
   * 오른쪽 절반에 몰렸다. 순위권은 곡선 둘레를 보라고 두는 것이지 범위를
   * 정하라고 두는 것이 아니다 — 범위 밖에 떨어진 것은 안 그리고 개수만 적는다.
   */
  const bounds = $derived.by(() => {
    const xs = front.map(xOf), ys = front.map(yOf);
    if (home) { xs.push(home.x); ys.push(home.y); }
    if (xs.length === 0) return { minX: 0, maxX: 1, minY: 0, maxY: 1 };
    const fx = fit(Math.min(...xs), Math.max(...xs), ROOM.left, ROOM.right, plotW);
    const fy = fit(Math.min(...ys), Math.max(...ys), ROOM.bottom, roomTop, plotH);
    return { minX: fx.lo, maxX: fx.hi, minY: fy.lo, maxY: fy.hi };
  });

  const inside = point => {
    const x = xOf(point), y = yOf(point);
    return x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY;
  };
  const cloudAll = $derived(pool.filter(entry => !front.some(f => f.id === entry.id)));
  const cloud = $derived(cloudAll.filter(inside));
  const cloudHidden = $derived(cloudAll.length - cloud.length);

  const sx = v => PAD.left + ((v - bounds.minX) / (bounds.maxX - bounds.minX)) * plotW;
  const sy = v => PAD.top + plotH - ((v - bounds.minY) / (bounds.maxY - bounds.minY)) * plotH;

  const cdrRange = $derived(cooldownRange(front));
  const cdrColor = value => cooldownColor(value, cdrRange);

  const linePath = $derived(
    front.length === 0
      ? ""
      : front.map((p, i) => `${i === 0 ? "M" : "L"}${sx(xOf(p)).toFixed(1)},${sy(yOf(p)).toFixed(1)}`).join(" "),
  );

  /**
   * 눈금은 떨어지는 값에만 선다.
   *
   * 예전에는 범위를 다섯 등분해서 3,141 · 3,565 · 3,989 같은 값이 섰다. 읽을 수
   * 없는 숫자다. 1 · 2 · 2.5 · 5의 10배수 간격 중에서 골라 −10% · −5% · 0% 처럼
   * 떨어지게 한다.
   */
  function niceTicks(min, max, target) {
    const span = max - min;
    if (!(span > 0)) return { values: [min], step: 1 };
    const raw = span / target;
    const mag = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => s >= raw) ?? 10 * mag;
    const values = [];
    for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9; v += step) {
      values.push(Math.round(v / step) * step);
    }
    return { values, step };
  }
  const decimalsFor = step => (step >= 1 ? 0 : step >= 0.1 ? 1 : 2);
  const signed = (value, digits) => {
    const text = Math.abs(value) < 1e-9 ? "0" : value.toFixed(digits);
    return `${value > 1e-9 ? "+" : ""}${text}%`;
  };

  const xTicks = $derived(niceTicks(bounds.minX, bounds.maxX, Math.max(4, Math.round(plotW / 150))));
  const yTicks = $derived(niceTicks(bounds.minY, bounds.maxY, 5));
  const xTick = value => (xBase ? signed(value, decimalsFor(xTicks.step)) : xAxis.tick(value));
  const yTick = value => (yBase ? signed(value, decimalsFor(yTicks.step)) : yAxis.tick(value));

  // 점 하나를 말로 읽을 때. 퍼센트 축이면 소수 둘째까지 — 표와 같은 자릿수다.
  const readX = point => (xBase ? signed(xOf(point), 2) : formatNumber(xOf(point)));
  const readY = point => (yBase ? signed(yOf(point), 2) : formatNumber(yOf(point)));

  const active = $derived(hovered ?? front.find(p => p.id === app.selectedId) ?? null);

  // 글자가 그림 칸 밖으로 새지 않게 가운데 자리를 조인다. 선은 점에 그대로 둔다.
  const clampX = (x, half) => Math.min(width - PAD.right - half, Math.max(PAD.left + half, x));

  // 고르기만 한다. 고른 점은 아래 막대에 임시 열로 서고, 담기는 표의 체크가 한다.
  function choose(point) {
    focusResult(point);
  }
</script>

<div class="chart-body">
  {#if front.length === 0}
    <p class="chart-empty">탐색을 실행하면 곡선이 여기에 그려집니다.</p>
  {:else}
    <div class="chart-frame" bind:clientWidth={width}>
      <svg viewBox="0 0 {width} {height}" width={width} height={height} role="img"
           aria-label="{yAxis.label}과 {xAxis.label}의 균형 곡선. 점 색은 쿨타임 감소를 나타냅니다.">
        {#each yTicks.values as value}
          <line class="chart-grid" class:zero={yBase && Math.abs(value) < 1e-9}
                x1={PAD.left} x2={width - PAD.right} y1={sy(value)} y2={sy(value)} />
          <text class="chart-tick" x={PAD.left - 10} y={sy(value)} text-anchor="end" dominant-baseline="middle">
            {yTick(value)}
          </text>
        {/each}

        {#each xTicks.values as value}
          {#if xBase && Math.abs(value) < 1e-9}
            <line class="chart-grid zero" x1={sx(value)} x2={sx(value)} y1={PAD.top} y2={PAD.top + plotH} />
          {/if}
          <text class="chart-tick" x={sx(value)} y={PAD.top + plotH + 20} text-anchor="middle">
            {xTick(value)}
          </text>
        {/each}

        <line class="chart-axis" x1={PAD.left} x2={PAD.left} y1={PAD.top} y2={PAD.top + plotH} />
        <line class="chart-axis" x1={PAD.left} x2={width - PAD.right} y1={PAD.top + plotH} y2={PAD.top + plotH} />

        <text class="chart-axis-title" x={PAD.left} y={PAD.top - 18}>
          {yBase ? `${yAxis.label} · 내 세팅 대비 ↑` : `${yAxis.label} ↑`}
        </text>
        <text class="chart-axis-title" x={width - PAD.right} y={PAD.top + plotH + 42} text-anchor="end">
          {xBase ? `${xAxis.label} · 내 세팅 대비 →` : `${xAxis.label} →`}
        </text>

        {#each cloud as point (point.id)}
          <circle class="chart-cloud" cx={sx(xOf(point))} cy={sy(yOf(point))} r="2.5" />
        {/each}

        <path class="chart-line" d={linePath} />

        <!-- 내 세팅. 퍼센트 축이면 두 0선이 만나는 자리다. -->
        {#if home}
          {@const hx = sx(home.x)}
          {@const hy = sy(home.y)}
          {@const flip = hx > width - PAD.right - 70}
          <g class="chart-home" aria-hidden="true">
            <rect x={hx - 5} y={hy - 5} width="10" height="10" transform="rotate(45 {hx} {hy})" />
            <text x={flip ? hx - 10 : hx + 10} y={hy + 4} text-anchor={flip ? "end" : "start"}>내 세팅</text>
          </g>
        {/if}

        {#if headline}
          {@const hx = sx(xOf(headline.point))}
          {@const hy = sy(yOf(headline.point))}
          {@const tx = clampX(hx, 62)}
          <line class="chart-callout-line" x1={hx} y1={hy - 14} x2={hx} y2={hy - 34} />
          <text class="chart-callout" x={tx} y={hy - 51} text-anchor="middle">
            한계 {headline.label}
          </text>
          <text class="chart-callout-sub" x={tx} y={hy - 39} text-anchor="middle">
            구간이 가장 넓습니다
          </text>
        {/if}

        {#each front as point (point.id)}
          {@const isCurrent = point.signature === signature}
          <g class="chart-point" class:selected={point.id === app.selectedId} class:current={isCurrent}
             role="button" tabindex="0"
             aria-label="{yAxis.label} {readY(point)}, {xAxis.label} {readX(point)}, 쿨감 {formatNumber(point.cooldownReduction)}퍼센트"
             onmouseenter={() => (hovered = point)}
             onmouseleave={() => (hovered = null)}
             onfocus={() => (hovered = point)}
             onblur={() => (hovered = null)}
             onclick={() => choose(point)}
             onkeydown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(point); } }}>
            {#if point.id === sweep.championId}
              <circle class="chart-knee-ring" cx={sx(xOf(point))} cy={sy(yOf(point))} r="11" />
            {/if}
            <circle class="chart-dot"
                    cx={sx(xOf(point))} cy={sy(yOf(point))}
                    r={point.id === app.selectedId ? 8 : point.id === sweep.championId ? 6.5 : 5.5}
                    style:--ramp={cdrColor(point.cooldownReduction)} />
            <circle class="chart-hit" cx={sx(xOf(point))} cy={sy(yOf(point))} r="16" />
          </g>
        {/each}

        {#if active}
          {@const ax = sx(xOf(active))}
          {@const ay = sy(yOf(active))}
          <line class="chart-cross" x1={ax} x2={ax} y1={ay} y2={PAD.top + plotH} />
          <line class="chart-cross" y1={ay} y2={ay} x1={PAD.left} x2={ax} />
          <!-- 눈금 사이에 걸린 값을 눈으로 어림하지 않게, 축 위에 그대로 적는다. -->
          <text class="chart-cross-label" x={clampX(ax, 28)} y={PAD.top + plotH - 6} text-anchor="middle">{readX(active)}</text>
          <text class="chart-cross-label" x={PAD.left + 6} y={ay - 6}>{readY(active)}</text>
        {/if}
      </svg>
    </div>
  {/if}
</div>

{#if front.length > 0}
  <div class="chart-foot">
    <span class="ramp" aria-hidden="true"></span>
    <small>쿨감 {formatNumber(cdrRange.min)}% → {formatNumber(cdrRange.max)}%</small>
    {#if sweep.championId}
      <span class="ramp-knee" aria-hidden="true"></span>
      <small>가장 넓은 한계 구간</small>
    {/if}
    {#if home}
      <span class="ramp-home" aria-hidden="true"></span>
      <small>내 세팅</small>
    {/if}
    <span class="ramp-cloud" aria-hidden="true"></span>
    <small>{cloudHidden > 0 ? `순위권 ${cloud.length} · 범위 밖 ${cloudHidden}` : `순위권 ${cloud.length}`}</small>
    <!-- '적용됩니다'라고 적혀 있었다 — 지금은 아무것도 안 얹는다. 고르기다. -->
    <small style="margin-left:auto">점 클릭 = 고르기</small>
  </div>
{/if}
