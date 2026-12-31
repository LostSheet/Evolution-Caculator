import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const show = (value: number | null): string => (value == null ? '' : String(value));

interface NumProps {
  value: number | null;
  onChange: (value: number | null) => void;
  /** 비웠을 때 null을 돌려준다. 아니면 0. */
  nullable?: boolean;
  min?: number;
  max?: number;
  integer?: boolean;
  label: string;
  className?: string;
}

/**
 * 숫자 칸. 치는 동안에는 글자를 그대로 두고, 읽을 수 있는 숫자가 될 때마다 값을 올린다.
 * 포커스가 나가면 실제 값으로 다시 맞춘다.
 */
export function NumInput({ value, onChange, nullable = false, min, max, integer = false, label, className }: NumProps) {
  const [text, setText] = useState(show(value));
  const focused = useRef(false);

  useEffect(() => {
    if (!focused.current) setText(show(value));
  }, [value]);

  const settle = (raw: number): number => {
    let next = integer ? Math.round(raw) : raw;
    if (min != null) next = Math.max(min, next);
    if (max != null) next = Math.min(max, next);
    return next;
  };

  return (
    <input
      className={`num n ${className ?? ''}`}
      type="text"
      inputMode="decimal"
      aria-label={label}
      value={text}
      onFocus={(event) => {
        focused.current = true;
        event.currentTarget.select();
      }}
      onBlur={() => {
        focused.current = false;
        setText(show(value));
      }}
      onChange={(event) => {
        const next = event.currentTarget.value;
        setText(next);
        const trimmed = next.trim();
        if (trimmed === '') {
          onChange(nullable ? null : settle(0));
          return;
        }
        const parsed = Number(trimmed);
        if (Number.isFinite(parsed)) onChange(settle(parsed));
      }}
    />
  );
}

interface Option<T extends string> {
  value: T;
  label: string;
  /** 글자 대신 보일 그림. 있으면 label은 이름표(aria-label · title)로만 쓴다. */
  icon?: ReactNode;
  /** 드롭다운을 펼쳤을 때 흐리게 — 고를 수는 있지만 계산에 안 들어가는 것. */
  dim?: boolean;
}

export function Select<T extends string>({
  value,
  options,
  onChange,
  label,
  className,
}: {
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <select
      className={`sel ${className ?? ''}`}
      aria-label={label}
      value={value}
      onChange={(event) => onChange(event.currentTarget.value as T)}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value} className={option.dim ? 'dim' : undefined}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

/** 0부터 max까지의 정수를 고르는 작은 칸. */
export function LevelSelect({
  value,
  max,
  onChange,
  label,
}: {
  value: number;
  max: number;
  onChange: (value: number) => void;
  label: string;
}) {
  const options = useMemo(() => Array.from({ length: max + 1 }, (_, index) => index), [max]);
  return (
    <select
      className="sel lvl n"
      aria-label={label}
      value={value}
      onChange={(event) => onChange(Number(event.currentTarget.value))}
    >
      {options.map((level) => (
        <option key={level} value={level}>
          {level}
        </option>
      ))}
    </select>
  );
}

export function Seg<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
  label: string;
}) {
  return (
    <span className="seg" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={option.value === value ? 'on' : ''}
          aria-pressed={option.value === value}
          aria-label={option.icon ? option.label : undefined}
          title={option.icon ? option.label : undefined}
          onClick={() => onChange(option.value)}
        >
          {option.icon ?? option.label}
        </button>
      ))}
    </span>
  );
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (on: boolean) => void; label: string }) {
  return (
    <button type="button" className="sw" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}>
      <span className="track">
        <span className="knob" />
      </span>
    </button>
  );
}

/** 네모 체크. 라벨이 단추 안에 같이 든다. */
export function Check({ on, onChange, label, disabled = false }: { on: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" className="chk" role="checkbox" aria-checked={on} disabled={disabled} onClick={() => onChange(!on)}>
      <span className="box" />
      {label}
    </button>
  );
}

/** 설명 말풍선의 폭. 화면 끝에 닿으면 이만큼 안쪽으로 당긴다. */
const HINT_WIDTH = 320;

/**
 * 뜻을 물어볼 수 있는 라벨. 밑줄 친 라벨과 `?`를 누르면 바로 아래에 설명이 뜬다.
 *
 * 설명은 늘 깔아 두지 않는다 — 물었을 때만 보인다. 바깥을 누르거나 Esc를 누르거나, 화면이 움직이거나(스크롤 · 크기 변경) 다른 도구로 옮기면 닫힌다.
 * 말풍선은 body에 붙인다: 표 머리처럼 잘리거나 다른 것 밑에 깔리는 자리에서도 온전히 보인다.
 */
export function Hint({
  label,
  name,
  width = HINT_WIDTH,
  children,
}: {
  label?: string;
  /** 라벨 없이 `?`만 둘 때의 이름표. */
  name?: string;
  width?: number;
  children: ReactNode;
}) {
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!at) return;
    const close = () => setAt(null);
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (button.current?.contains(target) || box.current?.contains(target)) return;
      close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('pointerdown', onPointer);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', close);
    // 도구를 옮기면 라벨은 가려지는데 말풍선은 body에 있어 혼자 남는다.
    window.addEventListener('hashchange', close);
    // 안쪽에서 따로 스크롤하는 칸(목록)도 잡으려고 캡처로 듣는다.
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', close);
      window.removeEventListener('hashchange', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [at]);

  const toggle = () => {
    const rect = button.current?.getBoundingClientRect();
    if (at || !rect) {
      setAt(null);
      return;
    }
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    setAt({ left, top: rect.bottom + 6 });
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        className={`hint-b ${label ? '' : 'bare'}`}
        aria-label={name}
        aria-expanded={at != null}
        aria-controls={at ? id : undefined}
        onClick={toggle}
      >
        {label}
        <span className="q" aria-hidden="true">
          ?
        </span>
      </button>
      {at &&
        createPortal(
          <div ref={box} id={id} role="note" className="hint-p" style={{ left: at.left, top: at.top, width }}>
            {children}
          </div>,
          document.body,
        )}
    </>
  );
}
