from __future__ import annotations

import base64
from typing import Literal

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from app.engines.annotator import annotate_image_in_memory, normalize_image_in_memory
from app.registry import load_skill_prompt
from app.services.gemini_client import gemini_service

router = APIRouter(prefix="/api/v1/kanxiang", tags=["kanxiang"])

MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB per image

KANXIANG_REF_MAP = {
    "face": "tenpai-kanxiang/skills/tenpai-kanxiang/references/mianxiang.md",
    "palm_left": "tenpai-kanxiang/skills/tenpai-kanxiang/references/shouxiang.md",
    "palm_right": "tenpai-kanxiang/skills/tenpai-kanxiang/references/shouxiang.md",
    "palm_both": "tenpai-kanxiang/skills/tenpai-kanxiang/references/shouxiang.md",
    "guxiang": "tenpai-kanxiang/skills/tenpai-kanxiang/references/guxiang.md",
    "tixiang": "tenpai-kanxiang/skills/tenpai-kanxiang/references/tixiang.md",
}


@router.post("/analyze")
async def analyze_kanxiang(
    type: Literal["face", "palm_left", "palm_right", "palm_both", "guxiang", "tixiang"] = Form(...),
    images: list[UploadFile] = File(...),
    focus: str = Form(""),
    tone: Literal["balanced", "brutal_honest"] = Form("balanced"),
):
    if not images:
        raise HTTPException(status_code=400, detail="At least one image file is required.")
    if len(images) > 2:
        raise HTTPException(status_code=400, detail="At most 2 images are supported per request.")

    # Privacy red line: process strictly in memory (BytesIO), never write user photos to disk or DB.
    normalized_images: list[bytes] = []
    images_b64: list[tuple[str, str]] = []

    for upload in images:
        raw_bytes = await upload.read()
        if not raw_bytes:
            raise HTTPException(status_code=400, detail=f"Uploaded file '{upload.filename}' is empty.")
        if len(raw_bytes) > MAX_IMAGE_BYTES:
            raise HTTPException(status_code=413, detail="Image exceeds 10MB limit.")
        try:
            norm_bytes, _, _ = normalize_image_in_memory(raw_bytes, max_side=1280)
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid image file: {exc}") from exc

        normalized_images.append(norm_bytes)
        images_b64.append((base64.b64encode(norm_bytes).decode("ascii"), "image/jpeg"))

    ref_rel = KANXIANG_REF_MAP.get(type)
    system_prompt = load_skill_prompt(
        "tenpai-kanxiang",
        extra_ref_rels=[ref_rel] if ref_rel else None,
        tone=tone,
    )
    user_prompt = (
        f"分析类型：{type}\n"
        f"上传图片数量：{len(normalized_images)}\n"
        f"用户关注重点：{focus or '综合观察'}\n"
        "请严格按照 JSON Schema 输出：image_valid 质检结果、retake_advice（如不达标）、"
        "5–8 个关键部位 annotations（含 0–1000 归一化坐标 anchor_xy 与 image_index）及中文 report_markdown。"
    )

    structured = await gemini_service.analyze_kanxiang(
        system_prompt=system_prompt,
        user_prompt=user_prompt,
        images_b64=images_b64,
        kanxiang_type=type,
    )

    annotated_images_b64: list[str] = []
    if structured.image_valid and structured.annotations:
        for img_idx, img_bytes in enumerate(normalized_images):
            img_anns = [
                ann.model_dump()
                for ann in structured.annotations
                if ann.image_index == img_idx or (len(normalized_images) == 1)
            ]
            annotated_images_b64.append(annotate_image_in_memory(img_bytes, img_anns))

    return {
        "ok": True,
        "data": {
            "skill_id": "tenpai-kanxiang",
            "type": type,
            "tone": tone,
            "image_valid": structured.image_valid,
            "retake_advice": structured.retake_advice,
            "annotated_images_base64": annotated_images_b64,
            "features": [ann.model_dump() for ann in structured.annotations],
            "reading_markdown": structured.report_markdown,
        },
        "error": None,
    }
