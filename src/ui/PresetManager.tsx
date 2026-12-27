import { useEffect, useRef, useState } from 'react';
import type { Preset } from '../core/types';
import { Glyph } from './glyphs';

interface Props {
  presets: readonly Preset[];
  activeId: string;
  /** 기본 프리셋 가운데 지금 목록에 없는 것의 수. 0이면 불러올 것이 없다. */
  missing: number;
  onSelect: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onDuplicate: (id: string) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, delta: -1 | 1) => void;
  onNew: () => void;
  onRestore: () => void;
  onClose: () => void;
}

/**
 * 프리셋 관리 창. 목록을 정리하는 일 — 순서 · 삭제 · 기본 프리셋 불러오기 — 은 여기서만 한다.
 * 줄마다의 이름 · 복제는 머리의 단추와 같은 일이고, 열지 않은 프리셋에도 할 수 있다는 점만 다르다.
 *
 * 브라우저의 <dialog>를 쓴다: Esc로 닫히고, 열려 있는 동안 뒤 화면에 포커스가 못 간다.
 */
export function PresetManager({ presets, activeId, missing, onSelect, onRename, onDuplicate, onRemove, onMove, onNew, onRestore, onClose }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  const commitRename = () => {
    if (renaming) onRename(renaming.id, renaming.name);
    setRenaming(null);
  };

  return (
    <dialog
      ref={dialog}
      className="pm"
      aria-label="프리셋 관리"
      onClose={onClose}
      // 이름을 고치는 중의 Esc는 고치기만 그만둔다.
      onCancel={(event) => {
        if (!renaming) return;
        event.preventDefault();
        setRenaming(null);
      }}
      // 창 바깥(어두운 바탕)을 누르면 닫는다. 바탕을 누른 것은 dialog 자신이 누른 곳이 된다.
      onMouseDown={(event) => {
        if (event.target === dialog.current) dialog.current?.close();
      }}
    >
      <div className="pm-in">
        <h2>
          프리셋 관리
          <button type="button" className="x end" aria-label="닫기" onClick={() => dialog.current?.close()}>
            ×
          </button>
        </h2>
        <ul className="pm-list">
          {presets.map((item, index) => {
            const active = item.id === activeId;
            return (
              <li key={item.id} className={active ? 'on' : ''}>
                <span className="pm-move">
                  <button type="button" aria-label={`${item.name} 위로`} disabled={index === 0} onClick={() => onMove(item.id, -1)}>
                    ▲
                  </button>
                  <button type="button" aria-label={`${item.name} 아래로`} disabled={index === presets.length - 1} onClick={() => onMove(item.id, 1)}>
                    ▼
                  </button>
                </span>
                {renaming?.id === item.id ? (
                  <input
                    className="txt pm-name"
                    aria-label="프리셋 이름"
                    autoFocus
                    value={renaming.name}
                    onChange={(event) => setRenaming({ id: item.id, name: event.currentTarget.value })}
                    onBlur={commitRename}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') commitRename();
                      if (event.key === 'Escape') {
                        // 이름 고치기만 그만둔다. 창까지 닫히지 않게 막는다.
                        event.preventDefault();
                        setRenaming(null);
                      }
                    }}
                  />
                ) : (
                  <button type="button" className="pm-name" aria-current={active} onClick={() => onSelect(item.id)}>
                    {item.name}
                  </button>
                )}
                {confirming === item.id ? (
                  <>
                    <button
                      type="button"
                      className="btn sm warn"
                      onClick={() => {
                        setConfirming(null);
                        onRemove(item.id);
                      }}
                    >
                      삭제 확인
                    </button>
                    <button type="button" className="btn sm" onClick={() => setConfirming(null)}>
                      취소
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn sm ic"
                      aria-label={`${item.name} 이름 바꾸기`}
                      title="이름 바꾸기"
                      onClick={() => setRenaming({ id: item.id, name: item.name })}
                    >
                      <Glyph name="pencil" />
                    </button>
                    <button type="button" className="btn sm ic" aria-label={`${item.name} 복제`} title="복제" onClick={() => onDuplicate(item.id)}>
                      <Glyph name="copy" />
                    </button>
                    <button
                      type="button"
                      className="btn sm ic"
                      aria-label={`${item.name} 삭제`}
                      title="삭제"
                      disabled={presets.length <= 1}
                      onClick={() => setConfirming(item.id)}
                    >
                      <Glyph name="trash" />
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
        <div className="pm-foot">
          <button type="button" className="btn with-ic" onClick={onNew}>
            <Glyph name="plus" />새 프리셋
          </button>
          <button type="button" className="btn" disabled={missing === 0} onClick={onRestore}>
            기본 프리셋 불러오기{missing > 0 && <span className="n"> {missing}</span>}
          </button>
        </div>
      </div>
    </dialog>
  );
}
