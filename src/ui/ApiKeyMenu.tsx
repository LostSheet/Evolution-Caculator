// 머리 오른쪽의 API 키 단추와, 누르면 바로 아래에 뜨는 창(SPEC-life.md 2장).
import { useEffect, useRef, useState } from 'react';
import { cleanKey } from '../life/market';
import { setApiKey, showKeyMenu, useApiKey } from './apiKey';
import { Glyph } from './glyphs';

const DEV_CENTER = 'https://developer-lostark.game.onstove.com/';

export function ApiKeyMenu() {
  const { key, open } = useApiKey();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  // 바깥을 누르거나 Esc를 누르면 닫힌다.
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) showKeyMenu(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      showKeyMenu(false);
      button.current?.focus();
    };
    window.addEventListener('pointerdown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="key-menu" ref={root}>
      <button ref={button} type="button" className={`btn with-ic ${open ? 'open' : ''}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => showKeyMenu(!open)}>
        <Glyph name="key" />
        API 키 <span className={key ? 'ok' : 'no'}>{key ? '등록됨' : '없음'}</span>
      </button>
      {open && <KeyPanel saved={key !== ''} />}
    </div>
  );
}

/** 열 때마다 새로 만들어진다 — 적다 만 글자가 남지 않는다. */
function KeyPanel({ saved }: { saved: boolean }) {
  const [changing, setChanging] = useState(false);
  const [draft, setDraft] = useState('');

  const save = () => {
    const next = cleanKey(draft);
    if (!next) return;
    setApiKey(next);
    showKeyMenu(false);
  };
  const cancel = () => {
    if (!saved) return showKeyMenu(false);
    setDraft('');
    setChanging(false);
  };

  return (
    <div className="key-pop" role="dialog" aria-label="로스트아크 API 키">
      <h3>로스트아크 API 키</h3>
      <div className="key-row">
        {saved && !changing ? (
          <>
            <span className="ok">등록됨</span>
            <button type="button" className="btn" onClick={() => setChanging(true)}>
              바꾸기
            </button>
            <button type="button" className="btn" onClick={() => setApiKey('')}>
              지우기
            </button>
          </>
        ) : (
          <>
            <input
              className="txt"
              type="password"
              aria-label="API 키"
              placeholder="여기에 붙여넣기"
              autoComplete="off"
              autoFocus
              value={draft}
              onChange={(event) => setDraft(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') save();
              }}
            />
            <button type="button" className="btn key" disabled={!cleanKey(draft)} onClick={save}>
              저장
            </button>
            <button type="button" className="btn" onClick={cancel}>
              취소
            </button>
          </>
        )}
      </div>
      <p>
        <a href={DEV_CENTER} target="_blank" rel="noreferrer">
          로스트아크 개발자 센터
        </a>
        에서 발급 · 이 브라우저에만 저장
      </p>
    </div>
  );
}
