import { useMemo, useState } from 'react';
import { Link, NavLink, useMatch, useOutlet } from 'react-router';
import { useApp } from '../data/AppData';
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
  const { foods, today } = useApp();
  const editing = useMatch('/library/:id') !== null;
  const outlet = useOutlet();
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const rows = useMemo(() => {
    const keep = FILTERS.find((f) => f.filter === filter)!.keep;
    const kept = foods.filter(keep);
    return q.trim() ? searchFoods(kept, q, kept.length) : [...kept].sort(byRecent);
  }, [foods, filter, q]);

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
            Không có món nào khớp.{' '}
            {q.trim() && (
              <Link to={createFromSearch} state={{ inApp: true }} className="link-btn">
                Tạo món “{q.trim()}”
              </Link>
            )}
          </p>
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
