import { act, screen, waitFor, within } from '@testing-library/react';
import { buildDemo } from '../src/data/demoData';
import { MemoryStore } from '../src/data/memoryStore';
import { renderApp } from './helpers';

/** Đồng hồ chỉnh tay: app để mở qua đêm, hay quay lại sau khi dùng máy khác */
function clock(iso: string) {
  let t = new Date(iso);
  return { now: () => t, set: (next: string) => void (t = new Date(next)) };
}
const backToApp = () => act(() => void document.dispatchEvent(new Event('visibilitychange')));
const subtitle = (start: string) => (_: string, el: Element | null) => el?.tagName === 'P' && !!el.textContent?.startsWith(start);

test('left open overnight: back in the morning it is the new day, and the weigh-in goes to that day', async () => {
  const c = clock('2026-12-24T13:30:00Z'); // 20:30 giờ Việt Nam, vừa ghi bữa tối
  const store = new MemoryStore({ now: c.now, session: { email: 'ban@calo.app' }, data: buildDemo('2026-12-24') });
  const before = (await store.listWeights()).find((w) => w.date === '2026-12-24');
  const { user } = renderApp('/', { store, now: c.now });
  expect(await screen.findByText(subtitle('Thứ Năm, 24/12'))).toBeInTheDocument();

  c.set('2026-12-25T00:30:00Z'); // 7:30 sáng hôm sau, mở lại app đang chạy ngầm
  backToApp();
  expect(await screen.findByText(subtitle('Thứ Sáu, 25/12'))).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: /cân sáng nay/i }));
  const sheet = await screen.findByRole('dialog', { name: 'Cân sáng nay' });
  const kg = within(sheet).getByLabelText('Cân nặng (kg)');
  await user.clear(kg);
  await user.type(kg, '66,9');
  await user.click(within(sheet).getByRole('button', { name: 'Lưu' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  const weights = await store.listWeights();
  expect(weights.find((w) => w.date === '2026-12-25')?.kg).toBe(66.9);
  expect(weights.find((w) => w.date === '2026-12-24')).toEqual(before);
});

test('coming back to the app shows what was logged on the other device', async () => {
  const c = clock('2026-12-24T09:00:00Z');
  const store = new MemoryStore({ now: c.now, session: { email: 'ban@calo.app' }, data: buildDemo('2026-12-24') });
  renderApp('/', { store, now: c.now });
  const dinner = await screen.findByRole('region', { name: 'Tối' });
  expect(within(dinner).queryByText('Gỏi cuốn tôm thịt')).not.toBeInTheDocument();

  // Ghi trên điện thoại trong lúc tab trên máy tính vẫn mở
  await store.addEntry({
    date: '2026-12-24', meal: 'dinner', foodId: null, name: 'Gỏi cuốn tôm thịt', unitLabel: '3 cuốn', qty: 1, addOns: [],
    macros: { kcal: 300, protein: 18, carb: 42, fat: 6 },
  });
  c.set('2026-12-24T09:05:00Z');
  backToApp();
  expect(await within(screen.getByRole('region', { name: 'Tối' })).findByText('Gỏi cuốn tôm thịt')).toBeInTheDocument();
});
