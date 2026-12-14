/**
 * Điểm vào trên Vercel (cùng tên miền với app): /api/mcp/<mã-bí-mật>.
 * File này được đóng gói thành api/mcp/[token].js. Biến môi trường đặt trong Vercel → Settings → Environment Variables:
 *   SUPABASE_SERVICE_ROLE_KEY (bắt buộc, KHÔNG có chữ VITE_ ở đầu — để khoá không bao giờ vào trang web)
 *   CALO_MCP_TOKEN (bắt buộc) · CALO_USER_ID (tuỳ chọn) · SUPABASE_URL (tuỳ chọn, mặc định lấy VITE_SUPABASE_URL)
 */
import { route } from './edge';

declare const process: { env: Record<string, string | undefined> };

/** Cho phép dán URL có dấu cách, dấu nháy, hoặc thừa /rest/v1 như bên app */
function projectUrl(raw: string | undefined): string {
  const s = (raw ?? '').trim().replace(/^["']|["']$/g, '').trim();
  try {
    return new URL(s).origin;
  } catch {
    return '';
  }
}

const env = () => ({
  url: projectUrl(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL),
  key: (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim(),
  token: (process.env.CALO_MCP_TOKEN ?? '').trim(),
  userId: (process.env.CALO_USER_ID ?? '').trim(),
});

export const POST = (req: Request) => route(req, env());
export const GET = POST;
export const DELETE = POST;
