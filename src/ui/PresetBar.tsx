// 프리셋 줄 — 특성·각인 화면 본문의 맨 위(SPEC.md 4.2). 이 도구의 것이라 머리에 두지 않는다.
import { useState } from 'react';
import type { Preset } from '../core/types';
import { Glyph } from './glyphs';

export function PresetBar({
  presets,
  active,
  onSelect,
  onNew,
  onDuplicate,
  onRename,
  onManage,
}: {
  presets: readonly Preset[];
  active: Preset;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDuplicate: () => void;
  onRename: (name: string) => void;
  onManage: () => void;
}) {
  /** 고치는 중인 이름. null이면 고르는 칸이 보인다. */
  const [renaming, setRenaming] = useState<string | null>(null);

  const commit = () => {
    if (renaming == null) return;
    setRenaming(null);
    onRename(renaming);
  };
  /** 다른 일을 하면 고치던 이름은 그만둔다. */
  const then = (act: () => void) => () => {
    setRenaming(null);
    act();
  };

  return (
    <div className="sec presets">
      <span className="lbl">프리셋</span>
      {renaming == null ? (
        <select
          className="sel preset-sel"
          aria-label="프리셋"
          value={active.id}
          onChange={(event) => onSelect(event.currentTarget.value)}
        >
          {presets.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      ) : (
        <input
          className="txt preset-sel"
          aria-label="프리셋 이름"
          autoFocus
          value={renaming}
          onChange={(event) => setRenaming(event.currentTarget.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commit();
            if (event.key === 'Escape') setRenaming(null);
          }}
        />
      )}
      {/* 지금 프리셋에 하는 일만 밖에 둔다. 지우기는 되돌릴 수 없어서 관리 창 안에만 있다. */}
      {/* 그림 단추다. 올리면 이름이 뜬다. */}
      <button type="button" className="btn ic" aria-label="새 프리셋" title="새 프리셋" onClick={then(onNew)}>
        <Glyph name="plus" />
      </button>
      <button type="button" className="btn ic" aria-label="복제" title="복제" onClick={then(onDuplicate)}>
        <Glyph name="copy" />
      </button>
      <button type="button" className="btn ic" aria-label="이름 바꾸기" title="이름 바꾸기" onClick={() => setRenaming(active.name)}>
        <Glyph name="pencil" />
      </button>
      <button type="button" className="btn ic" aria-label="프리셋 관리" title="프리셋 관리" onClick={then(onManage)}>
        <Glyph name="gear" />
      </button>
    </div>
  );
}
