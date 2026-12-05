(function () {
    const g = (o, k) => (o ? (o[k] ?? o[k[0].toLowerCase() + k.slice(1)] ?? '') : '');
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const fmtDate = (d) => (d ? String(d).slice(0, 10) : '');
    const fmtTime = (d) => (d ? String(d).replace('T', ' ').slice(0, 19) : '');

    let state = { benhNhan: [], dotKham: [], icd10: [], thuoc: [], nhatKyAI: [], nhatKyTC: [], donTam: [] };

    // 1. Chèn CSS gọn cho bảng điều khiển SQL Live
    const style = document.createElement('style');
    style.textContent = `
    #hisLiveFab{position:fixed;right:20px;bottom:20px;z-index:9998;background:#0f4c81;color:#fff;border:none;border-radius:999px;padding:12px 18px;font:600 14px/1.2 system-ui,sans-serif;box-shadow:0 8px 24px rgba(15,76,129,.35);cursor:pointer;display:flex;align-items:center;gap:8px}
    #hisLiveFab:hover{background:#0b3b65}
    #hisLiveFab .dot{width:10px;height:10px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 3px rgba(34,197,94,.28)}
    #hisLiveOverlay{position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,.6);display:none;align-items:center;justify-content:center;padding:16px;font-family:system-ui,sans-serif}
    #hisLiveOverlay.open{display:flex}
    .hl-modal{background:#fff;color:#0f172a;width:min(1120px,96vw);height:min(88vh,820px);border-radius:14px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 20px 50px rgba(0,0,0,.3)}
    .hl-head{background:#0f4c81;color:#fff;padding:14px 20px;display:flex;align-items:center;justify-content:space-between}
    .hl-head h3{margin:0;font-size:16px}
    .hl-head small{opacity:.85;font-size:12px}
    .hl-close{background:rgba(255,255,255,.15);color:#fff;border:none;border-radius:8px;padding:6px 12px;cursor:pointer;font-weight:600}
    .hl-tabs{display:flex;gap:6px;padding:10px 16px;background:#f1f5f9;border-bottom:1px solid #cbd5e1;flex-wrap:wrap}
    .hl-tab{border:none;background:#fff;color:#334155;padding:8px 14px;border-radius:8px;cursor:pointer;font-weight:600;font-size:13px;border:1px solid #cbd5e1}
    .hl-tab.active{background:#0f4c81;color:#fff;border-color:#0f4c81}
    .hl-body{flex:1;overflow:auto;padding:16px 20px}
    .hl-pane{display:none}.hl-pane.active{display:block}
    .hl-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px;margin-bottom:12px}
    .hl-field{display:flex;flex-direction:column;gap:4px;font-size:13px}
    .hl-field label{font-weight:600;color:#334155}
    .hl-field input,.hl-field select,.hl-field textarea{padding:8px 10px;border:1px solid #cbd5e1;border-radius:8px;font:inherit;width:100%;box-sizing:border-box}
    .hl-btn{background:#0d9488;color:#fff;border:none;border-radius:8px;padding:9px 15px;font-weight:600;cursor:pointer;font-size:13px}
    .hl-btn:hover{background:#0f766e}
    .hl-btn.primary{background:#0f4c81}.hl-btn.danger{background:#dc2626}.hl-btn.gray{background:#475569}
    .hl-table{width:100%;border-collapse:collapse;font-size:13px;margin-top:10px}
    .hl-table th,.hl-table td{border:1px solid #e2e8f0;padding:8px 10px;text-align:left;vertical-align:top}
    .hl-table th{background:#f8fafc;color:#1e293b;font-weight:700}
    .hl-badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700}
    .hl-badge.ok{background:#dcfce7;color:#166534}.hl-badge.warn{background:#fef3c7;color:#92400e}.hl-badge.err{background:#fee2e2;color:#991b1b}
    .hl-msg{padding:10px 12px;border-radius:8px;margin:10px 0;font-size:13px;display:none}
    .hl-msg.show{display:block}.hl-msg.ok{background:#dcfce7;color:#14532d;border:1px solid #86efac}
    .hl-msg.err{background:#fee2e2;color:#7f1d1d;border:1px solid #fca5a5}
    .hl-card{border:1px solid #e2e8f0;border-radius:10px;padding:14px;margin-bottom:14px;background:#f8fafc}
  `;
    document.head.appendChild(style);

    // 2. Tạo nút nổi và khung giao diện SQL Live
    const fab = document.createElement('button');
    fab.id = 'hisLiveFab';
    fab.innerHTML = `<span class="dot"></span><span>SQL Live · HIS_AI_DB</span><span id="hlFabCount" style="background:rgba(255,255,255,.2);padding:2px 8px;border-radius:99px;font-size:12px">...</span>`;
    document.body.appendChild(fab);

    const overlay = document.createElement('div');
    overlay.id = 'hisLiveOverlay';
    overlay.innerHTML = `
    <div class="hl-modal">
      <div class="hl-head">
        <div>
          <h3>MedAI HIS — Bảng điều khiển dữ liệu thật (SQL Server: HIS_AI_DB)</h3>
          <small>Mọi thao tác thêm, khám, kê đơn, ký số được ghi trực tiếp vào 17 bảng SQL Server</small>
        </div>
        <div style="display:flex;gap:8px">
          <button class="hl-close" id="hlReloadBtn">Tải lại SQL</button>
          <button class="hl-close" id="hlCloseBtn">Đóng ✕</button>
        </div>
      </div>
      <div class="hl-tabs">
        <button class="hl-tab active" data-pane="p-tiepdon">1. Tiếp đón & Bệnh nhân</button>
        <button class="hl-tab" data-pane="p-khambenh">2. Khám bệnh & ICD-10</button>
        <button class="hl-tab" data-pane="p-kedon">3. Kê đơn & Cảnh báo</button>
        <button class="hl-tab" data-pane="p-kyso">4. Ký số SHA-256 & Khóa</button>
        <button class="hl-tab" data-pane="p-nhatky">5. Nhật ký AI & Truy cập</button>
      </div>
      <div class="hl-body">
        <div id="hlAlert" class="hl-msg"></div>

        <!-- TAB 1: TIẾP ĐÓN -->
        <div id="p-tiepdon" class="hl-pane active">
          <div class="hl-card">
            <h4 style="margin:0 0 10px">Tiếp đón bệnh nhân mới (tự động băm CCCD & tạo Đợt khám)</h4>
            <div class="hl-grid">
              <div class="hl-field"><label>Họ và tên *</label><input id="tdHoTen" placeholder="VD: Phạm Thị Hoa"></div>
              <div class="hl-field"><label>Số CCCD (12 số) *</label><input id="tdCccd" placeholder="VD: 092195001122"></div>
              <div class="hl-field"><label>Ngày sinh *</label><input id="tdNgaySinh" type="date" value="1990-05-15"></div>
              <div class="hl-field"><label>Giới tính</label><select id="tdGioiTinh"><option>Nam</option><option>Nữ</option></select></div>
              <div class="hl-field"><label>Số điện thoại</label><input id="tdSdt" placeholder="0909123456"></div>
              <div class="hl-field"><label>Địa chỉ</label><input id="tdDiaChi" placeholder="Ninh Kiều, Cần Thơ"></div>
              <div class="hl-field"><label>Hoạt chất dị ứng (nếu có)</label><input id="tdDiUng" placeholder="VD: Amoxicillin, Aspirin"></div>
            </div>
            <button class="hl-btn primary" id="btnLuuTiepDon">+ Lưu tiếp đón vào SQL Server</button>
          </div>
          <h4 style="margin:6px 0">Danh sách Bệnh nhân thật trong bảng <code>BenhNhan</code></h4>
          <table class="hl-table">
            <thead><tr><th>Mã BN</th><th>Họ tên</th><th>Ngày sinh</th><th>Giới tính</th><th>SĐT</th><th>Địa chỉ</th><th>Dị ứng</th></tr></thead>
            <tbody id="tbBenhNhan"></tbody>
          </table>
        </div>

        <!-- TAB 2: KHÁM BỆNH -->
        <div id="p-khambenh" class="hl-pane">
          <div class="hl-card">
            <div class="hl-field" style="margin-bottom:10px">
              <label>Chọn Đợt khám (dữ liệu thật từ <code>DotKham</code>)</label>
              <select id="kbDotKham"></select>
            </div>
            <div id="kbInfo" style="margin-bottom:10px;font-size:13px"></div>
            <div class="hl-grid">
              <div class="hl-field"><label>Huyết áp (mmHg)</label><input id="kbHA" placeholder="120/80"></div>
              <div class="hl-field"><label>Mạch (lần/phút)</label><input id="kbMach" type="number" placeholder="80"></div>
              <div class="hl-field"><label>Nhiệt độ (°C)</label><input id="kbNhiet" type="number" step="0.1" placeholder="36.8"></div>
              <div class="hl-field"><label>SpO2 (%)</label><input id="kbSpo2" type="number" placeholder="98"></div>
            </div>
            <div class="hl-grid">
              <div class="hl-field"><label>Triệu chứng lâm sàng *</label><textarea id="kbTrieuChung" rows="2"></textarea></div>
              <div class="hl-field"><label>Tiền sử bệnh</label><textarea id="kbTienSu" rows="2"></textarea></div>
              <div class="hl-field"><label>Diễn tiến bệnh</label><textarea id="kbDienTien" rows="2"></textarea></div>
            </div>
            <div class="hl-field" style="max-width:460px;margin-bottom:12px">
              <label>Chẩn đoán chính (Mã ICD-10 từ <code>DanhMucICD10</code>)</label>
              <select id="kbIcd10"></select>
            </div>
            <button class="hl-btn primary" id="btnLuuKham">Lưu Ghi chú lâm sàng & Chẩn đoán</button>
          </div>
        </div>

        <!-- TAB 3: KÊ ĐƠN & CẢNH BÁO -->
        <div id="p-kedon" class="hl-pane">
          <div class="hl-card">
            <div class="hl-field" style="margin-bottom:10px">
              <label>Chọn Đợt khám cần kê đơn</label>
              <select id="kdDotKham"></select>
            </div>
            <div id="kdDiUngHint" style="margin-bottom:10px;font-size:13px"></div>
            <div class="hl-grid">
              <div class="hl-field"><label>Chọn thuốc (<code>DanhMucThuoc</code>)</label><select id="kdThuoc"></select></div>
              <div class="hl-field"><label>Liều dùng</label><input id="kdLieu" value="Uống 1 viên x 2 lần/ngày sau ăn"></div>
              <div class="hl-field"><label>Số ngày dùng</label><input id="kdNgay" type="number" value="7" min="1"></div>
            </div>
            <button class="hl-btn gray" id="btnThemThuoc">+ Thêm thuốc vào đơn tạm</button>
            <table class="hl-table">
              <thead><tr><th>Thuốc</th><th>Hoạt chất</th><th>Liều dùng</th><th>Số ngày</th><th>Xóa</th></tr></thead>
              <tbody id="tbDonTam"></tbody>
            </table>
            <div style="margin-top:12px">
              <button class="hl-btn primary" id="btnLuuDon">Lưu đơn thuốc & Kiểm tra Dị ứng / Tương tác SQL</button>
            </div>
            <div id="kdCanhBaoBox" class="hl-msg err" style="margin-top:12px"></div>
          </div>
        </div>

        <!-- TAB 4: KÝ SỐ SHA-256 -->
        <div id="p-kyso" class="hl-pane">
          <div class="hl-card">
            <div class="hl-field" style="margin-bottom:10px">
              <label>Chọn Đợt khám để ký số thử nghiệm & khóa hồ sơ (<code>HoSoBenhAn</code>)</label>
              <select id="ksDotKham"></select>
            </div>
            <div class="hl-field" style="margin-bottom:10px">
              <label>Nội dung tóm tắt Hồ sơ bệnh án</label>
              <textarea id="ksTomTat" rows="4"></textarea>
            </div>
            <button class="hl-btn danger" id="btnKySo">Ký số SHA-256 & Khóa vĩnh viễn hồ sơ</button>
            <div id="ksResult" style="margin-top:12px;font-size:13px;word-break:break-all"></div>
          </div>
        </div>

        <!-- TAB 5: NHẬT KÝ -->
        <div id="p-nhatky" class="hl-pane">
          <h4 style="margin:4px 0">Nhật ký AI (<code>NhatKyAI</code> — Human-in-the-Loop)</h4>
          <table class="hl-table">
            <thead><tr><th>ID</th><th>Đợt khám</th><th>Mô-đun</th><th>Dữ liệu ẩn danh</th><th>Gợi ý AI</th><th>Quyết định BS</th><th>Thời gian</th></tr></thead>
            <tbody id="tbNhatKyAI"></tbody>
          </table>
          <h4 style="margin:16px 0 4px">Nhật ký truy cập hệ thống (<code>NhatKyTruyCap</code>)</h4>
          <table class="hl-table">
            <thead><tr><th>ID</th><th>Vai trò</th><th>Hành động</th><th>Bảng</th><th>Mã bản ghi</th><th>IP</th><th>Thời gian</th></tr></thead>
            <tbody id="tbNhatKyTC"></tbody>
          </table>
        </div>
      </div>
    </div>`;
    document.body.appendChild(overlay);

    function showMsg(text, ok = true) {
        const el = document.getElementById('hlAlert');
        el.className = 'hl-msg show ' + (ok ? 'ok' : 'err');
        el.textContent = text;
    }

    async function loadAll() {
        try {
            const [bn, dk, dm, ai, tc] = await Promise.all([
                fetch('/api/benhnhan').then((r) => r.json()),
                fetch('/api/dotkham').then((r) => r.json()),
                fetch('/api/danhmuc').then((r) => r.json()),
                fetch('/api/nhatky-ai').then((r) => r.json()),
                fetch('/api/nhatky-truycap').then((r) => r.json()),
            ]);
            state.benhNhan = bn || [];
            state.dotKham = dk || [];
            state.icd10 = dm.icd10 || [];
            state.thuoc = dm.thuoc || [];
            state.nhatKyAI = ai || [];
            state.nhatKyTC = tc || [];

            document.getElementById('hlFabCount').textContent = `${state.benhNhan.length} BN`;
            renderAll();
        } catch (e) {
            showMsg('Không gọi được API backend: ' + e.message, false);
        }
    }

    function renderAll() {
        // Tab 1
        document.getElementById('tbBenhNhan').innerHTML = state.benhNhan.map((b) => `
      <tr>
        <td>#${esc(g(b, 'MaBenhNhan'))}</td>
        <td><strong>${esc(g(b, 'HoTen'))}</strong></td>
        <td>${esc(fmtDate(g(b, 'NgaySinh')))}</td>
        <td>${esc(g(b, 'GioiTinh'))}</td>
        <td>${esc(g(b, 'SoDienThoai'))}</td>
        <td>${esc(g(b, 'DiaChi'))}</td>
        <td>${g(b, 'DiUng') && g(b, 'DiUng') !== 'Không' ? `<span class="hl-badge err">${esc(g(b, 'DiUng'))}</span>` : 'Không'}</td>
      </tr>`).join('');

        // Dropdown Đợt khám dùng chung cho Tab 2, 3, 4
        const dkOpts = state.dotKham.map((d) => {
            const locked = g(d, 'DaKhoa') === true ? ' [ĐÃ KHÓA]' : '';
            return `<option value="${g(d, 'MaDotKham')}">ĐK #${g(d, 'MaDotKham')} — ${esc(g(d, 'HoTen'))} (${esc(g(d, 'TrangThai'))})${locked}</option>`;
        }).join('');
        ['kbDotKham', 'kdDotKham', 'ksDotKham'].forEach((id) => {
            const sel = document.getElementById(id);
            const prev = sel.value;
            sel.innerHTML = dkOpts;
            if (prev) sel.value = prev;
        });

        // Dropdown ICD-10 & Thuốc
        document.getElementById('kbIcd10').innerHTML =
            `<option value="">-- Chọn mã ICD-10 --</option>` +
            state.icd10.map((x) => `<option value="${esc(g(x, 'MaICD10'))}">${esc(g(x, 'MaICD10'))} — ${esc(g(x, 'TenBenhTiengViet'))}</option>`).join('');

        document.getElementById('kdThuoc').innerHTML = state.thuoc.map((t) =>
            `<option value="${g(t, 'MaThuoc')}">${esc(g(t, 'TenThuoc'))} (${esc(g(t, 'HoatChat'))})</option>`).join('');

        fillKhamBenh();
        fillKeDonHint();
        fillKySo();
        renderDonTam();

        // Tab 5
        document.getElementById('tbNhatKyAI').innerHTML = state.nhatKyAI.map((n) => `
      <tr>
        <td>${esc(g(n, 'MaNhatKyAI'))}</td><td>#${esc(g(n, 'MaDotKham'))}</td>
        <td><span class="hl-badge warn">${esc(g(n, 'MaMoDunAI'))}</span></td>
        <td style="max-width:220px;word-break:break-word">${esc(g(n, 'DuLieuVaoAnDanhJson'))}</td>
        <td style="max-width:240px;word-break:break-word">${esc(g(n, 'KetQuaGoiYJson'))}</td>
        <td><span class="hl-badge ok">${esc(g(n, 'QuyetDinhBacSi'))}</span></td>
        <td>${esc(fmtTime(g(n, 'ThoiGian')))}</td>
      </tr>`).join('');

        document.getElementById('tbNhatKyTC').innerHTML = state.nhatKyTC.map((n) => `
      <tr>
        <td>${esc(g(n, 'MaNhatKy'))}</td><td>${esc(g(n, 'TenVaiTro'))}</td>
        <td><strong>${esc(g(n, 'HanhDong'))}</strong></td><td>${esc(g(n, 'TenBang'))}</td>
        <td>${esc(g(n, 'MaBanGhi'))}</td><td>${esc(g(n, 'DiaChiIP'))}</td>
        <td>${esc(fmtTime(g(n, 'ThoiGian')))}</td>
      </tr>`).join('');
    }

    function findDk(selectId) {
        const id = Number(document.getElementById(selectId).value);
        return state.dotKham.find((d) => Number(g(d, 'MaDotKham')) === id);
    }

    function fillKhamBenh() {
        const d = findDk('kbDotKham');
        if (!d) return;
        let sh = {};
        try { sh = JSON.parse(g(d, 'SinhHieuJson') || '{}'); } catch { }
        document.getElementById('kbHA').value = sh.huyetAp || '';
        document.getElementById('kbMach').value = sh.mach || '';
        document.getElementById('kbNhiet').value = sh.nhietDo || '';
        document.getElementById('kbSpo2').value = sh.spo2 || '';
        document.getElementById('kbTrieuChung').value = g(d, 'TrieuChung') || '';
        document.getElementById('kbTienSu').value = g(d, 'TienSuBenh') || '';
        document.getElementById('kbDienTien').value = g(d, 'DienTienBenh') || '';
        const firstIcd = String(g(d, 'DanhSachICD10') || '').split(',')[0].trim();
        document.getElementById('kbIcd10').value = firstIcd;

        const locked = g(d, 'DaKhoa') === true;
        const diUng = g(d, 'DiUng') || 'Không';
        document.getElementById('kbInfo').innerHTML =
            `Bác sĩ phụ trách: <strong>${esc(g(d, 'TenBacSi'))}</strong> · Dị ứng: <span class="hl-badge ${diUng !== 'Không' ? 'err' : 'ok'}">${esc(diUng)}</span>` +
            (locked ? ` · <span class="hl-badge err">HỒ SƠ ĐÃ KÝ SỐ & KHÓA</span>` : '');
    }

    function fillKeDonHint() {
        const d = findDk('kdDotKham');
        if (!d) return;
        const diUng = g(d, 'DiUng') || 'Không';
        document.getElementById('kdDiUngHint').innerHTML =
            `Tiền sử dị ứng của <strong>${esc(g(d, 'HoTen'))}</strong>: <span class="hl-badge ${diUng !== 'Không' ? 'err' : 'ok'}">${esc(diUng)}</span> (Thử kê hoạt chất trùng dị ứng hoặc Warfarin + Aspirin để xem cảnh báo từ SQL).`;
    }

    function fillKySo() {
        const d = findDk('ksDotKham');
        if (!d) return;
        document.getElementById('ksTomTat').value =
            g(d, 'NoiDungTomTat') || `BN ${g(d, 'HoTen')} (${g(d, 'GioiTinh')}), triệu chứng: ${g(d, 'TrieuChung') || 'chưa nhập'}. Mã ICD-10: ${g(d, 'DanhSachICD10') || 'chưa chọn'}.`;
        const ck = g(d, 'ChuKySoThuNghiem');
        document.getElementById('ksResult').innerHTML = ck
            ? `<span class="hl-badge ok">ĐÃ KÝ SỐ & KHÓA</span> Chữ ký hiện tại: <code>${esc(ck)}</code>`
            : `<span class="hl-badge warn">CHƯA KÝ SỐ</span> Hồ sơ vẫn đang mở cho phép chỉnh sửa.`;
    }

    function renderDonTam() {
        document.getElementById('tbDonTam').innerHTML = state.donTam.length === 0
            ? `<tr><td colspan="5" style="text-align:center;color:#64748b">Chưa chọn thuốc nào</td></tr>`
            : state.donTam.map((x, i) => `
          <tr>
            <td>${esc(x.ten)}</td><td>${esc(x.hoatChat)}</td><td>${esc(x.lieuDung)}</td><td>${x.soNgayDung} ngày</td>
            <td><button class="hl-btn danger" style="padding:4px 8px" data-rm="${i}">Xóa</button></td>
          </tr>`).join('');
    }

    // Sự kiện đóng mở & chuyển tab
    fab.onclick = () => { overlay.classList.add('open'); loadAll(); };
    document.getElementById('hlCloseBtn').onclick = () => overlay.classList.remove('open');
    document.getElementById('hlReloadBtn').onclick = () => { loadAll(); showMsg('Đã đồng bộ lại dữ liệu mới nhất từ SQL Server.'); };
    overlay.querySelectorAll('.hl-tab').forEach((btn) => {
        btn.onclick = () => {
            overlay.querySelectorAll('.hl-tab,.hl-pane').forEach((e) => e.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById(btn.dataset.pane).classList.add('active');
        };
    });

    document.getElementById('kbDotKham').onchange = fillKhamBenh;
    document.getElementById('kdDotKham').onchange = fillKeDonHint;
    document.getElementById('ksDotKham').onchange = fillKySo;

    // 1. Lưu tiếp đón
    document.getElementById('btnLuuTiepDon').onclick = async () => {
        const body = {
            hoTen: document.getElementById('tdHoTen').value.trim(),
            cccd: document.getElementById('tdCccd').value.trim(),
            ngaySinh: document.getElementById('tdNgaySinh').value || '1990-01-01',
            gioiTinh: document.getElementById('tdGioiTinh').value,
            soDienThoai: document.getElementById('tdSdt').value.trim(),
            diaChi: document.getElementById('tdDiaChi').value.trim(),
            hoatChatDiUng: document.getElementById('tdDiUng').value.trim() || null,
        };
        if (!body.hoTen || !body.cccd) return showMsg('Vui lòng nhập đầy đủ Họ tên và Số CCCD.', false);
        const res = await fetch('/api/benhnhan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) return showMsg(data.thongBao || 'Lỗi khi lưu tiếp đón (có thể trùng CCCD).', false);
        showMsg(`Tiếp đón thành công! Mã BN #${data.maBenhNhan}, Đợt khám #${data.maDotKham} đã lưu vào SQL Server.`);
        ['tdHoTen', 'tdCccd', 'tdSdt', 'tdDiaChi', 'tdDiUng'].forEach((id) => (document.getElementById(id).value = ''));
        await loadAll();
    };

    // 2. Lưu khám bệnh
    document.getElementById('btnLuuKham').onclick = async () => {
        const id = document.getElementById('kbDotKham').value;
        const body = {
            sinhHieuJson: JSON.stringify({
                huyetAp: document.getElementById('kbHA').value.trim(),
                mach: Number(document.getElementById('kbMach').value) || 0,
                nhietDo: Number(document.getElementById('kbNhiet').value) || 0,
                spo2: Number(document.getElementById('kbSpo2').value) || 0,
            }),
            trieuChung: document.getElementById('kbTrieuChung').value.trim(),
            tienSuBenh: document.getElementById('kbTienSu').value.trim(),
            dienTienBenh: document.getElementById('kbDienTien').value.trim(),
            maICD10Chinh: document.getElementById('kbIcd10').value || null,
        };
        const res = await fetch(`/api/dotkham/${id}/khambenh`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const data = await res.json().catch(() => ({}));
        showMsg(data.thongBao || (res.ok ? 'Đã lưu.' : 'Lỗi lưu khám bệnh.'), res.ok);
        if (res.ok) await loadAll();
    };

    // 3. Thêm thuốc & Lưu đơn thuốc
    document.getElementById('btnThemThuoc').onclick = () => {
        const maThuoc = Number(document.getElementById('kdThuoc').value);
        const t = state.thuoc.find((x) => Number(g(x, 'MaThuoc')) === maThuoc);
        if (!t) return;
        state.donTam.push({
            maThuoc,
            ten: g(t, 'TenThuoc'),
            hoatChat: g(t, 'HoatChat'),
            lieuDung: document.getElementById('kdLieu').value.trim() || 'Theo chỉ định',
            soNgayDung: Number(document.getElementById('kdNgay').value) || 7,
        });
        renderDonTam();
    };
    document.getElementById('tbDonTam').onclick = (e) => {
        if (e.target.dataset.rm !== undefined) {
            state.donTam.splice(Number(e.target.dataset.rm), 1);
            renderDonTam();
        }
    };
    document.getElementById('btnLuuDon').onclick = async () => {
        if (state.donTam.length === 0) return showMsg('Hãy bấm "+ Thêm thuốc vào đơn tạm" trước khi lưu.', false);
        const id = document.getElementById('kdDotKham').value;
        const res = await fetch(`/api/dotkham/${id}/donthuoc`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ thuoc: state.donTam.map(({ maThuoc, lieuDung, soNgayDung }) => ({ maThuoc, lieuDung, soNgayDung })) }),
        });
        const data = await res.json().catch(() => ({}));
        const box = document.getElementById('kdCanhBaoBox');
        if (data.canhBao && data.canhBao.length > 0) {
            box.className = 'hl-msg show err';
            box.innerHTML = '<strong>PHÁT HIỆN CẢNH BÁO AN TOÀN TỪ SQL SERVER:</strong><br>' + data.canhBao.map(esc).join('<br>');
        } else {
            box.className = 'hl-msg show ok';
            box.textContent = 'An toàn: Không phát hiện dị ứng hay tương tác thuốc trong CSDL.';
        }
        showMsg(`Đã lưu Đơn thuốc #${data.maDonThuoc} vào SQL Server.`);
        state.donTam = [];
        renderDonTam();
    };

    // 4. Ký số SHA-256 & Khóa hồ sơ
    document.getElementById('btnKySo').onclick = async () => {
        const id = document.getElementById('ksDotKham').value;
        const noiDungTomTat = document.getElementById('ksTomTat').value.trim();
        const res = await fetch(`/api/dotkham/${id}/kyso`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ noiDungTomTat }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
            showMsg('Đã ký số SHA-256 và khóa Hồ sơ bệnh án thành công!');
            await loadAll();
        } else {
            showMsg(data.thongBao || 'Lỗi khi ký số.', false);
        }
    };

    loadAll();
})();