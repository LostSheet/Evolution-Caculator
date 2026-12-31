import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HUMAN_SUPPORTERS, STATS, SUPPORTER_IDS } from './constants';
import { ENGRAVINGS } from './engravings';

const file = (path: string) => resolve(process.cwd(), 'public/icons', path);
const present = (path: string) => existsSync(file(path)) && statSync(file(path)).size > 0;

describe('이름 앞의 그림', () => {
  it('각인마다 그림이 있다 — 각인을 더하면 그림도 더해야 한다', () => {
    const missing = ENGRAVINGS.filter((item) => !present(`engravings/${item.id}.png`)).map((item) => item.id);
    expect(missing).toEqual([]);
  });

  it('서포터마다 그림이 있다 — 직업은 아이콘, 동료는 얼굴', () => {
    const missing = SUPPORTER_IDS.filter((id) => !present(HUMAN_SUPPORTERS.includes(id) ? `classes/${id}.svg` : `companions/${id}.png`));
    expect(missing).toEqual([]);
  });

  it('생활 화면의 그림이 있다', () => {
    expect(['gold', 'crystal', 'life-crystal', 'potion', 'leap'].filter((id) => !present(`life/${id}.png`))).toEqual([]);
  });

  it('특성마다 그림이 있다', () => {
    expect(STATS.filter((key) => !present(`stats/${key}.png`))).toEqual([]);
  });
});
