// Đóng gói connector thành MỘT file để dán vào Supabase → Edge Functions (không cần cài CLI).
// Chạy: npm run build:mcp   (tests/mcpBundle.test.ts kiểm tra file đã đóng gói luôn khớp mã nguồn)
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = resolve(fileURLToPath(import.meta.url), '../..');
export const OUT = join(root, 'supabase/functions/calo-mcp/index.ts');

const HEADER = `// @ts-nocheck
// ⚠️ File tự sinh từ src/mcp/ bằng "npm run build:mcp" — đừng sửa tay.
// Connector Calo cho Claude: dán toàn bộ file này vào Supabase → Edge Functions → calo-mcp.
// Cần secret CALO_MCP_TOKEN (chuỗi ngẫu nhiên ≥ 24 ký tự) và TẮT "Verify JWT" cho function này.
`;

export async function bundleMcp() {
  const dir = mkdtempSync(join(tmpdir(), 'calo-mcp-'));
  try {
    await build({
      configFile: false,
      root,
      logLevel: 'error',
      publicDir: false,
      build: {
        outDir: dir,
        emptyOutDir: true,
        minify: false,
        target: 'es2022',
        lib: { entry: join(root, 'src/mcp/deno.ts'), formats: ['es'], fileName: () => 'index.js' },
      },
    });
    return HEADER + readFileSync(join(dir, 'index.js'), 'utf8');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  writeFileSync(OUT, await bundleMcp());
  console.log(`Đã ghi ${OUT}`);
}
