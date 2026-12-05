# MedAI HIS — Phần mềm Quản lý Hồ sơ Bệnh án Điện tử (HIS) tích hợp Trợ lý AI

- **Sinh viên thực hiện:** Tạ Anh Kiệt — MSSV: `235022`
- **Giảng viên hướng dẫn:** ThS. Võ Văn Phúc
- **Công nghệ:** ASP.NET Core 9.0 + Dapper, SQL Server (`HIS_AI_DB`), Python FastAPI + scikit-learn, chuẩn liên thông HL7 FHIR R4.

Hệ thống quản lý khám chữa bệnh & Hồ sơ Bệnh án Điện tử (**HSBAĐT**) tích hợp **Trợ lý AI Lâm sàng** (ẩn danh hóa `Pseudo-ID`, kiểm soát Human-in-the-Loop và kiểm toán `NhatKyAI`).

---

## Kiến trúc hệ thống

| Tầng | Công nghệ | Mô tả |
| :--- | :--- | :--- |
| **Cơ sở dữ liệu** | SQL Server (`HIS_AI_DB`) | 18 bảng chuẩn hóa (`BenhNhan`, `DiUngBenhNhan`, `DotKham`, `GhiChuLamSang`, `ChiDinhCLS`, `DanhMucICD10`, `ChanDoan`, `DanhMucThuoc`, `TuongTacThuoc`, `DonThuoc`, `ChiTietDonThuoc`, `HoSoBenhAn`, `NguoiDung`, `VaiTro`, `NhatKyAI`, `NhatKyTruyCap`...). |
| **Web HIS (Backend + UI)** | ASP.NET Core 9.0 + Dapper + HTML/CSS/JS | Giao diện hiện đại kết nối SQL Server trực tiếp, xác thực SHA-256, ký số thử nghiệm SHA-256 khóa hồ sơ, tích hợp REST API AI có timeout & fallback. |
| **Dịch vụ AI (REST API)** | Python + FastAPI + scikit-learn | Mô hình TF-IDF (Word + Char N-gram) + LogisticRegression (`ai-service/models/icd10_model.joblib`), phục vụ 4 mô-đun **AI-01, AI-02, AI-03, AI-04** kèm **PII Guard** và **LRU Cache**. |

---

## Cấu trúc thư mục

- `web-his/` — Ứng dụng ASP.NET Core 9.0 + giao diện Web kết nối trực tiếp SQL Server & FastAPI (`Chay_MedAI_HIS.bat`).
- `ai-service/` — Mã nguồn huấn luyện mô hình (`train_model.py`), tệp trọng số (`models/icd10_model.joblib`), chỉ số đánh giá (`models/metrics.json`) và FastAPI REST API (`app.py`).
- `database/` — Kịch bản tạo CSDL (`HIS_AI_Database.sql`), sơ đồ ERD và bộ dữ liệu làm sạch.
- `tests/` — Bộ kiểm thử tự động End-to-End 16 Test Cases & Benchmark hiệu năng (`run_test_suite.py`, `test_results.json`).
- `docs/` — Đề cương, SRS, UML và các báo cáo giai đoạn 4 (`G4_1_TestCases_va_DanhGiaAI.md`, `G4_2_BaoCao_ToiUu_va_SuaLoi.md`, `G4_3_HuongDan_Deploy_va_KichBan_Demo.md`).
- `ai-experiments/` — Notebook thử nghiệm thuật toán AI giai đoạn G2.3.
- `ui-mockup/` — Bản giao diện tĩnh tham khảo mở trực tiếp không cần server.

---

## Hướng dẫn khởi chạy nhanh

1. Tạo CSDL `HIS_AI_DB` trên SQL Server bằng tệp `database/HIS_AI_Database.sql` và chỉnh chuỗi kết nối trong `web-his/appsettings.json` (mặc định: `DESKTOP-L6G453T\SQLEXPRESS`).
2. Chạy tệp **`web-his/Chay_MedAI_HIS.bat`** để khởi động đồng thời:
   - **FastAPI AI Service:** `http://127.0.0.1:8000/docs`
   - **MedAI HIS Web:** `http://localhost:5170`
3. Chạy kiểm thử tự động (khi cả 2 server đang mở):
   ```powershell
   python tests/run_test_suite.py
   ```

---

## Kết quả kiểm thử & đánh giá (G4.1 & G4.2)

- **Kiểm thử E2E Web + SQL + FastAPI AI:** **16 / 16 PASS (100%)**
- **Mô hình AI-02 (11 nhóm ICD-10):** Top-1 Accuracy **100%**, Top-3 Accuracy **100%**, Macro-F1 **1.0000**
- **Tối ưu độ trễ API AI (Unified Endpoint + LRU Cache):** **11.2 ms → 2.76 ms (giảm 75.4%)**, độ trễ End-to-End Web → SQL → FastAPI: **7.88 ms**
