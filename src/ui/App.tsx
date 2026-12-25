import { useCallback, useEffect, useState } from 'react';
import { clonePreset, defaultPreset, loadStore, saveStore, uniqueName, withBase, withBooks, type Store, type Theme } from '../core/storage';
import type { Preset, Stat, SupportBuff, SupporterId } from '../core/types';
import { Seg } from './controls';
import { Results } from './Results';
import { Setup } from './Setup';

const SAVE_DELAY_MS = 300;

const THEMES: readonly { value: Theme; label: string }[] = [
  { value: 'dark', label: '어둡게' },
  { value: 'light', label: '밝게' },
];

export type UpdatePreset = (change: (preset: Preset) => Preset) => void;

export function App() {
  const [store, setStore] = useState<Store>(loadStore);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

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
    setConfirmDelete(false);
    setRenaming(null);
    setStore((prev) => ({ ...prev, activeId: id }));
  };

  const add = (make: (prev: Store) => Preset) => {
    setConfirmDelete(false);
    setRenaming(null);
    setStore((prev) => {
      const next = withBase(withBooks(make(prev), prev.books), prev.base);
      return { ...prev, presets: [...prev.presets, next], activeId: next.id };
    });
  };

  const commitRename = () => {
    const name = (renaming ?? '').trim();
    setRenaming(null);
    if (name) update((item) => ({ ...item, name }));
  };

  const remove = () => {
    setConfirmDelete(false);
    setStore((prev) => {
      if (prev.presets.length <= 1) return prev;
      const index = prev.presets.findIndex((item) => item.id === prev.activeId);
      const presets = prev.presets.filter((item) => item.id !== prev.activeId);
      return { ...prev, presets, activeId: presets[Math.max(0, index - 1)].id };
    });
  };

  return (
    <div className="shell">
      <div className="wrap">
        <header className="top">
          <h1>특성·각인 계산기</h1>
          <div className="presets">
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
            {confirmDelete ? (
              <>
                <button type="button" className="btn warn" onClick={remove}>
                  삭제 확인
                </button>
                <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>
                  취소
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  className="btn"
                  onClick={() => add((prev) => defaultPreset(uniqueName('새 프리셋', prev.presets)))}
                >
                  새로
                </button>
                <button
                  type="button"
                  className="btn"
                  onClick={() => add((prev) => clonePreset(preset, uniqueName(`${preset.name} 사본`, prev.presets)))}
                >
                  복제
                </button>
                <button type="button" className="btn" onClick={() => setRenaming(preset.name)}>
                  이름
                </button>
                <button
                  type="button"
                  className="btn"
                  disabled={store.presets.length <= 1}
                  onClick={() => setConfirmDelete(true)}
                >
                  삭제
                </button>
              </>
            )}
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

        <div className="cols">
          <Setup preset={preset} update={update} setBook={setBook} setBase={setBase} supports={store.supports} setSupport={setSupport} />
          <Results key={preset.id} preset={preset} supports={store.supports} />
        </div>
      </div>
    </div>
  );
}
