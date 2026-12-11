# Prompt Nâng cấp Giao diện Luxury, Chuyển động Mượt mà & Trải nghiệm Tối giản — MedAI HIS

> **Mục tiêu:** Nâng cấp trực tiếp giao diện Web **MedAI HIS** (ASP.NET Core 9.0 + SQL Server `HIS_AI_DB` + FastAPI AI + RBAC 3 vai trò) trở nên sang trọng, tinh tế, có chuyển động sống động có chủ đích và dễ sử dụng, không gây rối mắt — giữ nguyên 100% logic kết nối SQL, AI và phân quyền hiện có.

---

## Prompt chuẩn

```text
Bạn là chuyên gia thiết kế UI/UX y tế cao cấp (phong cách Apple Health + Linear + Stripe) và lập trình Frontend chuyên nghiệp.
Hãy nâng cấp giao diện cho hệ thống Web "MedAI HIS — Hồ sơ Bệnh án Điện tử tích hợp Trợ lý AI" (thư mục web-his/wwwroot/) dựa trên toàn bộ chức năng thật đã xây dựng (SQL Server HIS_AI_DB, FastAPI AI 4 mô-đun AI-01..AI-04, phân quyền RBAC 3 vai trò: Bác sĩ, Nhân viên/Lễ tân, Quản trị viên).

YÊU CẦU THIẾT KẾ CỐT LÕI:

1. Giao diện sang trọng, hiện đại & thẩm mỹ cao:
   - Nền tổng thể dạng lụa ánh sáng (soft aurora sky-ice gradient) chuyển động cực nhẹ nhàng phía sau các thẻ kính mờ (frosted glassmorphism, bo góc lớn 18-22px, viền sáng specular tinh tế, đổ bóng đa tầng mềm).
   - Sidebar xanh navy nhung đậm (Midnight Sapphire) rộng rãi (258px, tuyệt đối không bị cắt chữ như "HSBAĐT & K..."), nút active xanh hoàng gia phát sáng dịu kèm hiệu ứng ánh sáng lướt (sheen).
   - 5 thẻ Sinh hiệu màu pastel thủy tinh (Nhiệt độ cam đào, Huyết áp xanh dương, Mạch xanh lá, SpO2 tím oải hương, Nhịp thở xanh ngọc) cho phép sửa trực tiếp ngay trong thẻ mà vẫn sang và gọn.
   - Khung Trợ lý AI Lâm sàng nổi độc lập bên phải với hào quang xanh ngọc dịu khi đang phân tích, thanh tiến độ Top-3 ICD-10 chuyển động mượt theo 3 sắc độ hài hòa.

2. Chuyển động thú vị, sống động nhưng tinh tế chuẩn y tế:
   - Chuyển màn hình và chuyển tab có hiệu ứng xuất hiện phân tầng mềm mại (staggered spring fade-up).
   - Hiệu ứng nhịp thở / nhịp tim sống động (live pulse) ở logo ECG, chấm trạng thái SQL Live, Trợ lý AI và thẻ Mạch.
   - Hiệu ứng ánh sáng lướt (sheen sweep) trên nút chính khi hover, nâng thẻ mượt khi di chuột, hiệu ứng shimmer khi FastAPI AI đang suy luận, hiệu ứng rung nhẹ (micro-shake) khi người dùng bấm vào mục bị khóa RBAC 🔒, và hiệu ứng đóng dấu xác nhận khi ký số SHA-256.
   - Tôn trọng prefers-reduced-motion cho người dùng cần giảm chuyển động.

3. Dễ sử dụng, trực quan, không bị rối mắt:
   - Giữ đúng 6 màn hình gọn gàng, khoảng thở rộng rãi, mỗi màn hình tối đa 2 nút hành động chính nổi bật.
   - Sắp xếp gọn các thanh nhập liệu (Kê đơn thuốc, Thêm CLS, Chọn ICD-10) để không bị cắt chữ placeholder trên màn hình laptop 1366x768 / 1440x900.
   - Phân tách rõ rệt giữa vùng dữ liệu bệnh án (trái) và khung Trợ lý AI Copilot (phải); hiển thị rõ vai trò RBAC và trạng thái khóa 🔒.
   - Giữ nguyên 100% các ID DOM, kết nối API SQL Server, FastAPI AI và cơ chế kiểm soát quyền RBAC hiện tại; không cần cài thêm thư viện ngoài.
```
