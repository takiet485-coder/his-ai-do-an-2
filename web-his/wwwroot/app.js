/* ==========================================================================
   MedAI HIS — Live SQL Server Client (ASP.NET Core + Dapper + HIS_AI_DB)
   Mọi màn hình đọc & ghi trực tiếp dữ liệu thật từ DESKTOP-L6G453T\SQLEXPRESS
   ========================================================================== */

(function () {
  'use strict';

  const g = (o, k) => (o ? (o[k] ?? o[k[0].toLowerCase() + k.slice(1)] ?? '') : '');

  const SCREEN_TITLES = {
    encounter: 'Khám bệnh & Kê đơn',
    dashboard: 'Tổng quan Phòng khám',
    reception: 'Tiếp đón & Bệnh nhân',
    emr: 'HSBAĐT & Ký số',
    login: 'Phân quyền (3 vai trò)',
    admin: 'Nhật ký AI'
  };

  const DEFAULT_ROLES = [
    {
      id: 'doctor',
      name: 'Bác sĩ khám bệnh',
      maNguoiDung: 1,
      user: 'BS. Tạ Anh Kiệt',
      username: 'bs.kiet',
      avatar: 'TK',
      scope: 'Chuyên môn lâm sàng: Khám bệnh, CLS, ICD-10, Kê đơn thuốc, Duyệt gợi ý AI và Ký số HSBAĐT. KHÔNG tiếp đón hành chính thay Lễ tân và KHÔNG mở Nhật ký kiểm toán của Admin.',
      perms: ['Tổng quan', 'Khám & Kê đơn', 'Duyệt AI', 'Ký số HSBAĐT'],
      deniedPerms: ['Tiếp đón BN', 'Nhật ký AI'],
      allowedScreens: ['dashboard', 'encounter', 'emr', 'login'],
      defaultScreen: 'encounter'
    },
    {
      id: 'receptionist',
      name: 'Nhân viên / Lễ tân',
      maNguoiDung: 4,
      user: 'LT. Trần Ngọc Mai',
      username: 'lt.mai',
      avatar: 'TM',
      scope: 'Chỉ tiếp đón: Tra cứu bệnh nhân, tạo hồ sơ hành chính và khai báo tiền sử dị ứng. KHÔNG được khám bệnh, kê đơn hay ký số.',
      perms: ['Tổng quan', 'Tiếp đón mới', 'Khai báo dị ứng'],
      deniedPerms: ['Khám & Kê đơn', 'Ký số HSBAĐT', 'Nhật ký AI'],
      allowedScreens: ['dashboard', 'reception', 'login'],
      defaultScreen: 'reception'
    },
    {
      id: 'admin',
      name: 'Quản trị viên (Admin)',
      maNguoiDung: 2,
      user: 'Quản trị Hệ thống',
      username: 'admin',
      avatar: 'AD',
      scope: 'Quản trị phân quyền & kiểm toán Nhật ký AI (NhatKyAI). KHÔNG được trực tiếp khám bệnh, kê đơn hay ký số thay bác sĩ.',
      perms: ['Tổng quan', 'Phân quyền', 'Xem NhatKyAI'],
      deniedPerms: ['Tiếp đón BN', 'Khám & Kê đơn', 'Ký số HSBAĐT'],
      allowedScreens: ['dashboard', 'login', 'admin'],
      defaultScreen: 'admin'
    }
  ];

  // Central Live SQL State
  const state = {
    connected: false,
    dbInfo: { server: '', database: '' },
    roles: JSON.parse(JSON.stringify(DEFAULT_ROLES)),
    currentRole: null,
    icd10List: [],
    thuocList: [],
    tuongTacList: [],
    benhNhanList: [],
    diUngList: [],
    dotKhamList: [],
    chanDoanList: [],
    donThuocList: [],
    clsList: [],
    nhatKyAI: [],
    activeDotKhamId: null,
    activePatientId: null,
    isNewPatientMode: false,
    aiAnalysis: null,
    aiLatencyMs: null,
    aiSource: 'FastAPI-ML',
    liveSummaryByDk: {}
  };

  const savedRoleId = sessionStorage.getItem('medai_role_id');
  state.currentRole = state.roles.find((r) => r.id === savedRoleId) || state.roles[0];

  // ---------- 1. TIỆN ÍCH ----------
  function esc(str) {
    return String(str ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function fmtDate(d) {
    if (!d) return '';
    return String(d).slice(0, 10);
  }

  function fmtDateTime(d) {
    if (!d) return '';
    return String(d).replace('T', ' ').slice(0, 16);
  }

  function calcAge(dob) {
    if (!dob) return '';
    const year = Number(String(dob).slice(0, 4));
    if (!year) return '';
    return `${new Date().getFullYear() - year} tuổi`;
  }

  function getInitials(name) {
    const parts = (name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'BN';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function stripAes(raw) {
    return String(raw || '').replace(/^AES:/i, '');
  }

  function showToast(message, type) {
    const container = document.getElementById('toastContainer');
    const toast = document.createElement('div');
    toast.className = 'toast' + (type ? ' toast-' + type : '');
    toast.textContent = message;
    container.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.25s ease';
      setTimeout(() => toast.remove(), 250);
    }, 3400);
  }

  async function apiFetch(url, options = {}) {
    const headers = Object.assign(
      {
        'X-User-Id': String(state.currentRole?.maNguoiDung || 1),
        'X-User-Role': state.currentRole?.id || 'doctor'
      },
      options.headers || {}
    );
    const res = await fetch(url, { ...options, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.thongBao || `Lỗi máy chủ (${res.status})`);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  // ---------- 2. ĐỒNG BỘ DỮ LIỆU TỪ SQL SERVER ----------
  async function refreshFromSql(silent = true) {
    try {
      const data = await apiFetch('/api/bootstrap');
      state.connected = true;
      state.dbInfo = data.db || { server: 'SQLEXPRESS', database: 'HIS_AI_DB' };
      state.icd10List = data.danhMuc?.icd10 || [];
      state.thuocList = data.danhMuc?.thuoc || [];
      state.tuongTacList = data.danhMuc?.tuongTac || [];
      state.benhNhanList = data.benhNhan || [];
      state.diUngList = data.diUng || [];
      state.dotKhamList = data.dotKham || [];
      state.chanDoanList = data.chanDoan || [];
      state.donThuocList = data.donThuoc || [];
      state.clsList = data.cls || [];
      state.nhatKyAI = data.nhatKyAI || [];

      // Cập nhật tên tài khoản thật từ NguoiDung SQL
      const users = data.nguoiDung || [];
      const uDoc = users.find((u) => g(u, 'TenDangNhap') === 'bs.kiet') || users[0];
      const uRec = users.find((u) => g(u, 'TenDangNhap') === 'lt.mai');
      const uAdm = users.find((u) => g(u, 'TenDangNhap') === 'admin');
      if (uDoc) {
        state.roles[0].maNguoiDung = Number(g(uDoc, 'MaNguoiDung'));
        state.roles[0].user = g(uDoc, 'HoTen');
        state.roles[0].username = g(uDoc, 'TenDangNhap');
        state.roles[0].avatar = getInitials(g(uDoc, 'HoTen'));
      }
      if (uRec) {
        state.roles[1].maNguoiDung = Number(g(uRec, 'MaNguoiDung'));
        state.roles[1].user = g(uRec, 'HoTen');
        state.roles[1].username = g(uRec, 'TenDangNhap');
        state.roles[1].avatar = getInitials(g(uRec, 'HoTen'));
      }
      if (uAdm) {
        state.roles[2].maNguoiDung = Number(g(uAdm, 'MaNguoiDung'));
        state.roles[2].user = g(uAdm, 'HoTen');
        state.roles[2].username = g(uAdm, 'TenDangNhap');
        state.roles[2].avatar = getInitials(g(uAdm, 'HoTen'));
      }

      // Chọn đợt khám mặc định
      if (!state.activeDotKhamId || !state.dotKhamList.some((d) => Number(g(d, 'MaDotKham')) === state.activeDotKhamId)) {
        state.activeDotKhamId = state.dotKhamList.length ? Number(g(state.dotKhamList[0], 'MaDotKham')) : null;
      }
      if (!state.isNewPatientMode && (!state.activePatientId || !state.benhNhanList.some((b) => Number(g(b, 'MaBenhNhan')) === state.activePatientId))) {
        state.activePatientId = state.benhNhanList.length ? Number(g(state.benhNhanList[0], 'MaBenhNhan')) : null;
      }

      updateSqlBadges(true);
      renderAll();
      if (!silent) showToast(`Đã đồng bộ dữ liệu thật từ SQL Server (${state.dbInfo.database})`, 'success');
    } catch (err) {
      state.connected = false;
      updateSqlBadges(false, err.message);
      showToast('Không thể kết nối API SQL Server: ' + err.message, 'danger');
    }
  }

  function updateSqlBadges(ok, errMsg) {
    const dot = document.getElementById('sqlStatusDot');
    const txt = document.getElementById('sqlStatusText');
    const sub = document.getElementById('sidebarSqlSub');
    if (ok) {
      dot.style.background = '#10B981';
      txt.textContent = `SQL: ${state.dbInfo.database || 'HIS_AI_DB'}`;
      sub.textContent = `${state.dbInfo.database || 'HIS_AI_DB'} • Đã kết nối`;
    } else {
      dot.style.background = '#EF4444';
      txt.textContent = 'SQL: Mất kết nối';
      sub.textContent = errMsg ? 'Lỗi kết nối SQL' : 'Chưa kết nối SQL';
    }
  }

  // ---------- 3. TRỢ GIÚP LẤY DỮ LIỆU ĐỢT KHÁM HIỆN TẠI ----------
  function getActiveEncounter() {
    return state.dotKhamList.find((d) => Number(g(d, 'MaDotKham')) === state.activeDotKhamId) || null;
  }

  function getAllergiesByPatient(maBenhNhan) {
    return state.diUngList.filter((a) => Number(g(a, 'MaBenhNhan')) === Number(maBenhNhan));
  }

  function getIcdsByEncounter(maDotKham) {
    return state.chanDoanList.filter((c) => Number(g(c, 'MaDotKham')) === Number(maDotKham));
  }

  function getRxByEncounter(maDotKham) {
    return state.donThuocList.filter((r) => Number(g(r, 'MaDotKham')) === Number(maDotKham));
  }

  function getClsByEncounter(maDotKham) {
    return state.clsList.filter((c) => Number(g(c, 'MaDotKham')) === Number(maDotKham));
  }

  function findInteractionsForEncounter(maDotKham) {
    const rx = getRxByEncounter(maDotKham);
    const activeSet = rx.map((r) => String(g(r, 'HoatChat') || '').toLowerCase());
    return state.tuongTacList.filter((tt) => {
      const a = String(g(tt, 'HoatChatA') || '').toLowerCase();
      const b = String(g(tt, 'HoatChatB') || '').toLowerCase();
      return activeSet.includes(a) && activeSet.includes(b);
    });
  }

  // Gợi ý Top-3 ICD-10 dựa theo DanhMucICD10 thực tế trong SQL và triệu chứng
  function buildAiIcdSuggestions(enc) {
    const text = `${g(enc, 'TrieuChung')} ${g(enc, 'TienSuBenh')} ${g(enc, 'DienTienBenh')}`.toLowerCase();
    const isResp = /ho|sốt|phổi|họng|đờm|khó thở/.test(text);
    const preferredCodes = isResp ? ['J18.9', 'J20.9', 'J06.9'] : ['I10', 'E11', 'I48'];
    const confidences = [91, 74, 52];
    const barClasses = ['bar-teal', 'bar-blue', 'bar-purple'];

    return preferredCodes.map((code, idx) => {
      const found = state.icd10List.find((x) => g(x, 'MaICD10') === code);
      return {
        code,
        name: found ? g(found, 'TenBenhTiengViet') : code,
        confidence: confidences[idx],
        barClass: barClasses[idx]
      };
    });
  }

  // ---------- 4. ĐIỀU HƯỚNG & KIỂM SOÁT PHÂN QUYỀN RBAC ----------
  function canAccessScreen(screenId) {
    const allowed = state.currentRole?.allowedScreens || ['dashboard', 'login'];
    return allowed.includes(screenId);
  }

  function updateSidebarRbacLocks() {
    document.querySelectorAll('.nav-item[data-screen]').forEach((btn) => {
      const sc = btn.dataset.screen;
      const allowed = canAccessScreen(sc);
      btn.classList.toggle('nav-locked', !allowed);
      btn.title = allowed
        ? SCREEN_TITLES[sc] || ''
        : `Bị khóa (RBAC): Vai trò "${state.currentRole.name}" không có quyền vào "${SCREEN_TITLES[sc]}"`;

      let lockBadge = btn.querySelector('.nav-lock-icon');
      if (!allowed && !lockBadge) {
        lockBadge = document.createElement('span');
        lockBadge.className = 'nav-lock-icon';
        lockBadge.textContent = '🔒';
        btn.appendChild(lockBadge);
      } else if (allowed && lockBadge) {
        lockBadge.remove();
      }
    });

    // Cập nhật nút trên header Dashboard theo đúng quyền
    const dashReceptionBtn = document.querySelector('#screen-dashboard [data-go-screen="reception"]');
    const dashEncounterBtn = document.querySelector('#screen-dashboard [data-go-screen="encounter"]');
    if (dashReceptionBtn) {
      const canRec = canAccessScreen('reception');
      dashReceptionBtn.classList.toggle('btn-rbac-locked', !canRec);
      dashReceptionBtn.title = canRec
        ? 'Tiếp đón bệnh nhân mới'
        : 'Bị chặn (RBAC): Chỉ Nhân viên / Lễ tân mới có quyền tiếp đón bệnh nhân';
    }
    if (dashEncounterBtn) {
      const canEnc = canAccessScreen('encounter');
      dashEncounterBtn.classList.toggle('btn-rbac-locked', !canEnc);
      dashEncounterBtn.title = canEnc ? 'Mở màn hình khám bệnh' : 'Bị chặn (RBAC): Chỉ Bác sĩ mới được khám bệnh & kê đơn';
    }
  }

  function triggerShake(el) {
    if (!el) return;
    el.classList.remove('rbac-shake');
    void el.offsetWidth;
    el.classList.add('rbac-shake');
  }

  function switchScreen(screenId, triggerEl) {
    if (!canAccessScreen(screenId)) {
      triggerShake(triggerEl || document.querySelector(`.nav-item[data-screen="${screenId}"]`));
      showToast(
        `Bị chặn (RBAC): Vai trò "${state.currentRole.name}" không có quyền truy cập "${SCREEN_TITLES[screenId] || screenId}"!`,
        'danger'
      );
      return false;
    }
    document.querySelectorAll('.screen').forEach((el) => {
      el.classList.toggle('active', el.id === 'screen-' + screenId);
    });
    document.querySelectorAll('.nav-item[data-screen]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.screen === screenId);
    });
    const enc = getActiveEncounter();
    const suffix = screenId === 'encounter' && enc ? ` (#DK-${g(enc, 'MaDotKham')})` : '';
    document.getElementById('topbarBreadcrumb').textContent = (SCREEN_TITLES[screenId] || '') + suffix;
    if (screenId === 'emr') renderEmr();
    return true;
  }

  function switchEncounterTab(tabId) {
    document.querySelectorAll('.tab-btn[data-tab]').forEach((btn) => {
      const active = btn.dataset.tab === tabId;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === 'tab-' + tabId);
    });
  }

  // ---------- 5. RENDER TẤT CẢ MÀN HÌNH ----------
  function renderAll() {
    applyRole(state.currentRole.id, false);
    renderCatalogDropdowns();
    renderEncounter();
    renderDashboard();
    renderReception();
    renderEmr();
    renderAiLogs();
  }

  function renderCatalogDropdowns() {
    const icdOpts = `<option value="">-- Chọn mã bệnh từ DanhMucICD10 (${state.icd10List.length} mã) --</option>` +
      state.icd10List.map((i) => `<option value="${esc(g(i, 'MaICD10'))}">${esc(g(i, 'MaICD10'))} — ${esc(g(i, 'TenBenhTiengViet'))}</option>`).join('');
    document.getElementById('quickIcdSelect').innerHTML = icdOpts;
    document.getElementById('fullIcdSelect').innerHTML = icdOpts;

    const drugOpts = `<option value="">-- Chọn thuốc từ DanhMucThuoc (${state.thuocList.length} thuốc) --</option>` +
      state.thuocList.map((t) => `<option value="${g(t, 'MaThuoc')}">${esc(g(t, 'TenThuoc'))} (${esc(g(t, 'HoatChat'))})</option>`).join('');
    document.getElementById('rxAddSelect').innerHTML = drugOpts;
  }

  function renderEncounter() {
    const sel = document.getElementById('encSwitchSelect');
    sel.innerHTML = state.dotKhamList.map((d) => {
      const id = g(d, 'MaDotKham');
      const lock = g(d, 'DaKhoa') ? ' [Đã khóa]' : '';
      return `<option value="${id}">#DK-${id} • ${esc(g(d, 'HoTen'))}${lock}</option>`;
    }).join('');
    if (state.activeDotKhamId) sel.value = String(state.activeDotKhamId);

    const enc = getActiveEncounter();
    if (!enc) return;

    const dkId = Number(g(enc, 'MaDotKham'));
    const bnId = Number(g(enc, 'MaBenhNhan'));
    const isLocked = Boolean(g(enc, 'DaKhoa'));

    document.getElementById('encCodePill').textContent = `#DK-${dkId}`;
    document.getElementById('encMetaLine').textContent = `${g(enc, 'LoaiHinh') || 'Ngoại trú'} • ${fmtDateTime(g(enc, 'NgayVao'))}`;
    document.getElementById('encPatientName').textContent = g(enc, 'HoTen');
    document.getElementById('encPatientMeta').textContent = `${g(enc, 'GioiTinh')}, ${calcAge(g(enc, 'NgaySinh'))} • BN-${bnId} • SĐT: ${g(enc, 'SoDienThoai') || '—'}`;
    document.getElementById('encPatientHistory').textContent = g(enc, 'TienSuBenh') || 'Chưa ghi nhận tiền sử bệnh nền';
    document.getElementById('aiPseudoIdChip').textContent = `PID-${String(bnId).padStart(4, '0')}`;

    const badge = document.getElementById('encounterStatusBadge');
    badge.innerHTML = `<span class="dot-emerald"></span><span>${isLocked ? 'Đã ký khóa' : (g(enc, 'TrangThai') || 'Đang khám')}</span>`;

    const sideBadge = document.getElementById('sidebarEmrBadge');
    sideBadge.textContent = isLocked ? 'Đã ký' : 'Chờ ký';
    sideBadge.classList.toggle('signed', isLocked);

    // Dị ứng từ DiUngBenhNhan SQL
    const allergies = getAllergiesByPatient(bnId);
    const chip = document.getElementById('encAllergyChip');
    if (allergies.length > 0) {
      chip.classList.remove('hidden');
      document.getElementById('encAllergyText').textContent = 'Dị ứng: ' + allergies.map((a) => g(a, 'HoatChatDiUng')).join(', ');
    } else {
      chip.classList.add('hidden');
    }

    // Sinh hiệu từ GhiChuLamSang.SinhHieuJson (chỉnh sửa trực tiếp)
    let sh = {};
    try { sh = JSON.parse(g(enc, 'SinhHieuJson') || '{}'); } catch {}
    document.getElementById('vitalTemp').value = sh.nhietDo ?? '36.8';
    document.getElementById('vitalBp').value = sh.huyetAp ?? '120/80';
    document.getElementById('vitalHr').value = sh.mach ?? '80';
    document.getElementById('vitalSpo2').value = sh.spo2 ?? '98';
    document.getElementById('vitalRr').value = sh.nhipTho ?? '20';
    syncLivingVitals();

    document.getElementById('symptomChief').value = g(enc, 'TrieuChung') || '';
    document.getElementById('symptomExam').value = g(enc, 'DienTienBenh') || '';

    // Cận lâm sàng từ ChiDinhCLS
    const clsRows = getClsByEncounter(dkId);
    document.getElementById('labsTableBody').innerHTML = clsRows.length
      ? clsRows.map((c) => {
          const st = g(c, 'TrangThai');
          const cls = /tăng|bất thường|cao/i.test(st) ? 'badge-danger' : /cận|chờ/i.test(st) ? 'badge-warning' : 'badge-success';
          return `
            <tr>
              <td><strong>${esc(g(c, 'TenXetNghiem'))}</strong></td>
              <td>${esc(g(c, 'KetQuaMoPhong'))}</td>
              <td><span class="badge ${cls}">${esc(st)}</span></td>
            </tr>
          `;
        }).join('')
      : `<tr><td colspan="3" style="text-align:center;color:var(--text-muted);padding:20px;">Đợt khám #DK-${dkId} chưa có chỉ định cận lâm sàng trong SQL.</td></tr>`;

    // Chẩn đoán ICD-10 từ ChanDoan
    const icds = getIcdsByEncounter(dkId);
    const icdHtml = icds.length
      ? icds.map((item) => `
          <span class="icd-tag ${g(item, 'LaBenhChinh') ? '' : 'from-ai'}">
            <span class="icd-tag-code">${esc(g(item, 'MaICD10'))}</span>
            <span>${esc(g(item, 'TenBenhTiengViet'))}</span>
            <button type="button" class="icd-tag-remove" data-remove-icd="${esc(g(item, 'MaICD10'))}" title="Xóa khỏi SQL">&times;</button>
          </span>
        `).join('')
      : '<span class="text-xs text-muted">Chưa có mã chẩn đoán ICD-10 trong SQL.</span>';

    document.getElementById('quickSelectedIcdList').innerHTML = icdHtml;
    document.getElementById('fullSelectedIcdList').innerHTML = icdHtml;

    document.querySelectorAll('[data-remove-icd]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const code = btn.dataset.removeIcd;
          await apiFetch(`/api/dotkham/${dkId}/chandoan/${encodeURIComponent(code)}`, { method: 'DELETE' });
          showToast(`Đã xóa mã ${code} khỏi SQL Server.`, 'warning');
          await refreshFromSql();
        } catch (err) {
          showToast(err.message, 'danger');
        }
      });
    });

    // Render AI Panel từ kết quả FastAPI ML (hoặc gọi API nếu chưa có)
    renderAiPanel(dkId, icds, allergies);
  }

  async function runLiveAiAnalysis(dkId, bypassCache = false, showNotice = false) {
    if (!dkId) return;
    const badge = document.getElementById('aiLatencyBadge');
    const aiPanel = document.querySelector('.ai-panel');
    if (badge) badge.textContent = 'Đang phân tích...';
    if (aiPanel) aiPanel.classList.add('is-analyzing');
    try {
      const res = await apiFetch(`/api/ai/analyze/${dkId}?bypassCache=${bypassCache ? 'true' : 'false'}`, {
        method: 'POST'
      });
      state.aiSource = res.source || 'FastAPI-ML';
      state.aiLatencyMs = res.totalLatencyMs ?? 0;
      state.aiAnalysis = { dkId, ...(res.data || {}) };

      if (badge) {
        const tag = res.source === 'FastAPI-ML' ? (res.data?.from_cache ? 'Cache' : 'FastAPI') : 'Fallback';
        badge.textContent = `${tag} • ${state.aiLatencyMs}ms`;
      }
      const enc = getActiveEncounter();
      if (enc && Number(g(enc, 'MaDotKham')) === dkId) {
        renderAiPanel(dkId, getIcdsByEncounter(dkId), getAllergiesByPatient(Number(g(enc, 'MaBenhNhan'))));
      }
      if (showNotice) {
        showToast(`AI (${state.aiSource}) đã phân tích xong trong ${state.aiLatencyMs}ms!`, 'success');
      }
    } catch (err) {
      if (badge) badge.textContent = 'AI Offline';
      if (showNotice) showToast('Lỗi gọi dịch vụ AI: ' + err.message, 'warning');
    } finally {
      if (aiPanel) setTimeout(() => aiPanel.classList.remove('is-analyzing'), 220);
    }
  }

  function renderAiPanel(dkId, icds, allergies) {
    const enc = getActiveEncounter();
    const barClasses = ['bar-teal', 'bar-blue', 'bar-purple'];
    const liveData = state.aiAnalysis && state.aiAnalysis.dkId === dkId ? state.aiAnalysis : null;

    const suggestions = liveData && Array.isArray(liveData.ai02_icd10)
      ? liveData.ai02_icd10.map((item, idx) => ({
          code: item.ma_icd10,
          name: item.ten_benh,
          confidence: Math.round(item.do_tin_cay ?? 50),
          barClass: barClasses[idx % barClasses.length]
        }))
      : buildAiIcdSuggestions(enc);

    const aiList = document.getElementById('aiIcdSuggestList');
    const lowConfBanner = liveData?.do_tin_cay_thap && liveData?.canh_bao_pham_vi
      ? `<div style="padding:8px 11px;border-radius:11px;background:var(--warning-bg);border:1px solid var(--warning-border);color:var(--warning);font-size:11.5px;font-weight:600;line-height:1.45;">⚠ ${esc(liveData.canh_bao_pham_vi)}</div>`
      : '';
    aiList.innerHTML = lowConfBanner + suggestions.map((item) => {
      const applied = icds.some((c) => g(c, 'MaICD10') === item.code);
      return `
        <div class="icd-suggest-item ${applied ? 'applied' : ''}">
          <div class="icd-suggest-top">
            <div class="icd-suggest-info">
              <span class="icd-code-badge">${esc(item.code)}</span>
              <span class="icd-name-text">${esc(item.name)}</span>
            </div>
            <button type="button" class="btn-apply-icd ${applied ? 'applied' : ''}" data-apply-icd="${esc(item.code)}">
              ${applied ? 'Đã áp dụng ✓' : 'Áp dụng'}
            </button>
          </div>
          <div class="icd-bar-row">
            <div class="icd-bar-track"><div class="icd-bar-fill ${item.barClass}" style="width:${item.confidence}%"></div></div>
            <span class="icd-pct">${item.confidence}%</span>
          </div>
        </div>
      `;
    }).join('');

    aiList.querySelectorAll('[data-apply-icd]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const code = btn.dataset.applyIcd;
        try {
          await apiFetch(`/api/dotkham/${dkId}/chandoan`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ maICD10: code, laBenhChinh: false })
          });
          showToast(`Đã áp dụng mã AI ${code} vào bảng ChanDoan (SQL)!`, 'success');
          await refreshFromSql();
          await runLiveAiAnalysis(dkId);
        } catch (err) {
          showToast(err.message, 'warning');
        }
      });
    });

    // Đơn thuốc & AI-03 An toàn thuốc (kết hợp SQL + FastAPI AI-03)
    const rxList = getRxByEncounter(dkId);
    const interactions = findInteractionsForEncounter(dkId);
    const ai03 = liveData?.ai03_an_toan_thuoc;
    const aiAlerts = ai03?.canh_bao || [];
    document.getElementById('tabRxCount').textContent = rxList.length;

    const rxBadge = document.getElementById('rxAlertBadge');
    const drugCard = document.getElementById('aiDrugAlertCard');
    const pillText = document.getElementById('drugAlertPillText');
    const headline = document.getElementById('drugAlertHeadline');

    if (aiAlerts.length > 0) {
      const topAlert = aiAlerts[0];
      rxBadge.className = 'badge badge-danger';
      rxBadge.textContent = `${aiAlerts.length} cảnh báo (${ai03.muc_do_cao_nhat})`;
      drugCard.classList.remove('resolved');
      pillText.textContent = `CẢNH BÁO AN TOÀN THUỐC (${state.aiSource})`;
      headline.textContent = `${topAlert.muc_do}: ${topAlert.chi_tiet}`;
    } else if (interactions.length > 0) {
      const first = interactions[0];
      rxBadge.className = 'badge badge-danger';
      rxBadge.textContent = `${interactions.length} tương tác mức độ ${g(first, 'MucDoNguyHiem')}`;
      drugCard.classList.remove('resolved');
      pillText.textContent = 'CẢNH BÁO AN TOÀN THUỐC (SQL)';
      headline.textContent = `CẢNH BÁO ${g(first, 'MucDoNguyHiem').toUpperCase()}: ${g(first, 'HoatChatA')} + ${g(first, 'HoatChatB')} — ${g(first, 'MoTa')}`;
    } else {
      rxBadge.className = 'badge badge-success';
      rxBadge.textContent = 'Đơn thuốc an toàn';
      drugCard.classList.add('resolved');
      pillText.textContent = 'AN TOÀN DƯỢC LÂM SÀNG (AI-03)';
      headline.textContent = allergies.length
        ? `Không phát hiện tương tác thuốc. Bộ lọc dị ứng AI/SQL đang chặn: ${allergies.map((a) => g(a, 'HoatChatDiUng')).join(', ')}.`
        : 'Đơn thuốc hiện tại không có cảnh báo tương tác hoặc trùng hoạt chất.';
    }

    const riskyIngredients = new Set();
    interactions.forEach((tt) => {
      riskyIngredients.add(String(g(tt, 'HoatChatA')).toLowerCase());
      riskyIngredients.add(String(g(tt, 'HoatChatB')).toLowerCase());
    });

    const rxBody = document.getElementById('fullRxTableBody');
    rxBody.innerHTML = rxList.length
      ? rxList.map((r) => {
          const isRisk = riskyIngredients.has(String(g(r, 'HoatChat')).toLowerCase());
          return `
            <tr class="${isRisk ? 'row-danger' : ''}">
              <td><strong>${esc(g(r, 'TenThuoc'))}</strong></td>
              <td>${esc(g(r, 'HoatChat'))}</td>
              <td>${esc(g(r, 'LieuDung'))}</td>
              <td>${esc(g(r, 'SoNgayDung'))} ngày</td>
              <td>${isRisk ? '<span class="badge badge-danger">Tương tác CAO</span>' : '<span class="badge badge-success">An toàn</span>'}</td>
              <td class="text-right">
                <button type="button" class="btn btn-danger-ghost" data-remove-rx="${g(r, 'MaChiTiet')}">Xóa</button>
              </td>
            </tr>
          `;
        }).join('')
      : `<tr><td colspan="6" style="text-align:center;color:var(--text-muted);padding:20px;">Chưa có thuốc nào trong đơn. Chọn thuốc phía trên để thêm vào SQL Server.</td></tr>`;

    rxBody.querySelectorAll('[data-remove-rx]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await apiFetch(`/api/dotkham/${dkId}/thuoc/${btn.dataset.removeRx}`, { method: 'DELETE' });
          showToast('Đã xóa thuốc khỏi đơn trong SQL Server.', 'success');
          await refreshFromSql();
          await runLiveAiAnalysis(dkId);
        } catch (err) {
          showToast(err.message, 'danger');
        }
      });
    });
  }

  function renderDashboard() {
    document.getElementById('kpiTotalPatients').textContent = state.benhNhanList.length;
    document.getElementById('kpiTotalEncounters').textContent = state.dotKhamList.length;
    const pending = state.dotKhamList.filter((d) => !g(d, 'DaKhoa')).length;
    document.getElementById('kpiPendingSign').textContent = pending;
    document.getElementById('kpiAiLogsCount').textContent = state.nhatKyAI.length;

    const filter = document.getElementById('dashStatusFilter').value;
    const query = (document.getElementById('dashSearchInput').value || '').trim().toLowerCase();
    const tbody = document.getElementById('dashboardQueueBody');

    const rows = state.dotKhamList.filter((d) => {
      const st = g(d, 'TrangThai') || '';
      const matchSt = filter === 'all' || st === filter;
      const matchQ = !query || String(g(d, 'HoTen')).toLowerCase().includes(query) || String(g(d, 'MaDotKham')).includes(query);
      return matchSt && matchQ;
    });

    tbody.innerHTML = rows.length
      ? rows.map((d) => {
          const dkId = Number(g(d, 'MaDotKham'));
          const bnId = Number(g(d, 'MaBenhNhan'));
          const st = g(d, 'DaKhoa') ? 'Hoàn tất' : (g(d, 'TrangThai') || 'Chờ khám');
          const statusCls = st === 'Đang khám' ? 'status-active' : st === 'Hoàn tất' ? 'status-lab' : 'status-wait';
          const allergies = getAllergiesByPatient(bnId);
          const allergyHtml = allergies.length
            ? `<span class="badge badge-orange">${esc(allergies.map((a) => g(a, 'HoatChatDiUng')).join(', '))}</span>`
            : `<span class="text-muted text-xs">Không</span>`;
          const isCurrent = dkId === state.activeDotKhamId;

          const canExamine = canAccessScreen('encounter');
          const actionHtml = canExamine
            ? `<button class="btn ${isCurrent ? 'btn-royal' : 'btn-soft-outline'} btn-sm" type="button" data-open-dk="${dkId}">Vào khám &rarr;</button>`
            : `<button class="btn btn-soft-outline btn-sm btn-rbac-locked" type="button" data-open-dk="${dkId}" title="Chỉ Bác sĩ mới có quyền khám bệnh">🔒 Chỉ Bác sĩ</button>`;

          return `
            <tr>
              <td>
                <div class="queue-patient-cell">
                  <div class="queue-avatar ${isCurrent ? 'is-active' : ''}">${getInitials(g(d, 'HoTen'))}</div>
                  <div>
                    <div class="queue-name">${esc(g(d, 'HoTen'))}</div>
                    <div class="queue-sub"><span class="queue-enc-id">#DK-${dkId}</span> • ${esc(g(d, 'GioiTinh'))}, ${calcAge(g(d, 'NgaySinh'))}</div>
                  </div>
                </div>
              </td>
              <td>${esc(g(d, 'TrieuChung') || 'Chưa nhập triệu chứng')}</td>
              <td>${allergyHtml}</td>
              <td><span class="status-pill ${statusCls}">${esc(st)}</span></td>
              <td class="text-right">${actionHtml}</td>
            </tr>
          `;
        }).join('')
      : `<tr><td colspan="5" style="text-align:center;padding:24px;color:var(--text-muted);">Không có đợt khám phù hợp trong SQL Server.</td></tr>`;

    tbody.querySelectorAll('[data-open-dk]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        if (!canAccessScreen('encounter')) {
          triggerShake(btn);
          showToast(`Bị chặn (RBAC): Vai trò "${state.currentRole.name}" không có quyền thăm khám bệnh nhân!`, 'danger');
          return;
        }
        state.activeDotKhamId = Number(btn.dataset.openDk);
        renderEncounter();
        renderDashboard();
        switchScreen('encounter');
        showToast(`Đã mở đợt khám #DK-${state.activeDotKhamId} từ SQL Server.`, 'success');
        await runLiveAiAnalysis(state.activeDotKhamId);
      });
    });
  }

  function renderReception() {
    const chipsWrap = document.getElementById('quickPatientChips');
    chipsWrap.innerHTML = `<span class="chips-label">Bệnh nhân trong SQL (${state.benhNhanList.length}):</span>` +
      state.benhNhanList.map((b) => `
        <button type="button" class="chip-btn" data-pick-bn="${g(b, 'MaBenhNhan')}">
          #${g(b, 'MaBenhNhan')} • ${esc(g(b, 'HoTen'))}
        </button>
      `).join('');

    chipsWrap.querySelectorAll('[data-pick-bn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.isNewPatientMode = false;
        state.activePatientId = Number(btn.dataset.pickBn);
        renderReception();
      });
    });

    const modeBadge = document.getElementById('recModeBadge');
    const cccdInput = document.getElementById('recCccd');

    if (state.isNewPatientMode) {
      document.getElementById('recFormTitle').textContent = 'Tiếp đón Bệnh nhân mới';
      document.getElementById('recPatientId').textContent = 'Tạo mới (Auto ID)';
      modeBadge.innerHTML = '<span class="dot-emerald"></span>Chế độ thêm mới';
      cccdInput.readOnly = false;
      document.getElementById('receptionAllergyList').innerHTML =
        `<div class="text-xs text-muted">Nhập dị ứng ở ô bên dưới (nếu có) hoặc lưu bệnh nhân trước rồi thêm nhiều dị ứng.</div>`;
      return;
    }

    const bn = state.benhNhanList.find((b) => Number(g(b, 'MaBenhNhan')) === state.activePatientId);
    if (!bn) return;

    const bnId = Number(g(bn, 'MaBenhNhan'));
    const relatedDk = state.dotKhamList.find((d) => Number(g(d, 'MaBenhNhan')) === bnId);

    document.getElementById('recFormTitle').textContent = 'Thông tin Bệnh nhân';
    document.getElementById('recPatientId').textContent = `BN-${bnId}`;
    modeBadge.innerHTML = '<span class="dot-emerald"></span>Đang xem dữ liệu SQL';
    document.getElementById('recFullName').value = g(bn, 'HoTen') || '';
    cccdInput.value = stripAes(g(bn, 'CCCD_MaHoa'));
    cccdInput.readOnly = true;
    document.getElementById('recDob').value = fmtDate(g(bn, 'NgaySinh')) || '1990-01-01';
    document.getElementById('recGender').value = g(bn, 'GioiTinh') || 'Nam';
    document.getElementById('recPhone').value = g(bn, 'SoDienThoai') || '';
    document.getElementById('recAddress').value = g(bn, 'DiaChi') || '';
    document.getElementById('recHistory').value = relatedDk ? (g(relatedDk, 'TienSuBenh') || '') : '';

    // Dị ứng từ bảng DiUngBenhNhan
    const allergies = getAllergiesByPatient(bnId);
    const recList = document.getElementById('receptionAllergyList');
    recList.innerHTML = allergies.length
      ? allergies.map((a) => `
          <div class="allergy-tag-row">
            <div>
              <strong style="color:var(--orange-text);">${esc(g(a, 'HoatChatDiUng'))}</strong>
              <span class="badge badge-orange" style="margin-left:6px;">${esc(g(a, 'MucDo') || 'Trung bình')}</span>
            </div>
            <button type="button" class="btn btn-danger-ghost" data-del-allergy="${g(a, 'MaDiUng')}">Xóa</button>
          </div>
        `).join('')
      : `<div class="text-xs text-muted">Chưa ghi nhận dị ứng trong SQL.</div>`;

    recList.querySelectorAll('[data-del-allergy]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await apiFetch(`/api/diung/${btn.dataset.delAllergy}`, { method: 'DELETE' });
          showToast('Đã xóa dị ứng khỏi SQL Server.', 'warning');
          await refreshFromSql();
        } catch (err) {
          showToast(err.message, 'danger');
        }
      });
    });
  }

  function renderEmr() {
    const enc = getActiveEncounter();
    if (!enc) return;

    const dkId = Number(g(enc, 'MaDotKham'));
    const bnId = Number(g(enc, 'MaBenhNhan'));
    const isLocked = Boolean(g(enc, 'DaKhoa'));
    const allergies = getAllergiesByPatient(bnId);
    const icds = getIcdsByEncounter(dkId);
    const rxList = getRxByEncounter(dkId);
    const clsList = getClsByEncounter(dkId);

    document.getElementById('emrEncounterCode').textContent = `#DK-${dkId}`;
    document.getElementById('emrDocCode').textContent = `#DK-${dkId}`;
    document.getElementById('emrDocPatientId').textContent = `BN-${bnId}`;
    document.getElementById('emrPatientName').textContent = g(enc, 'HoTen');
    document.getElementById('emrPatientDob').textContent = `${g(enc, 'GioiTinh')} • ${fmtDate(g(enc, 'NgaySinh'))} (${calcAge(g(enc, 'NgaySinh'))})`;
    document.getElementById('emrPatientPhone').textContent = g(enc, 'SoDienThoai') || '—';
    document.getElementById('emrPatientAddress').textContent = g(enc, 'DiaChi') || '—';
    document.getElementById('emrAllergyValue').textContent = allergies.length
      ? allergies.map((a) => `${g(a, 'HoatChatDiUng')} (${g(a, 'MucDo')})`).join(', ')
      : 'Chưa ghi nhận dị ứng';

    let sh = {};
    try { sh = JSON.parse(g(enc, 'SinhHieuJson') || '{}'); } catch {}
    document.getElementById('emrVitalsText').innerHTML =
      `<strong>Sinh hiệu:</strong> Nhiệt độ ${sh.nhietDo ?? '—'}°C • HA ${sh.huyetAp ?? '—'} mmHg • Mạch ${sh.mach ?? '—'} l/p • SpO₂ ${sh.spo2 ?? '—'}%`;
    document.getElementById('emrSymptomsText').innerHTML =
      `<strong>Triệu chứng:</strong> ${esc(g(enc, 'TrieuChung') || 'Chưa nhập')}`;
    document.getElementById('emrLabsText').innerHTML =
      `<strong>CLS nổi bật:</strong> ` + (clsList.length ? clsList.map((c) => `${esc(g(c, 'TenXetNghiem'))}: ${esc(g(c, 'KetQuaMoPhong'))}`).join('; ') : 'Chưa có kết quả CLS');

    document.getElementById('emrIcdSummary').innerHTML =
      '<strong>Chẩn đoán ICD-10:</strong> ' +
      (icds.length
        ? icds.map((i) => `<span class="icd-tag" style="margin:3px 4px 0 0;">${esc(g(i, 'MaICD10'))} — ${esc(g(i, 'TenBenhTiengViet'))}</span>`).join('')
        : '<span class="text-muted">Chưa chọn mã chẩn đoán</span>');

    document.getElementById('emrRxSummary').innerHTML =
      '<strong>Đơn thuốc:</strong>' +
      (rxList.length
        ? '<ul style="margin:6px 0 0 18px;padding:0;">' +
          rxList.map((r) => `<li><strong>${esc(g(r, 'TenThuoc'))}</strong> — ${esc(g(r, 'LieuDung'))}, ${esc(g(r, 'SoNgayDung'))} ngày</li>`).join('') +
          '</ul>'
        : ' <span class="text-muted">Chưa kê đơn thuốc</span>');

    const lockBadge = document.getElementById('emrLockStatusBadge');
    const btnSign = document.getElementById('btnSignSimple');
    const stamp = document.getElementById('emrSignatureStamp');

    if (isLocked) {
      lockBadge.className = 'badge badge-success';
      lockBadge.textContent = 'Đã ký & Khóa hồ sơ';
      btnSign.disabled = true;
      btnSign.textContent = '✓ Đã ký & Khóa hồ sơ';
      stamp.classList.remove('hidden');
      document.getElementById('stampDoctor').textContent = g(enc, 'TenBacSi') || state.currentRole.user;
      document.getElementById('stampTime').textContent = fmtDateTime(g(enc, 'ThoiGianKy')) || 'Đã ký';
      document.getElementById('stampHash').textContent = g(enc, 'ChuKySoThuNghiem') || 'SHA256-VERIFIED';
    } else {
      lockBadge.className = 'badge badge-warning';
      lockBadge.textContent = 'Chờ ký xác nhận';
      btnSign.disabled = false;
      btnSign.textContent = '✓ Ký số SHA-256 & Khóa hồ sơ';
      stamp.classList.add('hidden');
    }

    const liveSummaryHtml = state.liveSummaryByDk[dkId];
    const tomTat = g(enc, 'NoiDungTomTat');
    if (liveSummaryHtml) {
      document.getElementById('emrSummaryPlaceholder').classList.add('hidden');
      const out = document.getElementById('emrSummaryOutput');
      out.classList.remove('hidden');
      out.innerHTML = liveSummaryHtml;
    } else if (tomTat) {
      document.getElementById('emrSummaryPlaceholder').classList.add('hidden');
      const out = document.getElementById('emrSummaryOutput');
      out.classList.remove('hidden');
      out.innerHTML = `<p style="margin:0;">${esc(tomTat)}</p>`;
    } else {
      document.getElementById('emrSummaryPlaceholder').classList.remove('hidden');
      document.getElementById('emrSummaryOutput').classList.add('hidden');
    }
  }

  function renderRbacMatrix() {
    const grid = document.getElementById('rbacGrid');
    grid.innerHTML = '';
    state.roles.forEach((role) => {
      const card = document.createElement('div');
      card.className = 'rbac-item' + (state.currentRole.id === role.id ? ' selected' : '');
      card.innerHTML = `
        <div class="rbac-head">
          <span class="rbac-name">${esc(role.name)}</span>
          <span class="badge ${state.currentRole.id === role.id ? 'badge-success' : 'badge-gray'}">${esc(role.user)}</span>
        </div>
        <div class="rbac-scope">${esc(role.scope)}</div>
        <div class="rbac-perms">
          ${role.perms.map((p) => `<span class="perm-chip">✓ ${esc(p)}</span>`).join('')}
          ${(role.deniedPerms || []).map((p) => `<span class="perm-chip perm-chip-denied">🔒 ${esc(p)}</span>`).join('')}
        </div>
      `;
      card.addEventListener('click', () => {
        document.getElementById('loginRoleSelect').value = role.id;
        document.getElementById('loginUsername').value = role.username;
        applyRole(role.id, true);
      });
      grid.appendChild(card);
    });
  }

  function applyRole(roleId, navigate) {
    const found = state.roles.find((r) => r.id === roleId) || state.roles[0];
    state.currentRole = found;
    sessionStorage.setItem('medai_role_id', found.id);
    document.getElementById('sidebarUserAvatar').textContent = found.avatar;
    document.getElementById('sidebarUserName').textContent = found.user;
    document.getElementById('sidebarUserRole').textContent = found.name;
    document.getElementById('topbarRoleLabel').textContent = `Vai trò: ${found.name}`;
    document.getElementById('loginRoleSelect').value = found.id;
    document.getElementById('loginUsername').value = found.username;
    updateSidebarRbacLocks();
    renderRbacMatrix();
    renderDashboard();
    if (navigate) {
      showToast(`Đã áp dụng quyền: ${found.user} (${found.name})`, 'success');
      switchScreen(found.defaultScreen);
      if (found.id === 'doctor' && state.activeDotKhamId) {
        runLiveAiAnalysis(state.activeDotKhamId);
      }
    }
  }

  function renderAiLogs() {
    const tbody = document.getElementById('aiLogTableBody');
    tbody.innerHTML = state.nhatKyAI.length
      ? state.nhatKyAI.map((log) => {
          const qd = String(g(log, 'QuyetDinhBacSi') || 'Chờ xác nhận');
          const badgeCls = /chấp nhận|xác nhận|chặn|tóm tắt/i.test(qd)
            ? 'badge-success'
            : /từ chối/i.test(qd) ? 'badge-gray' : 'badge-warning';
          const rawIn = String(g(log, 'DuLieuVaoAnDanhJson') || '{}');
          let compactIn = rawIn;
          try {
            const parsed = JSON.parse(rawIn);
            const pid = parsed.pseudo_id || parsed.pseudoId || '';
            const age = parsed.tuoi ? `, ${parsed.tuoi}t` : '';
            const sx = parsed.trieu_chung ? ` • ${String(parsed.trieu_chung).slice(0, 62)}` : '';
            compactIn = pid ? `${pid}${age}${sx}${rawIn.length > 90 ? '…' : ''}` : rawIn.slice(0, 95) + (rawIn.length > 95 ? '…' : '');
          } catch {
            compactIn = rawIn.length > 95 ? rawIn.slice(0, 95) + '…' : rawIn;
          }
          const rawOut = String(g(log, 'KetQuaGoiYJson') || '');
          const compactOut = rawOut.length > 135 ? rawOut.slice(0, 135) + '…' : rawOut;
          return `
            <tr>
              <td class="text-xs font-mono" style="white-space:nowrap;">${esc(fmtDateTime(g(log, 'ThoiGian')))}</td>
              <td style="white-space:nowrap;"><strong>#DK-${esc(g(log, 'MaDotKham'))}</strong> <span class="badge badge-gray">${esc(g(log, 'MaMoDunAI'))}</span></td>
              <td style="max-width:240px;font-size:12px;" title="${esc(rawIn)}"><code>${esc(compactIn)}</code></td>
              <td style="max-width:280px;" title="${esc(rawOut)}">${esc(compactOut)}</td>
              <td style="white-space:nowrap;">${esc(g(log, 'TenBacSi'))}</td>
              <td><span class="badge ${badgeCls}">${esc(qd)}</span></td>
            </tr>
          `;
        }).join('')
      : `<tr><td colspan="6" style="text-align:center;padding:24px;color:var(--text-muted);">Chưa có bản ghi trong bảng NhatKyAI.</td></tr>`;
  }

  // ---------- 6. GẮN SỰ KIỆN ----------
  function bindEvents() {
    document.querySelectorAll('.nav-item[data-screen]').forEach((btn) => {
      btn.addEventListener('click', () => switchScreen(btn.dataset.screen, btn));
    });
    document.querySelectorAll('[data-go-screen]').forEach((btn) => {
      btn.addEventListener('click', () => switchScreen(btn.dataset.goScreen, btn));
    });

    document.getElementById('btnToggleSidebar').addEventListener('click', () => {
      document.getElementById('appShell').classList.toggle('sidebar-collapsed');
    });

    // Giao diện Tối / Sáng (mặc định: Tối — Obsidian Dark Mode)
    function applyTheme(theme) {
      const mode = theme === 'light' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', mode);
      localStorage.setItem('medai_theme', mode);
      const sun = document.getElementById('themeIconSun');
      const moon = document.getElementById('themeIconMoon');
      const btn = document.getElementById('btnToggleTheme');
      if (sun && moon) {
        sun.classList.toggle('hidden', mode === 'light');
        moon.classList.toggle('hidden', mode === 'dark');
      }
      if (btn) {
        btn.title = mode === 'dark' ? 'Đang dùng giao diện Tối — Bấm để chuyển sang Sáng' : 'Đang dùng giao diện Sáng — Bấm để chuyển sang Tối';
      }
    }
    applyTheme(localStorage.getItem('medai_theme') || 'dark');
    const themeBtn = document.getElementById('btnToggleTheme');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        const cur = document.documentElement.getAttribute('data-theme') || 'dark';
        const next = cur === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        showToast(next === 'dark' ? 'Đã chuyển sang giao diện Tối (Obsidian Dark)' : 'Đã chuyển sang giao diện Sáng (Silk Light)', 'info');
      });
    }

    document.getElementById('sqlStatusChip').addEventListener('click', () => refreshFromSql(false));
    document.getElementById('btnRefreshSql').addEventListener('click', () => refreshFromSql(false));

    // Đổi đợt khám trên màn Khám bệnh
    document.getElementById('encSwitchSelect').addEventListener('change', async (e) => {
      state.activeDotKhamId = Number(e.target.value);
      document.getElementById('aiDecisionStatusBox').classList.add('hidden');
      document.getElementById('recordAiConfirmedNote').classList.add('hidden');
      renderEncounter();
      renderEmr();
      switchScreen('encounter');
      await runLiveAiAnalysis(state.activeDotKhamId);
    });

    // Nút phân tích lại AI bằng FastAPI
    document.getElementById('btnRunAiNow').addEventListener('click', async () => {
      const enc = getActiveEncounter();
      if (enc) await runLiveAiAnalysis(Number(g(enc, 'MaDotKham')), true, true);
    });

    // Encounter Tabs
    document.querySelectorAll('.tab-btn[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchEncounterTab(btn.dataset.tab));
    });
    document.querySelectorAll('[data-switch-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchEncounterTab(btn.dataset.switchTab));
    });

    // Lưu Sinh hiệu + Triệu chứng + Diễn tiến vào GhiChuLamSang SQL & tự gọi FastAPI AI phân tích lại!
    document.getElementById('btnSaveClinicalNotes').addEventListener('click', async () => {
      const enc = getActiveEncounter();
      if (!enc) return;
      const dkId = Number(g(enc, 'MaDotKham'));
      const sinhHieuObj = {
        nhietDo: Number(document.getElementById('vitalTemp').value) || document.getElementById('vitalTemp').value.trim(),
        huyetAp: document.getElementById('vitalBp').value.trim(),
        mach: Number(document.getElementById('vitalHr').value) || 0,
        spo2: Number(document.getElementById('vitalSpo2').value) || 0,
        nhipTho: Number(document.getElementById('vitalRr').value) || 0
      };
      try {
        await apiFetch(`/api/dotkham/${dkId}/khambenh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sinhHieuJson: JSON.stringify(sinhHieuObj),
            trieuChung: document.getElementById('symptomChief').value.trim(),
            dienTienBenh: document.getElementById('symptomExam').value.trim()
          })
        });
        showToast('Đã lưu Sinh hiệu & Lâm sàng vào SQL — Đang chạy lại mô hình AI...', 'success');
        await refreshFromSql();
        await runLiveAiAnalysis(dkId, true);
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });

    // Thêm chỉ định Cận lâm sàng (Tab 2 -> ChiDinhCLS SQL)
    document.getElementById('btnAddCls').addEventListener('click', async () => {
      const enc = getActiveEncounter();
      if (!enc) return;
      const dkId = Number(g(enc, 'MaDotKham'));
      const tenXetNghiem = document.getElementById('clsNameInput').value.trim();
      const ketQuaMoPhong = document.getElementById('clsResultInput').value.trim();
      const trangThai = document.getElementById('clsStatusInput').value;
      if (!tenXetNghiem) {
        showToast('Vui lòng nhập tên xét nghiệm / CĐHA.', 'warning');
        return;
      }
      try {
        await apiFetch(`/api/dotkham/${dkId}/cls`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tenXetNghiem,
            ketQuaMoPhong,
            trangThai,
            nguoiThucHien: state.currentRole.maNguoiDung
          })
        });
        document.getElementById('clsNameInput').value = '';
        document.getElementById('clsResultInput').value = '';
        showToast('Đã lưu kết quả CLS vào SQL Server & cập nhật phân tích AI!', 'success');
        await refreshFromSql();
        await runLiveAiAnalysis(dkId, true);
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });

    // Thêm mã ICD-10 vào ChanDoan SQL
    async function addManualIcd(selectId) {
      const enc = getActiveEncounter();
      const code = document.getElementById(selectId).value;
      if (!enc || !code) {
        showToast('Vui lòng chọn một mã bệnh ICD-10.', 'warning');
        return;
      }
      try {
        await apiFetch(`/api/dotkham/${g(enc, 'MaDotKham')}/chandoan`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ maICD10: code, laBenhChinh: true })
        });
        document.getElementById(selectId).value = '';
        showToast(`Đã lưu mã ${code} vào bảng ChanDoan (SQL)!`, 'success');
        await refreshFromSql();
      } catch (err) {
        showToast(err.message, 'warning');
      }
    }
    document.getElementById('btnAddQuickIcd').addEventListener('click', () => addManualIcd('quickIcdSelect'));
    document.getElementById('btnAddFullIcd').addEventListener('click', () => addManualIcd('fullIcdSelect'));

    // Kê đơn thuốc vào DonThuoc + ChiTietDonThuoc (kiểm tra Dị ứng & Tương tác SQL)
    document.getElementById('btnAddRx').addEventListener('click', async () => {
      const enc = getActiveEncounter();
      const maThuoc = Number(document.getElementById('rxAddSelect').value);
      if (!enc || !maThuoc) {
        showToast('Vui lòng chọn thuốc trong DanhMucThuoc.', 'warning');
        return;
      }
      try {
        const res = await apiFetch(`/api/dotkham/${g(enc, 'MaDotKham')}/thuoc`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            maThuoc,
            lieuDung: document.getElementById('rxDoseInput').value.trim(),
            soNgayDung: Number(document.getElementById('rxDaysInput').value) || 7,
            maBacSi: state.currentRole.maNguoiDung
          })
        });
        document.getElementById('rxAddSelect').value = '';
        if (res.canhBao && res.canhBao.length > 0) {
          showToast(`CẢNH BÁO TƯƠNG TÁC SQL: ${res.canhBao[0]}`, 'warning');
        } else {
          showToast(res.thongBao, 'success');
        }
        await refreshFromSql();
        await runLiveAiAnalysis(Number(g(enc, 'MaDotKham')));
      } catch (err) {
        showToast(err.message, 'danger');
        await refreshFromSql(); // đồng bộ lại log chặn dị ứng nếu có
      }
    });

    // Nút Trợ lý AI: Xác nhận áp dụng -> ghi thật vào NhatKyAI SQL
    document.getElementById('btnAiConfirm').addEventListener('click', async () => {
      const enc = getActiveEncounter();
      if (!enc) return;
      if (g(enc, 'DaKhoa')) {
        showToast('Hồ sơ đã ký khóa!', 'danger');
        return;
      }
      const dkId = Number(g(enc, 'MaDotKham'));
      const bnId = Number(g(enc, 'MaBenhNhan'));
      const liveTop = state.aiAnalysis?.dkId === dkId && state.aiAnalysis.ai02_icd10?.length
        ? state.aiAnalysis.ai02_icd10[0]
        : null;
      const topCode = liveTop ? liveTop.ma_icd10 : buildAiIcdSuggestions(enc)[0].code;
      const topName = liveTop ? liveTop.ten_benh : buildAiIcdSuggestions(enc)[0].name;

      try {
        const existingIcds = getIcdsByEncounter(dkId);
        if (!existingIcds.some((c) => g(c, 'MaICD10') === topCode)) {
          await apiFetch(`/api/dotkham/${dkId}/chandoan`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ maICD10: topCode, laBenhChinh: false })
          }).catch(() => {});
        }

        await apiFetch('/api/nhatky-ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            maDotKham: dkId,
            maMoDunAI: 'AI-02',
            duLieuVaoAnDanhJson: JSON.stringify({ pseudoId: `PID-${String(bnId).padStart(4, '0')}`, trieuChung: g(enc, 'TrieuChung') }),
            ketQuaGoiYJson: `Áp dụng ${topCode} (${topName}) [Model: ${state.aiSource}]`,
            quyetDinhBacSi: 'Chấp nhận',
            nguoiXacNhan: state.currentRole.maNguoiDung
          })
        });

        const box = document.getElementById('aiDecisionStatusBox');
        box.className = 'ai-decision-status confirmed';
        box.textContent = `✓ Đã xác nhận (${topCode}) và ghi vết trực tiếp vào bảng NhatKyAI (SQL Server).`;

        document.getElementById('recordAiConfirmedNote').classList.remove('hidden');
        document.getElementById('recordAiConfirmedText').textContent =
          `Bác sĩ (${state.currentRole.user}) đã xác nhận gợi ý AI (${topCode}) và lưu vào NhatKyAI.`;

        showToast('Đã lưu quyết định "Chấp nhận" vào SQL Server (NhatKyAI)!', 'success');
        await refreshFromSql();
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });

    // Nút Trợ lý AI: Từ chối -> ghi thật vào NhatKyAI SQL
    document.getElementById('btnAiReject').addEventListener('click', async () => {
      const enc = getActiveEncounter();
      if (!enc) return;
      const dkId = Number(g(enc, 'MaDotKham'));
      const bnId = Number(g(enc, 'MaBenhNhan'));
      try {
        await apiFetch('/api/nhatky-ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            maDotKham: dkId,
            maMoDunAI: 'AI-01',
            duLieuVaoAnDanhJson: JSON.stringify({ pseudoId: `PID-${String(bnId).padStart(4, '0')}` }),
            ketQuaGoiYJson: 'Top-3 gợi ý ICD-10',
            quyetDinhBacSi: 'Từ chối',
            nguoiXacNhan: state.currentRole.maNguoiDung
          })
        });
        const box = document.getElementById('aiDecisionStatusBox');
        box.className = 'ai-decision-status rejected';
        box.textContent = '✕ Đã lưu quyết định "Từ chối" vào bảng NhatKyAI (SQL Server).';
        document.getElementById('recordAiConfirmedNote').classList.add('hidden');
        showToast('Đã ghi nhận "Từ chối" vào bảng NhatKyAI (SQL)!', 'warning');
        await refreshFromSql();
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });

    // Dashboard search & filter
    document.getElementById('dashStatusFilter').addEventListener('change', renderDashboard);
    document.getElementById('dashSearchInput').addEventListener('input', renderDashboard);

    // Tiếp đón: Tra cứu, Chế độ tạo mới, Lưu vào SQL, Thêm dị ứng
    document.getElementById('btnSearchCccd').addEventListener('click', () => {
      const q = document.getElementById('cccdSearchInput').value.trim().toLowerCase();
      const found = state.benhNhanList.find((b) =>
        String(g(b, 'HoTen')).toLowerCase().includes(q) ||
        stripAes(g(b, 'CCCD_MaHoa')).toLowerCase().includes(q) ||
        String(g(b, 'SoDienThoai')).includes(q)
      );
      if (!found) {
        showToast('Không tìm thấy bệnh nhân khớp trong SQL. Bạn có thể bấm "+ Tạo bệnh nhân mới".', 'warning');
        return;
      }
      state.isNewPatientMode = false;
      state.activePatientId = Number(g(found, 'MaBenhNhan'));
      renderReception();
      showToast(`Đã tải hồ sơ từ SQL: ${g(found, 'HoTen')}`, 'success');
    });

    document.getElementById('btnNewPatientMode').addEventListener('click', () => {
      state.isNewPatientMode = true;
      document.getElementById('recFullName').value = '';
      document.getElementById('recCccd').value = '';
      document.getElementById('recDob').value = '1992-06-15';
      document.getElementById('recGender').value = 'Nam';
      document.getElementById('recPhone').value = '';
      document.getElementById('recAddress').value = '';
      document.getElementById('recHistory').value = '';
      renderReception();
      document.getElementById('recFullName').focus();
    });

    document.getElementById('btnSavePatient').addEventListener('click', async () => {
      const hoTen = document.getElementById('recFullName').value.trim();
      const cccd = document.getElementById('recCccd').value.trim();
      const ngaySinh = document.getElementById('recDob').value || '1990-01-01';
      const gioiTinh = document.getElementById('recGender').value;
      const soDienThoai = document.getElementById('recPhone').value.trim();
      const diaChi = document.getElementById('recAddress').value.trim();
      const tienSuBenh = document.getElementById('recHistory').value.trim();

      if (!hoTen || !cccd) {
        showToast('Vui lòng nhập đầy đủ Họ tên và Số CCCD.', 'warning');
        return;
      }

      try {
        if (state.isNewPatientMode) {
          const hoatChatDiUng = document.getElementById('newAllergyName').value.trim() || null;
          const res = await apiFetch('/api/benhnhan', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ cccd, hoTen, ngaySinh, gioiTinh, soDienThoai, diaChi, hoatChatDiUng, tienSuBenh })
          });
          document.getElementById('newAllergyName').value = '';
          state.isNewPatientMode = false;
          state.activePatientId = res.maBenhNhan;
          state.activeDotKhamId = res.maDotKham;
          showToast(`Đã tạo BN #${res.maBenhNhan} & Đợt khám #DK-${res.maDotKham} trong SQL Server!`, 'success');
          await refreshFromSql();
          switchScreen(canAccessScreen('encounter') ? 'encounter' : 'dashboard');
        } else {
          await apiFetch(`/api/benhnhan/${state.activePatientId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ hoTen, ngaySinh, gioiTinh, soDienThoai, diaChi, tienSuBenh })
          });
          showToast('Đã cập nhật thông tin bệnh nhân vào SQL Server!', 'success');
          await refreshFromSql();
        }
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });

    document.getElementById('btnAddAllergy').addEventListener('click', async () => {
      if (state.isNewPatientMode || !state.activePatientId) {
        showToast('Hãy bấm "Lưu vào SQL Server" để tạo bệnh nhân trước, hoặc nhập dị ứng rồi bấm Lưu.', 'warning');
        return;
      }
      const hoatChatDiUng = document.getElementById('newAllergyName').value.trim();
      const mucDo = document.getElementById('newAllergySeverity').value;
      if (!hoatChatDiUng) {
        showToast('Vui lòng nhập tên hoạt chất dị ứng.', 'warning');
        return;
      }
      try {
        await apiFetch(`/api/benhnhan/${state.activePatientId}/diung`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ hoatChatDiUng, mucDo })
        });
        document.getElementById('newAllergyName').value = '';
        showToast(`Đã lưu dị ứng ${hoatChatDiUng} vào bảng DiUngBenhNhan (SQL)!`, 'success');
        await refreshFromSql();
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });

    // HSBAĐT: AI-04 Kiểm tra đầy đủ & AI-01 Tóm tắt bệnh án gọi trực tiếp FastAPI!
    document.getElementById('btnAiCheckComplete').addEventListener('click', async () => {
      const enc = getActiveEncounter();
      if (!enc) return;
      const dkId = Number(g(enc, 'MaDotKham'));
      const btn = document.getElementById('btnAiCheckComplete');
      btn.disabled = true;
      btn.textContent = 'Đang quét AI-04...';
      try {
        const res = await apiFetch(`/api/ai/completeness/${dkId}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ maBacSi: state.currentRole.maNguoiDung })
        });
        const d = res.data || {};
        document.getElementById('emrCompletenessScore').textContent = `${d.ty_le_phan_tram ?? 0}% • ${res.totalLatencyMs}ms`;
        document.getElementById('emrCompletenessPlaceholder').classList.add('hidden');
        const list = document.getElementById('emrCompletenessList');
        list.classList.remove('hidden');
        list.innerHTML = (d.chi_tiet_kiem_tra || []).map((c) => `
          <li>
            <span>${esc(c.muc)}</span>
            <span class="badge ${c.dat ? 'badge-success' : 'badge-warning'}">${c.dat ? '✓ ' : '! '}${esc(c.ghi_chu)}</span>
          </li>
        `).join('');
        showToast(`AI-04 hoàn tất (${d.ty_le_phan_tram}% đầy đủ, ${res.totalLatencyMs}ms) và đã ghi NhatKyAI!`, 'success');
        await refreshFromSql();
      } catch (err) {
        showToast(err.message, 'danger');
      } finally {
        btn.disabled = false;
        btn.textContent = '✓ AI Kiểm tra đầy đủ';
      }
    });

    document.getElementById('btnAiSummarizeEmr').addEventListener('click', async () => {
      const enc = getActiveEncounter();
      if (!enc) return;
      const dkId = Number(g(enc, 'MaDotKham'));
      const btn = document.getElementById('btnAiSummarizeEmr');
      btn.disabled = true;
      btn.textContent = 'Đang tóm tắt AI-01...';
      try {
        const res = await apiFetch(`/api/ai/summarize/${dkId}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ maBacSi: state.currentRole.maNguoiDung })
        });
        const d = res.data || {};
        const nd = d.noi_dung || {};
        document.getElementById('emrSummaryLatency').textContent = `FastAPI • ${res.totalLatencyMs}ms`;
        document.getElementById('emrSummaryPlaceholder').classList.add('hidden');
        const out = document.getElementById('emrSummaryOutput');
        out.classList.remove('hidden');
        const summaryHtml = `
          <div style="margin-bottom:8px;padding:6px 10px;border-radius:8px;background:var(--warning-bg);border:1px solid var(--warning-border);color:var(--warning);font-size:11.5px;font-weight:700;">
            ${esc(d.nhan_kiem_chung || 'Gợi ý từ AI — Cần bác sĩ kiểm chứng')}
          </div>
          <p style="margin:0 0 6px;"><strong>Hành chính ẩn danh:</strong> ${esc(nd.hanh_chinh_an_danh || '')}</p>
          <p style="margin:0 0 6px;"><strong>Lâm sàng &amp; Sinh hiệu:</strong> ${esc(nd.lam_sang_sinh_hieu || '')}</p>
          <p style="margin:0 0 6px;"><strong>Cận lâm sàng:</strong> ${esc(nd.can_lam_sang || '')}</p>
          <p style="margin:0 0 6px;"><strong>Chẩn đoán:</strong> ${esc(nd.chan_doan || '')}</p>
          <p style="margin:0 0 6px;"><strong>Điều trị &amp; An toàn:</strong> ${esc(nd.dieu_tri_an_toan || '')}</p>
          <div style="margin-top:8px;font-size:11.5px;color:var(--confirm);font-weight:600;">✓ ${esc(d.kiem_tra_trung_thuc || '')}</div>
        `;
        state.liveSummaryByDk[dkId] = summaryHtml;
        out.innerHTML = summaryHtml;
        showToast(`AI-01 đã tạo tóm tắt trong ${res.totalLatencyMs}ms và lưu vào NhatKyAI!`, 'success');
        await refreshFromSql();
      } catch (err) {
        showToast(err.message, 'danger');
      } finally {
        btn.disabled = false;
        btn.textContent = '✦ AI Tóm tắt bệnh án';
      }
    });

    document.getElementById('btnSignSimple').addEventListener('click', async () => {
      const enc = getActiveEncounter();
      if (!enc || g(enc, 'DaKhoa')) return;
      const dkId = Number(g(enc, 'MaDotKham'));
      const icds = getIcdsByEncounter(dkId).map((i) => g(i, 'MaICD10')).join(', ');
      const summary = `BN ${g(enc, 'HoTen')}, triệu chứng: ${g(enc, 'TrieuChung') || 'N/A'}. Mã ICD-10: ${icds || 'N/A'}.`;
      try {
        const res = await apiFetch(`/api/dotkham/${dkId}/kyso`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ noiDungTomTat: summary, maBacSi: state.currentRole.maNguoiDung })
        });
        showToast(res.thongBao || 'Đã ký số SHA-256 & khóa hồ sơ trong SQL Server!', 'success');
        await refreshFromSql();
      } catch (err) {
        showToast(err.message, 'danger');
      }
    });

    // Đăng nhập & 3 vai trò
    document.getElementById('loginRoleSelect').addEventListener('change', (e) => {
      const role = state.roles.find((r) => r.id === e.target.value);
      if (role) {
        document.getElementById('loginUsername').value = role.username;
        applyRole(role.id, false);
      }
    });

    document.getElementById('loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const tenDangNhap = document.getElementById('loginUsername').value.trim();
      const matKhau = document.getElementById('loginPassword').value;
      try {
        const res = await apiFetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ tenDangNhap, matKhau })
        });
        const realRoleId = res.roleKey || document.getElementById('loginRoleSelect').value;
        applyRole(realRoleId, true);
        showToast(`Xác thực SQL thành công: ${res.hoTen} (${res.tenVaiTro})`, 'success');
      } catch (err) {
        showToast(err.message || 'Đăng nhập thất bại!', 'danger');
      }
    });
  }

  // ---------- 6B. MONITOR ĐIỆN TÂM ĐỒ (ECG LEAD II) & SINH HIỆU CHUYỂN ĐỘNG ----------
  const ecgEngine = {
    bpm: 94,
    rr: 20,
    temp: 36.8,
    isAfib: false,
    paused: false,
    started: false,
    x: 0,
    phase: 0,
    beatJitter: 1,
    lastTime: 0,
    prevY: null,
    lastBeatTriggered: false,
    points: []
  };

  function pulseEcgBeatIndicator() {
    const dot = document.getElementById('ecgBeatDot');
    const heart = document.getElementById('ecgMiniHeart');
    const num = document.getElementById('ecgBpmValue');
    [dot, heart, num].forEach((el) => {
      if (!el) return;
      el.classList.add('beat');
      setTimeout(() => el.classList.remove('beat'), 160);
    });
  }

  function sampleEcgVoltage(phase, isAfib) {
    // Tổng hợp sóng điện tâm đồ chuẩn Lead II (P - Q - R - S - T)
    const gauss = (x, mu, sigma, amp) => amp * Math.exp(-0.5 * Math.pow((x - mu) / sigma, 2));
    let v = 0;
    if (isAfib) {
      // Rung nhĩ: mất sóng P, thay bằng sóng f rung lăn tăn nhẹ trên đường đẳng điện
      v += 0.045 * Math.sin(phase * Math.PI * 18) + 0.025 * Math.cos(phase * Math.PI * 29);
    } else {
      // Sóng P bình thường
      v += gauss(phase, 0.16, 0.028, 0.16);
    }
    // Phức bộ QRS sắc nét
    v += gauss(phase, 0.275, 0.010, -0.14); // Sóng Q
    v += gauss(phase, 0.305, 0.011, 1.00);  // Đỉnh R
    v += gauss(phase, 0.335, 0.012, -0.26); // Sóng S
    // Sóng T tái cực
    v += gauss(phase, 0.54, 0.048, 0.30);
    return v;
  }

  function syncLivingVitals() {
    const tempVal = parseFloat(document.getElementById('vitalTemp')?.value) || 36.8;
    const hrVal = Math.max(40, Math.min(180, parseFloat(document.getElementById('vitalHr')?.value) || 80));
    const rrVal = Math.max(8, Math.min(45, parseFloat(document.getElementById('vitalRr')?.value) || 20));

    const enc = getActiveEncounter();
    const dkId = enc ? Number(g(enc, 'MaDotKham')) : null;
    const icds = dkId ? getIcdsByEncounter(dkId) : [];
    const clinicalText = `${g(enc, 'TienSuBenh')} ${g(enc, 'DienTienBenh')} ${g(enc, 'TrieuChung')}`.toLowerCase();
    const isAfib = /rung nhĩ|afib|nhịp không đều/.test(clinicalText) || icds.some((c) => String(g(c, 'MaICD10')).startsWith('I48'));

    ecgEngine.bpm = Math.round(hrVal);
    ecgEngine.rr = Math.round(rrVal);
    ecgEngine.temp = tempVal;
    ecgEngine.isAfib = isAfib;

    // Đồng bộ tốc độ chuyển động của 5 thẻ Sinh hiệu theo chỉ số thật
    const strip = document.getElementById('vitalsStrip');
    if (strip) {
      strip.style.setProperty('--hr-duration', `${(60 / hrVal).toFixed(3)}s`);
      strip.style.setProperty('--rr-duration', `${(60 / rrVal).toFixed(3)}s`);
      strip.style.setProperty('--temp-duration', tempVal >= 37.5 ? '1.25s' : '2.4s');
    }

    const tempCard = document.getElementById('vitalCardTemp');
    if (tempCard) tempCard.classList.toggle('is-fever', tempVal >= 37.5);

    const bpmEl = document.getElementById('ecgBpmValue');
    if (bpmEl) bpmEl.textContent = String(Math.round(hrVal));

    const rhythmEl = document.getElementById('ecgRhythmBadge');
    if (rhythmEl) {
      if (isAfib) {
        rhythmEl.textContent = 'Rung nhĩ (AFib)';
        rhythmEl.classList.add('is-alert');
      } else if (hrVal > 100) {
        rhythmEl.textContent = 'Nhịp nhanh xoang';
        rhythmEl.classList.add('is-alert');
      } else if (hrVal < 60) {
        rhythmEl.textContent = 'Nhịp chậm xoang';
        rhythmEl.classList.add('is-alert');
      } else {
        rhythmEl.textContent = 'Nhịp xoang đều';
        rhythmEl.classList.remove('is-alert');
      }
    }
  }

  function startLiveEcgMonitor() {
    if (ecgEngine.started) return;
    const canvas = document.getElementById('liveEcgCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ecgEngine.started = true;
    const W = canvas.width;
    const H = canvas.height;
    const baseY = H * 0.62;
    const ampPx = H * 0.48;
    const speedPxPerSec = 145; // tốc độ quét chuẩn monitor 25mm/s

    // Vẽ sẵn 1 dải sóng ban đầu để màn hình sống động ngay lập tức
    ecgEngine.points = new Array(W).fill(null);
    let initPhase = 0;
    const beatsPerPx = (ecgEngine.bpm / 60) / speedPxPerSec;
    for (let px = 0; px < W - 26; px++) {
      initPhase = (initPhase + beatsPerPx) % 1;
      ecgEngine.points[px] = baseY - sampleEcgVoltage(initPhase, ecgEngine.isAfib) * ampPx;
    }
    ecgEngine.x = W - 26;
    ecgEngine.phase = initPhase;

    function renderFrame(ts) {
      if (!ecgEngine.lastTime) ecgEngine.lastTime = ts;
      const dt = Math.min(0.05, (ts - ecgEngine.lastTime) / 1000);
      ecgEngine.lastTime = ts;

      if (!ecgEngine.paused && canvas.offsetParent !== null) {
        const steps = Math.max(1, Math.round(speedPxPerSec * dt));
        const effBpm = ecgEngine.isAfib ? ecgEngine.bpm * ecgEngine.beatJitter : ecgEngine.bpm;
        const phaseStep = (effBpm / 60) / speedPxPerSec;

        for (let s = 0; s < steps; s++) {
          ecgEngine.x = (ecgEngine.x + 1) % W;
          const prevPhase = ecgEngine.phase;
          ecgEngine.phase += phaseStep;
          if (ecgEngine.phase >= 1) {
            ecgEngine.phase -= 1;
            ecgEngine.lastBeatTriggered = false;
            // Rung nhĩ có khoảng R-R biến thiên nhẹ tự nhiên
            ecgEngine.beatJitter = 0.84 + Math.random() * 0.34;
          }
          if (!ecgEngine.lastBeatTriggered && prevPhase < 0.305 && ecgEngine.phase >= 0.305) {
            ecgEngine.lastBeatTriggered = true;
            pulseEcgBeatIndicator();
          }

          const y = baseY - sampleEcgVoltage(ecgEngine.phase, ecgEngine.isAfib) * ampPx;
          ecgEngine.points[ecgEngine.x] = y;

          // Tạo khoảng xóa phosphor phía trước đầu quét (giống máy monitor bệnh viện)
          for (let gIdx = 1; gIdx <= 22; gIdx++) {
            ecgEngine.points[(ecgEngine.x + gIdx) % W] = null;
          }
        }
      }

      // Vẽ lại khung sóng neon-emerald + đầu quét phát sáng
      ctx.clearRect(0, 0, W, H);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Lớp hào quang mềm (glow)
      ctx.save();
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.35)';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      let startedPath = false;
      for (let i = 0; i < W; i++) {
        const py = ecgEngine.points[i];
        if (py === null) {
          startedPath = false;
        } else {
          if (!startedPath) { ctx.moveTo(i, py); startedPath = true; }
          else ctx.lineTo(i, py);
        }
      }
      ctx.stroke();

      // Lớp nét điện tâm đồ sắc nét
      ctx.strokeStyle = '#34D399';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      // Chấm sáng phosphor tại đầu quét hiện tại
      const headY = ecgEngine.points[ecgEngine.x];
      if (headY !== null) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(ecgEngine.x, headY, 3.6, 0, Math.PI * 2);
        ctx.fillStyle = '#ECFDF5';
        ctx.shadowColor = '#34D399';
        ctx.shadowBlur = 12;
        ctx.fill();
        ctx.restore();
      }

      requestAnimationFrame(renderFrame);
    }

    requestAnimationFrame(renderFrame);
  }

  // ---------- 7. KHỞI TẠO ----------
  document.addEventListener('DOMContentLoaded', async () => {
    bindEvents();

    // Cập nhật ngay tốc độ nhịp tim / nhịp thở / nhiệt độ khi bác sĩ chỉnh trực tiếp ô sinh hiệu
    ['vitalTemp', 'vitalBp', 'vitalHr', 'vitalSpo2', 'vitalRr'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('input', syncLivingVitals);
    });

    const btnToggleEcg = document.getElementById('btnToggleEcg');
    if (btnToggleEcg) {
      btnToggleEcg.addEventListener('click', () => {
        ecgEngine.paused = !ecgEngine.paused;
        btnToggleEcg.textContent = ecgEngine.paused ? '▶ Tiếp tục' : '❚❚ Tạm dừng';
      });
    }

    await refreshFromSql(true);
    syncLivingVitals();
    startLiveEcgMonitor();
    const startScreen = canAccessScreen(state.currentRole.defaultScreen) ? state.currentRole.defaultScreen : 'dashboard';
    switchScreen(startScreen);
    if (state.currentRole.id === 'doctor' && state.activeDotKhamId) {
      await runLiveAiAnalysis(state.activeDotKhamId);
    }
  });
})();
