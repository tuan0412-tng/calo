// Vẽ icon PNG từ public/icons/favicon.svg (chạy: node scripts/make-icons.mjs)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'); // dùng Playwright có sẵn trên máy
import { readFileSync } from 'node:fs';

const svg = readFileSync(new URL('../public/icons/favicon.svg', import.meta.url), 'utf8');
// Bản full-bleed (không bo góc) cho icon "maskable" và apple-touch-icon
const square = svg.replace('rx="112"', 'rx="0"');
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [file, size, art] of [['icon-192.png', 192, square], ['icon-512.png', 512, square], ['apple-touch-icon.png', 180, square]]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0">${art.replace('<svg ', `<svg width="${size}" height="${size}" `)}</body></html>`);
  await page.screenshot({ path: new URL(`../public/icons/${file}`, import.meta.url).pathname, omitBackground: false });
}
await browser.close();
console.log('ok');
