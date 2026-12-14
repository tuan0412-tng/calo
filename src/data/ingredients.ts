/**
 * Nguyên liệu sống có sẵn trong app (không nằm trong kho món, không tốn chỗ trong database).
 * Số trên 100 g phần ăn được, lấy từ bảng USDA SR28 (mã số ghi ở cuối mỗi dòng).
 * Món cân cả xương có thêm khẩu phần "100 g cả xương", trừ đúng tỉ lệ xương USDA ghi.
 * Khi ghi lần đầu, nguyên liệu được chép vào kho món để lần sau hiện ở Gần đây / Yêu thích.
 */
import { foldVi } from '../lib/search';
import type { Food, Macros, Unit } from './types';

const PREFIX = 'ing:';
export const isIngredientId = (id: string) => id.startsWith(PREFIX);

const r1 = (x: number) => Math.round(x * 10) / 10;
const macros = (kcal: number, protein: number, carb: number, fat: number, k = 1): Macros => ({
  kcal: Math.round(kcal * k),
  protein: r1(protein * k),
  carb: r1(carb * k),
  fat: r1(fat * k),
});

/** [tên, tên gọi khác, kcal, đạm, bột, béo, % xương (nếu cân cả xương)] */
type Row = [name: string, aliases: string[], kcal: number, protein: number, carb: number, fat: number, bone?: number];

// prettier-ignore
const ROWS: Row[] = [
  // — Heo —
  ['Thịt heo ba chỉ (sống)', ['ba roi', 'ba chi', 'thit ba chi', 'pork belly'], 518, 9.3, 0, 53 /* 10005 */],
  ['Thịt heo nửa nạc nửa mỡ (sống)', ['thit heo xay', 'thit bam', 'ba chi nac', 'nua nac nua mo'], 263, 16.9, 0, 21.2 /* 10219 */],
  ['Thịt heo nạc vai (sống)', ['nac vai', 'vai heo', 'thit vai'], 186, 17.4, 0, 12.4 /* 10080 */],
  ['Thịt heo vai cả mỡ (sống)', ['vai heo', 'thit vai'], 236, 17.2, 0, 18 /* 10070 */],
  ['Thịt heo đùi / mông cả mỡ (sống)', ['thit mong', 'thit dui', 'dui heo', 'mong heo'], 245, 17.4, 0, 18.9 /* 10008 */],
  ['Thịt heo nạc đùi / nạc mông (sống)', ['nac mong', 'nac dui', 'thit nac', 'dui heo', 'mong heo'], 136, 20.5, 0, 5.4 /* 10010 */],
  ['Thịt heo thăn / nạc lưng (sống)', ['than heo', 'thit than', 'nac lung', 'thit nac'], 143, 21.4, 0, 5.7 /* 10024 */],
  ['Thăn chuột heo (sống)', ['than chuot', 'phi le heo', 'tenderloin'], 109, 21, 0, 2.2 /* 10060 */],
  ['Cốt lết heo (sống)', ['cot let', 'suon cot let', 'pork chop'], 170, 20.7, 0, 9, 25 /* 10036 */],
  ['Sườn non heo (sống)', ['suon non', 'suon heo', 'suon'], 277, 15.5, 0, 23.4, 30 /* 10088 */],
  ['Sườn già heo (sống)', ['suon gia', 'suon heo', 'suon'], 224, 19.1, 0, 16.3, 37 /* 10192 */],
  ['Móng giò heo (sống)', ['chan gio', 'mong gio', 'gio heo'], 212, 23.2, 0, 12.6, 29 /* 10102 */],
  ['Tai heo (sống)', ['tai heo'], 234, 22.5, 0.6, 15.1 /* 10100 */],
  ['Gan heo (sống)', ['gan heo'], 134, 21.4, 2.5, 3.7 /* 10110 */],
  ['Tim heo (sống)', ['tim heo'], 118, 17.3, 1.3, 4.4 /* 10103 */],
  // — Bò —
  ['Thăn bò (sống)', ['than bo', 'phi le bo', 'bo nac', 'thit bo nac'], 153, 22.1, 0, 6.5 /* 23601 */],
  ['Thịt bò đùi / mông (sống)', ['dui bo', 'mong bo', 'bo nac', 'thit bo nac'], 125, 23.5, 0, 3.5 /* 23327 */],
  ['Bắp bò (sống)', ['bap bo', 'bo bap'], 128, 21.8, 0, 3.9 /* 13227 */],
  ['Nạm bò (sống)', ['nam bo'], 155, 21.2, 0, 7.2 /* 13970 */],
  ['Gầu bò (sống)', ['gau bo', 'uc bo'], 265, 17.7, 0, 21 /* 13807 */],
  ['Ba chỉ bò (sống)', ['ba chi bo', 'ba chi bo my', 'bo my', 'short rib'], 235, 17.5, 0, 18.3 /* 23128 */],
  ['Bò ribeye (sống)', ['ribeye', 'dau than', 'bo bit tet', 'steak'], 228, 19.3, 0.1, 16.7 /* 23230 */],
  ['Thịt bò vai (sống)', ['vai bo', 'loi vai'], 196, 19.2, 0, 13.3 /* 23102 */],
  ['Thịt bò xay 80/20 (sống)', ['bo xay', 'bo bam'], 254, 17.2, 0, 20 /* 23572 */],
  ['Thịt bò xay nạc 90/10 (sống)', ['bo xay nac', 'bo xay', 'bo bam'], 176, 20, 0, 10 /* 23562 */],
  ['Lưỡi bò (sống)', ['luoi bo'], 224, 14.9, 3.7, 16.1 /* 13339 */],
  ['Gan bò (sống)', ['gan bo'], 135, 20.4, 3.9, 3.6 /* 13325 */],
  ['Sách bò (sống)', ['sach bo', 'la sach', 'tripe'], 85, 12.1, 0, 3.7 /* 13341 */],
  ['Tim bò (sống)', ['tim bo'], 112, 17.7, 0.1, 3.9 /* 13321 */],
  // — Gà, vịt —
  ['Ức gà bỏ da (sống)', ['uc ga', 'phi le ga', 'chicken breast'], 120, 22.5, 0, 2.6 /* 05062 */],
  ['Ức gà cả da (sống)', ['uc ga'], 172, 20.9, 0, 9.3, 20 /* 05057 */],
  ['Má đùi gà bỏ da (sống)', ['ma dui', 'dui ga', 'thigh'], 121, 19.7, 0, 4.1 /* 05096 */],
  ['Má đùi gà cả da (sống)', ['ma dui', 'dui ga'], 221, 16.5, 0.3, 16.6 /* 05091 */],
  ['Đùi tỏi gà bỏ da (sống)', ['dui toi', 'dui ga', 'drumstick'], 116, 19.4, 0, 3.7 /* 05071 */],
  ['Đùi tỏi gà cả da (sống)', ['dui toi', 'dui ga'], 161, 18.1, 0.1, 9.2 /* 05066 */],
  ['Đùi gà góc tư cả da (sống)', ['dui goc tu', 'dui ga', 'dui ga nguyen'], 214, 16.4, 0.2, 16, 27 /* 05075 */],
  ['Cánh gà cả da (sống)', ['canh ga', 'chicken wing'], 191, 17.5, 0, 12.9, 38 /* 05100 */],
  ['Thịt gà cả con, cả da (sống)', ['ga nguyen con', 'thit ga', 'ga ta', 'ga cong nghiep'], 215, 18.6, 0, 15.1, 32 /* 05006 */],
  ['Chân gà (luộc)', ['chan ga'], 215, 19.4, 0.2, 14.6 /* 05335 */],
  ['Mề gà (sống)', ['me ga'], 94, 17.7, 0, 2.1 /* 05023 */],
  ['Gan gà (sống)', ['gan ga'], 119, 16.9, 0.7, 4.8 /* 05027 */],
  ['Thịt vịt bỏ da (sống)', ['vit', 'thit vit'], 135, 18.3, 0.9, 6 /* 05141 */],
  ['Thịt vịt cả da (sống)', ['vit', 'thit vit'], 404, 11.5, 0, 39.3 /* 05139 */],
  // — Cá, hải sản, đậu —
  ['Tôm tươi (sống)', ['tom', 'tom su', 'tom the'], 85, 20.1, 0, 0.5 /* 15270 */],
  ['Mực (sống)', ['muc', 'squid'], 92, 15.6, 3.1, 1.4 /* 15175 */],
  ['Cá basa / cá tra phi lê (sống)', ['ca basa', 'ca tra', 'ca da tron'], 119, 15.2, 0, 5.9 /* 15234 */],
  ['Cá rô phi / diêu hồng (sống)', ['ca ro phi', 'dieu hong', 'tilapia'], 96, 20.1, 0, 1.7 /* 15261 */],
  ['Cá hồi (sống)', ['ca hoi', 'salmon'], 208, 20.4, 0, 13.4 /* 15236 */],
  ['Cá thu (sống)', ['ca thu'], 139, 19.3, 0, 6.3 /* 15051 */],
  ['Cá ngừ tươi (sống)', ['ca ngu'], 103, 22, 0, 1 /* 15123 */],
  ['Nghêu bỏ vỏ (sống)', ['ngheu', 'clam'], 86, 14.7, 3.6, 1 /* 15157 */],
  ['Đậu phụ (sống)', ['dau hu', 'dau phu', 'tofu', 'dau khuon'], 76, 8.1, 1.9, 4.8 /* 16427 */],
  // — Rau, nấm —
  ['Rau muống (sống)', ['rau muong'], 19, 2.6, 3.1, 0.2 /* 11503 */],
  ['Bắp cải (sống)', ['cai bap', 'bap cai'], 25, 1.3, 5.8, 0.1 /* 11109 */],
  ['Cải thảo (sống)', ['cai thao'], 16, 1.2, 3.2, 0.2 /* 11119 */],
  ['Cải thìa / cải chíp (sống)', ['cai thia', 'cai chip', 'bok choy'], 13, 1.5, 2.2, 0.2 /* 11116 */],
  ['Cải bẹ xanh / cải ngọt (sống)', ['cai xanh', 'cai ngot', 'cai be xanh', 'rau cai'], 27, 2.9, 4.7, 0.4 /* 11270 */],
  ['Bông cải xanh (sống)', ['sup lo xanh', 'bong cai', 'broccoli'], 34, 2.8, 6.6, 0.4 /* 11090 */],
  ['Súp lơ trắng (sống)', ['bong cai trang', 'sup lo'], 25, 1.9, 5, 0.3 /* 11135 */],
  ['Cà rốt (sống)', ['ca rot'], 41, 0.9, 9.6, 0.2 /* 11124 */],
  ['Cà chua (sống)', ['ca chua'], 18, 0.9, 3.9, 0.2 /* 11529 */],
  ['Dưa leo (sống)', ['dua chuot', 'dua leo'], 15, 0.7, 3.6, 0.1 /* 11205 */],
  ['Cải bó xôi / rau bina (sống)', ['rau chan vit', 'rau bina', 'spinach'], 23, 2.9, 3.6, 0.4 /* 11457 */],
  ['Đậu cô ve (sống)', ['dau que', 'dau co ve'], 31, 1.8, 7, 0.2 /* 11052 */],
  ['Bí đỏ (sống)', ['bi ngo', 'bi do'], 26, 1, 6.5, 0.1 /* 11422 */],
  ['Bí xanh / bí đao (sống)', ['bi dao', 'bi xanh'], 13, 0.4, 3, 0.2 /* 11593 */],
  ['Bầu (sống)', ['trai bau'], 14, 0.6, 3.4, 0 /* 11218 */],
  ['Mướp (sống)', ['muop'], 20, 1.2, 4.4, 0.2 /* 11220 */],
  ['Khổ qua / mướp đắng (sống)', ['kho qua', 'muop dang'], 17, 1, 3.7, 0.2 /* 11024 */],
  ['Cà tím (sống)', ['ca tim', 'ca de'], 25, 1, 5.9, 0.2 /* 11209 */],
  ['Đậu bắp (sống)', ['dau bap', 'okra'], 33, 1.9, 7.5, 0.2 /* 11278 */],
  ['Giá đỗ (sống)', ['gia', 'gia do'], 30, 3, 5.9, 0.2 /* 11043 */],
  ['Su su (sống)', ['su su'], 19, 0.8, 4.5, 0.1 /* 11149 */],
  ['Su hào (sống)', ['su hao'], 27, 1.7, 6.2, 0.1 /* 11241 */],
  ['Rau dền (sống)', ['rau den'], 23, 2.5, 4, 0.3 /* 11003 */],
  ['Rau lang (sống)', ['rau lang', 'ngon khoai lang'], 42, 2.5, 8.8, 0.5 /* 11505 */],
  ['Tần ô / cải cúc (sống)', ['tan o', 'cai cuc'], 24, 3.4, 3, 0.6 /* 11157 */],
  ['Xà lách (sống)', ['xa lach', 'rau song'], 15, 1.4, 2.9, 0.2 /* 11253 */],
  ['Hành tây (sống)', ['hanh tay'], 40, 1.1, 9.3, 0.1 /* 11282 */],
  ['Nấm kim châm (sống)', ['nam kim cham', 'nam'], 37, 2.7, 7.8, 0.3 /* 11950 */],
  ['Nấm đông cô / nấm hương tươi (sống)', ['nam huong', 'nam dong co', 'shiitake', 'nam'], 34, 2.2, 6.8, 0.5 /* 11238 */],
  ['Nấm bào ngư (sống)', ['nam bao ngu', 'nam so', 'nam'], 33, 3.3, 6.1, 0.4 /* 11987 */],
  // — Tinh bột —
  ['Khoai lang (sống)', ['khoai lang'], 86, 1.6, 20.1, 0.1 /* 11507 */],
  ['Khoai tây (sống)', ['khoai tay'], 77, 2.1, 17.5, 0.1 /* 11352 */],
  ['Bắp / ngô ngọt (sống)', ['ngo', 'bap', 'bap ngot'], 86, 3.3, 18.7, 1.4 /* 11167 */],
  ['Gạo trắng (sống)', ['gao'], 365, 7.1, 80, 0.7 /* 20044 */],
  ['Bún / bánh phở (đã luộc)', ['bun', 'banh pho', 'bun tuoi'], 108, 1.8, 24, 0.2 /* 20134 */],
  ['Yến mạch (khô)', ['yen mach', 'oats', 'oat'], 379, 13.2, 67.7, 6.5 /* 08120 */],
];

/** Ai gõ "lợn" cũng phải ra thịt heo */
const withLon = (words: string[]) => words.filter((w) => /heo/i.test(w)).map((w) => w.replace(/heo/gi, 'lợn'));

function toFood([name, aliases, kcal, protein, carb, fat, bone]: Row): Food {
  const units: Unit[] = [{ id: 'u1', label: '100 g', grams: 100, macros: macros(kcal, protein, carb, fat), mine: false }];
  if (bone) {
    const per100 = units[0].macros;
    const k = 1 - bone / 100;
    units.push({ id: 'u2', label: '100 g cả xương', grams: 100, macros: macros(per100.kcal, per100.protein, per100.carb, per100.fat, k), mine: false });
  }
  return {
    id: PREFIX + foldVi(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
    name,
    aliases: [...new Set([...aliases, ...withLon([name, ...aliases])])],
    units,
    addOns: [],
    trust: 'reference',
    isCombo: false,
    components: [],
    favorite: false,
    lastEatenAt: null,
  };
}

export const INGREDIENTS: Food[] = ROWS.map(toFood);

/** Nguyên liệu chưa có trong kho (so theo tên, không phân biệt dấu) */
export function ingredientsNotIn(foods: Food[]): Food[] {
  const have = new Set(foods.map((f) => foldVi(f.name)));
  return INGREDIENTS.filter((i) => !have.has(foldVi(i.name)));
}

/** Bản để lưu vào kho món: bỏ id "ing:" cho database tự cấp id mới */
export const ingredientForLibrary = (i: Food, patch: Partial<Food> = {}): Food => ({ ...i, id: '', ...patch });
