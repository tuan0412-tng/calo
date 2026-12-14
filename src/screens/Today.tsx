import { Fragment, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useApp } from '../data/AppData';
import type { Day, DayMode, Entry, Macros, Meal } from '../data/types';
import { forecastDate, targetsFor, trendAt, trendSeries, weeklyRate } from '../lib/calc';
import { addDays, daysBetween, fmtDayLabel, fmtDec, fmtInt, fmtMonthPart, fmtShortDate } from '../lib/format';
import { entryMacros, sumMacros } from '../lib/portion';
import { foldVi } from '../lib/search';
import { suggestDinner, type Suggestion } from '../lib/suggest';
import { Icon } from '../ui/icons';
import { Bar, Ring } from '../ui/Meters';
import { useToast } from '../ui/Toast';
import { TrendChart } from '../ui/TrendChart';
import { useSheet } from '../ui/useSheet';
import { useViewDate } from '../ui/useViewDate';
import { mondayOf, WeekStrip } from '../ui/WeekStrip';
import { EditEntrySheet } from './EditEntrySheet';
import { WeightSheet } from './WeightSheet';

const MEALS: { meal: Meal; label: string; word: string; empty: string }[] = [
  { meal: 'lunch', label: 'Trưa', word: 'trưa', empty: 'Chưa ghi' },
  { meal: 'dinner', label: 'Tối', word: 'tối', empty: 'Chưa ghi' },
  { meal: 'extra', label: 'Phụ', word: 'phụ', empty: 'Sáng, sau tập, đồ uống' },
];
const MODES: { mode: DayMode; label: string }[] = [
  { mode: 'normal', label: 'Bình thường' },
  { mode: 'break', label: 'Tết / nghỉ diet' },
  { mode: 'drinking', label: 'Đi nhậu' },
];
/** Ngày "hôm qua" người dùng đã trả lời "Chưa đủ" — để không hỏi lại */
const ASKED_KEY = 'calo.yesterdayAnswered';
const SAVE_FAILED = 'Chưa lưu được — kiểm tra mạng rồi thử lại';

const signed = (n: number) => (n < 0 ? `−${fmtDec(-n)}` : n > 0 ? `+${fmtDec(n)}` : fmtDec(0));
const qtyText = (e: Entry) => (e.qty === 1 ? e.unitLabel : `${fmtDec(e.qty, Number.isInteger(e.qty) ? 0 : 1)} × ${e.unitLabel}`);
const entryDetail = (e: Entry) =>
  `${qtyText(e)}${e.addOns.length ? ` ${e.addOns.join(' ')}` : ''} · P ${fmtInt(e.macros.protein)} g`;
const ideaName = (s: Suggestion) => [s.food.name, ...s.addOns.map((a) => a.label)].join(' ');

function readAsked(): string | null {
  try {
    return localStorage.getItem(ASKED_KEY);
  } catch {
    return null;
  }
}

export function Today() {
  const { profile, entries, days, weights, foods, today, sync, storeKind, actions } = useApp();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const sheet = useSheet();
  const toast = useToast();
  const [quick, setQuick] = useState('');
  const [asked, setAsked] = useState(readAsked);
  const { date, minDate, isToday } = useViewDate();
  const yesterday = addDays(today, -1);

  const rows = useMemo(() => trendSeries(weights), [weights]);
  const logged = useMemo(() => new Set(entries.map((e) => e.date)), [entries]);
  const dayEntries = useMemo(() => entries.filter((e) => e.date === date), [entries, date]);
  const beer = useMemo(() => foods.find((f) => foldVi(f.name) === 'bia') ?? null, [foods]);

  if (!profile) return null;

  const t = profile.targets;
  const day: Day = days.find((d) => d.date === date) ?? { date, trained: false, complete: false, mode: 'normal' };
  const eaten = sumMacros(dayEntries.map((e) => e.macros));
  const goal = targetsFor(profile, day.mode);
  const kcalTarget = goal.kcal;
  const carbTarget = goal.carb;
  const left = kcalTarget - eaten.kcal;
  const proteinGap = Math.max(0, t.protein - eaten.protein);
  const byMeal = (m: Meal) => dayEntries.filter((e) => e.meal === m);
  const weight = weights.find((w) => w.date === date) ?? null;
  const trend = trendAt(rows, date);
  const rate = weeklyRate(rows, date);
  const dayNo = daysBetween(profile.startDate, date) + 1;
  const starter = dayEntries.length === 0 && isToday && dayNo <= 7;
  const editing = sheet.sheet === 'entry' ? entries.find((e) => e.id === sheet.id) : undefined;

  const remaining: Macros = { kcal: left, protein: proteinGap, carb: carbTarget - eaten.carb, fat: t.fat - eaten.fat };
  const ideas =
    isToday && byMeal('dinner').length === 0 && byMeal('lunch').length > 0 && left > 0
      ? suggestDinner(remaining, proteinGap, foods, {
          exclude: dayEntries.flatMap((e) => (e.foodId ? [e.foodId] : [])),
        })
      : [];

  const yEntries = entries.filter((e) => e.date === yesterday);
  const yDay = days.find((d) => d.date === yesterday);
  const askYesterday =
    isToday &&
    yesterday >= profile.startDate &&
    yEntries.length > 0 &&
    !yDay?.complete &&
    yDay?.mode !== 'break' &&
    asked !== yesterday;

  const withDate = (path: string) => (isToday ? path : `${path}${path.includes('?') ? '&' : '?'}date=${date}`);
  const pick = (d: string) => {
    const next = new URLSearchParams(params);
    if (d === today) next.delete('date');
    else next.set('date', d);
    next.delete('sheet');
    next.delete('id');
    setParams(next);
  };
  const setDay = async (target: string, patch: Partial<Omit<Day, 'date'>>) => {
    try {
      await actions.saveDay({ date: target, ...patch });
    } catch {
      toast({ message: SAVE_FAILED });
    }
  };
  const skipYesterday = () => {
    try {
      localStorage.setItem(ASKED_KEY, yesterday);
    } catch {
      /* trình duyệt chặn bộ nhớ: chỉ ẩn trong lần mở này */
    }
    setAsked(yesterday);
  };
  const addBeer = async () => {
    if (!beer) return;
    const unit = beer.units[0];
    try {
      const e = await actions.addEntry({
        date, meal: 'extra', foodId: beer.id, name: beer.name, unitLabel: unit.label, qty: 1, addOns: [],
        macros: entryMacros(unit, 1, []),
      });
      toast({
        message: `Đã thêm 1 lon bia · ${fmtInt(e.macros.kcal)} kcal`,
        actionLabel: 'Hoàn tác',
        onAction: () => void actions.deleteEntry(e.id).catch(() => toast({ message: SAVE_FAILED })),
      });
    } catch {
      toast({ message: SAVE_FAILED });
    }
  };
  const quickAdd = (e: FormEvent) => {
    e.preventDefault();
    const q = quick.trim();
    navigate(withDate(q ? `/add?q=${encodeURIComponent(q)}` : '/add'));
  };

  const title = isToday ? 'Hôm nay' : date === yesterday ? 'Hôm qua' : fmtDayLabel(date);
  // Mỗi phần không bị ngắt giữa chừng: dòng phụ chỉ xuống dòng ở dấu ·
  const subParts = [
    isToday || date === yesterday ? fmtDayLabel(date) : null,
    dayNo >= 1 && dayNo <= 7 ? `ngày ${dayNo}` : null,
  ].filter((x): x is string => x !== null);
  const syncText =
    storeKind === 'memory'
      ? 'bản demo, tải lại trang là mất dữ liệu'
      : sync.state === 'saving'
        ? 'đang lưu…'
        : sync.state === 'error'
          ? 'chưa lưu được'
          : 'đã đồng bộ';

  // Cột "Tiến độ" trên máy tính
  const trendNow = trendAt(rows, today);
  const toGoal = trendNow === null ? null : trendNow - profile.goalKg;
  const eta = trendNow === null ? null : forecastDate(trendNow, profile.goalKg, weeklyRate(rows, today), today);
  const goalText =
    toGoal === null
      ? 'chưa có số cân'
      : toGoal <= 0
        ? `đã chạm ${fmtDec(profile.goalKg)} kg`
        : `còn ${fmtDec(toGoal)} kg${eta ? ` · dự kiến ${fmtMonthPart(eta)}` : ''}`;
  const weekStart = mondayOf(date);
  const pastDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).filter(
    (d) => d < today && d >= profile.startDate,
  );
  const fedDays = pastDays.filter((d) => logged.has(d));
  const dayTotal = (d: string) => sumMacros(entries.filter((e) => e.date === d).map((e) => e.macros));
  const avg = (pick: (m: Macros) => number) =>
    fedDays.length ? fedDays.reduce((s, d) => s + pick(dayTotal(d)), 0) / fedDays.length : 0;
  const completeDays = pastDays.filter((d) => days.find((x) => x.date === d)?.complete).length;
  const weekLabel = weekStart === mondayOf(today) ? 'Tuần này' : `Tuần ${fmtShortDate(weekStart)}`;

  return (
    <div className={`today${starter ? ' is-starter' : ''}`}>
      <header className="t-title">
        <h1 className="h1">{title}</h1>
        <p className="t-date">
          {subParts.map((part, i) => (
            <Fragment key={part}>
              {i > 0 && ' · '}
              <span className="nowrap">{part}</span>
            </Fragment>
          ))}
          {!isToday && (
            <>
              {subParts.length ? ' · ' : ''}
              <Link to="/" className="link-btn">
                Về hôm nay
              </Link>
            </>
          )}
          <span className="desk-only"> · {syncText}</span>
        </p>
      </header>

      <div className="t-tools">
        {!starter && (
          <button type="button" className="t-weight" onClick={() => sheet.open('weight')}>
            {weight ? (
              <span>
                {isToday ? 'Cân sáng nay' : `Cân ngày ${fmtShortDate(date)}`} <b>{fmtDec(weight.kg)} kg</b>
              </span>
            ) : (
              <span>
                {isToday ? 'Chưa cân sáng nay' : `Chưa cân ngày ${fmtShortDate(date)}`} · <b>Nhập cân</b>
              </span>
            )}
            {trend !== null && (
              <span>
                Xu hướng <b>{fmtDec(trend)}</b>
                {rate !== null && ` · ${signed(rate)}/tuần`}
              </span>
            )}
          </button>
        )}
        <div className={`t-mode mode-select${day.mode === 'normal' ? '' : ' on'}`}>
          <select
            aria-label="Chế độ ngày"
            value={day.mode}
            onChange={(e) => void setDay(date, { mode: e.target.value as DayMode })}
          >
            {MODES.map((m) => (
              <option key={m.mode} value={m.mode}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {starter ? (
        <>
          <section className="t-budget card starter" aria-labelledby="starter-title">
            <Ring value={0} max={kcalTarget} label={`Đã ăn 0 trên ${fmtInt(kcalTarget)} kcal`}>
              <span className="ring-num">{fmtInt(kcalTarget)}</span>
              <span className="ring-label">kcal hôm nay</span>
            </Ring>
            <h2 id="starter-title" className="h2">
              Chưa ghi bữa nào
            </h2>
            <p className="muted">
              Ăn xong thì ghi ngay, mất chưa tới 30 giây. Ghi gần đúng mà đều đặn vẫn tốt hơn ghi thật chính xác rồi bỏ
              giữa chừng.
            </p>
            <Link to="/add" className="btn btn-dark btn-big">
              Ghi bữa đầu tiên
            </Link>
          </section>
          <section className="t-meals" aria-labelledby="first-week">
            <h2 id="first-week" className="h3">
              3 việc cho tuần đầu
            </h2>
            <button type="button" className="task-row" onClick={() => sheet.open('weight')}>
              <span>Cân mỗi sáng</span>
              <span className="muted">{weight ? `Đã cân ${fmtDec(weight.kg)} kg ✓` : 'Nhập cân ›'}</span>
            </button>
            <Link className="task-row" to={riceLink(foods)}>
              <span>Cân 1 lần chén cơm của bạn</span>
              <span className="muted">Tạo khẩu phần ›</span>
            </Link>
            <Link className="task-row" to="/library">
              <span>Lưu 3 bữa quen nhất</span>
              <span className="muted">Kho món ›</span>
            </Link>
            <p className="small muted centered">Từ tuần thứ 3, app có đủ dữ liệu để tự chỉnh mục tiêu cho bạn.</p>
          </section>
        </>
      ) : (
        <>
          <section className="t-budget card" aria-labelledby="budget-title">
            <h2 id="budget-title" className="h3 sec-title">
              Ngân sách
            </h2>
            <div className="budget-top">
              <Ring
                value={eaten.kcal}
                max={kcalTarget}
                over={left < 0}
                label={`Đã ăn ${fmtInt(eaten.kcal)} trên ${fmtInt(kcalTarget)} kcal`}
              >
                {left >= 0 ? (
                  <>
                    <span className="ring-num">{fmtInt(left)}</span>
                    <span className="ring-label">kcal còn lại</span>
                  </>
                ) : (
                  <>
                    <span className="ring-num danger">Vượt {fmtInt(-left)}</span>
                    <span className="ring-label">kcal</span>
                  </>
                )}
              </Ring>
              <div className="budget-side">
                <div>
                  <div className="small muted">{day.mode === 'break' ? 'Mục tiêu · duy trì' : 'Mục tiêu'}</div>
                  <b>{fmtInt(kcalTarget)} kcal</b>
                </div>
                <div>
                  <div className="small muted">Đã ăn</div>
                  <b>{fmtInt(eaten.kcal)} kcal</b>
                </div>
                <button
                  type="button"
                  className="chip-toggle"
                  aria-pressed={day.trained}
                  onClick={() => void setDay(date, { trained: !day.trained })}
                >
                  <Icon name="dumbbell" size={14} />
                  Có tập
                </button>
              </div>
            </div>
            {day.mode === 'break' && (
              <p className="note">Tết / nghỉ diet: ăn mức duy trì, ngày này không tính vào việc tự chỉnh mục tiêu.</p>
            )}
            <div className="stack-sm">
              <div className="protein-line">
                <span className="h3">Protein</span>
                <span>
                  <span>
                    {fmtInt(eaten.protein)} / {fmtInt(t.protein)} g
                  </span>
                  {' · '}
                  {proteinGap > 0 ? (
                    <span className="protein strong">thiếu {fmtInt(proteinGap)} g</span>
                  ) : (
                    <span className="ok strong">đủ rồi</span>
                  )}
                </span>
              </div>
              <Bar value={eaten.protein} max={t.protein} kind="protein big" />
            </div>
            <div className="macro-small">
              <div>
                <span>
                  Carb {fmtInt(eaten.carb)} / {fmtInt(carbTarget)} g
                </span>
                <Bar value={eaten.carb} max={carbTarget} kind="thin mute" />
              </div>
              <div>
                <span>
                  Fat {fmtInt(eaten.fat)} / {fmtInt(t.fat)} g
                </span>
                <Bar value={eaten.fat} max={t.fat} kind="thin mute" />
              </div>
            </div>
          </section>

          <section className="t-meals" aria-labelledby="meals-title">
            <h2 id="meals-title" className="h3 sec-title">
              Bữa ăn
            </h2>
            <form className="quick-add desk-only" onSubmit={quickAdd}>
              <Icon name="plus" size={18} />
              <input
                aria-label="Thêm nhanh"
                placeholder="Gõ món, vd: pho bo tai, Enter để thêm"
                value={quick}
                onChange={(e) => setQuick(e.target.value)}
              />
            </form>
            {day.mode === 'drinking' && (
              <div className="drink">
                <div>
                  <b>Đi nhậu</b>
                  <div className="small">
                    {beer
                      ? `${fmtInt(dayEntries.filter((e) => e.foodId === beer.id).reduce((s, e) => s + e.qty, 0))} lon · mồi ghi vào bữa Phụ`
                      : 'Ghi bia và mồi vào bữa Phụ'}
                  </div>
                </div>
                {beer ? (
                  <button type="button" className="btn btn-dark btn-small" onClick={() => void addBeer()}>
                    + 1 lon bia
                  </button>
                ) : (
                  <Link className="btn btn-dark btn-small" to={withDate('/add?meal=extra&q=bia')}>
                    Ghi bia
                  </Link>
                )}
              </div>
            )}
            {MEALS.map(({ meal, label, word, empty }) => {
              const list = byMeal(meal);
              const total = sumMacros(list.map((e) => e.macros)).kcal;
              const showIdeas = meal === 'dinner' && list.length === 0 && ideas.length > 0;
              return (
                <section key={meal} className={`meal${meal === 'extra' && list.length === 0 ? ' faint' : ''}`} aria-labelledby={`meal-${meal}`}>
                  <div className="meal-head">
                    <h3 id={`meal-${meal}`} className="meal-label">
                      {label}
                    </h3>
                    {list.length > 1 && <span className="small muted num">{fmtInt(total)} kcal</span>}
                    <Link className="icon-btn dark small" to={withDate(`/add?meal=${meal}`)} aria-label={`Thêm món vào bữa ${word}`}>
                      <Icon name="plus" size={18} />
                    </Link>
                  </div>
                  {list.length > 0 ? (
                    <ul className="meal-list">
                      {list.map((e) => (
                        <li key={e.id}>
                          <button type="button" className="entry-row" onClick={() => sheet.open('entry', { id: e.id })}>
                            <span className="grow">
                              <span className="entry-name">{e.name}</span>
                              <span className="sub">{entryDetail(e)}</span>
                            </span>
                            <b className="num">{fmtInt(e.macros.kcal)}</b>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : showIdeas ? (
                    <div className="ideas">
                      <p className="small protein">Gợi ý vừa ngân sách</p>
                      <ul>
                        {ideas.map((s) => (
                          <li key={s.food.id}>
                            <Link
                              className="idea-row"
                              to={`/add?meal=dinner&food=${encodeURIComponent(s.food.id)}${s.addOns
                                .map((a) => `&addon=${encodeURIComponent(a.label)}`)
                                .join('')}`}
                            >
                              <span>{ideaName(s)}</span>
                              <span className="num">
                                {fmtInt(s.macros.kcal)} · P {fmtInt(s.macros.protein)}
                              </span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p className="meal-empty">{empty}</p>
                  )}
                </section>
              );
            })}
          </section>

          <div className="t-done">
            {askYesterday && (
              <div className="ask">
                <span>
                  Hôm qua ({fmtInt(sumMacros(yEntries.map((e) => e.macros)).kcal)} kcal) log đủ chưa?
                </span>
                <span className="row gap">
                  <button type="button" className="btn btn-dark btn-small" onClick={() => void setDay(yesterday, { complete: true })}>
                    Đủ rồi
                  </button>
                  <button type="button" className="btn btn-light btn-small" onClick={skipYesterday}>
                    Chưa đủ
                  </button>
                </span>
              </div>
            )}
            <label className="check done-check">
              <input
                type="checkbox"
                checked={day.complete}
                onChange={(e) => void setDay(date, { complete: e.target.checked })}
              />
              {isToday ? 'Hôm nay log đủ' : 'Ngày này log đủ'}
            </label>
            <p className="small muted">Chỉ những ngày log đủ mới được dùng khi app tự chỉnh mục tiêu.</p>
          </div>
        </>
      )}

      <div className="t-progress">
        <div className="desk-only progress-head">
          <h2 className="h3">Tiến độ</h2>
          <span className="small muted">{goalText}</span>
        </div>
        <div className="desk-only">
          <TrendChart rows={rows} from={addDays(today, -20) > profile.startDate ? addDays(today, -20) : profile.startDate} to={today} />
        </div>
        {dayNo !== 1 && <WeekStrip date={date} today={today} minDate={minDate} logged={logged} onPick={pick} />}
        <p className="desk-only week-sum">
          {fedDays.length ? (
            <>
              {weekLabel}: TB <b>{fmtInt(avg((m) => m.kcal))} kcal</b> · protein <b>{fmtInt(avg((m) => m.protein))} g</b> ·
              log đủ{' '}
              <b>
                {completeDays}/{pastDays.length} ngày
              </b>
            </>
          ) : (
            `${weekLabel}: tuần mới bắt đầu, chưa có số trung bình.`
          )}
        </p>
      </div>

      {sheet.sheet === 'weight' && <WeightSheet date={date} onClose={sheet.close} />}
      {editing && <EditEntrySheet key={editing.id} entry={editing} onClose={sheet.close} />}
    </div>
  );
}

function riceLink(foods: { id: string; name: string }[]): string {
  const rice = foods.find((f) => foldVi(f.name) === 'com trang');
  return rice ? `/library/${rice.id}` : '/library/new';
}
