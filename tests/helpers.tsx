import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { AppProviders, AppRoutes } from '../src/App';
import { MemoryStore } from '../src/data/memoryStore';
import type { Store } from '../src/data/store';

/** Thứ Năm 24/12/2026, 16:00 giờ Việt Nam — trùng ngày trong bản thiết kế */
export const FIXED_NOW = () => new Date('2026-12-24T09:00:00Z');

export function renderApp(path = '/', opts: { store?: Store; now?: () => Date } = {}) {
  const now = opts.now ?? FIXED_NOW;
  const store = opts.store ?? MemoryStore.demo(now);
  const user = userEvent.setup();
  const utils = render(
    <AppProviders store={store} now={now}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </AppProviders>,
  );
  return { ...utils, user, store };
}
