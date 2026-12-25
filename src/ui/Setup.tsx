import { BOOK_MAX, CRIT_HIT_SYNERGY, CRIT_SYNERGY, POINT_MAX, SLOT_COUNT, SLOT_MAX, STATS, STAT_LABEL, SUPPORTERS, SYNERGY_MAX } from '../core/constants';
import { ENGRAVINGS, GROUP_LABEL, GROUP_ORDER, canBeCandidate, hasShare, isUsable, settingOf } from '../core/engravings';
import { damageSlots } from '../core/search';
import { newId } from '../core/storage';
import type { Buffs, EngravingSetting, FixedTarget, Pet, Preset, Role, Row, Slots, SpeedSource, SpeedTarget, Stat, Supporter } from '../core/types';
import type { UpdatePreset } from './App';
import { Check, LevelSelect, NumInput, Seg, Select, Switch } from './controls';

const LINK_STATS: readonly { value: Stat; label: string }[] = STATS.map((value) => ({ value, label: STAT_LABEL[value] }));

const PETS: readonly { value: Pet; label: string }[] = [
  { value: 'auto', label: '자동' },
  { value: 'crit', label: '치명' },
  { value: 'spec', label: '특화' },
  { value: 'swift', label: '신속' },
  { value: 'prow', label: '기량' },
  { value: 'none', label: '없음' },
];

const SUPPORTER_OPTIONS: readonly { value: Supporter; label: string }[] = (
  ['none', 'party', 'eadalin', 'azakiel'] as const
).map((value) => ({ value, label: SUPPORTERS[value].label }));

/** 고른 서포터가 주는 것을 값으로만 적는다. */
function supporterText(key: Supporter): string {
  const s = SUPPORTERS[key];
  const parts: string[] = [];
  if (s.atk === s.move && s.atk > 0) parts.push(`공이속 +${s.atk}%`);
  else {
    if (s.atk > 0) parts.push(`공속 +${s.atk}%`);
    if (s.move > 0) parts.push(`이속 +${s.move}%`);
  }
  if (s.attack > 0) parts.push(`공격력 +${s.attack}%`);
  if (s.crit) parts.push('치적 시너지 9%');
  return parts.join(' · ');
}

const FEASTS: readonly { value: '0' | '5' | '6'; label: string }[] = [
  { value: '0', label: '없음' },
  { value: '5', label: '5%' },
  { value: '6', label: '6%' },
];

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
 * 연동 줄의 '쿨감을 타지 않음'. 오래 남아 알아서 때리는 소환수처럼, 쿨이 줄어도 더 자주 나가지 않는 딜이다.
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

const ROW_KIND_LABEL: Record<Row['kind'], string> = {
  fixed: '고정 수치',
  crit: '치적 연동',
  speed: '속도 연동',
  spec: '특성 연동',
};

export function Setup({
  preset,
  update,
  setBook,
}: {
  preset: Preset;
  update: UpdatePreset;
  /** 유물 단계는 프리셋이 아니라 전체의 것이라 따로 받는다. */
  setBook: (id: string, book: number) => void;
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
      <div className="sec">
        <h2>특성</h2>
        <table className="stat-t">
          <thead>
            <tr>
              <th />
              <th>기본값</th>
              <th>최소</th>
              <th>최대</th>
            </tr>
          </thead>
          <tbody>
            {STATS.map((key) => (
              <tr key={key}>
                <th scope="row">{STAT_LABEL[key]}</th>
                <td>
                  <NumInput
                    label={`${STAT_LABEL[key]} 기본값`}
                    className="wide"
                    value={preset.base[key]}
                    min={0}
                    onChange={(value) => update((p) => ({ ...p, base: { ...p.base, [key]: num(value) } }))}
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
          <Select label="펫" value={preset.pet} options={PETS} onChange={(pet) => update((p) => ({ ...p, pet }))} />
        </div>
        <div className="line">
          <span className="lbl">서포터</span>
          <Select label="서포터" value={preset.buffs.support} options={SUPPORTER_OPTIONS} onChange={(support) => setBuffs({ support })} />
          <span className="lbl n">{supporterText(preset.buffs.support)}</span>
        </div>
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
          <span className="lbl">시너지</span>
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

      <div className="sec">
        <h2>효과</h2>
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
        <div className="line">
          <span className="lbl">칸 단계</span>
          {preset.slots.map((level, slot) => (
            <LevelSelect
              key={slot}
              label={`${slot + 1}번 칸 단계`}
              max={SLOT_MAX}
              value={level}
              onChange={(next) =>
                update((p) => ({ ...p, slots: p.slots.map((was, i) => (i === slot ? next : was)) as Slots }))
              }
            />
          ))}
        </div>
        <div className="line">
          <span className="lbl">딜 아닌 각인</span>
          <LevelSelect label="딜 아닌 각인 수" max={SLOT_COUNT} value={preset.utility} onChange={(utility) => update((p) => ({ ...p, utility }))} />
          <span className="lbl">개</span>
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
                    <td className="name">{item.name}</td>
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
