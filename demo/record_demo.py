"""
MedAI HIS — G4.3: Tự động quay Video Demo luồng Web + SQL Server + FastAPI AI thực tế
- Sử dụng Google Chrome cài sẵn trên máy qua Playwright (không cần tải trình duyệt)
- Chèn phụ đề tiếng Việt sắc nét cho từng bước thuyết trình
- Xuất:
    1) demo/MedAI_HIS_Demo_G4_3.mp4 (H.264 MP4 tương thích mọi trình phát & PowerPoint)
    2) demo/screenshots/01..06.png (6 ảnh chụp màn hình sắc nét cho báo cáo Word)
"""

from __future__ import annotations

import shutil
import subprocess
import time
from pathlib import Path

import imageio_ffmpeg
from playwright.sync_api import Page, sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DEMO_DIR = ROOT / "demo"
SHOTS_DIR = DEMO_DIR / "screenshots"
RAW_DIR = DEMO_DIR / "_raw_video"
DEMO_DIR.mkdir(parents=True, exist_ok=True)
SHOTS_DIR.mkdir(parents=True, exist_ok=True)
if RAW_DIR.exists():
    shutil.rmtree(RAW_DIR)
RAW_DIR.mkdir(parents=True, exist_ok=True)

CHROME_PATH = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
EDGE_PATH = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
BROWSER_EXE = CHROME_PATH if Path(CHROME_PATH).exists() else EDGE_PATH

WEB_URL = "http://localhost:5170"
AI_DOCS_URL = "http://127.0.0.1:8000/docs"


def set_caption(page: Page, step_tag: str, text: str) -> None:
    page.evaluate(
        """([tag, txt]) => {
            let bar = document.getElementById('demoCaptionBar');
            if (!bar) {
                bar = document.createElement('div');
                bar.id = 'demoCaptionBar';
                Object.assign(bar.style, {
                    position: 'fixed',
                    left: '50%',
                    bottom: '18px',
                    transform: 'translateX(-50%)',
                    zIndex: '99999',
                    background: 'rgba(12, 33, 71, 0.92)',
                    color: '#FFFFFF',
                    padding: '10px 20px',
                    borderRadius: '999px',
                    fontFamily: 'Inter, Segoe UI, sans-serif',
                    fontSize: '14px',
                    fontWeight: '600',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    boxShadow: '0 10px 28px rgba(12, 33, 71, 0.35)',
                    border: '1px solid rgba(125, 211, 252, 0.35)',
                    maxWidth: '90vw',
                    whiteSpace: 'nowrap',
                    pointerEvents: 'none'
                });
                document.body.appendChild(bar);
            }
            bar.innerHTML = `<span style="background:#2563EB;color:#fff;padding:3px 10px;border-radius:99px;font-size:12px;font-weight:700;">${tag}</span><span>${txt}</span>`;
        }""",
        [step_tag, text],
    )


def pause(seconds: float) -> None:
    time.sleep(seconds)


def main() -> None:
    print(f"Using browser: {BROWSER_EXE}")
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=BROWSER_EXE,
            headless=True,
            args=["--window-size=1366,768"],
        )
        context = browser.new_context(
            viewport={"width": 1366, "height": 768},
            record_video_dir=str(RAW_DIR),
            record_video_size={"width": 1366, "height": 768},
        )
        page = context.new_page()

        # ---------- CẢNH 1: FASTAPI AI SERVICE SWAGGER ----------
        page.goto(AI_DOCS_URL, wait_until="networkidle")
        pause(1.2)
        set_caption(page, "Bước 1/7", "Dịch vụ FastAPI AI (Port 8000) — 4 mô-đun AI-01, AI-02, AI-03, AI-04 & trọng số ML .joblib")
        pause(2.5)
        page.screenshot(path=str(SHOTS_DIR / "01_fastapi_swagger.png"))

        # ---------- CẢNH 2: MỞ MEDAI HIS & ĐĂNG NHẬP SQL SERVER ----------
        page.goto(WEB_URL, wait_until="networkidle")
        pause(1.8)
        set_caption(page, "Bước 2/7", "MedAI HIS kết nối trực tiếp SQL Server (HIS_AI_DB) và FastAPI ML Service")
        pause(2.2)

        # Vào màn Phân quyền & đăng nhập xác thực SHA-256 SQL
        page.click('.nav-item[data-screen="login"]')
        pause(1.0)
        set_caption(page, "Bước 2/7", "Xác thực tài khoản bác sĩ (bs.kiet / 123456) trực tiếp qua bảng NguoiDung SQL")
        pause(1.2)
        page.fill("#loginUsername", "bs.kiet")
        page.fill("#loginPassword", "123456")
        page.click('#loginForm button[type="submit"]')
        pause(2.0)

        # ---------- CẢNH 3: TỔNG QUAN PHÒNG KHÁM (DASHBOARD SQL LIVE) ----------
        page.click('.nav-item[data-screen="dashboard"]')
        pause(1.2)
        set_caption(page, "Bước 3/7", "Tổng quan phòng khám — Số liệu & hàng chờ bệnh nhân đọc trực tiếp từ SQL Server")
        pause(2.2)
        page.screenshot(path=str(SHOTS_DIR / "02_dashboard_sql.png"))

        # Mở đợt khám #DK-1 từ Dashboard
        page.click('button[data-open-dk="1"]')
        pause(2.0)

        # ---------- CẢNH 4: KHÁM BỆNH, SINH HIỆU & AI-02 GỢI Ý TOP-3 ICD-10 ----------
        set_caption(page, "Bước 4/7", "Cập nhật Sinh hiệu & Triệu chứng viêm phổi → Lưu SQL & gọi FastAPI AI-02 thời gian thực")
        page.fill("#vitalTemp", "38.8")
        page.fill("#vitalBp", "138/84")
        page.fill("#vitalHr", "94")
        page.fill("#vitalSpo2", "94")
        page.fill("#vitalRr", "22")
        page.fill(
            "#symptomChief",
            "Sốt cao 38.8°C liên tục 3 ngày, ho khạc đờm vàng đục, đau tức ngực phải khi hít sâu, khó thở nhẹ.",
        )
        page.fill(
            "#symptomExam",
            "Bệnh nhân tỉnh. Nghe phổi có ran ẩm, ran nổ đáy phổi phải. Tim nhịp không đều ~94 ck/p.",
        )
        pause(1.0)
        page.click("#btnSaveClinicalNotes")
        pause(2.6)
        set_caption(page, "Bước 4/7", "FastAPI AI-02 gợi ý Top-1 J18.9 (Viêm phổi) kèm thời gian phản hồi thực tính bằng ms")
        pause(2.2)
        page.screenshot(path=str(SHOTS_DIR / "03_encounter_ai_icd10.png"))

        # Bấm Xác nhận áp dụng gợi ý AI -> ghi trực tiếp vào ChanDoan & NhatKyAI
        page.click("#btnAiConfirm")
        pause(2.2)

        # ---------- CẢNH 5: CẬN LÂM SÀNG & KÊ ĐƠN (CHẶN DỊ ỨNG + CẢNH BÁO TƯƠNG TÁC) ----------
        page.click('.tab-btn[data-tab="labs"]')
        set_caption(page, "Bước 5/7", "Tab Cận lâm sàng — Kết quả xét nghiệm WBC, CRP, INR, X-Quang từ bảng ChiDinhCLS")
        pause(2.0)

        page.click('.tab-btn[data-tab="rx"]')
        pause(1.0)
        set_caption(page, "Bước 5/7", "Thử kê Amoxicillin 500mg cho BN dị ứng Amoxicillin → Hệ thống tự CHẶN DỊ ỨNG & ghi log")

        # Chọn Amoxicillin trong dropdown
        amox_val = page.evaluate(
            """() => {
                const opts = [...document.querySelectorAll('#rxAddSelect option')];
                const hit = opts.find(o => o.textContent.toLowerCase().includes('amoxicillin'));
                return hit ? hit.value : '';
            }"""
        )
        if amox_val:
            page.select_option("#rxAddSelect", amox_val)
            pause(0.6)
            page.click("#btnAddRx")
            pause(2.4)

        # Thêm Warfarin + Aspirin nếu chưa có để demo cảnh báo tương tác mức CAO
        set_caption(page, "Bước 5/7", "Kê đồng thời Warfarin 5mg + Aspirin 81mg → AI-03 bật CẢNH BÁO CAO nguy cơ xuất huyết")
        for kw in ("warfarin", "aspirin"):
            val = page.evaluate(
                """(kw) => {
                    const already = document.getElementById('fullRxTableBody').textContent.toLowerCase().includes(kw);
                    if (already) return '';
                    const opts = [...document.querySelectorAll('#rxAddSelect option')];
                    const hit = opts.find(o => o.textContent.toLowerCase().includes(kw));
                    return hit ? hit.value : '';
                }""",
                kw,
            )
            if val:
                page.select_option("#rxAddSelect", val)
                pause(0.5)
                page.click("#btnAddRx")
                pause(1.5)

        pause(1.8)
        page.screenshot(path=str(SHOTS_DIR / "04_rx_allergy_interaction.png"))

        # ---------- CẢNH 6: HSBAĐT — AI-04 KIỂM TRA ĐẦY ĐỦ & AI-01 TÓM TẮT BỆNH ÁN ----------
        page.click('.nav-item[data-screen="emr"]')
        pause(1.2)
        set_caption(page, "Bước 6/7", "HSBAĐT — Gọi FastAPI AI-04 Kiểm tra đầy đủ hồ sơ trước khi ký số")
        page.click("#btnAiCheckComplete")
        pause(2.4)

        set_caption(page, "Bước 6/7", "Gọi FastAPI AI-01 Tóm tắt bệnh án cấu trúc kèm đối chiếu trung thực 3/3 chỉ số gốc")
        page.click("#btnAiSummarizeEmr")
        pause(2.6)
        page.screenshot(path=str(SHOTS_DIR / "05_emr_ai_summary_sign.png"))

        # ---------- CẢNH 7: NHẬT KÝ AI (NhatKyAI) & XÁC MINH LƯU SQL ----------
        page.click('.nav-item[data-screen="admin"]')
        pause(1.4)
        set_caption(page, "Bước 7/7", "Bảng NhatKyAI trong SQL Server lưu đầy đủ vết ẩn danh (PID) & quyết định bác sĩ")
        pause(2.5)
        page.screenshot(path=str(SHOTS_DIR / "06_nhatky_ai_sql.png"))

        # Đóng context để hoàn tất ghi tệp video webm
        video_path = Path(page.video.path())
        context.close()
        browser.close()

    # Chuyển đổi WebM -> H.264 MP4 chất lượng cao bằng ffmpeg tích hợp
    mp4_out = DEMO_DIR / "MedAI_HIS_Demo_G4_3.mp4"
    ffmpeg_exe = imageio_ffmpeg.get_ffmpeg_exe()
    subprocess.run(
        [
            ffmpeg_exe,
            "-y",
            "-i",
            str(video_path),
            "-c:v",
            "libx264",
            "-preset",
            "medium",
            "-crf",
            "22",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            str(mp4_out),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    shutil.rmtree(RAW_DIR, ignore_errors=True)
    size_mb = round(mp4_out.stat().st_size / (1024 * 1024), 2)
    print(f"=== QUAY VIDEO DEMO THANH CONG ===")
    print(f"- Video MP4: {mp4_out} ({size_mb} MB)")
    print(f"- Screenshots: {SHOTS_DIR} ({len(list(SHOTS_DIR.glob('*.png')))} anh)")


if __name__ == "__main__":
    main()
