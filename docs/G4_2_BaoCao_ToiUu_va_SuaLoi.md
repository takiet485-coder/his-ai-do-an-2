# G4.2 — Báo cáo Sửa lỗi Tích hợp & Tối ưu Tốc độ Web + API AI

- **Ngày đo đạc:** 12/12/2026 15:38:11

---

## 1. Các lỗi tích hợp & bảo mật đã phát hiện và khắc phục

1. **Khóa ngoại `FK_ChanDoan_DanhMucICD10` khi áp dụng gợi ý AI (mở rộng 11 → 25 mã ICD-10):**
   - *Nguyên nhân:* Dữ liệu seed ban đầu chỉ có 6 mã ICD-10 trong khi mô hình AI gợi ý trên danh mục rộng hơn (nay nâng cấp lên 25 nhóm bệnh phòng khám phổ biến).
   - *Khắc phục:* Bổ sung cơ chế tự đồng bộ đủ **25 mã chuẩn** vào `DanhMucICD10` trong `EnsureReferenceDataAsync()` tại `web-his/Program.cs`.
2. **Lệch vai trò tài khoản `admin` và `lt.mai` trong bảng `NguoiDung`:**
   - *Nguyên nhân:* Bảng `VaiTro` lưu tên không dấu (`QuanTriVien`, `TiepDon`) khiến truy vấn khớp chữ có dấu cũ gán nhầm sang `BacSi`.
   - *Khắc phục:* Tự động cập nhật chuẩn `MaVaiTro` cho tài khoản `admin` và `lt.mai`, đồng thời bổ sung API xác thực thật `POST /api/auth/login` kiểm tra mật khẩu băm SHA-256.
3. **Phân quyền RBAC tách biệt tuyệt đối 3 vai trò (Separation of Duties):**
   - *Nguyên nhân:* Phiên bản đầu cho phép vai trò Bác sĩ mở cả màn hình Tiếp đón & Nhật ký AI, chưa tách bạch trách nhiệm nghiệp vụ giữa 3 nhóm người dùng.
   - *Khắc phục:* Siết chặt đồng thời cả Frontend (khóa 🔒 Sidebar & nút thao tác) lẫn Backend (`RequireRoleAsync` trả về `HTTP 403 Forbidden` và tự ghi log `BI_CHAN_RBAC` vào bảng `NhatKyTruyCap`) cho cả 3 vai trò (**Lễ tân**, **Bác sĩ**, **Admin**) — đã kiểm chứng PASS ở `TC-17`, `TC-18`, `TC-19`.
4. **Chống lưu đệm (Browser Cache) tệp tĩnh & giữ nguyên kết quả Tóm tắt AI-01:**
   - *Nguyên nhân:* Trình duyệt Edge/Chrome lưu đệm `app.js` / `styles.css` khiến thay đổi RBAC & giao diện không hiện ngay; ngoài ra kết quả tóm tắt AI-01 bị ghi đè khi đồng bộ lại SQL.
   - *Khắc phục:* Bổ sung `Cache-Control: no-cache, no-store, must-revalidate` trong `UseStaticFiles()` kèm tham số cache-busting `?v=...` và lưu đệm kết quả tóm tắt AI-01 theo mã đợt khám (`liveSummaryByDk`).
5. **Khả năng chịu lỗi khi dịch vụ Python AI tạm ngưng & Cảnh báo ngoài phạm vi:**
   - *Khắc phục:* Cấu hình `HttpClient` timeout 4 giây kèm chế độ `Fallback-Offline`; đồng thời bổ sung ngưỡng **Độ tin cậy thấp (`< 22%`)** trong `ai-service/app.py` để cảnh báo rõ khi gặp ca bệnh ngoài 25 nhóm đã huấn luyện (kiểm chứng PASS ở `TC-22`).
6. **Rò rỉ định danh cá nhân (PII) khi gửi dữ liệu sang AI:**
   - *Khắc phục:* Xây dựng hàm `BuildAnonymizedEncounterPayloadAsync()` lọc sạch `HoTen`, `CCCD`, `SoDienThoai`, `DiaChi` trước khi gửi sang FastAPI, chỉ dùng `Pseudo-ID` (`PID-xxxx`), đồng thời bật lớp kiểm tra `PII Guard` tại FastAPI (đã kiểm chứng PASS ở `TC-06`).

---

## 2. Các tối ưu hiệu năng đã áp dụng & Kết quả Benchmark thực tế

1. **Gộp 3 yêu cầu mạng thành 1 Unified Endpoint (`/api/ai/analyze-encounter`):** Giảm từ 3 round-trip HTTP (AI-02 + AI-03 + AI-04) xuống còn 1 request duy nhất mỗi khi mở/cập nhật đợt khám.
2. **Bộ nhớ đệm LRU Cache (256 mục) cho suy luận TF-IDF/ML:** Khi triệu chứng đợt khám chưa thay đổi, FastAPI trả kết quả tức thì từ RAM.
3. **Nén phản hồi HTTP (`AddResponseCompression`) trong ASP.NET Core:** Giảm kích thước tải trang và JSON trả về từ `/api/bootstrap`.

### Bảng số liệu Benchmark (20 lượt đo liên tiếp)

| Kịch bản đo đạc | Trung bình (Avg) | Trung vị (P50) | Phân vị 95% (P95) |
| :--- | :---: | :---: | :---: |
| **Trước tối ưu:** 3 lời gọi API rời rạc (không Cache) | 9.99 ms | 9.82 ms | 13.72 ms |
| **Sau tối ưu:** 1 lời gọi gộp `analyze-encounter` + LRU Cache | **1.97 ms** | **1.93 ms** | **2.85 ms** |
| **Luồng End-to-End (Web → SQL → FastAPI → Web)** | 5.87 ms | 5.17 ms | 13.76 ms |
| **Tốc độ tải trang chủ Web (`GET /`)** | 1.96 ms | 1.8 ms | 3.18 ms |

- **Mức giảm độ trễ API AI sau tối ưu:** **Giảm 80.3%** (vượt xa mục tiêu phản hồi < 1000 ms cho trải nghiệm thời gian thực).
