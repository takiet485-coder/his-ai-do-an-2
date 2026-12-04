-- 1. Tạo cơ sở dữ liệu HIS_AI_DB
IF NOT EXISTS (SELECT name FROM sys.databases WHERE name = N'HIS_AI_DB')
BEGIN
    CREATE DATABASE HIS_AI_DB;
END
GO

USE HIS_AI_DB;
GO

-- 2. Nhóm Phân quyền & Người dùng
CREATE TABLE VaiTro (
    MaVaiTro INT IDENTITY(1,1) PRIMARY KEY,
    TenVaiTro NVARCHAR(50) NOT NULL UNIQUE
);

CREATE TABLE NguoiDung (
    MaNguoiDung INT IDENTITY(1,1) PRIMARY KEY,
    TenDangNhap NVARCHAR(50) NOT NULL UNIQUE,
    MatKhauBam NVARCHAR(255) NOT NULL,
    HoTen NVARCHAR(100) NOT NULL,
    MaVaiTro INT NOT NULL FOREIGN KEY REFERENCES VaiTro(MaVaiTro),
    DangHoatDong BIT NOT NULL DEFAULT 1
);

-- 3. Nhóm Bệnh nhân & Lâm sàng
CREATE TABLE BenhNhan (
    MaBenhNhan INT IDENTITY(1,1) PRIMARY KEY,
    CCCD_MaHoa NVARCHAR(255) NOT NULL,
    CCCD_Bam NVARCHAR(64) NOT NULL UNIQUE,
    HoTen NVARCHAR(100) NOT NULL,
    NgaySinh DATE NOT NULL,
    GioiTinh NVARCHAR(10),
    SoDienThoai NVARCHAR(20),
    DiaChi NVARCHAR(255)
);

CREATE TABLE DiUngBenhNhan (
    MaDiUng INT IDENTITY(1,1) PRIMARY KEY,
    MaBenhNhan INT NOT NULL FOREIGN KEY REFERENCES BenhNhan(MaBenhNhan),
    HoatChatDiUng NVARCHAR(100) NOT NULL,
    MucDo NVARCHAR(20),
    TrieuChungDiUng NVARCHAR(255)
);

CREATE TABLE DotKham (
    MaDotKham INT IDENTITY(1,1) PRIMARY KEY,
    MaBenhNhan INT NOT NULL FOREIGN KEY REFERENCES BenhNhan(MaBenhNhan),
    MaBacSi INT NOT NULL FOREIGN KEY REFERENCES NguoiDung(MaNguoiDung),
    LoaiHinh NVARCHAR(20) NOT NULL, -- NgoaiTru | NoiTru
    NgayVao DATETIME NOT NULL DEFAULT GETDATE(),
    NgayRa DATETIME NULL,
    TrangThai NVARCHAR(30) NOT NULL
);

CREATE TABLE GhiChuLamSang (
    MaGhiChu INT IDENTITY(1,1) PRIMARY KEY,
    MaDotKham INT NOT NULL FOREIGN KEY REFERENCES DotKham(MaDotKham),
    SinhHieuJson NVARCHAR(MAX),
    TrieuChung NVARCHAR(MAX),
    TienSuBenh NVARCHAR(MAX),
    DienTienBenh NVARCHAR(MAX),
    NgayTao DATETIME NOT NULL DEFAULT GETDATE()
);

-- 4. Nhóm Danh mục ICD-10 & Chẩn đoán
CREATE TABLE DanhMucICD10 (
    MaICD10 NVARCHAR(15) PRIMARY KEY,
    TenBenhTiengViet NVARCHAR(255) NOT NULL,
    NhomBenh NVARCHAR(150)
);

CREATE TABLE ChanDoan (
    MaChanDoan INT IDENTITY(1,1) PRIMARY KEY,
    MaDotKham INT NOT NULL FOREIGN KEY REFERENCES DotKham(MaDotKham),
    MaICD10 NVARCHAR(15) NOT NULL FOREIGN KEY REFERENCES DanhMucICD10(MaICD10),
    LaBenhChinh BIT NOT NULL DEFAULT 1
);

-- 5. Nhóm Cận lâm sàng, Dược & Viện phí
CREATE TABLE ChiDinhCLS (
    MaChiDinh INT IDENTITY(1,1) PRIMARY KEY,
    MaDotKham INT NOT NULL FOREIGN KEY REFERENCES DotKham(MaDotKham),
    TenXetNghiem NVARCHAR(150) NOT NULL,
    TrangThai NVARCHAR(30) NOT NULL,
    KetQuaMoPhong NVARCHAR(MAX),
    NguoiThucHien INT NULL FOREIGN KEY REFERENCES NguoiDung(MaNguoiDung)
);

CREATE TABLE DanhMucThuoc (
    MaThuoc INT IDENTITY(1,1) PRIMARY KEY,
    TenThuoc NVARCHAR(150) NOT NULL,
    HoatChat NVARCHAR(150) NOT NULL,
    DonViTinh NVARCHAR(30),
    DonGia DECIMAL(18,2)
);

CREATE TABLE TuongTacThuoc (
    MaTuongTac INT IDENTITY(1,1) PRIMARY KEY,
    HoatChatA NVARCHAR(150) NOT NULL,
    HoatChatB NVARCHAR(150) NOT NULL,
    MucDoNguyHiem NVARCHAR(20) NOT NULL, -- CAO | TRUNG_BINH | THAP
    MoTa NVARCHAR(500)
);

CREATE TABLE DonThuoc (
    MaDonThuoc INT IDENTITY(1,1) PRIMARY KEY,
    MaDotKham INT NOT NULL FOREIGN KEY REFERENCES DotKham(MaDotKham),
    MaBacSi INT NOT NULL FOREIGN KEY REFERENCES NguoiDung(MaNguoiDung),
    NgayKe DATETIME NOT NULL DEFAULT GETDATE(),
    TrangThaiCapPhat NVARCHAR(30)
);

CREATE TABLE ChiTietDonThuoc (
    MaChiTiet INT IDENTITY(1,1) PRIMARY KEY,
    MaDonThuoc INT NOT NULL FOREIGN KEY REFERENCES DonThuoc(MaDonThuoc),
    MaThuoc INT NOT NULL FOREIGN KEY REFERENCES DanhMucThuoc(MaThuoc),
    LieuDung NVARCHAR(100) NOT NULL,
    SoNgayDung INT NOT NULL
);

CREATE TABLE HoaDonVienPhi (
    MaHoaDon INT IDENTITY(1,1) PRIMARY KEY,
    MaDotKham INT NOT NULL FOREIGN KEY REFERENCES DotKham(MaDotKham),
    TongTien DECIMAL(18,2) NOT NULL,
    TrangThaiThanhToan NVARCHAR(30) NOT NULL,
    NgayTao DATETIME NOT NULL DEFAULT GETDATE()
);

-- 6. Nhóm HSBAĐT & Truy vết (AuditLog, AI_Logs)
CREATE TABLE HoSoBenhAn (
    MaHoSo INT IDENTITY(1,1) PRIMARY KEY,
    MaDotKham INT NOT NULL UNIQUE FOREIGN KEY REFERENCES DotKham(MaDotKham),
    NoiDungTomTat NVARCHAR(MAX),
    ChuKySoThuNghiem NVARCHAR(MAX),
    NguoiKy INT NULL FOREIGN KEY REFERENCES NguoiDung(MaNguoiDung),
    ThoiGianKy DATETIME NULL,
    DaKhoa BIT NOT NULL DEFAULT 0,
    PhienBan INT NOT NULL DEFAULT 1
);

CREATE TABLE NhatKyTruyCap (
    MaNhatKy BIGINT IDENTITY(1,1) PRIMARY KEY,
    MaNguoiDung INT NOT NULL FOREIGN KEY REFERENCES NguoiDung(MaNguoiDung),
    TenVaiTro NVARCHAR(50),
    HanhDong NVARCHAR(50) NOT NULL,
    TenBang NVARCHAR(100) NOT NULL,
    MaBanGhi NVARCHAR(50),
    DiaChiIP NVARCHAR(45),
    ThoiGian DATETIME NOT NULL DEFAULT GETDATE()
);

CREATE TABLE NhatKyAI (
    MaNhatKyAI BIGINT IDENTITY(1,1) PRIMARY KEY,
    MaDotKham INT NOT NULL FOREIGN KEY REFERENCES DotKham(MaDotKham),
    MaMoDunAI NVARCHAR(20) NOT NULL, -- AI-01 | AI-02 | AI-03 | AI-04
    DuLieuVaoAnDanhJson NVARCHAR(MAX) NOT NULL,
    KetQuaGoiYJson NVARCHAR(MAX) NOT NULL,
    QuyetDinhBacSi NVARCHAR(20) NULL, -- XacNhan | ChinhSua | TuChoi
    NguoiXacNhan INT NULL FOREIGN KEY REFERENCES NguoiDung(MaNguoiDung),
    ThoiGian DATETIME NOT NULL DEFAULT GETDATE()
);

-- 7. Thêm sẵn 8 vai trò chuẩn theo tài liệu SRS
INSERT INTO VaiTro (TenVaiTro) VALUES
(N'QuanTriVien'), (N'TiepDon'), (N'BacSi'), (N'DieuDuong'),
(N'KyThuatVienCLS'), (N'DuocSi'), (N'ThuNgan'), (N'LanhDao');
GO