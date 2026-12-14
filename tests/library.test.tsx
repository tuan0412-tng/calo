import { screen, waitFor, within } from '@testing-library/react';
import { FIXED_NOW, renderApp } from './helpers';
import { MemoryStore } from '../src/data/memoryStore';
import { StoreError, type Store } from '../src/data/store';
import type { Food, Macros } from '../src/data/types';

const m = (kcal: number, protein: number, carb: number, fat: number): Macros => ({ kcal, protein, carb, fat });

const ingredient = (name: string, label: string, grams: number | null, macros: Macros): Food => ({
  id: '', name, aliases: [], units: [{ id: 'u1', label, grams, macros, mine: false }], addOns: [],
  trust: 'reference', isCombo: false, components: [], favorite: false, lastEatenAt: null,
});

async function storeWithIngredients() {
  const store = MemoryStore.demo(FIXED_NOW);
  await store.saveFood(ingredient('Cơm tấm', '200 g', 200, m(260, 4, 57, 1)));
  await store.saveFood(ingredient('Sườn nướng', '1 miếng · 120 g', 120, m(300, 28, 10, 18)));
  await store.saveFood(ingredient('Trứng ốp la', '1 quả', null, m(90, 6, 1, 7)));
  await store.saveFood(ingredient('Mỡ hành + đồ chua', '1 phần', null, m(70, 0, 4, 4)));
  return store;
}

const table = () => screen.getByRole('table', { name: 'Danh sách món' });
const rowNames = () => within(table()).queryAllByRole('rowheader').map((th) => within(th).getByRole('link').textContent);
const editor = (name: 'Tạo món' | 'Sửa món') => screen.findByRole('region', { name });
const inGroup = (scope: HTMLElement, name: string) => within(within(scope).getByRole('group', { name }));
const foodNamed = async (store: Store, name: string) => (await store.listFoods()).find((f) => f.name === name);

test('the library shows counts, numbers, where they come from and when it was last eaten', async () => {
  renderApp('/library');
  expect(await screen.findByRole('heading', { level: 1, name: 'Kho món' })).toBeInTheDocument();
  expect(screen.getByText('26 món · 2 bữa quen · 0 đã cân')).toBeInTheDocument();
  const row = within(table()).getByRole('row', { name: /^Cơm tấm sườn trứng/ });
  expect(within(row).getByText('780')).toBeInTheDocument();
  expect(within(row).getByText('Tham khảo')).toBeInTheDocument();
  expect(within(row).getByText('Hôm nay')).toBeInTheDocument();
  expect(within(within(table()).getByRole('row', { name: /^Bia/ })).getByText('Chưa ăn')).toBeInTheDocument();
});

test('filters: Bữa quen shows only combos, Đồ uống only drinks, and search narrows the list', async () => {
  const { user } = renderApp('/library');
  await user.click(await screen.findByRole('button', { name: 'Bữa quen' }));
  expect(rowNames().sort()).toEqual(['Cơm VP thường ngày', 'Sáng protein']);
  await user.click(screen.getByRole('button', { name: 'Đồ uống' }));
  expect(rowNames()).toContain('Bia');
  expect(rowNames()).toContain('Trà sữa trân châu');
  expect(rowNames()).not.toContain('Phở bò tái');
  await user.click(screen.getByRole('button', { name: 'Tất cả' }));
  await user.type(screen.getByRole('searchbox', { name: 'Tìm trong kho' }), 'pho bo');
  expect(rowNames().sort()).toEqual(['Phở bò chín', 'Phở bò tái']);
});

test('composing a dish from parts adds up to 780 kcal and 38 g protein', async () => {
  const store = await storeWithIngredients();
  const { user } = renderApp('/library/new', { store });
  const ed = await editor('Tạo món');
  await user.click(within(ed).getByRole('button', { name: 'Ghép thành phần' }));
  await user.type(within(ed).getByRole('textbox', { name: 'Tên món' }), 'Cơm tấm sườn trứng (quán đầu hẻm)');
  await user.click(within(ed).getByRole('button', { name: '+ Thêm thành phần' }));
  const sheet = await screen.findByRole('dialog', { name: 'Thêm thành phần' });
  const pick = async (query: string, option: RegExp) => {
    const box = within(sheet).getByRole('searchbox', { name: 'Tìm thành phần' });
    await user.clear(box);
    await user.type(box, query);
    await user.click(within(sheet).getByRole('button', { name: option }));
    await user.click(within(sheet).getByRole('button', { name: 'Thêm vào món' }));
  };
  await pick('com tam', /^Cơm tấm · 200 g/);
  await pick('suon nuong', /^Sườn nướng · /);
  await pick('trung op', /^Trứng ốp la · /);
  await pick('mo hanh', /^Mỡ hành \+ đồ chua · /);
  // không có trong kho thì nhập tay
  await user.click(within(sheet).getByRole('button', { name: 'Nhập tay' }));
  await user.type(within(sheet).getByRole('textbox', { name: 'Tên thành phần' }), 'Nước mắm pha');
  await user.type(within(sheet).getByRole('textbox', { name: 'Lượng' }), '3 muỗng');
  await user.type(within(sheet).getByRole('textbox', { name: 'kcal' }), '60');
  await user.type(within(sheet).getByRole('textbox', { name: 'Carb (g)' }), '20');
  await user.click(within(sheet).getByRole('button', { name: 'Thêm vào món' }));
  await user.click(within(sheet).getByRole('button', { name: 'Xong' }));

  const parts = within(within(ed).getByRole('list', { name: 'Thành phần' })).getAllByRole('listitem');
  expect(parts.map((li) => li.querySelector('.part-name')?.textContent)).toEqual([
    'Cơm tấm', 'Sườn nướng', 'Trứng ốp la', 'Mỡ hành + đồ chua', 'Nước mắm pha',
  ]);
  const total = inGroup(ed, 'Tổng mỗi phần');
  expect(total.getByText('780')).toBeInTheDocument();
  expect(total.getByText('38')).toBeInTheDocument();

  await user.click(within(ed).getByRole('button', { name: 'Lưu món' }));
  await waitFor(async () => {
    const saved = await foodNamed(store, 'Cơm tấm sườn trứng (quán đầu hẻm)');
    expect(saved?.units[0].macros).toEqual(m(780, 38, 92, 30));
    expect(saved?.components.map((c) => [c.name, c.amount])).toEqual([
      ['Cơm tấm', '200 g'], ['Sườn nướng', '1 miếng · 120 g'], ['Trứng ốp la', '1 quả'],
      ['Mỡ hành + đồ chua', '1 phần'], ['Nước mắm pha', '3 muỗng'],
    ]);
  });
  expect(await screen.findByRole('link', { name: 'Cơm tấm sườn trứng (quán đầu hẻm)' })).toBeInTheDocument();
});

test('a typed-in dish with a "của tôi" portion, a hidden-calorie add-on and weighed numbers', async () => {
  const { user, store } = renderApp('/library/new');
  const ed = await editor('Tạo món');
  await user.type(within(ed).getByRole('textbox', { name: 'Tên món' }), 'Cơm gà xối mỡ');
  const main = inGroup(ed, 'Khẩu phần chính');
  await user.clear(main.getByRole('textbox', { name: 'Khẩu phần' }));
  await user.type(main.getByRole('textbox', { name: 'Khẩu phần' }), '1 dĩa');
  await user.type(main.getByRole('textbox', { name: 'Gram' }), '350');
  await user.type(main.getByRole('textbox', { name: 'kcal' }), '750');
  await user.type(main.getByRole('textbox', { name: 'Protein (g)' }), '35');
  await user.type(main.getByRole('textbox', { name: 'Carb (g)' }), '80');
  await user.type(main.getByRole('textbox', { name: 'Fat (g)' }), '30');

  await user.click(within(ed).getByRole('button', { name: '+ Thêm khẩu phần' }));
  const unit = inGroup(ed, 'Khẩu phần mới');
  await user.type(unit.getByRole('textbox', { name: 'Tên khẩu phần' }), 'dĩa nhỏ');
  await user.type(unit.getByRole('textbox', { name: 'Gram' }), '300');
  expect(unit.getByRole('textbox', { name: 'kcal' })).toHaveValue('643');
  expect(unit.getByRole('checkbox', { name: /của tôi/ })).toBeChecked();
  await user.click(unit.getByRole('button', { name: 'Thêm khẩu phần' }));

  await user.click(within(ed).getByRole('button', { name: '+ Thêm calo ẩn' }));
  const addOn = inGroup(ed, 'Calo ẩn mới');
  await user.type(addOn.getByRole('textbox', { name: 'Tên' }), 'da gà');
  await user.type(addOn.getByRole('textbox', { name: 'kcal' }), '120');
  await user.type(addOn.getByRole('textbox', { name: 'Protein (g)' }), '6');
  await user.click(addOn.getByRole('button', { name: 'Thêm calo ẩn' }));

  await user.click(inGroup(ed, 'Độ tin cậy của số liệu').getByRole('button', { name: 'Đã cân' }));
  await user.click(within(ed).getByRole('button', { name: 'Lưu món' }));

  await waitFor(async () => {
    const f = await foodNamed(store, 'Cơm gà xối mỡ');
    expect(f?.trust).toBe('weighed');
    expect(f?.units.map((u) => [u.label, u.grams, u.macros, u.mine])).toEqual([
      ['1 dĩa', 350, m(750, 35, 80, 30), false],
      ['dĩa nhỏ', 300, m(643, 30, 69, 26), true],
    ]);
    expect(f?.addOns).toEqual([{ label: '+ da gà', macros: m(120, 6, 0, 0) }]);
  });
  // trong kho, khẩu phần "của tôi" là khẩu phần mặc định
  const row = within(table()).getByRole('row', { name: /^Cơm gà xối mỡ/ });
  expect(within(row).getByText('dĩa nhỏ của tôi · 300 g')).toBeInTheDocument();
  expect(within(row).getByText('643')).toBeInTheDocument();
  expect(within(row).getByText('Đã cân')).toBeInTheDocument();
});

test('deleting a food keeps the meals already logged with it', async () => {
  const { user, store } = renderApp('/library');
  await user.click(await screen.findByRole('link', { name: 'Cơm tấm sườn trứng' }));
  const ed = await editor('Sửa món');
  expect(within(ed).getByRole('textbox', { name: 'Tên món' })).toHaveValue('Cơm tấm sườn trứng');
  await user.click(within(ed).getByRole('button', { name: 'Xoá món' }));
  await user.click(within(ed).getByRole('button', { name: 'Xoá hẳn' }));
  await waitFor(() => expect(screen.queryByRole('link', { name: 'Cơm tấm sườn trứng' })).not.toBeInTheDocument());
  expect(await foodNamed(store, 'Cơm tấm sườn trứng')).toBeUndefined();

  await user.click(screen.getAllByRole('link', { name: 'Hôm nay' })[0]);
  expect(await screen.findByRole('img', { name: 'Đã ăn 780 trên 1.800 kcal' })).toBeInTheDocument();
  expect(within(screen.getByRole('region', { name: 'Trưa' })).getByRole('button', { name: /Cơm tấm sườn trứng/ })).toBeInTheDocument();
});

test('changing a food\'s numbers does not change meals logged before', async () => {
  const { user, store } = renderApp('/library');
  await user.click(await screen.findByRole('link', { name: 'Cơm tấm sườn trứng' }));
  const ed = await editor('Sửa món');
  const kcal = inGroup(ed, 'Khẩu phần chính').getByRole('textbox', { name: 'kcal' });
  expect(kcal).toHaveValue('780');
  await user.clear(kcal);
  await user.type(kcal, '700');
  await user.click(within(ed).getByRole('button', { name: 'Lưu món' }));
  await waitFor(async () => expect((await foodNamed(store, 'Cơm tấm sườn trứng'))?.units[0].macros.kcal).toBe(700));

  await user.click(screen.getAllByRole('link', { name: 'Hôm nay' })[0]);
  expect(await screen.findByRole('img', { name: 'Đã ăn 780 trên 1.800 kcal' })).toBeInTheDocument();
});

test('a dish missing while adding food can be created and comes back picked', async () => {
  const { user } = renderApp('/add?meal=dinner&q=banh%20xeo');
  await user.click(await screen.findByRole('link', { name: 'tạo món mới' }));
  const ed = await editor('Tạo món');
  expect(within(ed).getByRole('textbox', { name: 'Tên món' })).toHaveValue('banh xeo');
  await user.type(inGroup(ed, 'Khẩu phần chính').getByRole('textbox', { name: 'kcal' }), '450');
  await user.type(inGroup(ed, 'Khẩu phần chính').getByRole('textbox', { name: 'Protein (g)' }), '15');
  await user.click(within(ed).getByRole('button', { name: 'Lưu món' }));
  expect(await screen.findByRole('heading', { level: 2, name: 'banh xeo' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Lưu vào bữa Tối/ })).toHaveTextContent('450 kcal');
});

test('the editor says what is missing instead of saving', async () => {
  const { user } = renderApp('/library/new');
  const ed = await editor('Tạo món');
  await user.click(within(ed).getByRole('button', { name: 'Lưu món' }));
  expect(within(ed).getByRole('alert')).toHaveTextContent('Nhập tên món');
  await user.type(within(ed).getByRole('textbox', { name: 'Tên món' }), 'Bánh xèo');
  await user.click(within(ed).getByRole('button', { name: 'Lưu món' }));
  expect(within(ed).getByRole('alert')).toHaveTextContent('Nhập kcal');
  await user.click(within(ed).getByRole('button', { name: 'Ghép thành phần' }));
  await user.click(within(ed).getByRole('button', { name: 'Lưu món' }));
  expect(within(ed).getByRole('alert')).toHaveTextContent('Thêm ít nhất một thành phần');
});

test('a failed save keeps everything typed, and retry works', async () => {
  const store = MemoryStore.demo(FIXED_NOW);
  const save = vi.spyOn(store, 'saveFood').mockRejectedValueOnce(new StoreError('mất mạng', 'offline'));
  const { user } = renderApp('/library/new', { store });
  const ed = await editor('Tạo món');
  await user.type(within(ed).getByRole('textbox', { name: 'Tên món' }), 'Bánh xèo');
  await user.type(inGroup(ed, 'Khẩu phần chính').getByRole('textbox', { name: 'kcal' }), '450');
  await user.click(within(ed).getByRole('button', { name: 'Lưu món' }));
  expect(await within(ed).findByRole('alert')).toHaveTextContent('Chưa lưu được');
  expect(within(ed).getByRole('textbox', { name: 'Tên món' })).toHaveValue('Bánh xèo');
  expect(inGroup(ed, 'Khẩu phần chính').getByRole('textbox', { name: 'kcal' })).toHaveValue('450');
  await user.click(within(ed).getByRole('button', { name: 'Thử lại' }));
  expect(await screen.findByRole('link', { name: 'Bánh xèo' })).toBeInTheDocument();
  expect(save).toHaveBeenCalledTimes(2);
});

test('raw cuts show under a library search and can be added to it', async () => {
  const { user, store } = renderApp('/library');
  await user.type(await screen.findByRole('searchbox', { name: 'Tìm trong kho' }), 'bap bo');
  const raw = screen.getByRole('region', { name: 'Nguyên liệu sống có sẵn' });
  await user.click(within(raw).getByRole('button', { name: 'Thêm Bắp bò (sống) vào kho' }));
  await waitFor(() => expect(rowNames()).toContain('Bắp bò (sống)'));
  expect(screen.queryByRole('region', { name: 'Nguyên liệu sống có sẵn' })).not.toBeInTheDocument();
  expect((await store.listFoods()).filter((f) => f.name === 'Bắp bò (sống)')).toHaveLength(1);
});

test('a dish can be composed from raw cuts that are not in the library yet', async () => {
  const { user } = renderApp('/library/new');
  const ed = await editor('Tạo món');
  await user.click(within(ed).getByRole('button', { name: 'Ghép thành phần' }));
  await user.click(within(ed).getByRole('button', { name: '+ Thêm thành phần' }));
  const sheet = await screen.findByRole('dialog', { name: 'Thêm thành phần' });
  await user.type(within(sheet).getByRole('searchbox', { name: 'Tìm thành phần' }), 'bap bo');
  await user.click(within(sheet).getByRole('button', { name: /^Bắp bò \(sống\) · / }));
  await user.click(within(sheet).getByRole('button', { name: 'Thêm vào món' }));
  expect(within(sheet).getByText('Đã thêm Bắp bò (sống) · 128 kcal')).toBeInTheDocument();
});
