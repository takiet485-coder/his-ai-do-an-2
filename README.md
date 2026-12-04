# Phần mềm Quản lý Hồ sơ Bệnh án Điện tử (HIS) tích hợp AI

- **Sinh viên thực hiện:** Tạ Anh Kiệt — MSSV: 235022
- **Giảng viên hướng dẫn:** ThS. Võ Văn Phúc
- **Công nghệ:** ASP.NET Core, SQL Server (17 bảng), Python FastAPI, chuẩn liên thông HL7 FHIR R4.

## Cấu trúc thư mục
- `docs/`: Đề cương, đặc tả yêu cầu phần mềm (SRS - G1.2) và sơ đồ UML/Kiến trúc (G1.3).
- `database/`: Script tạo CSDL SQL Server (`HIS_AI_Database.sql`), sơ đồ ERD và bộ dữ liệu Synthea EHR đã làm sạch (`G2.1`).
- `ui-mockup/`: Giao diện UI Mockup tĩnh 6 màn hình kèm Khung Trợ lý AI (`G2.2`).
- `ai-experiments/`: Notebook thử nghiệm 4 mô-đun AI (`AI-01` đến `AI-04`) và tệp mô phỏng `NhatKyAI` (`G2.3`).

## Cách kiểm tra nhanh sản phẩm Giai đoạn 1–2
1. **Giao diện Mockup:** Tải thư mục `ui-mockup` về máy và mở trực tiếp `index.html` bằng Chrome/Edge.
2. **Thử nghiệm AI:** Mở trực tiếp `ai-experiments/G2_3_HIS_AI_ThuNghiem.ipynb` trên GitHub hoặc Google Colab.
3. **Cơ sở dữ liệu:** Mở `database/HIS_AI_Database.sql` trong SQL Server Management Studio (SSMS) và nhấn `F5` để tạo 17 bảng.
