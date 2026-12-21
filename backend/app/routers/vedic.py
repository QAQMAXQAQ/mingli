from __future__ import annotations

import base64
import json
import math
from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field

from app.engines.annotator import normalize_image_in_memory
from app.registry import load_skill_prompt
from app.services.gemini_client import gemini_service
from app.services.runner import run_python_skill

router = APIRouter(prefix="/api/v1/vedic", tags=["vedic"])

VEDIC_SKILLS = Literal[
    "vedic-calculator",
    "vedic-reader",
    "vedic-core",
    "vedic-career",
    "vedic-love",
    "vedic-prashna",
    "vedic-rectifier",
    "vedic-synastry",
]

ZODIAC_SIGNS = [
    "Aries (白羊)", "Taurus (金牛)", "Gemini (双子)", "Cancer (巨蟹)",
    "Leo (狮子)", "Virgo (处女)", "Libra (天秤)", "Scorpio (天蝎)",
    "Sagittarius (射手)", "Capricorn (摩羯)", "Aquarius (水瓶)", "Pisces (双鱼)",
]

NAKSHATRAS = [
    "Ashwini", "Bharani", "Krittika", "Rohini", "Mrigashira", "Ardra",
    "Punarvasu", "Pushya", "Ashlesha", "Magha", "Purva Phalguni", "Uttara Phalguni",
    "Hasta", "Chitra", "Swati", "Vishakha", "Anuradha", "Jyeshtha",
    "Mula", "Purva Ashadha", "Uttara Ashadha", "Shravana", "Dhanishta",
    "Shatabhisha", "Purva Bhadrapada", "Uttara Bhadrapada", "Revati",
]


class PersonBirthData(BaseModel):
    name: str = Field("本人", description="姓名/备注")
    solar_date: str = Field("1995-08-15", pattern=r"^\d{4}-\d{2}-\d{2}$")
    time_str: str = Field("14:30", pattern=r"^\d{2}:\d{2}(:\d{2})?$")
    latitude: float = Field(39.9042, ge=-90.0, le=90.0)
    longitude: float = Field(116.4074, ge=-180.0, le=180.0)
    timezone_str: str = Field("Asia/Shanghai", alias="timezone")

    model_config = {"populate_by_name": True}


class VedicRunRequest(BaseModel):
    skill_id: VEDIC_SKILLS = Field("vedic-core")
    solar_date: str = Field("1995-08-15", pattern=r"^\d{4}-\d{2}-\d{2}$")
    time_str: str = Field("14:30", pattern=r"^\d{2}:\d{2}(:\d{2})?$")
    latitude: float = Field(39.9042, ge=-90.0, le=90.0)
    longitude: float = Field(116.4074, ge=-180.0, le=180.0)
    timezone_str: str = Field("Asia/Shanghai", alias="timezone")
    question: str = Field("", max_length=500)
    life_events: str = Field("", max_length=1000, description="仅 vedic-rectifier 使用：重大事件时间线")
    person_b: PersonBirthData | None = Field(None, description="仅 vedic-synastry 双人合盘使用")
    cached_chart: dict[str, Any] | None = Field(None, description="可选：复用已算好的 vedic-calculator 盘面")
    tone: Literal["balanced", "brutal_honest"] = Field("balanced")

    model_config = {"populate_by_name": True}


def _compute_sidereal_fallback(solar_date: str, time_str: str, lat: float, lon: float, tz_name: str) -> dict[str, Any]:
    """
    Deterministic astronomical fallback (Lahiri Ayanamsa approximation) used when swisseph C-extension
    is not installed in the local Python runtime (e.g. Python 3.14 Windows; Docker Python 3.11 uses full pysweph).
    """
    y, m, d = [int(x) for x in solar_date.split("-")]
    t_parts = [int(x) for x in time_str.split(":")]
    hh, mm = t_parts[0], t_parts[1]

    # Julian Day approximation (UTC+8 default offset when timezone is Asia/*)
    tz_offset = 8.0 if "Shanghai" in tz_name or "Taipei" in tz_name or "Hong_Kong" in tz_name else 0.0
    utc_hour = hh + mm / 60.0 - tz_offset
    a = (14 - m) // 12
    y2 = y + 4800 - a
    m2 = m + 12 * a - 3
    jdn = d + (153 * m2 + 2) // 5 + 365 * y2 + y2 // 4 - y2 // 100 + y2 // 400 - 32045
    jd = jdn + (utc_hour - 12.0) / 24.0
    days_since_j2000 = jd - 2451545.0

    # Lahiri Ayanamsa (~23.85° at J2000 + 50.29"/year)
    ayanamsa = 23.853 + (days_since_j2000 / 365.25) * (50.29 / 3600.0)

    # Mean tropical longitudes -> sidereal
    sun_trop = (280.460 + 0.9856474 * days_since_j2000) % 360.0
    moon_trop = (218.316 + 13.176396 * days_since_j2000) % 360.0
    lst_deg = (280.46061837 + 360.98564736629 * days_since_j2000 + lon) % 360.0

    sun_sid = (sun_trop - ayanamsa) % 360.0
    moon_sid = (moon_trop - ayanamsa) % 360.0
    asc_sid = (lst_deg - ayanamsa) % 360.0

    def _fmt_pos(deg: float) -> dict[str, Any]:
        sign_idx = int(deg // 30) % 12
        nak_idx = int(deg // (360.0 / 27.0)) % 27
        pada = int((deg % (360.0 / 27.0)) // (360.0 / 108.0)) + 1
        return {
            "sidereal_longitude": round(deg, 2),
            "sign": ZODIAC_SIGNS[sign_idx],
            "degree_in_sign": round(deg % 30.0, 2),
            "nakshatra": NAKSHATRAS[nak_idx],
            "pada": pada,
        }

    return {
        "engine_mode": "fallback_ephemeris",
        "note": "当前本地 Python 3.14 环境未编译 swisseph C 扩展，已启用 Lahiri 恒星黄道近似引擎；Docker (Python 3.11) 下自动启用完整 Swiss Ephemeris + PyJHora。",
        "birth": {
            "solar_date": solar_date,
            "time_str": time_str,
            "latitude": lat,
            "longitude": lon,
            "timezone": tz_name,
        },
        "ayanamsa_lahiri_deg": round(ayanamsa, 3),
        "ascendant_lagna": _fmt_pos(asc_sid),
        "sun": _fmt_pos(sun_sid),
        "moon": _fmt_pos(moon_sid),
    }


async def _calculate_vedic_chart(solar_date: str, time_str: str, lat: float, lon: float, tz_name: str) -> dict[str, Any]:
    # Try native vedic-calculator/scripts/engine.py first (works in Docker Python 3.11 with pysweph)
    try:
        import swisseph  # noqa: F401

        has_swe = True
    except ImportError:
        has_swe = False

    if has_swe:
        rc, out, err = await run_python_skill(
            "vedic-calculator/scripts/engine.py",
            [
                "--date", solar_date,
                "--time", time_str,
                "--lat", str(lat),
                "--lon", str(lon),
                "--tz", tz_name,
            ],
            timeout=25.0,
        )
        if rc == 0 and out.strip():
            return {"engine_mode": "swisseph_native", "raw_structured_data": out.strip()}

    return _compute_sidereal_fallback(solar_date, time_str, lat, lon, tz_name)


@router.post("/run")
async def run_vedic_skill(req: VedicRunRequest):
    if req.cached_chart:
        chart_data: dict[str, Any] = req.cached_chart
    elif req.skill_id == "vedic-prashna":
        now = datetime.now(timezone.utc)
        chart_data = await _calculate_vedic_chart(
            now.strftime("%Y-%m-%d"),
            now.strftime("%H:%M"),
            req.latitude,
            req.longitude,
            "UTC",
        )
        chart_data["prashna_utc"] = now.isoformat()
    else:
        chart_data = await _calculate_vedic_chart(
            req.solar_date,
            req.time_str,
            req.latitude,
            req.longitude,
            req.timezone_str,
        )

    synastry_b = None
    if req.skill_id == "vedic-synastry" and req.person_b:
        synastry_b = await _calculate_vedic_chart(
            req.person_b.solar_date,
            req.person_b.time_str,
            req.person_b.latitude,
            req.person_b.longitude,
            req.person_b.timezone_str,
        )

    full_context = {"chart_a": chart_data}
    if synastry_b:
        full_context["chart_b"] = synastry_b
    if req.life_events:
        full_context["life_events"] = req.life_events

    system_prompt = load_skill_prompt(req.skill_id, tone=req.tone)
    user_prompt = (
        f"吠陀模块：{req.skill_id}\n"
        f"用户问题：{req.question or '请做客观结构化解读'}\n"
        "以下为恒星黄道（Lahiri）确定性星盘结构数据：\n"
        f"```json\n{json.dumps(full_context, ensure_ascii=False)}\n```"
    )

    reading_markdown = await gemini_service.generate_markdown(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        mock_context={
            "skill_id": req.skill_id,
            "tone": req.tone,
            "summary": f"吠陀盘面引擎：{chart_data.get('engine_mode')} | 上升：{chart_data.get('ascendant_lagna', {}).get('sign', '已计算')}",
        },
    )

    return {
        "ok": True,
        "data": {
            "skill_id": req.skill_id,
            "tone": req.tone,
            "chart_data": full_context,
            "reading_markdown": reading_markdown,
        },
        "error": None,
    }


@router.post("/read-chart")
async def read_uploaded_vedic_chart(
    file: UploadFile = File(...),
    question: str = Form("请解析这份吠陀星盘并提取 D1/D9 与大运关键信息"),
    tone: Literal["balanced", "brutal_honest"] = Form("balanced"),
):
    """Upload external Jyotish chart screenshot or PDF purely in memory for vedic-reader."""
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")

    content_type = file.content_type or "image/jpeg"
    if content_type.startswith("image/"):
        norm_bytes, _, _ = normalize_image_in_memory(raw, max_side=1600)
        b64 = base64.b64encode(norm_bytes).decode("ascii")
        mime = "image/jpeg"
    elif content_type == "application/pdf":
        b64 = base64.b64encode(raw).decode("ascii")
        mime = "application/pdf"
    else:
        raise HTTPException(status_code=400, detail=f"Unsupported file type: {content_type}")

    system_prompt = load_skill_prompt("vedic-reader", tone=tone)
    reading_markdown = await gemini_service.generate_multimodal_markdown(
        system_prompt=system_prompt,
        user_prompt=f"用户需求：{question}\n请提取该吠陀星盘中的上升、行星落座、星宿、分盘与大运信息并给出结构化解读。",
        media_items=[(b64, mime)],
        mock_context={"skill_id": "vedic-reader", "tone": tone, "summary": f"已内存接收星盘文件（{mime}）。"},
    )
    return {
        "ok": True,
        "data": {
            "skill_id": "vedic-reader",
            "tone": tone,
            "reading_markdown": reading_markdown,
        },
        "error": None,
    }
