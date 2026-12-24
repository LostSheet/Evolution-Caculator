import { useEffect, useMemo, useRef, useState } from 'react';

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
        <option key={option.value} value={option.value}>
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
          onClick={() => onChange(option.value)}
        >
          {option.label}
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
