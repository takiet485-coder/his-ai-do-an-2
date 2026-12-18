# G5.3 — Gói Nộp Hoàn Chỉnh & Cẩm Nang Bảo Vệ Đồ Án Cơ Sở 2

- **Đề tài:** Xây dựng phần mềm quản lý Hồ sơ Bệnh án Điện tử (HIS) tích hợp Trí tuệ nhân tạo hỗ trợ khám bệnh, chữa bệnh (**MedAI HIS**)
- **Sinh viên thực hiện:** Tạ Anh Kiệt — MSSV: `235022` — Khoa CNTT, Trường Đại học Nam Cần Thơ
- **Giảng viên hướng dẫn:** ThS. Võ Văn Phúc
- **Kho lưu trữ GitHub:** https://github.com/takiet485-coder/his-ai-do-an-2

---

## 1. Checklist Gói Nộp Hoàn Chỉnh (Đầy đủ 100% G1 → G5)

| STT | Hạng mục nộp | Tệp / Thư mục trong dự án | Trạng thái |
| :-: | :--- | :--- | :-: |
| 1 | **Báo cáo tổng kết Đồ án Cơ sở 2 (Word)** | `docs/BaoCao_DoAnCoSo2_MedAI_HIS_TaAnhKiet_235022.docx` | ✅ Đầy đủ 6 chương + 7 hình HD |
| 2 | **Slide thuyết trình bảo vệ (PowerPoint 16:9)** | `docs/Slide_BaoVe_DoAnCoSo2_MedAI_HIS_TaAnhKiet_235022.pptx` | ✅ 12 slide Dark Obsidian |
| 3 | **Báo cáo G4.1, G4.2, G4.3 (MD + PDF + Word)** | `docs/G4_1..G4_3.{md,pdf,docx}` | ✅ Đã cập nhật 22/22 & 25 bệnh |
| 4 | **Tài liệu G1–G2 (Đề cương, SRS, UML, ERD)** | `docs/DeCuongDoAn2.docx`, `SRS...docx`, `UML...docx`, `database/sơ đồ ERD.docx` | ✅ Đầy đủ |
| 5 | **Mã nguồn Web HIS (ASP.NET Core 9.0 + UI)** | `web-his/` + tệp khởi chạy 1-click `web-his/Chay_MedAI_HIS.bat` | ✅ Chạy ổn định |
| 6 | **Mã nguồn AI + Trọng số đã huấn luyện** | `ai-service/` (`train_model.py`, `app.py`, `models/icd10_model.joblib`, `metrics.json`) | ✅ 25 mã ICD-10 (1.25 MB) |
| 7 | **Cơ sở dữ liệu SQL Server & Dataset sạch** | `database/HIS_AI_Database.sql`, `database/Database_Dataset/` | ✅ 18 bảng chuẩn hóa |
| 8 | **Bộ kiểm thử tự động & Benchmark** | `tests/run_test_suite.py`, `tests/test_results.json` | ✅ 22 / 22 PASS (100%) |
| 9 | **Video Demo HD + 7 Ảnh chụp màn hình** | `demo/MedAI_HIS_Demo_G4_3.mp4`, `demo/screenshots/01..07.png` | ✅ HD 1440×900 |
| 10 | **Gói Deploy đa phương án** | `docker-compose.yml`, `render.yaml`, `deploy/Chay_Deploy_Release.bat` | ✅ Sẵn sàng |

---

## 2. Kịch bản Thuyết trình & Demo trước Hội đồng (8–10 phút)

1. **Phút 0:00 – 1:30 (Slide 1–3):** Giới thiệu đề tài, bối cảnh pháp lý mới (TT `13/2025/TT-BYT`, Luật BVDLCN `91/2025`, Luật AI `134/2025`) và sơ đồ kiến trúc 3 tầng (**Web ASP.NET Core 9.0 ↔ SQL Server 18 bảng ↔ FastAPI AI**).
2. **Phút 1:30 – 3:30 (Slide 4–9):** Trình bày nhanh các điểm nhấn: Phân quyền RBAC tách biệt 3 vai trò, giao diện Dark Mode + Monitor Điện tâm đồ ECG Lead II, mô hình AI-02 tự train **25 nhóm bệnh ICD-10** (Top-1 `98.67%`, Top-3 `100%`), an toàn thuốc AI-03, ký số SHA-256 và kiểm toán `NhatKyAI`.
3. **Phút 3:30 – 7:30 (Demo Trực tiếp trên `http://localhost:5170`):**
   - **B1 — Lễ tân (`lt.mai` / `123456`):** Cho thầy cô thấy mục Khám bệnh/Ký số/Nhật ký AI bị **khóa 🔒** → tạo nhanh 1 bệnh nhân mới kèm dị ứng `Amoxicillin`.
   - **B2 — Bác sĩ (`bs.kiet` / `123456`):** Cho thấy Tiếp đón & Nhật ký AI bị **khóa 🔒** → chỉ **Monitor ECG Lead II** đang chạy thực + 5 thẻ sinh hiệu chuyển động → nhập triệu chứng (thử `J18.9` hoặc *"ỉa chảy, đau bụng quặn"* → `A09`, rồi thử *"gãy xương đùi"* để hiện **Cảnh báo độ tin cậy thấp**) → áp dụng ICD-10 → sang Tab Kê đơn thử kê `Amoxicillin` bị **CHẶN DỊ ỨNG (SQL)** → sang **HSBAĐT** bấm AI-04 + AI-01 + **Ký số SHA-256**.
   - **B3 — Admin (`admin` / `123456`):** Mở **Nhật ký AI (`NhatKyAI`)** chứng minh mọi log ẩn danh `PID-xxxx` đã lưu bền vững vào SQL Server.
4. **Phút 7:30 – 8:30 (Slide 10–12):** Chốt số liệu kiểm thử **22/22 PASS**, giảm **80.3% độ trễ**, nêu trung thực hạn chế & hướng phát triển Đồ án Tốt nghiệp rồi mời hội đồng đặt câu hỏi.

---

## 3. 10 Câu hỏi Phản biện Hội đồng hay hỏi nhất & Cách Trả lời "Ăn điểm"

### Câu 1: *"AI của em tự huấn luyện hay chỉ gọi API ChatGPT/Gemini?"*
> **Trả lời:** Dạ em **tự huấn luyện 100%** bằng `scikit-learn` (`FeatureUnion(Word TF-IDF + Char_wb TF-IDF) + LogisticRegression`) trong file `ai-service/train_model.py`, đóng gói ra file trọng số thực `icd10_model.joblib` (1.25 MB). Chạy hoàn toàn **nội bộ (on-premise)** nên **không rò rỉ dữ liệu bệnh nhân ra đám mây**, không tốn phí API và suy luận chỉ mất **~0,9 ms**.

### Câu 2: *"Nếu bệnh nhân bị bệnh nằm ngoài 25 mã ICD-10 đã train thì AI xử lý thế nào?"*
> **Trả lời:** Em đã cài đặt **ngưỡng an toàn độ tin cậy thấp (`max_prob < 22%`)** trong `ai-service/app.py`. Khi gặp ca bệnh lạ (như *gãy xương đùi*, đã kiểm chứng ở `TC-22`), AI **không phóng đại % giả tạo** mà tự hiển thị cảnh báo màu vàng nhắc bác sĩ tự đánh giá & chọn mã thủ công. Khi muốn mở rộng thêm bệnh chỉ cần thêm mẫu vào tập train và sinh lại file `.joblib`, hoặc hướng Đồ án Tốt nghiệp sẽ dùng **PhoBERT / LLM cục bộ + RAG** trên toàn bộ bộ mã ICD-10 Bộ Y tế.

### Câu 3: *"Làm sao em bảo đảm dữ liệu cá nhân bệnh nhân (PII) không bị lộ sang AI?"*
> **Trả lời:** Em áp dụng **2 lớp bảo vệ độc lập**: (1) Phía Backend C# (`BuildAnonymizedEncounterPayloadAsync`) lọc bỏ hoàn toàn `HoTen`, `CCCD`, `SoDienThoai`, `DiaChi` và chỉ gắn mã giả danh `PID-xxxx`; (2) Phía FastAPI có lớp **`PII Guard`** chủ động từ chối bằng **`HTTP 400`** nếu phát hiện bất kỳ trường PII nào lọt vào (đã test tự động ở `TC-06`).

### Câu 4: *"Nếu nhân viên lễ tân hoặc Admin dùng công cụ (như Postman) gọi thẳng API kê đơn/ký số thì hệ thống có chặn được không?"*
> **Trả lời:** Dạ **chặn tuyệt đối** ạ! Em kiểm soát phân quyền **2 lớp**: ngoài việc khóa 🔒 trên giao diện, mỗi endpoint Backend đều đi qua hàm `RequireRoleAsync()` đối chiếu trực tiếp `MaNguoiDung` với bảng `NguoiDung`/`VaiTro` trong SQL Server. Nếu vượt quyền sẽ trả về **`HTTP 403 Forbidden`** và tự ghi vết `BI_CHAN_RBAC` vào bảng `NhatKyTruyCap` (đã kiểm chứng đủ cả 3 vai trò ở `TC-17`, `TC-18`, `TC-19`).

### Câu 5: *"Tại sao bác sĩ không được xem màn hình Tiếp đón và Nhật ký AI?"*
> **Trả lời:** Theo nguyên tắc **Phân tách nhiệm vụ (Separation of Duties)** trong quản trị bệnh viện: Lễ tân phụ trách hành chính đầu vào, Bác sĩ tập trung chuyên môn khám chữa bệnh, còn Quản trị viên kiểm toán độc lập bảng `NhatKyAI` (bác sĩ không tự xem/sửa log kiểm toán để bảo đảm tính khách quan). Tuy nhiên khi bác sĩ duyệt/từ chối AI ở màn Khám bệnh, hệ thống vẫn tự động ghi log vào `NhatKyAI`.

### Câu 6: *"Nếu dịch vụ Python FastAPI bị tắt đột ngột giữa chừng thì Web HIS có bị treo không?"*
> **Trả lời:** Dạ **không bị treo** ạ! `HttpClient` phía ASP.NET Core được cấu hình **Timeout 4 giây** kèm cơ chế **`Fallback-Offline`**. Nếu FastAPI tắt, giao diện vẫn mở bình thường, bác sĩ vẫn khám, kê đơn, chặn dị ứng SQL và ký số HSBAĐT xuống SQL Server không gián đoạn.

### Câu 7: *"Tại sao độ trễ API AI giảm tới 80.3% sau tối ưu?"*
> **Trả lời:** Nhờ 3 kỹ thuật đo đạc thực tế ở `G4.2`: (1) Gộp 3 lời gọi rời (`AI-02`, `AI-03`, `AI-04`) thành 1 **Unified Endpoint** `/api/ai/analyze-encounter`; (2) Bật **LRU Cache 256 mục** trong RAM FastAPI cho kết quả suy luận; (3) Bật **HTTP Response Compression** trong ASP.NET Core — giảm trung bình từ **9,99 ms xuống 1,97 ms**.

### Câu 8: *"Chữ ký số SHA-256 trong hệ thống có giá trị pháp lý như USB Token chưa?"*
> **Trả lời:** Dạ em trình bày trung thực đây là **chữ ký số thử nghiệm (SHA-256 hash + khóa bất biến `DaKhoa = 1`)** để minh họa đúng quy trình toàn vẹn hồ sơ và cấm chỉnh sửa sau ký trong phạm vi Đồ án Cơ sở 2. Khi triển khai thực tế tại bệnh viện, kiến trúc đã sẵn sàng để cắm thêm nhà cung cấp chứng thư số CA (VNPT-CA / Viettel-CA / HSM).

### Câu 9: *"Sóng Điện tâm đồ (ECG Lead II) trên giao diện lấy từ đâu?"*
> **Trả lời:** Trong phạm vi đồ án dùng dữ liệu giả lập, em xây dựng bộ tổng hợp sóng **P-QRS-T Lead II** theo toán học Gaussian trên **HTML5 Canvas 60fps**, nhưng **đồng bộ hoàn toàn với dữ liệu thật trong SQL Server**: nhịp quét thay đổi tức thì theo chỉ số `Mạch (BPM)` bác sĩ nhập, và tự động nhận diện chuyển sang dạng sóng **Rung nhĩ (AFib)** (mất sóng P, sóng f lăn tăn, khoảng R-R biến thiên) khi hồ sơ bệnh nhân có mã `I48` hoặc tiền sử rung nhĩ.

### Câu 10: *"Em sử dụng dữ liệu bệnh nhân thật hay giả lập?"*
> **Trả lời:** Dạ **100% dữ liệu giả lập và bộ dataset công khai đã làm sạch** nhằm tuân thủ nghiêm Luật Bảo vệ dữ liệu cá nhân `91/2025/QH15` về dữ liệu sức khỏe nhạy cảm, đúng cam kết trong Đề cương đã duyệt.
