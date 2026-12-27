// 단추에 넣는 선 그림. 글자 대신 써서 자리를 아낀다 — 뜻이 널리 통하는 것만 그림으로 바꾼다(SPEC.md 8.3).
// 색은 글자색을 따르고, 선 굵기는 화면의 다른 선과 맞춘다.

export type GlyphName = 'plus' | 'copy' | 'pencil' | 'trash';

const PATHS: Record<GlyphName, readonly string[]> = {
  /** 새로 만들기 */
  plus: ['M12 5v14', 'M5 12h14'],
  /** 복제 — 겹친 종이 두 장 */
  copy: ['M9.5 9h9a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 8 19.5v-9A1.5 1.5 0 0 1 9.5 9z', 'M5 15.5V5.5A1.5 1.5 0 0 1 6.5 4h9'],
  /** 이름 바꾸기 — 연필 */
  pencil: ['M4 20l1.2-4.4L16.6 4.2a1.7 1.7 0 0 1 2.4 0l.8.8a1.7 1.7 0 0 1 0 2.4L8.4 18.8 4 20z', 'M14.6 6.2l3.2 3.2'],
  /** 삭제 — 휴지통 */
  trash: ['M4.5 7h15', 'M10 7V4.8h4V7', 'M6.8 7l.9 12.2a1 1 0 0 0 1 .8h6.6a1 1 0 0 0 1-.8L17.2 7', 'M10.2 10.8v5.6', 'M13.8 10.8v5.6'],
};

/** 단추 안에 넣는다. 뜻은 단추의 aria-label과 title이 말한다. */
export function Glyph({ name }: { name: GlyphName }) {
  return (
    <svg className="gl" viewBox="0 0 24 24" width={16} height={16} aria-hidden="true">
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
