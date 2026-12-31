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
import { ApiKeyMenu } from './ApiKeyMenu';
import { Seg } from './controls';
import { Glyph } from './glyphs';
import { PresetBar } from './PresetBar';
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

  const select = (id: string) => setStore((prev) => ({ ...prev, activeId: id }));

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
          {/* 오른쪽에는 앱 전체의 설정만 둔다. 도구의 것(프리셋)은 그 도구의 본문에 있다. */}
          <ApiKeyMenu />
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
          <Setup preset={preset} update={update} setBook={setBook} setBase={setBase} supports={store.supports} setSupport={setSupport}>
            <PresetBar
              presets={store.presets}
              active={preset}
              onSelect={select}
              onNew={() => setStore(addPreset)}
              onDuplicate={() => setStore((prev) => duplicatePreset(prev, prev.activeId))}
              onRename={(name) => setStore((prev) => renamePreset(prev, prev.activeId, name))}
              onManage={() => setManaging(true)}
            />
          </Setup>
          <Results key={preset.id} preset={preset} supports={store.supports} />
        </div>

        {lifeOpened && <LifePage active={tool === 'life'} />}
      </div>
    </div>
  );
}
