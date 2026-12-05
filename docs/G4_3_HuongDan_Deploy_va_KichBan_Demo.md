# G4.3 — Triển khai Thử nghiệm (Deploy) & Video Demo Luồng Web + AI Thực tế

## 1. Sản phẩm Đầu ra Đã Hoàn thiện

- **Video Demo thực tế (HD 1366×768, H.264 MP4, có phụ đề tiếng Việt 7 bước):**
  - Tệp video: `demo/MedAI_HIS_Demo_G4_3.mp4` (~3 MB, phát trực tiếp trên Windows Media Player / PowerPoint / Google Drive)
  - Mã nguồn tái lập quay tự động: `demo/record_demo.py`
- **6 ảnh chụp màn hình sắc nét phục vụ báo cáo Word & Slide bảo vệ:**
  1. `demo/screenshots/01_fastapi_swagger.png` — Swagger REST API FastAPI (`AI-01`..`AI-04`)
  2. `demo/screenshots/02_dashboard_sql.png` — Tổng quan phòng khám kết nối trực tiếp SQL Server
  3. `demo/screenshots/03_encounter_ai_icd10.png` — Khám bệnh, 5 thẻ sinh hiệu & FastAPI AI-02 gợi ý Top-1 `J18.9`
  4. `demo/screenshots/04_rx_allergy_interaction.png` — Kê đơn thuốc: chặn dị ứng `Amoxicillin` & cảnh báo `Warfarin + Aspirin` mức CAO
  5. `demo/screenshots/05_emr_ai_summary_sign.png` — HSBAĐT: AI-04 Kiểm tra đầy đủ (`75% • 5ms`) & AI-01 Tóm tắt bệnh án (`FastAPI • 8ms`)
  6. `demo/screenshots/06_nhatky_ai_sql.png` — Kiểm toán bảng `NhatKyAI` lưu vết thực trong SQL Server
- **Gói Triển khai (Deploy) đa phương án:**
  - **Local Production Release:** Bản biên dịch Release tại `deploy/web-his-release/` + tệp khởi chạy 1-click `deploy/Chay_Deploy_Release.bat`.
  - **Container Docker:** `docker-compose.yml`, `web-his/Dockerfile`, `ai-service/Dockerfile`.
  - **Cloud Deploy (Render Blueprint):** `render.yaml` (triển khai dịch vụ FastAPI AI trực tiếp từ GitHub).

## 2. Kiến trúc Triển khai Hệ thống (3 tầng thực tế)

| Thành phần | Công nghệ | Địa chỉ / Cổng | Thư mục nguồn |
| :--- | :--- | :--- | :--- |
| **Cơ sở dữ liệu** | SQL Server Express (`HIS_AI_DB`, 18 bảng) | `DESKTOP-L6G453T\SQLEXPRESS` | `database/HIS_AI_Database.sql` |
| **Dịch vụ AI (REST API)** | Python 3.14 + FastAPI + scikit-learn (`icd10_model.joblib`) | `http://127.0.0.1:8000` (Swagger: `/docs`) | `ai-service/` |
| **Web HIS (Backend + Frontend)** | ASP.NET Core 9.0 + Dapper + Vanilla JS | `http://localhost:5170` | `web-his/` |

---

## 2. Cách Khởi chạy Toàn bộ Hệ thống (1 cú nhấp chuột)

- **Cách nhanh nhất:** Bấm đúp tệp `web-his/Chay_MedAI_HIS.bat`.
  Tệp sẽ tự động mở 2 cửa sổ:
  1. **FastAPI AI Service** chạy tại `http://127.0.0.1:8000`
  2. **ASP.NET Core Web HIS** chạy tại `http://localhost:5170` và tự mở trình duyệt.
- **Cách chạy thủ công bằng PowerShell (nếu muốn theo dõi log riêng):**
  1. Cửa sổ 1 (AI Service):
     ```powershell
     cd d:\DoAnCS2\HIS_AI_GitHub_Upload\ai-service
     & "C:\Users\Lenovo\AppData\Local\Python\bin\python.exe" -m uvicorn app:app --host 127.0.0.1 --port 8000
     ```
  2. Cửa sổ 2 (Web HIS):
     ```powershell
     cd d:\DoAnCS2\HIS_AI_GitHub_Upload\web-his
     dotnet run --urls http://localhost:5170
     ```
- **Chạy lại bộ Kiểm thử tự động (16 Test Cases + Benchmark):**
  ```powershell
  & "C:\Users\Lenovo\AppData\Local\Python\bin\python.exe" d:\DoAnCS2\HIS_AI_GitHub_Upload\tests\run_test_suite.py
  ```

---

## 3. Kịch bản Quay Video Demo Luồng Web + AI Thực tế (Thời lượng gợi ý: 3–4 phút)

### Cảnh 1: Khởi động & Xác nhận kết nối 3 tầng (0:00 – 0:30)
1. Mở Swagger AI tại `http://127.0.0.1:8000/docs` để chứng minh dịch vụ **FastAPI AI** đang chạy thật với 4 mô-đun (`AI-01`, `AI-02`, `AI-03`, `AI-04`) và tệp trọng số `icd10_model.joblib`.
2. Mở giao diện chính `http://localhost:5170` — chỉ vào chip xanh trên thanh Topbar: **`SQL: HIS_AI_DB`** và nhãn **`FastAPI • Xms`** trên khung Trợ lý AI.

### Cảnh 2: Đăng nhập & Tiếp đón bệnh nhân mới lưu SQL (0:30 – 1:15)
1. Vào mục **Phân quyền (3 vai trò)** → đăng nhập tài khoản `bs.kiet` / `123456` (xác thực SHA-256 thật từ bảng `NguoiDung`).
2. Vào **Tiếp đón & Bệnh nhân** → bấm **`+ Tạo bệnh nhân mới`** → nhập 1 bệnh nhân mới kèm dị ứng `Amoxicillin` → bấm **Lưu vào SQL Server** (tự động tạo `BenhNhan` + `DiUngBenhNhan` + `DotKham`).

### Cảnh 3: Khám bệnh, Sinh hiệu & Gợi ý ICD-10 thời gian thực bằng FastAPI (1:15 – 2:15)
1. Tại màn hình **Khám bệnh & Kê đơn**, sửa trực tiếp nhiệt độ (`38.8°C`), nhập triệu chứng: *"Sốt cao 38.8 độ, ho khạc đờm vàng đặc, đau tức ngực phải, ran nổ đáy phổi phải"* → bấm **Lưu lâm sàng**.
2. Quan sát khung **Trợ lý AI Lâm sàng** bên phải:
   - Hiển thị mã ẩn danh `PID-xxxx` (không gửi Họ tên/CCCD sang AI).
   - Mô hình ML FastAPI trả về **Top-3 ICD-10** ngay lập tức (`J18.9` đứng Top-1) kèm thời gian phản hồi thực tế tính bằng `ms`.
3. Bấm **Áp dụng** trên `J18.9` hoặc bấm **✓ Xác nhận áp dụng** → dữ liệu lưu vào bảng `ChanDoan` và `NhatKyAI`.

### Cảnh 4: Kê đơn thuốc — Demo Chặn Dị ứng & Cảnh báo Tương tác (2:15 – 3:00)
1. Chuyển sang Tab **4. Kê đơn thuốc**.
2. Thử chọn **`Amoxicillin 500mg`** và bấm **+ Thêm thuốc** → hệ thống lập tức hiện thông báo đỏ **CHẶN DỊ ỨNG (SQL)** và ghi log vào `NhatKyAI`.
3. Kê **`Warfarin 5mg`** + **`Aspirin 81mg`** → khung **AI-03 Cảnh báo an toàn thuốc** chuyển đỏ, cảnh báo tương tác mức **CAO** tăng nguy cơ xuất huyết.

### Cảnh 5: HSBAĐT, AI-04 Kiểm tra đầy đủ, AI-01 Tóm tắt & Ký số khóa hồ sơ (3:00 – 3:45)
1. Bấm **Xem & Ký HSBAĐT >**.
2. Bấm **✓ AI Kiểm tra đầy đủ (AI-04)** để quét 4 tiêu chí bắt buộc trước khi ký.
3. Bấm **✦ AI Tóm tắt bệnh án (AI-01)** để tạo bản tóm tắt cấu trúc kèm dòng xác nhận *Khớp chỉ số gốc*.
4. Bấm **✓ Ký số SHA-256 & Khóa hồ sơ** → xuất hiện dấu xác nhận kèm mã băm SHA-256.
5. Chuyển sang màn **Nhật ký AI** → bấm **F5** để chứng minh mọi bản ghi đều đã lưu bền vững trong SQL Server `HIS_AI_DB`.
