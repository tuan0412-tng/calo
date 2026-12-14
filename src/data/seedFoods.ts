/**
 * Món khởi tạo (số tham khảo, cần tự hiệu chỉnh). Bản này phải giống hệt hàm seed_foods()
 * trong supabase/setup.sql — tests/schema.test.ts kiểm tra điều đó.
 */
import type { AddOn, Food, Macros, Unit } from './types';

const m = (kcal: number, protein: number, carb: number, fat: number): Macros => ({ kcal, protein, carb, fat });
const u = (id: string, label: string, grams: number | null, macros: Macros): Unit => ({ id, label, grams, macros, mine: false });
const a = (label: string, macros: Macros): AddOn => ({ label, macros });

export type SeedFood = Pick<Food, 'name' | 'aliases' | 'units' | 'addOns' | 'isCombo'>;

export const SEED_FOODS: SeedFood[] = [
  { name: 'Cơm tấm sườn trứng', aliases: ['com tam suon', 'com tam'], units: [u('u1', '1 dĩa', null, m(780, 38, 92, 30))], addOns: [a('+ mỡ hành', m(45, 0, 0, 5)), a('+ thêm cơm', m(130, 3, 28, 0)), a('+ chả trứng', m(120, 7, 2, 9))], isCombo: false },
  { name: 'Cơm tấm bì chả', aliases: ['com tam bi cha'], units: [u('u1', '1 dĩa', null, m(600, 22, 80, 20))], addOns: [a('+ mỡ hành', m(45, 0, 0, 5)), a('+ thêm cơm', m(130, 3, 28, 0))], isCombo: false },
  { name: 'Phở bò tái', aliases: ['pho tai', 'pho bo'], units: [u('u1', 'tô vừa', 520, m(420, 26, 55, 10)), u('u2', 'tô nhỏ', 380, m(330, 20, 43, 8)), u('u3', 'tô lớn', 650, m(540, 33, 72, 13))], addOns: [a('+ nước béo', m(60, 0, 0, 7)), a('+ thêm bánh', m(110, 2, 25, 0)), a('+ 2 trứng luộc', m(150, 12, 1, 10))], isCombo: false },
  { name: 'Phở bò chín', aliases: ['pho chin', 'pho bo'], units: [u('u1', 'tô lớn', 650, m(520, 30, 70, 13)), u('u2', 'tô vừa', 520, m(410, 24, 55, 10))], addOns: [a('+ nước béo', m(60, 0, 0, 7)), a('+ thêm bánh', m(110, 2, 25, 0))], isCombo: false },
  { name: 'Phở gà', aliases: ['pho ga'], units: [u('u1', 'tô vừa', 520, m(380, 25, 52, 8))], addOns: [a('+ thêm bánh', m(110, 2, 25, 0))], isCombo: false },
  { name: 'Cơm trắng', aliases: ['com'], units: [u('u1', '1 chén (100 g)', 100, m(130, 3, 28, 0)), u('u2', '1 dĩa (200 g)', 200, m(260, 5, 57, 1))], addOns: [], isCombo: false },
  { name: 'Bún bò Huế', aliases: ['bun bo'], units: [u('u1', '1 tô', null, m(510, 28, 60, 17))], addOns: [a('+ chả cua', m(80, 5, 2, 6))], isCombo: false },
  { name: 'Bún thịt nướng', aliases: ['bun thit nuong'], units: [u('u1', '1 tô', null, m(500, 22, 65, 17))], addOns: [a('+ chả giò', m(110, 3, 9, 7))], isCombo: false },
  { name: 'Bún chả', aliases: ['bun cha'], units: [u('u1', '1 phần', null, m(550, 25, 60, 22))], addOns: [], isCombo: false },
  { name: 'Hủ tiếu', aliases: ['hu tieu'], units: [u('u1', '1 tô', null, m(420, 20, 60, 10))], addOns: [], isCombo: false },
  { name: 'Mì Quảng', aliases: ['mi quang'], units: [u('u1', '1 tô', null, m(500, 25, 60, 16))], addOns: [], isCombo: false },
  { name: 'Bánh cuốn', aliases: ['banh cuon'], units: [u('u1', '1 dĩa', null, m(380, 14, 55, 11))], addOns: [], isCombo: false },
  { name: 'Bánh mì chả lụa', aliases: ['banh mi'], units: [u('u1', '1 ổ', null, m(400, 15, 55, 13))], addOns: [a('+ trứng ốp', m(90, 6, 0, 7))], isCombo: false },
  { name: 'Cơm gà xé + canh', aliases: ['com ga'], units: [u('u1', '1 phần', null, m(650, 42, 80, 17))], addOns: [], isCombo: false },
  { name: 'Trà sữa trân châu', aliases: ['tra sua'], units: [u('u1', 'ly M, 50% đường', null, m(380, 4, 65, 12)), u('u2', 'ly L, 100% đường, full topping', null, m(750, 6, 130, 22))], addOns: [], isCombo: false },
  { name: 'Cà phê sữa đá', aliases: ['ca phe sua', 'cafe sua', 'cf sua'], units: [u('u1', '1 ly', null, m(150, 3, 25, 4))], addOns: [], isCombo: false },
  { name: 'Cà phê đen đá', aliases: ['ca phe den', 'cafe den'], units: [u('u1', '1 ly có đường', null, m(50, 0, 12, 0)), u('u2', '1 ly không đường', null, m(5, 0, 1, 0))], addOns: [], isCombo: false },
  { name: 'Bia', aliases: ['beer', 'bia lon'], units: [u('u1', '1 lon 330 ml', 330, m(145, 1, 13, 0))], addOns: [], isCombo: false },
  { name: 'Trứng gà luộc', aliases: ['trung', 'trung luoc'], units: [u('u1', '1 quả', 50, m(75, 6, 1, 5))], addOns: [], isCombo: false },
  { name: 'Ức gà áp chảo', aliases: ['uc ga', 'chicken breast'], units: [u('u1', '100 g', 100, m(165, 31, 0, 4))], addOns: [], isCombo: false },
  { name: 'Cá ngừ hộp', aliases: ['ca ngu'], units: [u('u1', '1 hộp (cái ~100 g)', 100, m(130, 25, 0, 3))], addOns: [], isCombo: false },
  { name: 'Whey protein', aliases: ['whey'], units: [u('u1', '1 muỗng (30 g)', 30, m(120, 24, 3, 2))], addOns: [], isCombo: false },
  { name: 'Sữa tươi không đường', aliases: ['sua tuoi'], units: [u('u1', '1 hộp 180 ml', 180, m(115, 6, 9, 6))], addOns: [], isCombo: false },
  { name: 'Dầu ăn', aliases: ['dau an', 'mo'], units: [u('u1', '1 muỗng canh', 14, m(120, 0, 0, 14))], addOns: [], isCombo: false },
  { name: 'Cơm VP thường ngày', aliases: ['com van phong'], units: [u('u1', 'cơm 1,5 chén + gà kho + rau luộc', null, m(640, 36, 80, 18))], addOns: [], isCombo: true },
  { name: 'Sáng protein', aliases: ['bua sang'], units: [u('u1', '3 trứng + sữa tươi', null, m(340, 25, 10, 21))], addOns: [], isCombo: true },
];

/** Danh sách món khởi tạo dạng Food đầy đủ (dùng cho bản demo và test). */
export function seedFoodList(): Food[] {
  return SEED_FOODS.map((s, i) => ({
    ...s,
    id: `seed-${i + 1}`,
    trust: 'reference',
    components: [],
    favorite: false,
    lastEatenAt: null,
  }));
}
