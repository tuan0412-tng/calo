# Nối Calo với Claude (chat là tự ghi vào app)

Connector chạy **ngay trên Vercel, cùng tên miền với app** — không cần dịch vụ nào khác, miễn phí.
Bạn chat với Claude kiểu "trưa nay ăn 1 bát phở bò với 1 cốc trà đá", Claude tự tra món, ghi vào nhật ký, báo lại còn bao nhiêu kcal/protein.

## 1. Tạo mã bí mật

Supabase → **SQL Editor**, chạy:

```sql
select encode(extensions.gen_random_bytes(24), 'hex');
```

Copy chuỗi 48 ký tự đó. Ai có mã này là ghi được vào nhật ký của bạn — giữ kín như mật khẩu.

## 2. Thêm biến môi trường trên Vercel

Vercel → project calo → **Settings → Environment Variables**, thêm (Environment: Production):

| Tên | Giá trị |
| --- | --- |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → Project Settings → API Keys → khoá **secret** / `service_role`. Bật **Sensitive**. |
| `CALO_MCP_TOKEN` | mã 48 ký tự ở bước 1 |
| `CALO_USER_ID` | *(tuỳ chọn)* id tài khoản của bạn. Bỏ trống nếu database chỉ có một mình bạn. |

⚠️ Tên khoá **không được** bắt đầu bằng `VITE_` — biến `VITE_` bị nhét vào trang web, ai mở app cũng đọc được.
URL Supabase lấy sẵn từ `VITE_SUPABASE_URL`, không cần thêm.

## 3. Deploy lại

Vercel → **Deployments** → bản mới nhất → **⋯ → Redeploy** (biến mới chỉ có hiệu lực sau khi deploy lại).

Kiểm tra: mở `https://<tên-miền-app>/api/mcp/<mã>` trên trình duyệt → thấy **Method not allowed** là đúng (connector chỉ nhận POST).

## 4. Thêm vào Claude

Claude → **Settings → Connectors → Add custom connector**:

- Name: `Calo`
- URL: `https://<tên-miền-app>/api/mcp/<mã>`
- Để trống OAuth Client ID / Secret.

Dùng tên miền cố định của project (dạng `calo-xxx.vercel.app`), không dùng link của từng bản deploy.

## Đổi mã / thu hồi

Đổi `CALO_MCP_TOKEN` trên Vercel → Redeploy → xoá connector cũ trong Claude, thêm lại với URL mới. URL cũ chết ngay.

## Claude làm được gì

`get_day` (hôm nay ăn gì, còn bao nhiêu), `search_foods`, `log_food`, `log_custom` (món lạ, Claude tự ước lượng), `delete_entry`, `log_weight`, `get_history`.

---

### Cách cũ: Supabase Edge Function

File `supabase/functions/calo-mcp/index.ts` vẫn được sinh ra (cùng mã nguồn). Không khuyên dùng: Claude hay đòi đăng nhập với tên miền `supabase.co`. Nếu đã tạo function `calo-mcp` trên Supabase, có thể xoá nó đi.
