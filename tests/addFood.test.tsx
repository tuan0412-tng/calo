import { screen, waitFor, within } from '@testing-library/react';
import { vi } from 'vitest';
import { MemoryStore } from '../src/data/memoryStore';
import { StoreError, type Store } from '../src/data/store';
import { FIXED_NOW, renderApp } from './helpers';

const onDay = (store: Store, date = '2026-12-24') => store.listEntries(date, date);
const backOnToday = (name = 'Hôm nay') => screen.findByRole('heading', { name, level: 1 });

test('phở bò + 2 trứng luộc: 570 kcal and what is left after this meal', async () => {
  const { user, store } = renderApp('/add');
  await user.type(await screen.findByRole('searchbox', { name: 'Tìm món' }), 'pho bo');
  await user.click(screen.getByRole('option', { name: /Phở bò tái/ }));
  await user.click(screen.getByRole('button', { name: '+ 2 trứng luộc · 150' }));
  const save = screen.getByRole('button', { name: /Lưu vào bữa Tối/ });
  expect(save).toHaveTextContent('570 kcal');
  expect(screen.getByText(/^Sau bữa này:/)).toHaveTextContent('Sau bữa này: còn 450 kcal · protein 76 / 130 g');
  await user.click(save);
  await backOnToday();
  expect((await onDay(store)).find((e) => e.name === 'Phở bò tái')).toMatchObject({
    meal: 'dinner', qty: 1, unitLabel: 'tô vừa', addOns: ['+ 2 trứng luộc'], macros: { kcal: 570, protein: 38 },
  });
});

test('serving chips and a custom amount scale the dish', async () => {
  const { user } = renderApp('/add?q=pho%20bo%20tai');
  const save = await screen.findByRole('button', { name: /Lưu vào bữa/ });
  expect(save).toHaveTextContent('420 kcal');
  await user.click(screen.getByRole('button', { name: '½' }));
  expect(save).toHaveTextContent('210 kcal');
  await user.click(screen.getByRole('button', { name: 'Khác' }));
  const portions = screen.getByLabelText('Số phần');
  await user.clear(portions);
  await user.type(portions, '0,75');
  expect(save).toHaveTextContent('315 kcal');
});

test('quick entry saves kcal and protein as "Nhập nhanh"', async () => {
  const { user, store } = renderApp('/add?meal=extra');
  await user.click(await screen.findByRole('tab', { name: 'Gõ nhanh' }));
  await user.type(screen.getByLabelText('kcal'), '300');
  await user.type(screen.getByLabelText('Protein (g)'), '20');
  await user.click(screen.getByRole('button', { name: 'Thêm nhập nhanh' }));
  await backOnToday();
  expect((await onDay(store)).find((e) => e.name === 'Nhập nhanh')).toMatchObject({
    meal: 'extra', foodId: null, macros: { kcal: 300, protein: 20, carb: 0, fat: 0 },
  });
});

test('a failed save keeps the dish, portion and add-ons, and retry works', async () => {
  const store = MemoryStore.demo(FIXED_NOW);
  const add = vi.spyOn(store, 'addEntry').mockRejectedValueOnce(new StoreError('mất mạng', 'offline'));
  const { user } = renderApp('/add?q=pho%20bo%20tai', { store });
  await user.click(await screen.findByRole('button', { name: '1,5' }));
  await user.click(screen.getByRole('button', { name: '+ 2 trứng luộc · 150' }));
  await user.click(screen.getByRole('button', { name: /Lưu vào bữa/ }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Chưa lưu được');
  expect(screen.getByRole('button', { name: '1,5' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: '+ 2 trứng luộc · 150' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: /Lưu vào bữa/ })).toHaveTextContent('780 kcal');
  await user.click(screen.getByRole('button', { name: 'Thử lại' }));
  await backOnToday();
  expect(add).toHaveBeenCalledTimes(2);
});

test('meal and day come from the address', async () => {
  const { user, store } = renderApp('/add?meal=lunch&date=2026-12-23&q=bun%20bo');
  await user.click(await screen.findByRole('button', { name: /Lưu vào bữa Trưa/ }));
  await backOnToday('Hôm qua');
  expect((await onDay(store, '2026-12-23')).filter((e) => e.name === 'Bún bò Huế' && e.meal === 'lunch')).toHaveLength(1);
});

test('a dinner idea on Today opens with the dish and add-on already picked', async () => {
  const { user } = renderApp('/');
  await user.click(await screen.findByRole('link', { name: /Phở bò tái \+ 2 trứng luộc/ }));
  expect(await screen.findByRole('heading', { name: 'Phở bò tái', level: 2 })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '+ 2 trứng luộc · 150' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: /Lưu vào bữa Tối/ })).toHaveTextContent('570 kcal');
});

test('copies yesterday’s lunch in one tap', async () => {
  const { user, store } = renderApp('/add?meal=lunch');
  await user.click(await screen.findByRole('button', { name: 'Chép bữa trưa hôm qua' }));
  await backOnToday();
  const lunch = (await onDay(store)).filter((e) => e.meal === 'lunch');
  expect(lunch.map((e) => e.name)).toEqual(['Cơm tấm sườn trứng', 'Cơm tấm sườn trứng']);
});

test('keyboard: arrow down picks the next result and Enter saves it', async () => {
  const { user, store } = renderApp('/add');
  await user.type(await screen.findByRole('searchbox', { name: 'Tìm món' }), 'pho bo');
  await user.keyboard('{ArrowDown}');
  expect(screen.getByRole('heading', { name: 'Phở bò chín', level: 2 })).toBeInTheDocument();
  await user.keyboard('{Enter}');
  await backOnToday();
  expect((await onDay(store)).some((e) => e.name === 'Phở bò chín' && e.macros.kcal === 520)).toBe(true);
});

test('a usual meal saves in one tap', async () => {
  const { user, store } = renderApp('/add?meal=lunch');
  await user.click(await screen.findByRole('button', { name: 'Cơm VP thường ngày · 640' }));
  await backOnToday();
  expect((await onDay(store)).some((e) => e.name === 'Cơm VP thường ngày' && e.meal === 'lunch')).toBe(true);
});

test('deleting an entry can be undone from the toast', async () => {
  const { user, store } = renderApp('/');
  await user.click(within(await screen.findByRole('region', { name: 'Trưa' })).getByRole('button', { name: /Cơm tấm sườn trứng/ }));
  const sheet = await screen.findByRole('dialog', { name: 'Cơm tấm sườn trứng' });
  await user.click(within(sheet).getByRole('button', { name: 'Xoá món này' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(within(screen.getByRole('region', { name: 'Trưa' })).queryByText('Cơm tấm sườn trứng')).not.toBeInTheDocument();
  await user.click(await screen.findByRole('button', { name: 'Hoàn tác' }));
  expect(await within(screen.getByRole('region', { name: 'Trưa' })).findByText('Cơm tấm sườn trứng')).toBeInTheDocument();
  expect((await onDay(store)).filter((e) => e.name === 'Cơm tấm sườn trứng')).toHaveLength(1);
});

test('editing an entry changes the portion and moves it to another meal', async () => {
  const { user, store } = renderApp('/');
  await user.click(within(await screen.findByRole('region', { name: 'Trưa' })).getByRole('button', { name: /Cơm tấm sườn trứng/ }));
  const sheet = await screen.findByRole('dialog', { name: 'Cơm tấm sườn trứng' });
  expect(within(sheet).getByText(/^Bữa trưa · ghi lúc \d\d:\d\d$/)).toBeInTheDocument();
  await user.click(within(sheet).getByRole('button', { name: '½' }));
  await user.click(within(sheet).getByRole('button', { name: 'Tối' }));
  await user.click(within(sheet).getByRole('button', { name: 'Lưu thay đổi' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect((await onDay(store)).find((e) => e.name === 'Cơm tấm sườn trứng')).toMatchObject({
    meal: 'dinner', qty: 0.5, macros: { kcal: 390, protein: 19 },
  });
  expect(within(screen.getByRole('region', { name: 'Tối' })).getByText('Cơm tấm sườn trứng')).toBeInTheDocument();
});

test('raw cuts are searchable: 150 g ba chỉ is logged and the cut joins the library', async () => {
  const { user, store } = renderApp('/add');
  await user.type(await screen.findByRole('searchbox', { name: 'Tìm món' }), 'ba chi');
  await user.click(screen.getByRole('option', { name: /Thịt heo ba chỉ \(sống\)/ }));
  expect(screen.queryByText('100 g ≈ 100 g')).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Khác' }));
  const grams = screen.getByLabelText('Gram');
  await user.clear(grams);
  await user.type(grams, '150');
  const save = screen.getByRole('button', { name: /Lưu vào bữa/ });
  expect(save).toHaveTextContent('777 kcal');
  await user.click(save);
  await backOnToday();
  const inLibrary = (await store.listFoods()).filter((f) => f.name === 'Thịt heo ba chỉ (sống)');
  expect(inLibrary).toHaveLength(1);
  expect(inLibrary[0].id).not.toMatch(/^ing:/);
  expect((await onDay(store)).find((e) => e.name === 'Thịt heo ba chỉ (sống)')).toMatchObject({
    foodId: inLibrary[0].id, qty: 1.5, unitLabel: '100 g', macros: { kcal: 777 },
  });
});

test('a failed save of a raw cut is retried without copying it into the library twice', async () => {
  const store = MemoryStore.demo(FIXED_NOW);
  const add = vi.spyOn(store, 'addEntry').mockRejectedValueOnce(new StoreError('mất mạng', 'offline'));
  const { user } = renderApp('/add', { store });
  await user.type(await screen.findByRole('searchbox', { name: 'Tìm món' }), 'uc ga bo da');
  await user.click(screen.getByRole('button', { name: /Lưu vào bữa/ }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Chưa lưu được');
  await user.click(screen.getByRole('button', { name: 'Thử lại' }));
  await backOnToday();
  expect(add).toHaveBeenCalledTimes(2);
  expect((await store.listFoods()).filter((f) => f.name === 'Ức gà bỏ da (sống)')).toHaveLength(1);
});

test('the bottom search bar rides above the phone keyboard', async () => {
  const listeners: Record<string, () => void> = {};
  const vv = { height: 844, offsetTop: 0, addEventListener: (t: string, f: () => void) => (listeners[t] = f), removeEventListener: vi.fn() };
  Object.defineProperty(window, 'visualViewport', { configurable: true, value: vv });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 });
  try {
    const { unmount } = renderApp('/add');
    await screen.findByRole('searchbox', { name: 'Tìm món' });
    const kb = () => document.documentElement.style.getPropertyValue('--kb');
    expect(kb()).toBe('0px');
    vv.height = 508; // bàn phím mở, cao 336 px
    listeners.resize();
    expect(kb()).toBe('336px');
    unmount();
    expect(kb()).toBe('');
  } finally {
    Reflect.deleteProperty(window, 'visualViewport');
  }
});
