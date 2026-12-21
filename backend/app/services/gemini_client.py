from __future__ import annotations

import asyncio
import json
import re
from typing import Any

import httpx
from pydantic import BaseModel, Field

from app.config import get_settings


class KanxiangAnnotation(BaseModel):
    label: str = Field(..., description="4-8字简短中文部位标签，如'鼻准丰圆'")
    anchor_xy: list[int] = Field(
        ...,
        min_length=2,
        max_length=2,
        description="特征点在原图中的 [x, y] 归一化坐标，范围 0-1000",
    )
    image_index: int = Field(0, ge=0, description="对应的上传图片索引（从 0 开始）")
    detail: str = Field(..., description="该部位的客观形态观察与传统相术寓意")


class KanxiangStructuredResult(BaseModel):
    image_valid: bool = Field(..., description="照片类型、角度与清晰度是否满足相术分析要求")
    retake_advice: str = Field("", description="若 image_valid 为 false，给出具体重拍建议；否则为空字符串")
    annotations: list[KanxiangAnnotation] = Field(
        default_factory=list,
        description="识别到的 5-8 个代表性部位特征与归一化坐标",
    )
    report_markdown: str = Field(..., description="先分部位细节、后整体总结的 Markdown 中文报告")


def _is_real_key(key: str) -> bool:
    return bool(key) and not key.startswith("your_") and key != "change_me"


def _extract_json_block(text: str) -> str:
    stripped = text.strip()
    m = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", stripped, flags=re.S)
    if m:
        return m.group(1)
    start = stripped.find("{")
    end = stripped.rfind("}")
    if start != -1 and end > start:
        return stripped[start : end + 1]
    return stripped


class GeminiService:
    def get_active_mode_info(self) -> dict[str, str]:
        s = get_settings()
        if s.MOCK_GEMINI:
            return {"mode": "mock", "provider": "mock", "text_model": "mock", "vision_model": "mock"}

        if s.LLM_PROVIDER == "openai_compat" and _is_real_key(s.LLM_API_KEY):
            if _is_real_key(s.VISION_API_KEY) and s.VISION_BASE_URL and s.VISION_MODEL:
                v_model = s.VISION_MODEL
            elif _is_real_key(s.GEMINI_API_KEY):
                v_model = s.GEMINI_MODEL
            else:
                v_model = "unconfigured (text-only)"
            return {
                "mode": "live",
                "provider": "openai_compat",
                "text_model": s.LLM_MODEL,
                "vision_model": v_model,
            }

        if _is_real_key(s.GEMINI_API_KEY):
            return {
                "mode": "live",
                "provider": "gemini",
                "text_model": s.GEMINI_MODEL,
                "vision_model": s.GEMINI_MODEL,
            }

        return {"mode": "mock", "provider": "mock", "text_model": "mock", "vision_model": "mock"}

    def _is_mock_mode(self) -> bool:
        return self.get_active_mode_info()["mode"] == "mock"

    def _get_gemini_client(self):
        from google import genai

        return genai.Client(api_key=get_settings().GEMINI_API_KEY)

    async def _call_openai_compat(
        self,
        base_url: str,
        api_key: str,
        model: str,
        system_prompt: str,
        user_content: str | list[dict[str, Any]],
        json_mode: bool = False,
    ) -> str:
        url = f"{base_url.rstrip('/')}/chat/completions"
        payload: dict[str, Any] = {
            "model": model,
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_content},
            ],
            "temperature": 0.6,
        }
        if json_mode:
            payload["response_format"] = {"type": "json_object"}

        headers = {
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        }
        async with httpx.AsyncClient(timeout=120.0) as client:
            resp = await client.post(url, headers=headers, json=payload)
            if resp.status_code >= 400:
                raise RuntimeError(f"LLM API error ({resp.status_code}): {resp.text[:300]}")
            data = resp.json()
            return data["choices"][0]["message"]["content"] or ""

    async def generate_markdown(
        self,
        system_prompt: str,
        user_prompt: str,
        mock_context: dict[str, Any] | None = None,
    ) -> str:
        info = self.get_active_mode_info()
        if info["mode"] == "mock":
            return self._mock_markdown(mock_context or {})

        s = get_settings()
        if info["provider"] == "openai_compat":
            return await self._call_openai_compat(
                base_url=s.LLM_BASE_URL,
                api_key=s.LLM_API_KEY,
                model=s.LLM_MODEL,
                system_prompt=system_prompt,
                user_content=user_prompt,
            )

        def _call_gemini() -> str:
            client = self._get_gemini_client()
            interaction = client.interactions.create(
                model=s.GEMINI_MODEL,
                system_instruction=system_prompt,
                input=user_prompt,
                store=False,
            )
            return interaction.output_text or ""

        return await asyncio.to_thread(_call_gemini)

    async def generate_multimodal_markdown(
        self,
        system_prompt: str,
        user_prompt: str,
        media_items: list[tuple[str, str]],
        mock_context: dict[str, Any] | None = None,
    ) -> str:
        info = self.get_active_mode_info()
        if info["mode"] == "mock":
            return self._mock_markdown(mock_context or {})

        s = get_settings()
        if _is_real_key(s.VISION_API_KEY) and s.VISION_BASE_URL and s.VISION_MODEL:
            blocks: list[dict[str, Any]] = [{"type": "text", "text": user_prompt}]
            for b64_data, mime_type in media_items:
                blocks.append({"type": "image_url", "image_url": {"url": f"data:{mime_type};base64,{b64_data}"}})
            return await self._call_openai_compat(
                base_url=s.VISION_BASE_URL,
                api_key=s.VISION_API_KEY,
                model=s.VISION_MODEL,
                system_prompt=system_prompt,
                user_content=blocks,
            )

        if _is_real_key(s.GEMINI_API_KEY):
            def _call_gemini() -> str:
                client = self._get_gemini_client()
                blocks: list[dict[str, Any]] = [{"type": "text", "text": user_prompt}]
                for b64_data, mime_type in media_items:
                    block_type = "document" if mime_type == "application/pdf" else "image"
                    blocks.append({"type": block_type, "data": b64_data, "mime_type": mime_type})
                interaction = client.interactions.create(
                    model=s.GEMINI_MODEL,
                    system_instruction=system_prompt,
                    input=blocks,
                    store=False,
                )
                return interaction.output_text or ""

            return await asyncio.to_thread(_call_gemini)

        raise RuntimeError(
            "当前配置的是纯文本模型（如 DeepSeek），暂不支持直接识图。请在 backend/.env 中补充 VISION_BASE_URL / VISION_API_KEY / VISION_MODEL（例如通义千问 qwen-vl-max 或智谱 glm-4v-plus）或 GEMINI_API_KEY。"
        )

    async def analyze_kanxiang(
        self,
        system_prompt: str,
        user_prompt: str,
        images_b64: list[tuple[str, str]],
        kanxiang_type: str,
    ) -> KanxiangStructuredResult:
        info = self.get_active_mode_info()
        if info["mode"] == "mock":
            return self._mock_kanxiang(kanxiang_type, len(images_b64))

        s = get_settings()
        schema_hint = json.dumps(KanxiangStructuredResult.model_json_schema(), ensure_ascii=False)

        if _is_real_key(s.VISION_API_KEY) and s.VISION_BASE_URL and s.VISION_MODEL:
            blocks: list[dict[str, Any]] = [
                {
                    "type": "text",
                    "text": f"{user_prompt}\n\n请只返回严格符合以下 JSON Schema 的纯 JSON 对象，不要输出任何额外解释：\n{schema_hint}",
                }
            ]
            for b64_data, mime_type in images_b64:
                blocks.append({"type": "image_url", "image_url": {"url": f"data:{mime_type};base64,{b64_data}"}})
            raw = await self._call_openai_compat(
                base_url=s.VISION_BASE_URL,
                api_key=s.VISION_API_KEY,
                model=s.VISION_MODEL,
                system_prompt=system_prompt,
                user_content=blocks,
                json_mode=True,
            )
            return KanxiangStructuredResult.model_validate_json(_extract_json_block(raw))

        if _is_real_key(s.GEMINI_API_KEY):
            def _call_gemini() -> KanxiangStructuredResult:
                client = self._get_gemini_client()
                content_blocks: list[dict[str, Any]] = [{"type": "text", "text": user_prompt}]
                for b64_data, mime_type in images_b64:
                    content_blocks.append({"type": "image", "data": b64_data, "mime_type": mime_type})
                interaction = client.interactions.create(
                    model=s.GEMINI_MODEL,
                    system_instruction=system_prompt,
                    input=content_blocks,
                    response_format={
                        "type": "text",
                        "mime_type": "application/json",
                        "schema": KanxiangStructuredResult.model_json_schema(),
                    },
                    store=False,
                )
                return KanxiangStructuredResult.model_validate_json(interaction.output_text or "{}")

            return await asyncio.to_thread(_call_gemini)

        raise RuntimeError(
            "拍照看相需要视觉多模态模型（DeepSeek 目前仅支持纯文本）。请在 backend/.env 中补充 VISION_BASE_URL / VISION_API_KEY / VISION_MODEL（如通义千问 qwen-vl-max、智谱 glm-4v-plus）或 GEMINI_API_KEY。"
        )

    def _mock_markdown(self, ctx: dict[str, Any]) -> str:
        skill_id = ctx.get("skill_id") or ctx.get("module", "generic")
        tone = ctx.get("tone", "balanced")
        summary = ctx.get("summary", "")
        tone_tag = "纯挑短板不画饼模式" if tone in ("brutal_honest", "audit_flaws") else "平衡客观模式"

        if skill_id == "followup":
            msg = ctx.get("message", "")
            return (
                f"## [Mock 模式] 多轮追问回复（{tone_tag}）\n\n"
                f"- **原盘复用**：已锁定原确定性盘面数据（未重排、未重抽）。\n"
                f"- **针对追问**「{msg}」：结合原盘关键结构，建议优先控风险、分阶段验证，避免情绪化拍板。\n\n"
                "> 传统文化仅供自我观察与启发参考。"
            )

        return (
            f"## [Mock 模式] `{skill_id}` 解读报告（{tone_tag}）\n\n"
            f"### 确定性盘面摘要\n{summary or '已由本地确定性脚本完成计算。'}\n\n"
            "### 核心分析\n"
            "- **结构要点**：本解读严格基于上述确定性排盘/起卦输出与该 Skill 专属 `SKILL.md` 规则生成，未混入其他门派上下文。\n"
            "- **短板与防呆建议**：遇到关键节点先核实信息与边界，避免冲动投入与多线分散。\n\n"
            "> 当前为 `MOCK_GEMINI` 本地测试响应；在 `backend/.env` 中填入 DeepSeek (`LLM_API_KEY`) 或 Gemini Key 后将输出完整深度解读。"
        )

    def _mock_kanxiang(self, kanxiang_type: str, image_count: int) -> KanxiangStructuredResult:
        if kanxiang_type in ("face", "guxiang", "tixiang"):
            anns = [
                KanxiangAnnotation(label="额庭开阔", anchor_xy=[500, 210], image_index=0, detail="上停比例匀称，额部平整开阔，主思维条理清晰。"),
                KanxiangAnnotation(label="眉眼舒展", anchor_xy=[370, 390], image_index=0, detail="眉尾自然舒展，眼神安定，处事偏理性沉稳。"),
                KanxiangAnnotation(label="鼻准端正", anchor_xy=[510, 535], image_index=0, detail="鼻梁直顺、鼻头圆润，主执行力与守成意识较好。"),
                KanxiangAnnotation(label="颧骨平和", anchor_xy=[660, 520], image_index=0, detail="颧面衔接自然不过突，合作沟通中重分寸。"),
                KanxiangAnnotation(label="下颌稳重", anchor_xy=[495, 790], image_index=0, detail="下停收束有度，耐力与后期沉淀能力较佳。"),
            ]
            report = (
                f"## [Mock 模式] {kanxiang_type} 分部与整体分析\n\n"
                "### 分部观察\n"
                "- **上停**：比例协调，思考偏系统化。\n"
                "- **中停**：鼻准端正、眉眼舒展，注重规则与效率。\n"
                "- **下停**：下颌线条稳重，适合长期深耕。\n\n"
                "> 传统相术仅供文化娱乐与自我观察参考，不构成任何医疗或心理诊断。"
            )
        else:
            anns = [
                KanxiangAnnotation(label="感情线清长", anchor_xy=[620, 360], image_index=0, detail="纹路走势清晰连贯，表达情感重分寸与长期稳定。"),
                KanxiangAnnotation(label="智慧线平直", anchor_xy=[420, 480], image_index=0, detail="智慧线平直有度，偏逻辑实证与务实决策。"),
                KanxiangAnnotation(label="生命线弧圆", anchor_xy=[360, 620], image_index=0, detail="弧度舒展饱满，代表精力恢复节奏相对平稳。"),
                KanxiangAnnotation(label="金星丘饱满", anchor_xy=[290, 710], image_index=0, detail="拇指根部掌丘弹性良好，富有生活热忱与行动力。"),
                KanxiangAnnotation(label="事业线稳健", anchor_xy=[530, 640], image_index=0, detail="中线直上不乱，适合围绕核心赛道持续积累。"),
            ]
            if image_count > 1:
                anns.append(
                    KanxiangAnnotation(label="副手主纹均衡", anchor_xy=[500, 500], image_index=1, detail="第二张掌纹与主手呼应，先天与后天节奏一致。")
                )
            report = (
                "## [Mock 模式] 手相分部与整体分析\n\n"
                "### 主纹与掌丘\n"
                "- **感情线**：清长有序，重视信任边界。\n"
                "- **智慧线**：平直务实，偏好结构化解决问题。\n"
                "- **生命线与金星丘**：弧度舒展，基础精力稳健。\n\n"
                "> 传统手相仅供文化娱乐参考，不构成任何医疗诊断。"
            )
        return KanxiangStructuredResult(
            image_valid=True,
            retake_advice="",
            annotations=anns,
            report_markdown=report,
        )


gemini_service = GeminiService()
