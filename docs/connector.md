# Chat với Claude để ghi món (connector Calo)

Cài một lần (~10 phút, miễn phí). Sau đó trong app Claude bạn chỉ cần nhắn:

- "trưa nay ăn 150g ba chỉ với 1 chén cơm"
- "tối ăn phở bò tái tô lớn thêm 2 trứng"
- "hôm nay còn bao nhiêu kcal, thiếu bao nhiêu protein?"
- "sáng cân 67,4" · "tuần này ăn trung bình bao nhiêu?" · "xoá món bánh tráng vừa ghi"

Claude tìm món trong kho của bạn (và 88 nguyên liệu sống), tính số y như app rồi ghi thẳng vào database. Mở app là thấy.

## Bước 1 — Tạo mã bí mật

Supabase → **SQL Editor** → chạy:

```sql
select encode(extensions.gen_random_bytes(24), 'hex') as ma_bi_mat;
```

Copy chuỗi 48 ký tự vừa ra. Đây là **chìa khoá** của connector — không gửi cho ai.

## Bước 2 — Lưu mã vào Supabase

Supabase → **Edge Functions** → **Secrets** → *Add new secret*:

- Name: `CALO_MCP_TOKEN`
- Value: chuỗi ở bước 1

→ **Save**.

## Bước 3 — Tạo function

1. Mở file [`supabase/functions/calo-mcp/index.ts`](../supabase/functions/calo-mcp/index.ts) trên GitHub → nút **Raw** (hoặc **Copy raw file**) → copy toàn bộ.
2. Supabase → **Edge Functions** → **Deploy a new function** → **Via Editor**.
3. Đặt tên function đúng là `calo-mcp`, xoá code mẫu, dán file vừa copy → **Deploy function**.
4. Vào function `calo-mcp` → **Details** (hoặc *Settings*) → **tắt** "Verify JWT" / "Enforce JWT verification" → **Save**.
   (Claude không gửi khoá Supabase, nên phải tắt; connector tự kiểm tra mã bí mật ở bước 1.)

## Bước 4 — Thêm vào Claude

Địa chỉ connector của bạn:

```
https://<project-ref>.supabase.co/functions/v1/calo-mcp/<mã-bí-mật>
```

`<project-ref>` là phần đầu của Project URL (giống `VITE_SUPABASE_URL` trên Vercel).

Trên claude.ai (máy tính hoặc trình duyệt điện thoại): **Settings → Connectors → Add custom connector**

- Name: `Calo`
- URL: địa chỉ ở trên → **Add**

Connector tự có trên app Claude điện thoại. Trong cuộc chat, bấm biểu tượng công cụ (＋ / ⚙) để chắc là **Calo** đang bật.

Thử: *"hôm nay mình đã ăn gì?"*

## Lưu ý

- **Địa chỉ connector = chìa khoá.** Ai có nó là ghi/đọc được nhật ký ăn của bạn. Lỡ lộ: đổi `CALO_MCP_TOKEN` ở bước 2 (tạo mã mới), rồi sửa URL trong Claude.
- Khoá database (service role) chỉ nằm trong Supabase, không bao giờ ra ngoài.
- App có nhiều tài khoản thì thêm secret `CALO_USER_ID` = User UID của bạn (Authentication → Users).
- Khi connector được cập nhật (file `index.ts` đổi), dán lại file ở bước 3 là xong.
- Báo lỗi "Chưa có hồ sơ nào": mở app, đăng nhập và làm xong bước thiết lập trước.
