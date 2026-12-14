// ⚠️ File tự sinh từ src/mcp/ bằng "npm run build:mcp" — đừng sửa tay.
// Connector Calo cho Claude trên Vercel: https://<tên-miền-app>/api/mcp/<CALO_MCP_TOKEN>
// src/lib/search.ts
/** Bỏ dấu tiếng Việt để so khớp: "Đồ uống Phở Bò" → "do uong pho bo". */
function foldVi(s) {
	return s.normalize("NFD").replace(/\p{M}/gu, "").replace(/[đĐ]/g, "d").toLowerCase().replace(/\s+/g, " ").trim();
}
var DRINK_TAG = "do uong";
var DRINK_UNIT = /(^|[\s,(])(ly|lon|chai|ml)(?=$|[\s,)])/u;
/** Đồ uống: có tag "đồ uống" trong tên gọi khác, hoặc khẩu phần là ly / lon / chai / ml. */
function isDrink(food) {
	return food.aliases.some((a) => foldVi(a) === DRINK_TAG) || food.units.some((u) => DRINK_UNIT.test(u.label.normalize("NFC").toLowerCase()));
}
function score(food, q, words) {
	const hays = [food.name, ...food.aliases].map(foldVi);
	if (isDrink(food)) hays.push(DRINK_TAG);
	let best = 0;
	for (const h of hays) {
		if (h.startsWith(q)) return 3;
		if ((" " + h).includes(" " + q)) best = Math.max(best, 2);
		else if (h.includes(q)) best = Math.max(best, 1);
		else if (words.length > 1 && words.every((w) => (" " + h).includes(" " + w))) best = Math.max(best, .5);
	}
	return best;
}
var eatenAt = (f) => f.lastEatenAt ? Date.parse(f.lastEatenAt) || 0 : -1;
/** Tìm món không cần gõ dấu. Ưu tiên: khớp đầu tên > đầu một chữ > nằm giữa; hoà thì món vừa ăn gần đây lên trước. */
function searchFoods(foods, query, limit = 20) {
	const q = foldVi(query);
	return foods.map((food, i) => ({
		food,
		i,
		s: q ? score(food, q, q.split(" ")) : 1
	})).filter((r) => r.s > 0).sort((a, b) => b.s - a.s || eatenAt(b.food) - eatenAt(a.food) || a.i - b.i).slice(0, limit).map((r) => r.food);
}
// src/data/ingredients.ts
/**
* Nguyên liệu sống có sẵn trong app (không nằm trong kho món, không tốn chỗ trong database).
* Số trên 100 g phần ăn được, lấy từ bảng USDA SR28 (mã số ghi ở cuối mỗi dòng).
* Món cân cả xương có thêm khẩu phần "100 g cả xương", trừ đúng tỉ lệ xương USDA ghi.
* Khi ghi lần đầu, nguyên liệu được chép vào kho món để lần sau hiện ở Gần đây / Yêu thích.
*/
var PREFIX = "ing:";
var isIngredientId = (id) => id.startsWith(PREFIX);
var r1$1 = (x) => Math.round(x * 10) / 10;
var macros = (kcal, protein, carb, fat, k = 1) => ({
	kcal: Math.round(kcal * k),
	protein: r1$1(protein * k),
	carb: r1$1(carb * k),
	fat: r1$1(fat * k)
});
var ROWS = [
	[
		"Thịt heo ba chỉ (sống)",
		[
			"ba roi",
			"ba chi",
			"thit ba chi",
			"pork belly"
		],
		518,
		9.3,
		0,
		53
	],
	[
		"Thịt heo nửa nạc nửa mỡ (sống)",
		[
			"thit heo xay",
			"thit bam",
			"ba chi nac",
			"nua nac nua mo"
		],
		263,
		16.9,
		0,
		21.2
	],
	[
		"Thịt heo nạc vai (sống)",
		[
			"nac vai",
			"vai heo",
			"thit vai"
		],
		186,
		17.4,
		0,
		12.4
	],
	[
		"Thịt heo vai cả mỡ (sống)",
		["vai heo", "thit vai"],
		236,
		17.2,
		0,
		18
	],
	[
		"Thịt heo đùi / mông cả mỡ (sống)",
		[
			"thit mong",
			"thit dui",
			"dui heo",
			"mong heo"
		],
		245,
		17.4,
		0,
		18.9
	],
	[
		"Thịt heo nạc đùi / nạc mông (sống)",
		[
			"nac mong",
			"nac dui",
			"thit nac",
			"dui heo",
			"mong heo"
		],
		136,
		20.5,
		0,
		5.4
	],
	[
		"Thịt heo thăn / nạc lưng (sống)",
		[
			"than heo",
			"thit than",
			"nac lung",
			"thit nac"
		],
		143,
		21.4,
		0,
		5.7
	],
	[
		"Thăn chuột heo (sống)",
		[
			"than chuot",
			"phi le heo",
			"tenderloin"
		],
		109,
		21,
		0,
		2.2
	],
	[
		"Cốt lết heo (sống)",
		[
			"cot let",
			"suon cot let",
			"pork chop"
		],
		170,
		20.7,
		0,
		9,
		25
	],
	[
		"Sườn non heo (sống)",
		[
			"suon non",
			"suon heo",
			"suon"
		],
		277,
		15.5,
		0,
		23.4,
		30
	],
	[
		"Sườn già heo (sống)",
		[
			"suon gia",
			"suon heo",
			"suon"
		],
		224,
		19.1,
		0,
		16.3,
		37
	],
	[
		"Móng giò heo (sống)",
		[
			"chan gio",
			"mong gio",
			"gio heo"
		],
		212,
		23.2,
		0,
		12.6,
		29
	],
	[
		"Tai heo (sống)",
		["tai heo"],
		234,
		22.5,
		.6,
		15.1
	],
	[
		"Gan heo (sống)",
		["gan heo"],
		134,
		21.4,
		2.5,
		3.7
	],
	[
		"Tim heo (sống)",
		["tim heo"],
		118,
		17.3,
		1.3,
		4.4
	],
	[
		"Thăn bò (sống)",
		[
			"than bo",
			"phi le bo",
			"bo nac",
			"thit bo nac"
		],
		153,
		22.1,
		0,
		6.5
	],
	[
		"Thịt bò đùi / mông (sống)",
		[
			"dui bo",
			"mong bo",
			"bo nac",
			"thit bo nac"
		],
		125,
		23.5,
		0,
		3.5
	],
	[
		"Bắp bò (sống)",
		["bap bo", "bo bap"],
		128,
		21.8,
		0,
		3.9
	],
	[
		"Nạm bò (sống)",
		["nam bo"],
		155,
		21.2,
		0,
		7.2
	],
	[
		"Gầu bò (sống)",
		["gau bo", "uc bo"],
		265,
		17.7,
		0,
		21
	],
	[
		"Ba chỉ bò (sống)",
		[
			"ba chi bo",
			"ba chi bo my",
			"bo my",
			"short rib"
		],
		235,
		17.5,
		0,
		18.3
	],
	[
		"Bò ribeye (sống)",
		[
			"ribeye",
			"dau than",
			"bo bit tet",
			"steak"
		],
		228,
		19.3,
		.1,
		16.7
	],
	[
		"Thịt bò vai (sống)",
		["vai bo", "loi vai"],
		196,
		19.2,
		0,
		13.3
	],
	[
		"Thịt bò xay 80/20 (sống)",
		["bo xay", "bo bam"],
		254,
		17.2,
		0,
		20
	],
	[
		"Thịt bò xay nạc 90/10 (sống)",
		[
			"bo xay nac",
			"bo xay",
			"bo bam"
		],
		176,
		20,
		0,
		10
	],
	[
		"Lưỡi bò (sống)",
		["luoi bo"],
		224,
		14.9,
		3.7,
		16.1
	],
	[
		"Gan bò (sống)",
		["gan bo"],
		135,
		20.4,
		3.9,
		3.6
	],
	[
		"Sách bò (sống)",
		[
			"sach bo",
			"la sach",
			"tripe"
		],
		85,
		12.1,
		0,
		3.7
	],
	[
		"Tim bò (sống)",
		["tim bo"],
		112,
		17.7,
		.1,
		3.9
	],
	[
		"Ức gà bỏ da (sống)",
		[
			"uc ga",
			"phi le ga",
			"chicken breast"
		],
		120,
		22.5,
		0,
		2.6
	],
	[
		"Ức gà cả da (sống)",
		["uc ga"],
		172,
		20.9,
		0,
		9.3,
		20
	],
	[
		"Má đùi gà bỏ da (sống)",
		[
			"ma dui",
			"dui ga",
			"thigh"
		],
		121,
		19.7,
		0,
		4.1
	],
	[
		"Má đùi gà cả da (sống)",
		["ma dui", "dui ga"],
		221,
		16.5,
		.3,
		16.6
	],
	[
		"Đùi tỏi gà bỏ da (sống)",
		[
			"dui toi",
			"dui ga",
			"drumstick"
		],
		116,
		19.4,
		0,
		3.7
	],
	[
		"Đùi tỏi gà cả da (sống)",
		["dui toi", "dui ga"],
		161,
		18.1,
		.1,
		9.2
	],
	[
		"Đùi gà góc tư cả da (sống)",
		[
			"dui goc tu",
			"dui ga",
			"dui ga nguyen"
		],
		214,
		16.4,
		.2,
		16,
		27
	],
	[
		"Cánh gà cả da (sống)",
		["canh ga", "chicken wing"],
		191,
		17.5,
		0,
		12.9,
		38
	],
	[
		"Thịt gà cả con, cả da (sống)",
		[
			"ga nguyen con",
			"thit ga",
			"ga ta",
			"ga cong nghiep"
		],
		215,
		18.6,
		0,
		15.1,
		32
	],
	[
		"Chân gà (luộc)",
		["chan ga"],
		215,
		19.4,
		.2,
		14.6
	],
	[
		"Mề gà (sống)",
		["me ga"],
		94,
		17.7,
		0,
		2.1
	],
	[
		"Gan gà (sống)",
		["gan ga"],
		119,
		16.9,
		.7,
		4.8
	],
	[
		"Thịt vịt bỏ da (sống)",
		["vit", "thit vit"],
		135,
		18.3,
		.9,
		6
	],
	[
		"Thịt vịt cả da (sống)",
		["vit", "thit vit"],
		404,
		11.5,
		0,
		39.3
	],
	[
		"Tôm tươi (sống)",
		[
			"tom",
			"tom su",
			"tom the"
		],
		85,
		20.1,
		0,
		.5
	],
	[
		"Mực (sống)",
		["muc", "squid"],
		92,
		15.6,
		3.1,
		1.4
	],
	[
		"Cá basa / cá tra phi lê (sống)",
		[
			"ca basa",
			"ca tra",
			"ca da tron"
		],
		119,
		15.2,
		0,
		5.9
	],
	[
		"Cá rô phi / diêu hồng (sống)",
		[
			"ca ro phi",
			"dieu hong",
			"tilapia"
		],
		96,
		20.1,
		0,
		1.7
	],
	[
		"Cá hồi (sống)",
		["ca hoi", "salmon"],
		208,
		20.4,
		0,
		13.4
	],
	[
		"Cá thu (sống)",
		["ca thu"],
		139,
		19.3,
		0,
		6.3
	],
	[
		"Cá ngừ tươi (sống)",
		["ca ngu"],
		103,
		22,
		0,
		1
	],
	[
		"Nghêu bỏ vỏ (sống)",
		["ngheu", "clam"],
		86,
		14.7,
		3.6,
		1
	],
	[
		"Đậu phụ (sống)",
		[
			"dau hu",
			"dau phu",
			"tofu",
			"dau khuon"
		],
		76,
		8.1,
		1.9,
		4.8
	],
	[
		"Rau muống (sống)",
		["rau muong"],
		19,
		2.6,
		3.1,
		.2
	],
	[
		"Bắp cải (sống)",
		["cai bap", "bap cai"],
		25,
		1.3,
		5.8,
		.1
	],
	[
		"Cải thảo (sống)",
		["cai thao"],
		16,
		1.2,
		3.2,
		.2
	],
	[
		"Cải thìa / cải chíp (sống)",
		[
			"cai thia",
			"cai chip",
			"bok choy"
		],
		13,
		1.5,
		2.2,
		.2
	],
	[
		"Cải bẹ xanh / cải ngọt (sống)",
		[
			"cai xanh",
			"cai ngot",
			"cai be xanh",
			"rau cai"
		],
		27,
		2.9,
		4.7,
		.4
	],
	[
		"Bông cải xanh (sống)",
		[
			"sup lo xanh",
			"bong cai",
			"broccoli"
		],
		34,
		2.8,
		6.6,
		.4
	],
	[
		"Súp lơ trắng (sống)",
		["bong cai trang", "sup lo"],
		25,
		1.9,
		5,
		.3
	],
	[
		"Cà rốt (sống)",
		["ca rot"],
		41,
		.9,
		9.6,
		.2
	],
	[
		"Cà chua (sống)",
		["ca chua"],
		18,
		.9,
		3.9,
		.2
	],
	[
		"Dưa leo (sống)",
		["dua chuot", "dua leo"],
		15,
		.7,
		3.6,
		.1
	],
	[
		"Cải bó xôi / rau bina (sống)",
		[
			"rau chan vit",
			"rau bina",
			"spinach"
		],
		23,
		2.9,
		3.6,
		.4
	],
	[
		"Đậu cô ve (sống)",
		["dau que", "dau co ve"],
		31,
		1.8,
		7,
		.2
	],
	[
		"Bí đỏ (sống)",
		["bi ngo", "bi do"],
		26,
		1,
		6.5,
		.1
	],
	[
		"Bí xanh / bí đao (sống)",
		["bi dao", "bi xanh"],
		13,
		.4,
		3,
		.2
	],
	[
		"Bầu (sống)",
		["trai bau"],
		14,
		.6,
		3.4,
		0
	],
	[
		"Mướp (sống)",
		["muop"],
		20,
		1.2,
		4.4,
		.2
	],
	[
		"Khổ qua / mướp đắng (sống)",
		["kho qua", "muop dang"],
		17,
		1,
		3.7,
		.2
	],
	[
		"Cà tím (sống)",
		["ca tim", "ca de"],
		25,
		1,
		5.9,
		.2
	],
	[
		"Đậu bắp (sống)",
		["dau bap", "okra"],
		33,
		1.9,
		7.5,
		.2
	],
	[
		"Giá đỗ (sống)",
		["gia", "gia do"],
		30,
		3,
		5.9,
		.2
	],
	[
		"Su su (sống)",
		["su su"],
		19,
		.8,
		4.5,
		.1
	],
	[
		"Su hào (sống)",
		["su hao"],
		27,
		1.7,
		6.2,
		.1
	],
	[
		"Rau dền (sống)",
		["rau den"],
		23,
		2.5,
		4,
		.3
	],
	[
		"Rau lang (sống)",
		["rau lang", "ngon khoai lang"],
		42,
		2.5,
		8.8,
		.5
	],
	[
		"Tần ô / cải cúc (sống)",
		["tan o", "cai cuc"],
		24,
		3.4,
		3,
		.6
	],
	[
		"Xà lách (sống)",
		["xa lach", "rau song"],
		15,
		1.4,
		2.9,
		.2
	],
	[
		"Hành tây (sống)",
		["hanh tay"],
		40,
		1.1,
		9.3,
		.1
	],
	[
		"Nấm kim châm (sống)",
		["nam kim cham", "nam"],
		37,
		2.7,
		7.8,
		.3
	],
	[
		"Nấm đông cô / nấm hương tươi (sống)",
		[
			"nam huong",
			"nam dong co",
			"shiitake",
			"nam"
		],
		34,
		2.2,
		6.8,
		.5
	],
	[
		"Nấm bào ngư (sống)",
		[
			"nam bao ngu",
			"nam so",
			"nam"
		],
		33,
		3.3,
		6.1,
		.4
	],
	[
		"Khoai lang (sống)",
		["khoai lang"],
		86,
		1.6,
		20.1,
		.1
	],
	[
		"Khoai tây (sống)",
		["khoai tay"],
		77,
		2.1,
		17.5,
		.1
	],
	[
		"Bắp / ngô ngọt (sống)",
		[
			"ngo",
			"bap",
			"bap ngot"
		],
		86,
		3.3,
		18.7,
		1.4
	],
	[
		"Gạo trắng (sống)",
		["gao"],
		365,
		7.1,
		80,
		.7
	],
	[
		"Bún / bánh phở (đã luộc)",
		[
			"bun",
			"banh pho",
			"bun tuoi"
		],
		108,
		1.8,
		24,
		.2
	],
	[
		"Yến mạch (khô)",
		[
			"yen mach",
			"oats",
			"oat"
		],
		379,
		13.2,
		67.7,
		6.5
	]
];
/** Ai gõ "lợn" cũng phải ra thịt heo */
var withLon = (words) => words.filter((w) => /heo/i.test(w)).map((w) => w.replace(/heo/gi, "lợn"));
function toFood([name, aliases, kcal, protein, carb, fat, bone]) {
	const units = [{
		id: "u1",
		label: "100 g",
		grams: 100,
		macros: macros(kcal, protein, carb, fat),
		mine: false
	}];
	if (bone) {
		const per100 = units[0].macros;
		const k = 1 - bone / 100;
		units.push({
			id: "u2",
			label: "100 g cả xương",
			grams: 100,
			macros: macros(per100.kcal, per100.protein, per100.carb, per100.fat, k),
			mine: false
		});
	}
	return {
		id: PREFIX + foldVi(name).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""),
		name,
		aliases: [.../* @__PURE__ */ new Set([...aliases, ...withLon([name, ...aliases])])],
		units,
		addOns: [],
		trust: "reference",
		isCombo: false,
		components: [],
		favorite: false,
		lastEatenAt: null
	};
}
var INGREDIENTS = ROWS.map(toFood);
/** Bản để lưu vào kho món: bỏ id "ing:" cho database tự cấp id mới */
var ingredientForLibrary = (i, patch = {}) => ({
	...i,
	id: "",
	...patch
});
new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });
var keyFmts = /* @__PURE__ */ new Map();
/** Ngày theo giờ địa phương (mặc định giờ Việt Nam) dạng 'YYYY-MM-DD'. */
function localDateKey(d, tz = "Asia/Ho_Chi_Minh") {
	let f = keyFmts.get(tz);
	if (!f) {
		f = new Intl.DateTimeFormat("en-CA", {
			timeZone: tz,
			year: "numeric",
			month: "2-digit",
			day: "2-digit"
		});
		keyFmts.set(tz, f);
	}
	return f.format(d);
}
var DAY_MS = 864e5;
var toUtc = (key) => Date.parse(`${key}T00:00:00Z`);
function addDays(key, n) {
	return new Date(toUtc(key) + n * DAY_MS).toISOString().slice(0, 10);
}
/** 0 = Chủ Nhật … 6 = Thứ Bảy */
function weekdayOf(key) {
	return new Date(toUtc(key)).getUTCDay();
}
var WEEKDAYS = [
	"Chủ Nhật",
	"Thứ Hai",
	"Thứ Ba",
	"Thứ Tư",
	"Thứ Năm",
	"Thứ Sáu",
	"Thứ Bảy"
];
function fmtShortDate(key) {
	return `${key.slice(8, 10)}/${key.slice(5, 7)}`;
}
/** "Thứ Năm, 24/12" */
function fmtDayLabel(key) {
	return `${WEEKDAYS[weekdayOf(key)]}, ${fmtShortDate(key)}`;
}
new Intl.DateTimeFormat("en-GB", {
	timeZone: "Asia/Ho_Chi_Minh",
	hour: "2-digit",
	minute: "2-digit",
	hourCycle: "h23"
});
// src/lib/calc.ts
var roundTo = (x, step) => Math.round(x / step) * step;
/** Carb lấp phần calo còn lại sau protein và fat, làm tròn 5 g, không âm. */
function carbFor(kcal, protein, fat) {
	return Math.max(0, roundTo((kcal - protein * 4 - fat * 9) / 4, 5));
}
/** Mục tiêu của một ngày: ngày Tết / nghỉ diet ăn mức duy trì (TDEE), phần calo thêm dồn vào carb. */
function targetsFor(p, mode) {
	if (mode !== "break") return p.targets;
	return {
		...p.targets,
		kcal: p.tdee,
		carb: carbFor(p.tdee, p.targets.protein, p.targets.fat)
	};
}
// src/lib/portion.ts
var ZERO = {
	kcal: 0,
	protein: 0,
	carb: 0,
	fat: 0
};
var roundAll = (m) => ({
	kcal: Math.round(m.kcal),
	protein: Math.round(m.protein),
	carb: Math.round(m.carb),
	fat: Math.round(m.fat)
});
function sumMacros(list) {
	return list.reduce((s, m) => ({
		kcal: s.kcal + m.kcal,
		protein: s.protein + m.protein,
		carb: s.carb + m.carb,
		fat: s.fat + m.fat
	}), ZERO);
}
/** Số của một lần ghi: khẩu phần × số lượng, cộng các món thêm (mỗi món thêm tính một lần). */
function entryMacros(unit, qty, addOns) {
	const base = unit.macros;
	const extra = sumMacros(addOns.map((a) => a.macros));
	return roundAll({
		kcal: base.kcal * qty + extra.kcal,
		protein: base.protein * qty + extra.protein,
		carb: base.carb * qty + extra.carb,
		fat: base.fat * qty + extra.fat
	});
}
new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
// src/mcp/server.ts
/**
* Connector cho Claude (giao thức MCP): chat "trưa ăn 150g ba chỉ" là ghi thẳng vào app.
* Phần lõi không phụ thuộc Supabase: nhận một nguồn dữ liệu (McpData) và trả lời từng tin JSON-RPC.
* Dùng chung code tìm món, tính macro và danh sách nguyên liệu với app nên số luôn khớp.
*/
var PROTOCOLS = [
	"2025-06-18",
	"2025-03-26",
	"2024-11-05"
];
var MEAL_LABEL = {
	lunch: "Trưa",
	dinner: "Tối",
	extra: "Phụ"
};
var MEAL_WORDS = {
	lunch: "lunch",
	trua: "lunch",
	"bua trua": "lunch",
	dinner: "dinner",
	toi: "dinner",
	"bua toi": "dinner",
	extra: "extra",
	phu: "extra",
	"bua phu": "extra",
	sang: "extra",
	"bua sang": "extra",
	snack: "extra"
};
var INSTRUCTIONS = `Đây là app ghi calo cá nhân của người dùng (tiếng Việt, giờ Việt Nam).
- Ghi món: luôn search_foods trước, chọn món khớp nhất (ưu tiên "kho món"), rồi log_food với id đó. Món ăn ngoài không có trong kho thì ước lượng hợp lý rồi log_custom.
- Nguyên liệu sống (thịt, rau…) tính theo 100 g: hỏi hoặc ước số gram rồi truyền grams. Món cân cả xương dùng khẩu phần "100 g cả xương".
- Bữa: lunch = Trưa, dinner = Tối, extra = Phụ (bữa sáng, ăn vặt, đồ uống).
- Sau khi ghi, báo ngắn: đã ghi gì, bao nhiêu kcal, hôm nay còn lại bao nhiêu kcal và protein.`;
var MEAL_SCHEMA = {
	type: "string",
	enum: [
		"lunch",
		"dinner",
		"extra"
	],
	description: "lunch = Trưa, dinner = Tối, extra = Phụ (sáng, ăn vặt, đồ uống)"
};
var DATE_SCHEMA = {
	type: "string",
	description: "YYYY-MM-DD, bỏ trống = hôm nay (giờ Việt Nam)"
};
var TOOLS = [
	{
		name: "get_day",
		description: "Xem một ngày: mục tiêu, đã ăn, còn lại (kcal, protein, carb, fat), các món theo bữa, cân nặng.",
		inputSchema: {
			type: "object",
			properties: { date: DATE_SCHEMA }
		}
	},
	{
		name: "search_foods",
		description: "Tìm món trong kho của người dùng và nguyên liệu sống có sẵn (gõ không dấu được). Trả về id, khẩu phần, món thêm.",
		inputSchema: {
			type: "object",
			properties: {
				query: { type: "string" },
				limit: {
					type: "number",
					description: "mặc định 8"
				}
			},
			required: ["query"]
		}
	},
	{
		name: "log_food",
		description: "Ghi một món đã tìm bằng search_foods. Cho qty (số khẩu phần) hoặc grams (khi khẩu phần có gram).",
		inputSchema: {
			type: "object",
			properties: {
				food_id: { type: "string" },
				unit: {
					type: "string",
					description: "tên hoặc id khẩu phần, bỏ trống = khẩu phần đầu tiên"
				},
				qty: {
					type: "number",
					description: "số khẩu phần, vd 1 hoặc 1.5"
				},
				grams: {
					type: "number",
					description: "tổng số gram (thay cho qty)"
				},
				add_ons: {
					type: "array",
					items: { type: "string" },
					description: "tên món thêm đúng như search_foods trả về"
				},
				meal: MEAL_SCHEMA,
				date: DATE_SCHEMA
			},
			required: ["food_id", "meal"]
		}
	},
	{
		name: "log_custom",
		description: "Ghi món không có trong kho bằng số tự ước lượng.",
		inputSchema: {
			type: "object",
			properties: {
				name: { type: "string" },
				kcal: { type: "number" },
				protein: { type: "number" },
				carb: { type: "number" },
				fat: { type: "number" },
				amount: {
					type: "string",
					description: "vd \"1 tô\", \"200 g\""
				},
				meal: MEAL_SCHEMA,
				date: DATE_SCHEMA
			},
			required: [
				"name",
				"kcal",
				"meal"
			]
		}
	},
	{
		name: "delete_entry",
		description: "Xoá một món đã ghi (id lấy từ get_day).",
		inputSchema: {
			type: "object",
			properties: { id: { type: "string" } },
			required: ["id"]
		}
	},
	{
		name: "log_weight",
		description: "Ghi cân nặng (kg) của một ngày.",
		inputSchema: {
			type: "object",
			properties: {
				kg: { type: "number" },
				date: DATE_SCHEMA
			},
			required: ["kg"]
		}
	},
	{
		name: "get_history",
		description: "Tổng kcal, protein và cân nặng từng ngày trong N ngày gần nhất (mặc định 7, tối đa 60).",
		inputSchema: {
			type: "object",
			properties: { days: { type: "number" } }
		}
	}
];
/** Lỗi do người gọi truyền sai: trả về cho Claude đọc để sửa, không phải lỗi máy chủ. */
var Bad = class extends Error {};
var r1 = (x) => Math.round(x * 10) / 10;
var num$1 = (v) => typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v.replace(",", ".")) : NaN;
function createMcp({ data, now }) {
	const today = () => localDateKey(now());
	const dateArg = (v) => {
		if (v === void 0 || v === null || v === "") return today();
		if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Bad("date phải có dạng YYYY-MM-DD");
		return v;
	};
	const mealArg = (v) => {
		const m = typeof v === "string" ? MEAL_WORDS[foldVi(v)] : void 0;
		if (!m) throw new Bad("meal phải là một trong: lunch, dinner, extra (Trưa, Tối, Phụ)");
		return m;
	};
	const brief = (e) => ({
		id: e.id,
		meal: MEAL_LABEL[e.meal],
		name: e.name,
		amount: amountOf(e),
		kcal: e.macros.kcal,
		protein: e.macros.protein,
		carb: e.macros.carb,
		fat: e.macros.fat,
		date: e.date
	});
	async function day(date) {
		const [profile, entries, weights, days] = await Promise.all([
			data.getProfile(),
			data.listEntries(date, date),
			data.listWeights(),
			data.listDays()
		]);
		const mode = days.find((d) => d.date === date)?.mode ?? "normal";
		const eaten = sumMacros(entries.map((e) => e.macros));
		const targets = profile ? targetsFor(profile, mode) : null;
		const meals = {
			lunch: [],
			dinner: [],
			extra: []
		};
		for (const e of entries) meals[e.meal].push(brief(e));
		return {
			date,
			label: fmtDayLabel(date),
			mode,
			targets,
			eaten,
			left: targets ? {
				kcal: r1(targets.kcal - eaten.kcal),
				protein: r1(targets.protein - eaten.protein),
				carb: r1(targets.carb - eaten.carb),
				fat: r1(targets.fat - eaten.fat)
			} : null,
			meals,
			weight_kg: weights.find((w) => w.date === date)?.kg ?? null,
			...profile ? {} : { note: "Chưa thiết lập hồ sơ trong app nên chưa có mục tiêu." }
		};
	}
	const unitOut = (u) => ({
		id: u.id,
		label: u.label,
		grams: u.grams,
		...u.macros
	});
	/** Nguyên liệu có sẵn: dùng bản trong kho nếu đã có (cùng tên), chưa có thì chép vào kho. */
	async function resolveFood(id) {
		const foods = await data.listFoods();
		if (isIngredientId(id)) {
			const ing = INGREDIENTS.find((i) => i.id === id);
			if (!ing) throw new Bad(`Không có nguyên liệu "${id}". Hãy search_foods để lấy id đúng.`);
			return foods.find((f) => foldVi(f.name) === foldVi(ing.name)) ?? await data.saveFood(ingredientForLibrary(ing));
		}
		const food = foods.find((f) => f.id === id);
		if (!food) throw new Bad(`Không có món id "${id}". Hãy search_foods để lấy id đúng.`);
		return food;
	}
	const tools = {
		get_day: async (a) => day(dateArg(a.date)),
		search_foods: async (a) => {
			const query = String(a.query ?? "").trim();
			if (!query) throw new Bad("query không được để trống");
			const limit = Math.min(20, Math.max(1, Math.round(num$1(a.limit)) || 8));
			const foods = await data.listFoods();
			const have = new Set(foods.map((f) => foldVi(f.name)));
			const results = searchFoods([...foods, ...INGREDIENTS.filter((i) => !have.has(foldVi(i.name)))], query, limit).map((f) => ({
				id: f.id,
				name: f.name,
				source: isIngredientId(f.id) ? "nguyên liệu (USDA)" : "kho món",
				units: f.units.map(unitOut),
				add_ons: f.addOns.map((x) => x.label)
			}));
			return {
				query,
				results,
				...results.length ? {} : { note: "Không thấy. Có thể ước lượng rồi dùng log_custom." }
			};
		},
		log_food: async (a) => {
			const meal = mealArg(a.meal);
			const date = dateArg(a.date);
			const food = await resolveFood(String(a.food_id ?? ""));
			const want = a.unit === void 0 || a.unit === null || a.unit === "" ? null : foldVi(String(a.unit));
			const unit = want ? food.units.find((u) => u.id === a.unit || foldVi(u.label) === want) : food.units[0];
			if (!unit) throw new Bad(`"${food.name}" không có khẩu phần "${a.unit}". Có: ${food.units.map((u) => u.label).join(", ")}`);
			let qty;
			let amount;
			if (a.grams !== void 0 && a.grams !== null) {
				const g = num$1(a.grams);
				if (!unit.grams) throw new Bad(`Không biết khẩu phần "${unit.label}" của "${food.name}" nặng bao nhiêu gram: hãy dùng qty.`);
				if (!(g > 0 && g <= 5e3)) throw new Bad("grams phải từ 1 đến 5000");
				qty = Math.round(g / unit.grams * 100) / 100;
				amount = `${Math.round(g)} g`;
			} else {
				qty = a.qty === void 0 || a.qty === null ? 1 : num$1(a.qty);
				amount = "";
			}
			if (!(qty > 0 && qty <= 50)) throw new Bad("qty phải lớn hơn 0 và không quá 50");
			const wanted = Array.isArray(a.add_ons) ? a.add_ons.map((x) => foldVi(String(x))) : [];
			const addOns = food.addOns.filter((x) => wanted.includes(foldVi(x.label)));
			if (addOns.length < wanted.length) throw new Bad(`Món thêm không khớp. "${food.name}" có: ${food.addOns.map((x) => x.label).join(", ") || "(không có)"}`);
			const e = await data.addEntry({
				date,
				meal,
				foodId: food.id,
				name: food.name,
				unitLabel: unit.label,
				qty,
				addOns: addOns.map((x) => x.label),
				macros: entryMacros(unit, qty, addOns)
			});
			const { left, eaten, targets } = await day(date);
			return {
				logged: {
					...brief(e),
					...amount ? { amount } : {}
				},
				today: {
					eaten,
					targets,
					left
				}
			};
		},
		log_custom: async (a) => {
			const meal = mealArg(a.meal);
			const date = dateArg(a.date);
			const name = String(a.name ?? "").trim();
			if (!name) throw new Bad("name không được để trống");
			const kcal = num$1(a.kcal);
			if (!(kcal >= 0 && kcal <= 5e3)) throw new Bad("kcal phải từ 0 đến 5000");
			const opt = (v) => {
				if (v === void 0 || v === null || v === "") return 0;
				const x = num$1(v);
				if (!(x >= 0 && x <= 500)) throw new Bad("protein/carb/fat phải từ 0 đến 500 g");
				return r1(x);
			};
			const e = await data.addEntry({
				date,
				meal,
				foodId: null,
				name,
				unitLabel: String(a.amount ?? "").trim() || "1 phần",
				qty: 1,
				addOns: [],
				macros: {
					kcal: Math.round(kcal),
					protein: opt(a.protein),
					carb: opt(a.carb),
					fat: opt(a.fat)
				}
			});
			const { left, eaten, targets } = await day(date);
			return {
				logged: brief(e),
				today: {
					eaten,
					targets,
					left
				}
			};
		},
		delete_entry: async (a) => {
			const id = String(a.id ?? "");
			const t = today();
			const e = (await data.listEntries(addDays(t, -60), addDays(t, 1))).find((x) => x.id === id);
			if (!e) throw new Bad(`Không thấy món đã ghi có id "${id}" trong 60 ngày gần nhất. Dùng get_day để lấy id.`);
			await data.deleteEntry(id);
			return { deleted: brief(e) };
		},
		log_weight: async (a) => {
			const kg = num$1(a.kg);
			if (!(kg >= 30 && kg <= 250)) throw new Bad("kg phải từ 30 đến 250");
			const date = dateArg(a.date);
			await data.saveWeight({
				date,
				kg: Math.round(kg * 100) / 100
			});
			return { saved: {
				date,
				kg
			} };
		},
		get_history: async (a) => {
			const n = Math.min(60, Math.max(1, Math.round(num$1(a.days)) || 7));
			const end = today();
			const start = addDays(end, -(n - 1));
			const [entries, weights] = await Promise.all([data.listEntries(start, end), data.listWeights()]);
			const days = Array.from({ length: n }, (_, i) => {
				const date = addDays(start, i);
				const m = sumMacros(entries.filter((e) => e.date === date).map((e) => e.macros));
				return {
					date,
					kcal: m.kcal,
					protein: m.protein,
					items: entries.filter((e) => e.date === date).length,
					weight_kg: weights.find((w) => w.date === date)?.kg ?? null
				};
			});
			const logged = days.filter((d) => d.items > 0);
			const avg = (k) => logged.length ? Math.round(logged.reduce((s, d) => s + d[k], 0) / logged.length) : null;
			return {
				days,
				average_kcal: avg("kcal"),
				average_protein: avg("protein"),
				days_logged: logged.length
			};
		}
	};
	return async function handle(msg) {
		const m = msg ?? {};
		const isNotification = m.id === void 0 || m.id === null;
		const reply = (result) => ({
			jsonrpc: "2.0",
			id: m.id,
			result
		});
		const fail = (code, message) => ({
			jsonrpc: "2.0",
			id: m.id ?? null,
			error: {
				code,
				message
			}
		});
		if (typeof m.method !== "string") return fail(-32600, "Invalid Request");
		if (isNotification) return null;
		switch (m.method) {
			case "initialize": {
				const asked = String(m.params?.protocolVersion ?? "");
				return reply({
					protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
					capabilities: { tools: {} },
					serverInfo: {
						name: "calo",
						version: "1.0.0"
					},
					instructions: INSTRUCTIONS
				});
			}
			case "ping": return reply({});
			case "tools/list": return reply({ tools: TOOLS });
			case "tools/call": {
				const name = String(m.params?.name ?? "");
				const tool = tools[name];
				if (!tool) return fail(-32602, `Unknown tool: ${name}`);
				try {
					const out = await tool(m.params?.arguments ?? {});
					return reply({ content: [{
						type: "text",
						text: JSON.stringify(out)
					}] });
				} catch (e) {
					return reply({
						content: [{
							type: "text",
							text: e instanceof Bad ? e.message : `Lỗi khi đọc/ghi dữ liệu: ${e instanceof Error ? e.message : String(e)}`
						}],
						isError: true
					});
				}
			}
			default: return fail(-32601, `Method not found: ${m.method}`);
		}
	};
}
function amountOf(e) {
	const q = Number.isInteger(e.qty) ? String(e.qty) : String(e.qty).replace(".", ",");
	return e.qty === 1 ? e.unitLabel : `${q} × ${e.unitLabel}`;
}
// src/data/supabaseRows.ts
var num = (v) => Number(v);
var numOrNull = (v) => v === null || v === void 0 ? null : Number(v);
var rowToProfile = (r) => ({
	sex: r.sex,
	birthYear: num(r.birth_year),
	heightCm: num(r.height_cm),
	goalKg: num(r.goal_kg),
	activity: num(r.activity),
	rate: r.rate,
	targets: {
		kcal: num(r.target_kcal),
		protein: num(r.target_protein),
		carb: num(r.target_carb),
		fat: num(r.target_fat)
	},
	tdee: num(r.tdee),
	checkinWeekday: num(r.checkin_weekday),
	reminders: r.reminders ?? [],
	goalWaistCm: numOrNull(r.goal_waist_cm),
	startDate: r.start_date
});
var foodToRow = (f) => ({
	...f.id ? { id: f.id } : {},
	name: f.name,
	aliases: f.aliases,
	units: f.units,
	add_ons: f.addOns,
	trust: f.trust,
	is_combo: f.isCombo,
	components: f.components,
	favorite: f.favorite,
	last_eaten_at: f.lastEatenAt
});
/** Postgres trả timestamptz dạng "2026-12-24T05:40:00+00:00": đổi về dạng ISO của JavaScript. */
var iso = (v) => v ? new Date(v).toISOString() : null;
var rowToFood = (r) => ({
	id: r.id,
	name: r.name,
	aliases: r.aliases ?? [],
	units: r.units ?? [],
	addOns: r.add_ons ?? [],
	trust: r.trust,
	isCombo: !!r.is_combo,
	components: r.components ?? [],
	favorite: !!r.favorite,
	lastEatenAt: iso(r.last_eaten_at)
});
var entryToRow = (e) => ({
	...e.id ? { id: e.id } : {},
	date: e.date,
	meal: e.meal,
	food_id: e.foodId,
	name: e.name,
	unit_label: e.unitLabel,
	qty: e.qty,
	add_ons: e.addOns,
	kcal: e.macros.kcal,
	protein: e.macros.protein,
	carb: e.macros.carb,
	fat: e.macros.fat,
	...e.createdAt ? { created_at: e.createdAt } : {}
});
var rowToEntry = (r) => ({
	id: r.id,
	date: r.date,
	meal: r.meal,
	foodId: r.food_id ?? null,
	name: r.name,
	unitLabel: r.unit_label ?? "",
	qty: num(r.qty),
	addOns: r.add_ons ?? [],
	macros: {
		kcal: num(r.kcal),
		protein: num(r.protein),
		carb: num(r.carb),
		fat: num(r.fat)
	},
	createdAt: iso(r.created_at) ?? ""
});
var weightToRow = (w) => ({
	date: w.date,
	kg: w.kg
});
var rowToWeight = (r) => ({
	date: r.date,
	kg: num(r.kg)
});
var rowToDay = (r) => ({
	date: r.date,
	trained: !!r.trained,
	complete: !!r.complete,
	mode: r.mode
});
// src/mcp/rest.ts
/**
* Nguồn dữ liệu cho connector, chạy trong Supabase Edge Function: gọi thẳng REST API (PostgREST)
* bằng khoá máy chủ, và mọi câu đọc/ghi đều khoá vào đúng một user_id.
* Khoá máy chủ chỉ nằm trong biến môi trường của Edge Function, không bao giờ ra ngoài.
*/
function restData({ url, key, userId, fetch: fetchFn = fetch }) {
	const base = `${url.replace(/\/+$/, "")}/rest/v1/`;
	const me = `user_id=eq.${encodeURIComponent(userId)}`;
	const auth = key.startsWith("sb_") ? { apikey: key } : {
		apikey: key,
		authorization: `Bearer ${key}`
	};
	async function req(method, path, body, prefer) {
		const res = await fetchFn(base + path, {
			method,
			headers: {
				...auth,
				...body !== void 0 ? { "content-type": "application/json" } : {},
				...prefer ? { prefer } : {}
			},
			...body !== void 0 ? { body: JSON.stringify(body) } : {}
		});
		const text = await res.text();
		const json = text ? JSON.parse(text) : null;
		if (!res.ok) throw new Error(String(json?.message ?? `HTTP ${res.status}`));
		return json;
	}
	return {
		async getProfile() {
			const [row] = await req("GET", `profiles?select=*&${me}`);
			return row ? rowToProfile(row) : null;
		},
		async listFoods() {
			return (await req("GET", `foods?select=*&${me}&order=created_at,id`)).map(rowToFood);
		},
		async saveFood(f) {
			const [row] = await req("POST", "foods", {
				...foodToRow({
					...f,
					id: ""
				}),
				user_id: userId
			}, "return=representation");
			return rowToFood(row);
		},
		async listEntries(from, to) {
			return (await req("GET", `entries?select=*&${me}&date=gte.${from}&date=lte.${to}&order=date,created_at`)).map(rowToEntry);
		},
		async addEntry(e) {
			const [saved] = await req("POST", "entries", {
				...entryToRow({
					...e,
					id: "",
					createdAt: ""
				}),
				user_id: userId
			}, "return=representation");
			const entry = rowToEntry(saved);
			if (entry.foodId) await req("PATCH", `foods?id=eq.${encodeURIComponent(entry.foodId)}&${me}`, { last_eaten_at: entry.createdAt }).catch(() => void 0);
			return entry;
		},
		async deleteEntry(id) {
			await req("DELETE", `entries?id=eq.${encodeURIComponent(id)}&${me}`);
		},
		async listWeights() {
			return (await req("GET", `weights?select=date,kg&${me}&order=date`)).map(rowToWeight);
		},
		async saveWeight(w) {
			await req("POST", "weights?on_conflict=user_id,date", {
				user_id: userId,
				...weightToRow(w)
			}, "resolution=merge-duplicates");
		},
		async listDays() {
			return (await req("GET", `days?select=*&${me}&order=date`)).map(rowToDay);
		}
	};
}
/** Tài khoản duy nhất trong app (khi chưa đặt CALO_USER_ID) */
async function onlyUserId({ url, key, fetch: fetchFn = fetch }) {
	const auth = key.startsWith("sb_") ? { apikey: key } : {
		apikey: key,
		authorization: `Bearer ${key}`
	};
	const res = await fetchFn(`${url.replace(/\/+$/, "")}/rest/v1/profiles?select=user_id&limit=2`, { headers: auth });
	const rows = res.ok ? await res.json() : [];
	if (rows.length !== 1) throw new Error(rows.length ? "Có nhiều tài khoản: đặt secret CALO_USER_ID (Authentication → Users → copy User UID)." : "Chưa có hồ sơ nào: hãy đăng nhập app và làm bước thiết lập trước.");
	return rows[0].user_id;
}
// src/mcp/edge.ts
/**
* Cổng HTTP của connector (MCP "Streamable HTTP", không giữ phiên): Claude gửi JSON-RPC bằng POST,
* ta trả JSON. Địa chỉ chứa một mã bí mật dài: sai mã là 404, như thể không có gì ở đó.
*/
var json = (body, status = 200) => new Response(JSON.stringify(body), {
	status,
	headers: { "content-type": "application/json" }
});
function sameSecret(a, b) {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	return diff === 0;
}
async function route(req, env, fetchFn = fetch) {
	if (!env.token || env.token.length < 24 || !env.url || !env.key) return new Response("Connector chưa cấu hình: cần CALO_MCP_TOKEN (ít nhất 24 ký tự) và SUPABASE_SERVICE_ROLE_KEY trong biến môi trường (Vercel → Settings → Environment Variables).", { status: 500 });
	if (!sameSecret(new URL(req.url).pathname.split("/").filter(Boolean).pop() ?? "", env.token)) return new Response("Not found", { status: 404 });
	if (req.method !== "POST") return new Response("Method not allowed", {
		status: 405,
		headers: { allow: "POST" }
	});
	let body;
	try {
		body = await req.json();
	} catch {
		return json({
			jsonrpc: "2.0",
			id: null,
			error: {
				code: -32700,
				message: "Parse error"
			}
		}, 400);
	}
	let handle;
	try {
		const userId = env.userId || await onlyUserId({
			url: env.url,
			key: env.key,
			fetch: fetchFn
		});
		handle = createMcp({
			data: restData({
				url: env.url,
				key: env.key,
				userId,
				fetch: fetchFn
			}),
			now: () => /* @__PURE__ */ new Date()
		});
	} catch (e) {
		return json({
			jsonrpc: "2.0",
			id: body?.id ?? null,
			error: {
				code: -32603,
				message: e instanceof Error ? e.message : String(e)
			}
		});
	}
	if (Array.isArray(body)) {
		const out = (await Promise.all(body.map(handle))).filter((x) => x !== null);
		return out.length ? json(out) : new Response(null, { status: 202 });
	}
	const out = await handle(body);
	return out ? json(out) : new Response(null, { status: 202 });
}
// src/mcp/vercel.ts
/**
* Điểm vào trên Vercel (cùng tên miền với app): /api/mcp/<mã-bí-mật>.
* File này được đóng gói thành api/mcp/[token].js. Biến môi trường đặt trong Vercel → Settings → Environment Variables:
*   SUPABASE_SERVICE_ROLE_KEY (bắt buộc, KHÔNG có chữ VITE_ ở đầu — để khoá không bao giờ vào trang web)
*   CALO_MCP_TOKEN (bắt buộc) · CALO_USER_ID (tuỳ chọn) · SUPABASE_URL (tuỳ chọn, mặc định lấy VITE_SUPABASE_URL)
*/
/** Cho phép dán URL có dấu cách, dấu nháy, hoặc thừa /rest/v1 như bên app */
function projectUrl(raw) {
	const s = (raw ?? "").trim().replace(/^["']|["']$/g, "").trim();
	try {
		return new URL(s).origin;
	} catch {
		return "";
	}
}
var env = () => ({
	url: projectUrl(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL),
	key: (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim(),
	token: (process.env.CALO_MCP_TOKEN ?? "").trim(),
	userId: (process.env.CALO_USER_ID ?? "").trim()
});
var POST = (req) => route(req, env());
var GET = POST;
var DELETE = POST;
export { DELETE, GET, POST };
