from __future__ import annotations

from fastapi import APIRouter

from app.registry import list_skills_metadata

router = APIRouter(prefix="/api/v1", tags=["skills"])


@router.get("/skills")
async def get_skills_registry():
    skills = list_skills_metadata()
    categories_order = [
        ("chart", "命理综合"),
        ("divination", "周易三式"),
        ("vedic", "吠陀占星"),
        ("tarot", "塔罗"),
        ("kanxiang", "相术"),
    ]
    grouped = [
        {
            "category": cat_key,
            "label": cat_label,
            "skills": [s for s in skills if s["category"] == cat_key],
        }
        for cat_key, cat_label in categories_order
    ]
    return {
        "ok": True,
        "data": {
            "total": len(skills),
            "ready_count": sum(1 for s in skills if s["ready"]),
            "categories": grouped,
            "skills": skills,
        },
        "error": None,
    }
