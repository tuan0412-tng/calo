import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type MutableRefObject } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useApp } from '../data/AppData';
import { INGREDIENTS, ingredientForLibrary, ingredientsNotIn, isIngredientId } from '../data/ingredients';
import type { Food, Macros, Meal, NewEntry } from '../data/types';
import { targetsFor } from '../lib/calc';
import { addDays, defaultMeal, fmtDayLabel, fmtInt, fmtShortDate, parseViNumber } from '../lib/format';
import { defaultUnit, entryMacros, sumMacros, unitText } from '../lib/portion';
import { foldVi, searchFoods } from '../lib/search';
import { ErrorNote } from '../ui/ErrorNote';
import { TRUST_LABEL } from '../ui/labels';
import { Icon } from '../ui/icons';
import { Bar, MacroRow } from '../ui/Meters';
import { ServingPicker } from '../ui/ServingPicker';
import { useToast } from '../ui/Toast';
import { useViewDate } from '../ui/useViewDate';

type Tab = 'recent' | 'fav' | 'combo' | 'quick';
const TABS: { tab: Tab; label: string }[] = [
  { tab: 'recent', label: 'Gần đây' },
  { tab: 'fav', label: 'Yêu thích' },
  { tab: 'combo', label: 'Bữa quen' },
  { tab: 'quick', label: 'Gõ nhanh' },
];
const MEALS: { meal: Meal; label: string; word: string }[] = [
  { meal: 'lunch', label: 'Trưa', word: 'trưa' },
  { meal: 'dinner', label: 'Tối', word: 'tối' },
  { meal: 'extra', label: 'Phụ', word: 'phụ' },
];
const SAVE_FAILED = 'Chưa lưu được — kiểm tra mạng rồi thử lại';
const isMeal = (s: string | null): s is Meal => s === 'lunch' || s === 'dinner' || s === 'extra';
const optionUnit = (f: Food) => {
  const u = defaultUnit(f);
  return u ? unitText(u) : '';
};
const MOBILE = '(max-width: 899.98px)';

/**
 * Điện thoại: ô tìm và Trưa/Tối/Phụ nằm dưới đáy. Khi bàn phím mở (iOS không co màn hình lại),
 * --kb là chiều cao bàn phím để thanh dưới nâng lên ngay trên bàn phím.
 */
function useKeyboardInset() {
  useEffect(() => {
    const vv = window.visualViewport;
    const root = document.documentElement.style;
    if (!vv) return;
    const set = () => root.setProperty('--kb', `${Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))}px`);
    set();
    vv.addEventListener('resize', set);
    vv.addEventListener('scroll', set);
    return () => {
      vv.removeEventListener('resize', set);
      vv.removeEventListener('scroll', set);
      root.removeProperty('--kb');
    };
  }, []);
}

export function AddFood() {
  const { profile, foods, entries, days, now, actions } = useApp();
  const { date, isToday } = useViewDate();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();

  const [meal, setMeal] = useState<Meal>(() => {
    const m = params.get('meal');
    return isMeal(m) ? m : defaultMeal(now());
  });
  const [q, setQ] = useState(() => params.get('q') ?? '');
  const [tab, setTab] = useState<Tab>('recent');
  const linkedFood = params.get('food');
  const linkedAddOns = params.getAll('addon');
  // Tìm cả trong nguyên liệu sống có sẵn (thịt, rau…) mà kho chưa có
  const pool = useMemo(() => [...foods, ...ingredientsNotIn(foods)], [foods]);
  const foodsRef = useRef(foods);
  foodsRef.current = foods;
  const [picked, setPicked] = useState<string | null>(() => {
    if (linkedFood) return linkedFood;
    const first = params.get('q')?.trim() ? searchFoods(pool, params.get('q')!, 1)[0] : undefined;
    return first?.id ?? null;
  });
  const [retry, setRetry] = useState<(() => void) | null>(null);
  useKeyboardInset();
  const saveRef = useRef<(() => void) | null>(null);

  const query = q.trim();
  // Tạo món mới từ đây: lưu xong quay lại đúng bữa, đúng ngày, món mới được chọn sẵn
  const addressNow = `/add?${new URLSearchParams({ meal, ...(isToday ? {} : { date }), ...(query ? { q: query } : {}) })}`;
  const createLink = `/library/new?${new URLSearchParams({ ...(query ? { name: query } : {}), back: addressNow })}`;
  const list = useMemo(() => {
    if (query) return searchFoods(pool, query, 20);
    if (tab === 'fav') return foods.filter((f) => f.favorite);
    if (tab === 'combo') return foods.filter((f) => f.isCombo);
    if (tab === 'quick') return [];
    const recent = foods
      .filter((f) => f.lastEatenAt)
      .sort((a, b) => (b.lastEatenAt ?? '').localeCompare(a.lastEatenAt ?? ''));
    return recent.length ? recent.slice(0, 20) : [...foods].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [foods, pool, query, tab]);

  if (!profile) return null;

  const food = foods.find((f) => f.id === picked) ?? INGREDIENTS.find((f) => f.id === picked) ?? null;
  const mealInfo = MEALS.find((m) => m.meal === meal)!;
  const back = isToday ? '/' : `/?date=${date}`;
  const dayEntries = entries.filter((e) => e.date === date);
  const eaten = sumMacros(dayEntries.map((e) => e.macros));
  const goal = targetsFor(profile, days.find((d) => d.date === date)?.mode ?? 'normal');
  const combos = foods.filter((f) => f.isCombo && f.units[0]);
  const yesterday = addDays(date, -1);
  const yWord = isToday ? 'hôm qua' : `ngày ${fmtShortDate(yesterday)}`;
  const yMeal = entries.filter((e) => e.date === yesterday && e.meal === meal);
  const yAll = entries.filter((e) => e.date === yesterday);

  /** Lưu xong: về màn Hôm nay (của ngày đó), kèm nút Hoàn tác */
  const done = (message: string, ids: string[]) => {
    toast({
      message,
      actionLabel: 'Hoàn tác',
      onAction: () => {
        Promise.all(ids.map((id) => actions.deleteEntry(id))).catch(() => toast({ message: SAVE_FAILED }));
      },
    });
    navigate(back, { replace: true });
  };
  /** Nguyên liệu có sẵn: chép vào kho lần đầu ghi (có rồi thì dùng lại, kể cả khi lưu lần trước bị lỗi) */
  const inLibrary = async (f: Food, patch: Partial<Food> = {}): Promise<Food> => {
    if (!isIngredientId(f.id)) return f;
    const have = foodsRef.current.find((x) => foldVi(x.name) === foldVi(f.name));
    return have ?? (await actions.saveFood(ingredientForLibrary(f, patch)));
  };
  const addOne = async (n: NewEntry) => {
    const e = await actions.addEntry(n);
    done(`Đã lưu vào bữa ${mealInfo.label} · ${fmtInt(e.macros.kcal)} kcal`, [e.id]);
  };
  const oneTap = async (f: Food) => {
    setRetry(null);
    const unit = f.units[0];
    try {
      await addOne({ date, meal, foodId: f.id, name: f.name, unitLabel: unit.label, qty: 1, addOns: [], macros: entryMacros(unit, 1, []) });
    } catch {
      setRetry(() => () => void oneTap(f));
    }
  };
  const copy = async (what: Meal | 'all') => {
    setRetry(null);
    try {
      const copied = await actions.copyMeal(yesterday, what, date);
      done(`Đã chép ${copied.length} món từ ${yWord}`, copied.map((e) => e.id));
    } catch {
      setRetry(() => () => void copy(what));
    }
  };
  const quickSave = (kcal: number, protein: number, name: string) =>
    addOne({
      date, meal, foodId: null, name: name || 'Nhập nhanh', unitLabel: '1 phần', qty: 1, addOns: [],
      macros: { kcal, protein, carb: 0, fat: 0 },
    });

  const pick = (id: string, scroll: boolean) => {
    setPicked(id);
    if (scroll && window.matchMedia?.(MOBILE).matches) {
      requestAnimationFrame(() => document.getElementById('food-detail')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }));
    }
  };
  const onSearch = (v: string) => {
    setQ(v);
    if (tab === 'quick') setTab('recent');
    if (!v.trim()) return; // xoá ô tìm: giữ món đang chọn
    setPicked(searchFoods(pool, v, 1)[0]?.id ?? null);
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!list.length) return;
      e.preventDefault();
      const i = list.findIndex((f) => f.id === picked);
      const next = e.key === 'ArrowDown' ? Math.min(list.length - 1, i + 1) : Math.max(0, i - 1);
      setPicked(list[next].id);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      saveRef.current?.();
    }
  };

  const showQuick = tab === 'quick' && !query;
  return (
    <div className="add">
      <div className="a-top">
        <header className="a-head">
          <Link to={back} className="icon-btn a-close mob-only" aria-label="Đóng">
            <Icon name="close" size={18} />
          </Link>
          <div className="a-title">
            <h1 className="h1 sec-title">Thêm món</h1>
            <p className="a-sub">
              {fmtDayLabel(date)}
              <span className="desk-only"> · thêm vào bữa {mealInfo.label}</span>
            </p>
          </div>
          <div className="seg a-meals" role="group" aria-label="Thêm vào bữa">
            {MEALS.map((m) => (
              <button key={m.meal} type="button" aria-pressed={meal === m.meal} onClick={() => setMeal(m.meal)}>
                {m.label}
              </button>
            ))}
          </div>
        </header>

        <section className="a-pick" aria-label="Chọn món">
          <label className="search a-search">
            <Icon name="search" size={18} />
            <input
              type="search"
              aria-label="Tìm món"
              placeholder="Tìm món, không cần gõ dấu"
              autoComplete="off"
              value={q}
              onChange={(e) => onSearch(e.target.value)}
              onKeyDown={onKey}
              aria-controls="food-list"
              aria-activedescendant={picked && list.some((f) => f.id === picked) ? `opt-${picked}` : undefined}
            />
            {q.trim() && <span className="desk-only small muted nowrap">↑↓ chọn · Enter thêm</span>}
          </label>
          <div className="tabs" role="tablist" aria-label="Danh sách món">
            {TABS.map((t) => (
              <button
                key={t.tab}
                type="button"
                role="tab"
                aria-selected={!query && tab === t.tab}
                onClick={() => {
                  setTab(t.tab);
                  setQ('');
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
          {retry && (
            <ErrorNote
              onRetry={() => {
                const again = retry;
                setRetry(null);
                again();
              }}
            />
          )}
          {showQuick ? (
            <QuickEntry onSave={quickSave} />
          ) : list.length > 0 ? (
            <ul id="food-list" className="food-list" role="listbox" aria-label="Kết quả">
              {list.map((f) => (
                <li
                  key={f.id}
                  id={`opt-${f.id}`}
                  role="option"
                  aria-selected={f.id === picked}
                  className="food-opt"
                  onClick={() => pick(f.id, true)}
                >
                  <span className="grow">
                    <span className="food-name">{f.name}</span>
                    <span className="sub">
                      {optionUnit(f)} · {TRUST_LABEL[f.trust]}
                    </span>
                  </span>
                  <span className="end">
                    <b className="num">{fmtInt(defaultUnit(f)?.macros.kcal ?? 0)}</b>
                    <span className="sub">P {fmtInt(defaultUnit(f)?.macros.protein ?? 0)}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="a-none">
              {query
                ? `Không thấy “${query}”. Thử gõ ngắn hơn, hoặc dùng Gõ nhanh.`
                : tab === 'fav'
                  ? 'Chưa có món yêu thích. Bấm ★ ở món bạn hay ăn.'
                  : 'Chưa có bữa quen. Tạo trong Kho món.'}
            </p>
          )}
          {!query && !showQuick && (combos.length > 0 || yMeal.length > 0 || yAll.length > 0) && (
            <div className="one-tap">
              <span className="small strong">Bữa quen · 1 chạm</span>
              <div className="pills">
                {combos.map((f) => (
                  <button key={f.id} type="button" className="pill" onClick={() => void oneTap(f)}>
                    {f.name} · {fmtInt(f.units[0].macros.kcal)}
                  </button>
                ))}
                {yMeal.length > 0 && (
                  <button type="button" className="pill" onClick={() => void copy(meal)}>
                    Chép bữa {mealInfo.word} {yWord}
                  </button>
                )}
                {yAll.length > 0 && (
                  <button type="button" className="pill" onClick={() => void copy('all')}>
                    Chép cả ngày {yWord}
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {food ? (
        <Detail
          key={food.id}
          food={food}
          mealLabel={mealInfo.label}
          eaten={eaten}
          goal={goal}
          initialAddOns={food.id === linkedFood ? linkedAddOns : []}
          saveRef={saveRef}
          onSave={async (n) => {
            const f = await inLibrary(food);
            await addOne({ ...n, foodId: f.id, date, meal });
          }}
          onFavorite={() =>
            void (isIngredientId(food.id)
              ? inLibrary(food, { favorite: true }).then((f) => setPicked(f.id))
              : actions.saveFood({ ...food, favorite: !food.favorite })
            ).catch(() => toast({ message: SAVE_FAILED }))
          }
        />
      ) : (
        <section className="a-detail a-empty" id="food-detail">
          <p className="muted">
            Chọn một món trong danh sách, hoặc gõ để tìm. Không có trong kho?{' '}
            <button type="button" className="link-btn" onClick={() => setTab('quick')}>
              Gõ nhanh kcal
            </button>{' '}
            hoặc{' '}
            <Link to={createLink} state={{ inApp: true }} className="link-btn">
              tạo món mới
            </Link>
            .
          </p>
        </section>
      )}
    </div>
  );
}

function Detail({ food, mealLabel, eaten, goal, initialAddOns, saveRef, onSave, onFavorite }: {
  food: Food;
  mealLabel: string;
  eaten: Macros;
  goal: Macros;
  initialAddOns: string[];
  saveRef: MutableRefObject<(() => void) | null>;
  onSave: (n: Omit<NewEntry, 'date' | 'meal'>) => Promise<void>;
  onFavorite: () => void;
}) {
  const [unitId, setUnitId] = useState(defaultUnit(food)?.id ?? '');
  const unit = food.units.find((u) => u.id === unitId) ?? defaultUnit(food);
  const [qty, setQty] = useState<number | null>(1);
  const [chosen, setChosen] = useState<string[]>(() => initialAddOns.filter((l) => food.addOns.some((a) => a.label === l)));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const valid = !!unit && qty !== null && qty > 0 && qty <= 20;
  const addOns = food.addOns.filter((a) => chosen.includes(a.label));
  const macros = unit ? entryMacros(unit, valid ? qty : 0, addOns) : { kcal: 0, protein: 0, carb: 0, fat: 0 };
  const leftBefore = goal.kcal - eaten.kcal;
  const leftAfter = leftBefore - macros.kcal;
  const proteinAfter = eaten.protein + macros.protein;
  const gapAfter = goal.protein - proteinAfter;

  const save = async () => {
    if (!valid || busy || !unit) return;
    setBusy(true);
    setFailed(false);
    try {
      await onSave({ foodId: food.id, name: food.name, unitLabel: unit.label, qty, addOns: addOns.map((a) => a.label), macros });
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };
  useEffect(() => {
    saveRef.current = () => void save();
    return () => {
      saveRef.current = null;
    };
  });

  const toggle = (label: string) =>
    setChosen((c) => (c.includes(label) ? c.filter((x) => x !== label) : [...c, label]));

  return (
    <>
      <section className="a-detail" id="food-detail" aria-labelledby="food-title">
        <div className="detail-head">
          <span className={`tag ${food.trust}`}>{TRUST_LABEL[food.trust]}</span>
          <div className="row gap">
            <h2 id="food-title" className="detail-name grow">
              {food.name}
            </h2>
            <button
              type="button"
              className={`icon-btn light small fav${food.favorite ? ' on' : ''}`}
              aria-label="Yêu thích"
              aria-pressed={food.favorite}
              onClick={onFavorite}
            >
              <Icon name="star" size={18} />
            </button>
          </div>
          {unit && (
            <span className="muted">
              {unit.label}
              {unit.grams && !unit.label.startsWith(`${fmtInt(unit.grams)} g`) ? ` ≈ ${fmtInt(unit.grams)} g` : ''}
            </span>
          )}
        </div>
        {food.units.length > 1 && (
          <div className="stack-sm">
            <span className="small muted">Đơn vị</span>
            <div className="pills" role="group" aria-label="Đơn vị">
              {food.units.map((u) => (
                <button key={u.id} type="button" className="pill" aria-pressed={u.id === unit?.id} onClick={() => setUnitId(u.id)}>
                  {u.label}
                </button>
              ))}
            </div>
          </div>
        )}
        <ServingPicker qty={qty} onChange={setQty} gramsPerUnit={unit?.grams ?? null} />
        {food.addOns.length > 0 && (
          <div className="stack-sm">
            <span className="small muted">Thêm / calo ẩn</span>
            <div className="pills">
              {food.addOns.map((a) => (
                <button
                  key={a.label}
                  type="button"
                  className="addon"
                  aria-pressed={chosen.includes(a.label)}
                  onClick={() => toggle(a.label)}
                >
                  {a.label} · {fmtInt(a.macros.kcal)}
                </button>
              ))}
            </div>
          </div>
        )}
        <MacroRow m={macros} />
        <p className="after mob-only">
          Sau bữa này:{' '}
          {leftAfter >= 0 ? (
            <>
              còn <b>{fmtInt(leftAfter)} kcal</b>
            </>
          ) : (
            <>
              vượt <b className="danger">{fmtInt(-leftAfter)} kcal</b>
            </>
          )}{' '}
          · protein{' '}
          <b>
            {fmtInt(proteinAfter)} / {fmtInt(goal.protein)} g
          </b>
        </p>
        {failed && <ErrorNote onRetry={() => void save()} />}
        <button type="button" className="btn btn-dark btn-big btn-block" disabled={!valid || busy} onClick={() => void save()}>
          Lưu vào bữa {mealLabel} <span className="save-kcal">{fmtInt(macros.kcal)} kcal</span>
        </button>
      </section>

      <section className="a-side desk-only" aria-labelledby="after-title">
        <h2 id="after-title" className="h3">
          Sau bữa này
        </h2>
        <div className="row between">
          <span>Calo còn lại</span>
          <span>
            <s className="muted">{fmtInt(leftBefore)}</s> →{' '}
            <b className={leftAfter < 0 ? 'danger' : ''}>
              {leftAfter >= 0 ? `${fmtInt(leftAfter)} kcal` : `vượt ${fmtInt(-leftAfter)} kcal`}
            </b>
          </span>
        </div>
        <Bar value={eaten.kcal + macros.kcal} max={goal.kcal} kind={leftAfter < 0 ? 'over' : ''} />
        <div className="row between">
          <span>Protein</span>
          <span>
            {fmtInt(eaten.protein)} →{' '}
            <b className="protein">
              {fmtInt(proteinAfter)} / {fmtInt(goal.protein)} g
            </b>
          </span>
        </div>
        <Bar value={proteinAfter} max={goal.protein} kind="protein" />
        {gapAfter > 30 && (
          <p className="note">
            Vẫn thiếu {fmtInt(gapAfter)} g protein. Thêm 1 muỗng whey (≈ 24 g) hoặc 100 g ức gà (≈ 31 g) là đỡ nhiều.
          </p>
        )}
      </section>
    </>
  );
}

function QuickEntry({ onSave }: { onSave: (kcal: number, protein: number, name: string) => Promise<void> }) {
  const [kcal, setKcal] = useState('');
  const [protein, setProtein] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setError(null);
    const k = parseViNumber(kcal);
    const p = protein.trim() ? parseViNumber(protein) : 0;
    if (k === null || k <= 0 || k > 5000) {
      setError('Nhập số kcal, vd 650');
      return;
    }
    if (p === null || p < 0 || p > 300) {
      setError('Protein chưa đúng, vd 30');
      return;
    }
    setBusy(true);
    setFailed(false);
    try {
      await onSave(Math.round(k), Math.round(p), name.trim());
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void save();
  };

  return (
    <form className="stack-sm quick" onSubmit={submit} noValidate>
      <p className="small">Khi vội: chỉ cần kcal và protein, chi tiết bổ sung sau cũng được.</p>
      <div className="field-grid">
        <label className="field">
          kcal
          <input inputMode="numeric" placeholder="700" value={kcal} onChange={(e) => setKcal(e.target.value)} />
        </label>
        <label className="field">
          Protein (g)
          <input inputMode="decimal" placeholder="30" value={protein} onChange={(e) => setProtein(e.target.value)} />
        </label>
      </div>
      <label className="field">
        Tên (không bắt buộc)
        <input placeholder="Nhập nhanh" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {failed && <ErrorNote onRetry={() => void save()} />}
      <button type="submit" className="btn btn-light btn-block" disabled={busy}>
        Thêm nhập nhanh
      </button>
    </form>
  );
}
