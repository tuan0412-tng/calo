# Calo

App ghi calo và protein của riêng bạn. Ghi một bữa mất chưa tới 30 giây, sáng nào cũng cân, và mỗi tuần app tự chỉnh mục tiêu theo số liệu thật của bạn chứ không theo công thức chung chung. Dữ liệu nằm trong Supabase của bạn, nên mở trên điện thoại hay máy tính đều thấy y như nhau.

- **Hôm nay:** calo còn lại, protein còn thiếu, bữa Trưa · Tối · Phụ, gợi ý món cho bữa tối.
- **Ghi món:** tìm không cần gõ dấu ("pho bo" ra Phở bò). Có 26 món Việt hay ăn, khẩu phần "của tôi", ghép món và bữa quen 1 chạm.
- **Cân sáng:** app vẽ đường xu hướng nên bạn khỏi lo con số nhảy lên xuống từng ngày.
- **Check-in tuần:** đủ 14 ngày log là app tính TDEE thật rồi đề xuất mục tiêu mới. Đề xuất chỉ áp dụng khi bạn bấm Đồng ý.
- **Sao lưu:** xuất toàn bộ dữ liệu ra một file JSON, nhập lại được bất cứ lúc nào.

---

## Dựng lần đầu (khoảng 15 phút)

### 1. Supabase: database và tài khoản

1. Vào [supabase.com](https://supabase.com) → **New project**. Region chọn **Southeast Asia (Singapore)** cho nhanh khi dùng ở Việt Nam. Database password đặt tuỳ ý, cất vào chỗ an toàn.
2. **SQL Editor** → **New query** → dán toàn bộ file [`supabase/setup.sql`](supabase/setup.sql) → **Run**. Thấy `Success. No rows returned` là xong. Lỡ chạy lại lần nữa cũng không sao.
3. **Authentication → Users → Add user → Create new user**: nhập email và mật khẩu bạn sẽ dùng để đăng nhập, **tick "Auto Confirm User"** → Create user.
4. **Authentication → Sign In / Providers**: tắt **Allow new users to sign up** → Save. App chỉ có một người dùng là bạn, nên không cần màn đăng ký.
5. Lấy 2 giá trị để dùng ở bước sau:
   - **Project URL**, dạng `https://xxxx.supabase.co`: nằm ở Project Settings → Data API (hoặc nút **Connect** trên cùng).
   - **Publishable key** (`sb_publishable_…`) hoặc khoá **anon** kiểu cũ: nằm ở Project Settings → API Keys.

> ⚠️ Tuyệt đối không dùng khoá **secret** (`sb_secret_…`) hay **service_role**. Khoá đó bỏ qua mọi lớp bảo vệ dữ liệu. Nếu lỡ dán vào, app sẽ từ chối chạy và báo lỗi. Khi đó hãy tạo khoá secret mới trong Supabase, vì khoá cũ coi như đã lộ.

### 2. Vercel: đưa app lên mạng

1. Vào [vercel.com](https://vercel.com) → **Add New… → Project** → Import repo `calo`. Framework Vercel tự nhận là **Vite**, không cần chỉnh gì.
2. Mở **Environment Variables**, thêm đúng 2 biến:

   | Name | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | Project URL ở bước 1.5 |
   | `VITE_SUPABASE_ANON_KEY` | Publishable / anon key ở bước 1.5 |

3. **Deploy**. Vercel build từ nhánh `main`; mỗi lần có code mới trên `main`, nó tự build lại.

Nếu project đã import từ trước, vào **Settings → Environment Variables** để thêm biến, rồi **Deployments → bản mới nhất → ⋯ → Redeploy**. Biến chỉ có tác dụng từ lần build sau.

### 3. Cài lên điện thoại

Mở link Vercel (dạng `calo-xxx.vercel.app`), đăng nhập, làm 3 bước thiết lập. Sau đó:

- **iPhone (Safari):** bấm nút Chia sẻ → **Thêm vào MH chính** → Thêm.
- **Android (Chrome):** bấm ⋮ → **Thêm vào màn hình chính** (hoặc **Cài đặt ứng dụng**).

App mở toàn màn hình như app thường. Lúc mất mạng app vẫn mở lên được; có mạng lại thì bấm **Thử lại** để tải dữ liệu.

---

## Dùng hằng ngày

- **Sáng:** đi vệ sinh xong thì cân trước khi ăn, rồi nhập số cân. Đừng để ý con số từng ngày, hãy nhìn đường xu hướng.
- **Ăn xong:** bấm **+**, tìm món, chọn khẩu phần. Ước gần đúng mà ghi đều vẫn tốt hơn ghi thật chuẩn rồi bỏ giữa chừng.
- **Cuối ngày:** tick **Hôm nay log đủ**. Chỉ những ngày được tick mới được dùng để chỉnh mục tiêu.
- **Tết, nghỉ lễ, đi nhậu:** đổi **Chế độ hôm nay** để những ngày đó không làm lệch kết quả tính.
- **Thứ Hai** (đổi được trong Cài đặt): đọc check-in, rồi chọn Đồng ý hoặc Giữ nguyên.
- **Mỗi tháng:** vào Cài đặt → **Xuất file sao lưu**, cất file vào Drive.

## Khi có lỗi

| Bạn thấy | Làm gì |
|---|---|
| "App chưa được cấu hình" | Thiếu hoặc sai biến trên Vercel. Sửa ở Settings → Environment Variables rồi **Redeploy**. |
| "Sai email hoặc mật khẩu" | Gõ lại cho chắc. Quên mật khẩu thì xem cách đặt lại ở ngay dưới bảng. |
| "Email chưa được xác nhận" | User được tạo mà chưa tick Auto Confirm. Xoá user đó rồi tạo lại có tick: user chưa đăng nhập lần nào nên chưa có dữ liệu để mất. |
| "Không kết nối được máy chủ" | Xem lại mạng. Nếu mạng ổn mà vẫn lỗi, có thể project Supabase gói Free đã bị tạm dừng sau 1 tuần không ai dùng: vào dashboard bấm **Restore project**, dữ liệu vẫn còn nguyên. |
| Deploy rồi mà app trên điện thoại chưa đổi | Đóng hẳn app rồi mở lại. Bản mới tải ngầm và áp dụng ở lần mở sau. |

**Quên mật khẩu:** app không có màn đặt lại mật khẩu. Vào Supabase → SQL Editor và chạy lệnh dưới, nhớ thay email và mật khẩu mới:

```sql
update auth.users
set encrypted_password = extensions.crypt('mat-khau-moi', extensions.gen_salt('bf'))
where email = 'ban@example.com';
```

Đừng xoá user để tạo lại: xoá user là xoá luôn toàn bộ dữ liệu của user đó.

---

## Cho người sửa code

Cần Node 22 trở lên.

```bash
npm install
```

```bash
npm run demo
```

Lệnh trên chạy bản demo với dữ liệu mẫu 3 tuần, không cần Supabase. Tải lại trang là dữ liệu mẫu về như cũ.

```bash
npm test
```

```bash
npm run build
```

Muốn chạy với Supabase thật trên máy: copy `.env.example` thành `.env.local`, điền 2 biến, rồi chạy `npm run dev`.

**Chụp mọi màn để so với thiết kế:** lệnh dưới dựng bản demo rồi chụp 12 màn, mỗi màn ở 2 cỡ (điện thoại 390×844 và máy tính 1360×900), lưu vào `shots/`. Bản thiết kế gốc nằm trong `design/`.

```bash
npm run shots
```

Lần đầu cần cài Playwright:

```bash
npm i -D playwright && npx playwright install chromium
```

### Cấu trúc

```
supabase/setup.sql     toàn bộ database: bảng, Row Level Security, 26 món khởi đầu
src/lib/               phần tính toán thuần: mục tiêu, xu hướng cân, TDEE thật, dự báo, tìm không dấu
src/data/              lớp lưu trữ: SupabaseStore (thật) và MemoryStore (demo + test), sao lưu
src/screens/           các màn: Hôm nay, Ghi món, Kho món, Tiến độ, Cài đặt, Thiết lập lần đầu
src/ui/                thành phần dùng chung
tests/                 test (Vitest); SQL được thử trên Postgres thật bằng PGlite
docs/spec.md           nghiên cứu và dàn ý tính năng
design/                bản thiết kế các màn (điện thoại và máy tính)
```

### Bảo mật

- Trình duyệt chỉ nhận đúng 2 biến `VITE_SUPABASE_URL` và `VITE_SUPABASE_ANON_KEY`, ngoài ra không có gì khác.
- Bảng nào cũng bật Row Level Security, mỗi dòng chỉ đọc và ghi được khi `user_id = auth.uid()`. Kể cả khi ai đó có link app và khoá publishable, họ vẫn không đọc được dữ liệu của bạn.
- Không commit file `.env` hay `.env.local` (đã có trong `.gitignore`).

## Chat với Claude để ghi món

Nhắn "trưa ăn 150g ba chỉ" trong app Claude là món được ghi vào app. Cài một lần, miễn phí: xem [docs/connector.md](docs/connector.md).
