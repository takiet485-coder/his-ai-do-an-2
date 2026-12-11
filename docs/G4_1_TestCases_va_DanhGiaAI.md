# G4.1 — Bảng Kiểm thử Chức năng Web + SQL + AI & Chỉ số Đánh giá Mô hình AI

- **Thời gian thực hiện kiểm thử tự động:** 11/12/2026 21:05:19
- **Môi trường kiểm thử:** ASP.NET Core 9.0 (`http://localhost:5170`) + FastAPI AI (`http://127.0.0.1:8000`) + SQL Server (`DESKTOP-L6G453T\SQLEXPRESS / HIS_AI_DB`)
- **Tổng kết Test Case:** **19 / 19 PASS (100.0%)**

---

## 1. Bảng Kết quả Kiểm thử Chức năng (19 Test Cases)

| Mã TC | Phân hệ | Kịch bản kiểm thử | Kết quả mong đợi | Kết quả thực tế | Thời gian | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :---: | :---: |
| TC-01 | SQL & Hệ thống | Kiểm tra kết nối SQL Server HIS_AI_DB | Kết nối thành công, đủ >= 17 bảng | Kết nối HIS_AI_DB thành công (18 bảng) | 237.28 ms | **PASS** |
| TC-02 | AI Service (G3.2) | Kiểm tra trạng thái FastAPI & nạp file trọng số .joblib | Online = true, nạp icd10_model.joblib | FastAPI online, model 2.4.0-sklearn, file icd10_model.joblib (244.58 KB) | 78.59 ms | **PASS** |
| TC-03 | Xác thực (G3.1) | Đăng nhập đúng tài khoản SQL (bs.kiet / 123456) | HTTP 200, trả thông tin bác sĩ | Đăng nhập thành công: BS. Tạ Anh Kiệt (BacSi) | 97.23 ms | **PASS** |
| TC-04 | Xác thực (G3.1) | Từ chối đăng nhập sai mật khẩu | HTTP 401 Unauthorized | Chặn đăng nhập sai mật khẩu (HTTP 401) | 3.9 ms | **PASS** |
| TC-05 | Web API (G3.1) | Tải dữ liệu tổng hợp /api/bootstrap từ SQL Server | Trả đủ BenhNhan, DotKham, 11 ICD-10 | Tải 6 BN, 6 ĐK, 11 ICD-10 (SQL 37 ms) | 57.75 ms | **PASS** |
| TC-06 | Bảo mật PII | Chặn payload chứa PII (Họ tên, CCCD) gửi sang AI | HTTP 400 từ PII Guard | PII Guard từ chối đúng yêu cầu chứa PII (HTTP 400) | 3.76 ms | **PASS** |
| TC-07 | AI-02 (ICD-10) | Dự đoán ca Viêm phổi (sốt cao, đờm vàng, mờ đáy phổi) | Top-1 = J18.9 | Top-1: J18.9 (67.3%) | 8.79 ms | **PASS** |
| TC-08 | AI-02 (ICD-10) | Dự đoán ca Tăng huyết áp (đau đầu chẩm, HA 165/95) | Top-1 = I10 | Top-1: I10 (70.6%) | 6.47 ms | **PASS** |
| TC-09 | AI-02 (ICD-10) | Dự đoán ca Đái tháo đường Type 2 (đường huyết 9.8, HbA1c 8.2%) | Top-1 = E11 | Top-1: E11 (72.7%) | 4.8 ms | **PASS** |
| TC-10 | AI-02 (ICD-10) | Dự đoán ca Sốt xuất huyết Dengue (chấm xuất huyết, TC giảm) | Top-1 = A97 | Top-1: A97 (72.3%) | 4.42 ms | **PASS** |
| TC-11 | AI-03 (Thuốc) | Phát hiện đồng thời Dị ứng + Tương tác + Trùng hoạt chất | Đủ 3 loại cảnh báo | Phát hiện đủ 3 nhóm cảnh báo (4 cảnh báo, mức cao nhất: CAO) | 3.11 ms | **PASS** |
| TC-12 | AI-04 (Đầy đủ) | Cảnh báo hồ sơ thiếu mã chẩn đoán ICD-10 | san_sang_ky_so = false | Điểm đầy đủ 75%, phát hiện thiếu: Chưa chốt mã chẩn đoán ICD-10 | 2.52 ms | **PASS** |
| TC-13 | AI-01 (Tóm tắt) | Tích hợp Web → FastAPI AI-01 tóm tắt bệnh án & ghi SQL | Tóm tắt khớp chỉ số gốc & lưu NhatKyAI | Tạo tóm tắt AI-01 (45 ms) — Khớp 3/3 chỉ số gốc (100% bám sát hồ sơ) | 91.17 ms | **PASS** |
| TC-14 | Tích hợp (G3.3) | Tích hợp Web → FastAPI /api/ai/analyze/1 (gộp 3 mô-đun) | Source = FastAPI-ML, đủ Top-3 ICD-10 | Tích hợp Web→FastAPI thành công (6 ms), Top-1=J18.9 | 11.5 ms | **PASS** |
| TC-15 | An toàn thuốc SQL | Chặn kê Amoxicillin cho BN dị ứng Amoxicillin | HTTP 400 blocked=true + lưu NhatKyAI | Chặn kê Amoxicillin cho BN dị ứng (HTTP 400) & tự ghi log NhatKyAI | 46.41 ms | **PASS** |
| TC-16 | Kiểm toán AI | Xác minh dữ liệu lưu thật vào bảng NhatKyAI trên SQL Server | Có >= 3 bản ghi lưu vết | Admin truy xuất thành công 22 bản ghi thật từ bảng NhatKyAI | 14.62 ms | **PASS** |
| TC-17 | Phân quyền RBAC | Chặn vai trò Nhân viên/Lễ tân chẩn đoán & ký số HSBAĐT | HTTP 403 Forbidden + log NhatKyTruyCap | Chặn Nhân viên/Lễ tân chẩn đoán & ký số (HTTP 403) + ghi vết NhatKyTruyCap | 22.88 ms | **PASS** |
| TC-18 | Phân quyền RBAC | Chặn vai trò Admin khám lâm sàng & kê đơn thuốc | HTTP 403 Forbidden + log NhatKyTruyCap | Chặn Admin khám lâm sàng & kê đơn thuốc (HTTP 403) + ghi vết NhatKyTruyCap | 12.21 ms | **PASS** |
| TC-19 | Phân quyền RBAC | Chặn vai trò Bác sĩ tiếp đón bệnh nhân & xem Nhật ký AI | HTTP 403 Forbidden + log NhatKyTruyCap | Chặn Bác sĩ tiếp đón bệnh nhân & xem Nhật ký AI (HTTP 403) + ghi vết NhatKyTruyCap | 20.17 ms | **PASS** |

---

## 2. Chỉ số Đánh giá Chất lượng Mô hình AI-02 (Gợi ý mã ICD-10)

- **Kiến trúc mô hình:** `FeatureUnion(Word TF-IDF 1-2 gram + Char_wb TF-IDF 3-5 gram) + LogisticRegression`
- **Tệp trọng số đã đóng gói:** `ai-service/models/icd10_model.joblib` (244.58 KB)
- **Tập dữ liệu đánh giá:** 132 mẫu lâm sàng tiếng Việt (99 Train / 33 Test độc lập, 11 lớp bệnh ICD-10)
- **Tối ưu siêu tham số (5-Fold Stratified CV):** `C = 1.0` (CV Macro-F1: **1.0000**)

| Chỉ số đánh giá (Tập Test độc lập) | Giá trị đạt được |
| :--- | :---: |
| **Top-1 Accuracy** | **100.00%** |
| **Top-3 Accuracy** | **100.00%** |
| **Macro-F1 Score** | **1.0000** |
| **Weighted-F1 Score** | **1.0000** |
| **Độ trễ suy luận trung bình (Inference)** | **1.193 ms** |

### F1-Score theo từng nhóm mã ICD-10

| Mã ICD-10 | F1-Score |
| :--- | :---: |
| `J18.9` | 1.00 |
| `J20.9` | 1.00 |
| `J06.9` | 1.00 |
| `I10` | 1.00 |
| `I48` | 1.00 |
| `E11` | 1.00 |
| `K21.9` | 1.00 |
| `K29.7` | 1.00 |
| `N39.0` | 1.00 |
| `M54.5` | 1.00 |
| `A97` | 1.00 |
