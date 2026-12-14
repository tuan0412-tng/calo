// Chụp mọi màn của bản demo ở cỡ điện thoại (390×844) và máy tính (1360×900) vào shots/,
// để so với bản thiết kế trong design/*.dc.html.
// Chạy: npm run shots
// Cần Playwright một lần: npm i -D playwright && npx playwright install chromium
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { build, preview } from 'vite';

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require('playwright'));
} catch {
  console.error('Thiếu Playwright. Cài một lần: npm i -D playwright && npx playwright install chromium');
  process.exit(1);
}

const OUT = 'shots';
const PORT = 4180;
const VIEWPORTS = { m: { width: 390, height: 844 }, d: { width: 1360, height: 900 } };

// [tên file, đường dẫn, artboard để so]
const PAGES = [
  ['today', '/', 'Main.dc.html · Desktop.dc.html'],
  ['weight', '/?sheet=weight', 'SheetWeight.dc.html'],
  ['add-dinner', '/add?meal=dinner', 'AddFood.dc.html · DLog.dc.html'],
  ['library', '/library', 'Library.dc.html · DLibrary.dc.html'],
  ['food-new', '/library/new', 'EditFood.dc.html'],
  ['progress', '/progress', 'Progress.dc.html · DProgress.dc.html'],
  ['settings', '/settings', 'Settings.dc.html · DSettings.dc.html'],
];

// Bản sao lưu rỗng: nhập vào là app quay về màn thiết lập lần đầu.
const EMPTY_BACKUP = {
  version: 1,
  exportedAt: new Date().toISOString(),
  profile: null,
  foods: [],
  entries: [],
  weights: [],
  measurements: [],
  days: [],
  checkins: [],
};

console.log('Đang dựng bản demo…');
await build({ mode: 'demo', logLevel: 'warn', build: { outDir: 'dist-demo', emptyOutDir: true } });
const server = await preview({ mode: 'demo', logLevel: 'warn', build: { outDir: 'dist-demo' }, preview: { port: PORT, strictPort: true } });
const base = `http://localhost:${PORT}`;
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch();
const saved = [];
let problems = 0;
try {
  for (const [tag, viewport] of Object.entries(VIEWPORTS)) {
    const context = await browser.newContext({ viewport, serviceWorkers: 'block' });
    const page = await context.newPage();
    const errors = [];
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('pageerror', (e) => errors.push(String(e)));

    const shoot = async (name) => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(300);
      const file = `${OUT}/${name}-${tag}.png`;
      await page.screenshot({ path: file, fullPage: true });
      saved.push(file);
    };
    const open = async (path) => {
      await page.goto(base + path, { waitUntil: 'networkidle' });
    };

    for (const [name, path] of PAGES) {
      await open(path);
      await shoot(name);
    }

    // Sheet sửa món đã ghi (SheetEditEntry.dc.html): bấm món đầu tiên của hôm nay.
    await open('/');
    await page.locator('.entry-row').first().click();
    await shoot('edit-entry');

    // Thiết lập lần đầu (Onboarding.dc.html) rồi màn trống (Empty.dc.html).
    await open('/settings');
    await page.locator('input[type=file]').setInputFiles({
      name: 'calo-backup-empty.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(EMPTY_BACKUP)),
    });
    await page.getByRole('button', { name: 'Thay dữ liệu' }).click();
    await page.getByRole('heading', { name: 'Chào bạn' }).waitFor();
    await page.locator('.toast').waitFor({ state: 'detached', timeout: 10000 }); // thông báo "Đã nhập" tự tắt sau 5 giây
    await shoot('onboarding-1');
    await page.getByRole('button', { name: 'Bắt đầu thiết lập' }).click();
    await page.getByLabel('Năm sinh').fill('2004');
    await page.getByLabel('Chiều cao (cm)').fill('164');
    await page.getByLabel('Cân hiện tại (kg)').fill('68');
    await page.getByLabel('Cân mục tiêu (kg)').fill('60');
    await shoot('onboarding-2');
    await page.getByRole('button', { name: 'Tiếp tục' }).click();
    await shoot('onboarding-3');
    await page.getByRole('button', { name: 'Bắt đầu dùng' }).click();
    await page.getByRole('heading', { name: 'Chưa ghi bữa nào' }).waitFor();
    await shoot('empty');

    if (errors.length) {
      problems += errors.length;
      console.log(`Lỗi trong trình duyệt (${tag}):\n  ${errors.slice(0, 10).join('\n  ')}`);
    }
    await context.close();
  }
} finally {
  await browser.close();
  await server.close();
}

console.log(`Đã chụp ${saved.length} ảnh vào ${OUT}/. So với thiết kế:`);
for (const [name, , board] of PAGES) console.log(`  ${name}-m/-d.png  ↔  design/${board}`);
console.log('  edit-entry  ↔  design/SheetEditEntry.dc.html');
console.log('  onboarding-1..3  ↔  design/Onboarding.dc.html');
console.log('  empty  ↔  design/Empty.dc.html');
if (problems) process.exitCode = 1;
