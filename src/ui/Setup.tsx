import { Fragment, useState, type ReactNode } from 'react';
import {
  BOOK_MAX,
  CRIT_HIT_SYNERGY,
  CRIT_SYNERGY,
  HUMAN_SUPPORTERS,
  POINT_MAX,
  RATE_GUESS,
  ROW_KIND_LABEL,
  SLOT_MAX,
  STATS,
  STAT_LABEL,
  SUPPORTER_IDS,
  SUPPORTER_LABEL,
  SYNERGY_MAX,
  WEIGHT_MAX,
  applyRateGuess,
  defaultSupports,
  usesRateGuess,
} from '../core/constants';
import {
  CORES,
  CORE_GRADES,
  CORE_GRADE_LABEL,
  CORE_POINTS,
  CORE_SLOTS,
  CORE_SLOT_LABEL,
  CORE_TARGET_LABEL,
  coreCounts,
  coreOf,
  coreSteps,
  coreTotals,
  type CoreStep,
} from '../core/cores';
import { ENGRAVINGS, GROUP_LABEL, GROUP_ORDER, canBeCandidate, hasShare, isUsable, settingOf } from '../core/engravings';
import { FOODS } from '../core/foods';
import { damageSlots } from '../core/search';
import { newId, weightsOf } from '../core/storage';
import type {
  Buffs,
  FoodChoice,
  CoreId,
  CorePoints,
  CoreSetting,
  CoreSlot,
  EngravingSetting,
  FixedTarget,
  Pet,
  Preset,
  Role,
  Row,
  Slots,
  SpeedSource,
  SpeedTarget,
  Stat,
  SupportBuff,
  SupportSpecs,
  SupporterId,
} from '../core/types';
import type { UpdatePreset } from './App';
import { Check, Hint, LevelSelect, NumInput, Seg, Select, Switch } from './controls';
import { EngravingIcon, StatIcon, SupporterIcon } from './icons';

const LINK_STATS: readonly { value: Stat; label: string }[] = STATS.map((value) => ({ value, label: STAT_LABEL[value] }));

const PETS: readonly { value: Pet; label: string }[] = [
  { value: 'auto', label: '자동' },
  { value: 'crit', label: '치명' },
  { value: 'spec', label: '특화' },
  { value: 'swift', label: '신속' },
  { value: 'prow', label: '기량' },
  { value: 'none', label: '없음' },
];

/**
 * 가중치를 한 번에 채우는 단추. 아자키엘은 어느 단추도 켜지 않는다 — 쓰는 사람만 직접 적는다.
 */
const WEIGHT_FILLS: readonly { label: string; ids: readonly SupporterId[] }[] = [
  { label: '에아달린 + 사람', ids: [...HUMAN_SUPPORTERS, 'eadalin'] },
  { label: '사람만', ids: HUMAN_SUPPORTERS },
  { label: '에아달린만', ids: ['eadalin'] },
];

/** 버프 표의 숫자 열. 유효율은 따로 맨 끝에 둔다. */
const BUFF_FIELDS: readonly { key: 'atk' | 'move' | 'attack' | 'crit'; label: string }[] = [
  { key: 'atk', label: '공속' },
  { key: 'move', label: '이속' },
  { key: 'attack', label: '공격력' },
  { key: 'crit', label: '치적' },
];

/** 소수 첫째 자리까지. 0은 줄표. */
const tidy = (value: number): string => (Math.abs(value) < 0.05 ? '—' : String(Number(value.toFixed(1))));

const FEASTS: readonly { value: '0' | '5' | '6'; label: string }[] = [
  { value: '0', label: '없음' },
  { value: '5', label: '5%' },
  { value: '6', label: '6%' },
];

/** 자동이면 앱이 요리까지 같이 찾는다 — 펫의 자동과 같다. */
const FOOD_OPTIONS: { value: FoodChoice; label: string }[] = [{ value: 'auto', label: '자동' }, ...FOODS.map((item) => ({ value: item.id, label: item.label }))];
const GRADE_OPTIONS = CORE_GRADES.map((value) => ({ value, label: CORE_GRADE_LABEL[value] }));
const POINT_OPTIONS = CORE_POINTS.map((value) => ({ value: String(value), label: String(value) }));

const FIXED_TARGETS: readonly { value: FixedTarget; label: string }[] = [
  { value: 'critRate', label: '치명타 적중률' },
  { value: 'critDamage', label: '치명타 피해' },
  { value: 'critHit', label: '치명타 시 피해' },
  { value: 'atkSpeed', label: '공격 속도' },
  { value: 'moveSpeed', label: '이동 속도' },
  { value: 'bothSpeed', label: '공격·이동 속도' },
  { value: 'attackPower', label: '공격력' },
];

const SPEED_SOURCES: readonly { value: SpeedSource; label: string }[] = [
  { value: 'atkSpeed', label: '공격 속도' },
  { value: 'moveSpeed', label: '이동 속도' },
];

const SPEED_TARGETS: readonly { value: SpeedTarget; label: string }[] = [
  { value: 'critRate', label: '치명타 적중률' },
  { value: 'critDamage', label: '치명타 피해' },
  { value: 'dealt', label: '주는 피해' },
];

const SCOPES: readonly { value: 'all' | 'part'; label: string }[] = [
  { value: 'all', label: '전체' },
  { value: 'part', label: '일부' },
];

const ROLES: readonly { value: Role; label: string }[] = [
  { value: 'candidate', label: '후보' },
  { value: 'locked', label: '고정' },
  { value: 'excluded', label: '제외' },
];
/** 기타 묶음의 각인은 후보가 없다 — 고정 아니면 제외. */
const ROLES_FIXED_ONLY = ROLES.filter((item) => item.value !== 'candidate');

/** 일부로 바꿀 때 처음 적혀 있는 딜 비중. 0이면 줄이 아무 일도 안 해서 헷갈린다. */
const FIRST_SHARE = 30;

const num = (value: number | null): number => value ?? 0;

function newRow(kind: Row['kind']): Row {
  const head = { id: newId(), on: true, label: '' };
  if (kind === 'fixed') return { ...head, kind, target: 'critRate', value: 0 };
  if (kind === 'crit') return { ...head, kind, bonus: 0, share: null, atCrit: 100, always: false, noCooldown: false, atCooldown: 0 };
  if (kind === 'speed') return { ...head, kind, source: 'atkSpeed', ratio: 0, target: 'critDamage' };
  return { ...head, kind, stat: 'spec', bonus: 0, atSpec: 1676, share: null, noCooldown: false, atCooldown: 0 };
}

type LinkRow = Extract<Row, { kind: 'crit' | 'spec' }>;

/**
 * 비례 줄의 '쿨감을 타지 않음'. 오래 남아 알아서 때리는 소환수처럼, 쿨이 줄어도 더 자주 나가지 않는 딜이다.
 * 일부 스킬이면 딜 비중을 잰 때의 쿨감도 받는다 — 전투에서 잰 비중은 시간으로 잰 것이라, 그걸로 되돌려야 한다.
 */
function Pace({ row, change }: { row: LinkRow; change: (next: Row) => void }) {
  return (
    <>
      <Check label="쿨감을 타지 않음" on={row.noCooldown} onChange={(noCooldown) => change({ ...row, noCooldown })} />
      {row.noCooldown && row.share != null && (
        <>
          <span>쿨감</span>
          <NumInput label="잰 때의 쿨감" value={row.atCooldown} min={0} max={99} onChange={(atCooldown) => change({ ...row, atCooldown: num(atCooldown) })} />
          <span>%에서 잰 비중</span>
        </>
      )}
    </>
  );
}

function RowFields({ row, change }: { row: Row; change: (next: Row) => void }) {
  if (row.kind === 'fixed') {
    return (
      <div className="row-f">
        <Select label="대상" value={row.target} options={FIXED_TARGETS} onChange={(target) => change({ ...row, target })} />
        <span>+</span>
        <NumInput label="값" value={row.value} onChange={(value) => change({ ...row, value: num(value) })} />
        <span>%</span>
      </div>
    );
  }
  if (row.kind === 'speed') {
    return (
      <div className="row-f">
        <Select label="재료" value={row.source} options={SPEED_SOURCES} onChange={(source) => change({ ...row, source })} />
        <span>증가량의</span>
        <NumInput label="비율" value={row.ratio} onChange={(ratio) => change({ ...row, ratio: num(ratio) })} />
        <span>% →</span>
        <Select label="대상" value={row.target} options={SPEED_TARGETS} onChange={(target) => change({ ...row, target })} />
      </div>
    );
  }
  const scope = row.share == null ? 'all' : 'part';
  const setScope = (next: 'all' | 'part') => change({ ...row, share: next === 'all' ? null : (row.share ?? FIRST_SHARE) });
  if (row.kind === 'crit') {
    return (
      <>
        <div className="row-f">
          <span>치적 100%일 때 주는 피해 +</span>
          <NumInput label="보너스" value={row.bonus} onChange={(bonus) => change({ ...row, bonus: num(bonus) })} />
          <span>%</span>
          <Seg label="범위" value={scope} options={SCOPES} onChange={setScope} />
        </div>
        {row.share != null && (
          <div className="row-f sub">
            <span>치적</span>
            <NumInput label="잰 때의 치적" value={row.atCrit} min={0} onChange={(atCrit) => change({ ...row, atCrit: num(atCrit) })} />
            <span>%에서 딜 비중</span>
            <NumInput label="딜 비중" value={row.share} min={0} max={100} onChange={(share) => change({ ...row, share: num(share) })} />
            <span>%</span>
          </div>
        )}
        <div className="row-f sub">
          <Check label="항상 치명타" on={row.always} onChange={(always) => change({ ...row, always })} />
          <Pace row={row} change={change} />
        </div>
      </>
    );
  }
  return (
    <>
      <div className="row-f">
        <Select label="따라갈 특성" value={row.stat} options={LINK_STATS} onChange={(stat) => change({ ...row, stat })} />
        <NumInput label="기준 수치" className="wide" value={row.atSpec} min={0} onChange={(atSpec) => change({ ...row, atSpec: num(atSpec) })} />
        <span>일 때 주는 피해 +</span>
        <NumInput label="보너스" className="wide" value={row.bonus} onChange={(bonus) => change({ ...row, bonus: num(bonus) })} />
        <span>%</span>
        <Seg label="범위" value={scope} options={SCOPES} onChange={setScope} />
      </div>
      {row.share != null && (
        <div className="row-f sub">
          <span>그때 딜 비중</span>
          <NumInput label="딜 비중" value={row.share} min={0} max={100} onChange={(share) => change({ ...row, share: num(share) })} />
          <span>%</span>
        </div>
      )}
      <div className="row-f sub">
        <Pace row={row} change={change} />
      </div>
    </>
  );
}

/**
 * 서포터 표. 서포터마다 가중치를 적고, 이름을 누르면 그 서포터의 버프가 아래에 펴진다.
 * 서포터 줄의 숫자는 버프들을 유효율로 평균 낸 값이다 — 무엇을 얼마나 받는지 한눈에 보라고 둔 것이고,
 * 계산은 평균이 아니라 버프가 켜지고 꺼진 경우를 따로 한다.
 */
function Supporters({
  weights,
  specs,
  setWeights,
  setSupport,
}: {
  weights: Buffs['weights'];
  specs: SupportSpecs;
  setWeights: (weights: Buffs['weights']) => void;
  setSupport: (id: SupporterId, buffs: SupportBuff[]) => void;
}) {
  const [open, setOpen] = useState<SupporterId | null>(null);
  const defaults = defaultSupports();
  return (
    <div className="sec">
      <h2>
        서포터
        <span className="seg end" role="group" aria-label="가중치 채우기">
          {WEIGHT_FILLS.map((fill) => {
            const target = weightsOf(fill.ids);
            const on = SUPPORTER_IDS.every((id) => weights[id] === target[id]);
            return (
              <button key={fill.label} type="button" className={on ? 'on' : ''} aria-pressed={on} onClick={() => setWeights(target)}>
                {fill.label}
              </button>
            );
          })}
        </span>
      </h2>
      <table className="sup-t">
        <thead>
          <tr>
            <th />
            <th>가중치</th>
            {BUFF_FIELDS.map((field) => (
              <th key={field.key}>{field.label}</th>
            ))}
            <th>유효율</th>
          </tr>
        </thead>
        <tbody>
          {SUPPORTER_IDS.map((id) => {
            const buffs = specs[id];
            const label = SUPPORTER_LABEL[id];
            const changed = JSON.stringify(buffs) !== JSON.stringify(defaults[id]);
            const patch = (buffId: string, change: Partial<SupportBuff>) =>
              setSupport(id, buffs.map((buff) => (buff.id === buffId ? { ...buff, ...change } : buff)));
            return (
              <Fragment key={id}>
                <tr className={`who ${weights[id] > 0 ? '' : 'out'}`}>
                  <td>
                    <button type="button" className="fold" aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}>
                      <SupporterIcon id={id} />
                      {label}
                    </button>
                  </td>
                  <td>
                    <NumInput
                      label={`${label} 가중치`}
                      integer
                      min={0}
                      max={WEIGHT_MAX}
                      value={weights[id]}
                      onChange={(value) => setWeights({ ...weights, [id]: num(value) })}
                    />
                  </td>
                  {BUFF_FIELDS.map((field) => (
                    <td key={field.key} className="n sum">
                      {tidy(buffs.reduce((acc, buff) => acc + (buff[field.key] * buff.rate) / 100, 0))}
                    </td>
                  ))}
                  <td />
                </tr>
                {open === id &&
                  buffs.map((buff) => (
                    <tr key={buff.id} className={`buff ${buff.rate > 0 ? '' : 'off'}`}>
                      <td colSpan={2} className="name">
                        {buff.label}
                      </td>
                      {BUFF_FIELDS.map((field) => (
                        <td key={field.key}>
                          <NumInput
                            label={`${label} ${buff.label} ${field.label}`}
                            className={buff[field.key] === 0 ? 'nil' : ''}
                            min={0}
                            value={buff[field.key]}
                            onChange={(value) => patch(buff.id, { [field.key]: num(value) })}
                          />
                        </td>
                      ))}
                      <td>
                        <NumInput
                          label={`${label} ${buff.label} 유효율`}
                          min={0}
                          max={100}
                          value={buff.rate}
                          onChange={(value) => patch(buff.id, { rate: num(value) })}
                        />
                      </td>
                    </tr>
                  ))}
                {open === id && changed && (
                  <tr className="buff">
                    <td colSpan={7} className="name">
                      <button type="button" className="btn sm" onClick={() => setSupport(id, defaults[id])}>
                        처음 값으로
                      </button>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      {/* 짧은 버프는 잰 자료가 없어 유효율 0에서 시작한다. 쿨타임으로 셈한 가동률을 한 번에 채우거나 비운다. */}
      <div className="line">
        <Check
          label="유효율 기반으로 기댓값 계산"
          on={usesRateGuess(specs)}
          onChange={(on) => {
            const next = applyRateGuess(specs, on);
            for (const id of SUPPORTER_IDS) if (RATE_GUESS[id]) setSupport(id, next[id]);
          }}
        />
      </div>
    </div>
  );
}

/** 다섯 칸이 놓이는 자리(칸의 가운데, px) — 1번이 맨 위고 시계 방향이다. styles.css의 .wheel과 짝이다. */
const WHEEL: readonly { x: number; y: number }[] = [
  { x: 88, y: 28 },
  { x: 146, y: 66 },
  { x: 124, y: 124 },
  { x: 52, y: 124 },
  { x: 30, y: 66 },
];
const ORB = 48;
const LEVELS = Array.from({ length: SLOT_MAX + 1 }, (_, level) => level);

/**
 * 칸 단계 — 게임의 각인 판처럼 다섯 칸을 둥글게 놓는다. 칸을 누르면 단계를 고른다.
 * 단계가 있는 칸은 금색이다. 칸 옆의 작은 숫자는 칸 번호로, 선택한 세팅의 '기준과 다른 것'이 말하는 번호다.
 */
function SlotWheel({ slots, onChange }: { slots: Slots; onChange: (slot: number, level: number) => void }) {
  return (
    <div className="wheel" role="group" aria-label="칸 단계">
      {slots.map((level, slot) => (
        <span key={slot} className={`orb ${level > 0 ? 'lit' : ''}`} style={{ left: WHEEL[slot].x - ORB / 2, top: WHEEL[slot].y - ORB / 2 }}>
          <select aria-label={`${slot + 1}번 칸 단계`} value={level} onChange={(event) => onChange(slot, Number(event.currentTarget.value))}>
            {LEVELS.map((value) => (
              <option key={value} value={value}>
                Lv.{value}
              </option>
            ))}
          </select>
          <span className="no n" aria-hidden="true">
            {slot + 1}
          </span>
        </span>
      ))}
    </div>
  );
}

/** 코어가 올리는 것들을 한 줄로 — `공속 +3% · 치명타 피해 +4.2%`. 계산에 안 넣는 것(rest)은 다음 줄에 흐리게. */
function CoreValues({ values, rest = [], each }: { values: ReturnType<typeof coreTotals>; rest?: CoreStep['rest']; each?: boolean }) {
  if (values.length === 0 && rest.length === 0) return <>—</>;
  return (
    <>
      {values.map(({ target, value }, index) => (
        <span key={target}>
          {index > 0 && ' · '}
          {CORE_TARGET_LABEL[target]} <b className="n">+{value}%</b>
        </span>
      ))}
      {each && values.length > 0 && '씩'}
      {rest.map((item) => (
        <span key={item.label + item.value} className="rest">
          {item.label} <span className="n">{item.value}</span>
          {each && '씩'}
        </span>
      ))}
    </>
  );
}

/** 포인트마다의 효과. 못 넘은 포인트와 계산에 안 넣는 효과는 흐리게. */
function CoreTable({ steps }: { steps: CoreStep[] }) {
  return (
    <table className="core-t">
      <tbody>
        {steps.map((step) => (
          <tr key={step.label} className={step.reached ? '' : 'yet'}>
            <th scope="row" className="n">
              {step.label}
            </th>
            <td>
              <CoreValues values={step.values} rest={step.rest} each={step.label.includes('·')} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** 자리마다 고를 수 있는 것 — 게임의 여섯을 그대로. 계산에 안 들어가는 것은 흐리게. */
const CORE_OPTIONS = Object.fromEntries(
  CORE_SLOTS.map((slot) => [
    slot,
    [
      { value: '' as CoreId | '', label: '없음', dim: true },
      ...CORES.filter((item) => item.slot === slot).map((item) => ({ value: item.id as CoreId | '', label: item.name, dim: !coreCounts(item) })),
    ],
  ]),
) as Record<CoreSlot, { value: CoreId | ''; label: string; dim: boolean }[]>;

/** 혼돈 코어 한 자리. 계산에 안 들어가는 코어면 줄을 흐리게 하고, 등급과 포인트를 묻는 대신 그렇다고 적는다. */
function CoreLine({ slot, setting, onChange }: { slot: CoreSlot; setting: CoreSetting; onChange: (patch: Partial<CoreSetting>) => void }) {
  const label = CORE_SLOT_LABEL[slot];
  const def = coreOf(setting.id);
  const counts = def != null && coreCounts(def);
  return (
    <div className={`line core ${def && !counts ? 'out' : ''}`}>
      <span className="lbl">{label}</span>
      <Select
        label={`혼돈의 ${label} 코어`}
        className="core-n"
        value={setting.id ?? ''}
        options={CORE_OPTIONS[slot]}
        onChange={(id) => onChange({ id: id || null })}
      />
      {def && !counts && (
        <>
          <span className="idle">적용 안 됨</span>
          <Hint name={`${def.name} 효과`}>
            <p>
              <b>{def.name}</b>
            </p>
            <CoreTable steps={coreSteps(def, null)} />
          </Hint>
        </>
      )}
      {def && counts && (
        <>
          <Seg label={`${label} 코어 등급`} value={setting.grade} options={GRADE_OPTIONS} onChange={(grade) => onChange({ grade })} />
          <Select
            label={`${label} 코어 포인트`}
            className="lvl n"
            value={String(setting.points)}
            options={POINT_OPTIONS}
            onChange={(points) => onChange({ points: Number(points) as CorePoints })}
          />
          <span className="lbl">P</span>
          <Hint name={`${def.name} 효과`}>
            <p>
              <b>
                {def.name} · {CORE_GRADE_LABEL[setting.grade]} {setting.points}P
              </b>
            </p>
            <p>
              <CoreValues values={coreTotals(def, setting)} />
            </p>
            <CoreTable steps={coreSteps(def, setting)} />
          </Hint>
        </>
      )}
    </div>
  );
}

export function Setup({
  preset,
  update,
  setBook,
  setBase,
  supports,
  setSupport,
  children,
}: {
  /** 세팅 칸의 첫 줄 — 프리셋 줄. */
  children: ReactNode;
  preset: Preset;
  update: UpdatePreset;
  /** 유물 단계는 프리셋이 아니라 전체의 것이라 따로 받는다. */
  setBook: (id: string, book: number) => void;
  /** 특성 기본값도 전체의 것이다 — 모든 캐릭터가 같다. */
  setBase: (key: Stat, value: number) => void;
  /** 서포터의 버프 표도 전체의 것이다. */
  supports: SupportSpecs;
  setSupport: (id: SupporterId, buffs: SupportBuff[]) => void;
}) {
  const setRows = (change: (rows: Row[]) => Row[]) => update((p) => ({ ...p, rows: change(p.rows) }));
  const setBuffs = (patch: Partial<Buffs>) => update((p) => ({ ...p, buffs: { ...p.buffs, ...patch } }));
  const setSynergy = (patch: Partial<Buffs['synergyCount']>) =>
    update((p) => ({ ...p, buffs: { ...p.buffs, synergyCount: { ...p.buffs.synergyCount, ...patch } } }));
  const setEngraving = (id: string, patch: Partial<EngravingSetting>) =>
    update((p) => ({ ...p, engravings: { ...p.engravings, [id]: { ...settingOf(p.engravings, id), ...patch } } }));

  const lockedCount = ENGRAVINGS.filter((item) => settingOf(preset.engravings, item.id).role === 'locked').length;
  const lockedOver = lockedCount > damageSlots(preset).length;

  return (
    <section className="setup" aria-label="세팅">
      {children}
      <div className="sec">
        <h2>특성</h2>
        <table className="stat-t">
          <thead>
            <tr>
              <th />
              <th>기본값(공용)</th>
              <th>최소</th>
              <th>최대</th>
            </tr>
          </thead>
          <tbody>
            {STATS.map((key) => (
              // 포인트가 하나도 안 가는 특성(최대 0)은 흐리게 — 제외한 각인과 같은 뜻이다.
              <tr key={key} className={preset.range[key][1] === 0 ? 'out' : ''}>
                <th scope="row">
                  <StatIcon id={key} />
                  {STAT_LABEL[key]}
                </th>
                <td>
                  <NumInput
                    label={`${STAT_LABEL[key]} 기본값`}
                    className="wide"
                    value={preset.base[key]}
                    min={0}
                    onChange={(value) => setBase(key, num(value))}
                  />
                </td>
                <td>
                  <LevelSelect
                    label={`${STAT_LABEL[key]} 포인트 최소`}
                    max={POINT_MAX}
                    value={preset.range[key][0]}
                    onChange={(low) =>
                      update((p) => ({ ...p, range: { ...p.range, [key]: [low, Math.max(low, p.range[key][1])] } }))
                    }
                  />
                </td>
                <td>
                  <LevelSelect
                    label={`${STAT_LABEL[key]} 포인트 최대`}
                    max={POINT_MAX}
                    value={preset.range[key][1]}
                    onChange={(high) =>
                      update((p) => ({ ...p, range: { ...p.range, [key]: [Math.min(high, p.range[key][0]), high] } }))
                    }
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="line">
          <span className="lbl">펫</span>
          <Seg label="펫" value={preset.pet} options={PETS} onChange={(pet) => update((p) => ({ ...p, pet }))} />
        </div>
      </div>

      <div className="sec">
        <h2>시너지</h2>
        <div className="line">
          <span className="lbl">치적</span>
          <LevelSelect
            label="치적 시너지 개수"
            max={SYNERGY_MAX}
            value={preset.buffs.synergyCount.critRate}
            onChange={(critRate) => setSynergy({ critRate })}
          />
          <span className="lbl n">개 +{preset.buffs.synergyCount.critRate * CRIT_SYNERGY}%</span>
          <span className="lbl gap">치명타 시 피해</span>
          <LevelSelect
            label="치명타 시 피해 시너지 개수"
            max={SYNERGY_MAX}
            value={preset.buffs.synergyCount.critHit}
            onChange={(critHit) => setSynergy({ critHit })}
          />
          <span className="lbl n">개 +{preset.buffs.synergyCount.critHit * CRIT_HIT_SYNERGY}%</span>
        </div>
      </div>

      <Supporters weights={preset.buffs.weights} specs={supports} setWeights={(weights) => setBuffs({ weights })} setSupport={setSupport} />

      <div className="sec">
        <h2>효과</h2>
        {/* 만찬 · 요리 · 혼돈 코어는 더하고 빼는 줄이 아니다 — 늘 맨 위에 서 있다. */}
        <div className="line">
          <span className="lbl">만찬 공이속</span>
          <Seg
            label="만찬 공이속"
            value={String(preset.buffs.feast) as '0' | '5' | '6'}
            options={FEASTS}
            onChange={(value) => setBuffs({ feast: Number(value) as Buffs['feast'] })}
          />
        </div>
        <div className="line">
          <span className="lbl">요리</span>
          <Seg label="요리" value={preset.buffs.food} options={FOOD_OPTIONS} onChange={(food) => setBuffs({ food })} />
        </div>
        <h3>
          <Hint label="혼돈 코어">
            <p>치명타와 속도가 붙은 코어만 계산합니다. 목록에서 회색인 코어는 특성과 각인의 추천을 바꾸지 않아서 계산에 넣지 않습니다.</p>
            <p>계수도 코어의 치명타와 속도만 셉니다. 코어끼리 견주는 숫자가 아닙니다.</p>
          </Hint>
        </h3>
        {CORE_SLOTS.map((slot) => (
          <CoreLine
            key={slot}
            slot={slot}
            setting={preset.cores[slot]}
            onChange={(patch) => update((p) => ({ ...p, cores: { ...p.cores, [slot]: { ...p.cores[slot], ...patch } } }))}
          />
        ))}
        {preset.rows.map((row) => {
          const change = (next: Row) => setRows((rows) => rows.map((item) => (item.id === row.id ? next : item)));
          return (
            <div key={row.id} className={`row ${row.on ? '' : 'off'}`}>
              <div className="row-h">
                <Switch label="켬" on={row.on} onChange={(on) => change({ ...row, on })} />
                <span className="kind">{ROW_KIND_LABEL[row.kind]}</span>
                <input
                  className="txt row-l"
                  aria-label="라벨"
                  placeholder="이름"
                  value={row.label}
                  onChange={(event) => change({ ...row, label: event.currentTarget.value })}
                />
                <button type="button" className="x" aria-label="삭제" onClick={() => setRows((rows) => rows.filter((item) => item.id !== row.id))}>
                  ×
                </button>
              </div>
              <RowFields row={row} change={change} />
            </div>
          );
        })}
        {preset.rows.length === 0 && <p className="hint">직업 효과처럼 특성·각인 밖에서 오는 수치를 적습니다.</p>}
        <div className="adds">
          {(['fixed', 'crit', 'speed', 'spec'] as const).map((kind) => (
            <button key={kind} type="button" className="btn" onClick={() => setRows((rows) => [...rows, newRow(kind)])}>
              + {ROW_KIND_LABEL[kind]}
            </button>
          ))}
        </div>
      </div>

      <div className="sec">
        <h2>
          각인
          {lockedOver && <small className="warn-t">고정이 칸보다 많음</small>}
        </h2>
        <div className="slots">
          <span className="lbl">칸 단계</span>
          <SlotWheel
            slots={preset.slots}
            onChange={(slot, next) => update((p) => ({ ...p, slots: p.slots.map((was, i) => (i === slot ? next : was)) as Slots }))}
          />
        </div>
        <table className="eng-t">
          <thead>
            <tr>
              <th>각인</th>
              <th>유물(공용)</th>
              <th>비중</th>
              <th>역할</th>
            </tr>
          </thead>
          <tbody>
            {GROUP_ORDER.map((group) => [
              <tr key={group} className="grp">
                <td colSpan={4}>
                  <b>{GROUP_LABEL[group].name}</b>
                  {GROUP_LABEL[group].share}
                </td>
              </tr>,
              ...ENGRAVINGS.filter((item) => item.group === group).map((item) => {
                const setting = settingOf(preset.engravings, item.id);
                return (
                  <tr key={item.id} className={isUsable(item, setting) ? '' : 'out'}>
                    <td className="name">
                      <EngravingIcon id={item.id} />
                      {item.name}
                    </td>
                    <td>
                      <LevelSelect label={`${item.name} 유물 단계`} max={BOOK_MAX} value={setting.book} onChange={(book) => setBook(item.id, book)} />
                    </td>
                    <td>
                      {hasShare(item) && (
                        <span className="pct">
                          <NumInput label={`${item.name} 비중`} min={0} max={100} value={setting.share} onChange={(share) => setEngraving(item.id, { share: num(share) })} />%
                        </span>
                      )}
                    </td>
                    <td>
                      <Seg
                        label={`${item.name} 역할`}
                        value={setting.role}
                        options={canBeCandidate(item) ? ROLES : ROLES_FIXED_ONLY}
                        onChange={(role) => setEngraving(item.id, { role })}
                      />
                    </td>
                  </tr>
                );
              }),
            ])}
          </tbody>
        </table>
      </div>

      <div className="sec">
        <h2>조건</h2>
        <div className="line">
          <span className="lbl">치적 최소</span>
          <NumInput label="치적 최소" nullable value={preset.cond.critMin} onChange={(critMin) => update((p) => ({ ...p, cond: { ...p.cond, critMin } }))} />
          <span>%</span>
          <span className="lbl gap">공속 최소</span>
          <NumInput label="공속 최소" nullable value={preset.cond.atkMin} onChange={(atkMin) => update((p) => ({ ...p, cond: { ...p.cond, atkMin } }))} />
          <span>%</span>
          <span className="lbl gap">이속 최소</span>
          <NumInput label="이속 최소" nullable value={preset.cond.moveMin} onChange={(moveMin) => update((p) => ({ ...p, cond: { ...p.cond, moveMin } }))} />
          <span>%</span>
        </div>
      </div>
    </section>
  );
}
