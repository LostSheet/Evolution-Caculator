import { BOOK_MAX, POINT_MAX, POINT_TOTAL, SLOT_COUNT, SLOT_MAX, STATS, STAT_LABEL } from '../core/constants';
import { directionFits, engravingName } from '../core/engravings';
import { newId } from '../core/storage';
import type { Current, Direction, FixedTarget, Owned, Pet, Preset, Role, Row, Slots, SpeedSource, SpeedTarget, Stat } from '../core/types';
import type { UpdatePreset } from './App';
import { EngravingPicker, LevelSelect, NumInput, Seg, Select, Switch } from './controls';

const PETS: readonly { value: Pet; label: string }[] = [
  { value: 'auto', label: '자동' },
  { value: 'crit', label: '치명' },
  { value: 'spec', label: '특화' },
  { value: 'swift', label: '신속' },
  { value: 'prow', label: '기량' },
  { value: 'none', label: '없음' },
];

const CURRENT_PETS: readonly { value: Stat | 'none'; label: string }[] = [
  { value: 'crit', label: '치명' },
  { value: 'spec', label: '특화' },
  { value: 'swift', label: '신속' },
  { value: 'prow', label: '기량' },
  { value: 'none', label: '없음' },
];

const DIRECTIONS: readonly { value: Direction; label: string }[] = [
  { value: 'none', label: '비방향' },
  { value: 'back', label: '백' },
  { value: 'head', label: '헤드' },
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

/** 일부로 바꿀 때 처음 적혀 있는 딜 비중. 0이면 줄이 아무 일도 안 해서 헷갈린다. */
const FIRST_SHARE = 30;

const num = (value: number | null): number => value ?? 0;

function newRow(kind: Row['kind']): Row {
  const head = { id: newId(), on: true, label: '' };
  if (kind === 'fixed') return { ...head, kind, target: 'critRate', value: 0 };
  if (kind === 'crit') return { ...head, kind, bonus: 0, share: null, atCrit: 100 };
  if (kind === 'speed') return { ...head, kind, source: 'atkSpeed', ratio: 0, target: 'critDamage' };
  return { ...head, kind, bonus: 0, atSpec: 1676, share: null };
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
      </>
    );
  }
  return (
    <>
      <div className="row-f">
        <span>특화</span>
        <NumInput label="기준 특화" className="wide" value={row.atSpec} min={0} onChange={(atSpec) => change({ ...row, atSpec: num(atSpec) })} />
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
    </>
  );
}

const ROW_KIND_LABEL: Record<Row['kind'], string> = {
  fixed: '고정 수치',
  crit: '치적 연동',
  speed: '속도 연동',
  spec: '특화 연동',
};

function firstCurrent(preset: Preset): Current {
  // 범위 안에서 합 32가 되는 무난한 배분으로 시작한다.
  const spec = preset.range.spec[0];
  const rest = POINT_TOTAL - spec;
  const crit = Math.min(POINT_MAX, rest);
  const swift = Math.min(POINT_MAX, Math.floor((rest - crit) / 2));
  return { points: { crit, spec, swift, prow: rest - crit - swift }, pet: 'none', picks: [] };
}

export function Setup({ preset, update }: { preset: Preset; update: UpdatePreset }) {
  const setRows = (change: (rows: Row[]) => Row[]) => update((p) => ({ ...p, rows: change(p.rows) }));
  const setOwned = (change: (list: Owned[]) => Owned[]) =>
    update((p) => {
      const engravings = change(p.engravings);
      // 목록에서 사라진 각인은 지금 세팅에서도 뺀다.
      const kept = new Set(engravings.map((item) => item.id));
      const current = p.current ? { ...p.current, picks: p.current.picks.filter((pick) => kept.has(pick.id)) } : null;
      return { ...p, engravings, current };
    });
  const setCurrent = (change: (current: Current) => Current) =>
    update((p) => (p.current ? { ...p, current: change(p.current) } : p));

  const taken = new Set(preset.engravings.map((item) => item.id));
  const lockedCount = preset.engravings.filter(
    (item) => item.role === 'locked' && directionFits(item.id, preset.direction),
  ).length;

  const current = preset.current;
  const currentSum = current ? STATS.reduce((sum, key) => sum + current.points[key], 0) : 0;

  return (
    <section className="setup" aria-label="세팅">
      <div className="sec">
        <h2>특성</h2>
        <table className="stat-t">
          <thead>
            <tr>
              <th />
              <th>기본값</th>
              <th>포인트 최소</th>
              <th>포인트 최대</th>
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
          <span className="lbl gap">공격 방향</span>
          <Seg label="공격 방향" value={preset.direction} options={DIRECTIONS} onChange={(direction) => update((p) => ({ ...p, direction }))} />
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
        {preset.rows.length === 0 && <p className="hint">치명타 시너지처럼 특성·각인 밖에서 오는 수치를 적습니다.</p>}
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
          {lockedCount > SLOT_COUNT && <small className="warn-t">고정 5개 초과</small>}
        </h2>
        <div className="line">
          <span className="lbl">칸 단계</span>
          {preset.slots.map((level, index) => (
            <LevelSelect
              key={index}
              label={`${index + 1}번 칸 단계`}
              max={SLOT_MAX}
              value={level}
              onChange={(next) =>
                update((p) => ({ ...p, slots: p.slots.map((was, i) => (i === index ? next : was)) as Slots }))
              }
            />
          ))}
        </div>
        {preset.engravings.length > 0 && (
          <div className="own-h">
            <span>각인</span>
            <span className="c-book">유물 단계</span>
            <span className="c-role">역할</span>
          </div>
        )}
        {preset.engravings.map((item) => {
          const change = (next: Owned) => setOwned((list) => list.map((was) => (was.id === item.id ? next : was)));
          const fits = directionFits(item.id, preset.direction);
          return (
            <div key={item.id} className={`own ${fits ? '' : 'dim'} ${item.role === 'excluded' ? 'out' : ''}`}>
              <EngravingPicker value={item.id} taken={taken} placeholder="" onChange={(id) => change({ ...item, id })} />
              <LevelSelect label="유물 단계" max={BOOK_MAX} value={item.book} onChange={(book) => change({ ...item, book })} />
              <Seg label="역할" value={item.role} options={ROLES} onChange={(role) => change({ ...item, role })} />
              <button type="button" className="x" aria-label="삭제" onClick={() => setOwned((list) => list.filter((was) => was.id !== item.id))}>
                ×
              </button>
            </div>
          );
        })}
        {taken.has('mp-efficiency-increase') && (
          <div className="line">
            <span className="lbl">마나 스킬 딜 비중</span>
            <NumInput
              label="마나 스킬 딜 비중"
              min={0}
              max={100}
              value={preset.manaShare}
              onChange={(value) => update((p) => ({ ...p, manaShare: num(value) }))}
            />
            <span>%</span>
          </div>
        )}
        <div className="adds">
          <EngravingPicker
            value={null}
            taken={taken}
            placeholder="각인 추가"
            onChange={(id) => setOwned((list) => [...list, { id, book: BOOK_MAX, role: 'candidate' }])}
          />
        </div>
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

      <div className="sec">
        <h2>
          <Switch
            label="지금 세팅"
            on={current != null}
            onChange={(on) => update((p) => ({ ...p, current: on ? firstCurrent(p) : null }))}
          />
          지금 세팅
          {current && currentSum !== POINT_TOTAL && (
            <small className="warn-t n">
              합 {currentSum} / {POINT_TOTAL}
            </small>
          )}
        </h2>
        {current && (
          <>
            <div className="line">
              {STATS.map((key) => (
                <span key={key} className="pt">
                  <span className="lbl">{STAT_LABEL[key]}</span>
                  <NumInput
                    label={`지금 ${STAT_LABEL[key]} 포인트`}
                    integer
                    min={0}
                    max={POINT_MAX}
                    value={current.points[key]}
                    onChange={(value) => setCurrent((c) => ({ ...c, points: { ...c.points, [key]: num(value) } }))}
                  />
                </span>
              ))}
              <span className="lbl gap">펫</span>
              <Select label="지금 펫" value={current.pet} options={CURRENT_PETS} onChange={(pet) => setCurrent((c) => ({ ...c, pet }))} />
            </div>
            {preset.slots.map((level, slot) => {
              const here = current.picks.find((pick) => pick.slot === slot)?.id ?? '';
              const elsewhere = new Set(current.picks.filter((pick) => pick.slot !== slot).map((pick) => pick.id));
              const options = [
                { value: '', label: '—' },
                ...preset.engravings
                  .filter((item) => !elsewhere.has(item.id))
                  .map((item) => ({ value: item.id, label: engravingName(item.id) })),
              ];
              return (
                <div key={slot} className="line cur">
                  <span className="lbl n">
                    {slot + 1}번 칸 · {level}단계
                  </span>
                  <Select
                    label={`${slot + 1}번 칸의 각인`}
                    value={here}
                    options={options}
                    onChange={(id) =>
                      setCurrent((c) => {
                        const picks = c.picks.filter((pick) => pick.slot !== slot);
                        return { ...c, picks: id ? [...picks, { id, slot }] : picks };
                      })
                    }
                  />
                </div>
              );
            })}
          </>
        )}
      </div>
    </section>
  );
}
