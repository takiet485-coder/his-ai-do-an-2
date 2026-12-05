/* ==========================================================================
   MedAI HIS — Clean Vanilla JS (Đồ án Cơ sở Edition)
   Simple, readable, zero external dependencies, works directly via file://
   ========================================================================== */

(function () {
  'use strict';

  // ---------- 1. DỮ LIỆU MẪU & TRẠNG THÁI ----------
  const SCREEN_TITLES = {
    encounter: 'Khám bệnh & Kê đơn (#ENC-1005)',
    dashboard: 'Tổng quan Phòng khám',
    reception: 'Tiếp đón & Bệnh nhân',
    emr: 'HSBAĐT & Ký số',
    login: 'Phân quyền (3 vai trò)',
    admin: 'Nhật ký AI'
  };

  // 3 vai trò cơ bản phù hợp Đồ án Cơ sở
  const RBAC_ROLES = [
    {
      id: 'doctor',
      name: 'Bác sĩ khám bệnh',
      user: 'BS. Trần Minh Quang',
      username: 'bs.tranminhquang',
      avatar: 'TQ',
      scope: 'Khám lâm sàng, chọn mã ICD-10, kê đơn thuốc, duyệt gợi ý AI và ký xác nhận HSBAĐT.',
      perms: ['Khám bệnh', 'ICD-10', 'Kê đơn', 'Duyệt AI', 'Ký HSBAĐT'],
      defaultScreen: 'encounter'
    },
    {
      id: 'receptionist',
      name: 'Lễ tân / Tiếp đón',
      user: 'LT. Nguyễn Lan Anh',
      username: 'lt.nguyenlananh',
      avatar: 'LA',
      scope: 'Tra cứu bệnh nhân theo CCCD, cập nhật thông tin hành chính và khai báo tiền sử dị ứng.',
      perms: ['Tra cứu CCCD', 'Hành chính', 'Khai báo dị ứng'],
      defaultScreen: 'reception'
    },
    {
      id: 'admin',
      name: 'Quản trị viên (Admin)',
      user: 'QT. Hoàng Gia Huy',
      username: 'admin.hoanggiahuy',
      avatar: 'GH',
      scope: 'Quản lý tài khoản, phân quyền người dùng và theo dõi Nhật ký AI ẩn danh (Pseudo-ID).',
      perms: ['Phân quyền', 'Xem Nhật ký AI', 'Quản lý hệ thống'],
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
      history: 'Rung nhĩ mạn tính (đang dùng Warfarin 5mg/ngày), Tăng huyết áp độ 2',
      allergies: [{ name: 'Amoxicillin', severity: 'Nặng' }]
    },
    '079188024511': {
      id: 'BN-2026-0845',
      fullName: 'Trần Thị Mai',
      cccd: '079188024511',
      dob: '22/09/1988 (38 tuổi)',
      gender: 'Nữ',
      bhyt: 'GD4790987654321',
      phone: '0903 771 215',
      history: 'Hen phế quản nhẹ kiểm soát tốt',
      allergies: [{ name: 'Ibuprofen', severity: 'Trung bình' }]
    },
    '036075009128': {
      id: 'BN-2026-0849',
      fullName: 'Lê Hoàng Phúc',
      cccd: '036075009128',
      dob: '08/11/1975 (51 tuổi)',
      gender: 'Nam',
      bhyt: 'TE1360554433221',
      phone: '0976 310 882',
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
    }
  ];

  // Top 3 ICD-10 với 3 màu thanh tiến độ: xanh ngọc, xanh dương, tím
  const AI_ICD_SUGGESTIONS = [
    { code: 'J18.9', name: 'Viêm phổi, không đặc hiệu', confidence: 91, barClass: 'bar-teal' },
    { code: 'J20.9', name: 'Viêm phế quản cấp, không đặc hiệu', confidence: 74, barClass: 'bar-blue' },
    { code: 'J06.9', name: 'Nhiễm khuẩn đường hô hấp trên cấp', confidence: 52, barClass: 'bar-purple' }
  ];

  const state = {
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
        dose: '1 viên/ngày (uống tối)',
        days: '30 ngày'
      },
      {
        id: 'rx-2',
        name: 'Aspirin 81mg',
        activeIngredient: 'Acid acetylsalicylic',
        dose: '1 viên/ngày (sau ăn)',
        days: '30 ngày'
      }
    ],
    emrSigned: false,
    pendingSignCount: 4,
    aiConfirmedCount: 43,
    aiTotalCount: 50,
    aiLogs: [
      {
        time: '03/12/2026 09:52',
        pseudoId: 'PID-8492A',
        task: 'Cảnh báo tương tác thuốc',
        suggestion: 'Warfarin + Aspirin — Nguy cơ xuất huyết CAO',
        doctor: 'BS. Trần Minh Quang',
        decision: 'Chờ xác nhận',
        decisionType: 'pending'
      },
      {
        time: '03/12/2026 09:51',
        pseudoId: 'PID-8492A',
        task: 'Gợi ý mã ICD-10',
        suggestion: 'Top-3: J18.9 (91%), J20.9 (74%), J06.9 (52%)',
        doctor: 'BS. Trần Minh Quang',
        decision: 'Chờ xác nhận',
        decisionType: 'pending'
      },
      {
        time: '03/12/2026 09:18',
        pseudoId: 'PID-7319C',
        task: 'Gợi ý mã ICD-10',
        suggestion: 'J45.9 — Hen phế quản không đặc hiệu (89%)',
        doctor: 'BS. Trần Minh Quang',
        decision: 'Xác nhận áp dụng',
        decisionType: 'confirmed'
      },
      {
        time: '03/12/2026 08:45',
        pseudoId: 'PID-6104B',
        task: 'AI Tóm tắt bệnh án',
        suggestion: 'Tóm tắt diễn biến ngoại trú tăng huyết áp',
        doctor: 'BS. Trần Minh Quang',
        decision: 'Xác nhận áp dụng',
        decisionType: 'confirmed'
      }
    ]
  };

  // ---------- 2. TIỆN ÍCH ----------
  function nowTimestamp() {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function getInitials(name) {
    const parts = (name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'BN';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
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
    }, 3000);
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

  // ---------- 3. ĐIỀU HƯỚNG ----------
  function switchScreen(screenId) {
    document.querySelectorAll('.screen').forEach((el) => {
      el.classList.toggle('active', el.id === 'screen-' + screenId);
    });
    document.querySelectorAll('.nav-item[data-screen]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.screen === screenId);
    });
    document.getElementById('topbarBreadcrumb').textContent = SCREEN_TITLES[screenId] || '';
    if (screenId === 'emr') syncEmrDocument();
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

  // ---------- 4. RENDER GIAO DIỆN ----------
  function renderRbacMatrix() {
    const grid = document.getElementById('rbacGrid');
    grid.innerHTML = '';
    RBAC_ROLES.forEach((role) => {
      const card = document.createElement('div');
      card.className = 'rbac-item' + (state.currentRole.id === role.id ? ' selected' : '');
      card.innerHTML = `
        <div class="rbac-head">
          <span class="rbac-name">${role.name}</span>
          <span class="badge ${state.currentRole.id === role.id ? 'badge-success' : 'badge-gray'}">${role.user}</span>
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
        showToast(`Đã chọn vai trò: ${role.name}`, 'success');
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
    document.getElementById('topbarRoleLabel').textContent = `Vai trò: ${found.name}`;
    renderRbacMatrix();
    if (navigate) {
      showToast(`Đăng nhập thành công: ${found.name}`, 'success');
      switchScreen(found.defaultScreen);
    }
  }

  function renderDashboardQueue() {
    const filter = document.getElementById('dashStatusFilter').value;
    const query = (document.getElementById('dashSearchInput').value || '').trim().toLowerCase();
    const tbody = document.getElementById('dashboardQueueBody');

    const rows = DASHBOARD_QUEUE.filter((item) => {
      const matchStatus = filter === 'all' || item.status === filter;
      const matchQuery =
        !query ||
        item.patient.toLowerCase().includes(query) ||
        item.encounterId.toLowerCase().includes(query);
      return matchStatus && matchQuery;
    });

    tbody.innerHTML = rows.length
      ? rows
          .map((row) => {
            let statusCls = 'status-wait';
            if (row.status === 'Đang khám') statusCls = 'status-active';
            if (row.status === 'Chờ kết quả CLS') statusCls = 'status-lab';

            const allergyHtml =
              row.allergy !== 'Không'
                ? `<span class="badge badge-orange">${row.allergy}</span>`
                : `<span class="text-muted text-xs">Không</span>`;

            return `
              <tr>
                <td>
                  <div class="queue-patient-cell">
                    <div class="queue-avatar ${row.highlight ? 'is-active' : ''}">${getInitials(row.patient)}</div>
                    <div>
                      <div class="queue-name">${row.patient}</div>
                      <div class="queue-sub"><span class="queue-enc-id">${row.encounterId}</span> • ${row.meta}</div>
                    </div>
                  </div>
                </td>
                <td>${row.reason}</td>
                <td>${allergyHtml}</td>
                <td><span class="status-pill ${statusCls}">${row.status}</span></td>
                <td class="text-right">
                  <button class="btn ${row.highlight ? 'btn-royal' : 'btn-soft-outline'} btn-sm" type="button" data-open-encounter="${row.encounterId}">
                    Vào khám &rarr;
                  </button>
                </td>
              </tr>
            `;
          })
          .join('')
      : `<tr><td colspan="5" style="text-align:center;padding:24px;color:var(--text-muted);">Không có bệnh nhân phù hợp.</td></tr>`;

    tbody.querySelectorAll('[data-open-encounter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchScreen('encounter');
        showToast(`Đang mở đợt khám ${btn.dataset.openEncounter}`, 'success');
      });
    });

    document.getElementById('kpiPendingSign').textContent = state.pendingSignCount;
    const rate = Math.round((state.aiConfirmedCount / state.aiTotalCount) * 100);
    document.getElementById('kpiAiConfirmedRate').textContent = `${rate}%`;
    document.getElementById('kpiAiConfirmedCount').textContent = `${state.aiConfirmedCount} / ${state.aiTotalCount} lượt hỗ trợ`;
  }

  function renderPatientAndAllergies() {
    const p = state.patient;
    document.getElementById('recPatientId').textContent = p.id;
    document.getElementById('recFullName').value = p.fullName;
    document.getElementById('recCccd').value = p.cccd;
    document.getElementById('recDob').value = p.dob;
    document.getElementById('recGender').value = p.gender;
    document.getElementById('recBhyt').value = p.bhyt;
    document.getElementById('recPhone').value = p.phone;
    document.getElementById('recHistory').value = p.history;

    const recList = document.getElementById('receptionAllergyList');
    if (p.allergies.length === 0) {
      recList.innerHTML = `<div class="text-xs text-muted">Chưa ghi nhận tiền sử dị ứng.</div>`;
    } else {
      recList.innerHTML = p.allergies
        .map(
          (al, idx) => `
          <div class="allergy-tag-row">
            <div>
              <strong style="color:#C2410C;">${al.name}</strong>
              <span class="badge badge-orange" style="margin-left:6px;">${al.severity}</span>
            </div>
            <button type="button" class="btn btn-danger-ghost" data-remove-allergy="${idx}">Xóa</button>
          </div>
        `
        )
        .join('');

      recList.querySelectorAll('[data-remove-allergy]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const removed = state.patient.allergies.splice(Number(btn.dataset.removeAllergy), 1)[0];
          renderPatientAndAllergies();
          showToast(`Đã xóa dị ứng: ${removed.name}`, 'warning');
        });
      });
    }

    // Đồng bộ sang màn Khám bệnh
    document.getElementById('encPatientName').textContent = p.fullName;
    document.getElementById('encPatientHistory').textContent = p.history;
    const chip = document.getElementById('encAllergyChip');
    if (p.allergies.length > 0) {
      chip.classList.remove('hidden');
      document.getElementById('encAllergyText').textContent = 'Dị ứng: ' + p.allergies.map((a) => a.name).join(', ');
    } else {
      chip.classList.add('hidden');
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
          <button type="button" class="icd-tag-remove" data-remove-icd="${idx}" title="Xóa">&times;</button>
        </span>
      `
      )
      .join('');

    const fallback = '<span class="text-xs text-muted">Chưa chọn mã chẩn đoán ICD-10.</span>';
    document.getElementById('quickSelectedIcdList').innerHTML = html || fallback;
    document.getElementById('fullSelectedIcdList').innerHTML = html || fallback;

    document.querySelectorAll('[data-remove-icd]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.emrSigned) {
          showToast('Hồ sơ đã ký khóa, không thể chỉnh sửa!', 'danger');
          return;
        }
        state.selectedIcds.splice(Number(btn.dataset.removeIcd), 1);
        renderSelectedIcds();
        renderAiIcdSuggestions();
        syncEmrDocument();
      });
    });
  }

  function addIcdCode(code, name, fromAi) {
    if (state.emrSigned) {
      showToast('Hồ sơ đã ký khóa, không thể thêm mã chẩn đoán!', 'danger');
      return false;
    }
    if (state.selectedIcds.some((item) => item.code === code)) {
      showToast(`Mã ${code} đã tồn tại trong chẩn đoán.`, 'warning');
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
              <div class="icd-bar-fill ${item.barClass}" style="width:${item.confidence}%"></div>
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
    document.getElementById('tabRxCount').textContent = state.prescriptions.length;

    const rxBadge = document.getElementById('rxAlertBadge');
    const drugCard = document.getElementById('aiDrugAlertCard');
    const pillText = document.getElementById('drugAlertPillText');
    const headline = document.getElementById('drugAlertHeadline');

    if (interaction) {
      rxBadge.className = 'badge badge-danger';
      rxBadge.textContent = '1 tương tác mức độ CAO';
      drugCard.classList.remove('resolved');
      pillText.textContent = 'CẢNH BÁO AN TOÀN THUỐC';
      headline.textContent = 'CẢNH BÁO CAO: Tương tác Warfarin + Aspirin — Tăng nguy cơ xuất huyết nghiêm trọng';
    } else {
      rxBadge.className = 'badge badge-success';
      rxBadge.textContent = 'Đơn thuốc an toàn';
      drugCard.classList.add('resolved');
      pillText.textContent = 'ĐÃ GIẢI QUYẾT TƯƠNG TÁC';
      headline.textContent = 'Đơn thuốc hiện tại không ghi nhận cặp tương tác nghiêm trọng Warfarin + Aspirin.';
    }

    const fullBody = document.getElementById('fullRxTableBody');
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
                  : '<span class="badge badge-success">An toàn</span>'
              }
            </td>
            <td class="text-right">
              <button type="button" class="btn btn-danger-ghost" data-remove-rx="${idx}">Xóa</button>
            </td>
          </tr>
        `;
      })
      .join('');

    fullBody.querySelectorAll('[data-remove-rx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (state.emrSigned) {
          showToast('Hồ sơ đã ký khóa, không thể sửa đơn thuốc!', 'danger');
          return;
        }
        const removed = state.prescriptions.splice(Number(btn.dataset.removeRx), 1)[0];
        renderPrescriptions();
        syncEmrDocument();
        showToast(`Đã xóa ${removed.name} khỏi đơn thuốc.`, 'success');
      });
    });
  }

  function syncEmrDocument() {
    const p = state.patient;
    document.getElementById('emrPatientName').textContent = p.fullName;
    document.getElementById('emrAllergyValue').textContent =
      p.allergies.length > 0
        ? p.allergies.map((a) => `${a.name} (${a.severity})`).join(', ')
        : 'Chưa ghi nhận dị ứng';

    const chief = document.getElementById('symptomChief').value;
    document.getElementById('emrSymptomsText').innerHTML = `<strong>Triệu chứng:</strong> ${chief}`;

    document.getElementById('emrIcdSummary').innerHTML =
      '<strong>Chẩn đoán ICD-10:</strong> ' +
      (state.selectedIcds.length > 0
        ? state.selectedIcds.map((i) => `<span class="icd-tag" style="margin:3px 4px 0 0;">${i.code} — ${i.name}</span>`).join('')
        : '<span class="text-danger">Chưa chọn mã chẩn đoán</span>');

    document.getElementById('emrRxSummary').innerHTML =
      '<strong>Đơn thuốc:</strong><ul style="margin:6px 0 0 18px;padding:0;">' +
      state.prescriptions
        .map((r) => `<li><strong>${r.name}</strong> — ${r.dose}, ${r.days}</li>`)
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
            <td class="text-xs font-mono">${log.time}</td>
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

  // ---------- 5. SỰ KIỆN TƯƠNG TÁC ----------
  function bindEvents() {
    // Sidebar navigation & quick links
    document.querySelectorAll('.nav-item[data-screen]').forEach((btn) => {
      btn.addEventListener('click', () => switchScreen(btn.dataset.screen));
    });
    document.querySelectorAll('[data-go-screen]').forEach((btn) => {
      btn.addEventListener('click', () => switchScreen(btn.dataset.goScreen));
    });

    // Thu gọn sidebar
    document.getElementById('btnToggleSidebar').addEventListener('click', () => {
      document.getElementById('appShell').classList.toggle('sidebar-collapsed');
    });

    // Encounter tabs
    document.querySelectorAll('.tab-btn[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchEncounterTab(btn.dataset.tab));
    });
    document.querySelectorAll('[data-switch-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchEncounterTab(btn.dataset.switchTab));
    });

    // Thêm ICD thủ công
    function handleManualIcd(selectId) {
      const val = document.getElementById(selectId).value;
      if (!val) {
        showToast('Vui lòng chọn một mã bệnh ICD-10.', 'warning');
        return;
      }
      const [code, name] = val.split('|');
      if (addIcdCode(code, name, false)) {
        document.getElementById(selectId).value = '';
        showToast(`Đã thêm mã chẩn đoán: ${code}`, 'success');
      }
    }
    document.getElementById('btnAddQuickIcd').addEventListener('click', () => handleManualIcd('quickIcdSelect'));
    document.getElementById('btnAddFullIcd').addEventListener('click', () => handleManualIcd('fullIcdSelect'));

    // Kê đơn thuốc + chặn dị ứng
    document.getElementById('btnAddRx').addEventListener('click', () => {
      if (state.emrSigned) {
        showToast('Hồ sơ đã ký khóa, không thể kê thêm thuốc!', 'danger');
        return;
      }
      const val = document.getElementById('rxAddSelect').value;
      if (!val) {
        showToast('Vui lòng chọn thuốc muốn thêm.', 'warning');
        return;
      }
      const [name, activeIngredient, dose, days] = val.split('|');
      const allergicHit = state.patient.allergies.find((a) =>
        (name + ' ' + activeIngredient).toLowerCase().includes(a.name.toLowerCase())
      );
      if (allergicHit) {
        showToast(`CHẶN DỊ ỨNG: Bệnh nhân dị ứng ${allergicHit.name} (${allergicHit.severity})! Không thể kê ${name}.`, 'danger');
        addAiLog('Cảnh báo dị ứng thuốc', `Chặn kê ${name} do trùng dị ứng ${allergicHit.name}`, 'Hệ thống chặn', 'confirmed');
        return;
      }
      state.prescriptions.push({ id: 'rx-' + Date.now(), name, activeIngredient, dose, days });
      document.getElementById('rxAddSelect').value = '';
      renderPrescriptions();
      syncEmrDocument();
      showToast(`Đã thêm ${name} vào đơn thuốc.`, 'success');
    });

    // Nút Trợ lý AI: Xác nhận áp dụng & Từ chối
    document.getElementById('btnAiConfirm').addEventListener('click', () => {
      if (state.emrSigned) {
        showToast('Hồ sơ đã ký khóa!', 'danger');
        return;
      }
      if (!state.selectedIcds.some((i) => i.fromAi)) {
        addIcdCode('J18.9', 'Viêm phổi, không đặc hiệu', true);
      }
      const applied = state.selectedIcds.filter((i) => i.fromAi).map((i) => i.code).join(', ') || 'J18.9';
      state.aiConfirmedCount += 1;
      state.aiTotalCount += 1;

      const box = document.getElementById('aiDecisionStatusBox');
      box.className = 'ai-decision-status confirmed';
      box.textContent = `✓ Đã xác nhận áp dụng (${applied}) và ghi vào Nhật ký AI.`;

      const note = document.getElementById('recordAiConfirmedNote');
      note.classList.remove('hidden');
      document.getElementById('recordAiConfirmedText').textContent =
        `Bác sĩ đã xác nhận áp dụng gợi ý AI (${applied}) vào hồ sơ #ENC-1005.`;

      addAiLog('Xác nhận gợi ý AI', `Áp dụng ${applied} + Đã xem cảnh báo Warfarin/Aspirin`, 'Xác nhận áp dụng', 'confirmed');
      renderDashboardQueue();
      showToast('Đã xác nhận áp dụng gợi ý AI & lưu vào NhatKyAI!', 'success');
    });

    document.getElementById('btnAiReject').addEventListener('click', () => {
      if (state.emrSigned) {
        showToast('Hồ sơ đã ký khóa!', 'danger');
        return;
      }
      state.aiTotalCount += 1;
      const box = document.getElementById('aiDecisionStatusBox');
      box.className = 'ai-decision-status rejected';
      box.textContent = '✕ Bác sĩ từ chối gợi ý AI và giữ chẩn đoán độc lập.';
      document.getElementById('recordAiConfirmedNote').classList.add('hidden');
      addAiLog('Đánh giá gợi ý ICD-10', 'Top-3: J18.9, J20.9, J06.9', 'Từ chối', 'rejected');
      renderDashboardQueue();
      showToast('Đã ghi nhận "Từ chối" vào Nhật ký AI.', 'warning');
    });

    // Dashboard filter & search
    document.getElementById('dashStatusFilter').addEventListener('change', renderDashboardQueue);
    document.getElementById('dashSearchInput').addEventListener('input', renderDashboardQueue);

    // Tiếp đón: Tra cứu CCCD & Dị ứng
    function lookupCccd(val) {
      const found = MOCK_PATIENTS_CCCD[val.trim()];
      if (!found) {
        showToast('Không tìm thấy số CCCD trong dữ liệu mẫu.', 'warning');
        return;
      }
      state.patient = JSON.parse(JSON.stringify(found));
      document.getElementById('cccdSearchInput').value = found.cccd;
      renderPatientAndAllergies();
      showToast(`Đã tải hồ sơ: ${found.fullName}`, 'success');
    }

    document.getElementById('btnSearchCccd').addEventListener('click', () => {
      lookupCccd(document.getElementById('cccdSearchInput').value);
    });
    document.querySelectorAll('.chip-btn[data-cccd]').forEach((btn) => {
      btn.addEventListener('click', () => lookupCccd(btn.dataset.cccd));
    });

    document.getElementById('btnAddAllergy').addEventListener('click', () => {
      const name = document.getElementById('newAllergyName').value.trim();
      const severity = document.getElementById('newAllergySeverity').value;
      if (!name) {
        showToast('Vui lòng nhập tên thuốc / dị nguyên.', 'warning');
        return;
      }
      state.patient.allergies.push({ name, severity });
      document.getElementById('newAllergyName').value = '';
      renderPatientAndAllergies();
      showToast(`Đã thêm dị ứng: ${name} (${severity})`, 'success');
    });

    document.getElementById('btnSavePatient').addEventListener('click', () => {
      state.patient.fullName = document.getElementById('recFullName').value.trim() || state.patient.fullName;
      state.patient.history = document.getElementById('recHistory').value.trim();
      renderPatientAndAllergies();
      showToast('Đã lưu thông tin & chuyển sang màn Khám bệnh!', 'success');
      switchScreen('encounter');
    });

    // HSBAĐT: AI Tóm tắt & Ký xác nhận đơn giản (1 bước)
    document.getElementById('btnAiSummarizeEmr').addEventListener('click', () => {
      const icdText = state.selectedIcds.map((i) => `${i.code} (${i.name})`).join('; ');
      const rxText = state.prescriptions.map((r) => r.name).join(', ');
      document.getElementById('emrSummaryPlaceholder').classList.add('hidden');
      const out = document.getElementById('emrSummaryOutput');
      out.classList.remove('hidden');
      out.innerHTML = `
        <div style="margin-bottom:8px;padding:6px 10px;border-radius:8px;background:#FFF9E6;color:#92400E;font-size:11.5px;font-weight:700;">
          Gợi ý từ AI (PID-8492A) — Cần bác sĩ kiểm chứng
        </div>
        <p style="margin:0 0 6px;"><strong>Tóm tắt:</strong> Bệnh nhân ${state.patient.fullName}, sốt cao 38.6°C, ho đờm vàng, ran ẩm đáy phổi phải; WBC 14.2 G/L, CRP 68.4 mg/L, X-Quang mờ đáy phổi phải.</p>
        <p style="margin:0 0 6px;"><strong>Chẩn đoán:</strong> ${icdText || 'Chưa xác định'}.</p>
        <p style="margin:0;"><strong>Lưu ý an toàn:</strong> Đang dùng ${rxText}. Lưu ý tương tác Warfarin + Aspirin và tránh Amoxicillin.</p>
      `;
      addAiLog('AI Tóm tắt bệnh án', 'Tạo bản tóm tắt lâm sàng cho HSBA-2026-1005', 'Đã tạo bản tóm tắt', 'confirmed');
      showToast('Đã tạo bản tóm tắt bệnh án bằng AI!', 'success');
    });

    document.getElementById('btnSignSimple').addEventListener('click', () => {
      if (state.emrSigned) return;
      state.emrSigned = true;
      state.pendingSignCount = Math.max(0, state.pendingSignCount - 1);

      document.getElementById('emrSignatureStamp').classList.remove('hidden');
      document.getElementById('stampTime').textContent = nowTimestamp();

      const lockBadge = document.getElementById('emrLockStatusBadge');
      lockBadge.className = 'badge badge-success';
      lockBadge.textContent = 'Đã ký & Khóa hồ sơ';

      const sidebarBadge = document.getElementById('sidebarEmrBadge');
      sidebarBadge.textContent = 'Đã ký';
      sidebarBadge.classList.add('signed');

      document.getElementById('encounterStatusBadge').innerHTML = '<span class="dot-emerald"></span><span>Đã ký khóa</span>';
      const btnSign = document.getElementById('btnSignSimple');
      btnSign.disabled = true;
      btnSign.textContent = '✓ Đã ký & Khóa hồ sơ';

      renderDashboardQueue();
      showToast('Đã ký xác nhận & khóa hồ sơ HSBA-2026-1005!', 'success');
    });

    // Đăng nhập & 3 vai trò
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
  }

  // ---------- 6. KHỞI TẠO ----------
  function init() {
    renderRbacMatrix();
    renderDashboardQueue();
    renderPatientAndAllergies();
    renderSelectedIcds();
    renderAiIcdSuggestions();
    renderPrescriptions();
    renderAiLogs();
    bindEvents();
    switchScreen('encounter');
  }

  document.addEventListener('DOMContentLoaded', init);
})();
