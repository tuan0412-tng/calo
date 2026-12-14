import { useRef, useState, type ChangeEvent } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { useApp } from '../data/AppData';
import { ingredientsNotIn, isIngredientId } from '../data/ingredients';
import { newId } from '../data/store';
import type { AddOn, Component, Food, Macros, Trust, Unit } from '../data/types';
import { fmtInt, parseViNumber } from '../lib/format';
import { componentsTotal, defaultUnit, entryMacros, scaleMacros, unitText } from '../lib/portion';
import { foldVi, searchFoods } from '../lib/search';
import { ErrorNote } from '../ui/ErrorNote';
import { Icon } from '../ui/icons';
import { TRUST_LABEL } from '../ui/labels';
import { MacroRow } from '../ui/Meters';
import { ServingPicker } from '../ui/ServingPicker';
import { Sheet } from '../ui/Sheet';
import { useToast } from '../ui/Toast';

type Mode = 'manual' | 'compose';
type MacroText = { kcal: string; protein: string; carb: string; fat: string };

const BLANK: MacroText = { kcal: '', protein: '', carb: '', fat: '' };
const ZERO: Macros = { kcal: 0, protein: 0, carb: 0, fat: 0 };
const DRINK_TAG = 'đồ uống';
const TRUSTS: Trust[] = ['custom', 'reference', 'weighed'];
const TRUST_HINT: Record<Trust, string> = {
  custom: 'Số bạn tự nhập, chưa đối chiếu.',
  reference: 'Lấy từ bảng tham khảo hoặc nhãn — món quán có thể lệch ±20%.',
  weighed: 'Đã tự cân khẩu phần — số đáng tin nhất.',
};
const SAVE_FAILED = 'Chưa lưu được — kiểm tra mạng rồi bấm thử lại';
const DELETE_FAILED = 'Chưa xoá được — kiểm tra mạng rồi bấm thử lại';

const plain = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1, useGrouping: false });
const toText = (m: Macros): MacroText => ({
  kcal: plain.format(m.kcal),
  protein: plain.format(m.protein),
  carb: plain.format(m.carb),
  fat: plain.format(m.fat),
});

/** Ô để trống tính là 0; kcal bắt buộc (trừ khi chỉ để xem). Trả null nếu có ô không hợp lệ. */
function parseMacros(t: MacroText, kcalRequired = true): Macros | null {
  if (kcalRequired && t.kcal.trim() === '') return null;
  const read = (s: string) => (s.trim() === '' ? 0 : parseViNumber(s));
  const vals = [read(t.kcal), read(t.protein), read(t.carb), read(t.fat)];
  if (vals.some((v) => v === null || v < 0)) return null;
  const [kcal, protein, carb, fat] = (vals as number[]).map(Math.round);
  return { kcal, protein, carb, fat };
}

const splitAliases = (s: string) =>
  s
    .split(',')
    .map((a) => a.trim())
    .filter(Boolean);

const qtyText = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const amountText = (u: Unit, qty: number) => (qty === 1 ? unitText(u) : `${qtyText.format(qty)} × ${unitText(u)}`);

function MacroFields({ value, onChange }: { value: MacroText; onChange: (v: MacroText) => void }) {
  const set = (k: keyof MacroText) => (e: ChangeEvent<HTMLInputElement>) => onChange({ ...value, [k]: e.target.value });
  return (
    <div className="field-grid four">
      <label className="field">
        kcal
        <input inputMode="decimal" autoComplete="off" value={value.kcal} onChange={set('kcal')} />
      </label>
      <label className="field">
        Protein (g)
        <input inputMode="decimal" autoComplete="off" value={value.protein} onChange={set('protein')} />
      </label>
      <label className="field">
        Carb (g)
        <input inputMode="decimal" autoComplete="off" value={value.carb} onChange={set('carb')} />
      </label>
      <label className="field">
        Fat (g)
        <input inputMode="decimal" autoComplete="off" value={value.fat} onChange={set('fat')} />
      </label>
    </div>
  );
}

/** /library/new (tạo, có thể kèm ?name=, ?combo=1, ?back=/add…) và /library/:id (sửa). */
export function EditFood() {
  const { id = 'new' } = useParams();
  const { foods } = useApp();
  const [params] = useSearchParams();
  const food = id === 'new' ? undefined : foods.find((f) => f.id === id);
  if (id !== 'new' && !food) {
    return (
      <section className="ef card flat" aria-labelledby="ef-title">
        <h2 id="ef-title" className="h2">
          Không tìm thấy món
        </h2>
        <p className="muted">Món này không còn trong kho (có thể đã bị xoá).</p>
        <Link to="/library" className="btn btn-light">
          Về kho món
        </Link>
      </section>
    );
  }
  return <FoodForm key={id} food={food} startName={params.get('name') ?? ''} startCombo={params.get('combo') === '1'} />;
}

function FoodForm({ food, startName, startCombo }: { food?: Food; startName: string; startCombo: boolean }) {
  const { foods, actions } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [params] = useSearchParams();
  const toast = useToast();
  const main = food?.units[0];

  const [mode, setMode] = useState<Mode>(food ? (food.components.length ? 'compose' : 'manual') : startCombo ? 'compose' : 'manual');
  const [name, setName] = useState(food?.name ?? startName);
  const [unitLabel, setUnitLabel] = useState(main?.label ?? '1 phần');
  const [grams, setGrams] = useState(main?.grams != null ? plain.format(main.grams) : '');
  const [typed, setTyped] = useState<MacroText>(main ? toText(main.macros) : BLANK);
  const [parts, setParts] = useState<Component[]>(food?.components ?? []);
  const [units, setUnits] = useState<Unit[]>(food?.units.slice(1) ?? []);
  const [addOns, setAddOns] = useState<AddOn[]>(food?.addOns ?? []);
  const [trust, setTrust] = useState<Trust>(food?.trust ?? 'custom');
  const [isCombo, setIsCombo] = useState(food?.isCombo ?? startCombo);
  const [drink, setDrink] = useState(() => !!food?.aliases.some((a) => foldVi(a) === foldVi(DRINK_TAG)));
  const [aliases, setAliases] = useState(() => (food?.aliases ?? []).filter((a) => foldVi(a) !== foldVi(DRINK_TAG)).join(', '));
  const [problem, setProblem] = useState<string | null>(null);
  const [failed, setFailed] = useState<null | 'save' | 'delete'>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [picking, setPicking] = useState(false);
  const [unitOpen, setUnitOpen] = useState(false);
  const [addOnOpen, setAddOnOpen] = useState(false);

  const inApp = !!(location.state as { inApp?: boolean } | null)?.inApp;
  const back = params.get('back');
  const backToAdd = back && back.startsWith('/add') ? back : null;
  const gramsNum = grams.trim() ? parseViNumber(grams) : null;
  const perServing: Macros = mode === 'compose' ? componentsTotal(parts) : (parseMacros(typed, false) ?? ZERO);

  const leave = (savedId?: string) => {
    if (savedId && backToAdd) {
      const u = new URL(backToAdd, 'http://calo.local');
      u.searchParams.set('food', savedId);
      navigate(u.pathname + u.search, { replace: true });
    } else if (inApp) navigate(-1);
    else navigate('/library', { replace: true });
  };

  const switchMode = (next: Mode) => {
    if (next === mode) return;
    if (next === 'manual' && parts.length) setTyped(toText(componentsTotal(parts)));
    setMode(next);
    setProblem(null);
  };

  const build = (): Food | string => {
    const nm = name.trim();
    if (!nm) return 'Nhập tên món';
    if (mode === 'compose' && parts.length === 0) return 'Thêm ít nhất một thành phần';
    const macros = mode === 'compose' ? componentsTotal(parts) : parseMacros(typed);
    if (!macros) return 'Nhập kcal hợp lệ, vd 450 (protein, carb, fat để trống tính là 0)';
    if (grams.trim() && (gramsNum === null || gramsNum <= 0)) return 'Gram phải là số lớn hơn 0';
    return {
      id: food?.id ?? '',
      name: nm,
      aliases: [...splitAliases(aliases), ...(drink ? [DRINK_TAG] : [])],
      units: [{ id: main?.id ?? 'u1', label: unitLabel.trim() || '1 phần', grams: gramsNum, macros, mine: main?.mine ?? false }, ...units],
      addOns,
      trust,
      isCombo,
      components: mode === 'compose' ? parts : [],
      favorite: food?.favorite ?? false,
      lastEatenAt: food?.lastEatenAt ?? null,
    };
  };

  const save = async () => {
    const next = build();
    setFailed(null);
    if (typeof next === 'string') {
      setProblem(next);
      return;
    }
    setProblem(null);
    setBusy(true);
    try {
      const saved = await actions.saveFood(next);
      toast({ message: `Đã lưu ${saved.name}` });
      leave(saved.id);
    } catch {
      setFailed('save');
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!food) return;
    setFailed(null);
    setBusy(true);
    try {
      await actions.deleteFood(food.id);
      toast({ message: `Đã xoá ${food.name} — các bữa đã ghi vẫn giữ nguyên số` });
      leave();
    } catch {
      setFailed('delete');
      setBusy(false);
    }
  };

  const onBack = (e: { preventDefault: () => void }) => {
    if (inApp) {
      e.preventDefault();
      navigate(-1);
    }
  };

  return (
    <section className="ef" aria-labelledby="ef-title">
      <header className="ef-head">
        <Link
          to={backToAdd ?? '/library'}
          className="icon-btn light mob-only"
          aria-label={backToAdd ? 'Quay lại thêm món' : 'Quay lại kho món'}
          onClick={onBack}
        >
          <Icon name="back" size={18} />
        </Link>
        <div className="grow">
          <h2 id="ef-title" className="ef-title">
            {food ? 'Sửa món' : 'Tạo món'}
          </h2>
          <span className="desk-only small muted">{food ? 'đang chọn trong bảng' : 'món mới cho kho của bạn'}</span>
        </div>
        <Link to={backToAdd ?? '/library'} className="icon-btn small light desk-only" aria-label="Đóng" onClick={onBack}>
          <Icon name="close" size={16} />
        </Link>
      </header>

      <div className="seg" role="group" aria-label="Cách nhập số">
        <button type="button" aria-pressed={mode === 'manual'} onClick={() => switchMode('manual')}>
          Nhập tay
        </button>
        <button type="button" aria-pressed={mode === 'compose'} onClick={() => switchMode('compose')}>
          Ghép thành phần
        </button>
      </div>

      <label className="field">
        Tên món
        <input autoComplete="off" placeholder="vd: Cơm tấm sườn trứng (quán đầu hẻm)" value={name} onChange={(e) => setName(e.target.value)} />
      </label>

      <fieldset className="plain ef-group">
        <legend className="sr-only">Khẩu phần chính</legend>
        <div className="field-grid">
          <label className="field">
            Khẩu phần
            <input autoComplete="off" placeholder="vd: 1 dĩa" value={unitLabel} onChange={(e) => setUnitLabel(e.target.value)} />
          </label>
          <label className="field">
            Gram
            <input inputMode="decimal" autoComplete="off" placeholder="không bắt buộc" value={grams} onChange={(e) => setGrams(e.target.value)} />
          </label>
        </div>
        {mode === 'manual' && <MacroFields value={typed} onChange={setTyped} />}
      </fieldset>

      {mode === 'compose' && (
        <div className="ef-parts stack-sm">
          {parts.length > 0 && (
            <ul className="list parts" aria-label="Thành phần">
              {parts.map((p, i) => (
                <li key={`${i}-${p.name}`} className="list-row">
                  <span className="grow">
                    <span className="part-name">{p.name}</span>
                    <span className="sub">{p.amount}</span>
                  </span>
                  <span className="end">
                    <b className="num">{fmtInt(p.macros.kcal)}</b>
                    <span className="sub">P {fmtInt(p.macros.protein)}</span>
                  </span>
                  <button
                    type="button"
                    className="icon-btn small light"
                    aria-label={`Bỏ ${p.name}`}
                    onClick={() => setParts((ps) => ps.filter((_, j) => j !== i))}
                  >
                    <Icon name="close" size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button type="button" className="btn btn-light btn-block add-part" onClick={() => setPicking(true)}>
            + Thêm thành phần
          </button>
          <div role="group" aria-label="Tổng mỗi phần">
            <MacroRow m={perServing} />
          </div>
        </div>
      )}

      <section className="ef-sec" aria-labelledby="ef-units">
        <h3 id="ef-units" className="ef-legend">
          Khẩu phần khác
        </h3>
        {units.length > 0 && (
          <ul className="list" aria-label="Khẩu phần khác">
            {units.map((u) => (
              <li key={u.id} className="list-row">
                <span className="grow">
                  <span className="part-name">{unitText(u)}</span>
                  <span className="sub">
                    {fmtInt(u.macros.kcal)} kcal · P {fmtInt(u.macros.protein)}
                  </span>
                </span>
                <button
                  type="button"
                  className="icon-btn small light"
                  aria-label={`Bỏ khẩu phần ${u.label}`}
                  onClick={() => setUnits((us) => us.filter((x) => x.id !== u.id))}
                >
                  <Icon name="close" size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {unitOpen ? (
          <UnitForm
            base={{ grams: gramsNum, macros: perServing }}
            onAdd={(u) => {
              setUnits((us) => [...us, u]);
              setUnitOpen(false);
            }}
            onCancel={() => setUnitOpen(false)}
          />
        ) : (
          <button type="button" className="btn btn-light btn-small" onClick={() => setUnitOpen(true)}>
            + Thêm khẩu phần
          </button>
        )}
      </section>

      <section className="ef-sec" aria-labelledby="ef-addons">
        <h3 id="ef-addons" className="ef-legend">
          Thêm / calo ẩn
        </h3>
        {addOns.length > 0 && (
          <ul className="list" aria-label="Calo ẩn">
            {addOns.map((a, i) => (
              <li key={`${i}-${a.label}`} className="list-row">
                <span className="grow">
                  <span className="part-name">{a.label}</span>
                  <span className="sub">
                    {fmtInt(a.macros.kcal)} kcal · P {fmtInt(a.macros.protein)}
                  </span>
                </span>
                <button
                  type="button"
                  className="icon-btn small light"
                  aria-label={`Bỏ ${a.label}`}
                  onClick={() => setAddOns((as) => as.filter((_, j) => j !== i))}
                >
                  <Icon name="close" size={14} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {addOnOpen ? (
          <AddOnForm
            onAdd={(a) => {
              setAddOns((as) => [...as, a]);
              setAddOnOpen(false);
            }}
            onCancel={() => setAddOnOpen(false)}
          />
        ) : (
          <button type="button" className="btn btn-light btn-small" onClick={() => setAddOnOpen(true)}>
            + Thêm calo ẩn
          </button>
        )}
      </section>

      <div className="ef-sec">
        <span className="ef-legend" id="ef-trust">
          Độ tin cậy của số liệu
        </span>
        <div className="seg" role="group" aria-label="Độ tin cậy của số liệu">
          {TRUSTS.map((t) => (
            <button key={t} type="button" aria-pressed={trust === t} onClick={() => setTrust(t)}>
              {TRUST_LABEL[t]}
            </button>
          ))}
        </div>
        <p className="small muted">{TRUST_HINT[trust]}</p>
      </div>

      <label className="check">
        <input type="checkbox" checked={isCombo} onChange={(e) => setIsCombo(e.target.checked)} />
        Lưu thêm vào Bữa quen (1 chạm)
      </label>
      <label className="check">
        <input type="checkbox" checked={drink} onChange={(e) => setDrink(e.target.checked)} />
        Là đồ uống (lọc riêng trong kho)
      </label>
      <label className="field">
        Tên gọi khác, để tìm nhanh (cách nhau bằng dấu phẩy)
        <input autoComplete="off" placeholder="vd: com tam, suon bi" value={aliases} onChange={(e) => setAliases(e.target.value)} />
      </label>

      {problem && (
        <p className="form-error" role="alert">
          {problem}
        </p>
      )}
      {failed && (
        <ErrorNote message={failed === 'delete' ? DELETE_FAILED : SAVE_FAILED} onRetry={() => void (failed === 'delete' ? remove() : save())} />
      )}

      {confirming && food ? (
        <div className="ef-confirm card soft">
          <p>
            Xoá hẳn “{food.name}” khỏi kho? Các bữa đã ghi vẫn giữ nguyên số.
          </p>
          <div className="row gap">
            <button type="button" className="btn btn-light" onClick={() => setConfirming(false)}>
              Thôi
            </button>
            <button type="button" className="btn btn-danger" disabled={busy} onClick={() => void remove()}>
              Xoá hẳn
            </button>
          </div>
        </div>
      ) : (
        <div className="ef-actions">
          {food && (
            <button type="button" className="btn btn-danger" onClick={() => setConfirming(true)}>
              Xoá món
            </button>
          )}
          <button type="button" className="btn btn-dark grow" disabled={busy} onClick={() => void save()}>
            Lưu món
          </button>
        </div>
      )}

      {picking && (
        <PartPicker
          foods={foods.filter((f) => f.id !== food?.id)}
          onAdd={(c) => setParts((ps) => [...ps, c])}
          onClose={() => setPicking(false)}
        />
      )}
    </section>
  );
}

function UnitForm({ base, onAdd, onCancel }: {
  base: { grams: number | null; macros: Macros };
  onAdd: (u: Unit) => void;
  onCancel: () => void;
}) {
  const [label, setLabel] = useState('');
  const [grams, setGrams] = useState('');
  const [macros, setMacros] = useState<MacroText>(BLANK);
  const [mine, setMine] = useState(true);
  const [problem, setProblem] = useState<string | null>(null);

  // Biết khẩu phần chính nặng bao nhiêu thì tự tính số theo gram (vẫn sửa tay được)
  const onGrams = (v: string) => {
    setGrams(v);
    const g = parseViNumber(v);
    if (g && g > 0 && base.grams && base.grams > 0 && base.macros.kcal > 0) setMacros(toText(scaleMacros(base.macros, base.grams, g)));
  };

  const add = () => {
    const l = label.trim();
    if (!l) return setProblem('Đặt tên khẩu phần, vd 1 chén');
    const g = grams.trim() ? parseViNumber(grams) : null;
    if (grams.trim() && (g === null || g <= 0)) return setProblem('Gram phải là số lớn hơn 0');
    const m = parseMacros(macros);
    if (!m) return setProblem('Nhập kcal hợp lệ cho khẩu phần này');
    onAdd({ id: newId(), label: l, grams: g, macros: m, mine });
  };

  return (
    <fieldset className="plain ef-sub">
      <legend className="ef-legend">Khẩu phần mới</legend>
      <div className="field-grid">
        <label className="field">
          Tên khẩu phần
          <input autoComplete="off" placeholder="vd: 1 chén" value={label} onChange={(e) => setLabel(e.target.value)} />
        </label>
        <label className="field">
          Gram
          <input inputMode="decimal" autoComplete="off" value={grams} onChange={(e) => onGrams(e.target.value)} />
        </label>
      </div>
      <MacroFields value={macros} onChange={setMacros} />
      <label className="check">
        <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />
        Khẩu phần của tôi (đã tự cân) — dùng mặc định khi ghi
      </label>
      {problem && (
        <p className="form-error" role="alert">
          {problem}
        </p>
      )}
      <div className="row gap">
        <button type="button" className="btn btn-dark btn-small" onClick={add}>
          Thêm khẩu phần
        </button>
        <button type="button" className="btn btn-ghost btn-small" onClick={onCancel}>
          Huỷ
        </button>
      </div>
    </fieldset>
  );
}

function AddOnForm({ onAdd, onCancel }: { onAdd: (a: AddOn) => void; onCancel: () => void }) {
  const [label, setLabel] = useState('');
  const [macros, setMacros] = useState<MacroText>(BLANK);
  const [problem, setProblem] = useState<string | null>(null);

  const add = () => {
    const l = label.trim().replace(/^\+\s*/, '');
    if (!l) return setProblem('Đặt tên, vd nước béo');
    const m = parseMacros(macros);
    if (!m) return setProblem('Nhập kcal hợp lệ');
    onAdd({ label: `+ ${l}`, macros: m });
  };

  return (
    <fieldset className="plain ef-sub">
      <legend className="ef-legend">Calo ẩn mới</legend>
      <label className="field">
        Tên
        <input autoComplete="off" placeholder="vd: nước béo, thêm cơm" value={label} onChange={(e) => setLabel(e.target.value)} />
      </label>
      <MacroFields value={macros} onChange={setMacros} />
      {problem && (
        <p className="form-error" role="alert">
          {problem}
        </p>
      )}
      <div className="row gap">
        <button type="button" className="btn btn-dark btn-small" onClick={add}>
          Thêm calo ẩn
        </button>
        <button type="button" className="btn btn-ghost btn-small" onClick={onCancel}>
          Huỷ
        </button>
      </div>
    </fieldset>
  );
}

const byRecent = (a: Food, b: Food) => (b.lastEatenAt ?? '').localeCompare(a.lastEatenAt ?? '');

/** Bảng "Thêm thành phần": tìm trong kho (hoặc nhập tay), thêm liền nhiều món rồi bấm Xong. */
function PartPicker({ foods, onAdd, onClose }: { foods: Food[]; onAdd: (c: Component) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [manual, setManual] = useState(false);
  const [note, setNote] = useState('');
  const box = useRef<HTMLInputElement>(null);

  const usable = foods.filter((f) => defaultUnit(f));
  const results = q.trim()
    ? searchFoods([...usable, ...ingredientsNotIn(usable)], q, 6)
    : (usable.some((f) => f.lastEatenAt) ? [...usable].filter((f) => f.lastEatenAt).sort(byRecent) : usable).slice(0, 6);
  const picked = pickedId ? [...usable, ...ingredientsNotIn(usable)].find((f) => f.id === pickedId) : undefined;

  const added = (c: Component) => {
    onAdd(c);
    setNote(`Đã thêm ${c.name} · ${fmtInt(c.macros.kcal)} kcal`);
    setPickedId(null);
    setManual(false);
    setQ('');
    requestAnimationFrame(() => box.current?.focus());
  };

  return (
    <Sheet title="Thêm thành phần" onClose={onClose}>
      <div className="stack-sm pp">
        {manual ? (
          <ManualPart onAdd={added} onBack={() => setManual(false)} />
        ) : (
          <>
            <label className="search">
              <Icon name="search" size={18} />
              <input
                ref={box}
                data-autofocus
                type="search"
                aria-label="Tìm thành phần"
                placeholder="Tìm trong kho món"
                autoComplete="off"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPickedId(null);
                }}
              />
            </label>
            {picked ? (
              <PartAmount key={picked.id} food={picked} onAdd={added} onBack={() => setPickedId(null)} />
            ) : (
              <ul className="list pp-list">
                {results.map((f) => {
                  const u = defaultUnit(f)!;
                  return (
                    <li key={f.id}>
                      <button
                        type="button"
                        className="list-row"
                        aria-label={`${f.name} · ${unitText(u)} · ${fmtInt(u.macros.kcal)} kcal`}
                        onClick={() => setPickedId(f.id)}
                      >
                        <span className="grow">
                          <span className="part-name">{f.name}</span>
                          <span className="sub">{unitText(u)}</span>
                        </span>
                        <span className="end">
                          <b className="num">{fmtInt(u.macros.kcal)}</b>
                          <span className="sub">P {fmtInt(u.macros.protein)}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
                {results.length === 0 && <li className="list-row muted">Không có trong kho — bấm Nhập tay.</li>}
              </ul>
            )}
            <p className="small">
              Không có trong kho?{' '}
              <button type="button" className="link-btn" onClick={() => setManual(true)}>
                Nhập tay
              </button>
            </p>
          </>
        )}
        <p className="small muted" role="status">
          {note}
        </p>
        <button type="button" className="btn btn-dark btn-block" onClick={onClose}>
          Xong
        </button>
      </div>
    </Sheet>
  );
}

function PartAmount({ food, onAdd, onBack }: { food: Food; onAdd: (c: Component) => void; onBack: () => void }) {
  const [unitId, setUnitId] = useState(defaultUnit(food)!.id);
  const unit = food.units.find((u) => u.id === unitId) ?? defaultUnit(food)!;
  const [qty, setQty] = useState<number | null>(1);
  const m = qty !== null && qty > 0 ? entryMacros(unit, qty, []) : null;
  return (
    <div className="card soft stack-sm pp-amount">
      <div className="row between gap">
        <b>{food.name}</b>
        <button type="button" className="link-btn small" onClick={onBack}>
          Chọn món khác
        </button>
      </div>
      {food.units.length > 1 && (
        <div className="pills" role="group" aria-label="Đơn vị">
          {food.units.map((u) => (
            <button key={u.id} type="button" className="pill" aria-pressed={u.id === unit.id} onClick={() => setUnitId(u.id)}>
              {unitText(u)}
            </button>
          ))}
        </div>
      )}
      <ServingPicker key={unit.id} qty={qty} onChange={setQty} gramsPerUnit={unit.grams} />
      <p className="small muted">{m ? `${fmtInt(m.kcal)} kcal · P ${fmtInt(m.protein)} g` : 'Nhập số phần hợp lệ, vd 0,75'}</p>
      <button
        type="button"
        className="btn btn-dark"
        disabled={!m}
        onClick={() => m && qty !== null && onAdd({ foodId: isIngredientId(food.id) ? null : food.id, name: food.name, amount: amountText(unit, qty), macros: m })}
      >
        Thêm vào món
      </button>
    </div>
  );
}

function ManualPart({ onAdd, onBack }: { onAdd: (c: Component) => void; onBack: () => void }) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [macros, setMacros] = useState<MacroText>(BLANK);
  const [problem, setProblem] = useState<string | null>(null);
  const add = () => {
    const n = name.trim();
    if (!n) return setProblem('Nhập tên thành phần');
    const m = parseMacros(macros);
    if (!m) return setProblem('Nhập kcal hợp lệ');
    onAdd({ foodId: null, name: n, amount: amount.trim() || '1 phần', macros: m });
  };
  return (
    <div className="stack-sm">
      <div className="field-grid">
        <label className="field">
          Tên thành phần
          <input data-autofocus autoFocus autoComplete="off" placeholder="vd: Nước mắm pha" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          Lượng
          <input autoComplete="off" placeholder="vd: 3 muỗng" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
      </div>
      <MacroFields value={macros} onChange={setMacros} />
      {problem && (
        <p className="form-error" role="alert">
          {problem}
        </p>
      )}
      <div className="row gap">
        <button type="button" className="btn btn-dark" onClick={add}>
          Thêm vào món
        </button>
        <button type="button" className="btn btn-ghost" onClick={onBack}>
          Tìm trong kho
        </button>
      </div>
    </div>
  );
}
