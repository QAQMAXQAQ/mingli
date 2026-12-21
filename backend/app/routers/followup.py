from __future__ import annotations

import json
from typing import Any, Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.registry import load_skill_prompt
from app.services.gemini_client import gemini_service

router = APIRouter(prefix="/api/v1/chat", tags=["followup"])


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class FollowupRequest(BaseModel):
    skill_id: str = Field(..., description="原盘面对应的 skill_id")
    context_json: dict[str, Any] = Field(..., description="原确定性排盘/卦象/抽牌 JSON 数据（锁定不重排）")
    history: list[ChatMessage] = Field(default_factory=list, description="历史追问对话")
    message: str = Field(..., min_length=1, max_length=1000, description="本轮追问问题")
    tone: Literal["balanced", "brutal_honest"] = Field("balanced", description="追问解读风格")


@router.post("/followup")
async def chat_followup(req: FollowupRequest):
    system_prompt = load_skill_prompt(req.skill_id, tone=req.tone, max_chars=16000)

    history_text = "\n".join(
        f"{'用户' if m.role == 'user' else '命理师'}：{m.content}" for m in req.history[-10:]
    )
    user_prompt = (
        f"当前追问模块：{req.skill_id}\n"
        "【已锁定的原始确定性盘面/卦象数据（严禁重排、严禁改卦）】\n"
        f"```json\n{json.dumps(req.context_json, ensure_ascii=False)[:14000]}\n```\n\n"
        f"{'【历史对话】' + chr(10) + history_text + chr(10) + chr(10) if history_text else ''}"
        f"【本轮用户追问】\n{req.message}\n\n"
        "请严格围绕上述已锁定盘面数据回答追问，给出具体依据与务实建议。"
    )

    reply_markdown = await gemini_service.generate_markdown(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        mock_context={
            "skill_id": "followup",
            "tone": req.tone,
            "message": req.message,
        },
    )

    return {
        "ok": True,
        "data": {
            "skill_id": req.skill_id,
            "tone": req.tone,
            "reply_markdown": reply_markdown,
        },
        "error": None,
    }
