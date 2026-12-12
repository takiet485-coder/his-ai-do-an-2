# G4.3 — Triển khai Thử nghiệm (Deploy) & Video Demo Luồng Web + AI Thực tế

- **Cập nhật phiên bản mới nhất:** 12/12/2026 — Nâng cấp giao diện **Luxury Obsidian Dark Mode** (có nút chuyển Sáng/Tối), **Monitor Điện tâm đồ (ECG Lead II) thời gian thực + 5 thẻ sinh hiệu chuyển động**, **Phân quyền RBAC tách biệt 3 vai trò**, và **Mô hình AI-02 mở rộng 25 nhóm bệnh ICD-10 (`v2.5.0-sklearn-25icd`)**.

## 1. Sản phẩm Đầu ra Đã Hoàn thiện

- **Video Demo thực tế (HD 1366×768, H.264 MP4, có phụ đề tiếng Việt 7 bước):**
  - Tệp video: `demo/MedAI_HIS_Demo_G4_3.mp4` (~3 MB, phát trực tiếp trên Windows Media Player / PowerPoint / Google Drive)
  - Mã nguồn tái lập quay tự động: `demo/record_demo.py`
- **6 ảnh chụp màn hình sắc nét phục vụ báo cáo Word & Slide bảo vệ:**
  1. `demo/screenshots/01_fastapi_swagger.png` — Swagger REST API FastAPI (`AI-01`..`AI-04`)
  2. `demo/screenshots/02_dashboard_sql.png` — Tổng quan phòng khám kết nối trực tiếp SQL Server
  3. `demo/screenshots/03_encounter_ai_icd10.png` — Khám bệnh, 5 thẻ sinh hiệu & FastAPI AI-02 gợi ý Top-1 `J18.9`
  4. `demo/screenshots/04_rx_allergy_interaction.png` — Kê đơn thuốc: chặn dị ứng `Amoxicillin` & cảnh báo `Warfarin + Aspirin` mức CAO
  5. `demo/screenshots/05_emr_ai_summary_sign.png` — HSBAĐT: AI-04 Kiểm tra đầy đủ & AI-01 Tóm tắt bệnh án thời gian thực
  6. `demo/screenshots/06_nhatky_ai_sql.png` — Kiểm toán bảng `NhatKyAI` lưu vết thực trong SQL Server
- **Gói Triển khai (Deploy) đa phương án:**
  - **Local Production Release:** Bản biên dịch Release tại `deploy/web-his-release/` + tệp khởi chạy 1-click `deploy/Chay_Deploy_Release.bat`.
  - **Container Docker:** `docker-compose.yml`, `web-his/Dockerfile`, `ai-service/Dockerfile`.
  - **Cloud Deploy (Render Blueprint):** `render.yaml` (triển khai dịch vụ FastAPI AI trực tiếp từ GitHub).

## 2. Kiến trúc Triển khai & Điểm Nâng cấp Nổi bật

| Thành phần | Công nghệ & Phiên bản | Địa chỉ / Cổng | Thư mục nguồn |
| :--- | :--- | :--- | :--- |
| **Cơ sở dữ liệu** | SQL Server Express (`HIS_AI_DB`, 18 bảng, 25 mã ICD-10) | `DESKTOP-L6G453T\SQLEXPRESS` | `database/HIS_AI_Database.sql` |
| **Dịch vụ AI (REST API)** | Python 3.14 + FastAPI + scikit-learn (`v2.5.0-sklearn-25icd`, 1,276 KB) | `http://127.0.0.1:8000` (Swagger: `/docs`) | `ai-service/` |
| **Web HIS (Backend + Frontend)** | ASP.NET Core 9.0 + Dapper + Dark Mode UI + Live ECG Canvas | `http://localhost:5170` | `web-his/` |

### Ma trận Phân quyền RBAC tách biệt tuyệt đối (3 vai trò)

| Màn hình / Chức năng | Lễ tân (`lt.mai`) | Bác sĩ (`bs.kiet`) | Admin (`admin`) |
| :--- | :---: | :---: | :---: |
| **Tổng quan & Phân quyền** | ✅ | ✅ | ✅ |
| **Tiếp đón & Bệnh nhân (tạo/sửa BN, dị ứng)** | ✅ | 🔒 Khóa (`403`) | 🔒 Khóa (`403`) |
| **Khám bệnh, Monitor ECG, Kê đơn & AI** | 🔒 Khóa (`403`) | ✅ | 🔒 Khóa (`403`) |
| **HSBAĐT & Ký số SHA-256** | 🔒 Khóa (`403`) | ✅ | 🔒 Khóa (`403`) |
| **Nhật ký AI (`NhatKyAI`) & Kiểm toán** | 🔒 Khóa (`403`) | 🔒 Khóa (`403`) | ✅ |

---

## 3. Cách Khởi chạy Toàn bộ Hệ thống (1 cú nhấp chuột)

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
- **Chạy lại bộ Kiểm thử tự động (22 Test Cases + Benchmark):**
  ```powershell
  & "C:\Users\Lenovo\AppData\Local\Python\bin\python.exe" d:\DoAnCS2\HIS_AI_GitHub_Upload\tests\run_test_suite.py
  ```

---

## 4. Kịch bản Demo Luồng Web + AI + RBAC Thực tế (Thời lượng gợi ý: 4 phút)

### Cảnh 1: Khởi động & Xác nhận kết nối 3 tầng (0:00 – 0:30)
1. Mở Swagger AI tại `http://127.0.0.1:8000/docs` để chứng minh dịch vụ **FastAPI AI** đang chạy thật với 4 mô-đun (`AI-01`..`AI-04`) và mô hình `v2.5.0-sklearn-25icd` (25 nhóm bệnh).
2. Mở giao diện chính `http://localhost:5170` (mặc định **Obsidian Dark Mode**, có nút ☀️/🌙 đổi Sáng/Tối) — chỉ vào chip xanh **`SQL: HIS_AI_DB`** và nhãn **`FastAPI • Xms`** trên khung Trợ lý AI.

### Cảnh 2: Demo Phân quyền Lễ tân & Tiếp đón bệnh nhân mới (0:30 – 1:15)
1. Vào mục **Phân quyền (3 vai trò)** → đăng nhập tài khoản Lễ tân **`lt.mai` / `123456`** (xác thực SHA-256 từ SQL Server).
2. Chỉ rõ trên Sidebar: các mục **Khám bệnh**, **HSBAĐT**, **Nhật ký AI** đều bị **khóa 🔒** (bấm vào sẽ rung & báo lỗi chặn RBAC).
3. Tại **Tiếp đón & Bệnh nhân** → bấm **`+ Tạo bệnh nhân mới`** → nhập thông tin kèm dị ứng `Amoxicillin` → bấm **Lưu vào SQL Server**.

### Cảnh 3: Bác sĩ Khám bệnh, Monitor Điện tâm đồ & AI 25 bệnh (1:15 – 2:30)
1. Chuyển sang vai trò **Bác sĩ (`bs.kiet` / `123456`)** → chỉ rõ **Tiếp đón** và **Nhật ký AI** bị **khóa 🔒** theo đúng phân tách nhiệm vụ.
2. Quan sát **5 thẻ sinh hiệu chuyển động sinh lý** (Nhiệt độ sốt phát sáng cam, Huyết áp, Tim đập theo BPM, SpO₂, Phổi thở theo nhịp thở) và **Monitor Điện tâm đồ (ECG • Lead II)** quét sóng thực 60fps đồng bộ nhịp tim & tự nhận diện `Rung nhĩ (AFib)`.
3. Sửa triệu chứng (ví dụ Viêm phổi `J18.9` hoặc Tiêu chảy *"ỉa chảy, đau quặn bụng"* → `A09`, hoặc thử bệnh ngoài phạm vi *"gãy xương đùi"* để thấy cảnh báo **Độ tin cậy thấp**) → bấm **Lưu lâm sàng**.
4. Bấm **Áp dụng** trên mã ICD-10 gợi ý và **✓ Xác nhận áp dụng** → lưu vào `ChanDoan` và `NhatKyAI`.

### Cảnh 4: Kê đơn thuốc — Demo Chặn Dị ứng & Cảnh báo Tương tác (2:30 – 3:10)
1. Chuyển sang Tab **4. Kê đơn thuốc**.
2. Thử kê thuốc trùng dị ứng (`Amoxicillin 500mg`) → hệ thống lập tức hiện thông báo đỏ **CHẶN DỊ ỨNG (SQL)** và tự ghi vết vào `NhatKyAI`.
3. Kê **`Warfarin 5mg`** + **`Aspirin 81mg`** → khung **AI-03 Cảnh báo an toàn thuốc** chuyển đỏ, cảnh báo tương tác mức **CAO**.

### Cảnh 5: HSBAĐT, Ký số SHA-256 & Admin Kiểm toán Nhật ký AI (3:10 – 4:00)
1. Bấm **Xem & Ký HSBAĐT >** → chạy **✓ AI Kiểm tra đầy đủ (AI-04)** và **✦ AI Tóm tắt bệnh án (AI-01)**.
2. Bấm **✓ Ký số SHA-256 & Khóa hồ sơ** → xuất hiện dấu xác nhận kèm mã băm SHA-256.
3. Chuyển sang vai trò **Admin (`admin` / `123456`)** → mở màn **Nhật ký AI (`NhatKyAI`)** để kiểm toán toàn bộ lịch sử gợi ý AI & xác nhận dữ liệu bền vững trong SQL Server `HIS_AI_DB`.
