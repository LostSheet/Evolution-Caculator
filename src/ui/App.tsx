import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  addPreset,
  duplicatePreset,
  loadStore,
  missingDefaults,
  movePreset,
  removePreset,
  renamePreset,
  restoreDefaults,
  saveStore,
  withBase,
  withBooks,
  type Store,
  type Theme,
} from '../core/storage';
import type { Preset, Stat, SupportBuff, SupporterId } from '../core/types';
import { LifePage } from '../life/LifePage';
import { Seg } from './controls';
import { Glyph } from './glyphs';
import { PresetManager } from './PresetManager';
import { Results } from './Results';
import { Setup } from './Setup';
import { TOOLS, useTool, useToolScroll } from './tools';

const SAVE_DELAY_MS = 300;

const THEMES: readonly { value: Theme; label: string; icon: ReactNode }[] = [
  { value: 'dark', label: '어둡게', icon: <Glyph name="moon" /> },
  { value: 'light', label: '밝게', icon: <Glyph name="sun" /> },
];

export type UpdatePreset = (change: (preset: Preset) => Preset) => void;

export function App() {
  const [store, setStore] = useState<Store>(loadStore);
  const [renaming, setRenaming] = useState<string | null>(null);
  // 프리셋 관리 창이 열려 있는가. 순서 · 삭제 · 기본 프리셋 불러오기는 그 창에서만 한다.
  const [managing, setManaging] = useState(false);
  // 지금 열린 도구. 닫힌 쪽은 가려 두기만 한다 — 떼어 내면 찾아 둔 결과와 저장 전의 변경이 사라진다.
  const tool = useTool();
  useToolScroll(tool);
  // 생활 화면은 처음 열 때 만들고, 그 뒤로는 남겨 둔다.
  const [lifeOpened, setLifeOpened] = useState(tool === 'life');
  if (tool === 'life' && !lifeOpened) setLifeOpened(true);

  useEffect(() => {
    document.title = TOOLS.find((item) => item.id === tool)?.name ?? document.title;
  }, [tool]);

  useEffect(() => {
    const timer = setTimeout(() => saveStore(store), SAVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [store]);

  useEffect(() => {
    document.documentElement.dataset.theme = store.theme;
  }, [store.theme]);

  const preset = store.presets.find((item) => item.id === store.activeId) ?? store.presets[0];

  const update: UpdatePreset = useCallback((change) => {
    setStore((prev) => ({
      ...prev,
      presets: prev.presets.map((item) => (item.id === prev.activeId ? change(item) : item)),
    }));
  }, []);

  // 유물 단계는 계정 전체가 같이 쓴다. 한 곳에서 바꾸면 모든 프리셋이 따라간다.
  const setBook = useCallback((id: string, book: number) => {
    setStore((prev) => {
      const books = { ...prev.books, [id]: book };
      return { ...prev, books, presets: prev.presets.map((item) => withBooks(item, books)) };
    });
  }, []);

  // 특성 기본값도 모든 캐릭터가 같다. 한 곳에서 바꾸면 모든 프리셋이 따라간다.
  const setBase = useCallback((key: Stat, value: number) => {
    setStore((prev) => {
      const base = { ...prev.base, [key]: value };
      return { ...prev, base, presets: prev.presets.map((item) => withBase(item, base)) };
    });
  }, []);

  // 서포터의 버프 표도 프리셋이 아니라 전체의 것이다 — 캐릭터가 바뀌어도 서포터는 같다.
  const setSupport = useCallback((id: SupporterId, buffs: SupportBuff[]) => {
    setStore((prev) => ({ ...prev, supports: { ...prev.supports, [id]: buffs } }));
  }, []);

  const select = (id: string) => {
    setRenaming(null);
    setStore((prev) => ({ ...prev, activeId: id }));
  };

  const commitRename = () => {
    const name = renaming ?? '';
    setRenaming(null);
    setStore((prev) => renamePreset(prev, prev.activeId, name));
  };

  return (
    <div className="shell">
      <div className="wrap">
        <header className="top">
          {/* 도구 이름들. 열렸든 아니든 같은 크기로 같은 자리에 선다 — 색과 밑줄만 다르다. */}
          <nav className="tool-nav" aria-label="도구">
            {TOOLS.map((item) => (
              <a key={item.id} href={item.hash} aria-current={item.id === tool ? 'page' : undefined}>
                {item.name}
              </a>
            ))}
          </nav>
          <div className="presets" hidden={tool !== 'stat'}>
            {renaming == null ? (
              <select
                className="sel preset-sel"
                aria-label="프리셋"
                value={preset.id}
                onChange={(event) => select(event.currentTarget.value)}
              >
                {store.presets.map((item) => (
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
                onBlur={commitRename}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') commitRename();
                  if (event.key === 'Escape') setRenaming(null);
                }}
              />
            )}
            {/* 지금 프리셋에 하는 일만 밖에 둔다. 지우기는 되돌릴 수 없어서 관리 창 안에만 있다. */}
            {/* 그림 단추다. 올리면 이름이 뜬다. */}
            <button
              type="button"
              className="btn ic"
              aria-label="새 프리셋"
              title="새 프리셋"
              onClick={() => {
                setRenaming(null);
                setStore(addPreset);
              }}
            >
              <Glyph name="plus" />
            </button>
            <button
              type="button"
              className="btn ic"
              aria-label="복제"
              title="복제"
              onClick={() => {
                setRenaming(null);
                setStore((prev) => duplicatePreset(prev, prev.activeId));
              }}
            >
              <Glyph name="copy" />
            </button>
            <button type="button" className="btn ic" aria-label="이름 바꾸기" title="이름 바꾸기" onClick={() => setRenaming(preset.name)}>
              <Glyph name="pencil" />
            </button>
            <button
              type="button"
              className="btn ic"
              aria-label="프리셋 관리"
              title="프리셋 관리"
              onClick={() => {
                setRenaming(null);
                setManaging(true);
              }}
            >
              <Glyph name="gear" />
            </button>
          </div>
          <div className="tools">
            <Seg
              label="화면 밝기"
              value={store.theme}
              options={THEMES}
              onChange={(theme) => setStore((prev) => ({ ...prev, theme }))}
            />
          </div>
        </header>

        {managing && (
          <PresetManager
            presets={store.presets}
            activeId={preset.id}
            missing={missingDefaults(store).length}
            onSelect={select}
            onRename={(id, name) => setStore((prev) => renamePreset(prev, id, name))}
            onDuplicate={(id) => setStore((prev) => duplicatePreset(prev, id))}
            onRemove={(id) => setStore((prev) => removePreset(prev, id))}
            onMove={(id, delta) => setStore((prev) => movePreset(prev, id, delta))}
            onNew={() => setStore(addPreset)}
            onRestore={() => setStore(restoreDefaults)}
            onClose={() => setManaging(false)}
          />
        )}

        <div className={tool === 'stat' ? 'cols' : 'cols off'}>
          <Setup preset={preset} update={update} setBook={setBook} setBase={setBase} supports={store.supports} setSupport={setSupport} />
          <Results key={preset.id} preset={preset} supports={store.supports} />
        </div>

        {lifeOpened && <LifePage active={tool === 'life'} />}
      </div>
    </div>
  );
}
