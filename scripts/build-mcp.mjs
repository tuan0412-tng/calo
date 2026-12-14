// Đóng gói connector thành MỘT file cho mỗi nơi chạy:
//   api/mcp/[token].js               — Vercel (cùng tên miền với app, cách khuyên dùng)
//   supabase/functions/calo-mcp/index.ts — Supabase Edge Function (dán tay)
// Chạy: npm run build:mcp   (tests/mcpBundle.test.ts kiểm tra các file này luôn khớp mã nguồn)
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = resolve(fileURLToPath(import.meta.url), '../..');

const AUTO = '// ⚠️ File tự sinh từ src/mcp/ bằng "npm run build:mcp" — đừng sửa tay.\n';
export const TARGETS = {
  vercel: {
    entry: 'src/mcp/vercel.ts',
    out: join(root, 'api/mcp/[token].js'),
    header: `${AUTO}// Connector Calo cho Claude trên Vercel: https://<tên-miền-app>/api/mcp/<CALO_MCP_TOKEN>\n`,
  },
  supabase: {
    entry: 'src/mcp/deno.ts',
    out: join(root, 'supabase/functions/calo-mcp/index.ts'),
    header: `// @ts-nocheck\n${AUTO}// Connector Calo cho Claude: dán toàn bộ file này vào Supabase → Edge Functions → calo-mcp.\n// Cần secret CALO_MCP_TOKEN (chuỗi ngẫu nhiên ≥ 24 ký tự) và TẮT "Verify JWT" cho function này.\n`,
  },
};
/** giữ tên cũ cho bản Supabase */
export const OUT = TARGETS.supabase.out;

export async function bundleMcp(target = 'supabase') {
  const t = TARGETS[target];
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
        lib: { entry: join(root, t.entry), formats: ['es'], fileName: () => 'index.js' },
      },
    });
    return t.header + readFileSync(join(dir, 'index.js'), 'utf8');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const name of Object.keys(TARGETS)) {
    writeFileSync(TARGETS[name].out, await bundleMcp(name));
    console.log(`Đã ghi ${TARGETS[name].out}`);
  }
}
