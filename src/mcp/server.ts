/**
 * Connector cho Claude (giao thức MCP): chat "trưa ăn 150g ba chỉ" là ghi thẳng vào app.
 * Phần lõi không phụ thuộc Supabase: nhận một nguồn dữ liệu (McpData) và trả lời từng tin JSON-RPC.
 * Dùng chung code tìm món, tính macro và danh sách nguyên liệu với app nên số luôn khớp.
 */
import { INGREDIENTS, ingredientForLibrary, isIngredientId } from '../data/ingredients';
import type { Store } from '../data/store';
import type { Entry, Food, Meal, Unit } from '../data/types';
import { targetsFor } from '../lib/calc';
import { addDays, fmtDayLabel, localDateKey } from '../lib/format';
import { entryMacros, sumMacros } from '../lib/portion';
import { foldVi, searchFoods } from '../lib/search';

export type McpData = Pick<
  Store,
  'getProfile' | 'listFoods' | 'saveFood' | 'listEntries' | 'addEntry' | 'deleteEntry' | 'listWeights' | 'saveWeight' | 'listDays'
>;

type Json = Record<string, unknown>;
type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Json };

const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const MEAL_LABEL: Record<Meal, string> = { lunch: 'Trưa', dinner: 'Tối', extra: 'Phụ' };
const MEAL_WORDS: Record<string, Meal> = {
  lunch: 'lunch', trua: 'lunch', 'bua trua': 'lunch',
  dinner: 'dinner', toi: 'dinner', 'bua toi': 'dinner',
  extra: 'extra', phu: 'extra', 'bua phu': 'extra', sang: 'extra', 'bua sang': 'extra', snack: 'extra',
};

const INSTRUCTIONS = `Đây là app ghi calo cá nhân của người dùng (tiếng Việt, giờ Việt Nam).
- Ghi món: luôn search_foods trước, chọn món khớp nhất (ưu tiên "kho món"), rồi log_food với id đó. Món ăn ngoài không có trong kho thì ước lượng hợp lý rồi log_custom.
- Nguyên liệu sống (thịt, rau…) tính theo 100 g: hỏi hoặc ước số gram rồi truyền grams. Món cân cả xương dùng khẩu phần "100 g cả xương".
- Bữa: lunch = Trưa, dinner = Tối, extra = Phụ (bữa sáng, ăn vặt, đồ uống).
- Sau khi ghi, báo ngắn: đã ghi gì, bao nhiêu kcal, hôm nay còn lại bao nhiêu kcal và protein.`;

const MEAL_SCHEMA = { type: 'string', enum: ['lunch', 'dinner', 'extra'], description: 'lunch = Trưa, dinner = Tối, extra = Phụ (sáng, ăn vặt, đồ uống)' };
const DATE_SCHEMA = { type: 'string', description: 'YYYY-MM-DD, bỏ trống = hôm nay (giờ Việt Nam)' };

const TOOLS = [
  {
    name: 'get_day',
    description: 'Xem một ngày: mục tiêu, đã ăn, còn lại (kcal, protein, carb, fat), các món theo bữa, cân nặng.',
    inputSchema: { type: 'object', properties: { date: DATE_SCHEMA } },
  },
  {
    name: 'search_foods',
    description: 'Tìm món trong kho của người dùng và nguyên liệu sống có sẵn (gõ không dấu được). Trả về id, khẩu phần, món thêm.',
    inputSchema: { type: 'object', properties: { query: { type: 'string' }, limit: { type: 'number', description: 'mặc định 8' } }, required: ['query'] },
  },
  {
    name: 'log_food',
    description: 'Ghi một món đã tìm bằng search_foods. Cho qty (số khẩu phần) hoặc grams (khi khẩu phần có gram).',
    inputSchema: {
      type: 'object',
      properties: {
        food_id: { type: 'string' },
        unit: { type: 'string', description: 'tên hoặc id khẩu phần, bỏ trống = khẩu phần đầu tiên' },
        qty: { type: 'number', description: 'số khẩu phần, vd 1 hoặc 1.5' },
        grams: { type: 'number', description: 'tổng số gram (thay cho qty)' },
        add_ons: { type: 'array', items: { type: 'string' }, description: 'tên món thêm đúng như search_foods trả về' },
        meal: MEAL_SCHEMA,
        date: DATE_SCHEMA,
      },
      required: ['food_id', 'meal'],
    },
  },
  {
    name: 'log_custom',
    description: 'Ghi món không có trong kho bằng số tự ước lượng.',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        kcal: { type: 'number' },
        protein: { type: 'number' },
        carb: { type: 'number' },
        fat: { type: 'number' },
        amount: { type: 'string', description: 'vd "1 tô", "200 g"' },
        meal: MEAL_SCHEMA,
        date: DATE_SCHEMA,
      },
      required: ['name', 'kcal', 'meal'],
    },
  },
  {
    name: 'delete_entry',
    description: 'Xoá một món đã ghi (id lấy từ get_day).',
    inputSchema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
  },
  {
    name: 'log_weight',
    description: 'Ghi cân nặng (kg) của một ngày.',
    inputSchema: { type: 'object', properties: { kg: { type: 'number' }, date: DATE_SCHEMA }, required: ['kg'] },
  },
  {
    name: 'get_history',
    description: 'Tổng kcal, protein và cân nặng từng ngày trong N ngày gần nhất (mặc định 7, tối đa 60).',
    inputSchema: { type: 'object', properties: { days: { type: 'number' } } },
  },
];

/** Lỗi do người gọi truyền sai: trả về cho Claude đọc để sửa, không phải lỗi máy chủ. */
class Bad extends Error {}

const r1 = (x: number) => Math.round(x * 10) / 10;
const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.replace(',', '.')) : NaN);

export function createMcp({ data, now }: { data: McpData; now: () => Date }) {
  const today = () => localDateKey(now());

  const dateArg = (v: unknown): string => {
    if (v === undefined || v === null || v === '') return today();
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Bad('date phải có dạng YYYY-MM-DD');
    return v;
  };
  const mealArg = (v: unknown): Meal => {
    const m = typeof v === 'string' ? MEAL_WORDS[foldVi(v)] : undefined;
    if (!m) throw new Bad('meal phải là một trong: lunch, dinner, extra (Trưa, Tối, Phụ)');
    return m;
  };

  const brief = (e: Entry) => ({
    id: e.id, meal: MEAL_LABEL[e.meal], name: e.name, amount: amountOf(e), kcal: e.macros.kcal,
    protein: e.macros.protein, carb: e.macros.carb, fat: e.macros.fat, date: e.date,
  });

  async function day(date: string) {
    const [profile, entries, weights, days] = await Promise.all([
      data.getProfile(), data.listEntries(date, date), data.listWeights(), data.listDays(),
    ]);
    const mode = days.find((d) => d.date === date)?.mode ?? 'normal';
    const eaten = sumMacros(entries.map((e) => e.macros));
    const targets = profile ? targetsFor(profile, mode) : null;
    const meals: Record<Meal, ReturnType<typeof brief>[]> = { lunch: [], dinner: [], extra: [] };
    for (const e of entries) meals[e.meal].push(brief(e));
    return {
      date,
      label: fmtDayLabel(date),
      mode,
      targets,
      eaten,
      left: targets
        ? { kcal: r1(targets.kcal - eaten.kcal), protein: r1(targets.protein - eaten.protein), carb: r1(targets.carb - eaten.carb), fat: r1(targets.fat - eaten.fat) }
        : null,
      meals,
      weight_kg: weights.find((w) => w.date === date)?.kg ?? null,
      ...(profile ? {} : { note: 'Chưa thiết lập hồ sơ trong app nên chưa có mục tiêu.' }),
    };
  }

  const unitOut = (u: Unit) => ({ id: u.id, label: u.label, grams: u.grams, ...u.macros });

  /** Nguyên liệu có sẵn: dùng bản trong kho nếu đã có (cùng tên), chưa có thì chép vào kho. */
  async function resolveFood(id: string): Promise<Food> {
    const foods = await data.listFoods();
    if (isIngredientId(id)) {
      const ing = INGREDIENTS.find((i) => i.id === id);
      if (!ing) throw new Bad(`Không có nguyên liệu "${id}". Hãy search_foods để lấy id đúng.`);
      return foods.find((f) => foldVi(f.name) === foldVi(ing.name)) ?? (await data.saveFood(ingredientForLibrary(ing)));
    }
    const food = foods.find((f) => f.id === id);
    if (!food) throw new Bad(`Không có món id "${id}". Hãy search_foods để lấy id đúng.`);
    return food;
  }

  const tools: Record<string, (a: Json) => Promise<unknown>> = {
    get_day: async (a) => day(dateArg(a.date)),

    search_foods: async (a) => {
      const query = String(a.query ?? '').trim();
      if (!query) throw new Bad('query không được để trống');
      const limit = Math.min(20, Math.max(1, Math.round(num(a.limit)) || 8));
      const foods = await data.listFoods();
      const have = new Set(foods.map((f) => foldVi(f.name)));
      const pool = [...foods, ...INGREDIENTS.filter((i) => !have.has(foldVi(i.name)))];
      const results = searchFoods(pool, query, limit).map((f) => ({
        id: f.id,
        name: f.name,
        source: isIngredientId(f.id) ? 'nguyên liệu (USDA)' : 'kho món',
        units: f.units.map(unitOut),
        add_ons: f.addOns.map((x) => x.label),
      }));
      return { query, results, ...(results.length ? {} : { note: 'Không thấy. Có thể ước lượng rồi dùng log_custom.' }) };
    },

    log_food: async (a) => {
      const meal = mealArg(a.meal);
      const date = dateArg(a.date);
      const food = await resolveFood(String(a.food_id ?? ''));
      const want = a.unit === undefined || a.unit === null || a.unit === '' ? null : foldVi(String(a.unit));
      const unit = want ? food.units.find((u) => u.id === a.unit || foldVi(u.label) === want) : food.units[0];
      if (!unit) throw new Bad(`"${food.name}" không có khẩu phần "${a.unit}". Có: ${food.units.map((u) => u.label).join(', ')}`);
      let qty: number;
      let amount: string;
      if (a.grams !== undefined && a.grams !== null) {
        const g = num(a.grams);
        if (!unit.grams) throw new Bad(`Không biết khẩu phần "${unit.label}" của "${food.name}" nặng bao nhiêu gram: hãy dùng qty.`);
        if (!(g > 0 && g <= 5000)) throw new Bad('grams phải từ 1 đến 5000');
        qty = Math.round((g / unit.grams) * 100) / 100;
        amount = `${Math.round(g)} g`;
      } else {
        qty = a.qty === undefined || a.qty === null ? 1 : num(a.qty);
        amount = '';
      }
      if (!(qty > 0 && qty <= 50)) throw new Bad('qty phải lớn hơn 0 và không quá 50');
      const wanted = Array.isArray(a.add_ons) ? a.add_ons.map((x) => foldVi(String(x))) : [];
      const addOns = food.addOns.filter((x) => wanted.includes(foldVi(x.label)));
      if (addOns.length < wanted.length) {
        throw new Bad(`Món thêm không khớp. "${food.name}" có: ${food.addOns.map((x) => x.label).join(', ') || '(không có)'}`);
      }
      const e = await data.addEntry({
        date, meal, foodId: food.id, name: food.name, unitLabel: unit.label, qty,
        addOns: addOns.map((x) => x.label), macros: entryMacros(unit, qty, addOns),
      });
      const { left, eaten, targets } = await day(date);
      return { logged: { ...brief(e), ...(amount ? { amount } : {}) }, today: { eaten, targets, left } };
    },

    log_custom: async (a) => {
      const meal = mealArg(a.meal);
      const date = dateArg(a.date);
      const name = String(a.name ?? '').trim();
      if (!name) throw new Bad('name không được để trống');
      const kcal = num(a.kcal);
      if (!(kcal >= 0 && kcal <= 5000)) throw new Bad('kcal phải từ 0 đến 5000');
      const opt = (v: unknown) => {
        if (v === undefined || v === null || v === '') return 0;
        const x = num(v);
        if (!(x >= 0 && x <= 500)) throw new Bad('protein/carb/fat phải từ 0 đến 500 g');
        return r1(x);
      };
      const e = await data.addEntry({
        date, meal, foodId: null, name, unitLabel: String(a.amount ?? '').trim() || '1 phần', qty: 1, addOns: [],
        macros: { kcal: Math.round(kcal), protein: opt(a.protein), carb: opt(a.carb), fat: opt(a.fat) },
      });
      const { left, eaten, targets } = await day(date);
      return { logged: brief(e), today: { eaten, targets, left } };
    },

    delete_entry: async (a) => {
      const id = String(a.id ?? '');
      const t = today();
      const e = (await data.listEntries(addDays(t, -60), addDays(t, 1))).find((x) => x.id === id);
      if (!e) throw new Bad(`Không thấy món đã ghi có id "${id}" trong 60 ngày gần nhất. Dùng get_day để lấy id.`);
      await data.deleteEntry(id);
      return { deleted: brief(e) };
    },

    log_weight: async (a) => {
      const kg = num(a.kg);
      if (!(kg >= 30 && kg <= 250)) throw new Bad('kg phải từ 30 đến 250');
      const date = dateArg(a.date);
      await data.saveWeight({ date, kg: Math.round(kg * 100) / 100 });
      return { saved: { date, kg } };
    },

    get_history: async (a) => {
      const n = Math.min(60, Math.max(1, Math.round(num(a.days)) || 7));
      const end = today();
      const start = addDays(end, -(n - 1));
      const [entries, weights] = await Promise.all([data.listEntries(start, end), data.listWeights()]);
      const days = Array.from({ length: n }, (_, i) => {
        const date = addDays(start, i);
        const m = sumMacros(entries.filter((e) => e.date === date).map((e) => e.macros));
        return { date, kcal: m.kcal, protein: m.protein, items: entries.filter((e) => e.date === date).length, weight_kg: weights.find((w) => w.date === date)?.kg ?? null };
      });
      const logged = days.filter((d) => d.items > 0);
      const avg = (k: 'kcal' | 'protein') => (logged.length ? Math.round(logged.reduce((s, d) => s + d[k], 0) / logged.length) : null);
      return { days, average_kcal: avg('kcal'), average_protein: avg('protein'), days_logged: logged.length };
    },
  };

  return async function handle(msg: unknown): Promise<Json | null> {
    const m = (msg ?? {}) as Rpc;
    const isNotification = m.id === undefined || m.id === null;
    const reply = (result: unknown) => ({ jsonrpc: '2.0', id: m.id, result });
    const fail = (code: number, message: string) => ({ jsonrpc: '2.0', id: m.id ?? null, error: { code, message } });
    if (typeof m.method !== 'string') return fail(-32600, 'Invalid Request');
    if (isNotification) return null;

    switch (m.method) {
      case 'initialize': {
        const asked = String(m.params?.protocolVersion ?? '');
        return reply({
          protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
          capabilities: { tools: {} },
          serverInfo: { name: 'calo', version: '1.0.0' },
          instructions: INSTRUCTIONS,
        });
      }
      case 'ping':
        return reply({});
      case 'tools/list':
        return reply({ tools: TOOLS });
      case 'tools/call': {
        const name = String(m.params?.name ?? '');
        const tool = tools[name];
        if (!tool) return fail(-32602, `Unknown tool: ${name}`);
        try {
          const out = await tool((m.params?.arguments as Json) ?? {});
          return reply({ content: [{ type: 'text', text: JSON.stringify(out) }] });
        } catch (e) {
          const text = e instanceof Bad ? e.message : `Lỗi khi đọc/ghi dữ liệu: ${e instanceof Error ? e.message : String(e)}`;
          return reply({ content: [{ type: 'text', text }], isError: true });
        }
      }
      default:
        return fail(-32601, `Method not found: ${m.method}`);
    }
  };
}

function amountOf(e: Entry): string {
  const q = Number.isInteger(e.qty) ? String(e.qty) : String(e.qty).replace('.', ',');
  return e.qty === 1 ? e.unitLabel : `${q} × ${e.unitLabel}`;
}
