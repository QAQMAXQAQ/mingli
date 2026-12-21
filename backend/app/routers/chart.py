from __future__ import annotations

import json
from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.config import BACKEND_DIR
from app.registry import load_skill_prompt
from app.services.gemini_client import gemini_service
from app.services.runner import run_subprocess

router = APIRouter(prefix="/api/v1/chart", tags=["chart"])


class ChartRunRequest(BaseModel):
    skill_id: Literal["bazi-ziwei", "mingyu"] = Field("bazi-ziwei", description="技能 ID：bazi-ziwei / mingyu")
    solar_date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$", description="公历出生日期 YYYY-MM-DD")
    time_str: str = Field(..., pattern=r"^\d{2}:\d{2}(:\d{2})?$", description="出生时钟时间 HH:MM 或 HH:MM:SS")
    longitude: float = Field(120.0, ge=-180.0, le=180.0, description="出生地经度（东经为正，默认 120.0）")
    gender: Literal["male", "female"] = Field("male", description="性别 male / female")
    subsystem: str = Field("西洋占星", description="仅 mingyu 使用：西洋占星/宿曜星占/人类图/玛雅历/卢恩符文/风水/黄历等")
    question: str = Field("", max_length=500, description="可选具体问题")
    mode: Literal["full", "audit_flaws"] = Field("full", description="兼容字段：full / audit_flaws")
    tone: Literal["balanced", "brutal_honest"] = Field("balanced", description="balanced 平衡客观 / brutal_honest 纯挑短板不画饼")


async def _run_node_bazi_ziwei(payload: dict) -> dict:
    script_path = BACKEND_DIR / "app" / "engines" / "bazi_ziwei.js"
    rc, stdout, stderr = await run_subprocess(
        ["node", str(script_path)],
        cwd=BACKEND_DIR,
        stdin_text=json.dumps(payload, ensure_ascii=False),
        timeout=15.0,
    )
    if rc != 0:
        raise HTTPException(status_code=500, detail=f"Deterministic chart engine failed: {stderr.strip()}")
    return json.loads(stdout)


async def _execute_chart(req: ChartRunRequest) -> dict:
    effective_tone = "brutal_honest" if (req.tone == "brutal_honest" or req.mode == "audit_flaws") else "balanced"

    engine_output = await _run_node_bazi_ziwei(
        {
            "solar_date": req.solar_date,
            "time_str": req.time_str,
            "longitude": req.longitude,
            "gender": req.gender,
        }
    )

    extra_refs: list[str] = []
    if req.skill_id == "mingyu":
        extra_refs = ["mingyu/skills/mingyu/references/birth-and-astrology.md"]

    system_prompt = load_skill_prompt(req.skill_id, extra_ref_rels=extra_refs, tone=effective_tone)

    if req.skill_id == "mingyu":
        user_prompt = (
            f"选用子体系：{req.subsystem}\n"
            f"用户问题：{req.question or f'请基于出生历法数据做{req.subsystem}客观分析'}\n\n"
            "以下为确定性引擎算出的真太阳时、公农历与基础历法数据 JSON：\n"
            f"```json\n{json.dumps(engine_output, ensure_ascii=False)}\n```"
        )
        summary = f"子体系：{req.subsystem} | 真太阳时：{engine_output['true_solar_time_info']['true_solar_time']}"
    else:
        user_prompt = (
            f"解读模式：{req.mode} / 风格：{effective_tone}\n"
            f"用户问题：{req.question or '请做全面客观解读'}\n\n"
            "以下为确定性引擎算出的真太阳时、八字四柱与紫微斗数十二宫 JSON（严禁修改任何干支与星曜）：\n"
            f"```json\n{json.dumps(engine_output, ensure_ascii=False)}\n```"
        )
        pillars = engine_output["bazi"]["pillars"]
        bazi_str = " ".join(pillars[k]["gan_zhi"] for k in ("year", "month", "day", "hour"))
        summary = (
            f"真太阳时：{engine_output['true_solar_time_info']['true_solar_time']} | "
            f"四柱：{bazi_str} | 五行局：{engine_output['ziwei']['five_elements_class']}"
        )

    reading_markdown = await gemini_service.generate_markdown(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        mock_context={"skill_id": req.skill_id, "tone": effective_tone, "summary": summary},
    )

    return {
        "ok": True,
        "data": {
            "skill_id": req.skill_id,
            "subsystem": req.subsystem if req.skill_id == "mingyu" else None,
            "mode": req.mode,
            "tone": effective_tone,
            "true_solar_time_info": engine_output["true_solar_time_info"],
            "bazi_json": engine_output["bazi"],
            "ziwei_json": engine_output["ziwei"],
            "reading_markdown": reading_markdown,
        },
        "error": None,
    }


@router.post("/run")
async def run_chart_skill(req: ChartRunRequest):
    return await _execute_chart(req)


@router.post("/bazi-ziwei")
async def create_bazi_ziwei_chart(req: ChartRunRequest):
    req.skill_id = "bazi-ziwei"
    return await _execute_chart(req)
