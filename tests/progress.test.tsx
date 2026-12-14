import { screen, waitFor, within } from '@testing-library/react';
import { vi } from 'vitest';
import { MemoryStore } from '../src/data/memoryStore';
import { StoreError } from '../src/data/store';
import { checkinData } from './checkinFixture';
import { renderApp } from './helpers';

/** 8 giờ sáng (giờ Việt Nam) của một ngày */
const morningOf = (date: string) => () => new Date(`${date}T01:00:00Z`);

function setup(date: string, opts: { until?: string; edit?: (d: ReturnType<typeof checkinData>) => void } = {}) {
  const data = checkinData({ until: opts.until });
  opts.edit?.(data);
  const now = morningOf(date);
  const store = new MemoryStore({ now, session: { email: 'ban@calo.app' }, data });
  return renderApp('/progress', { store, now });
}

test('Monday check-in shows the numbers from the spec, and Đồng ý sets the new target', async () => {
  const { user, store } = setup('2027-01-04');
  const card = await screen.findByRole('region', { name: 'Check-in tuần 3' });
  expect(card).toHaveTextContent('Log đủ 14/14 ngày');
  expect(card).toHaveTextContent(
    '2 tuần qua bạn ăn trung bình 1.850 kcal, xu hướng giảm 0,6 kg → TDEE thật ≈ 2.180 kcal.',
  );
  expect(within(card).getByText('1.700 kcal')).toBeInTheDocument();

  await user.click(within(card).getByRole('button', { name: 'Đồng ý' }));
  expect(await within(card).findByText(/Đã cập nhật: mục tiêu mới 1\.700 kcal/)).toBeInTheDocument();
  const profile = await store.getProfile();
  expect(profile?.targets).toEqual({ kcal: 1700, protein: 130, carb: 170, fat: 55 });
  expect(profile?.tdee).toBe(2180);
  expect(await store.listCheckins()).toEqual([
    expect.objectContaining({ weekStart: '2027-01-04', status: 'accepted', avgKcal: 1850, tdee: 2180, proposedKcal: 1700 }),
  ]);
  expect(within(card).queryByRole('button', { name: 'Đồng ý' })).not.toBeInTheDocument();
});

test('Giữ nguyên keeps the targets and closes this week\'s check-in', async () => {
  const { user, store } = setup('2027-01-04');
  const card = await screen.findByRole('region', { name: 'Check-in tuần 3' });
  await user.click(within(card).getByRole('button', { name: 'Giữ nguyên' }));
  expect(await within(card).findByText(/Giữ nguyên 1\.800 kcal/)).toBeInTheDocument();
  const profile = await store.getProfile();
  expect(profile?.targets.kcal).toBe(1800);
  expect(profile?.tdee).toBe(2300);
  expect(await store.listCheckins()).toEqual([expect.objectContaining({ weekStart: '2027-01-04', status: 'kept' })]);
});

test('if saving fails nothing changes, and Thử lại finishes the check-in', async () => {
  const { user, store } = setup('2027-01-04');
  const save = vi.spyOn(store, 'saveProfile').mockRejectedValueOnce(new StoreError('mất mạng', 'offline'));
  const card = await screen.findByRole('region', { name: 'Check-in tuần 3' });
  await user.click(within(card).getByRole('button', { name: 'Đồng ý' }));
  expect(await within(card).findByText(/Chưa lưu được/)).toBeInTheDocument();
  expect(await store.listCheckins()).toEqual([]);
  expect((await store.getProfile())?.targets.kcal).toBe(1800);
  await user.click(within(card).getByRole('button', { name: 'Thử lại' }));
  await waitFor(async () => expect((await store.getProfile())?.targets.kcal).toBe(1700));
  expect(save).toHaveBeenCalledTimes(2);
});

test('ten days in: not enough data yet, and how many more days it takes', async () => {
  setup('2026-12-31', { until: '2026-12-30' });
  expect(await screen.findByText('Chưa đủ dữ liệu: cần thêm 4 ngày log đủ')).toBeInTheDocument();
  expect(screen.getByText(/Sớm nhất Thứ Hai, 04\/01/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Đồng ý' })).not.toBeInTheDocument();
});

test('trend weight, what is left, forecast and the cards', async () => {
  setup('2027-01-04');
  expect(await screen.findByRole('heading', { name: 'Tiến độ' })).toBeInTheDocument();
  expect(screen.getByText('Thứ Hai, 04/01/2027 · tuần 4')).toBeInTheDocument();
  expect(screen.getByText('−1,4 kg từ 68,0 · còn 6,6 kg tới 60')).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Biểu đồ cân nặng: xu hướng giảm' })).toBeInTheDocument();
  expect(screen.getByText('Dự kiến chạm 60 kg: khoảng cuối tháng 6/2027 (đã tính tuần Tết)')).toBeInTheDocument();

  const waist = screen.getByRole('region', { name: 'Vòng bụng' });
  expect(waist).toHaveTextContent('89 cm');
  expect(waist).toHaveTextContent('mục tiêu < 82 cm');
  expect(screen.getByRole('region', { name: '% mỡ ước tính' })).toHaveTextContent('~23%');
  const protein = screen.getByRole('region', { name: 'Protein TB 7 ngày' });
  expect(protein).toHaveTextContent('112 g');
  expect(protein).toHaveTextContent('thiếu 18 g/ngày');
});

test('weekly table: newest week first, with logs, averages, trend and real TDEE', async () => {
  setup('2027-01-04');
  const table = await screen.findByRole('table', { name: 'Theo tuần' });
  const rows = within(table).getAllByRole('row').slice(1);
  expect(rows).toHaveLength(3);
  for (const text of ['Tuần 3 · 28/12–03/01', '7/7', '1.843', '112', '66,9 → 66,6', '2.180']) {
    expect(rows[0]).toHaveTextContent(text);
  }
  for (const text of ['Tuần 1 · 14–20/12', '0/7', '68,0 → 67,2']) expect(rows[2]).toHaveTextContent(text);
  expect(within(rows[2]).getAllByText('—')).toHaveLength(3);
});

test('a light warning when protein stays under 100 g three days running', async () => {
  setup('2027-01-04', {
    edit: (d) => {
      for (const e of d.entries) if (e.date >= '2027-01-01') e.macros = { ...e.macros, protein: 80 };
    },
  });
  expect(await screen.findByText(/Protein dưới 100 g ba ngày liền/)).toBeInTheDocument();
});

test('no waist measured yet: the card offers to open the weight sheet', async () => {
  const { user } = setup('2027-01-04', { edit: (d) => void (d.measurements = []) });
  const waist = await screen.findByRole('region', { name: 'Vòng bụng' });
  expect(screen.queryByRole('region', { name: '% mỡ ước tính' })).not.toBeInTheDocument();
  await user.click(within(waist).getByRole('button', { name: 'Đo vòng bụng' }));
  expect(await screen.findByRole('dialog', { name: 'Cân sáng nay' })).toBeInTheDocument();
});

test('% mỡ uses the Navy formula for men, so it is hidden for a female profile', async () => {
  setup('2027-01-04', { edit: (d) => void (d.profile = { ...d.profile!, sex: 'female' }) });
  expect(await screen.findByRole('region', { name: 'Vòng bụng' })).toBeInTheDocument();
  expect(screen.queryByRole('region', { name: '% mỡ ước tính' })).not.toBeInTheDocument();
});
