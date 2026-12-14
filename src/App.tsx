import { useState, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import { AppDataProvider, useApp } from './data/AppData';
import { createStore, type StoreChoice } from './data/createStore';
import type { Store } from './data/store';
import { AddFood } from './screens/AddFood';
import { EditFood } from './screens/EditFood';
import { Library } from './screens/Library';
import { Login } from './screens/Login';
import { Onboarding } from './screens/Onboarding';
import { Progress } from './screens/Progress';
import { Settings } from './screens/Settings';
import { Today } from './screens/Today';
import { NavBar, SideNav } from './ui/Nav';
import { ToastProvider } from './ui/Toast';

const realNow = () => new Date();
const TOP_LEVEL = ['/', '/progress', '/library', '/settings'];

export function AppProviders({ store, now, children }: { store: Store; now: () => Date; children: ReactNode }) {
  return (
    <AppDataProvider store={store} now={now}>
      <ToastProvider>{children}</ToastProvider>
    </AppDataProvider>
  );
}

function Shell() {
  const { pathname } = useLocation();
  const { online } = useApp();
  const top = TOP_LEVEL.includes(pathname);
  return (
    <div className="shell">
      <SideNav />
      <main className={`shell-main${top ? '' : ' no-navbar'}`}>
        {!online && <p className="offline-banner">Đang mất mạng — vẫn xem được, nhưng chưa lưu được.</p>}
        <Outlet />
      </main>
      {top && <NavBar />}
    </div>
  );
}

function Splash() {
  return (
    <div className="center-screen" aria-busy="true">
      <p className="muted">Đang tải…</p>
    </div>
  );
}

function LoadError() {
  const { loadError, actions } = useApp();
  return (
    <div className="center-screen">
      <div className="card narrow stack">
        <h1 className="h2">Chưa tải được dữ liệu</h1>
        <p className="muted">{loadError}</p>
        <div className="row gap">
          <button type="button" className="btn btn-dark" onClick={() => void actions.reload()}>
            Thử lại
          </button>
          <button type="button" className="btn btn-light" onClick={() => void actions.signOut()}>
            Đăng xuất
          </button>
        </div>
      </div>
    </div>
  );
}

export function ConfigError({ message }: { message: string }) {
  return (
    <div className="center-screen">
      <div className="card narrow stack">
        <h1 className="h2">App chưa được cấu hình</h1>
        <p role="alert">{message}</p>
        <p className="muted">
          Sửa trong Vercel → Project → Settings → Environment Variables, rồi vào Deployments → Redeploy. Cần đúng 2 biến:
          VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY.
        </p>
      </div>
    </div>
  );
}

export function AppRoutes() {
  const app = useApp();
  if (app.phase === 'loading') return <Splash />;
  if (app.phase === 'signedOut') return <Login />;
  if (app.phase === 'error') return <LoadError />;
  if (!app.profile) return <Onboarding />;
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Today />} />
        <Route path="add" element={<AddFood />} />
        <Route path="progress" element={<Progress />} />
        <Route path="library" element={<Library />}>
          <Route path=":id" element={<EditFood />} />
        </Route>
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App({ choice, now = realNow }: { choice?: StoreChoice; now?: () => Date }) {
  const [picked] = useState(() => choice ?? createStore());
  if (picked.error !== undefined) return <ConfigError message={picked.error} />;
  return (
    <AppProviders store={picked.store} now={now}>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AppProviders>
  );
}
