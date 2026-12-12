# G4.1 — Bảng Kiểm thử Chức năng Web + SQL + AI & Chỉ số Đánh giá Mô hình AI

- **Thời gian thực hiện kiểm thử tự động:** 12/12/2026 15:38:11
- **Môi trường kiểm thử:** ASP.NET Core 9.0 (`http://localhost:5170`) + FastAPI AI (`http://127.0.0.1:8000`) + SQL Server (`DESKTOP-L6G453T\SQLEXPRESS / HIS_AI_DB`)
- **Tổng kết Test Case:** **22 / 22 PASS (100.0%)**

---

## 1. Bảng Kết quả Kiểm thử Chức năng (22 Test Cases)

| Mã TC | Phân hệ | Kịch bản kiểm thử | Kết quả mong đợi | Kết quả thực tế | Thời gian | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :---: | :---: |
| TC-01 | SQL & Hệ thống | Kiểm tra kết nối SQL Server HIS_AI_DB | Kết nối thành công, đủ >= 17 bảng | Kết nối HIS_AI_DB thành công (18 bảng) | 31.66 ms | **PASS** |
| TC-02 | AI Service (G3.2) | Kiểm tra trạng thái FastAPI & nạp file trọng số .joblib | Online = true, nạp icd10_model.joblib | FastAPI online, model 2.5.0-sklearn-25icd, file icd10_model.joblib (1275.96 KB) | 7.44 ms | **PASS** |
| TC-03 | Xác thực (G3.1) | Đăng nhập đúng tài khoản SQL (bs.kiet / 123456) | HTTP 200, trả thông tin bác sĩ | Đăng nhập thành công: BS. Tạ Anh Kiệt (BacSi) | 14.47 ms | **PASS** |
| TC-04 | Xác thực (G3.1) | Từ chối đăng nhập sai mật khẩu | HTTP 401 Unauthorized | Chặn đăng nhập sai mật khẩu (HTTP 401) | 1.59 ms | **PASS** |
| TC-05 | Web API (G3.1) | Tải dữ liệu tổng hợp /api/bootstrap từ SQL Server | Trả đủ BenhNhan, DotKham, 25 ICD-10 | Tải 7 BN, 7 ĐK, 25 ICD-10 (SQL 15 ms) | 18.82 ms | **PASS** |
| TC-06 | Bảo mật PII | Chặn payload chứa PII (Họ tên, CCCD) gửi sang AI | HTTP 400 từ PII Guard | PII Guard từ chối đúng yêu cầu chứa PII (HTTP 400) | 3.52 ms | **PASS** |
| TC-07 | AI-02 (ICD-10) | Dự đoán ca Viêm phổi (sốt cao, đờm vàng, mờ đáy phổi) | Top-1 = J18.9 | Top-1: J18.9 (91.2%) | 9.29 ms | **PASS** |
| TC-08 | AI-02 (ICD-10) | Dự đoán ca Tăng huyết áp (đau đầu chẩm, HA 165/95) | Top-1 = I10 | Top-1: I10 (87.4%) | 4.31 ms | **PASS** |
| TC-09 | AI-02 (ICD-10) | Dự đoán ca Đái tháo đường Type 2 (đường huyết 9.8, HbA1c 8.2%) | Top-1 = E11 | Top-1: E11 (94.0%) | 4.75 ms | **PASS** |
| TC-10 | AI-02 (ICD-10) | Dự đoán ca Sốt xuất huyết Dengue (chấm xuất huyết, TC giảm) | Top-1 = A97 | Top-1: A97 (95.2%) | 5.58 ms | **PASS** |
| TC-11 | AI-03 (Thuốc) | Phát hiện đồng thời Dị ứng + Tương tác + Trùng hoạt chất | Đủ 3 loại cảnh báo | Phát hiện đủ 3 nhóm cảnh báo (4 cảnh báo, mức cao nhất: CAO) | 2.7 ms | **PASS** |
| TC-12 | AI-04 (Đầy đủ) | Cảnh báo hồ sơ thiếu mã chẩn đoán ICD-10 | san_sang_ky_so = false | Điểm đầy đủ 75%, phát hiện thiếu: Chưa chốt mã chẩn đoán ICD-10 | 3.02 ms | **PASS** |
| TC-13 | AI-01 (Tóm tắt) | Tích hợp Web → FastAPI AI-01 tóm tắt bệnh án & ghi SQL | Tóm tắt khớp chỉ số gốc & lưu NhatKyAI | Tạo tóm tắt AI-01 (12 ms) — Khớp 3/3 chỉ số gốc (100% bám sát hồ sơ) | 17.64 ms | **PASS** |
| TC-14 | Tích hợp (G3.3) | Tích hợp Web → FastAPI /api/ai/analyze/1 (gộp 3 mô-đun) | Source = FastAPI-ML, đủ Top-3 ICD-10 | Tích hợp Web→FastAPI thành công (4 ms), Top-1=J18.9 | 6.64 ms | **PASS** |
| TC-15 | An toàn thuốc SQL | Chặn kê thuốc trùng hoạt chất dị ứng của bệnh nhân | HTTP 400 blocked=true + lưu NhatKyAI | Chặn kê Aspirin trên #DK-2 cho BN dị ứng (HTTP 400) & tự ghi log NhatKyAI | 38.53 ms | **PASS** |
| TC-16 | Kiểm toán AI | Xác minh dữ liệu lưu thật vào bảng NhatKyAI trên SQL Server | Có >= 3 bản ghi lưu vết | Admin truy xuất thành công 30 bản ghi thật từ bảng NhatKyAI | 7.21 ms | **PASS** |
| TC-17 | Phân quyền RBAC | Chặn vai trò Nhân viên/Lễ tân chẩn đoán & ký số HSBAĐT | HTTP 403 Forbidden + log NhatKyTruyCap | Chặn Nhân viên/Lễ tân chẩn đoán & ký số (HTTP 403) + ghi vết NhatKyTruyCap | 9.0 ms | **PASS** |
| TC-18 | Phân quyền RBAC | Chặn vai trò Admin khám lâm sàng & kê đơn thuốc | HTTP 403 Forbidden + log NhatKyTruyCap | Chặn Admin khám lâm sàng & kê đơn thuốc (HTTP 403) + ghi vết NhatKyTruyCap | 5.46 ms | **PASS** |
| TC-19 | Phân quyền RBAC | Chặn vai trò Bác sĩ tiếp đón bệnh nhân & xem Nhật ký AI | HTTP 403 Forbidden + log NhatKyTruyCap | Chặn Bác sĩ tiếp đón bệnh nhân & xem Nhật ký AI (HTTP 403) + ghi vết NhatKyTruyCap | 5.5 ms | **PASS** |
| TC-20 | AI-02 Mở rộng (25 bệnh) | Dự đoán ca Tiêu chảy cấp (ngôn ngữ đời thường: ỉa chảy, đau quặn bụng) | Top-1 = A09 | Top-1: A09 — Tiêu chảy và viêm dạ dày - ruột nghi do nhiễm trùng (93.6%) | 5.35 ms | **PASS** |
| TC-21 | AI-02 Mở rộng (25 bệnh) | Dự đoán ca Bệnh Gút cấp (sưng đỏ ngón chân cái, acid uric tăng) | Top-1 = M10 | Top-1: M10 — Bệnh Gút (Gout) (97.0%) | 5.04 ms | **PASS** |
| TC-22 | AI-02 An toàn phạm vi | Cảnh báo độ tin cậy thấp khi gặp ca bệnh ngoài 25 nhóm đã huấn luyện | do_tin_cay_thap = true + cảnh báo phạm vi | Kích hoạt đúng cảnh báo độ tin cậy thấp cho ca bệnh ngoài 25 nhóm đã huấn luyện | 5.09 ms | **PASS** |

---

## 2. Chỉ số Đánh giá Chất lượng Mô hình AI-02 (Gợi ý mã ICD-10)

- **Kiến trúc mô hình:** `FeatureUnion(Word TF-IDF 1-2 gram + Char_wb TF-IDF 3-5 gram) + LogisticRegression`
- **Tệp trọng số đã đóng gói:** `ai-service/models/icd10_model.joblib` (1275.96 KB)
- **Tập dữ liệu đánh giá:** 300 mẫu lâm sàng tiếng Việt (225 Train / 75 Test độc lập, 25 lớp bệnh ICD-10)
- **Tối ưu siêu tham số (5-Fold Stratified CV):** `C = 6.0` (CV Macro-F1: **0.9712**)

| Chỉ số đánh giá (Tập Test độc lập) | Giá trị đạt được |
| :--- | :---: |
| **Top-1 Accuracy** | **98.67%** |
| **Top-3 Accuracy** | **100.00%** |
| **Macro-F1 Score** | **0.9863** |
| **Weighted-F1 Score** | **0.9863** |
| **Độ trễ suy luận trung bình (Inference)** | **0.897 ms** |

### F1-Score theo từng nhóm mã ICD-10

| Mã ICD-10 | F1-Score |
| :--- | :---: |
| `J18.9` | 1.00 |
| `J20.9` | 1.00 |
| `J06.9` | 1.00 |
| `I10` | 0.86 |
| `I48` | 1.00 |
| `E11` | 1.00 |
| `K21.9` | 1.00 |
| `K29.7` | 1.00 |
| `N39.0` | 1.00 |
| `M54.5` | 1.00 |
| `A97` | 1.00 |
| `A09` | 1.00 |
| `J02.9` | 1.00 |
| `J01.9` | 1.00 |
| `J11` | 1.00 |
| `J45` | 1.00 |
| `I20.9` | 1.00 |
| `E78.5` | 1.00 |
| `M10` | 1.00 |
| `N20.0` | 1.00 |
| `R51` | 0.80 |
| `L23.9` | 1.00 |
| `H10.9` | 1.00 |
| `D64.9` | 1.00 |
| `K35.8` | 1.00 |
