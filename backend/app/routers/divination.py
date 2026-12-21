from __future__ import annotations

import json
import re
from datetime import datetime
from typing import Any, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.registry import SKILLS_DIR, load_skill_prompt
from app.services.gemini_client import gemini_service
from app.services.runner import (
    calc_lianshan,
    calc_xiaoliuren,
    run_node_eval,
    run_node_skill,
    run_python_skill,
)

router = APIRouter(prefix="/api/v1/divination", tags=["divination"])

DIVINATION_SKILLS = Literal[
    "liuyao-divination",
    "dayan-yijing",
    "lianshan-yi",
    "meihua-yishu",
    "xiaoliuren-divination",
    "qimen-forecast",
    "liuren-skill",
    "taiyi-skill",
]


class DivinationCastRequest(BaseModel):
    skill_id: DIVINATION_SKILLS = Field(..., description="8 个周易与三式技能之一")
    question: str = Field("近期整体趋势如何？", max_length=500, description="所占之事")
    intent: str = Field("通用", description="六爻意图类别：通用/求财/官运/学业/感情/健康/出行/失物/词讼/天气")
    purpose: str = Field("综合", description="奇门问事方向：综合/事业/财运/感情/合作/出行/健康")
    cast_mode: str = Field("auto", description="起卦方式：auto / time / time-shichen / num")
    manual_input: str = Field("", max_length=200, description="可选手动报数/六爻值（如 6,8,9 或 7,8,7,9,8,6）")
    date: str = Field("", description="可选公历日期 YYYY-MM-DD（奇门/大六壬）")
    time: str = Field("", description="可选时间 HH:MM（奇门/大六壬）")
    year: int | None = Field(None, description="可选年份（太乙神数）")
    tone: Literal["balanced", "brutal_honest"] = Field("balanced", description="解读风格")


def _parse_int_list(text: str) -> list[int]:
    return [int(m) for m in re.findall(r"\d+", text or "")]


def _try_parse_json(raw: str) -> Any:
    raw_stripped = raw.strip()
    if not raw_stripped:
        return {}
    try:
        return json.loads(raw_stripped)
    except json.JSONDecodeError:
        # Try to extract JSON object if surrounded by log lines
        start = raw_stripped.find("{")
        end = raw_stripped.rfind("}")
        if start != -1 and end > start:
            try:
                return json.loads(raw_stripped[start : end + 1])
            except json.JSONDecodeError:
                pass
        return {"raw_text": raw_stripped}


@router.post("/cast")
async def cast_divination(req: DivinationCastRequest):
    now = datetime.now()
    date_str = req.date or now.strftime("%Y-%m-%d")
    time_str = req.time or now.strftime("%H:%M")
    nums = _parse_int_list(req.manual_input)

    hexagram_data: Any = {}

    if req.skill_id == "dayan-yijing":
        args = ["--question", req.question]
        if len(nums) == 6 and all(6 <= n <= 9 for n in nums):
            args += ["--lines", ",".join(str(n) for n in nums)]
        rc, out, err = await run_python_skill("dayan-yijing/scripts/dayan.py", args)
        if rc != 0:
            raise HTTPException(status_code=500, detail=f"dayan.py failed: {err.strip()}")
        hexagram_data = _try_parse_json(out)

    elif req.skill_id == "liuyao-divination":
        args = ["--subject", req.question, "--intent", req.intent]
        if len(nums) == 6 and all(6 <= n <= 9 for n in nums):
            args += ["--yao", ",".join(str(n) for n in nums)]
        rc, out, err = await run_python_skill("liuyao-divination/scripts/paipan.py", args)
        if rc != 0:
            raise HTTPException(status_code=500, detail=f"paipan.py failed: {err.strip()}")
        hexagram_data = _try_parse_json(out)

    elif req.skill_id == "meihua-yishu":
        if req.cast_mode == "num" or len(nums) >= 2:
            use_nums = nums[:3] if len(nums) >= 3 else (nums[:2] + [sum(nums[:2])])
            args = ["num", *[str(n) for n in use_nums]]
        elif req.cast_mode == "time-shichen":
            args = ["time-shichen"]
        else:
            args = ["time"]
        rc, out, err = await run_python_skill("meihua-yishu/scripts/meihua_calc.py", args)
        if rc != 0:
            raise HTTPException(status_code=500, detail=f"meihua_calc.py failed: {err.strip()}")
        hexagram_data = _try_parse_json(out)

    elif req.skill_id == "qimen-forecast":
        args = ["--date", date_str, "--time", time_str, "--purpose", req.purpose]
        rc, out, err = await run_node_skill("qimen-forecast/runtime/cli/qimen.js", args)
        if rc != 0:
            raise HTTPException(status_code=500, detail=f"qimen.js failed: {err.strip()}")
        hexagram_data = _try_parse_json(out)

    elif req.skill_id == "liuren-skill":
        y, m, d = [int(x) for x in date_str.split("-")]
        hh = int(time_str.split(":")[0])
        liuren_path = (SKILLS_DIR / "liuren-skill" / "index.js").as_posix()
        js = (
            f"const lr = require({json.dumps(liuren_path)});"
            f"const res = lr.daLiuRen({y}, {m}, {d}, {hh}, {json.dumps(req.question)});"
            "console.log(JSON.stringify(res));"
        )
        rc, out, err = await run_node_eval(js)
        if rc != 0:
            raise HTTPException(status_code=500, detail=f"liuren-skill failed: {err.strip()}")
        hexagram_data = _try_parse_json(out)

    elif req.skill_id == "taiyi-skill":
        target_year = req.year or now.year
        taiyi_path = (SKILLS_DIR / "taiyi-skill" / "index.js").as_posix()
        js = (
            f"const ty = require({json.dumps(taiyi_path)});"
            f"const res = ty.taiYiShenShu({target_year}, {json.dumps(req.question)});"
            "console.log(JSON.stringify(res));"
        )
        rc, out, err = await run_node_eval(js)
        if rc != 0:
            raise HTTPException(status_code=500, detail=f"taiyi-skill failed: {err.strip()}")
        hexagram_data = _try_parse_json(out)

    elif req.skill_id == "xiaoliuren-divination":
        hexagram_data = calc_xiaoliuren(req.question, nums if len(nums) >= 3 else None)

    elif req.skill_id == "lianshan-yi":
        hexagram_data = calc_lianshan(req.question, nums if len(nums) >= 2 else None)

    system_prompt = load_skill_prompt(req.skill_id, tone=req.tone)
    user_prompt = (
        f"门派技能：{req.skill_id}\n"
        f"所占之事：{req.question}\n"
        "以下为确定性起卦/起局脚本产出的原始数据（严禁篡改任何卦象、爻辞或盘面）：\n"
        f"```json\n{json.dumps(hexagram_data, ensure_ascii=False)}\n```"
    )

    reading_markdown = await gemini_service.generate_markdown(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        mock_context={
            "skill_id": req.skill_id,
            "tone": req.tone,
            "summary": f"已完成 `{req.skill_id}` 确定性起卦/排盘（所问：{req.question}）。",
        },
    )

    return {
        "ok": True,
        "data": {
            "skill_id": req.skill_id,
            "tone": req.tone,
            "question": req.question,
            "hexagram_data": hexagram_data,
            "reading_markdown": reading_markdown,
        },
        "error": None,
    }
