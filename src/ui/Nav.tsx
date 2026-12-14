import { NavLink } from 'react-router';
import { Icon, type IconName } from './icons';

const SECTIONS: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Hôm nay', icon: 'home' },
  { to: '/progress', label: 'Tiến độ', icon: 'chart' },
  { to: '/library', label: 'Kho món', icon: 'list' },
  { to: '/settings', label: 'Cài đặt', icon: 'gear' },
];

/** Thanh dưới trên điện thoại (ẩn từ 900 px) */
export function NavBar() {
  const [home, progress, library, settings] = SECTIONS;
  const item = (s: (typeof SECTIONS)[number]) => (
    <NavLink to={s.to} end className={({ isActive }) => `navbar-item${isActive ? ' active' : ''}`}>
      <Icon name={s.icon} size={22} />
      {s.label}
    </NavLink>
  );
  return (
    <nav className="navbar" aria-label="Điều hướng chính">
      {item(home)}
      {item(progress)}
      <NavLink to="/add" aria-label="Thêm món" className="navbar-add">
        <Icon name="plus" size={22} stroke={2.2} />
      </NavLink>
      {item(library)}
      {item(settings)}
    </nav>
  );
}

/** Thanh bên trên máy tính (hiện từ 900 px) */
export function SideNav() {
  const items = [SECTIONS[0], { to: '/add', label: 'Ghi món', icon: 'plus' as const }, ...SECTIONS.slice(1)];
  return (
    <nav className="sidenav" aria-label="Điều hướng bên">
      {items.map((s) => (
        <NavLink key={s.to} to={s.to} end={s.to === '/'} className={({ isActive }) => `sidenav-item${isActive ? ' active' : ''}`}>
          <Icon name={s.icon} size={22} />
          {s.label}
        </NavLink>
      ))}
    </nav>
  );
}
