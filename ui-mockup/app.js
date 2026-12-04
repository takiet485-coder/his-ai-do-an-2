/* =========================================================
   MedAI HIS — Pure Vanilla JavaScript State & Interactions
   Works directly via file:// with zero external dependencies
   ========================================================= */

(function () {
  'use strict';

  // ---------- 1. MOCK DATA & CENTRAL STATE ----------
  const SCREEN_TITLES = {
    login: 'Đăng nhập & Phân quyền 8 vai trò (RBAC)',
    dashboard: 'Dashboard Tổng quan Lâm sàng',
    reception: 'Tiếp đón & Quản lý Bệnh nhân',
    encounter: 'Khám bệnh & Kê đơn thuốc (#ENC-1005)',
    emr: 'Chi tiết & Ký số HSBAĐT',
    admin: 'Quản trị Hệ thống & Nhật ký Kiểm toán'
  };

  const RBAC_ROLES = [
    {
      id: 'doctor',
      num: 1,
      name: 'Bác sĩ khám bệnh',
      user: 'BS. Trần Minh Quang',
      username: 'bs.tranminhquang',
      avatar: 'TQ',
      scope: 'Khám lâm sàng, ICD-10, Kê đơn, Duyệt gợi ý AI & Ký số HSBAĐT',
      perms: ['Khám bệnh', 'ICD-10', 'Kê đơn', 'Duyệt AI', 'Ký số'],
      defaultScreen: 'encounter'
    },
    {
      id: 'nurse',
      num: 2,
      name: 'Điều dưỡng',
      user: 'ĐD. Phạm Thu Hà',
      username: 'dd.phamthuha',
      avatar: 'TH',
      scope: 'Đo dấu hiệu sinh tồn, ghi phiếu chăm sóc & thực hiện y lệnh',
      perms: ['Sinh hiệu', 'Phiếu chăm sóc', 'Y lệnh'],
      defaultScreen: 'dashboard'
    },
    {
      id: 'receptionist',
      num: 3,
      name: 'Lễ tân / Tiếp đón',
      user: 'LT. Nguyễn Lan Anh',
      username: 'lt.nguyenlananh',
      avatar: 'LA',
      scope: 'Tra cứu CCCD/BHYT, lập hồ sơ hành chính, khai báo tiền sử dị ứng',
      perms: ['Tra cứu CCCD', 'Hành chính', 'Dị ứng'],
      defaultScreen: 'reception'
    },
    {
      id: 'lab',
      num: 4,
      name: 'Kỹ thuật viên CLS',
      user: 'KTV. Đỗ Quốc Bảo',
      username: 'ktv.doquocbao',
      avatar: 'QB',
      scope: 'Tiếp nhận chỉ định xét nghiệm, CĐHA (X-Quang/CT) và trả kết quả',
      perms: ['Xét nghiệm', 'CĐHA', 'Trả kết quả'],
      defaultScreen: 'encounter'
    },
    {
      id: 'pharmacist',
      num: 5,
      name: 'Dược sĩ lâm sàng',
      user: 'DS. Lê Hoàng Yến',
      username: 'ds.lehoangyen',
      avatar: 'HY',
      scope: 'Duyệt đơn thuốc, rà soát cảnh báo tương tác AI & cấp phát dược',
      perms: ['Duyệt đơn', 'An toàn thuốc AI', 'Cấp phát'],
      defaultScreen: 'encounter'
    },
    {
      id: 'cashier',
      num: 6,
      name: 'Thu ngân / Viện phí',
      user: 'TN. Vũ Minh Châu',
      username: 'tn.vuminhchau',
      avatar: 'MC',
      scope: 'Tính chi phí BHYT, thu tạm ứng, thanh toán viện phí & hóa đơn',
      perms: ['BHYT', 'Tạm ứng', 'Hóa đơn'],
      defaultScreen: 'dashboard'
    },
    {
      id: 'khth',
      num: 7,
      name: 'Kế hoạch tổng hợp',
      user: 'KHTH. Bùi Đức Mạnh',
      username: 'khth.buiducmanh',
      avatar: 'DM',
      scope: 'Kiểm duyệt tính đầy đủ HSBAĐT, lưu trữ điện tử & báo cáo Bộ Y tế',
      perms: ['Kiểm duyệt HSBA', 'Lưu trữ', 'Thống kê'],
      defaultScreen: 'emr'
    },
    {
      id: 'admin',
      num: 8,
      name: 'Quản trị hệ thống',
      user: 'QT. Hoàng Gia Huy',
      username: 'admin.hoanggiahuy',
      avatar: 'GH',
      scope: 'Quản lý RBAC, giám sát NhatKyTruyCap, NhatKyAI & Backup/Restore',
      perms: ['RBAC', 'NhatKyAI', 'NhatKyTruyCap', 'Backup/Restore'],
      defaultScreen: 'admin'
    }
  ];

  const MOCK_PATIENTS_CCCD = {
    '001062018492': {
      id: 'BN-2026-0842',
      fullName: 'Nguyễn Văn An',
      cccd: '001062018492',
      dob: '15/04/1962 (64 tuổi)',
      gender: 'Nam',
      bhyt: 'DN4010123456789',
      phone: '0912 458 790',
      address: 'Số 42 Phố Láng Hạ, Quận Đống Đa, TP. Hà Nội',
      emergency: 'Nguyễn Minh Tuấn (Con trai) - 0988 120 334',
      history: 'Rung nhĩ mạn tính (đang dùng Warfarin 5mg/ngày), Tăng huyết áp độ 2',
      allergies: [
        { name: 'Amoxicillin', severity: 'Nặng', reaction: 'Phát ban toàn thân, khó thở' }
      ]
    },
    '079188024511': {
      id: 'BN-2026-0845',
      fullName: 'Trần Thị Mai',
      cccd: '079188024511',
      dob: '22/09/1988 (38 tuổi)',
      gender: 'Nữ',
      bhyt: 'GD4790987654321',
      phone: '0903 771 215',
      address: '118 Đường Nguyễn Trãi, Quận Thanh Xuân, TP. Hà Nội',
      emergency: 'Trần Văn Nam (Chồng) - 0903 771 216',
      history: 'Hen phế quản nhẹ kiểm soát tốt',
      allergies: [
        { name: 'Ibuprofen', severity: 'Trung bình', reaction: 'Mề đay, sưng môi' }
      ]
    },
    '036075009128': {
      id: 'BN-2026-0849',
      fullName: 'Lê Hoàng Phúc',
      cccd: '036075009128',
      dob: '08/11/1975 (51 tuổi)',
      gender: 'Nam',
      bhyt: 'TE1360554433221',
      phone: '0976 310 882',
      address: 'Số 19 Ngõ 85 Xuân Thủy, Quận Cầu Giấy, TP. Hà Nội',
      emergency: 'Lê Thị Hoa (Vợ) - 0976 310 883',
      history: 'Đái tháo đường type 2, Rối loạn lipid máu',
      allergies: []
    }
  };

  const DASHBOARD_QUEUE = [
    {
      encounterId: '#ENC-1005',
      patient: 'Nguyễn Văn An',
      meta: 'Nam • 64 tuổi',
      reason: 'Sốt cao 38.6°C, ho đờm vàng, khó thở nhẹ',
      allergy: 'Amoxicillin',
      status: 'Đang khám',
      highlight: true
    },
    {
      encounterId: '#ENC-1006',
      patient: 'Trần Thị Mai',
      meta: 'Nữ • 38 tuổi',
      reason: 'Ho khan kéo dài 2 tuần, khò khè về đêm',
      allergy: 'Ibuprofen',
      status: 'Chờ kết quả CLS',
      highlight: false
    },
    {
      encounterId: '#ENC-1007',
      patient: 'Lê Hoàng Phúc',
      meta: 'Nam • 51 tuổi',
      reason: 'Tái khám định kỳ Đái tháo đường type 2',
      allergy: 'Không',
      status: 'Chờ khám',
      highlight: false
    },
    {
      encounterId: '#ENC-1008',
      patient: 'Phạm Thị Kim Oanh',
      meta: 'Nữ • 71 tuổi',
      reason: 'Chóng mặt, huyết áp tăng 165/95 mmHg',
      allergy: 'Sulfonamide',
      status: 'Chờ khám',
      highlight: false
    },
    {
      encounterId: '#ENC-1009',
      patient: 'Đặng Văn Hùng',
      meta: 'Nam • 45 tuổi',
      reason: 'Đau thượng vị âm ỉ sau ăn, ợ chua',
      allergy: 'Không',
      status: 'Chờ khám',
      highlight: false
    }
  ];

  const AI_ICD_SUGGESTIONS = [
    { code: 'J18.9', name: 'Viêm phổi, không đặc hiệu', confidence: 91 },
    { code: 'J20.9', name: 'Viêm phế quản cấp, không đặc hiệu', confidence: 74 },
    { code: 'J06.9', name: 'Nhiễm khuẩn đường hô hấp trên cấp', confidence: 52 }
  ];

  // Live mutable application state
  const state = {
    currentScreen: 'encounter',
    currentRole: RBAC_ROLES[0],
    patient: JSON.parse(JSON.stringify(MOCK_PATIENTS_CCCD['001062018492'])),
    selectedIcds: [
      { code: 'I48.9', name: 'Rung nhĩ và cuồng nhĩ, không đặc hiệu (Bệnh nền)', fromAi: false }
    ],
    prescriptions: [
      {
        id: 'rx-1',
        name: 'Coumadin 5mg',
        activeIngredient: 'Warfarin sodium',
        dose: '1 viên/ngày (uống 20h tối)',
        days: '30 ngày'
      },
      {
        id: 'rx-2',
        name: 'Aspirin 81mg',
        activeIngredient: 'Acid acetylsalicylic',
        dose: '1 viên/ngày (uống sáng sau ăn)',
        days: '30 ngày'
      }
    ],
    aiDecision: null, // 'confirmed' | 'rejected' | null
    emrSigned: false,
    pendingSignCount: 19,
    aiConfirmedCount: 43,
    aiTotalCount: 50,
    aiLogs: [
      {
        time: '03/12/2026 09:52:14',
        pseudoId: 'PID-8492A',
        task: 'Cảnh báo tương tác thuốc',
        suggestion: 'CẢNH BÁO CAO: Warfarin (Coumadin 5mg) + Aspirin 81mg — Tăng nguy cơ xuất huyết',
        doctor: 'BS. Trần Minh Quang',
        decision: 'Đang chờ xác nhận',
        decisionType: 'pending'
      },
      {
        time: '03/12/2026 09:51:40',
        pseudoId: 'PID-8492A',
        task: 'Gợi ý mã ICD-10',
        suggestion: 'Top-3: J18.9 (91%), J20.9 (74%), J06.9 (52%)',
        doctor: 'BS. Trần Minh Quang',
        decision: 'Đang chờ xác nhận',
        decisionType: 'pending'
      },
      {
        time: '03/12/2026 09:18:05',
        pseudoId: 'PID-7319C',
        task: 'Gợi ý mã ICD-10',
        suggestion: 'J45.9 Hen phế quản không đặc hiệu (89%)',
        doctor: 'BS. Trần Minh Quang',
        decision: 'Xác nhận áp dụng',
        decisionType: 'confirmed'
      },
      {
        time: '03/12/2026 08:47:22',
        pseudoId: 'PID-6104B',
        task: 'AI Tóm tắt bệnh án',
        suggestion: 'Tóm tắt quá trình điều trị ngoại trú tăng huyết áp',
        doctor: 'BS. Nguyễn Hải Nam',
        decision: 'Xác nhận áp dụng',
        decisionType: 'confirmed'
      },
      {
        time: '03/12/2026 08:15:09',
        pseudoId: 'PID-5028F',
        task: 'Gợi ý mã ICD-10',
        suggestion: 'K29.7 Viêm dạ dày không đặc hiệu (64%)',
        doctor: 'BS. Nguyễn Hải Nam',
        decision: 'Từ chối',
        decisionType: 'rejected'
      }
    ],
    accessLogs: [
      {
        time: '03/12/2026 09:50:12',
        account: 'bs.tranminhquang (Bác sĩ)',
        action: 'Mở đợt khám & xem kết quả CLS',
        target: '#ENC-1005 / BN-2026-0842',
        ip: '10.24.18.42',
        status: 'Thành công',
        ok: true
      },
      {
        time: '03/12/2026 09:45:03',
        account: 'ktv.doquocbao (KTV CLS)',
        action: 'Trả kết quả X-Quang ngực & CRP',
        target: '#ENC-1005',
        ip: '10.24.20.11',
        status: 'Thành công',
        ok: true
      },
      {
        time: '03/12/2026 09:12:48',
        account: 'lt.nguyenlananh (Lễ tân)',
        action: 'Tra cứu CCCD & khai báo dị ứng Amoxicillin',
        target: 'BN-2026-0842',
        ip: '10.24.10.05',
        status: 'Thành công',
        ok: true
      },
      {
        time: '03/12/2026 08:55:19',
        account: 'tn.vuminhchau (Thu ngân)',
        action: 'Thử truy cập chức năng Ký số HSBAĐT',
        target: 'HSBA-2026-1002',
        ip: '10.24.14.19',
        status: 'Bị chặn (RBAC)',
        ok: false
      },
      {
        time: '03/12/2026 02:00:00',
        account: 'system.scheduler (Hệ thống)',
        action: 'Sao lưu tự động CSDL hàng ngày (AES-256)',
        target: 'his_backup_20261203_0200.sql.enc',
        ip: '127.0.0.1',
        status: 'Thành công',
        ok: true
      }
    ]
  };

  // ---------- 2. HELPERS ----------
  function nowTimestamp() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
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
      setTimeout(() => toast.remove(), 260);
    }, 3400);
  }

  function addAccessLog(action, target, ok = true) {
    state.accessLogs.unshift({
      time: nowTimestamp(),
      account: `${state.currentRole.username} (${state.currentRole.name})`,
      action,
      target,
      ip: '10.24.18.42',
      status: ok ? 'Thành công' : 'Bị chặn (RBAC)',
      ok
    });
    renderAccessLogs();
  }

  function addAiLog(task, suggestion, decision, decisionType) {
    state.aiLogs.unshift({
      time: nowTimestamp(),
      pseudoId: 'PID-8492A',
      task,
      suggestion,
      doctor: state.currentRole.user,
      decision,
      decisionType
    });
    renderAiLogs();
  }

  function hasWarfarinAspirinInteraction() {
    const hasWarfarin = state.prescriptions.some((p) =>
      /coumadin|warfarin/i.test(p.name + ' ' + p.activeIngredient)
    );
    const hasAspirin = state.prescriptions.some((p) =>
      /aspirin|acetylsalicylic/i.test(p.name + ' ' + p.activeIngredient)
    );
    return hasWarfarin && hasAspirin;
  }

  // ---------- 3. NAVIGATION ----------
  function switchScreen(screenId) {
    state.currentScreen = screenId;
    document.querySelectorAll('.screen').forEach((el) => {
      el.classList.toggle('active', el.id === 'screen-' + screenId);
    });
    document.querySelectorAll('.nav-item[data-screen]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.screen === screenId);
    });
    document.getElementById('topbarBreadcrumb').textContent = SCREEN_TITLES[screenId] || '';
    if (screenId === 'emr') {
      syncEmrDocument();
    }
  }

  function switchEncounterTab(tabId) {
    document.querySelectorAll('.tab-btn[data-tab]').forEach((btn) => {
      const isTarget = btn.dataset.tab === tabId;
      btn.classList.toggle('active', isTarget);
      btn.setAttribute('aria-selected', isTarget ? 'true' : 'false');
    });
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === 'tab-' + tabId);
    });
  }

  // ---------- 4. RENDERERS ----------
  function renderRbacMatrix() {
    const grid = document.getElementById('rbacGrid');
    grid.innerHTML = '';
    RBAC_ROLES.forEach((role) => {
      const card = document.createElement('div');
      card.className = 'rbac-item' + (state.currentRole.id === role.id ? ' selected' : '');
      card.innerHTML = `
        <div class="rbac-head">
          <span class="rbac-name">${role.num}. ${role.name}</span>
          <span class="badge ${state.currentRole.id === role.id ? 'badge-teal' : 'badge-gray'}">${role.avatar}</span>
        </div>
        <div class="rbac-scope">${role.scope}</div>
        <div class="rbac-perms">
          ${role.perms.map((p) => `<span class="perm-chip">${p}</span>`).join('')}
        </div>
      `;
      card.addEventListener('click', () => {
        document.getElementById('loginRoleSelect').value = role.id;
        document.getElementById('loginUsername').value = role.username;
        applyRole(role.id, false);
        showToast(`Đã chọn vai trò: ${role.name} (${role.user})`, 'success');
      });
      grid.appendChild(card);
    });
  }

  function applyRole(roleId, navigate) {
    const found = RBAC_ROLES.find((r) => r.id === roleId) || RBAC_ROLES[0];
    state.currentRole = found;
    document.getElementById('sidebarUserAvatar').textContent = found.avatar;
    document.getElementById('sidebarUserName').textContent = found.user;
    document.getElementById('sidebarUserRole').textContent = found.name;
    document.getElementById('topbarRoleChip').textContent = `Vai trò: ${found.name}`;
    renderRbacMatrix();
    if (navigate) {
      addAccessLog('Đăng nhập hệ thống (RBAC)', `Phiên ${found.name}`, true);
      showToast(`Đăng nhập thành công với vai trò ${found.name}`, 'success');
      switchScreen(found.defaultScreen);
    }
  }

  function renderDashboardQueue() {
    const filter = document.getElementById('dashStatusFilter').value;
    const tbody = document.getElementById('dashboardQueueBody');
    const rows = DASHBOARD_QUEUE.filter((item) => filter === 'all' || item.status === filter);
    tbody.innerHTML = rows
      .map((row) => {
        let statusClass = 'badge-gray';
        if (row.status === 'Đang khám') statusClass = 'badge-navy';
        if (row.status === 'Chờ kết quả CLS') statusClass = 'badge-warning';

        const allergyHtml =
          row.allergy !== 'Không'
            ? `<span class="badge badge-orange">Dị ứng: ${row.allergy}</span>`
            : `<span class="text-muted text-xs">Chưa ghi nhận</span>`;

        return `
          <tr class="${row.highlight ? 'row-highlight' : ''}">
            <td><strong>${row.encounterId}</strong></td>
            <td><strong>${row.patient}</strong><div class="text-xs text-muted">${row.meta}</div></td>
            <td>${row.reason}</td>
            <td>${allergyHtml}</td>
            <td><span class="badge ${statusClass}">${row.status}</span></td>
            <td class="text-right">
              <button class="btn ${row.highlight ? 'btn-primary' : 'btn-outline'} btn-sm" type="button" data-open-encounter="${row.encounterId}">
                Vào khám
              </button>
            </td>
          </tr>
        `;
      })
      .join('');

    tbody.querySelectorAll('[data-open-encounter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchScreen('encounter');
        showToast(`Đã mở màn hình Khám bệnh & Kê đơn (${btn.dataset.openEncounter})`, 'success');
      });
    });

    // Update KPI numbers
    document.getElementById('kpiPendingSign').textContent = state.pendingSignCount;
    const rate = Math.round((state.aiConfirmedCount / state.aiTotalCount) * 100);
    document.getElementById('kpiAiConfirmedRate').textContent = `${rate}%`;
    document.getElementById('kpiAiConfirmedCount').innerHTML =
      `<strong>${state.aiConfirmedCount} / ${state.aiTotalCount}</strong> phiên hỗ trợ bác sĩ xác nhận`;
  }

  function renderPatientAndAllergies() {
    const p = state.patient;
    // Reception inputs
    document.getElementById('recPatientId').textContent = p.id;
    document.getElementById('recFullName').value = p.fullName;
    document.getElementById('recCccd').value = p.cccd;
    document.getElementById('recDob').value = p.dob;
    document.getElementById('recGender').value = p.gender;
    document.getElementById('recBhyt').value = p.bhyt;
    document.getElementById('recPhone').value = p.phone;
    document.getElementById('recAddress').value = p.address;
    document.getElementById('recEmergency').value = p.emergency;
    document.getElementById('recHistory').value = p.history;

    // Reception allergy list
    const recList = document.getElementById('receptionAllergyList');
    if (p.allergies.length === 0) {
      recList.innerHTML = `<div class="text-xs text-muted">Chưa có tiền sử dị ứng được khai báo.</div>`;
    } else {
      recList.innerHTML = p.allergies
        .map(
          (al, idx) => `
          <div class="allergy-tag-row">
            <div>
              <strong style="color:#C2410C;">${al.name}</strong>
              <span class="badge badge-orange" style="margin-left:6px;">${al.severity}</span>
              <div class="text-xs text-muted" style="margin-top:2px;">Biểu hiện: ${al.reaction || 'Chưa rõ'}</div>
            </div>
            <button type="button" class="btn btn-danger-ghost" data-remove-allergy="${idx}">Xóa</button>
          </div>
        `
        )
        .join('');

      recList.querySelectorAll('[data-remove-allergy]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const i = Number(btn.dataset.removeAllergy);
          const removed = state.patient.allergies.splice(i, 1)[0];
          renderPatientAndAllergies();
          showToast(`Đã xóa khai báo dị ứng: ${removed.name}`, 'warning');
        });
      });
    }

    // Sync to Encounter header
    document.getElementById('encPatientName').textContent = p.fullName;
    document.getElementById('encPatientHistory').textContent = p.history;
    const allergyChip = document.getElementById('encAllergyChip');
    const allergyText = document.getElementById('encAllergyText');
    if (p.allergies.length > 0) {
      allergyChip.classList.remove('hidden');
      allergyText.textContent = 'Dị ứng: ' + p.allergies.map((a) => a.name).join(', ');
    } else {
      allergyChip.classList.add('hidden');
    }

    syncEmrDocument();
  }

  function renderSelectedIcds() {
    const html = state.selectedIcds
      .map(
        (item, idx) => `
        <span class="icd-tag ${item.fromAi ? 'from-ai' : ''}">
          <span class="icd-tag-code">${item.code}</span>
          <span>${item.name}</span>
          ${item.fromAi ? '<span class="badge badge-teal" style="padding:1px 5px;font-size:10px;">AI</span>' : ''}
          <button type="button" class="icd-tag-remove" data-remove-icd="${idx}" title="Xóa mã">&times;</button>
        </span>
      `
      )
      .join('');

    const quickList = document.getElementById('quickSelectedIcdList');
    const fullList = document.getElementById('fullSelectedIcdList');
    quickList.innerHTML = html || '<span class="text-xs text-muted">Chưa chọn mã chẩn đoán ICD-10.</span>';
    fullList.innerHTML = html || '<span class="text-xs text-muted">Chưa chọn mã chẩn đoán ICD-10.</span>';
    document.getElementById('tabIcdCount').textContent = state.selectedIcds.length;

    document.querySelectorAll('[data-remove-icd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.emrSigned) {
          showToast('Hồ sơ đã ký số & khóa, không thể chỉnh sửa chẩn đoán!', 'danger');
          return;
        }
        const idx = Number(btn.dataset.removeIcd);
        state.selectedIcds.splice(idx, 1);
        renderSelectedIcds();
        renderAiIcdSuggestions();
        syncEmrDocument();
      });
    });
  }

  function addIcdCode(code, name, fromAi) {
    if (state.emrSigned) {
      showToast('Hồ sơ đã ký số & khóa, không thể thêm mã chẩn đoán!', 'danger');
      return false;
    }
    const exists = state.selectedIcds.some((item) => item.code === code);
    if (exists) {
      showToast(`Mã ICD-10 ${code} đã có trong chẩn đoán hiện tại.`, 'warning');
      return false;
    }
    state.selectedIcds.unshift({ code, name, fromAi: Boolean(fromAi) });
    renderSelectedIcds();
    renderAiIcdSuggestions();
    syncEmrDocument();
    return true;
  }

  function renderAiIcdSuggestions() {
    const container = document.getElementById('aiIcdSuggestList');
    container.innerHTML = AI_ICD_SUGGESTIONS.map((item) => {
      const isApplied = state.selectedIcds.some((s) => s.code === item.code);
      return `
        <div class="icd-suggest-item ${isApplied ? 'applied' : ''}">
          <div class="icd-suggest-top">
            <div class="icd-suggest-info">
              <span class="icd-code-badge">${item.code}</span>
              <span class="icd-name-text">${item.name}</span>
            </div>
            <button type="button" class="btn-apply-icd ${isApplied ? 'applied' : ''}" data-apply-icd="${item.code}">
              ${isApplied ? 'Đã áp dụng ✓' : 'Áp dụng'}
            </button>
          </div>
          <div class="icd-bar-row">
            <div class="icd-bar-track">
              <div class="icd-bar-fill" style="width:${item.confidence}%"></div>
            </div>
            <span class="icd-pct">${item.confidence}%</span>
          </div>
        </div>
      `;
    }).join('');

    container.querySelectorAll('[data-apply-icd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = AI_ICD_SUGGESTIONS.find((x) => x.code === btn.dataset.applyIcd);
        if (found && addIcdCode(found.code, found.name, true)) {
          showToast(`Đã áp dụng gợi ý AI: ${found.code} — ${found.name}`, 'success');
        }
      });
    });
  }

  function renderPrescriptions() {
    const interaction = hasWarfarinAspirinInteraction();
    const quickBody = document.getElementById('quickRxTableBody');
    const fullBody = document.getElementById('fullRxTableBody');

    document.getElementById('tabRxCount').textContent = state.prescriptions.length;
    const rxBadge = document.getElementById('quickRxAlertBadge');
    const drugCard = document.getElementById('aiDrugAlertCard');
    const headline = document.getElementById('drugAlertHeadline');
    const body = document.getElementById('drugAlertBody');

    if (interaction) {
      rxBadge.className = 'badge badge-danger';
      rxBadge.textContent = '1 tương tác mức độ CAO';
      drugCard.classList.remove('resolved');
      headline.textContent = 'CẢNH BÁO CAO: Tương tác Warfarin + Aspirin — Tăng nguy cơ xuất huyết nghiêm trọng';
      body.innerHTML =
        '<strong>Coumadin 5mg (Warfarin)</strong> dùng đồng thời với <strong>Aspirin 81mg</strong> làm tăng nguy cơ xuất huyết tiêu hóa và nội sọ (INR hiện tại: 2.8). Khuyến nghị rà soát ngừng Aspirin hoặc theo dõi sát INR.';
    } else {
      rxBadge.className = 'badge badge-success';
      rxBadge.textContent = 'Đơn thuốc đã an toàn';
      drugCard.classList.add('resolved');
      headline.textContent = 'ĐÃ GIẢI QUYẾT: Không còn tương tác nghiêm trọng Warfarin + Aspirin';
      body.innerHTML =
        'Đơn thuốc hiện tại không ghi nhận cặp tương tác chống chỉ định hoặc mức độ cao. Tiếp tục theo dõi INR định kỳ cho bệnh nhân dùng Warfarin.';
    }

    quickBody.innerHTML = state.prescriptions
      .map((rx) => {
        const isRisk =
          interaction && /coumadin|warfarin|aspirin|acetylsalicylic/i.test(rx.name + ' ' + rx.activeIngredient);
        return `
          <tr class="${isRisk ? 'row-danger' : ''}">
            <td><strong>${rx.name}</strong><div class="text-xs text-muted">${rx.activeIngredient}</div></td>
            <td>${rx.name.match(/\d+\s*mg/i) ? rx.name.match(/\d+\s*mg/i)[0] : 'Theo đơn'}</td>
            <td>${rx.dose}</td>
            <td>${rx.days}</td>
            <td>
              ${
                isRisk
                  ? '<span class="badge badge-danger">Tương tác xuất huyết CAO</span>'
                  : '<span class="badge badge-success">An toàn</span>'
              }
            </td>
          </tr>
        `;
      })
      .join('');

    fullBody.innerHTML = state.prescriptions
      .map((rx, idx) => {
        const isRisk =
          interaction && /coumadin|warfarin|aspirin|acetylsalicylic/i.test(rx.name + ' ' + rx.activeIngredient);
        return `
          <tr class="${isRisk ? 'row-danger' : ''}">
            <td><strong>${rx.name}</strong></td>
            <td>${rx.activeIngredient}</td>
            <td>${rx.dose}</td>
            <td>${rx.days}</td>
            <td>
              ${
                isRisk
                  ? '<span class="badge badge-danger">Warfarin + Aspirin (CAO)</span>'
                  : '<span class="badge badge-success">Không tương tác</span>'
              }
            </td>
            <td class="text-right">
              <button type="button" class="btn btn-danger-ghost" data-remove-rx="${idx}">Xóa khỏi đơn</button>
            </td>
          </tr>
        `;
      })
      .join('');

    fullBody.querySelectorAll('[data-remove-rx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.emrSigned) {
          showToast('Hồ sơ đã ký số & khóa, không thể thay đổi đơn thuốc!', 'danger');
          return;
        }
        const i = Number(btn.dataset.removeRx);
        const removed = state.prescriptions.splice(i, 1)[0];
        renderPrescriptions();
        syncEmrDocument();
        showToast(`Đã gỡ ${removed.name} khỏi đơn thuốc.`, 'success');
      });
    });
  }

  function syncEmrDocument() {
    const p = state.patient;
    document.getElementById('emrPatientName').textContent = p.fullName;
    document.getElementById('emrAllergyValue').textContent =
      p.allergies.length > 0
        ? p.allergies.map((a) => `${a.name} (${a.severity} — ${a.reaction})`).join('; ')
        : 'Chưa ghi nhận dị ứng';

    const chief = document.getElementById('symptomChief').value;
    const exam = document.getElementById('symptomExam').value;
    document.getElementById('emrSymptomsText').innerHTML =
      `<strong>Triệu chứng &amp; Khám:</strong> ${chief} <em>Khám thực thể:</em> ${exam}`;

    const icdWrap = document.getElementById('emrIcdSummary');
    icdWrap.innerHTML =
      '<strong>Chẩn đoán ICD-10:</strong> ' +
      (state.selectedIcds.length > 0
        ? state.selectedIcds.map((i) => `<span class="badge badge-navy" style="margin:2px 4px 2px 0;">${i.code} — ${i.name}</span>`).join('')
        : '<span class="text-danger">Chưa có mã chẩn đoán ICD-10</span>');

    const rxWrap = document.getElementById('emrRxSummary');
    rxWrap.innerHTML =
      '<strong>Đơn thuốc điều trị:</strong><ul style="margin:6px 0 0 18px;padding:0;">' +
      state.prescriptions
        .map((r) => `<li><strong>${r.name}</strong> (${r.activeIngredient}) — ${r.dose}, dùng ${r.days}</li>`)
        .join('') +
      '</ul>';
  }

  function renderAiLogs() {
    const tbody = document.getElementById('aiLogTableBody');
    tbody.innerHTML = state.aiLogs
      .map((log) => {
        let badgeCls = 'badge-warning';
        if (log.decisionType === 'confirmed') badgeCls = 'badge-success';
        if (log.decisionType === 'rejected') badgeCls = 'badge-gray';
        return `
          <tr>
            <td class="text-xs">${log.time}</td>
            <td><code>${log.pseudoId}</code></td>
            <td><strong>${log.task}</strong></td>
            <td>${log.suggestion}</td>
            <td>${log.doctor}</td>
            <td><span class="badge ${badgeCls}">${log.decision}</span></td>
          </tr>
        `;
      })
      .join('');
  }

  function renderAccessLogs() {
    const q = (document.getElementById('accessLogSearch').value || '').trim().toLowerCase();
    const tbody = document.getElementById('accessLogTableBody');
    const filtered = state.accessLogs.filter(
      (l) =>
        !q ||
        l.account.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.target.toLowerCase().includes(q)
    );
    tbody.innerHTML = filtered
      .map(
        (l) => `
        <tr>
          <td class="text-xs">${l.time}</td>
          <td><strong>${l.account}</strong></td>
          <td>${l.action}</td>
          <td><code>${l.target}</code></td>
          <td class="text-xs">${l.ip}</td>
          <td><span class="badge ${l.ok ? 'badge-success' : 'badge-danger'}">${l.status}</span></td>
        </tr>
      `
      )
      .join('');
  }

  // ---------- 5. EVENT BINDINGS ----------
  function bindEvents() {
    // Sidebar navigation
    document.querySelectorAll('.nav-item[data-screen]').forEach((btn) => {
      btn.addEventListener('click', () => switchScreen(btn.dataset.screen));
    });

    // Quick navigation buttons
    document.querySelectorAll('[data-go-screen]').forEach((btn) => {
      btn.addEventListener('click', () => switchScreen(btn.dataset.goScreen));
    });

    // Screen 1: Login form
    document.getElementById('loginRoleSelect').addEventListener('change', (e) => {
      const role = RBAC_ROLES.find((r) => r.id === e.target.value);
      if (role) {
        document.getElementById('loginUsername').value = role.username;
        applyRole(role.id, false);
      }
    });

    document.getElementById('loginForm').addEventListener('submit', (e) => {
      e.preventDefault();
      applyRole(document.getElementById('loginRoleSelect').value, true);
    });

    // Screen 2: Dashboard filter
    document.getElementById('dashStatusFilter').addEventListener('change', renderDashboardQueue);

    // Screen 3: CCCD search & quick chips
    function lookupCccd(cccdValue) {
      const key = cccdValue.trim();
      const found = MOCK_PATIENTS_CCCD[key];
      if (!found) {
        showToast(`Không tìm thấy CCCD "${key}" trong dữ liệu mẫu. Hãy thử 001062018492.`, 'warning');
        return;
      }
      state.patient = JSON.parse(JSON.stringify(found));
      document.getElementById('cccdSearchInput').value = key;
      renderPatientAndAllergies();
      addAccessLog('Tra cứu hồ sơ bệnh nhân qua CCCD', `${found.id} (${found.fullName})`);
      showToast(`Đã tải thông tin bệnh nhân: ${found.fullName} (${found.id})`, 'success');
    }

    document.getElementById('btnSearchCccd').addEventListener('click', () => {
      lookupCccd(document.getElementById('cccdSearchInput').value);
    });

    document.querySelectorAll('.chip-btn[data-cccd]').forEach((btn) => {
      btn.addEventListener('click', () => lookupCccd(btn.dataset.cccd));
    });

    document.getElementById('btnSimulateQr').addEventListener('click', () => {
      lookupCccd('001062018492');
      showToast('Quét QR thẻ BHYT thành công — Hợp lệ tuyến đúng (hưởng 80%)', 'success');
    });

    document.getElementById('btnAddAllergy').addEventListener('click', () => {
      const name = document.getElementById('newAllergyName').value.trim();
      const severity = document.getElementById('newAllergySeverity').value;
      const reaction = document.getElementById('newAllergyReaction').value.trim() || 'Phản ứng dị ứng';
      if (!name) {
        showToast('Vui lòng nhập tên thuốc hoặc dị nguyên cần khai báo.', 'warning');
        return;
      }
      state.patient.allergies.push({ name, severity, reaction });
      document.getElementById('newAllergyName').value = '';
      document.getElementById('newAllergyReaction').value = '';
      renderPatientAndAllergies();
      addAccessLog('Cập nhật tiền sử dị ứng', `${state.patient.id} (+${name})`);
      showToast(`Đã thêm cảnh báo dị ứng màu cam: ${name} (${severity})`, 'success');
    });

    document.getElementById('btnSavePatient').addEventListener('click', () => {
      state.patient.fullName = document.getElementById('recFullName').value.trim() || state.patient.fullName;
      state.patient.history = document.getElementById('recHistory').value.trim();
      renderPatientAndAllergies();
      addAccessLog('Lưu thông tin hành chính bệnh nhân', `${state.patient.id} (${state.patient.fullName})`);
      showToast('Đã lưu thông tin bệnh nhân & đồng bộ sang màn Khám bệnh (#ENC-1005)!', 'success');
    });

    // Screen 4: Encounter Tabs
    document.querySelectorAll('.tab-btn[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchEncounterTab(btn.dataset.tab));
    });
    document.querySelectorAll('[data-switch-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchEncounterTab(btn.dataset.switchTab));
    });

    // Add ICD manually (Tab 1 & Tab 3)
    function handleManualIcd(selectId) {
      const val = document.getElementById(selectId).value;
      if (!val) {
        showToast('Vui lòng chọn một mã bệnh ICD-10 trước khi thêm.', 'warning');
        return;
      }
      const [code, name] = val.split('|');
      if (addIcdCode(code, name, false)) {
        document.getElementById(selectId).value = '';
        showToast(`Đã thêm mã chẩn đoán: ${code} — ${name}`, 'success');
      }
    }

    document.getElementById('btnAddQuickIcd').addEventListener('click', () => handleManualIcd('quickIcdSelect'));
    document.getElementById('btnAddFullIcd').addEventListener('click', () => handleManualIcd('fullIcdSelect'));

    // Tab 2: Order more lab
    document.getElementById('btnOrderMoreLab').addEventListener('click', () => {
      const tbody = document.getElementById('labsTableBody');
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td><strong>Cấy đờm tìm vi khuẩn &amp; Kháng sinh đồ</strong></td>
        <td class="text-muted">Đang chờ mẫu</td>
        <td>Âm tính</td>
        <td><span class="badge badge-navy">Mới chỉ định</span></td>
        <td>${nowTimestamp()}</td>
      `;
      tbody.appendChild(tr);
      showToast('Đã thêm chỉ định Cấy đờm & Kháng sinh đồ vào #ENC-1005.', 'success');
    });

    // Tab 4: Add Prescription with Allergy Guard
    document.getElementById('btnAddRx').addEventListener('click', () => {
      if (state.emrSigned) {
        showToast('Hồ sơ đã ký số & khóa, không thể kê thêm thuốc!', 'danger');
        return;
      }
      const val = document.getElementById('rxAddSelect').value;
      if (!val) {
        showToast('Vui lòng chọn thuốc muốn thêm vào đơn.', 'warning');
        return;
      }
      const [name, activeIngredient, dose, days] = val.split('|');

      // Check allergy against patient's recorded allergies!
      const allergicHit = state.patient.allergies.find((a) =>
        (name + ' ' + activeIngredient).toLowerCase().includes(a.name.toLowerCase())
      );
      if (allergicHit) {
        showToast(
          `CHẶN DỊ ỨNG: Bệnh nhân có tiền sử dị ứng ${allergicHit.name} (${allergicHit.severity})! Không thể kê ${name}.`,
          'danger'
        );
        addAiLog(
          'Cảnh báo dị ứng thuốc',
          `Chặn kê ${name} do trùng tiền sử dị ứng ${allergicHit.name}`,
          'Hệ thống cảnh báo / Bác sĩ hủy kê',
          'confirmed'
        );
        return;
      }

      state.prescriptions.push({
        id: 'rx-' + Date.now(),
        name,
        activeIngredient,
        dose,
        days
      });
      document.getElementById('rxAddSelect').value = '';
      renderPrescriptions();
      syncEmrDocument();
      showToast(`Đã thêm ${name} vào đơn thuốc #ENC-1005.`, 'success');
    });

    // Screen 4 Right Panel: "Xác nhận áp dụng" (#15803D) & "Từ chối"
    document.getElementById('btnAiConfirm').addEventListener('click', () => {
      if (state.emrSigned) {
        showToast('Hồ sơ đã ký số & khóa, không thể thay đổi quyết định AI!', 'danger');
        return;
      }
      // Ensure top-1 AI ICD (J18.9) is applied if no AI ICD is in the record yet
      const hasAnyAiIcd = state.selectedIcds.some((i) => i.fromAi);
      if (!hasAnyAiIcd) {
        addIcdCode('J18.9', 'Viêm phổi, không đặc hiệu', true);
      }

      const appliedAiCodes = state.selectedIcds
        .filter((i) => i.fromAi)
        .map((i) => i.code)
        .join(', ');

      state.aiDecision = 'confirmed';
      state.aiConfirmedCount += 1;
      state.aiTotalCount += 1;

      const statusBox = document.getElementById('aiDecisionStatusBox');
      statusBox.className = 'ai-decision-status confirmed';
      statusBox.innerHTML = `<strong>✓ Đã xác nhận áp dụng (${nowTimestamp()}):</strong> Ghi nhận mã ${appliedAiCodes || 'J18.9'} và xác nhận đã xem xét cảnh báo tương tác Warfarin + Aspirin vào bệnh án #ENC-1005.`;

      const recordNote = document.getElementById('recordAiConfirmedNote');
      recordNote.classList.remove('hidden');
      document.getElementById('recordAiConfirmedText').textContent =
        `Bác sĩ (${state.currentRole.user}) đã XÁC NHẬN ÁP DỤNG gợi ý AI (${appliedAiCodes || 'J18.9'}) và ghi vết vào NhatKyAI lúc ${nowTimestamp()}.`;

      addAiLog(
        'Xác nhận gợi ý AI tổng hợp',
        `Áp dụng ${appliedAiCodes || 'J18.9'} + Đã ghi nhận cảnh báo Warfarin + Aspirin`,
        'Xác nhận áp dụng',
        'confirmed'
      );
      renderDashboardQueue();
      showToast('Đã xác nhận áp dụng gợi ý AI vào hồ sơ #ENC-1005 và ghi NhatKyAI!', 'success');
    });

    document.getElementById('btnAiReject').addEventListener('click', () => {
      if (state.emrSigned) {
        showToast('Hồ sơ đã ký số & khóa, không thể thay đổi quyết định AI!', 'danger');
        return;
      }
      state.aiDecision = 'rejected';
      state.aiTotalCount += 1;

      const statusBox = document.getElementById('aiDecisionStatusBox');
      statusBox.className = 'ai-decision-status rejected';
      statusBox.innerHTML = `<strong>✕ Đã từ chối gợi ý AI (${nowTimestamp()}):</strong> Bác sĩ giữ chẩn đoán lâm sàng độc lập. Quyết định đã được lưu vào bảng NhatKyAI.`;

      document.getElementById('recordAiConfirmedNote').classList.add('hidden');

      addAiLog(
        'Đánh giá gợi ý ICD-10 AI',
        'Top-3: J18.9 (91%), J20.9 (74%), J06.9 (52%)',
        'Từ chối',
        'rejected'
      );
      renderDashboardQueue();
      showToast('Đã ghi nhận quyết định "Từ chối" gợi ý AI vào NhatKyAI.', 'warning');
    });

    // Screen 5: EMR Actions
    document.getElementById('btnAiCheckComplete').addEventListener('click', () => {
      const hasPrimaryIcd = state.selectedIcds.some((i) => i.code.startsWith('J'));
      const interaction = hasWarfarinAspirinInteraction();
      const items = [
        { label: 'Thông tin hành chính, CCCD & Thẻ BHYT', ok: true, note: 'Đầy đủ' },
        { label: 'Khai báo tiền sử dị ứng (Amoxicillin)', ok: true, note: 'Đã ghi nhận' },
        { label: 'Chỉ số sinh hiệu & Khám thực thể', ok: true, note: 'Đạt chuẩn' },
        {
          label: 'Chẩn đoán bệnh chính ICD-10 (Hô hấp)',
          ok: hasPrimaryIcd,
          note: hasPrimaryIcd ? 'Đã có mã J18.9/J20.9' : 'Thiếu mã chẩn đoán chính'
        },
        {
          label: 'Rà soát tương tác thuốc (Warfarin + Aspirin)',
          ok: !interaction || state.aiDecision === 'confirmed',
          note: !interaction
            ? 'Đã gỡ tương tác'
            : state.aiDecision === 'confirmed'
            ? 'Bác sĩ đã xác nhận theo dõi'
            : 'Chưa xử lý cảnh báo CAO'
        }
      ];

      document.getElementById('emrCompletenessPlaceholder').classList.add('hidden');
      const list = document.getElementById('emrCompletenessList');
      list.classList.remove('hidden');
      list.innerHTML = items
        .map(
          (it) => `
          <li>
            <span>${it.label}</span>
            <span class="badge ${it.ok ? 'badge-success' : 'badge-warning'}">${it.ok ? '✓ ' : '! '}${it.note}</span>
          </li>
        `
        )
        .join('');

      addAiLog('AI Kiểm tra đầy đủ HSBAĐT', 'Quét 5 nhóm trường bắt buộc hồ sơ HSBA-2026-1005', 'Đã rà soát', 'confirmed');
      showToast('AI đã hoàn tất kiểm tra tính đầy đủ hồ sơ HSBA-2026-1005.', 'success');
    });

    document.getElementById('btnAiSummarizeEmr').addEventListener('click', () => {
      const icdText = state.selectedIcds.map((i) => `${i.code} (${i.name})`).join('; ');
      const rxText = state.prescriptions.map((r) => r.name).join(', ');
      document.getElementById('emrSummaryPlaceholder').classList.add('hidden');
      const out = document.getElementById('emrSummaryOutput');
      out.classList.remove('hidden');
      out.innerHTML = `
        <div style="margin-bottom:6px;padding:6px 8px;border-radius:6px;background:#FEF3C7;color:#92400E;font-size:11.5px;font-weight:700;">
          Nội dung gợi ý từ AI — Cần bác sĩ kiểm chứng
        </div>
        <p style="margin:0 0 6px;"><strong>Tóm tắt lâm sàng (PID-8492A):</strong> Bệnh nhân nam 64 tuổi (tiền sử rung nhĩ đang dùng Warfarin, tăng huyết áp, <strong>dị ứng nặng Amoxicillin</strong>) đến khám vì sốt cao 38.6°C, ho đờm vàng 3 ngày, nghe phổi có ran ẩm đáy phải. Cận lâm sàng ghi nhận WBC 14.2 G/L, CRP 68.4 mg/L, INR 2.8 và đám mờ đáy phổi phải trên X-Quang.</p>
        <p style="margin:0 0 6px;"><strong>Chẩn đoán hiện tại:</strong> ${icdText || 'Đang chờ xác định'}.</p>
        <p style="margin:0;"><strong>Lưu ý an toàn &amp; Hướng xử trí:</strong> Thuốc hiện có: ${rxText}. Cần đặc biệt lưu ý tương tác Warfarin + Aspirin làm tăng nguy cơ xuất huyết và tuyệt đối tránh kháng sinh nhóm Amoxicillin.</p>
      `;

      addAiLog('AI Tóm tắt bệnh án', 'Tạo bản tóm tắt lâm sàng cho HSBA-2026-1005', 'Bác sĩ đang kiểm chứng', 'confirmed');
      showToast('AI đã tạo bản tóm tắt bệnh án thành công.', 'success');
    });

    // Modal Ký số thử nghiệm
    document.getElementById('btnOpenSignModal').addEventListener('click', () => {
      if (state.emrSigned) {
        showToast('Hồ sơ HSBA-2026-1005 đã được ký số và khóa trước đó.', 'warning');
        return;
      }
      document.getElementById('signModal').classList.remove('hidden');
    });

    document.getElementById('btnConfirmDigitalSign').addEventListener('click', () => {
      const pin = document.getElementById('signPinInput').value.trim();
      if (!pin) {
        showToast('Vui lòng nhập mã PIN chứng thư số thử nghiệm.', 'warning');
        return;
      }
      state.emrSigned = true;
      state.pendingSignCount = Math.max(0, state.pendingSignCount - 1);

      const signedAt = nowTimestamp();
      const fakeHash = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

      document.getElementById('signModal').classList.add('hidden');
      document.getElementById('emrSignatureStamp').classList.remove('hidden');
      document.getElementById('stampTime').textContent = signedAt;
      document.getElementById('stampHash').textContent = fakeHash;

      const lockBadge = document.getElementById('emrLockStatusBadge');
      lockBadge.className = 'badge badge-success';
      lockBadge.textContent = 'Trạng thái: Đã ký số & Khóa hồ sơ';

      const sidebarBadge = document.getElementById('sidebarEmrBadge');
      sidebarBadge.textContent = 'Đã ký ✓';
      sidebarBadge.classList.add('signed');

      document.getElementById('encounterStatusBadge').className = 'badge badge-success';
      document.getElementById('encounterStatusBadge').textContent = 'Đã ký số & Khóa';
      document.getElementById('btnOpenSignModal').disabled = true;
      document.getElementById('btnOpenSignModal').textContent = 'Đã ký số & Khóa hồ sơ ✓';

      addAccessLog('Ký số thử nghiệm & Khóa HSBAĐT', 'HSBA-2026-1005 (SHA-256 Verified)', true);
      renderDashboardQueue();
      showToast('Ký số điện tử thành công! Hồ sơ HSBA-2026-1005 đã được khóa toàn vẹn.', 'success');
    });

    // Screen 6: Access Log filter + Backup / Restore
    document.getElementById('accessLogSearch').addEventListener('input', renderAccessLogs);

    function runProgressBar(labelStart, labelDone, onComplete) {
      const wrap = document.getElementById('backupProgressWrap');
      const fill = document.getElementById('backupProgressFill');
      const label = document.getElementById('backupProgressLabel');
      wrap.classList.remove('hidden');
      fill.style.width = '12%';
      label.textContent = labelStart;

      let pct = 12;
      const timer = setInterval(() => {
        pct += 22;
        if (pct >= 100) {
          fill.style.width = '100%';
          label.textContent = labelDone;
          clearInterval(timer);
          onComplete();
          setTimeout(() => {
            wrap.classList.add('hidden');
            fill.style.width = '0%';
          }, 1600);
        } else {
          fill.style.width = pct + '%';
        }
      }, 220);
    }

    document.getElementById('btnBackupDb').addEventListener('click', () => {
      const ts = nowTimestamp();
      const fileName = 'his_backup_manual_' + ts.replace(/[^\d]/g, '').slice(0, 12) + '.sql.enc';
      runProgressBar('Đang mã hóa AES-256 & sao lưu CSDL...', 'Hoàn tất sao lưu 100%', () => {
        document.getElementById('backupStatusText').innerHTML =
          `Bản sao lưu gần nhất: <strong>${fileName}</strong> (${ts} • 2.44 GB • Kiểm tra toàn vẹn SHA-256: Đạt)`;
        const sel = document.getElementById('restoreSnapshotSelect');
        const opt = document.createElement('option');
        opt.value = fileName;
        opt.textContent = `${fileName} (${ts} • 2.44 GB)`;
        sel.insertBefore(opt, sel.firstChild);
        sel.value = fileName;

        addAccessLog('Backup CSDL thủ công (AES-256)', fileName, true);
        showToast(`Sao lưu CSDL thành công: ${fileName}`, 'success');
      });
    });

    document.getElementById('btnRestoreDb').addEventListener('click', () => {
      document.getElementById('restoreModal').classList.remove('hidden');
    });

    document.getElementById('btnConfirmRestore').addEventListener('click', () => {
      const snapshot = document.getElementById('restoreSnapshotSelect').value;
      document.getElementById('restoreModal').classList.add('hidden');
      runProgressBar(`Đang xác thực SHA-256 & phục hồi ${snapshot}...`, 'Phục hồi CSDL thành công 100%', () => {
        addAccessLog('Restore CSDL từ bản sao lưu', snapshot, true);
        showToast(`Đã phục hồi mô phỏng thành công từ ${snapshot}!`, 'success');
      });
    });

    // Close modals
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById(btn.dataset.closeModal).classList.add('hidden');
      });
    });

    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) backdrop.classList.add('hidden');
      });
    });
  }

  // ---------- 6. BOOTSTRAP ----------
  function init() {
    renderRbacMatrix();
    renderDashboardQueue();
    renderPatientAndAllergies();
    renderSelectedIcds();
    renderAiIcdSuggestions();
    renderPrescriptions();
    renderAiLogs();
    renderAccessLogs();
    bindEvents();
    switchScreen('encounter');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
