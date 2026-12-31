// 프리셋 저장 — SPEC.md 3장. 브라우저 localStorage 한 칸에 전부 든다.
import {
  BASE_DEFAULT,
  BOOK_MAX,
  CRIT_HIT_SYNERGY,
  CRIT_SYNERGY,
  HUMAN_SUPPORTERS,
  POINT_MAX,
  SLOT_MAX,
  STATS,
  SUPPORTER_IDS,
  SYNERGY_MAX,
  WEIGHT_MAX,
  defaultSupports,
  noWeights,
} from './constants';
import { CORE_GRADES, CORE_POINTS, CORE_SLOTS, coreOf, defaultCores } from './cores';
import { DEFAULT_PRESETS } from './defaults';
import { ENGRAVINGS, canBeCandidate, defaultSetting, hasShare, type EngravingDef } from './engravings';
import { FOODS } from './foods';
import type { CoreId, Cores, EngravingSetting, Preset, Role, Row, Slots, Stat, SupportBuff, SupportSpecs, SupporterId } from './types';

const KEY = 'arkcalc.v3';
const BROKEN_KEY = 'arkcalc.v3.broken';

export type Theme = 'dark' | 'light';

/** 저장 꼴의 번호. 2부터 서포터의 버프 표를 고친 값만 든다. */
const VERSION = 3;

export interface Store {
  version: 3;
  activeId: string;
  theme: Theme;
  /**
   * 각인마다의 유물 단계. 유물 각인서는 계정 전체가 같이 쓰므로 프리셋이 아니라 여기에 한 벌만 둔다.
   * 프리셋의 engravings[id].book은 늘 이 값을 따른다(withBooks) — 계산은 프리셋만 보면 된다.
   */
  books: Record<string, number>;
  /**
   * 특성 기본값(포인트를 안 준 치명 · 특화 · 신속 · 기량). 모든 캐릭터가 같아서 여기에 한 벌만 둔다.
   * 프리셋의 base는 늘 이 값을 따른다(withBase).
   */
  base: Record<Stat, number>;
  /**
   * 서포터마다의 버프 표. 서포터는 캐릭터가 바뀌어도 같으니 여기에 한 벌만 둔다.
   * 저장할 때는 처음 값과 다른 숫자만 적는다(supportEdits) — 처음 값이 바뀌면 안 고친 칸은 따라간다.
   */
  supports: SupportSpecs;
  presets: Preset[];
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function defaultPreset(name: string): Preset {
  return {
    id: newId(),
    name,
    base: { ...BASE_DEFAULT },
    range: { crit: [0, POINT_MAX], spec: [0, 0], swift: [0, POINT_MAX], prow: [0, POINT_MAX] },
    pet: 'auto',
    // 레이드에서는 거의 늘 받는 것들이라 켠 채로 시작한다. 서포터는 에아달린과 사람 서포터 넷을 똑같이.
    buffs: { feast: 5, food: 'auto', weights: weightsOf([...HUMAN_SUPPORTERS, 'eadalin']), synergyCount: { critRate: 0, critHit: 0 } },
    cores: defaultCores(),
    rows: [],
    slots: [0, 0, 0, 0, 0],
    // 비어 있으면 전부 기본값이다 — 상시는 후보, 조건부는 비중 0.
    engravings: {},
    cond: { critMin: null, atkMin: null, moveMin: null },
  };
}

/** 적은 서포터들에 1점씩, 나머지는 0. */
export function weightsOf(ids: readonly SupporterId[]): Record<SupporterId, number> {
  const weights = noWeights();
  for (const id of ids) weights[id] = 1;
  return weights;
}

/** 프리셋의 유물 단계를 공용 값에 맞춘다. 역할과 비중은 프리셋의 것 그대로다. */
export function withBooks(preset: Preset, books: Readonly<Record<string, number>>): Preset {
  const engravings: Record<string, EngravingSetting> = {};
  for (const def of ENGRAVINGS) {
    const own = preset.engravings[def.id];
    const book = books[def.id] ?? 0;
    // 아무것도 안 건드린 각인은 비워 둔다 — 없으면 기본값으로 읽는다.
    if (!own && book === 0) continue;
    engravings[def.id] = { ...(own ?? defaultSetting(def)), book };
  }
  return { ...preset, engravings };
}

/** 프리셋의 특성 기본값을 공용 값에 맞춘다. */
export function withBase(preset: Preset, base: Readonly<Record<Stat, number>>): Preset {
  return { ...preset, base: { ...base } };
}

/**
 * 공용 특성 기본값이 없던 때의 저장분에서 뽑는다. 특성마다 프리셋들이 가장 많이 적은 값을 쓰고,
 * 수가 같으면 보고 있던 프리셋의 값을 쓴다.
 */
function baseFrom(presets: readonly Preset[], activeId: string): Record<Stat, number> {
  const active = presets.find((preset) => preset.id === activeId) ?? presets[0];
  const out = { ...active.base };
  for (const key of STATS) {
    const seen = new Map<number, number>();
    for (const preset of presets) seen.set(preset.base[key], (seen.get(preset.base[key]) ?? 0) + 1);
    let best = active.base[key];
    for (const [value, count] of seen) if (count > (seen.get(best) ?? 0)) best = value;
    out[key] = best;
  }
  return out;
}

/** 공용 유물 단계가 없던 때의 저장분에서 뽑는다. 각인서는 줄어들지 않으니 프리셋들 가운데 가장 높은 값을 쓴다. */
function booksFrom(presets: readonly Preset[]): Record<string, number> {
  const books: Record<string, number> = {};
  for (const def of ENGRAVINGS) {
    books[def.id] = Math.max(0, ...presets.map((preset) => preset.engravings[def.id]?.book ?? 0));
  }
  return books;
}

/** 겹치지 않는 이름. `새 프리셋`, `새 프리셋 2`, … */
export function uniqueName(base: string, presets: readonly Preset[]): string {
  const taken = new Set(presets.map((preset) => preset.name));
  if (!taken.has(base)) return base;
  for (let n = 2; ; n += 1) {
    const name = `${base} ${n}`;
    if (!taken.has(name)) return name;
  }
}

export function clonePreset(source: Preset, name: string): Preset {
  const copy = JSON.parse(JSON.stringify(source)) as Preset;
  copy.id = newId();
  copy.name = name;
  copy.rows = copy.rows.map((row) => ({ ...row, id: newId() }));
  return copy;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;
const finite = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;
const int = (value: unknown, low: number, high: number, fallback: number): number =>
  Math.min(high, Math.max(low, Math.round(finite(value, fallback))));
const nullable = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;
const text = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback);
const isStat = (value: unknown): value is Stat => STATS.includes(value as Stat);

/** 비례 줄의 '쿨감을 타지 않음'. 옛 꼴에는 없다 — 꺼진 것으로 읽는다. */
const pace = (raw: Record<string, unknown>) => ({
  noCooldown: raw.noCooldown === true,
  atCooldown: Math.min(99, Math.max(0, finite(raw.atCooldown, 0))),
});

function sanitizeRow(raw: unknown): Row | null {
  if (!isObject(raw)) return null;
  const head = { id: text(raw.id) || newId(), on: raw.on !== false, label: text(raw.label) };
  if (raw.kind === 'fixed') {
    const targets = ['critRate', 'critDamage', 'critHit', 'atkSpeed', 'moveSpeed', 'bothSpeed', 'attackPower'] as const;
    const target = targets.find((item) => item === raw.target) ?? 'critRate';
    return { ...head, kind: 'fixed', target, value: finite(raw.value, 0) };
  }
  if (raw.kind === 'crit') {
    return { ...head, kind: 'crit', bonus: finite(raw.bonus, 0), share: nullable(raw.share), atCrit: finite(raw.atCrit, 100), always: raw.always === true, ...pace(raw) };
  }
  if (raw.kind === 'speed') {
    const targets = ['critRate', 'critDamage', 'dealt'] as const;
    return {
      ...head,
      kind: 'speed',
      source: raw.source === 'moveSpeed' ? 'moveSpeed' : 'atkSpeed',
      ratio: finite(raw.ratio, 0),
      target: targets.find((item) => item === raw.target) ?? 'critRate',
    };
  }
  if (raw.kind === 'spec') {
    // 옛 꼴에는 특성이 없다 — 특화만 받았다.
    const stat = isStat(raw.stat) ? raw.stat : 'spec';
    return { ...head, kind: 'spec', stat, bonus: finite(raw.bonus, 0), atSpec: finite(raw.atSpec, 1676), share: nullable(raw.share), ...pace(raw) };
  }
  return null;
}

/** 저장된 역할을 읽는다. 후보로 둘 수 없는 각인(기타 묶음)에 후보가 적혀 있으면 제외로 옮긴다. */
const asRole = (value: unknown, def: EngravingDef): Role => {
  if (value === 'locked' || value === 'excluded') return value;
  return canBeCandidate(def) ? 'candidate' : 'excluded';
};

function sanitizeEngravings(raw: Record<string, unknown>): Record<string, EngravingSetting> {
  const out: Record<string, EngravingSetting> = {};
  const source = raw.engravings;
  // 옛 꼴: 가진 각인만 적은 목록. 목록에 없던 각인은 안 쓰던 것이므로 제외로 옮긴다.
  if (Array.isArray(source)) {
    const owned = new Map<string, Record<string, unknown>>();
    for (const item of source) if (isObject(item) && typeof item.id === 'string') owned.set(item.id, item);
    const direction = raw.direction === 'back' ? 'ambush-master' : raw.direction === 'head' ? 'master-brawler' : 'hit-master';
    for (const def of ENGRAVINGS) {
      const item = owned.get(def.id);
      const offDirection = def.group === 'direction' && def.id !== direction;
      if (!item || offDirection) {
        out[def.id] = { book: 0, role: 'excluded', share: 0 };
        continue;
      }
      const share = def.id === 'mp-efficiency-increase' ? finite(raw.manaShare, 100) : 100;
      out[def.id] = { book: int(item.book, 0, BOOK_MAX, BOOK_MAX), role: asRole(item.role, def), share: hasShare(def) ? share : 0 };
    }
    return out;
  }
  if (!isObject(source)) return out;
  for (const def of ENGRAVINGS) {
    const item = source[def.id];
    if (!isObject(item)) continue;
    out[def.id] = {
      book: int(item.book, 0, BOOK_MAX, 0),
      role: asRole(item.role, def),
      share: Math.min(100, Math.max(0, finite(item.share, 0))),
    };
  }
  return out;
}

/** 저장된 혼돈 코어를 읽는다. 없거나 그 자리의 코어가 아니면 '없음'이다. */
function sanitizeCores(raw: unknown): Cores {
  const cores = defaultCores();
  if (!isObject(raw)) return cores;
  for (const slot of CORE_SLOTS) {
    const item = raw[slot];
    if (!isObject(item)) continue;
    const def = coreOf(item.id as CoreId);
    cores[slot] = {
      id: def?.slot === slot ? def.id : null,
      grade: CORE_GRADES.find((grade) => grade === item.grade) ?? cores[slot].grade,
      points: CORE_POINTS.find((points) => points === item.points) ?? cores[slot].points,
    };
  }
  return cores;
}

export function sanitizePreset(raw: unknown): Preset | null {
  if (!isObject(raw)) return null;
  const preset = defaultPreset(text(raw.name) || '새 프리셋');
  preset.id = text(raw.id) || preset.id;

  if (isObject(raw.base)) for (const key of STATS) preset.base[key] = Math.max(0, finite(raw.base[key], BASE_DEFAULT[key]));
  if (isObject(raw.range)) {
    for (const key of STATS) {
      const pair = raw.range[key];
      if (!Array.isArray(pair)) continue;
      const low = int(pair[0], 0, POINT_MAX, 0);
      const high = int(pair[1], 0, POINT_MAX, POINT_MAX);
      preset.range[key] = [Math.min(low, high), Math.max(low, high)];
    }
  }
  if (raw.pet === 'auto' || raw.pet === 'none' || isStat(raw.pet)) preset.pet = raw.pet;
  if (isObject(raw.buffs)) {
    const feast = raw.buffs.feast === 6 ? 6 : raw.buffs.feast === 5 ? 5 : 0;
    // 서포터마다의 가중치. 옛 꼴은 서포터를 하나만 골랐다 — 켬/끔으로(true), 또는 이름으로.
    // 옛 '파티 서포터'는 서포터 직업 넷을 가리지 않았으니 넷에 똑같이 준다.
    const was = raw.buffs.support;
    let weights = noWeights();
    if (isObject(raw.buffs.weights)) {
      for (const id of SUPPORTER_IDS) weights[id] = int(raw.buffs.weights[id], 0, WEIGHT_MAX, 0);
    } else if (was === true || was === 'party') weights = weightsOf(HUMAN_SUPPORTERS);
    else if (was === 'eadalin' || was === 'azakiel') weights = weightsOf([was]);
    // 옛 꼴 둘: 치명타 시너지를 켬/끔으로(critSynergy), 또는 %로(synergy) 들었다. 준 사람 수로 옮긴다.
    // %로 들던 치피 시너지는 버린다 — 게임에 없는 시너지다.
    const counts = isObject(raw.buffs.synergyCount) ? raw.buffs.synergyCount : null;
    const percents = isObject(raw.buffs.synergy) ? raw.buffs.synergy : {};
    const fromPercent = (value: unknown, each: number) => int(Math.round(finite(value, 0) / each), 0, SYNERGY_MAX, 0);
    const source = raw.buffs;
    preset.buffs = {
      feast,
      food: source.food === 'auto' ? 'auto' : (FOODS.find((item) => item.id === source.food)?.id ?? 'auto'),
      weights,
      synergyCount: counts
        ? { critRate: int(counts.critRate, 0, SYNERGY_MAX, 0), critHit: int(counts.critHit, 0, SYNERGY_MAX, 0) }
        : {
            critRate: raw.buffs.critSynergy === true ? 1 : fromPercent(percents.critRate, CRIT_SYNERGY),
            critHit: fromPercent(percents.critHit, CRIT_HIT_SYNERGY),
          },
    };
  }
  preset.cores = sanitizeCores(raw.cores);
  if (Array.isArray(raw.rows)) preset.rows = raw.rows.map(sanitizeRow).filter((row): row is Row => row !== null);
  if (Array.isArray(raw.slots)) {
    preset.slots = [0, 1, 2, 3, 4].map((index) => int((raw.slots as unknown[])[index], 0, SLOT_MAX, 0)) as Slots;
  }
  preset.engravings = sanitizeEngravings(raw);
  if (isObject(raw.cond)) {
    preset.cond = { critMin: nullable(raw.cond.critMin), atkMin: nullable(raw.cond.atkMin), moveMin: nullable(raw.cond.moveMin) };
  }
  return preset;
}

/**
 * 처음 여는 저장소. 직업마다의 프리셋(defaults.ts)이 깔려 있고, 유물 단계는 모든 각인이 4다 —
 * 각인서는 사람마다 달라서, 다 모은 것을 기준으로 두고 저마다 낮추게 한다.
 */
export function freshStore(): Store {
  const books: Record<string, number> = {};
  for (const def of ENGRAVINGS) books[def.id] = BOOK_MAX;
  const base: Record<Stat, number> = { ...BASE_DEFAULT };
  const read = DEFAULT_PRESETS.map(sanitizePreset).filter((preset): preset is Preset => preset !== null);
  const presets = (read.length > 0 ? read : [defaultPreset('새 프리셋')]).map((preset) => withBase(withBooks(preset, books), base));
  return { version: VERSION, activeId: presets[0].id, theme: 'dark', books, base, supports: defaultSupports(), presets };
}

/**
 * 저장된 서포터 버프 표를 읽는다. 어떤 버프가 있는지는 코드가 정하고, 저장분에서는 숫자만 가져온다 —
 * 버프가 늘거나 이름이 바뀌어도 옛 저장분이 그대로 읽힌다.
 */
function readSupports(raw: unknown): SupportSpecs {
  const specs = defaultSupports();
  if (!isObject(raw)) return specs;
  for (const id of SUPPORTER_IDS) {
    const saved = raw[id];
    if (!Array.isArray(saved)) continue;
    for (const buff of specs[id]) {
      const item = saved.find((entry) => isObject(entry) && entry.id === buff.id);
      if (!isObject(item)) continue;
      buff.atk = finite(item.atk, buff.atk);
      buff.move = finite(item.move, buff.move);
      buff.attack = finite(item.attack, buff.attack);
      buff.crit = finite(item.crit, buff.crit);
      buff.rate = Math.min(100, Math.max(0, finite(item.rate, buff.rate)));
    }
  }
  return specs;
}

const BUFF_NUMBERS = ['atk', 'move', 'attack', 'crit', 'rate'] as const;

/** 버프 표에서 처음 값과 다른 숫자만 추린다. 고친 것이 없는 버프와 서포터는 빠진다. */
export function supportEdits(specs: SupportSpecs): Partial<Record<SupporterId, Partial<SupportBuff>[]>> {
  const defaults = defaultSupports();
  const out: Partial<Record<SupporterId, Partial<SupportBuff>[]>> = {};
  for (const id of SUPPORTER_IDS) {
    const edits: Partial<SupportBuff>[] = [];
    for (const buff of specs[id]) {
      const base = defaults[id].find((item) => item.id === buff.id);
      if (!base) continue;
      const edit: Partial<SupportBuff> = { id: buff.id };
      for (const key of BUFF_NUMBERS) if (buff[key] !== base[key]) edit[key] = buff[key];
      if (Object.keys(edit).length > 1) edits.push(edit);
    }
    if (edits.length > 0) out[id] = edits;
  }
  return out;
}

// ── 프리셋 목록 다루기 — 머리의 단추와 프리셋 관리 창이 같이 쓴다 ──────────────────────────

/** 프리셋에 전체 공용 값(유물 단계 · 특성 기본값)을 입힌다. 목록에 들어가는 프리셋은 전부 이것을 거친다. */
const fit = (store: Store, preset: Preset): Preset => withBase(withBooks(preset, store.books), store.base);

/** 빈 프리셋을 맨 끝에 더하고 그것을 연다. */
export function addPreset(store: Store): Store {
  const preset = fit(store, defaultPreset(uniqueName('새 프리셋', store.presets)));
  return { ...store, presets: [...store.presets, preset], activeId: preset.id };
}

/** 프리셋을 복제해 바로 뒤에 끼우고 그것을 연다. */
export function duplicatePreset(store: Store, id: string): Store {
  const index = store.presets.findIndex((item) => item.id === id);
  if (index < 0) return store;
  const source = store.presets[index];
  const copy = fit(store, clonePreset(source, uniqueName(`${source.name} 사본`, store.presets)));
  const presets = [...store.presets.slice(0, index + 1), copy, ...store.presets.slice(index + 1)];
  return { ...store, presets, activeId: copy.id };
}

/** 이름을 바꾼다. 빈 이름은 받지 않는다. */
export function renamePreset(store: Store, id: string, name: string): Store {
  const next = name.trim();
  if (!next) return store;
  return { ...store, presets: store.presets.map((item) => (item.id === id ? { ...item, name: next } : item)) };
}

/** 프리셋을 지운다. 마지막 하나는 못 지운다. 열려 있던 것을 지우면 그 앞의 것(없으면 첫 것)이 열린다. */
export function removePreset(store: Store, id: string): Store {
  const index = store.presets.findIndex((item) => item.id === id);
  if (index < 0 || store.presets.length <= 1) return store;
  const presets = store.presets.filter((item) => item.id !== id);
  const activeId = store.activeId === id ? presets[Math.max(0, index - 1)].id : store.activeId;
  return { ...store, presets, activeId };
}

/** 프리셋을 한 칸 위(−1)나 아래(+1)로 옮긴다. 끝에서는 그대로다. */
export function movePreset(store: Store, id: string, delta: -1 | 1): Store {
  const index = store.presets.findIndex((item) => item.id === id);
  const to = index + delta;
  if (index < 0 || to < 0 || to >= store.presets.length) return store;
  const presets = store.presets.slice();
  [presets[index], presets[to]] = [presets[to], presets[index]];
  return { ...store, presets };
}

/** 기본 프리셋 가운데 지금 목록에 없는 것 — 이름으로 가린다. */
export function missingDefaults(store: Store): Preset[] {
  const taken = new Set(store.presets.map((item) => item.name));
  return DEFAULT_PRESETS.map(sanitizePreset).filter((preset): preset is Preset => preset !== null && !taken.has(preset.name));
}

/** 없는 기본 프리셋을 목록 끝에 더한다. 있던 프리셋과 열려 있는 프리셋은 건드리지 않는다. */
export function restoreDefaults(store: Store): Store {
  const ids = new Set(store.presets.map((item) => item.id));
  const added = missingDefaults(store).map((preset) => fit(store, ids.has(preset.id) ? { ...preset, id: newId() } : preset));
  return added.length > 0 ? { ...store, presets: [...store.presets, ...added] } : store;
}

/** 저장분을 읽어 쓸 수 있는 꼴로 만든다. 못 쓰는 모양이면 던진다. */
export function readStore(parsed: unknown): Store {
  if (!isObject(parsed) || !Array.isArray(parsed.presets)) throw new Error('모양이 다르다');
  const read = parsed.presets.map(sanitizePreset).filter((preset): preset is Preset => preset !== null);
  if (read.length === 0) throw new Error('프리셋이 없다');
  let books: Record<string, number>;
  if (isObject(parsed.books)) {
    books = {};
    for (const def of ENGRAVINGS) books[def.id] = int(parsed.books[def.id], 0, BOOK_MAX, 0);
  } else {
    books = booksFrom(read);
  }
  const activeId = read.some((preset) => preset.id === parsed.activeId) ? text(parsed.activeId) : read[0].id;
  let base: Record<Stat, number>;
  if (isObject(parsed.base)) {
    base = { ...BASE_DEFAULT };
    for (const key of STATS) base[key] = Math.max(0, finite(parsed.base[key], BASE_DEFAULT[key]));
  } else {
    base = baseFrom(read, activeId);
  }
  // 3 앞의 저장분에서 요리 '없음'은 고른 것이 아니라 처음 값이었다 — 자동으로 옮긴다.
  if (!(finite(parsed.version, 0) >= 3)) for (const preset of read) if (preset.buffs.food === 'none') preset.buffs = { ...preset.buffs, food: 'auto' };
  const presets = read.map((preset) => withBase(withBooks(preset, books), base));
  // 2 앞의 저장분은 버프 표를 처음 값까지 통째로 들었다. 고친 것과 안 고친 것을 가릴 수 없으니 버리고 처음 값에서 시작한다.
  const supports = readSupports(finite(parsed.version, 0) >= 2 ? parsed.supports : null);
  return { version: VERSION, activeId, theme: parsed.theme === 'light' ? 'light' : 'dark', books, base, supports, presets };
}

export function loadStore(): Store {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(KEY);
  } catch {
    return freshStore();
  }
  if (!raw) return freshStore();
  try {
    return readStore(JSON.parse(raw));
  } catch {
    // 못 읽는 것을 덮어쓰지 않고 옆에 옮겨 둔다.
    try {
      localStorage.setItem(BROKEN_KEY, raw);
    } catch {
      /* 옮길 자리가 없으면 그대로 둔다 */
    }
    return freshStore();
  }
}

export function saveStore(store: Store): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...store, supports: supportEdits(store.supports) }));
  } catch {
    /* 저장이 막힌 브라우저에서는 이번 방문 동안만 유지된다 */
  }
}
