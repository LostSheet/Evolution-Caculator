import { COEF_UNIT } from '../core/constants';

const MINUS = '\u2212';

/** 기준 대비 증감. "+1.2%" · "−1.2%" · "0.0%" */
export function signed(value: number, digits = 1): string {
  const rounded = Number(value.toFixed(digits));
  if (!Number.isFinite(rounded) || rounded === 0) return `${(0).toFixed(digits)}%`;
  return `${rounded > 0 ? '+' : MINUS}${Math.abs(rounded).toFixed(digits)}%`;
}

/** 그냥 퍼센트. 음수에도 진짜 빼기 기호를 쓴다. */
export function percent(value: number, digits = 1): string {
  const rounded = Number(value.toFixed(digits));
  const body = `${Math.abs(rounded).toFixed(digits)}%`;
  return rounded < 0 ? `${MINUS}${body}` : body;
}

export function comma(value: number): string {
  return Math.round(value).toLocaleString('ko-KR');
}

/** 꼭 필요한 자리까지만 — 65.71 · 20 · −60. */
export function plain(value: number, digits = 2): string {
  const rounded = Number(value.toFixed(digits));
  return `${rounded < 0 ? MINUS : ''}${Math.abs(rounded).toLocaleString('ko-KR', { maximumFractionDigits: digits })}`;
}

/** 계수 — 아무것도 없을 때를 1,000으로 본 한 방 · DPS. */
export const coef = (value: number): string => comma(value * COEF_UNIT);

/** 이득 · 손해 · 0을 가르는 클래스 이름. */
export function tone(value: number, digits = 1): 'pos' | 'neg' | 'zero' {
  const rounded = Number(value.toFixed(digits));
  return rounded > 0 ? 'pos' : rounded < 0 ? 'neg' : 'zero';
}

/** 기준 대비 % — (값 / 기준 − 1) × 100. */
export function relative(value: number, base: number): number {
  return base > 0 ? (value / base - 1) * 100 : 0;
}

/** 쿨딜비를 `1 : 2.1` 꼴로 — DPS 1에 한 방 2.1. 주고받는 것이 없으면 줄표. */
export function tradeText(ratio: number | null): string {
  if (ratio == null) return '—';
  return ratio > 99 ? '1 : 99+' : `1 : ${ratio.toFixed(1)}`;
}
