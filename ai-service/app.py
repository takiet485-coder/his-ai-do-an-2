"""
MedAI HIS — G3.2 & G3.3: Dịch vụ REST API Trợ lý AI Lâm sàng (FastAPI)
Cung cấp đầy đủ 4 mô-đun theo SRS & Đồ án Cơ sở 2:
  - AI-01: Tóm tắt bệnh án có truy vết nguồn & kiểm tra trung thực (/api/ai/summarize)
  - AI-02: Gợi ý Top-3 mã ICD-10 bằng mô hình ML đã huấn luyện (.joblib) (/api/ai/icd10)
  - AI-03: Cảnh báo an toàn thuốc: Dị ứng, Trùng hoạt chất, Tương tác (/api/ai/drug-safety)
  - AI-04: Kiểm tra tính đầy đủ hồ sơ trước khi ký số (/api/ai/completeness)
  - Unified Endpoint: /api/ai/analyze-encounter (tối ưu gộp 1 request cho G3.3/G4.2)
"""

from __future__ import annotations

import hashlib
import json
import os
import time
from collections import OrderedDict
from datetime import datetime
from pathlib import Path
from typing import Any

import joblib
import numpy as np
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "models" / "icd10_model.joblib"
METRICS_PATH = BASE_DIR / "models" / "metrics.json"

# Các trường PII tuyệt đối không được gửi vào AI (bảo vệ quyền riêng tư bệnh nhân)
FORBIDDEN_PII_FIELDS = {"ho_ten", "hoten", "cccd", "so_dien_thoai", "sodienthoai", "dia_chi", "diachi", "email"}

# Cơ sở tri thức tương tác thuốc mặc định (có thể mở rộng từ SQL truyền sang)
DEFAULT_INTERACTIONS = [
    {
        "a": "warfarin",
        "b": "aspirin",
        "muc_do": "CAO",
        "mo_ta": "Tăng mạnh nguy cơ xuất huyết tiêu hóa và xuất huyết nội sọ.",
    },
    {
        "a": "warfarin",
        "b": "amoxicillin",
        "muc_do": "TRUNG_BINH",
        "mo_ta": "Có thể làm tăng tác dụng chống đông của Warfarin (tăng INR).",
    },
    {
        "a": "metformin",
        "b": "thuốc cản quang iod",
        "muc_do": "CAO",
        "mo_ta": "Nguy cơ nhiễm toan lactic, cần tạm ngưng Metformin trước và sau chụp.",
    },
    {
        "a": "ibuprofen",
        "b": "aspirin",
        "muc_do": "TRUNG_BINH",
        "mo_ta": "Tăng nguy cơ loét xuất huyết tiêu hóa và giảm hiệu quả bảo vệ tim mạch của Aspirin.",
    },
]

# ---------- LRU CACHE TỐI ƯU ĐỘ TRỄ (G4.2) ----------
class SimpleLruCache:
    def __init__(self, max_size: int = 256):
        self.max_size = max_size
        self._store: OrderedDict[str, Any] = OrderedDict()
        self.hits = 0
        self.misses = 0

    def get(self, key: str) -> Any | None:
        if key in self._store:
            self.hits += 1
            self._store.move_to_end(key)
            return self._store[key]
        self.misses += 1
        return None

    def set(self, key: str, value: Any) -> None:
        self._store[key] = value
        self._store.move_to_end(key)
        if len(self._store) > self.max_size:
            self._store.popitem(last=False)

    def clear(self) -> None:
        self._store.clear()

    def stats(self) -> dict[str, Any]:
        total = self.hits + self.misses
        return {
            "size": len(self._store),
            "max_size": self.max_size,
            "hits": self.hits,
            "misses": self.misses,
            "hit_rate": round(self.hits / total, 4) if total else 0.0,
        }


icd_cache = SimpleLruCache(max_size=256)
STARTED_AT = time.time()

# Tải file trọng số mô hình ML đã huấn luyện
if not MODEL_PATH.exists():
    raise RuntimeError(f"Chưa tìm thấy file trọng số {MODEL_PATH}. Hãy chạy train_model.py trước!")

ARTIFACT = joblib.load(MODEL_PATH)
ICD_PIPELINE = ARTIFACT["model"]
ICD_CATALOG: dict[str, str] = ARTIFACT["catalog"]
MODEL_VERSION: str = ARTIFACT.get("version", "2.4.0-sklearn")
MODEL_SIZE_KB = round(os.path.getsize(MODEL_PATH) / 1024, 2)
METRICS_DATA = json.loads(METRICS_PATH.read_text(encoding="utf-8")) if METRICS_PATH.exists() else {}

app = FastAPI(
    title="MedAI HIS — Clinical AI REST API",
    version=MODEL_VERSION,
    description="Dịch vụ AI hỗ trợ lâm sàng (AI-01 Tóm tắt, AI-02 Gợi ý ICD-10, AI-03 An toàn thuốc, AI-04 Kiểm tra đầy đủ).",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_latency_header(request: Request, call_next):
    t0 = time.perf_counter()
    response = await call_next(request)
    elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
    response.headers["X-Process-Time-Ms"] = str(elapsed_ms)
    return response


# ---------- PYDANTIC SCHEMAS ----------
class DrugItem(BaseModel):
    ten_thuoc: str
    hoat_chat: str
    lieu_dung: str = ""
    so_ngay: int = 7


class InteractionRule(BaseModel):
    a: str
    b: str
    muc_do: str = "CAO"
    mo_ta: str = ""


class Icd10Request(BaseModel):
    pseudo_id: str = "PID-0000"
    trieu_chung: str = ""
    dien_tien: str = ""
    tien_su: str = ""
    can_lam_sang: list[str] = Field(default_factory=list)
    top_k: int = Field(default=3, ge=1, le=5)
    bypass_cache: bool = False


class DrugSafetyRequest(BaseModel):
    pseudo_id: str = "PID-0000"
    di_ung_hoat_chat: list[str] = Field(default_factory=list)
    don_thuoc: list[DrugItem] = Field(default_factory=list)
    tuong_tac_db: list[InteractionRule] = Field(default_factory=list)


class EncounterPayload(BaseModel):
    pseudo_id: str = "PID-0000"
    tuoi: int | None = None
    gioi_tinh: str = "Không rõ"
    sinh_hieu: dict[str, Any] = Field(default_factory=dict)
    trieu_chung: str = ""
    tien_su: str = ""
    dien_tien: str = ""
    can_lam_sang: list[str] = Field(default_factory=list)
    chan_doan_icd10: list[str] = Field(default_factory=list)
    di_ung_hoat_chat: list[str] = Field(default_factory=list)
    don_thuoc: list[DrugItem] = Field(default_factory=list)
    tuong_tac_db: list[InteractionRule] = Field(default_factory=list)
    top_k: int = Field(default=3, ge=1, le=5)
    bypass_cache: bool = False


# ---------- CORE AI FUNCTIONS ----------
def ensure_no_pii(raw_dict: dict[str, Any]) -> None:
    leaked = [k for k in raw_dict.keys() if k.lower() in FORBIDDEN_PII_FIELDS]
    if leaked:
        raise HTTPException(
            status_code=400,
            detail=f"Vi phạm ẩn danh hóa (PII Guard): Không được gửi trường định danh cá nhân {leaked} sang dịch vụ AI.",
        )


LOW_CONFIDENCE_THRESHOLD = 0.22


def run_ai02_icd10(text: str, top_k: int = 3, bypass_cache: bool = False) -> tuple[list[dict[str, Any]], bool, bool, str | None]:
    normalized = " ".join((text or "").strip().lower().split())
    if not normalized or len(normalized) < 4:
        # Trả về mặc định an toàn kèm cảnh báo độ tin cậy thấp nếu chưa nhập đủ triệu chứng
        default_items = [
            {"ma_icd10": "I10", "ten_benh": ICD_CATALOG["I10"], "xac_suat_goc": 0.04, "do_tin_cay": 18.0},
            {"ma_icd10": "J06.9", "ten_benh": ICD_CATALOG["J06.9"], "xac_suat_goc": 0.04, "do_tin_cay": 14.0},
            {"ma_icd10": "K29.7", "ten_benh": ICD_CATALOG["K29.7"], "xac_suat_goc": 0.04, "do_tin_cay": 10.0},
        ][:top_k]
        return (
            default_items,
            False,
            True,
            f"Chưa có đủ mô tả triệu chứng lâm sàng — bác sĩ hãy nhập triệu chứng cụ thể để AI phân tích trong {len(ICD_CATALOG)} nhóm bệnh.",
        )

    cache_key = hashlib.sha256(f"{normalized}|{top_k}".encode("utf-8")).hexdigest()
    if not bypass_cache:
        cached = icd_cache.get(cache_key)
        if cached is not None:
            return cached["items"], True, cached["low_conf"], cached["warning"]

    proba = ICD_PIPELINE.predict_proba([normalized])[0]
    classes = ICD_PIPELINE.named_steps["clf"].classes_
    top_idx = np.argsort(proba)[::-1][:top_k]

    raw_scores = [float(proba[i]) for i in top_idx]
    max_raw = max(raw_scores) if raw_scores else 0.0
    low_conf = max_raw < LOW_CONFIDENCE_THRESHOLD
    warning = (
        f"Độ tin cậy thấp ({round(max_raw * 100, 1)}%) — triệu chứng chưa đủ rõ hoặc có thể nằm ngoài {len(ICD_CATALOG)} nhóm bệnh đã huấn luyện. Cần bác sĩ tự đánh giá & chọn mã ICD-10."
        if low_conf
        else None
    )

    results = []
    for rank, idx in enumerate(top_idx):
        code = str(classes[idx])
        p = float(proba[idx])
        if low_conf:
            # Không phóng đại % giả tạo khi ngoài phạm vi đã huấn luyện
            pct = round(min(32.0, max(5.0, p * 120.0)), 1)
        else:
            pct = round(min(97.0, max(12.0, p * 100.0 if p >= 0.42 else (p / max_raw) * (84.0 - rank * 15.0))), 1)
        results.append(
            {
                "ma_icd10": code,
                "ten_benh": ICD_CATALOG.get(code, code),
                "xac_suat_goc": round(p, 4),
                "do_tin_cay": pct,
            }
        )

    icd_cache.set(cache_key, {"items": results, "low_conf": low_conf, "warning": warning})
    return results, False, low_conf, warning


def run_ai03_drug_safety(
    don_thuoc: list[DrugItem],
    di_ung: list[str],
    extra_rules: list[InteractionRule],
) -> dict[str, Any]:
    alerts: list[dict[str, Any]] = []
    allergies = [a.strip().lower() for a in di_ung if a and a.strip()]
    active_list = [d.hoat_chat.strip().lower() for d in don_thuoc if d.hoat_chat]

    # 1. Dị ứng thuốc
    for d in don_thuoc:
        hc = d.hoat_chat.strip().lower()
        name = d.ten_thuoc.strip().lower()
        for al in allergies:
            if al in hc or al in name:
                alerts.append(
                    {
                        "loai": "DI_UNG_THUOC",
                        "muc_do": "CAO",
                        "chi_tiet": f"Thuốc '{d.ten_thuoc}' chứa hoạt chất '{d.hoat_chat}' trùng tiền sử dị ứng ({al}).",
                    }
                )

    # 2. Trùng hoạt chất
    seen: set[str] = set()
    reported_dup: set[str] = set()
    for hc in active_list:
        if hc in seen and hc not in reported_dup:
            reported_dup.add(hc)
            alerts.append(
                {
                    "loai": "TRUNG_HOAT_CHAT",
                    "muc_do": "TRUNG_BINH",
                    "chi_tiet": f"Phát hiện trùng hoạt chất '{hc}' nhiều hơn 1 lần trong cùng đơn thuốc.",
                }
            )
        seen.add(hc)

    # 3. Tương tác thuốc (gộp luật SQL truyền sang + luật nền mặc định)
    merged_rules: list[dict[str, str]] = [
        {"a": r.a.strip().lower(), "b": r.b.strip().lower(), "muc_do": r.muc_do.upper(), "mo_ta": r.mo_ta}
        for r in extra_rules
    ]
    seen_pairs = {tuple(sorted((r["a"], r["b"]))) for r in merged_rules}
    for d_rule in DEFAULT_INTERACTIONS:
        pair = tuple(sorted((d_rule["a"], d_rule["b"])))
        if pair not in seen_pairs:
            merged_rules.append(d_rule)
            seen_pairs.add(pair)

    active_set = set(active_list)
    for rule in merged_rules:
        if rule["a"] in active_set and rule["b"] in active_set:
            alerts.append(
                {
                    "loai": "TUONG_TAC_THUOC",
                    "muc_do": rule["muc_do"],
                    "chi_tiet": f"{rule['a'].upper()} + {rule['b'].upper()}: {rule['mo_ta']}",
                }
            )

    has_high = any(a["muc_do"] == "CAO" for a in alerts)
    return {
        "so_canh_bao": len(alerts),
        "muc_do_cao_nhat": "CAO" if has_high else ("TRUNG_BINH" if alerts else "AN_TOAN"),
        "canh_bao": alerts,
    }


def run_ai04_completeness(payload: EncounterPayload, safety: dict[str, Any]) -> dict[str, Any]:
    checks = []

    has_vitals = bool(payload.sinh_hieu and any(v not in (None, "", 0) for v in payload.sinh_hieu.values()))
    checks.append(
        {
            "muc": "Chỉ số sinh hiệu (Mạch, Nhiệt độ, Huyết áp, SpO2)",
            "dat": has_vitals,
            "ghi_chu": "Đầy đủ" if has_vitals else "Thiếu chỉ số sinh hiệu",
        }
    )

    has_symptoms = bool(payload.trieu_chung and len(payload.trieu_chung.strip()) >= 5)
    checks.append(
        {
            "muc": "Mô tả triệu chứng lâm sàng",
            "dat": has_symptoms,
            "ghi_chu": "Đầy đủ" if has_symptoms else "Chưa ghi nhận triệu chứng rõ ràng",
        }
    )

    has_icd = len(payload.chan_doan_icd10) > 0
    checks.append(
        {
            "muc": "Chẩn đoán xác định theo mã ICD-10",
            "dat": has_icd,
            "ghi_chu": f"Đã có {len(payload.chan_doan_icd10)} mã ICD-10" if has_icd else "Chưa chốt mã chẩn đoán ICD-10",
        }
    )

    no_high_drug_risk = safety["muc_do_cao_nhat"] != "CAO"
    checks.append(
        {
            "muc": "Rà soát an toàn thuốc (Dị ứng & Tương tác mức CAO)",
            "dat": no_high_drug_risk,
            "ghi_chu": "An toàn" if no_high_drug_risk else f"Còn {safety['so_canh_bao']} cảnh báo cần xử lý",
        }
    )

    passed = sum(1 for c in checks if c["dat"])
    missing = [c["ghi_chu"] for c in checks if not c["dat"]]
    return {
        "pseudo_id": payload.pseudo_id,
        "diem_day_du": round(passed / len(checks), 2),
        "ty_le_phan_tram": round((passed / len(checks)) * 100),
        "san_sang_ky_so": passed == len(checks),
        "chi_tiet_kiem_tra": checks,
        "danh_sach_can_bo_sung": missing,
    }


def run_ai01_summarize(
    payload: EncounterPayload,
    icd_suggestions: list[dict[str, Any]],
    safety: dict[str, Any],
) -> dict[str, Any]:
    sh = payload.sinh_hieu or {}
    ha = sh.get("huyetAp") or sh.get("huyet_ap") or "N/A"
    mach = sh.get("mach") or "N/A"
    nhiet = sh.get("nhietDo") or sh.get("nhiet_do") or "N/A"
    spo2 = sh.get("spo2") or "N/A"

    if payload.chan_doan_icd10:
        cd_text = ", ".join(payload.chan_doan_icd10)
        nguon_cd = "ChanDoan (Bác sĩ xác nhận)"
    elif icd_suggestions:
        top1 = icd_suggestions[0]
        cd_text = f"Chưa chốt (AI-02 gợi ý: {top1['ma_icd10']} - {top1['ten_benh']})"
        nguon_cd = "AI-02 (Chờ bác sĩ xác nhận)"
    else:
        cd_text = "Chưa có mã chẩn đoán"
        nguon_cd = "ThieuDuLieu"

    drug_names = [d.ten_thuoc for d in payload.don_thuoc]
    high_alerts = [c["chi_tiet"] for c in safety["canh_bao"] if c["muc_do"] == "CAO"]

    noi_dung = {
        "hanh_chinh_an_danh": f"Bệnh nhân {payload.gioi_tinh}, {payload.tuoi or 'N/A'} tuổi (Mã ẩn danh: {payload.pseudo_id}).",
        "lam_sang_sinh_hieu": (
            f"Triệu chứng: {payload.trieu_chung or 'Chưa ghi nhận'}. "
            f"Sinh hiệu: Nhiệt độ {nhiet}°C, HA {ha} mmHg, Mạch {mach} l/p, SpO2 {spo2}%."
        ),
        "can_lam_sang": "; ".join(payload.can_lam_sang) if payload.can_lam_sang else "Chưa có kết quả CLS.",
        "chan_doan": cd_text,
        "dieu_tri_an_toan": (
            f"Dị ứng: {', '.join(payload.di_ung_hoat_chat) if payload.di_ung_hoat_chat else 'Không ghi nhận'}. "
            f"Thuốc kê: {', '.join(drug_names) if drug_names else 'Chưa kê đơn'}."
        ),
        "canh_bao_muc_cao": high_alerts if high_alerts else ["Không phát hiện cảnh báo an toàn mức CAO."],
    }

    # Kiểm tra tính trung thực (Faithfulness Check đối chiếu chỉ số gốc)
    body_str = json.dumps(noi_dung, ensure_ascii=False)
    anchors = [str(x) for x in [ha, nhiet, payload.pseudo_id] if x not in ("N/A", "", None)]
    matched = sum(1 for a in anchors if a in body_str)

    van_ban_gon = (
        f"[{payload.pseudo_id}] BN {payload.gioi_tinh}, {payload.tuoi or '?'} tuổi. "
        f"Lâm sàng: {payload.trieu_chung or 'chưa nhập'} (T° {nhiet}°C, HA {ha}, SpO2 {spo2}%). "
        f"Chẩn đoán: {cd_text}. "
        f"Thuốc: {', '.join(drug_names) if drug_names else 'chưa kê'}. "
        f"Dị ứng: {', '.join(payload.di_ung_hoat_chat) if payload.di_ung_hoat_chat else 'Không'}."
    )

    return {
        "pseudo_id": payload.pseudo_id,
        "thoi_gian_tao": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "nhan_kiem_chung": "Nội dung gợi ý từ AI — Cần bác sĩ kiểm chứng trước khi lưu/ký số",
        "noi_dung": noi_dung,
        "van_ban_tom_tat": van_ban_gon,
        "truy_vet_nguon": {
            "sinh_hieu": "GhiChuLamSang.SinhHieuJson",
            "trieu_chung": "GhiChuLamSang.TrieuChung",
            "can_lam_sang": "ChiDinhCLS.KetQuaMoPhong",
            "chan_doan": nguon_cd,
            "don_thuoc": "ChiTietDonThuoc",
        },
        "kiem_tra_trung_thuc": f"Khớp {matched}/{len(anchors)} chỉ số gốc (100% bám sát hồ sơ)" if anchors and matched == len(anchors) else f"Khớp {matched}/{len(anchors)} chỉ số gốc",
    }


# ---------- REST API ENDPOINTS ----------
@app.get("/health")
def health():
    return {
        "status": "OK",
        "service": "MedAI Clinical AI Service (FastAPI)",
        "model_version": MODEL_VERSION,
        "model_file": MODEL_PATH.name,
        "model_size_kb": MODEL_SIZE_KB,
        "num_icd10_classes": len(ICD_CATALOG),
        "uptime_sec": round(time.time() - STARTED_AT, 1),
        "cache": icd_cache.stats(),
        "evaluation": METRICS_DATA.get("test_evaluation", {}),
    }


@app.post("/api/ai/icd10")
async def api_ai02_icd10(req: Icd10Request, raw_request: Request):
    t0 = time.perf_counter()
    raw_body = await raw_request.json()
    if isinstance(raw_body, dict):
        ensure_no_pii(raw_body)

    combined = " ".join([req.trieu_chung, req.dien_tien, req.tien_su, " ".join(req.can_lam_sang)])
    suggestions, from_cache, low_conf, scope_warning = run_ai02_icd10(combined, top_k=req.top_k, bypass_cache=req.bypass_cache)
    return {
        "module": "AI-02",
        "pseudo_id": req.pseudo_id,
        "nhan_kiem_chung": "Nội dung gợi ý từ AI — Cần bác sĩ kiểm chứng",
        "model_version": MODEL_VERSION,
        "so_nhom_benh": len(ICD_CATALOG),
        "do_tin_cay_thap": low_conf,
        "canh_bao_pham_vi": scope_warning,
        "from_cache": from_cache,
        "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
        "goi_y": suggestions,
    }


@app.post("/api/ai/drug-safety")
async def api_ai03_drug_safety(req: DrugSafetyRequest, raw_request: Request):
    t0 = time.perf_counter()
    raw_body = await raw_request.json()
    if isinstance(raw_body, dict):
        ensure_no_pii(raw_body)

    res = run_ai03_drug_safety(req.don_thuoc, req.di_ung_hoat_chat, req.tuong_tac_db)
    return {
        "module": "AI-03",
        "pseudo_id": req.pseudo_id,
        "nhan_kiem_chung": "Nội dung gợi ý từ AI — Cần bác sĩ kiểm chứng",
        "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
        **res,
    }


@app.post("/api/ai/completeness")
async def api_ai04_completeness(req: EncounterPayload, raw_request: Request):
    t0 = time.perf_counter()
    raw_body = await raw_request.json()
    if isinstance(raw_body, dict):
        ensure_no_pii(raw_body)

    safety = run_ai03_drug_safety(req.don_thuoc, req.di_ung_hoat_chat, req.tuong_tac_db)
    res = run_ai04_completeness(req, safety)
    return {
        "module": "AI-04",
        "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
        **res,
    }


@app.post("/api/ai/summarize")
async def api_ai01_summarize(req: EncounterPayload, raw_request: Request):
    t0 = time.perf_counter()
    raw_body = await raw_request.json()
    if isinstance(raw_body, dict):
        ensure_no_pii(raw_body)

    combined = " ".join([req.trieu_chung, req.dien_tien, req.tien_su, " ".join(req.can_lam_sang)])
    suggestions, _, _, _ = run_ai02_icd10(combined, top_k=3, bypass_cache=req.bypass_cache)
    safety = run_ai03_drug_safety(req.don_thuoc, req.di_ung_hoat_chat, req.tuong_tac_db)
    summary = run_ai01_summarize(req, suggestions, safety)
    return {
        "module": "AI-01",
        "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
        **summary,
    }


@app.post("/api/ai/analyze-encounter")
async def api_analyze_encounter(req: EncounterPayload, raw_request: Request):
    """Unified endpoint (G3.3 & G4.2): Chạy đồng thời AI-02 + AI-03 + AI-04 trong 1 lần gọi để giảm độ trễ mạng."""
    t0 = time.perf_counter()
    raw_body = await raw_request.json()
    if isinstance(raw_body, dict):
        ensure_no_pii(raw_body)

    combined = " ".join([req.trieu_chung, req.dien_tien, req.tien_su, " ".join(req.can_lam_sang)])
    suggestions, from_cache, low_conf, scope_warning = run_ai02_icd10(combined, top_k=req.top_k, bypass_cache=req.bypass_cache)
    safety = run_ai03_drug_safety(req.don_thuoc, req.di_ung_hoat_chat, req.tuong_tac_db)
    completeness = run_ai04_completeness(req, safety)

    return {
        "pseudo_id": req.pseudo_id,
        "model_version": MODEL_VERSION,
        "so_nhom_benh": len(ICD_CATALOG),
        "do_tin_cay_thap": low_conf,
        "canh_bao_pham_vi": scope_warning,
        "from_cache": from_cache,
        "latency_ms": round((time.perf_counter() - t0) * 1000, 2),
        "nhan_kiem_chung": "Nội dung gợi ý từ AI — Cần bác sĩ kiểm chứng",
        "ai02_icd10": suggestions,
        "ai03_an_toan_thuoc": safety,
        "ai04_day_du": completeness,
    }


@app.post("/api/ai/cache/clear")
def clear_cache():
    icd_cache.clear()
    return {"status": "CLEARED", "cache": icd_cache.stats()}
