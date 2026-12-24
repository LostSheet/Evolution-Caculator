/** 쿨딜비와 꺾이는 점은 한 방과 DPS만 본다. */
export interface Pair {
  hit: number;
  dps: number;
}

/** 이웃한 두 구간의 쿨딜비가 이 비율 안쪽으로만 다르면 꺾인 것으로 치지 않는다. */
export const KNEE_MERGE = 0.1;

/**
 * 쿨딜비 — 두 점 사이에서 DPS 1%가 한 방 몇 %와 맞바뀌는가.
 *
 * 한 방이 높은 점에서 DPS가 높은 점으로 갈 때의 "한 방이 줄어든 % ÷ DPS가 늘어난 %"다. 어느 쪽을 먼저 넘기든
 * 값은 같다. 가정이 들어가지 않는 값이고, 뜻은 이렇다: 쿨이 줄어 늘어난 시전 기회 가운데
 * `비 ÷ (비 + 1)`만큼을 실제로 써야 본전이다(1 : 2면 2/3).
 *
 * 주고받는 것이 없으면(한쪽이 한 방도 DPS도 높거나, DPS가 같으면) null.
 */
export function tradeRatio(a: Pair, b: Pair): number | null {
  const [from, to] = a.hit >= b.hit ? [a, b] : [b, a];
  const lost = 1 - to.hit / from.hit;
  const gained = to.dps / from.dps - 1;
  if (!(lost > 0) || !(gained > 1e-9)) return null;
  return lost / gained;
}

/**
 * 기준에서 본 쿨딜비 — 목록에 보이는 두 값(기준 대비 한 방 %와 DPS %)을 그대로 나눈 것이다.
 *
 * 기준보다 DPS 쪽에 있는 점이면 "DPS 1%를 얻는 데 한 방 몇 %", 한 방 쪽에 있는 점이면 "DPS 1%를 내주고 한 방 몇 %"다.
 * 눈에 보이는 숫자와 맞아야 하므로 %의 분모는 늘 기준이다 — 기준이 한 방이 높은 쪽일 때만 tradeRatio와 같다.
 * 주고받는 것이 없으면 null.
 */
export function tradeFrom(base: Pair, point: Pair): number | null {
  const hit = point.hit / base.hit - 1;
  const dps = point.dps / base.dps - 1;
  if (hit * dps >= 0 || Math.abs(dps) < 1e-9) return null;
  return Math.abs(hit / dps);
}

/**
 * 꺾이는 점 — 쿨딜비가 눈에 띄게 달라지는 점의 번호들. 양 끝 점은 늘 든다.
 *
 * 줄마다 재면 쿨딜비가 어디서나 널뛴다(이웃한 줄끼리 펫과 각인이 번갈아 바뀐다). 그래서 프론티어를 바깥에서
 * 감싸는 선을 긋고 그 꼭짓점만 본다. 한 방과 DPS를 비율로 견주려고 로그로 잰다. 꼭짓점 사이의 점은 양 끝을
 * 잇는 선보다 안쪽이라, 그 구간에서는 중간에 멈추면 구간의 쿨딜비보다 나쁜 조건이 된다.
 * 이웃한 구간의 쿨딜비가 KNEE_MERGE 안쪽으로만 다르면 한 구간으로 합친다.
 *
 * `points`는 한 방 내림차순(프론티어의 순서)이어야 한다.
 */
export function kneePoints(points: readonly Pair[]): number[] {
  const xs = points.map((p) => Math.log(p.hit));
  const ys = points.map((p) => Math.log(p.dps));
  const hull: number[] = [];
  for (let i = 0; i < points.length; i += 1) {
    while (hull.length >= 2) {
      const a = hull[hull.length - 2];
      const b = hull[hull.length - 1];
      const span = xs[i] - xs[a];
      if (span === 0) break;
      // b가 a와 i를 잇는 선 위에 있지 않으면(선과 같거나 아래면) 꼭짓점이 아니다.
      const chord = ys[a] + ((ys[i] - ys[a]) * (xs[b] - xs[a])) / span;
      if (ys[b] <= chord + 1e-12) hull.pop();
      else break;
    }
    hull.push(i);
  }

  let merged = true;
  while (merged && hull.length > 2) {
    merged = false;
    for (let k = 1; k < hull.length - 1; k += 1) {
      const before = tradeRatio(points[hull[k - 1]], points[hull[k]]);
      const after = tradeRatio(points[hull[k]], points[hull[k + 1]]);
      if (before != null && after != null && Math.abs(after / before - 1) < KNEE_MERGE) {
        hull.splice(k, 1);
        merged = true;
        break;
      }
    }
  }
  return hull;
}
