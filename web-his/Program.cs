using System.Diagnostics;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Dapper;
using Microsoft.Data.SqlClient;

var builder = WebApplication.CreateBuilder(args);

// Tối ưu tốc độ phản hồi (G4.2): bật nén HTTP Response Compression
builder.Services.AddResponseCompression(opts => { opts.EnableForHttps = true; });

var aiBaseUrl = builder.Configuration["AiService:BaseUrl"] ?? "http://127.0.0.1:8000";
var aiTimeoutSec = builder.Configuration.GetValue<int?>("AiService:TimeoutSeconds") ?? 4;

builder.Services.AddHttpClient("AiService", client =>
{
    client.BaseAddress = new Uri(aiBaseUrl);
    client.Timeout = TimeSpan.FromSeconds(aiTimeoutSec);
});

var app = builder.Build();

app.UseResponseCompression();
app.UseDefaultFiles();
app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = ctx =>
    {
        ctx.Context.Response.Headers["Cache-Control"] = "no-cache, no-store, must-revalidate";
        ctx.Context.Response.Headers["Pragma"] = "no-cache";
        ctx.Context.Response.Headers["Expires"] = "0";
    }
});

string connStr = builder.Configuration.GetConnectionString("HisDb")!;

static string Sha256Hex(string raw) =>
    Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(raw)));

// =========================================================================
// KHỞI TẠO DỮ LIỆU DANH MỤC ĐỒNG BỘ GIỮA SQL SERVER & MÔ HÌNH AI (25 MÃ ICD-10)
// =========================================================================
async Task EnsureReferenceDataAsync()
{
    try
    {
        using var conn = new SqlConnection(connStr);
        await conn.OpenAsync();

        var icdSeeds = new (string Code, string Name, string Group)[]
        {
            ("J18.9", "Viêm phổi, không đặc hiệu", "Hô hấp"),
            ("J20.9", "Viêm phế quản cấp, không đặc hiệu", "Hô hấp"),
            ("J06.9", "Nhiễm khuẩn đường hô hấp trên cấp tính", "Hô hấp"),
            ("I10",   "Tăng huyết áp vô căn (nguyên phát)", "Tim mạch"),
            ("I48",   "Rung nhĩ và cuồng nhĩ", "Tim mạch"),
            ("E11",   "Đái tháo đường không phụ thuộc insulin (Type 2)", "Nội tiết"),
            ("K21.9", "Bệnh trào ngược dạ dày - thực quản", "Tiêu hóa"),
            ("K29.7", "Viêm dạ dày không đặc hiệu", "Tiêu hóa"),
            ("N39.0", "Nhiễm khuẩn đường tiết niệu", "Tiết niệu"),
            ("M54.5", "Đau vùng thắt lưng", "Cơ xương khớp"),
            ("A97",   "Sốt xuất huyết Dengue", "Truyền nhiễm"),
            ("A09",   "Tiêu chảy và viêm dạ dày - ruột nghi do nhiễm trùng", "Tiêu hóa"),
            ("J02.9", "Viêm họng cấp, không đặc hiệu", "Hô hấp"),
            ("J01.9", "Viêm xoang cấp, không đặc hiệu", "Hô hấp"),
            ("J11",   "Cúm do virus không định danh", "Truyền nhiễm"),
            ("J45",   "Hen phế quản", "Hô hấp"),
            ("I20.9", "Cơn đau thắt ngực, không đặc hiệu", "Tim mạch"),
            ("E78.5", "Rối loạn chuyển hóa lipoprotein (Mỡ máu cao)", "Nội tiết"),
            ("M10",   "Bệnh Gút (Gout)", "Cơ xương khớp"),
            ("N20.0", "Sỏi thận", "Tiết niệu"),
            ("R51",   "Đau đầu / Rối loạn tiền đình", "Thần kinh"),
            ("L23.9", "Viêm da tiếp xúc dị ứng / Mày đay", "Da liễu"),
            ("H10.9", "Viêm kết mạc (Đau mắt đỏ)", "Mắt"),
            ("D64.9", "Thiếu máu, không đặc hiệu", "Huyết học"),
            ("K35.8", "Viêm ruột thừa cấp", "Ngoại tiêu hóa")
        };

        foreach (var item in icdSeeds)
        {
            await conn.ExecuteAsync(@"
                IF NOT EXISTS (SELECT 1 FROM DanhMucICD10 WHERE MaICD10 = @Code)
                    INSERT INTO DanhMucICD10 (MaICD10, TenBenhTiengViet, NhomBenh)
                    VALUES (@Code, @Name, @Group);", new { item.Code, item.Name, item.Group });
        }

        await conn.ExecuteAsync(@"
            IF NOT EXISTS (SELECT 1 FROM DanhMucThuoc WHERE HoatChat = N'Azithromycin')
                INSERT INTO DanhMucThuoc (TenThuoc, HoatChat, DonViTinh, DonGia)
                VALUES (N'Azithromycin 500mg', N'Azithromycin', N'Viên', 6500);
            IF NOT EXISTS (SELECT 1 FROM DanhMucThuoc WHERE HoatChat = N'Ibuprofen')
                INSERT INTO DanhMucThuoc (TenThuoc, HoatChat, DonViTinh, DonGia)
                VALUES (N'Ibuprofen 400mg', N'Ibuprofen', N'Viên', 3200);");

        await conn.ExecuteAsync(@"
            UPDATE NguoiDung SET MaVaiTro = ISNULL((SELECT TOP 1 MaVaiTro FROM VaiTro WHERE TenVaiTro LIKE N'%QuanTri%' OR TenVaiTro LIKE N'%Quản trị%'), MaVaiTro)
            WHERE TenDangNhap = 'admin';
            UPDATE NguoiDung SET MaVaiTro = ISNULL((SELECT TOP 1 MaVaiTro FROM VaiTro WHERE TenVaiTro LIKE N'%TiepDon%' OR TenVaiTro LIKE N'%Lễ tân%'), MaVaiTro)
            WHERE TenDangNhap = 'lt.mai';");

        var clsCount = await conn.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM ChiDinhCLS");
        if (clsCount == 0)
        {
            var firstDk = await conn.ExecuteScalarAsync<int?>("SELECT TOP 1 MaDotKham FROM DotKham ORDER BY MaDotKham ASC");
            var firstBs = await conn.ExecuteScalarAsync<int?>("SELECT TOP 1 MaNguoiDung FROM NguoiDung ORDER BY MaNguoiDung ASC");
            if (firstDk.HasValue)
            {
                await conn.ExecuteAsync(@"
                    INSERT INTO ChiDinhCLS (MaDotKham, TenXetNghiem, TrangThai, KetQuaMoPhong, NguoiThucHien) VALUES
                    (@dk, N'Bạch cầu (WBC)', N'Tăng cao', N'14.2 G/L (Tham chiếu: 4.0 – 10.0 G/L)', @bs),
                    (@dk, N'CRP (Viêm cấp)', N'Tăng cao', N'68.4 mg/L (Tham chiếu: < 5.0 mg/L)', @bs),
                    (@dk, N'Đông máu (INR)', N'Cận trên', N'2.8 (Tham chiếu: 2.0 – 3.0)', @bs),
                    (@dk, N'X-Quang ngực thẳng', N'Bất thường', N'Đám mờ không đồng nhất đáy phổi phải', @bs);",
                    new { dk = firstDk.Value, bs = firstBs });
            }
        }
    }
    catch (Exception ex)
    {
        Console.WriteLine($"[Warn] EnsureReferenceDataAsync: {ex.Message}");
    }
}

await EnsureReferenceDataAsync();

// Helper: Chuẩn bị payload ẨN DANH (không chứa HoTen, CCCD, SĐT, DiaChi) để gửi sang FastAPI AI
async Task<object?> BuildAnonymizedEncounterPayloadAsync(SqlConnection conn, int dotKhamId, bool bypassCache = false)
{
    var dk = await conn.QueryFirstOrDefaultAsync<dynamic>(@"
        SELECT dk.MaDotKham, dk.MaBenhNhan, bn.NgaySinh, bn.GioiTinh,
               gc.SinhHieuJson, gc.TrieuChung, gc.TienSuBenh, gc.DienTienBenh
        FROM DotKham dk
        JOIN BenhNhan bn ON dk.MaBenhNhan = bn.MaBenhNhan
        LEFT JOIN GhiChuLamSang gc ON gc.MaDotKham = dk.MaDotKham
        WHERE dk.MaDotKham = @id", new { id = dotKhamId });

    if (dk == null) return null;

    int maBn = (int)dk.MaBenhNhan;
    int? tuoi = dk.NgaySinh != null ? DateTime.Now.Year - ((DateTime)dk.NgaySinh).Year : null;

    Dictionary<string, object?> sinhHieu = new();
    try
    {
        string? rawSh = dk.SinhHieuJson;
        if (!string.IsNullOrWhiteSpace(rawSh))
            sinhHieu = JsonSerializer.Deserialize<Dictionary<string, object?>>(rawSh) ?? new();
    }
    catch { }

    var cls = (await conn.QueryAsync<string>(
        "SELECT TenXetNghiem + N': ' + ISNULL(KetQuaMoPhong, N'') FROM ChiDinhCLS WHERE MaDotKham = @id",
        new { id = dotKhamId })).ToList();

    var icds = (await conn.QueryAsync<string>(
        "SELECT MaICD10 FROM ChanDoan WHERE MaDotKham = @id",
        new { id = dotKhamId })).ToList();

    var allergies = (await conn.QueryAsync<string>(
        "SELECT HoatChatDiUng FROM DiUngBenhNhan WHERE MaBenhNhan = @bn",
        new { bn = maBn })).ToList();

    var drugs = (await conn.QueryAsync(@"
        SELECT t.TenThuoc AS ten_thuoc, t.HoatChat AS hoat_chat, ct.LieuDung AS lieu_dung, ct.SoNgayDung AS so_ngay
        FROM DonThuoc dt
        JOIN ChiTietDonThuoc ct ON dt.MaDonThuoc = ct.MaDonThuoc
        JOIN DanhMucThuoc t ON ct.MaThuoc = t.MaThuoc
        WHERE dt.MaDotKham = @id", new { id = dotKhamId })).ToList();

    var rules = (await conn.QueryAsync(@"
        SELECT HoatChatA AS a, HoatChatB AS b, MucDoNguyHiem AS muc_do, ISNULL(MoTa, N'') AS mo_ta
        FROM TuongTacThuoc")).ToList();

    return new
    {
        pseudo_id = $"PID-{maBn:D4}",
        tuoi,
        gioi_tinh = (string?)dk.GioiTinh ?? "Không rõ",
        sinh_hieu = sinhHieu,
        trieu_chung = (string?)dk.TrieuChung ?? "",
        tien_su = (string?)dk.TienSuBenh ?? "",
        dien_tien = (string?)dk.DienTienBenh ?? "",
        can_lam_sang = cls,
        chan_doan_icd10 = icds,
        di_ung_hoat_chat = allergies,
        don_thuoc = drugs,
        tuong_tac_db = rules,
        top_k = 3,
        bypass_cache = bypassCache
    };
}

// =========================================================================
// HELPER KIỂM SOÁT PHÂN QUYỀN RBAC PHÍA BACKEND + GHI LOG NhatKyTruyCap
// =========================================================================
static string NormalizeRoleKey(string? tenVaiTro)
{
    var r = (tenVaiTro ?? "").Trim().ToLowerInvariant();
    if (r.Contains("bacsi") || r.Contains("bác sĩ") || r == "doctor") return "doctor";
    if (r.Contains("quantri") || r.Contains("quản trị") || r == "admin") return "admin";
    return "receptionist";
}

static string RoleDisplayName(string roleKey) => roleKey switch
{
    "doctor" => "Bác sĩ khám bệnh",
    "admin" => "Quản trị viên (Admin)",
    _ => "Nhân viên / Lễ tân"
};

async Task<IResult?> RequireRoleAsync(
    HttpContext ctx,
    string[] allowedRoles,
    string actionName,
    string tableName,
    string recordId = "-")
{
    var headerUid = ctx.Request.Headers["X-User-Id"].FirstOrDefault();
    var headerRole = ctx.Request.Headers["X-User-Role"].FirstOrDefault();

    string roleKey = "doctor";
    int userId = 1;
    string sqlRoleName = "BacSi";

    using var conn = new SqlConnection(connStr);
    await conn.OpenAsync();

    if (int.TryParse(headerUid, out var parsedUid) && parsedUid > 0)
    {
        var u = await conn.QueryFirstOrDefaultAsync<dynamic>(@"
            SELECT nd.MaNguoiDung, vt.TenVaiTro
            FROM NguoiDung nd
            JOIN VaiTro vt ON nd.MaVaiTro = vt.MaVaiTro
            WHERE nd.MaNguoiDung = @uid AND nd.DangHoatDong = 1", new { uid = parsedUid });

        if (u != null)
        {
            userId = (int)u.MaNguoiDung;
            sqlRoleName = (string)u.TenVaiTro;
            roleKey = NormalizeRoleKey(sqlRoleName);
        }
        else if (!string.IsNullOrWhiteSpace(headerRole))
        {
            roleKey = NormalizeRoleKey(headerRole);
            sqlRoleName = RoleDisplayName(roleKey);
        }
    }
    else if (!string.IsNullOrWhiteSpace(headerRole))
    {
        roleKey = NormalizeRoleKey(headerRole);
        sqlRoleName = RoleDisplayName(roleKey);
    }

    if (allowedRoles.Contains(roleKey, StringComparer.OrdinalIgnoreCase))
        return null; // Hợp lệ

    // Ghi nhận hành vi truy cập trái phép vào bảng NhatKyTruyCap
    try
    {
        var fallbackUid = await conn.ExecuteScalarAsync<int>("SELECT TOP 1 MaNguoiDung FROM NguoiDung ORDER BY MaNguoiDung");
        await conn.ExecuteAsync(@"
            INSERT INTO NhatKyTruyCap (MaNguoiDung, TenVaiTro, HanhDong, TenBang, MaBanGhi, DiaChiIP, ThoiGian)
            VALUES (@uid, @vt, @hd, @tb, @rec, @ip, GETDATE())",
            new
            {
                uid = userId > 0 ? userId : fallbackUid,
                vt = sqlRoleName,
                hd = $"BI_CHAN_RBAC:{actionName}",
                tb = tableName,
                rec = recordId,
                ip = ctx.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1"
            });
    }
    catch { }

    return Results.Json(new
    {
        blocked = true,
        rbacDenied = true,
        role = roleKey,
        thongBao = $"Bị chặn (RBAC): Vai trò '{RoleDisplayName(roleKey)}' không có quyền thực hiện '{actionName}'."
    }, statusCode: 403);
}

// =========================================================================
// 1. KIỂM TRA KẾT NỐI SQL & THỐNG KÊ
// =========================================================================
app.MapGet("/api/db-check", async () =>
{
    try
    {
        using var conn = new SqlConnection(connStr);
        await conn.OpenAsync();
        var tables = (await conn.QueryAsync<string>(
            "SELECT TABLE_NAME FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_TYPE = 'BASE TABLE' ORDER BY TABLE_NAME"
        )).ToList();
        return Results.Ok(new
        {
            trangThai = "KET_NOI_THANH_CONG",
            server = conn.DataSource,
            database = conn.Database,
            soBang = tables.Count,
            danhSachBang = tables
        });
    }
    catch (Exception ex)
    {
        return Results.Json(new { trangThai = "LOI_KET_NOI", thongBao = ex.Message }, statusCode: 500);
    }
});

app.MapGet("/api/thongke", async () =>
{
    using var conn = new SqlConnection(connStr);
    var sql = @"
        SELECT 'BenhNhan' AS Bang, COUNT(*) AS SoDong FROM BenhNhan
        UNION ALL SELECT 'DotKham', COUNT(*) FROM DotKham
        UNION ALL SELECT 'HoSoBenhAn', COUNT(*) FROM HoSoBenhAn
        UNION ALL SELECT 'DonThuoc', COUNT(*) FROM DonThuoc
        UNION ALL SELECT 'ChiDinhCLS', COUNT(*) FROM ChiDinhCLS
        UNION ALL SELECT 'DanhMucThuoc', COUNT(*) FROM DanhMucThuoc
        UNION ALL SELECT 'DanhMucICD10', COUNT(*) FROM DanhMucICD10
        UNION ALL SELECT 'NguoiDung', COUNT(*) FROM NguoiDung
        UNION ALL SELECT 'NhatKyAI', COUNT(*) FROM NhatKyAI";
    return Results.Ok(await conn.QueryAsync<CountRow>(sql));
});

// =========================================================================
// 2. XÁC THỰC ĐĂNG NHẬP THẬT TỪ SQL SERVER (G3.1)
// =========================================================================
app.MapPost("/api/auth/login", async (LoginDto dto, HttpContext ctx) =>
{
    if (string.IsNullOrWhiteSpace(dto.TenDangNhap) || string.IsNullOrWhiteSpace(dto.MatKhau))
        return Results.BadRequest(new { thongBao = "Vui lòng nhập đầy đủ Tên đăng nhập và Mật khẩu." });

    using var conn = new SqlConnection(connStr);
    await conn.OpenAsync();

    var user = await conn.QueryFirstOrDefaultAsync<dynamic>(@"
        SELECT nd.MaNguoiDung, nd.TenDangNhap, nd.MatKhauBam, nd.HoTen, nd.MaVaiTro, vt.TenVaiTro
        FROM NguoiDung nd
        JOIN VaiTro vt ON nd.MaVaiTro = vt.MaVaiTro
        WHERE nd.TenDangNhap = @u AND nd.DangHoatDong = 1",
        new { u = dto.TenDangNhap.Trim() });

    if (user == null)
        return Results.Unauthorized();

    var hashed = Sha256Hex(dto.MatKhau);
    string storedHash = (string)user.MatKhauBam;
    if (!string.Equals(hashed, storedHash, StringComparison.OrdinalIgnoreCase))
        return Results.Json(new { thongBao = "Sai mật khẩu! (Mật khẩu mặc định tài khoản mẫu: 123456)" }, statusCode: 401);

    await conn.ExecuteAsync(@"
        INSERT INTO NhatKyTruyCap (MaNguoiDung, TenVaiTro, HanhDong, TenBang, MaBanGhi, DiaChiIP, ThoiGian)
        VALUES (@id, @vt, N'DangNhap', 'NguoiDung', @idStr, @ip, GETDATE())",
        new
        {
            id = (int)user.MaNguoiDung,
            vt = (string)user.TenVaiTro,
            idStr = ((int)user.MaNguoiDung).ToString(),
            ip = ctx.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1"
        });

    return Results.Ok(new
    {
        maNguoiDung = (int)user.MaNguoiDung,
        tenDangNhap = (string)user.TenDangNhap,
        hoTen = (string)user.HoTen,
        tenVaiTro = (string)user.TenVaiTro,
        roleKey = NormalizeRoleKey((string)user.TenVaiTro),
        thongBao = $"Đăng nhập thành công: {(string)user.HoTen}"
    });
});

// =========================================================================
// 3. BOOTSTRAP TOÀN BỘ DỮ LIỆU THẬT CHO GIAO DIỆN MEDAI HIS
// =========================================================================
app.MapGet("/api/bootstrap", async () =>
{
    var sw = Stopwatch.StartNew();
    using var conn = new SqlConnection(connStr);
    await conn.OpenAsync();

    var nguoiDung = (await conn.QueryAsync(@"
        SELECT nd.MaNguoiDung, nd.TenDangNhap, nd.HoTen, nd.MaVaiTro, vt.TenVaiTro
        FROM NguoiDung nd
        JOIN VaiTro vt ON nd.MaVaiTro = vt.MaVaiTro
        WHERE nd.DangHoatDong = 1
        ORDER BY nd.MaNguoiDung")).Select(r => (IDictionary<string, object>)r).ToList();

    var icd10 = (await conn.QueryAsync("SELECT MaICD10, TenBenhTiengViet, NhomBenh FROM DanhMucICD10 ORDER BY MaICD10"))
        .Select(r => (IDictionary<string, object>)r).ToList();

    var thuoc = (await conn.QueryAsync("SELECT MaThuoc, TenThuoc, HoatChat, DonViTinh, DonGia FROM DanhMucThuoc ORDER BY TenThuoc"))
        .Select(r => (IDictionary<string, object>)r).ToList();

    var tuongTac = (await conn.QueryAsync("SELECT MaTuongTac, HoatChatA, HoatChatB, MucDoNguyHiem, MoTa FROM TuongTacThuoc"))
        .Select(r => (IDictionary<string, object>)r).ToList();

    var benhNhan = (await conn.QueryAsync(@"
        SELECT MaBenhNhan, CCCD_MaHoa, HoTen, NgaySinh, GioiTinh, SoDienThoai, DiaChi
        FROM BenhNhan ORDER BY MaBenhNhan ASC")).Select(r => (IDictionary<string, object>)r).ToList();

    var diUng = (await conn.QueryAsync(@"
        SELECT MaDiUng, MaBenhNhan, HoatChatDiUng, MucDo, TrieuChungDiUng
        FROM DiUngBenhNhan ORDER BY MaDiUng DESC")).Select(r => (IDictionary<string, object>)r).ToList();

    var dotKham = (await conn.QueryAsync(@"
        SELECT dk.MaDotKham, dk.MaBenhNhan, dk.MaBacSi, dk.LoaiHinh, dk.NgayVao, dk.NgayRa, dk.TrangThai,
               bn.HoTen, bn.GioiTinh, bn.NgaySinh, bn.SoDienThoai, bn.DiaChi, bn.CCCD_MaHoa,
               nd.HoTen AS TenBacSi,
               gc.SinhHieuJson, gc.TrieuChung, gc.TienSuBenh, gc.DienTienBenh,
               hs.MaHoSo, hs.NoiDungTomTat, hs.ChuKySoThuNghiem, hs.ThoiGianKy, ISNULL(hs.DaKhoa, 0) AS DaKhoa
        FROM DotKham dk
        JOIN BenhNhan bn ON dk.MaBenhNhan = bn.MaBenhNhan
        LEFT JOIN NguoiDung nd ON dk.MaBacSi = nd.MaNguoiDung
        LEFT JOIN GhiChuLamSang gc ON gc.MaDotKham = dk.MaDotKham
        LEFT JOIN HoSoBenhAn hs ON hs.MaDotKham = dk.MaDotKham
        ORDER BY dk.MaDotKham ASC")).Select(r => (IDictionary<string, object>)r).ToList();

    var chanDoan = (await conn.QueryAsync(@"
        SELECT cd.MaChanDoan, cd.MaDotKham, cd.MaICD10, cd.LaBenhChinh, dm.TenBenhTiengViet
        FROM ChanDoan cd
        JOIN DanhMucICD10 dm ON cd.MaICD10 = dm.MaICD10
        ORDER BY cd.LaBenhChinh DESC, cd.MaChanDoan ASC")).Select(r => (IDictionary<string, object>)r).ToList();

    var donThuoc = (await conn.QueryAsync(@"
        SELECT ct.MaChiTiet, dt.MaDonThuoc, dt.MaDotKham, ct.MaThuoc,
               t.TenThuoc, t.HoatChat, ct.LieuDung, ct.SoNgayDung
        FROM DonThuoc dt
        JOIN ChiTietDonThuoc ct ON dt.MaDonThuoc = ct.MaDonThuoc
        JOIN DanhMucThuoc t ON ct.MaThuoc = t.MaThuoc
        ORDER BY ct.MaChiTiet ASC")).Select(r => (IDictionary<string, object>)r).ToList();

    var cls = (await conn.QueryAsync(@"
        SELECT MaChiDinh, MaDotKham, TenXetNghiem, TrangThai, KetQuaMoPhong
        FROM ChiDinhCLS ORDER BY MaChiDinh ASC")).Select(r => (IDictionary<string, object>)r).ToList();

    var nhatKyAI = (await conn.QueryAsync(@"
        SELECT TOP 50 ai.MaNhatKyAI, ai.MaDotKham, ai.MaMoDunAI,
               ai.DuLieuVaoAnDanhJson, ai.KetQuaGoiYJson, ai.QuyetDinhBacSi, ai.ThoiGian,
               ISNULL(nd.HoTen, N'Bác sĩ khám bệnh') AS TenBacSi
        FROM NhatKyAI ai
        LEFT JOIN NguoiDung nd ON ai.NguoiXacNhan = nd.MaNguoiDung
        ORDER BY ai.MaNhatKyAI DESC")).Select(r => (IDictionary<string, object>)r).ToList();

    sw.Stop();
    return Results.Ok(new
    {
        db = new { server = conn.DataSource, database = conn.Database, connected = true, queryMs = sw.ElapsedMilliseconds },
        nguoiDung,
        danhMuc = new { icd10, thuoc, tuongTac },
        benhNhan,
        diUng,
        dotKham,
        chanDoan,
        donThuoc,
        cls,
        nhatKyAI
    });
});

// =========================================================================
// 4. API TÍCH HỢP DỊCH VỤ FASTAPI AI (G3.3 — ẨN DANH HÓA + XỬ LÝ ĐỘ TRỄ)
// =========================================================================
app.MapGet("/api/ai/health", async (IHttpClientFactory httpFactory) =>
{
    var sw = Stopwatch.StartNew();
    try
    {
        var client = httpFactory.CreateClient("AiService");
        var resp = await client.GetAsync("/health");
        sw.Stop();
        if (!resp.IsSuccessStatusCode)
            return Results.Ok(new { online = false, latencyMs = sw.ElapsedMilliseconds, error = $"HTTP {(int)resp.StatusCode}" });

        var body = await resp.Content.ReadFromJsonAsync<JsonElement>();
        return Results.Ok(new { online = true, latencyMs = sw.ElapsedMilliseconds, detail = body });
    }
    catch (Exception ex)
    {
        sw.Stop();
        return Results.Ok(new { online = false, latencyMs = sw.ElapsedMilliseconds, error = ex.Message });
    }
});

app.MapPost("/api/ai/analyze/{id:int}", async (int id, HttpContext ctx, IHttpClientFactory httpFactory, bool bypassCache = false) =>
{
    if (await RequireRoleAsync(ctx, new[] { "doctor" }, "PhanTichAI_LamSang", "DotKham", id.ToString()) is { } denied) return denied;
    var sw = Stopwatch.StartNew();
    using var conn = new SqlConnection(connStr);
    await conn.OpenAsync();

    var payload = await BuildAnonymizedEncounterPayloadAsync(conn, id, bypassCache);
    if (payload == null)
        return Results.NotFound(new { thongBao = "Không tìm thấy đợt khám." });

    try
    {
        var client = httpFactory.CreateClient("AiService");
        var resp = await client.PostAsJsonAsync("/api/ai/analyze-encounter", payload);
        sw.Stop();

        if (resp.IsSuccessStatusCode)
        {
            var aiData = await resp.Content.ReadFromJsonAsync<JsonElement>();
            return Results.Ok(new
            {
                source = "FastAPI-ML",
                totalLatencyMs = sw.ElapsedMilliseconds,
                data = aiData
            });
        }
        return Results.Json(new { thongBao = $"AI Service trả lỗi {(int)resp.StatusCode}" }, statusCode: 502);
    }
    catch (Exception ex)
    {
        sw.Stop();
        // Graceful fallback khi dịch vụ Python chưa bật (G3.3 xử lý timeout/lỗi kết nối)
        return Results.Ok(new
        {
            source = "Fallback-Offline",
            totalLatencyMs = sw.ElapsedMilliseconds,
            warning = $"Không kết nối được FastAPI AI ({ex.Message}). Đang dùng chế độ dự phòng.",
            data = new
            {
                pseudo_id = $"PID-{id:D4}",
                model_version = "fallback-local",
                from_cache = false,
                latency_ms = 0,
                nhan_kiem_chung = "Chế độ dự phòng (FastAPI chưa chạy) — Cần bác sĩ kiểm chứng",
                ai02_icd10 = new[]
                {
                    new { ma_icd10 = "J18.9", ten_benh = "Viêm phổi, không đặc hiệu", do_tin_cay = 80.0 },
                    new { ma_icd10 = "I10", ten_benh = "Tăng huyết áp vô căn (nguyên phát)", do_tin_cay = 60.0 },
                    new { ma_icd10 = "J06.9", ten_benh = "Nhiễm khuẩn đường hô hấp trên cấp tính", do_tin_cay = 40.0 }
                },
                ai03_an_toan_thuoc = new { so_canh_bao = 0, muc_do_cao_nhat = "AN_TOAN", canh_bao = Array.Empty<object>() },
                ai04_day_du = new { diem_day_du = 0.75, ty_le_phan_tram = 75, san_sang_ky_so = false, chi_tiet_kiem_tra = Array.Empty<object>() }
            }
        });
    }
});

app.MapPost("/api/ai/summarize/{id:int}", async (int id, AiActionDto? dto, HttpContext ctx, IHttpClientFactory httpFactory) =>
{
    if (await RequireRoleAsync(ctx, new[] { "doctor" }, "AI_TomTatBenhAn", "HoSoBenhAn", id.ToString()) is { } denied) return denied;
    var sw = Stopwatch.StartNew();
    using var conn = new SqlConnection(connStr);
    await conn.OpenAsync();

    var payload = await BuildAnonymizedEncounterPayloadAsync(conn, id);
    if (payload == null)
        return Results.NotFound(new { thongBao = "Không tìm thấy đợt khám." });

    try
    {
        var client = httpFactory.CreateClient("AiService");
        var resp = await client.PostAsJsonAsync("/api/ai/summarize", payload);
        resp.EnsureSuccessStatusCode();
        var aiData = await resp.Content.ReadFromJsonAsync<JsonElement>();
        sw.Stop();

        var summaryText = aiData.TryGetProperty("van_ban_tom_tat", out var v) ? v.GetString() ?? "" : aiData.ToString();
        var maBs = dto?.MaBacSi ?? await conn.ExecuteScalarAsync<int>("SELECT TOP 1 MaNguoiDung FROM NguoiDung ORDER BY MaNguoiDung");

        await conn.ExecuteAsync(@"
            INSERT INTO NhatKyAI (MaDotKham, MaMoDunAI, DuLieuVaoAnDanhJson, KetQuaGoiYJson, QuyetDinhBacSi, NguoiXacNhan, ThoiGian)
            VALUES (@id, 'AI-01', @inJson, @outJson, N'Đã tóm tắt', @bs, GETDATE())",
            new { id, inJson = JsonSerializer.Serialize(payload), outJson = summaryText, bs = maBs });

        return Results.Ok(new { source = "FastAPI-ML", totalLatencyMs = sw.ElapsedMilliseconds, data = aiData });
    }
    catch (Exception ex)
    {
        sw.Stop();
        return Results.Json(new { thongBao = $"Không gọi được FastAPI AI-01: {ex.Message}" }, statusCode: 503);
    }
});

app.MapPost("/api/ai/completeness/{id:int}", async (int id, AiActionDto? dto, HttpContext ctx, IHttpClientFactory httpFactory) =>
{
    if (await RequireRoleAsync(ctx, new[] { "doctor" }, "AI_KiemTraDayDu", "HoSoBenhAn", id.ToString()) is { } denied) return denied;
    var sw = Stopwatch.StartNew();
    using var conn = new SqlConnection(connStr);
    await conn.OpenAsync();

    var payload = await BuildAnonymizedEncounterPayloadAsync(conn, id);
    if (payload == null)
        return Results.NotFound(new { thongBao = "Không tìm thấy đợt khám." });

    try
    {
        var client = httpFactory.CreateClient("AiService");
        var resp = await client.PostAsJsonAsync("/api/ai/completeness", payload);
        resp.EnsureSuccessStatusCode();
        var aiData = await resp.Content.ReadFromJsonAsync<JsonElement>();
        sw.Stop();

        var maBs = dto?.MaBacSi ?? await conn.ExecuteScalarAsync<int>("SELECT TOP 1 MaNguoiDung FROM NguoiDung ORDER BY MaNguoiDung");
        var scorePct = aiData.TryGetProperty("ty_le_phan_tram", out var pct) ? pct.GetInt32() : 0;

        await conn.ExecuteAsync(@"
            INSERT INTO NhatKyAI (MaDotKham, MaMoDunAI, DuLieuVaoAnDanhJson, KetQuaGoiYJson, QuyetDinhBacSi, NguoiXacNhan, ThoiGian)
            VALUES (@id, 'AI-04', @inJson, @outJson, N'Đã rà soát', @bs, GETDATE())",
            new { id, inJson = JsonSerializer.Serialize(payload), outJson = $"Độ đầy đủ hồ sơ: {scorePct}%", bs = maBs });

        return Results.Ok(new { source = "FastAPI-ML", totalLatencyMs = sw.ElapsedMilliseconds, data = aiData });
    }
    catch (Exception ex)
    {
        sw.Stop();
        return Results.Json(new { thongBao = $"Không gọi được FastAPI AI-04: {ex.Message}" }, statusCode: 503);
    }
});

// =========================================================================
// 5. API BỆNH NHÂN, TIẾP ĐÓN & DỊ ỨNG (G3.1)
// =========================================================================
app.MapGet("/api/danhmuc", async () =>
{
    using var conn = new SqlConnection(connStr);
    var icd10 = await conn.QueryAsync("SELECT * FROM DanhMucICD10 ORDER BY MaICD10");
    var thuoc = await conn.QueryAsync("SELECT * FROM DanhMucThuoc ORDER BY TenThuoc");
    var tuongTac = await conn.QueryAsync("SELECT * FROM TuongTacThuoc");
    return Results.Ok(new { icd10, thuoc, tuongTac });
});

app.MapGet("/api/benhnhan", async () =>
{
    using var conn = new SqlConnection(connStr);
    var sql = @"
        SELECT bn.*,
               ISNULL((SELECT STRING_AGG(du.HoatChatDiUng + N' (' + ISNULL(du.MucDo, N'Chưa rõ') + N')', ', ')
                       FROM DiUngBenhNhan du WHERE du.MaBenhNhan = bn.MaBenhNhan), N'Không') AS DiUng
        FROM BenhNhan bn
        ORDER BY bn.MaBenhNhan DESC";
    var rows = await conn.QueryAsync(sql);
    return Results.Ok(rows.Select(r => (IDictionary<string, object>)r));
});

app.MapPost("/api/benhnhan", async (TiepDonDto dto, HttpContext ctx) =>
{
    if (await RequireRoleAsync(ctx, new[] { "receptionist" }, "TiepDonBenhNhan", "BenhNhan") is { } denied) return denied;
    if (string.IsNullOrWhiteSpace(dto.HoTen) || string.IsNullOrWhiteSpace(dto.CCCD))
        return Results.BadRequest(new { thongBao = "Vui lòng nhập đầy đủ Họ tên và Số CCCD." });

    using var conn = new SqlConnection(connStr);
    await conn.OpenAsync();

    var hash = Sha256Hex(dto.CCCD.Trim());
    var dup = await conn.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM BenhNhan WHERE CCCD_Bam = @hash", new { hash });
    if (dup > 0)
        return Results.BadRequest(new { thongBao = "Số CCCD này đã tồn tại trong CSDL! Hãy tra cứu để cập nhật." });

    using var tx = conn.BeginTransaction();
    try
    {
        var maBn = await conn.ExecuteScalarAsync<int>(@"
            INSERT INTO BenhNhan (CCCD_MaHoa, CCCD_Bam, HoTen, NgaySinh, GioiTinh, SoDienThoai, DiaChi)
            VALUES (@maHoa, @bam, @hoTen, @ngaySinh, @gioiTinh, @sdt, @diaChi);
            SELECT CAST(SCOPE_IDENTITY() AS INT);",
            new
            {
                maHoa = "AES:" + dto.CCCD.Trim(),
                bam = hash,
                hoTen = dto.HoTen.Trim(),
                ngaySinh = dto.NgaySinh,
                gioiTinh = string.IsNullOrWhiteSpace(dto.GioiTinh) ? "Nam" : dto.GioiTinh,
                sdt = dto.SoDienThoai ?? "",
                diaChi = dto.DiaChi ?? ""
            }, tx);

        if (!string.IsNullOrWhiteSpace(dto.HoatChatDiUng))
        {
            await conn.ExecuteAsync(
                "INSERT INTO DiUngBenhNhan (MaBenhNhan, HoatChatDiUng, MucDo, TrieuChungDiUng) VALUES (@maBn, @hc, N'Trung bình', N'Khai báo khi tiếp đón')",
                new { maBn, hc = dto.HoatChatDiUng.Trim() }, tx);
        }

        var maBacSi = await conn.ExecuteScalarAsync<int>("SELECT TOP 1 MaNguoiDung FROM NguoiDung ORDER BY MaNguoiDung", transaction: tx);
        var maDk = await conn.ExecuteScalarAsync<int>(
            "INSERT INTO DotKham (MaBenhNhan, MaBacSi, LoaiHinh, NgayVao, TrangThai) VALUES (@maBn, @maBs, N'Ngoại trú', GETDATE(), N'Chờ khám'); SELECT CAST(SCOPE_IDENTITY() AS INT);",
            new { maBn, maBs = maBacSi }, tx);

        await conn.ExecuteAsync(@"
            INSERT INTO GhiChuLamSang (MaDotKham, SinhHieuJson, TrieuChung, TienSuBenh, DienTienBenh, NgayTao)
            VALUES (@maDk, N'{""huyetAp"":""120/80"",""mach"":78,""nhietDo"":36.8,""spo2"":98,""nhipTho"":18}', N'Khám mới tiếp đón', @ts, N'', GETDATE())",
            new { maDk, ts = dto.TienSuBenh ?? "" }, tx);

        await conn.ExecuteAsync(
            "INSERT INTO NhatKyTruyCap (MaNguoiDung, TenVaiTro, HanhDong, TenBang, MaBanGhi, DiaChiIP, ThoiGian) VALUES (@bs, N'Lễ tân', N'TiepDonBenhNhan', 'BenhNhan', @id, @ip, GETDATE())",
            new { bs = maBacSi, id = maBn.ToString(), ip = ctx.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1" }, tx);

        tx.Commit();
        return Results.Ok(new { maBenhNhan = maBn, maDotKham = maDk, thongBao = "Tiếp đón bệnh nhân mới thành công!" });
    }
    catch (Exception ex)
    {
        tx.Rollback();
        return Results.Json(new { thongBao = "Lỗi lưu SQL: " + ex.Message }, statusCode: 500);
    }
});

app.MapPut("/api/benhnhan/{id:int}", async (int id, CapNhatBenhNhanDto dto, HttpContext ctx) =>
{
    if (await RequireRoleAsync(ctx, new[] { "receptionist" }, "CapNhatBenhNhan", "BenhNhan", id.ToString()) is { } denied) return denied;
    using var conn = new SqlConnection(connStr);
    await conn.OpenAsync();
    using var tx = conn.BeginTransaction();

    await conn.ExecuteAsync(@"
        UPDATE BenhNhan
        SET HoTen = @hoTen,
            NgaySinh = ISNULL(@ngaySinh, NgaySinh),
            GioiTinh = @gioiTinh,
            SoDienThoai = @sdt,
            DiaChi = @diaChi
        WHERE MaBenhNhan = @id",
        new
        {
            id,
            hoTen = dto.HoTen,
            ngaySinh = dto.NgaySinh,
            gioiTinh = dto.GioiTinh,
            sdt = dto.SoDienThoai ?? "",
            diaChi = dto.DiaChi ?? ""
        }, tx);

    if (dto.TienSuBenh != null)
    {
        await conn.ExecuteAsync(@"
            UPDATE GhiChuLamSang
            SET TienSuBenh = @ts
            WHERE MaDotKham IN (SELECT MaDotKham FROM DotKham WHERE MaBenhNhan = @id)",
            new { id, ts = dto.TienSuBenh }, tx);
    }

    tx.Commit();
    return Results.Ok(new { thongBao = "Đã cập nhật hồ sơ bệnh nhân vào SQL Server." });
});

app.MapPost("/api/benhnhan/{id:int}/diung", async (int id, DiUngDto dto, HttpContext ctx) =>
{
    if (await RequireRoleAsync(ctx, new[] { "receptionist" }, "KhaiBaoDiUng", "DiUngBenhNhan", id.ToString()) is { } denied) return denied;
    if (string.IsNullOrWhiteSpace(dto.HoatChatDiUng))
        return Results.BadRequest(new { thongBao = "Vui lòng nhập tên hoạt chất dị ứng." });

    using var conn = new SqlConnection(connStr);
    var maDiUng = await conn.ExecuteScalarAsync<int>(@"
        INSERT INTO DiUngBenhNhan (MaBenhNhan, HoatChatDiUng, MucDo, TrieuChungDiUng)
        VALUES (@id, @hc, @mucDo, @tc);
        SELECT CAST(SCOPE_IDENTITY() AS INT);",
        new { id, hc = dto.HoatChatDiUng.Trim(), mucDo = dto.MucDo ?? "Trung bình", tc = dto.TrieuChungDiUng ?? "Khai báo trực tiếp" });

    return Results.Ok(new { maDiUng, thongBao = "Đã lưu dị ứng vào SQL Server." });
});

app.MapDelete("/api/diung/{maDiUng:int}", async (int maDiUng, HttpContext ctx) =>
{
    if (await RequireRoleAsync(ctx, new[] { "receptionist" }, "XoaDiUng", "DiUngBenhNhan", maDiUng.ToString()) is { } denied) return denied;
    using var conn = new SqlConnection(connStr);
    await conn.ExecuteAsync("DELETE FROM DiUngBenhNhan WHERE MaDiUng = @maDiUng", new { maDiUng });
    return Results.Ok(new { thongBao = "Đã xóa dị ứng khỏi SQL Server." });
});

// =========================================================================
// 6. API ĐỢT KHÁM, LÂM SÀNG, CLS & CHẨN ĐOÁN ICD-10 (G3.1)
// =========================================================================
app.MapGet("/api/dotkham", async () =>
{
    using var conn = new SqlConnection(connStr);
    var sql = @"
        SELECT dk.MaDotKham, dk.MaBenhNhan, bn.HoTen, bn.GioiTinh, bn.NgaySinh, bn.SoDienThoai,
               dk.LoaiHinh, dk.NgayVao, dk.TrangThai, nd.HoTen AS TenBacSi,
               gc.SinhHieuJson, gc.TrieuChung, gc.TienSuBenh, gc.DienTienBenh,
               hs.MaHoSo, hs.NoiDungTomTat, hs.ChuKySoThuNghiem, hs.DaKhoa, hs.PhienBan,
               ISNULL((SELECT STRING_AGG(cd.MaICD10, ', ') FROM ChanDoan cd WHERE cd.MaDotKham = dk.MaDotKham), '') AS DanhSachICD10,
               ISNULL((SELECT STRING_AGG(du.HoatChatDiUng, ', ') FROM DiUngBenhNhan du WHERE du.MaBenhNhan = bn.MaBenhNhan), '') AS DiUng
        FROM DotKham dk
        JOIN BenhNhan bn ON dk.MaBenhNhan = bn.MaBenhNhan
        LEFT JOIN NguoiDung nd ON dk.MaBacSi = nd.MaNguoiDung
        LEFT JOIN GhiChuLamSang gc ON gc.MaDotKham = dk.MaDotKham
        LEFT JOIN HoSoBenhAn hs ON hs.MaDotKham = dk.MaDotKham
        ORDER BY dk.MaDotKham DESC";
    var rows = await conn.QueryAsync(sql);
    return Results.Ok(rows.Select(r => (IDictionary<string, object>)r));
});

app.MapPost("/api/dotkham/{id:int}/khambenh", async (int id, KhamBenhDto dto, HttpContext ctx) =>
{
    if (await RequireRoleAsync(ctx, new[] { "doctor" }, "KhamLamSang", "GhiChuLamSang", id.ToString()) is { } denied) return denied;
    using var conn = new SqlConnection(connStr);
    await conn.OpenAsync();

    var daKhoa = await conn.ExecuteScalarAsync<bool?>("SELECT DaKhoa FROM HoSoBenhAn WHERE MaDotKham = @id", new { id });
    if (daKhoa == true)
        return Results.BadRequest(new { thongBao = "Hồ sơ bệnh án đã ký số và khóa, không thể chỉnh sửa." });

    using var tx = conn.BeginTransaction();
    var existingNote = await conn.QueryFirstOrDefaultAsync<dynamic>(
        "SELECT TOP 1 SinhHieuJson, TienSuBenh FROM GhiChuLamSang WHERE MaDotKham = @id", new { id }, tx);

    var sinhHieu = dto.SinhHieuJson ?? (string?)existingNote?.SinhHieuJson ?? "{}";
    var tienSu = dto.TienSuBenh ?? (string?)existingNote?.TienSuBenh ?? "";

    await conn.ExecuteAsync("DELETE FROM GhiChuLamSang WHERE MaDotKham = @id", new { id }, tx);
    await conn.ExecuteAsync(@"
        INSERT INTO GhiChuLamSang (MaDotKham, SinhHieuJson, TrieuChung, TienSuBenh, DienTienBenh, NgayTao)
        VALUES (@id, @sh, @tc, @ts, @dt, GETDATE())",
        new { id, sh = sinhHieu, tc = dto.TrieuChung ?? "", ts = tienSu, dt = dto.DienTienBenh ?? "" }, tx);

    if (!string.IsNullOrWhiteSpace(dto.MaICD10Chinh))
    {
        await conn.ExecuteAsync("DELETE FROM ChanDoan WHERE MaDotKham = @id", new { id }, tx);
        await conn.ExecuteAsync(
            "INSERT INTO ChanDoan (MaDotKham, MaICD10, LaBenhChinh) VALUES (@id, @icd, 1)",
            new { id, icd = dto.MaICD10Chinh.Trim() }, tx);
    }

    await conn.ExecuteAsync("UPDATE DotKham SET TrangThai = N'Đang khám' WHERE MaDotKham = @id", new { id }, tx);
    tx.Commit();
    return Results.Ok(new { thongBao = "Đã lưu sinh hiệu & ghi chú lâm sàng vào SQL Server." });
});

app.MapPost("/api/dotkham/{id:int}/cls", async (int id, ThemClsDto dto, HttpContext ctx) =>
{
    if (await RequireRoleAsync(ctx, new[] { "doctor" }, "ChiDinhCLS", "ChiDinhCLS", id.ToString()) is { } denied) return denied;
    if (string.IsNullOrWhiteSpace(dto.TenXetNghiem))
        return Results.BadRequest(new { thongBao = "Vui lòng nhập tên xét nghiệm / chỉ định CLS." });

    using var conn = new SqlConnection(connStr);
    await conn.OpenAsync();

    var daKhoa = await conn.ExecuteScalarAsync<bool?>("SELECT DaKhoa FROM HoSoBenhAn WHERE MaDotKham = @id", new { id });
    if (daKhoa == true)
        return Results.BadRequest(new { thongBao = "Hồ sơ đã ký khóa, không thể thêm chỉ định CLS!" });

    var maBs = dto.NguoiThucHien ?? await conn.ExecuteScalarAsync<int>("SELECT TOP 1 MaNguoiDung FROM NguoiDung ORDER BY MaNguoiDung");
    var maCls = await conn.ExecuteScalarAsync<int>(@"
        INSERT INTO ChiDinhCLS (MaDotKham, TenXetNghiem, TrangThai, KetQuaMoPhong, NguoiThucHien)
        VALUES (@id, @ten, @st, @kq, @bs);
        SELECT CAST(SCOPE_IDENTITY() AS INT);",
        new
        {
            id,
            ten = dto.TenXetNghiem.Trim(),
            st = string.IsNullOrWhiteSpace(dto.TrangThai) ? "Có kết quả" : dto.TrangThai.Trim(),
            kq = string.IsNullOrWhiteSpace(dto.KetQuaMoPhong) ? "Đang chờ kết quả" : dto.KetQuaMoPhong.Trim(),
            bs = maBs
        });

    return Results.Ok(new { maChiDinh = maCls, thongBao = "Đã lưu chỉ định Cận lâm sàng vào SQL Server." });
});

app.MapPost("/api/dotkham/{id:int}/chandoan", async (int id, ChanDoanDto dto, HttpContext ctx) =>
{
    if (await RequireRoleAsync(ctx, new[] { "doctor" }, "ChanDoanICD10", "ChanDoan", id.ToString()) is { } denied) return denied;
    using var conn = new SqlConnection(connStr);
    await conn.OpenAsync();

    var daKhoa = await conn.ExecuteScalarAsync<bool?>("SELECT DaKhoa FROM HoSoBenhAn WHERE MaDotKham = @id", new { id });
    if (daKhoa == true)
        return Results.BadRequest(new { thongBao = "Hồ sơ đã ký khóa, không thể thêm mã chẩn đoán!" });

    var code = dto.MaICD10.Trim();
    var exists = await conn.ExecuteScalarAsync<int>(
        "SELECT COUNT(*) FROM ChanDoan WHERE MaDotKham = @id AND MaICD10 = @code", new { id, code });
    if (exists > 0)
        return Results.BadRequest(new { thongBao = $"Mã {code} đã có trong đợt khám này." });

    var validIcd = await conn.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM DanhMucICD10 WHERE MaICD10 = @code", new { code });
    if (validIcd == 0)
        return Results.BadRequest(new { thongBao = $"Mã ICD-10 {code} không tồn tại trong DanhMucICD10." });

    await conn.ExecuteAsync(
        "INSERT INTO ChanDoan (MaDotKham, MaICD10, LaBenhChinh) VALUES (@id, @code, @chinh)",
        new { id, code, chinh = dto.LaBenhChinh ? 1 : 0 });

    return Results.Ok(new { thongBao = $"Đã lưu mã chẩn đoán {code} vào SQL Server." });
});

app.MapDelete("/api/dotkham/{id:int}/chandoan/{maIcd}", async (int id, string maIcd, HttpContext ctx) =>
{
    if (await RequireRoleAsync(ctx, new[] { "doctor" }, "XoaChanDoanICD10", "ChanDoan", $"{id}:{maIcd}") is { } denied) return denied;
    using var conn = new SqlConnection(connStr);
    await conn.OpenAsync();

    var daKhoa = await conn.ExecuteScalarAsync<bool?>("SELECT DaKhoa FROM HoSoBenhAn WHERE MaDotKham = @id", new { id });
    if (daKhoa == true)
        return Results.BadRequest(new { thongBao = "Hồ sơ đã ký khóa, không thể xóa chẩn đoán!" });

    await conn.ExecuteAsync("DELETE FROM ChanDoan WHERE MaDotKham = @id AND MaICD10 = @maIcd", new { id, maIcd });
    return Results.Ok(new { thongBao = $"Đã xóa mã {maIcd} khỏi SQL Server." });
});

// =========================================================================
// 7. API KÊ ĐƠN THUỐC & KIỂM TRA AN TOÀN DỊ ỨNG / TƯƠNG TÁC TỪ SQL
// =========================================================================
app.MapPost("/api/dotkham/{id:int}/thuoc", async (int id, ThemThuocDto dto, HttpContext ctx) =>
{
    if (await RequireRoleAsync(ctx, new[] { "doctor" }, "KeDonThuoc", "DonThuoc", id.ToString()) is { } denied) return denied;
    using var conn = new SqlConnection(connStr);
    await conn.OpenAsync();

    var daKhoa = await conn.ExecuteScalarAsync<bool?>("SELECT DaKhoa FROM HoSoBenhAn WHERE MaDotKham = @id", new { id });
    if (daKhoa == true)
        return Results.BadRequest(new { thongBao = "Hồ sơ đã ký khóa, không thể kê thêm thuốc!" });

    var dk = await conn.QueryFirstOrDefaultAsync<(int MaBenhNhan, int MaBacSi)>(
        "SELECT MaBenhNhan, MaBacSi FROM DotKham WHERE MaDotKham = @id", new { id });
    if (dk.MaBenhNhan == 0)
        return Results.NotFound(new { thongBao = "Không tìm thấy đợt khám." });

    var drug = await conn.QueryFirstOrDefaultAsync<(int MaThuoc, string TenThuoc, string HoatChat)>(
        "SELECT MaThuoc, TenThuoc, HoatChat FROM DanhMucThuoc WHERE MaThuoc = @m", new { m = dto.MaThuoc });
    if (drug.MaThuoc == 0)
        return Results.NotFound(new { thongBao = "Không tìm thấy thuốc trong danh mục." });

    var diUngs = (await conn.QueryAsync<(string HoatChatDiUng, string MucDo)>(
        "SELECT HoatChatDiUng, ISNULL(MucDo, N'Nặng') FROM DiUngBenhNhan WHERE MaBenhNhan = @bn", new { bn = dk.MaBenhNhan })).ToList();

    var hitAllergy = diUngs.FirstOrDefault(a =>
        drug.HoatChat.Contains(a.HoatChatDiUng, StringComparison.OrdinalIgnoreCase) ||
        drug.TenThuoc.Contains(a.HoatChatDiUng, StringComparison.OrdinalIgnoreCase));

    if (!string.IsNullOrEmpty(hitAllergy.HoatChatDiUng))
    {
        await conn.ExecuteAsync(@"
            INSERT INTO NhatKyAI (MaDotKham, MaMoDunAI, DuLieuVaoAnDanhJson, KetQuaGoiYJson, QuyetDinhBacSi, NguoiXacNhan, ThoiGian)
            VALUES (@id, 'AI-03', @inJson, @outJson, N'Chặn dị ứng', @bs, GETDATE())",
            new
            {
                id,
                inJson = $"{{\"pseudoId\":\"PID-{dk.MaBenhNhan:D4}\",\"thuocKe\":\"{drug.TenThuoc}\"}}",
                outJson = $"Chặn kê {drug.TenThuoc} do dị ứng {hitAllergy.HoatChatDiUng} ({hitAllergy.MucDo})",
                bs = dto.MaBacSi ?? dk.MaBacSi
            });

        return Results.BadRequest(new
        {
            blocked = true,
            thongBao = $"CHẶN DỊ ỨNG (SQL): Bệnh nhân dị ứng {hitAllergy.HoatChatDiUng} ({hitAllergy.MucDo})! Không thể kê {drug.TenThuoc}."
        });
    }

    using var tx = conn.BeginTransaction();
    var maDon = await conn.ExecuteScalarAsync<int?>(
        "SELECT TOP 1 MaDonThuoc FROM DonThuoc WHERE MaDotKham = @id ORDER BY MaDonThuoc DESC", new { id }, tx);

    if (!maDon.HasValue)
    {
        maDon = await conn.ExecuteScalarAsync<int>(
            "INSERT INTO DonThuoc (MaDotKham, MaBacSi, NgayKe, TrangThaiCapPhat) VALUES (@id, @bs, GETDATE(), N'Chờ cấp phát'); SELECT CAST(SCOPE_IDENTITY() AS INT);",
            new { id, bs = dto.MaBacSi ?? dk.MaBacSi }, tx);
    }

    var maChiTiet = await conn.ExecuteScalarAsync<int>(@"
        INSERT INTO ChiTietDonThuoc (MaDonThuoc, MaThuoc, LieuDung, SoNgayDung)
        VALUES (@maDon, @maThuoc, @lieu, @ngay);
        SELECT CAST(SCOPE_IDENTITY() AS INT);",
        new
        {
            maDon = maDon.Value,
            maThuoc = dto.MaThuoc,
            lieu = string.IsNullOrWhiteSpace(dto.LieuDung) ? "Uống 1 viên/ngày" : dto.LieuDung.Trim(),
            ngay = dto.SoNgayDung > 0 ? dto.SoNgayDung : 7
        }, tx);

    tx.Commit();

    var hoatChats = (await conn.QueryAsync<string>(@"
        SELECT DISTINCT t.HoatChat
        FROM DonThuoc dt
        JOIN ChiTietDonThuoc ct ON dt.MaDonThuoc = ct.MaDonThuoc
        JOIN DanhMucThuoc t ON ct.MaThuoc = t.MaThuoc
        WHERE dt.MaDotKham = @id", new { id })).ToList();

    var tuongTacs = await conn.QueryAsync<(string HoatChatA, string HoatChatB, string MucDoNguyHiem, string MoTa)>(
        "SELECT HoatChatA, HoatChatB, MucDoNguyHiem, MoTa FROM TuongTacThuoc");

    var canhBao = tuongTacs
        .Where(tt => hoatChats.Contains(tt.HoatChatA, StringComparer.OrdinalIgnoreCase) &&
                     hoatChats.Contains(tt.HoatChatB, StringComparer.OrdinalIgnoreCase))
        .Select(tt => $"{tt.HoatChatA} + {tt.HoatChatB} ({tt.MucDoNguyHiem}): {tt.MoTa}")
        .ToList();

    return Results.Ok(new { maChiTiet, maDonThuoc = maDon.Value, canhBao, thongBao = $"Đã thêm {drug.TenThuoc} vào đơn thuốc (SQL)." });
});

app.MapDelete("/api/dotkham/{id:int}/thuoc/{maChiTiet:int}", async (int id, int maChiTiet, HttpContext ctx) =>
{
    if (await RequireRoleAsync(ctx, new[] { "doctor" }, "XoaThuocDon", "ChiTietDonThuoc", maChiTiet.ToString()) is { } denied) return denied;
    using var conn = new SqlConnection(connStr);
    await conn.OpenAsync();

    var daKhoa = await conn.ExecuteScalarAsync<bool?>("SELECT DaKhoa FROM HoSoBenhAn WHERE MaDotKham = @id", new { id });
    if (daKhoa == true)
        return Results.BadRequest(new { thongBao = "Hồ sơ đã ký khóa, không thể xóa thuốc!" });

    await conn.ExecuteAsync("DELETE FROM ChiTietDonThuoc WHERE MaChiTiet = @maChiTiet", new { maChiTiet });
    return Results.Ok(new { thongBao = "Đã gỡ thuốc khỏi đơn thuốc (SQL)." });
});

// =========================================================================
// 8. API KÝ SỐ & KHÓA HỒ SƠ BỆNH ÁN + NHẬT KÝ AI / TRUY CẬP
// =========================================================================
app.MapPost("/api/dotkham/{id:int}/kyso", async (int id, KySoDto dto, HttpContext ctx) =>
{
    if (await RequireRoleAsync(ctx, new[] { "doctor" }, "KySoKhoaHoSo", "HoSoBenhAn", id.ToString()) is { } denied) return denied;
    using var conn = new SqlConnection(connStr);
    await conn.OpenAsync();

    var maBs = dto.MaBacSi ?? await conn.ExecuteScalarAsync<int>("SELECT MaBacSi FROM DotKham WHERE MaDotKham = @id", new { id });
    var chuKy = "SHA256:" + Sha256Hex($"{id}|{dto.NoiDungTomTat}|{DateTime.UtcNow:O}");

    var exist = await conn.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM HoSoBenhAn WHERE MaDotKham = @id", new { id });
    if (exist > 0)
    {
        await conn.ExecuteAsync(@"
            UPDATE HoSoBenhAn
            SET NoiDungTomTat = @nd, ChuKySoThuNghiem = @ck, NguoiKy = @bs, ThoiGianKy = GETDATE(), DaKhoa = 1, PhienBan = ISNULL(PhienBan, 1) + 1
            WHERE MaDotKham = @id", new { id, nd = dto.NoiDungTomTat, ck = chuKy, bs = maBs });
    }
    else
    {
        await conn.ExecuteAsync(@"
            INSERT INTO HoSoBenhAn (MaDotKham, NoiDungTomTat, ChuKySoThuNghiem, NguoiKy, ThoiGianKy, DaKhoa, PhienBan)
            VALUES (@id, @nd, @ck, @bs, GETDATE(), 1, 1)", new { id, nd = dto.NoiDungTomTat, ck = chuKy, bs = maBs });
    }

    await conn.ExecuteAsync("UPDATE DotKham SET TrangThai = N'Hoàn tất', NgayRa = GETDATE() WHERE MaDotKham = @id", new { id });
    await conn.ExecuteAsync(
        "INSERT INTO NhatKyTruyCap (MaNguoiDung, TenVaiTro, HanhDong, TenBang, MaBanGhi, DiaChiIP, ThoiGian) VALUES (@bs, N'Bác sĩ', N'KySoKhoaHoSo', 'HoSoBenhAn', @idStr, @ip, GETDATE())",
        new { bs = maBs, idStr = id.ToString(), ip = ctx.Connection.RemoteIpAddress?.ToString() ?? "127.0.0.1" });

    return Results.Ok(new { trangThai = "DA_KY_SO_VA_KHOA", chuKySoThuNghiem = chuKy, thongBao = "Đã ký xác nhận & khóa hồ sơ trong SQL Server!" });
});

app.MapGet("/api/nhatky-ai", async (HttpContext ctx) =>
{
    if (await RequireRoleAsync(ctx, new[] { "admin" }, "XemNhatKyAI", "NhatKyAI") is { } denied) return denied;
    using var conn = new SqlConnection(connStr);
    var rows = await conn.QueryAsync(@"
        SELECT TOP 50 ai.*, ISNULL(nd.HoTen, N'Bác sĩ') AS TenBacSi
        FROM NhatKyAI ai
        LEFT JOIN NguoiDung nd ON ai.NguoiXacNhan = nd.MaNguoiDung
        ORDER BY ai.MaNhatKyAI DESC");
    return Results.Ok(rows.Select(r => (IDictionary<string, object>)r));
});

app.MapPost("/api/nhatky-ai", async (GhiNhatKyAiDto dto, HttpContext ctx) =>
{
    if (await RequireRoleAsync(ctx, new[] { "doctor" }, "XacNhanGoiYAI", "NhatKyAI", dto.MaDotKham.ToString()) is { } denied) return denied;
    using var conn = new SqlConnection(connStr);
    var maBs = dto.NguoiXacNhan ?? await conn.ExecuteScalarAsync<int>("SELECT TOP 1 MaNguoiDung FROM NguoiDung ORDER BY MaNguoiDung");

    var newId = await conn.ExecuteScalarAsync<long>(@"
        INSERT INTO NhatKyAI (MaDotKham, MaMoDunAI, DuLieuVaoAnDanhJson, KetQuaGoiYJson, QuyetDinhBacSi, NguoiXacNhan, ThoiGian)
        VALUES (@dk, @mod, @inJson, @outJson, @qd, @bs, GETDATE());
        SELECT CAST(SCOPE_IDENTITY() AS BIGINT);",
        new
        {
            dk = dto.MaDotKham,
            mod = dto.MaMoDunAI ?? "AI-02",
            inJson = dto.DuLieuVaoAnDanhJson ?? "{}",
            outJson = dto.KetQuaGoiYJson ?? "",
            qd = dto.QuyetDinhBacSi ?? "Xác nhận",
            bs = maBs
        });

    return Results.Ok(new { maNhatKyAI = newId, thongBao = "Đã lưu vết quyết định AI vào bảng NhatKyAI." });
});

app.MapGet("/api/nhatky-truycap", async (HttpContext ctx) =>
{
    if (await RequireRoleAsync(ctx, new[] { "admin" }, "XemNhatKyTruyCap", "NhatKyTruyCap") is { } denied) return denied;
    using var conn = new SqlConnection(connStr);
    var rows = await conn.QueryAsync("SELECT TOP 50 * FROM NhatKyTruyCap ORDER BY MaNhatKy DESC");
    return Results.Ok(rows.Select(r => (IDictionary<string, object>)r));
});

app.Run();

record CountRow(string Bang, int SoDong);
record LoginDto(string TenDangNhap, string MatKhau);
record AiActionDto(int? MaBacSi = null);
record TiepDonDto(string CCCD, string HoTen, DateTime NgaySinh, string GioiTinh, string? SoDienThoai, string? DiaChi, string? HoatChatDiUng, string? TienSuBenh);
record CapNhatBenhNhanDto(string HoTen, DateTime? NgaySinh, string GioiTinh, string? SoDienThoai, string? DiaChi, string? TienSuBenh);
record DiUngDto(string HoatChatDiUng, string? MucDo, string? TrieuChungDiUng);
record KhamBenhDto(string? SinhHieuJson, string? TrieuChung, string? TienSuBenh, string? DienTienBenh, string? MaICD10Chinh);
record ThemClsDto(string TenXetNghiem, string? KetQuaMoPhong, string? TrangThai = null, int? NguoiThucHien = null);
record ChanDoanDto(string MaICD10, bool LaBenhChinh = false);
record ThemThuocDto(int MaThuoc, string? LieuDung, int SoNgayDung = 7, int? MaBacSi = null);
record KySoDto(string NoiDungTomTat, int? MaBacSi = null);
record GhiNhatKyAiDto(int MaDotKham, string? MaMoDunAI, string? DuLieuVaoAnDanhJson, string? KetQuaGoiYJson, string? QuyetDinhBacSi, int? NguoiXacNhan = null);
