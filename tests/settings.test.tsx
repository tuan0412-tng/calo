import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { vi } from 'vitest';
import { buildDemo } from '../src/data/demoData';
import { MemoryStore } from '../src/data/memoryStore';
import { FIXED_NOW, renderApp } from './helpers';

const blobs: Blob[] = [];
const downloads: string[] = [];
beforeEach(() => {
  blobs.length = 0;
  downloads.length = 0;
  Object.assign(URL, {
    createObjectURL: vi.fn((b: Blob) => {
      blobs.push(b);
      return 'blob:calo';
    }),
    revokeObjectURL: vi.fn(),
  });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push(this.download);
  });
});

function demoStore(edit: (d: ReturnType<typeof buildDemo>) => void = () => {}) {
  const data = buildDemo('2026-12-24');
  edit(data);
  return new MemoryStore({ now: FIXED_NOW, session: { email: 'ban@calo.app' }, data });
}

test('first run: the spec numbers give 1.800 kcal · 130 · 195 · 55, then weight and starter foods are saved', async () => {
  const store = new MemoryStore({ now: FIXED_NOW, session: { email: 'ban@calo.app' } });
  const { user } = renderApp('/', { store });
  expect(await screen.findByRole('heading', { name: 'Chào bạn' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Bắt đầu thiết lập' }));

  expect(screen.getByText('Bước 2/3')).toBeInTheDocument();
  await user.type(screen.getByLabelText('Năm sinh'), '2004');
  await user.type(screen.getByLabelText('Chiều cao (cm)'), '164');
  await user.type(screen.getByLabelText('Cân hiện tại (kg)'), '68');
  await user.type(screen.getByLabelText('Cân mục tiêu (kg)'), '60');
  await user.click(screen.getByRole('button', { name: /Tập 3–5 buổi\/tuần/ }));
  await user.click(screen.getByRole('button', { name: /^Vừa/ }));
  const card = screen.getByRole('region', { name: 'Mục tiêu mỗi ngày của bạn' });
  expect(card).toHaveTextContent('1.800 kcal');
  for (const t of ['130 g', '195 g', '55 g']) expect(card).toHaveTextContent(t);
  expect(card).toHaveTextContent('TDEE ước tính ~2.300 kcal · dự kiến chạm 60 kg khoảng đầu tháng 5/2027');
  await user.click(screen.getByRole('button', { name: 'Tiếp tục' }));

  expect(screen.getByText('Bước 3/3')).toBeInTheDocument();
  expect(screen.getByLabelText('Cân sáng nay (kg)')).toHaveValue('68');
  await user.click(screen.getByRole('button', { name: 'Bắt đầu dùng' }));
  expect(await screen.findByRole('heading', { name: 'Chưa ghi bữa nào' })).toBeInTheDocument();

  const profile = await store.getProfile();
  expect(profile).toMatchObject({
    sex: 'male', birthYear: 2004, heightCm: 164, goalKg: 60, activity: 1.465, rate: 'medium', tdee: 2300,
    startDate: '2026-12-24', checkinWeekday: 1,
  });
  expect(profile?.targets).toEqual({ kcal: 1800, protein: 130, carb: 195, fat: 55 });
  expect(await store.listWeights()).toEqual([{ date: '2026-12-24', kg: 68 }]);
  expect((await store.listFoods()).length).toBe(26);
});

test('first run opened on another page still ends on Hôm nay', async () => {
  const store = new MemoryStore({ now: FIXED_NOW, session: { email: 'ban@calo.app' } });
  const { user } = renderApp('/progress', { store });
  await user.click(await screen.findByRole('button', { name: 'Bắt đầu thiết lập' }));
  await user.type(screen.getByLabelText('Năm sinh'), '2004');
  await user.type(screen.getByLabelText('Chiều cao (cm)'), '164');
  await user.type(screen.getByLabelText('Cân hiện tại (kg)'), '68');
  await user.type(screen.getByLabelText('Cân mục tiêu (kg)'), '60');
  await user.click(screen.getByRole('button', { name: 'Tiếp tục' }));
  await user.click(screen.getByRole('button', { name: 'Bắt đầu dùng' }));
  expect(await screen.findByRole('heading', { name: 'Chưa ghi bữa nào' })).toBeInTheDocument();
});

test('first run: Tiếp tục waits for valid numbers', async () => {
  const store = new MemoryStore({ now: FIXED_NOW, session: { email: 'ban@calo.app' } });
  const { user } = renderApp('/', { store });
  await user.click(await screen.findByRole('button', { name: 'Bắt đầu thiết lập' }));
  await user.type(screen.getByLabelText('Năm sinh'), '2004');
  await user.click(screen.getByRole('button', { name: 'Tiếp tục' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Nhập chiều cao, vd 164');
  expect(screen.getByText('Bước 2/3')).toBeInTheDocument();
  await user.type(screen.getByLabelText('Chiều cao (cm)'), '164');
  await user.type(screen.getByLabelText('Cân hiện tại (kg)'), '68');
  await user.type(screen.getByLabelText('Cân mục tiêu (kg)'), '70');
  await user.click(screen.getByRole('button', { name: 'Tiếp tục' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Cân mục tiêu cần thấp hơn cân hiện tại');
});

test('a manual target under 1.500 kcal is refused; 1.650 is saved', async () => {
  const { user, store } = renderApp('/settings');
  const card = await screen.findByRole('region', { name: 'Mục tiêu đang dùng' });
  await user.click(within(card).getByRole('button', { name: 'Sửa tay' }));
  const kcal = within(card).getByLabelText('Calo (kcal)');
  await user.clear(kcal);
  await user.type(kcal, '1400');
  await user.click(within(card).getByRole('button', { name: 'Lưu mục tiêu' }));
  expect(within(card).getByRole('alert')).toHaveTextContent('Mục tiêu tối thiểu 1.500 kcal');
  expect((await store.getProfile())?.targets.kcal).toBe(1800);

  await user.clear(kcal);
  await user.type(kcal, '1650');
  await user.click(within(card).getByRole('button', { name: 'Lưu mục tiêu' }));
  await waitFor(async () => expect((await store.getProfile())?.targets).toEqual({ kcal: 1650, protein: 130, carb: 195, fat: 55 }));
  expect(within(card).getByText('1.650 kcal')).toBeInTheDocument();
});

test('Lưu & tính lại mục tiêu: a new activity level recalculates from the formula', async () => {
  const { user, store } = renderApp('/settings');
  const form = await screen.findByRole('region', { name: 'Hồ sơ' });
  const kg = within(form).getByLabelText('Cân hiện tại (kg)');
  await user.clear(kg);
  await user.type(kg, '68');
  await user.click(within(form).getByRole('button', { name: 'Ít vận động' }));
  await user.click(within(form).getByRole('button', { name: 'Lưu & tính lại mục tiêu' }));
  await waitFor(async () => expect((await store.getProfile())?.targets).toEqual({ kcal: 1500, protein: 130, carb: 120, fat: 55 }));
  expect((await store.getProfile())?.tdee).toBe(1900);
  expect(within(form).getByRole('status')).toHaveTextContent('Đã tính lại: 1.500 kcal');
});

test('changing only the pace keeps the TDEE measured by check-ins', async () => {
  const store = demoStore((d) => {
    d.profile = { ...d.profile!, tdee: 2180, targets: { kcal: 1700, protein: 130, carb: 170, fat: 55 } };
  });
  const { user } = renderApp('/settings', { store });
  const form = await screen.findByRole('region', { name: 'Hồ sơ' });
  await user.click(within(form).getByRole('button', { name: 'Chậm · 0,27 kg/tuần' }));
  await user.click(within(form).getByRole('button', { name: 'Lưu & tính lại mục tiêu' }));
  await waitFor(async () => expect((await store.getProfile())?.targets).toEqual({ kcal: 1900, protein: 130, carb: 220, fat: 55 }));
  expect((await store.getProfile())?.tdee).toBe(2180);
});

test('only the waist goal changed: targets stay as they are', async () => {
  const store = demoStore((d) => {
    d.profile = { ...d.profile!, tdee: 2180, targets: { kcal: 1700, protein: 130, carb: 170, fat: 55 } };
  });
  const { user } = renderApp('/settings', { store });
  const form = await screen.findByRole('region', { name: 'Hồ sơ' });
  const waist = within(form).getByLabelText('Vòng bụng mục tiêu (cm)');
  await user.clear(waist);
  await user.type(waist, '80');
  await user.click(within(form).getByRole('button', { name: 'Lưu & tính lại mục tiêu' }));
  await waitFor(async () => expect((await store.getProfile())?.goalWaistCm).toBe(80));
  expect((await store.getProfile())?.targets.kcal).toBe(1700);
  expect(within(form).getByRole('status')).toHaveTextContent('Đã lưu hồ sơ, mục tiêu giữ nguyên');
});

test('export downloads calo-backup-<day>.json, and importing it brings the same data back', async () => {
  const { user, store } = renderApp('/settings');
  await user.click(await screen.findByRole('button', { name: 'Xuất file sao lưu' }));
  await waitFor(() => expect(downloads).toEqual(['calo-backup-2026-12-24.json']));
  const text = await blobs[0].text();
  const original = JSON.parse(text);

  // Dữ liệu đổi sau khi sao lưu
  await store.saveWeight({ date: '2026-12-24', kg: 70 });
  await store.deleteFood(original.foods[0].id);

  await user.upload(screen.getByLabelText('Nhập từ file'), new File([text], 'calo-backup-2026-12-24.json', { type: 'application/json' }));
  const confirm = await screen.findByRole('group', { name: 'Xác nhận nhập file' });
  expect(confirm).toHaveTextContent('Thay toàn bộ dữ liệu bằng bản sao lưu ngày 24/12/2026?');
  await user.click(within(confirm).getByRole('button', { name: 'Thay dữ liệu' }));
  expect(await screen.findByText('Đã nhập bản sao lưu')).toBeInTheDocument();

  const after = await store.exportAll();
  expect({ ...after, exportedAt: '' }).toEqual({ ...original, exportedAt: '' });
});

test('a file that is not a Calo backup is refused before anything is replaced', async () => {
  const { user, store } = renderApp('/settings');
  const before = await store.exportAll();
  await user.upload(await screen.findByLabelText('Nhập từ file'), new File(['{"hello":1}'], 'notes.json', { type: 'application/json' }));
  expect(await screen.findByText('File này không phải bản sao lưu của Calo')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Thay dữ liệu' })).not.toBeInTheDocument();
  expect({ ...(await store.exportAll()), exportedAt: '' }).toEqual({ ...before, exportedAt: '' });
});

test('check-in day, reminder times, today\'s mode and signing out', async () => {
  const { user, store } = renderApp('/settings');
  await user.selectOptions(await screen.findByLabelText('Ngày check-in tuần'), 'Chủ Nhật');
  await waitFor(async () => expect((await store.getProfile())?.checkinWeekday).toBe(0));

  await user.click(screen.getByRole('button', { name: 'Sửa giờ nhắc' }));
  fireEvent.change(screen.getByLabelText('Giờ nhắc 1'), { target: { value: '12:30' } });
  await user.click(screen.getByRole('button', { name: 'Lưu giờ nhắc' }));
  await waitFor(async () => expect((await store.getProfile())?.reminders).toEqual(['12:30', '20:30']));

  const mode = screen.getByRole('group', { name: 'Chế độ hôm nay' });
  await user.click(within(mode).getByRole('button', { name: /Tết \/ nghỉ/ }));
  await waitFor(async () => expect((await store.listDays()).find((d) => d.date === '2026-12-24')?.mode).toBe('break'));

  await user.click(screen.getByRole('button', { name: 'Đăng xuất' }));
  expect(await screen.findByRole('button', { name: 'Đăng nhập' })).toBeInTheDocument();
});
