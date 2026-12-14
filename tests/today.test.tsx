import { screen, waitFor, within } from '@testing-library/react';
import { vi } from 'vitest';
import { buildDemo } from '../src/data/demoData';
import { MemoryStore } from '../src/data/memoryStore';
import { StoreError } from '../src/data/store';
import { FIXED_NOW, renderApp } from './helpers';

/** Dữ liệu demo tại 24/12, đã đăng nhập, cho phép sửa trước khi mở app */
function demoStore(edit: (d: ReturnType<typeof buildDemo>) => void = () => {}) {
  const data = buildDemo('2026-12-24');
  edit(data);
  return new MemoryStore({ now: FIXED_NOW, session: { email: 'ban@calo.app' }, data });
}

test('after lunch: kcal left, protein gap and dinner ideas that fit', async () => {
  renderApp('/');
  expect(await screen.findByRole('img', { name: 'Đã ăn 780 trên 1.800 kcal' })).toBeInTheDocument();
  expect(screen.getByText('1.020')).toBeInTheDocument();
  expect(screen.getByText('kcal còn lại')).toBeInTheDocument();
  expect(screen.getByText('38 / 130 g')).toBeInTheDocument();
  expect(screen.getByText('thiếu 92 g')).toBeInTheDocument();
  const lunch = screen.getByRole('region', { name: 'Trưa' });
  expect(within(lunch).getByText('Cơm tấm sườn trứng')).toBeInTheDocument();
  const dinner = screen.getByRole('region', { name: 'Tối' });
  const idea = within(dinner).getByRole('link', { name: /Phở bò tái \+ 2 trứng luộc/ });
  expect(idea).toHaveTextContent('570 · P 38');
  expect(within(dinner).queryByText('Cơm tấm sườn trứng')).not.toBeInTheDocument();
});

test('first day with nothing logged shows the starter card', async () => {
  const store = demoStore((d) => {
    d.entries = [];
    d.weights = [];
    d.days = [];
    d.profile = { ...d.profile!, startDate: '2026-12-24' };
  });
  renderApp('/', { store });
  expect(await screen.findByRole('heading', { name: 'Chưa ghi bữa nào' })).toBeInTheDocument();
  expect(screen.getByText((_, el) => el?.tagName === 'P' && !!el.textContent?.startsWith('Thứ Năm, 24/12 · ngày 1'))).toBeInTheDocument();
  expect(screen.getByText('1.800')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Ghi bữa đầu tiên' })).toBeInTheDocument();
  expect(screen.getByText('3 việc cho tuần đầu')).toBeInTheDocument();
});

test('weight sheet stores "67,4" as 67.4 kg for today', async () => {
  const { user, store } = renderApp('/');
  await user.click(await screen.findByRole('button', { name: /cân sáng nay/i }));
  const sheet = await screen.findByRole('dialog', { name: 'Cân sáng nay' });
  const kg = within(sheet).getByLabelText('Cân nặng (kg)');
  await user.clear(kg);
  await user.type(kg, '67,4');
  await user.click(within(sheet).getByRole('button', { name: 'Lưu' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect((await store.listWeights()).find((w) => w.date === '2026-12-24')?.kg).toBe(67.4);
  expect(screen.getByRole('button', { name: /cân sáng nay/i })).toHaveTextContent('67,4 kg');
});

test('weight sheet keeps what you typed when saving fails, and retry works', async () => {
  const store = demoStore();
  const save = vi.spyOn(store, 'saveWeight').mockRejectedValueOnce(new StoreError('mất mạng', 'offline'));
  const { user } = renderApp('/', { store });
  await user.click(await screen.findByRole('button', { name: /cân sáng nay/i }));
  const sheet = await screen.findByRole('dialog', { name: 'Cân sáng nay' });
  const kg = within(sheet).getByLabelText('Cân nặng (kg)');
  await user.clear(kg);
  await user.type(kg, '67,4');
  await user.click(within(sheet).getByRole('button', { name: 'Lưu' }));
  expect(await within(sheet).findByRole('alert')).toHaveTextContent('Chưa lưu được');
  expect(kg).toHaveValue('67,4');
  await user.click(within(sheet).getByRole('button', { name: 'Thử lại' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(save).toHaveBeenCalledTimes(2);
});

test('the − and + buttons step 0,1 kg', async () => {
  const { user } = renderApp('/');
  await user.click(await screen.findByRole('button', { name: /cân sáng nay/i }));
  const sheet = await screen.findByRole('dialog', { name: 'Cân sáng nay' });
  const kg = within(sheet).getByLabelText('Cân nặng (kg)');
  await user.clear(kg);
  await user.type(kg, '67,4');
  await user.click(within(sheet).getByRole('button', { name: 'Tăng 0,1 kg' }));
  expect(kg).toHaveValue('67,5');
  await user.click(within(sheet).getByRole('button', { name: 'Giảm 0,1 kg' }));
  await user.click(within(sheet).getByRole('button', { name: 'Giảm 0,1 kg' }));
  expect(kg).toHaveValue('67,3');
});

test('"Có tập" and "log đủ" only mark the day', async () => {
  const { user, store } = renderApp('/');
  const trained = await screen.findByRole('button', { name: 'Có tập' });
  expect(trained).toHaveAttribute('aria-pressed', 'false');
  await user.click(trained);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Có tập' })).toHaveAttribute('aria-pressed', 'true'));
  await user.click(screen.getByRole('checkbox', { name: 'Hôm nay log đủ' }));
  await waitFor(() => expect(screen.getByRole('checkbox', { name: 'Hôm nay log đủ' })).toBeChecked());
  expect((await store.listDays()).find((d) => d.date === '2026-12-24')).toEqual({
    date: '2026-12-24', trained: true, complete: true, mode: 'normal',
  });
  expect(screen.getByRole('img', { name: 'Đã ăn 780 trên 1.800 kcal' })).toBeInTheDocument();
});

test('Tết / nghỉ diet switches the target to maintenance', async () => {
  const { user, store } = renderApp('/');
  await user.selectOptions(await screen.findByRole('combobox', { name: 'Chế độ ngày' }), 'break');
  expect(await screen.findByRole('img', { name: 'Đã ăn 780 trên 2.300 kcal' })).toBeInTheDocument();
  expect(screen.getByText('1.520')).toBeInTheDocument();
  expect((await store.listDays()).find((d) => d.date === '2026-12-24')?.mode).toBe('break');
});

test('over budget shows how much, in red', async () => {
  const store = demoStore((d) => {
    d.entries.push({
      id: '00000000-0000-4000-9000-999999999999', date: '2026-12-24', meal: 'dinner', foodId: null, name: 'Lẩu thái',
      unitLabel: '1 phần', qty: 1, addOns: [], macros: { kcal: 1140, protein: 40, carb: 90, fat: 60 },
      createdAt: '2026-12-24T12:00:00.000Z',
    });
  });
  renderApp('/', { store });
  expect(await screen.findByRole('img', { name: 'Đã ăn 1.920 trên 1.800 kcal' })).toBeInTheDocument();
  expect(screen.getByText('Vượt 120')).toHaveClass('danger');
});

test('a past day opens from the address and adds go to that day', async () => {
  renderApp('/?date=2026-12-23');
  expect(await screen.findByRole('heading', { name: 'Hôm qua', level: 1 })).toBeInTheDocument();
  const dinner = screen.getByRole('region', { name: 'Tối' });
  expect(within(dinner).getByText('Cơm tấm bì chả')).toBeInTheDocument();
  expect(within(dinner).queryByText(/gợi ý/i)).not.toBeInTheDocument();
  expect(within(dinner).getByRole('link', { name: 'Thêm món vào bữa tối' })).toHaveAttribute(
    'href', '/add?meal=dinner&date=2026-12-23',
  );
});

test('the week strip switches days and cannot go into the future', async () => {
  const { user } = renderApp('/');
  const week = await screen.findByRole('navigation', { name: 'Các ngày trong tuần' });
  expect(within(week).getByRole('button', { name: 'Thứ Sáu, 25/12' })).toBeDisabled();
  expect(within(week).getByRole('button', { name: 'Tuần sau' })).toBeDisabled();
  await user.click(within(week).getByRole('button', { name: 'Thứ Hai, 21/12' }));
  expect(await screen.findByRole('heading', { name: 'Thứ Hai, 21/12', level: 1 })).toBeInTheDocument();
  await user.click(within(week).getByRole('button', { name: 'Tuần trước' }));
  expect(await screen.findByRole('heading', { name: 'Thứ Hai, 14/12', level: 1 })).toBeInTheDocument();
});

test('asks once whether yesterday was fully logged', async () => {
  const store = demoStore((d) => {
    d.days = d.days.map((x) => (x.date === '2026-12-23' ? { ...x, complete: false } : x));
  });
  const { user } = renderApp('/', { store });
  expect(await screen.findByText(/Hôm qua .*log đủ chưa\?/)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Đủ rồi' }));
  await waitFor(() => expect(screen.queryByText(/Hôm qua .*log đủ chưa\?/)).not.toBeInTheDocument());
  expect((await store.listDays()).find((d) => d.date === '2026-12-23')?.complete).toBe(true);
});

test('drinking mode logs a can of beer in one tap', async () => {
  const { user, store } = renderApp('/');
  await user.selectOptions(await screen.findByRole('combobox', { name: 'Chế độ ngày' }), 'drinking');
  await user.click(await screen.findByRole('button', { name: '+ 1 lon bia' }));
  await waitFor(async () =>
    expect((await store.listEntries('2026-12-24', '2026-12-24')).map((e) => e.name)).toContain('Bia'),
  );
  expect(await screen.findByRole('img', { name: 'Đã ăn 925 trên 1.800 kcal' })).toBeInTheDocument();
});

test('the quick-add box hands the text to the add screen', async () => {
  const { user } = renderApp('/');
  await user.type(await screen.findByRole('textbox', { name: 'Thêm nhanh' }), 'pho bo{Enter}');
  expect(await screen.findByRole('heading', { name: 'Thêm món' })).toBeInTheDocument();
});
