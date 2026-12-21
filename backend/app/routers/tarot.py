from __future__ import annotations

import json
import secrets
from typing import Any, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.registry import load_skill_prompt
from app.services.gemini_client import gemini_service
from app.services.runner import render_real_tarot_spread_base64, run_python_skill

router = APIRouter(prefix="/api/v1/tarot", tags=["tarot"])

SPREAD_LITERAL = Literal["single", "three", "diamond", "moon", "horseshoe", "celtic"]

# In-memory session store for self-draw prepare -> reveal (short-lived, zero DB required)
_SELF_DRAW_SESSIONS: dict[str, dict[str, Any]] = {}


class TarotDrawRequest(BaseModel):
    spread: SPREAD_LITERAL = Field("three", description="牌阵：single/three/diamond/moon/horseshoe/celtic")
    question: str = Field("", max_length=500, description="占卜问题")
    mode: Literal["uniform", "limited", "legacy"] = Field("uniform", description="抽牌随机模式（默认 uniform）")
    tone: Literal["balanced", "brutal_honest"] = Field("balanced", description="解读风格")


class TarotSelfPrepareRequest(BaseModel):
    spread: SPREAD_LITERAL = Field("three")


class TarotSelfRevealRequest(BaseModel):
    commitment: str = Field(..., min_length=8, description="self-prepare 返回的 SHA-256 commitment")
    picks: list[int] = Field(..., min_length=1, max_length=10, description="用户自选的 1-78 编号数组")
    question: str = Field("", max_length=500)
    tone: Literal["balanced", "brutal_honest"] = Field("balanced")


@router.post("/draw")
async def draw_tarot_spread(req: TarotDrawRequest):
    args = [
        "--spread", req.spread,
        "--mode", req.mode,
        "--deck", "visual",
    ]
    if req.question:
        args += ["--question", req.question]

    rc, out, err = await run_python_skill("tarot/scripts/draw.py", args)
    if rc != 0:
        raise HTTPException(status_code=500, detail=f"tarot draw.py failed: {err.strip()}")

    receipt = json.loads(out)
    spread_image_base64 = render_real_tarot_spread_base64(receipt)

    system_prompt = load_skill_prompt("tarot", tone=req.tone)
    cards_for_llm = [
        {
            "position": c.get("position"),
            "card": c.get("card"),
            "orientation": c.get("orientation"),
            "is_major": c.get("is_major"),
            "visual_description": (c.get("image") or {}).get("description", ""),
        }
        for c in receipt.get("cards", [])
    ]
    user_prompt = (
        f"牌阵：{receipt.get('spread_name', req.spread)}\n"
        f"用户问题：{req.question or '近期整体指引'}\n"
        "以下为确定性真随机抽牌结果 JSON（严禁修改牌面与正逆位）：\n"
        f"```json\n{json.dumps(cards_for_llm, ensure_ascii=False)}\n```"
    )

    summary = " / ".join(f"{c.get('position')}:{c.get('card')}({c.get('orientation')})" for c in receipt.get("cards", []))
    reading_markdown = await gemini_service.generate_markdown(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        mock_context={"skill_id": "tarot", "tone": req.tone, "summary": summary},
    )

    return {
        "ok": True,
        "data": {
            "skill_id": "tarot",
            "spread": receipt.get("spread", req.spread),
            "spread_name": receipt.get("spread_name", req.spread),
            "mode": req.mode,
            "seed": str(receipt.get("seed", "")),
            "time_factor": receipt.get("time_factor", ""),
            "cards": receipt.get("cards", []),
            "spread_image_base64": spread_image_base64,
            "reading_markdown": reading_markdown,
        },
        "error": None,
    }


@router.post("/self-prepare")
async def prepare_self_draw(req: TarotSelfPrepareRequest):
    args = ["prepare", "--spread", req.spread]
    rc, out, err = await run_python_skill("tarot/scripts/self_draw.py", args)
    if rc != 0:
        raise HTTPException(status_code=500, detail=f"self_draw.py prepare failed: {err.strip()}")

    payload = json.loads(out)
    commitment = payload.get("commitment") or payload.get("deck_commitment") or ""

    return {
        "ok": True,
        "data": {
            "spread": req.spread,
            "commitment": commitment,
            "count": payload.get("count") or len(payload.get("positions", [])),
            "positions": payload.get("positions", []),
            "raw_prepare": payload,
        },
        "error": None,
    }


@router.post("/self-reveal")
async def reveal_self_draw(req: TarotSelfRevealRequest):
    args = [
        "reveal",
        "--commitment", req.commitment,
        "--picks", *[str(p) for p in req.picks],
        "--deck", "visual",
    ]
    if req.question:
        args += ["--question", req.question]

    rc, out, err = await run_python_skill("tarot/scripts/self_draw.py", args)
    if rc != 0:
        raise HTTPException(status_code=400, detail=f"self_draw.py reveal failed: {err.strip()}")

    receipt = json.loads(out)
    spread_image_base64 = render_real_tarot_spread_base64(receipt)

    system_prompt = load_skill_prompt("tarot", tone=req.tone)
    user_prompt = (
        f"牌阵：{receipt.get('spread_name', receipt.get('spread', ''))}\n"
        f"用户自选编号：{req.picks}\n"
        f"用户问题：{req.question or '近期整体指引'}\n"
        f"```json\n{json.dumps(receipt.get('cards', []), ensure_ascii=False)}\n```"
    )
    summary = " / ".join(f"{c.get('position')}:{c.get('card')}({c.get('orientation')})" for c in receipt.get("cards", []))
    reading_markdown = await gemini_service.generate_markdown(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        mock_context={"skill_id": "tarot", "tone": req.tone, "summary": summary},
    )

    return {
        "ok": True,
        "data": {
            "skill_id": "tarot",
            "commitment": req.commitment,
            "picks": req.picks,
            "cards": receipt.get("cards", []),
            "spread_image_base64": spread_image_base64,
            "reading_markdown": reading_markdown,
        },
        "error": None,
    }
