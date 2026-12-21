from __future__ import annotations

import shutil
import subprocess
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.openapi.utils import get_openapi
from fastapi.responses import JSONResponse

from app.config import BACKEND_DIR, get_settings
from app.registry import list_skills_metadata
from app.routers import chart, divination, followup, kanxiang, skills_meta, tarot, vedic

app = FastAPI(
    title="Shushu All-in-One Backend (20 Skills)",
    version="0.2.0",
    description="Plugin-based 20-skill deterministic metaphysics engines + Gemini multimodal API",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def custom_openapi():
    if app.openapi_schema:
        return app.openapi_schema
    openapi_schema = get_openapi(
        title=app.title,
        version=app.version,
        description=app.description,
        routes=app.routes,
    )
    openapi_schema.setdefault("components", {}).setdefault("securitySchemes", {})["AppTokenAuth"] = {
        "type": "apiKey",
        "in": "header",
        "name": "X-App-Token",
    }
    openapi_schema["security"] = [{"AppTokenAuth": []}]
    app.openapi_schema = openapi_schema
    return app.openapi_schema


app.openapi = custom_openapi


@app.middleware("http")
async def app_token_auth_middleware(request: Request, call_next):
    path = request.url.path
    # Allow health check, preflight OPTIONS, and OpenAPI docs without token
    if request.method != "OPTIONS" and path.startswith("/api/v1/") and path != "/api/v1/health":
        settings = get_settings()
        provided = request.headers.get("X-App-Token", "")
        if provided != settings.APP_TOKEN:
            return JSONResponse(
                status_code=401,
                content={
                    "ok": False,
                    "data": None,
                    "error": "Unauthorized: invalid or missing X-App-Token",
                },
            )
    return await call_next(request)


@app.exception_handler(HTTPException)
async def http_exception_handler(_request: Request, exc: HTTPException):
    return JSONResponse(
        status_code=exc.status_code,
        content={"ok": False, "data": None, "error": exc.detail},
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"ok": False, "data": None, "error": f"Internal server error: {exc}"},
    )


@app.get("/api/v1/health")
async def health_check():
    settings = get_settings()
    node_path = shutil.which("node")
    node_ok = False
    node_version = None
    if node_path:
        try:
            res = subprocess.run(["node", "--version"], capture_output=True, text=True, timeout=5, check=False)
            node_ok = res.returncode == 0
            node_version = res.stdout.strip()
        except Exception:
            node_ok = False

    node_modules_ok = (Path(BACKEND_DIR) / "node_modules" / "iztro").exists() and (
        Path(BACKEND_DIR) / "node_modules" / "lunar-javascript"
    ).exists()

    try:
        import PIL  # noqa: F401

        pillow_ok = True
    except ImportError:
        pillow_ok = False

    try:
        import swisseph  # noqa: F401

        swisseph_ok = True
    except ImportError:
        swisseph_ok = False

    skills = list_skills_metadata()
    ready_skills = [s["id"] for s in skills if s["ready"]]

    from app.services.gemini_client import gemini_service

    llm_info = gemini_service.get_active_mode_info()

    engines_ready = {
        "node": node_ok,
        "node_version": node_version,
        "bazi_ziwei_deps": node_modules_ok,
        "pillow": pillow_ok,
        "swisseph_native": swisseph_ok,
        "skills_total": len(skills),
        "skills_ready_count": len(ready_skills),
        "skills_ready": ready_skills,
        "gemini_mode": llm_info["mode"],
        "llm_provider": llm_info["provider"],
        "text_model": llm_info["text_model"],
        "vision_model": llm_info["vision_model"],
    }
    overall_ok = node_ok and node_modules_ok and pillow_ok and len(ready_skills) == len(skills)

    return {
        "ok": overall_ok,
        "data": {
            "status": "ok" if overall_ok else "degraded",
            "engines_ready": engines_ready,
        },
        "error": None if overall_ok else "One or more required engines or skills are not ready",
    }


app.include_router(skills_meta.router)
app.include_router(chart.router)
app.include_router(divination.router)
app.include_router(vedic.router)
app.include_router(tarot.router)
app.include_router(kanxiang.router)
app.include_router(followup.router)
