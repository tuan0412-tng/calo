import { useMemo, useState } from 'react';
import { Link, NavLink, useMatch, useOutlet } from 'react-router';
import { useApp } from '../data/AppData';
import { ingredientForLibrary, ingredientsNotIn } from '../data/ingredients';
import type { Food } from '../data/types';
import { fmtAgo, fmtInt, localDateKey } from '../lib/format';
import { defaultUnit, unitText } from '../lib/portion';
import { isDrink, searchFoods } from '../lib/search';
import { Icon } from '../ui/icons';
import { TRUST_LABEL } from '../ui/labels';

type Filter = 'all' | 'combo' | 'custom' | 'drink';

const FILTERS: { filter: Filter; label: string; keep: (f: Food) => boolean }[] = [
  { filter: 'all', label: 'Tất cả', keep: () => true },
  { filter: 'combo', label: 'Bữa quen', keep: (f) => f.isCombo },
  { filter: 'custom', label: 'Tự tạo', keep: (f) => f.trust === 'custom' },
  { filter: 'drink', label: 'Đồ uống', keep: isDrink },
];

const collator = new Intl.Collator('vi');
/** Món vừa ăn lên trước; món chưa ăn xếp theo tên. */
const byRecent = (a: Food, b: Food) =>
  (b.lastEatenAt ?? '').localeCompare(a.lastEatenAt ?? '') || collator.compare(a.name, b.name);

export function Library() {
  const { foods, today, actions } = useApp();
  const editing = useMatch('/library/:id') !== null;
  const outlet = useOutlet();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const rows = useMemo(() => {
    const keep = FILTERS.find((f) => f.filter === filter)!.keep;
    const kept = foods.filter(keep);
    return q.trim() ? searchFoods(kept, q, kept.length) : [...kept].sort(byRecent);
  }, [foods, filter, q]);

  const raw = useMemo(() => (q.trim() ? searchFoods(ingredientsNotIn(foods), q, 8) : []), [foods, q]);
  const [adding, setAdding] = useState<string | null>(null);
  const [addFailed, setAddFailed] = useState(false);
  const addRaw = async (f: Food) => {
    setAdding(f.id);
    setAddFailed(false);
    try {
      await actions.saveFood(ingredientForLibrary(f));
    } catch {
      setAddFailed(true);
    } finally {
      setAdding(null);
    }
  };

  const combos = foods.filter((f) => f.isCombo).length;
  const weighed = foods.filter((f) => f.trust === 'weighed').length;
  const createFromSearch = `/library/new?${new URLSearchParams({ name: q.trim() })}`;

  return (
    <div className={`lib${editing ? ' editing' : ''}`}>
      <div className="lib-main">
        <header className="lib-head">
          <div className="grow">
            <h1 className="h1">Kho món</h1>
            <p className="muted lib-count">
              {fmtInt(foods.length)} món · {combos} bữa quen · {weighed} đã cân
            </p>
          </div>
          <Link to="/library/new" state={{ inApp: true }} className="icon-btn dark mob-only" aria-label="Tạo món mới">
            <Icon name="plus" size={18} />
          </Link>
          <div className="row gap desk-only">
            <Link to="/library/new" state={{ inApp: true }} replace={editing} className="btn btn-dark btn-small">
              + Tạo món
            </Link>
            <Link to="/library/new?combo=1" state={{ inApp: true }} replace={editing} className="btn btn-light btn-small">
              + Bữa quen
            </Link>
          </div>
        </header>

        <div className="lib-tools">
          <label className="search">
            <Icon name="search" size={18} />
            <input
              type="search"
              aria-label="Tìm trong kho"
              placeholder="Tìm món, không cần gõ dấu"
              autoComplete="off"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
          <div className="lib-filters" role="group" aria-label="Lọc món">
            {FILTERS.map((f) => (
              <button key={f.filter} type="button" className="pill" aria-pressed={filter === f.filter} onClick={() => setFilter(f.filter)}>
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {rows.length > 0 ? (
          <div className="lib-wrap">
            <table className="t lib-table" aria-label="Danh sách món">
              <thead>
                <tr>
                  <th scope="col">Món · khẩu phần</th>
                  <th scope="col" className="r">kcal</th>
                  <th scope="col" className="r">Protein</th>
                  <th scope="col">Nguồn số</th>
                  <th scope="col">Ăn gần nhất</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((f) => {
                  const u = defaultUnit(f);
                  return (
                    <tr key={f.id}>
                      <th scope="row">
                        <NavLink to={`/library/${f.id}`} state={{ inApp: true }} replace={editing} className="lib-link">
                          {f.name}
                        </NavLink>
                        <span className="sub lib-unit">
                          {u ? unitText(u) : ''}
                          {f.isCombo ? ' · bữa quen' : ''}
                        </span>
                      </th>
                      <td className="r num lib-kcal">{fmtInt(u?.macros.kcal ?? 0)}</td>
                      <td className="r num lib-p">
                        <span className="mob-only">P </span>
                        {fmtInt(u?.macros.protein ?? 0)}
                      </td>
                      <td className="lib-trust">
                        <span className={`tag ${f.trust}`}>{TRUST_LABEL[f.trust]}</span>
                      </td>
                      <td className="lib-last">{fmtAgo(f.lastEatenAt ? localDateKey(new Date(f.lastEatenAt)) : null, today)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="card soft lib-none">
            {raw.length > 0 ? 'Kho chưa có món này — có sẵn nguyên liệu sống bên dưới.' : 'Không có món nào khớp.'}{' '}
            {q.trim() && (
              <Link to={createFromSearch} state={{ inApp: true }} className="link-btn">
                Tạo món “{q.trim()}”
              </Link>
            )}
          </p>
        )}

        {raw.length > 0 && (
          <section className="card flat stack-sm lib-raw" aria-labelledby="lib-raw-title">
            <div>
              <h2 id="lib-raw-title" className="h3">
                Nguyên liệu sống có sẵn
              </h2>
              <p className="small muted">Số trên 100 g, theo bảng USDA. Ghi trực tiếp ở Thêm món, hoặc thêm vào kho để sửa số.</p>
            </div>
            {addFailed && (
              <p className="form-error" role="alert">
                Chưa thêm được — kiểm tra mạng rồi thử lại
              </p>
            )}
            <ul className="lib-raw-list">
              {raw.map((f) => {
                const u = defaultUnit(f)!;
                return (
                  <li key={f.id} className="row gap">
                    <span className="grow">
                      <span className="strong lib-raw-name">{f.name}</span>
                      <span className="sub">
                        {fmtInt(u.macros.kcal)} kcal · P {fmtInt(u.macros.protein)} g / 100 g
                      </span>
                    </span>
                    <button
                      type="button"
                      className="btn btn-light btn-small"
                      aria-label={`Thêm ${f.name} vào kho`}
                      disabled={adding !== null}
                      onClick={() => void addRaw(f)}
                    >
                      + Thêm
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>

      <div className="lib-side">
        {outlet ?? (
          <div className="card flat lib-hint">
            <p className="h3">Sửa món</p>
            <p className="muted">
              Chọn một món trong bảng để sửa số, thêm khẩu phần “của tôi”, calo ẩn, hoặc ghép từ thành phần.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
