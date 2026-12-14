import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import App from '../src/App';
import { MemoryStore } from '../src/data/memoryStore';
import { StoreError } from '../src/data/store';
import { ErrorNote } from '../src/ui/ErrorNote';
import { FIXED_NOW, renderApp } from './helpers';

test('signed out: the login form is shown', async () => {
  renderApp('/', { store: new MemoryStore({ password: 'dung' }) });
  expect(await screen.findByLabelText('Email')).toBeInTheDocument();
  expect(screen.getByLabelText('Mật khẩu')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Đăng nhập' })).toBeInTheDocument();
});

test('wrong password shows a clear error and keeps the email', async () => {
  const { user } = renderApp('/', { store: new MemoryStore({ password: 'dung' }) });
  await user.type(await screen.findByLabelText('Email'), 'ban@calo.app');
  await user.type(screen.getByLabelText('Mật khẩu'), 'sai');
  await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Sai email hoặc mật khẩu');
  expect(screen.getByLabelText('Email')).toHaveValue('ban@calo.app');
});

test('signing in with an existing profile opens Today', async () => {
  const demo = await MemoryStore.demo(FIXED_NOW).exportAll();
  const { user } = renderApp('/', { store: new MemoryStore({ password: 'dung', data: demo, now: FIXED_NOW }) });
  await user.type(await screen.findByLabelText('Email'), 'ban@calo.app');
  await user.type(screen.getByLabelText('Mật khẩu'), 'dung');
  await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));
  expect(await screen.findByRole('heading', { name: 'Hôm nay', level: 1 })).toBeInTheDocument();
});

test('once signed in, the browser is asked to keep this login instead of clearing it', async () => {
  const persist = vi.fn().mockResolvedValue(true);
  Object.defineProperty(navigator, 'storage', { configurable: true, value: { persist } });
  try {
    const demo = await MemoryStore.demo(FIXED_NOW).exportAll();
    const { user } = renderApp('/', { store: new MemoryStore({ password: 'dung', data: demo, now: FIXED_NOW }) });
    expect(await screen.findByText(/Đăng nhập một lần, máy này sẽ nhớ/)).toBeInTheDocument();
    expect(persist).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText('Email'), 'ban@calo.app');
    await user.type(screen.getByLabelText('Mật khẩu'), 'dung');
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    await screen.findByRole('heading', { name: 'Hôm nay', level: 1 });
    expect(persist).toHaveBeenCalled();
  } finally {
    Reflect.deleteProperty(navigator, 'storage');
  }
});

test('signed in without a profile: first-time setup', async () => {
  renderApp('/', { store: new MemoryStore({ session: { email: 'ban@calo.app' } }) });
  expect(await screen.findByRole('heading', { name: 'Chào bạn', level: 1 })).toBeInTheDocument();
  expect(screen.getByText('Bước 1/3')).toBeInTheDocument();
});

test('a broken Vercel configuration is explained instead of a blank page', () => {
  render(<App choice={{ error: 'Thiếu biến VITE_SUPABASE_URL trong Vercel' }} />);
  expect(screen.getByText(/Thiếu biến VITE_SUPABASE_URL/)).toBeInTheDocument();
});

test('loading failure offers a retry', async () => {
  const store = MemoryStore.demo(FIXED_NOW);
  let fail = true;
  const original = store.listFoods.bind(store);
  store.listFoods = async () => {
    if (fail) throw new StoreError('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.', 'offline');
    return original();
  };
  const { user } = renderApp('/', { store });
  expect(await screen.findByText(/Không kết nối được máy chủ/)).toBeInTheDocument();
  fail = false;
  await user.click(screen.getByRole('button', { name: 'Thử lại' }));
  expect(await screen.findByRole('heading', { name: 'Hôm nay', level: 1 })).toBeInTheDocument();
});

test('bottom navigation reaches every section', async () => {
  const { user } = renderApp('/');
  const nav = await screen.findByRole('navigation', { name: 'Điều hướng chính' });
  expect(within(nav).getByRole('link', { name: 'Thêm món' })).toHaveAttribute('href', '/add');
  for (const [link, heading] of [
    ['Tiến độ', 'Tiến độ'],
    ['Kho món', 'Kho món'],
    ['Cài đặt', 'Cài đặt'],
    ['Hôm nay', 'Hôm nay'],
  ]) {
    await user.click(within(screen.getByRole('navigation', { name: 'Điều hướng chính' })).getByRole('link', { name: link }));
    expect(await screen.findByRole('heading', { name: heading, level: 1 })).toBeInTheDocument();
  }
});

test('desktop sidebar has the same sections plus Ghi món', async () => {
  renderApp('/');
  const side = await screen.findByRole('navigation', { name: 'Điều hướng bên' });
  expect(within(side).getAllByRole('link').map((a) => a.textContent)).toEqual(['Hôm nay', 'Ghi món', 'Tiến độ', 'Kho món', 'Cài đặt']);
});

test('ErrorNote explains and retries', async () => {
  const retry = vi.fn();
  render(<ErrorNote onRetry={retry} />);
  expect(screen.getByRole('alert')).toHaveTextContent('Chưa lưu được — kiểm tra mạng rồi bấm thử lại');
  await userEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
  expect(retry).toHaveBeenCalledOnce();
});
