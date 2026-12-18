# MedAI HIS — Phần mềm Quản lý Hồ sơ Bệnh án Điện tử (HIS) tích hợp Trợ lý AI

- **Trường:** Trường Đại học Nam Cần Thơ — Khoa Công nghệ Thông tin
- **Học phần:** Đồ án Cơ sở 2 (Ngành Công nghệ Thông tin)
- **Sinh viên thực hiện:** Tạ Anh Kiệt — MSSV: `235022`
- **Giảng viên hướng dẫn:** ThS. Võ Văn Phúc
- **Công nghệ:** ASP.NET Core 9.0 + Dapper, SQL Server (`HIS_AI_DB`, 18 bảng), Python 3.14 + FastAPI + scikit-learn (`v2.5.0-sklearn-25icd`), Obsidian Dark Mode & Live ECG Canvas.

Hệ thống quản lý khám chữa bệnh & Hồ sơ Bệnh án Điện tử (**HSBAĐT**) tích hợp **Trợ lý AI Lâm sàng** chạy nội bộ (ẩn danh hóa `Pseudo-ID` + `PII Guard`, kiểm soát Human-in-the-Loop, phân quyền RBAC tách biệt 3 vai trò và kiểm toán `NhatKyAI`).

---

## Điểm nổi bật của hệ thống

- **Phân quyền RBAC tách biệt tuyệt đối 3 vai trò (2 lớp UI + Backend `HTTP 403`):**
  - **Lễ tân (`lt.mai` / `123456`):** Tiếp đón bệnh nhân, cập nhật hành chính, khai báo dị ứng.
  - **Bác sĩ (`bs.kiet` / `123456`):** Khám lâm sàng, Monitor ECG, CLS, ICD-10, Kê đơn an toàn, Duyệt AI & Ký số SHA-256.
  - **Quản trị viên (`admin` / `123456`):** Quản trị phân quyền & Kiểm toán toàn bộ Nhật ký AI (`NhatKyAI`).
- **Giao diện Luxury Obsidian Dark Mode (có nút chuyển ☀️/🌙 Sáng/Tối):** Tích hợp **5 thẻ sinh hiệu chuyển động sinh lý** và **Monitor Điện tâm đồ (ECG • Lead II) 60fps** đồng bộ BPM thật & tự nhận diện `Rung nhĩ (AFib)`.
- **Mô hình AI-02 tự huấn luyện 25 nhóm bệnh ICD-10 (`icd10_model.joblib`, 1.25 MB):** `Word + Char_wb TF-IDF + LogisticRegression`, đạt **Top-1 Accuracy 98.67%**, **Top-3 Accuracy 100%**, **Macro-F1 0.9863**, suy luận **0.897 ms**, kèm **Ngưỡng an toàn độ tin cậy thấp (`< 22%`)** cho bệnh ngoài phạm vi.
- **4 mô-đun AI khép kín:** `AI-01` (Tóm tắt bệnh án truy vết nguồn), `AI-02` (Gợi ý Top-3 ICD-10), `AI-03` (Cảnh báo dị ứng, tương tác & trùng hoạt chất), `AI-04` (Kiểm tra đầy đủ hồ sơ trước khi ký số).

---

## Cấu trúc thư mục

- `web-his/` — Ứng dụng ASP.NET Core 9.0 + giao diện Web kết nối SQL Server & FastAPI (`Chay_MedAI_HIS.bat`).
- `ai-service/` — Mã nguồn huấn luyện (`train_model.py`), tệp trọng số (`models/icd10_model.joblib`), chỉ số đánh giá (`models/metrics.json`) và FastAPI REST API (`app.py`).
- `database/` — Kịch bản SQL Server 18 bảng (`HIS_AI_Database.sql`), sơ đồ ERD và bộ dữ liệu làm sạch.
- `tests/` — Bộ kiểm thử tự động End-to-End **22 Test Cases** & Benchmark (`run_test_suite.py`, `test_results.json`).
- `demo/` — Video Demo HD (`MedAI_HIS_Demo_G4_3.mp4`) và 7 ảnh chụp màn hình Dark Mode (`screenshots/01..07.png`).
- `docs/` — Bộ tài liệu hoàn chỉnh từ G1 đến G5:
  - **Báo cáo tổng kết Đồ án Cơ sở 2 (Word):** `docs/BaoCao_DoAnCoSo2_MedAI_HIS_TaAnhKiet_235022.docx`
  - **Slide thuyết trình bảo vệ (PowerPoint 16:9):** `docs/Slide_BaoVe_DoAnCoSo2_MedAI_HIS_TaAnhKiet_235022.pptx`
  - **Gói nộp & Cẩm nang Q&A bảo vệ:** `docs/G5_3_GoiNop_va_CamNang_BaoVe.md`
  - **Báo cáo G4.1, G4.2, G4.3 (MD / PDF / Word):** `docs/G4_1..G4_3.{md,pdf,docx}`
  - **Đề cương, SRS, UML:** `docs/DeCuongDoAn2.docx`, `SRS_HIS_AI_TaAnhKiet_235022.docx`, `UML_KienTruc_HIS_AI_TaAnhKiet_235022.docx`
- `deploy/` — Bản Release và tệp khởi chạy (`Chay_Deploy_Release.bat`), kèm `docker-compose.yml` và `render.yaml`.

---

## Hướng dẫn khởi chạy nhanh (1 cú nhấp chuột)

1. Tạo CSDL `HIS_AI_DB` trên SQL Server bằng tệp `database/HIS_AI_Database.sql` và kiểm tra chuỗi kết nối trong `web-his/appsettings.json` (mặc định: `DESKTOP-L6G453T\SQLEXPRESS`).
2. Bấm đúp **`web-his/Chay_MedAI_HIS.bat`** để khởi động đồng thời:
   - **FastAPI AI Service:** `http://127.0.0.1:8000/docs`
   - **MedAI HIS Web:** `http://localhost:5170`
3. Chạy bộ kiểm thử tự động 22 kịch bản (khi cả 2 server đang mở):
   ```powershell
   python tests/run_test_suite.py
   ```

---

## Kết quả kiểm thử & tối ưu hiệu năng (G4.1 & G4.2)

- **Kiểm thử E2E Web + SQL + FastAPI AI + RBAC:** **22 / 22 PASS (100%)**
- **Mô hình AI-02 (25 nhóm bệnh ICD-10, 300 mẫu):** Top-1 Accuracy **98.67%**, Top-3 Accuracy **100.00%**, Macro-F1 **0.9863**, Inference **0.897 ms**
- **Tối ưu độ trễ API AI (Unified Endpoint + LRU Cache):** **9.99 ms → 1.97 ms (giảm 80.3%)**, độ trễ End-to-End Web → SQL → FastAPI: **5.87 ms**, tải trang chủ: **1.96 ms**
