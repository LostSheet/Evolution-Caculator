// 특성 · 각인 · 서포터 이름 앞에 붙는 작은 그림. 파일은 public/icons 아래에 든다 — 게임의 그림이고, 출처는 SPEC.md 7장에 적혀 있다.
// 모든 특성 · 각인 · 서포터에 파일이 있어야 한다(src/core/icons.test.ts가 확인한다).
import type { CSSProperties } from 'react';
import { HUMAN_SUPPORTERS } from '../core/constants';
import type { Stat, SupporterId } from '../core/types';

const ROOT = `${import.meta.env.BASE_URL}icons/`;

/**
 * 이름 옆에 놓는 것이라 뜻을 따로 읽어 주지 않는다(alt 비움).
 * 늦게 불러오기(loading="lazy")는 쓰지 않는다 — 작은 그림 스물몇 개뿐이고, 선택한 세팅을 바꿀 때 그림이 늦게 뜨면 안 된다.
 */
export function EngravingIcon({ id }: { id: string }) {
  return <img className="ico" src={`${ROOT}engravings/${id}.png`} alt="" width={20} height={20} />;
}

/** 특성의 그림. 각인과 같은 크기 · 같은 둥근 사각형이다. */
export function StatIcon({ id }: { id: Stat }) {
  return <img className="ico" src={`${ROOT}stats/${id}.png`} alt="" width={20} height={20} />;
}

/**
 * 서포터 직업은 직업 아이콘, 동료는 얼굴.
 * 직업 아이콘은 한 가지 색의 도형이라 마스크로 써서 글자색을 입힌다 — 밝은 화면에서도 어두운 화면에서도 보인다.
 */
export function SupporterIcon({ id }: { id: SupporterId }) {
  if (HUMAN_SUPPORTERS.includes(id)) {
    const url = `url("${ROOT}classes/${id}.svg")`;
    const style: CSSProperties = { maskImage: url, WebkitMaskImage: url };
    return <span className="ico mask" style={style} aria-hidden="true" />;
  }
  return <img className="ico face" src={`${ROOT}companions/${id}.png`} alt="" width={20} height={20} />;
}
