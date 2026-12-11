# G4.2 — Báo cáo Sửa lỗi Tích hợp & Tối ưu Tốc độ Web + API AI

- **Ngày đo đạc:** 11/12/2026 20:18:35

---

## 1. Các lỗi tích hợp đã phát hiện và khắc phục

1. **Khóa ngoại `FK_ChanDoan_DanhMucICD10` khi áp dụng gợi ý AI:**
   - *Nguyên nhân:* Dữ liệu seed ban đầu chỉ có 6 mã ICD-10 trong khi mô hình AI gợi ý trên 11 mã bệnh phổ biến (thiếu `J20.9`, `K21.9`, `N39.0`, `M54.5`, `A97`).
   - *Khắc phục:* Bổ sung cơ chế tự đồng bộ đủ 11 mã chuẩn vào `DanhMucICD10` trong `EnsureReferenceDataAsync()` tại `web-his/Program.cs`.
2. **Lệch vai trò tài khoản `admin` và `lt.mai` trong bảng `NguoiDung`:**
   - *Nguyên nhân:* Bảng `VaiTro` lưu tên không dấu (`QuanTriVien`, `TiepDon`) khiến truy vấn khớp chữ có dấu cũ gán nhầm sang `BacSi`.
   - *Khắc phục:* Tự động cập nhật chuẩn `MaVaiTro` cho tài khoản `admin` và `lt.mai`, đồng thời bổ sung API xác thực thật `POST /api/auth/login` kiểm tra mật khẩu băm SHA-256.
3. **Khả năng chịu lỗi khi dịch vụ Python AI tạm ngưng (Timeout / Fallback):**
   - *Khắc phục:* Cấu hình `HttpClient` timeout 4 giây trong `web-his/Program.cs` kèm cơ chế `Fallback-Offline` an toàn, đảm bảo bác sĩ vẫn khám bệnh và lưu hồ sơ xuống SQL Server bình thường ngay cả khi FastAPI chưa bật.
4. **Rò rỉ định danh cá nhân (PII) khi gửi dữ liệu sang AI:**
   - *Khắc phục:* Xây dựng hàm `BuildAnonymizedEncounterPayloadAsync()` lọc sạch `HoTen`, `CCCD`, `SoDienThoai`, `DiaChi` trước khi gửi sang FastAPI, chỉ dùng `Pseudo-ID` (`PID-xxxx`), đồng thời bật lớp kiểm tra `PII Guard` tại FastAPI (đã kiểm chứng PASS ở `TC-06`).

---

## 2. Các tối ưu hiệu năng đã áp dụng & Kết quả Benchmark thực tế

1. **Gộp 3 yêu cầu mạng thành 1 Unified Endpoint (`/api/ai/analyze-encounter`):** Giảm từ 3 round-trip HTTP (AI-02 + AI-03 + AI-04) xuống còn 1 request duy nhất mỗi khi mở/cập nhật đợt khám.
2. **Bộ nhớ đệm LRU Cache (256 mục) cho suy luận TF-IDF/ML:** Khi triệu chứng đợt khám chưa thay đổi, FastAPI trả kết quả tức thì từ RAM.
3. **Nén phản hồi HTTP (`AddResponseCompression`) trong ASP.NET Core:** Giảm kích thước tải trang và JSON trả về từ `/api/bootstrap`.

### Bảng số liệu Benchmark (20 lượt đo liên tiếp)

| Kịch bản đo đạc | Trung bình (Avg) | Trung vị (P50) | Phân vị 95% (P95) |
| :--- | :---: | :---: | :---: |
| **Trước tối ưu:** 3 lời gọi API rời rạc (không Cache) | 8.07 ms | 8.03 ms | 9.39 ms |
| **Sau tối ưu:** 1 lời gọi gộp `analyze-encounter` + LRU Cache | **2.12 ms** | **2.08 ms** | **2.59 ms** |
| **Luồng End-to-End (Web → SQL → FastAPI → Web)** | 6.04 ms | 5.85 ms | 10.06 ms |
| **Tốc độ tải trang chủ Web (`GET /`)** | 2.52 ms | 1.84 ms | 12.42 ms |

- **Mức giảm độ trễ API AI sau tối ưu:** **Giảm 73.7%** (vượt xa mục tiêu phản hồi < 1000 ms cho trải nghiệm thời gian thực).
