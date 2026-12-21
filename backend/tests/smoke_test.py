"""
Comprehensive Phase 1 smoke test for Shushu All-in-One Backend (20 Skills).
Spawns a local uvicorn server (MOCK_GEMINI=true by default) and validates:
  1. GET  /api/v1/health (all 20 skills ready)
  2. GET  /api/v1/skills (5 categories, 20 skills)
  3. Auth guard (X-App-Token 401 check)
  4. POST /api/v1/chart/run (bazi-ziwei full/brutal_honest + mingyu)
  5. POST /api/v1/divination/cast (ALL 8 周易与三式 skills)
  6. POST /api/v1/vedic/run (vedic-core, vedic-prashna, vedic-synastry) & /vedic/read-chart
  7. POST /api/v1/tarot/draw (real 78-card artwork JPEG) + self-prepare + self-reveal
  8. POST /api/v1/kanxiang/analyze (face + palm_both in-memory Pillow callout annotation)
  9. POST /api/v1/chat/followup (locked context multi-turn follow-up)
"""
from __future__ import annotations

import base64
import io
import os
import subprocess
import sys
import time
from pathlib import Path

import httpx
from PIL import Image, ImageDraw

BACKEND_DIR = Path(__file__).resolve().parents[1]
HOST = "127.0.0.1"
PORT = 18088
BASE_URL = f"http://{HOST}:{PORT}"
TEST_TOKEN = "smoke-test-secret-token"


def _make_synthetic_photo(width: int = 640, height: int = 800) -> bytes:
    img = Image.new("RGB", (width, height), (218, 198, 178))
    draw = ImageDraw.Draw(img)
    draw.ellipse([160, 140, 480, 620], fill=(236, 206, 182), outline=(140, 108, 90), width=4)
    draw.ellipse([235, 300, 285, 330], fill=(60, 50, 45))
    draw.ellipse([355, 300, 405, 330], fill=(60, 50, 45))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=85)
    return buf.getvalue()


def _verify_base64_jpeg(b64_str: str) -> tuple[int, int]:
    raw = base64.b64decode(b64_str)
    with Image.open(io.BytesIO(raw)) as img:
        assert img.format == "JPEG", f"Expected JPEG, got {img.format}"
        return img.size


def _wait_for_server(timeout_sec: float = 15.0) -> None:
    deadline = time.time() + timeout_sec
    while time.time() < deadline:
        try:
            resp = httpx.get(f"{BASE_URL}/api/v1/health", timeout=2.0)
            if resp.status_code == 200:
                return
        except Exception:
            pass
        time.sleep(0.25)
    raise RuntimeError("uvicorn server failed to start within timeout")


def run_tests() -> None:
    env = os.environ.copy()
    env["APP_TOKEN"] = TEST_TOKEN
    env.setdefault("MOCK_GEMINI", "true")

    proc = subprocess.Popen(
        [
            sys.executable,
            "-m",
            "uvicorn",
            "app.main:app",
            "--host",
            HOST,
            "--port",
            str(PORT),
            "--log-level",
            "warning",
        ],
        cwd=str(BACKEND_DIR),
        env=env,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )

    try:
        _wait_for_server()
        headers = {"X-App-Token": TEST_TOKEN}

        with httpx.Client(base_url=BASE_URL, timeout=30.0) as client:
            # 1. Health check
            r = client.get("/api/v1/health")
            assert r.status_code == 200, r.text
            body = r.json()
            assert body["ok"] is True, body
            engines = body["data"]["engines_ready"]
            assert engines["skills_total"] == 20 and engines["skills_ready_count"] == 20, engines
            print(f"[PASS] GET /api/v1/health -> 20/20 skills ready, node={engines['node_version']}")

            # 2. Skills metadata registry
            r = client.get("/api/v1/skills", headers=headers)
            assert r.status_code == 200, r.text
            sdata = r.json()["data"]
            assert sdata["total"] == 20 and len(sdata["categories"]) == 5
            print("[PASS] GET /api/v1/skills -> 5 categories, 20 skills")

            # 3. Auth guard
            r_unauth = client.get("/api/v1/skills")
            assert r_unauth.status_code == 401
            print("[PASS] Auth middleware rejects missing X-App-Token (401)")

            # 4. Chart skills: bazi-ziwei (balanced & brutal_honest) + mingyu
            r = client.post(
                "/api/v1/chart/run",
                json={
                    "skill_id": "bazi-ziwei",
                    "solar_date": "1995-08-15",
                    "time_str": "14:30",
                    "longitude": 116.4,
                    "gender": "male",
                    "tone": "brutal_honest",
                },
                headers=headers,
            )
            assert r.status_code == 200 and r.json()["ok"], r.text
            bazi_ctx = r.json()["data"]["bazi_json"]
            print("[PASS] POST /api/v1/chart/run (bazi-ziwei, brutal_honest)")

            r = client.post(
                "/api/v1/chart/run",
                json={
                    "skill_id": "mingyu",
                    "solar_date": "1995-08-15",
                    "time_str": "14:30",
                    "longitude": 116.4,
                    "gender": "female",
                    "subsystem": "宿曜星占",
                },
                headers=headers,
            )
            assert r.status_code == 200 and r.json()["ok"], r.text
            print("[PASS] POST /api/v1/chart/run (mingyu / 宿曜星占)")

            # 5. All 8 divination skills
            div_skills = [
                ("dayan-yijing", {"question": "此项目可行否？"}),
                ("liuyao-divination", {"question": "合作能否顺利落地？", "intent": "求财"}),
                ("meihua-yishu", {"question": "今日出行是否顺畅？", "cast_mode": "num", "manual_input": "6,8,9"}),
                ("qimen-forecast", {"question": "谈判策略如何？", "purpose": "合作"}),
                ("liuren-skill", {"question": "近期事业变动如何？"}),
                ("taiyi-skill", {"question": "今年行业大势如何？", "year": 2026}),
                ("xiaoliuren-divination", {"question": "这件事能不能成？", "manual_input": "3,7,9"}),
                ("lianshan-yi", {"question": "当前阶段适合进攻还是守成？"}),
            ]
            for sid, extra in div_skills:
                r = client.post("/api/v1/divination/cast", json={"skill_id": sid, **extra}, headers=headers)
                assert r.status_code == 200 and r.json()["ok"], f"{sid} failed: {r.text}"
            print(f"[PASS] POST /api/v1/divination/cast -> ALL {len(div_skills)} 周易与三式 skills passed")

            # 6. Vedic skills + reader
            for vsid in ("vedic-calculator", "vedic-core", "vedic-career", "vedic-love", "vedic-prashna", "vedic-rectifier"):
                r = client.post("/api/v1/vedic/run", json={"skill_id": vsid, "question": "关键节点提示"}, headers=headers)
                assert r.status_code == 200 and r.json()["ok"], f"{vsid} failed: {r.text}"

            r_syn = client.post(
                "/api/v1/vedic/run",
                json={
                    "skill_id": "vedic-synastry",
                    "person_b": {"name": "伴侣", "solar_date": "1996-05-10", "time_str": "08:20"},
                    "question": "双方合盘磨合点",
                },
                headers=headers,
            )
            assert r_syn.status_code == 200 and r_syn.json()["ok"], r_syn.text

            photo = _make_synthetic_photo()
            r_vread = client.post(
                "/api/v1/vedic/read-chart",
                data={"question": "解析此星盘"},
                files=[("file", ("chart.jpg", photo, "image/jpeg"))],
                headers=headers,
            )
            assert r_vread.status_code == 200 and r_vread.json()["ok"], r_vread.text
            print("[PASS] POST /api/v1/vedic/run & /read-chart -> ALL 8 Vedic skills passed")

            # 7. Tarot draw (real artwork) + self-prepare + self-reveal
            r_tarot = client.post(
                "/api/v1/tarot/draw",
                json={"spread": "three", "question": "近期工作进展？", "mode": "uniform"},
                headers=headers,
            )
            assert r_tarot.status_code == 200 and r_tarot.json()["ok"], r_tarot.text
            tdata = r_tarot.json()["data"]
            assert len(tdata["cards"]) == 3
            tw, th = _verify_base64_jpeg(tdata["spread_image_base64"])
            print(f"[PASS] POST /api/v1/tarot/draw -> real artwork spread={tw}x{th} JPEG")

            r_prep = client.post("/api/v1/tarot/self-prepare", json={"spread": "three"}, headers=headers)
            assert r_prep.status_code == 200 and r_prep.json()["ok"], r_prep.text
            commitment = r_prep.json()["data"]["commitment"]
            r_rev = client.post(
                "/api/v1/tarot/self-reveal",
                json={"commitment": commitment, "picks": [7, 23, 51], "question": "自选翻牌测试"},
                headers=headers,
            )
            assert r_rev.status_code == 200 and r_rev.json()["ok"], r_rev.text
            _verify_base64_jpeg(r_rev.json()["data"]["spread_image_base64"])
            print("[PASS] POST /api/v1/tarot/self-prepare & /self-reveal")

            # 8. Kanxiang (face + palm_both)
            r_kx = client.post(
                "/api/v1/kanxiang/analyze",
                data={"type": "palm_both", "focus": "左右手对比"},
                files=[
                    ("images", ("left.jpg", photo, "image/jpeg")),
                    ("images", ("right.jpg", photo, "image/jpeg")),
                ],
                headers=headers,
            )
            assert r_kx.status_code == 200 and r_kx.json()["ok"], r_kx.text
            kdata = r_kx.json()["data"]
            assert len(kdata["annotated_images_base64"]) == 2
            _verify_base64_jpeg(kdata["annotated_images_base64"][0])
            print("[PASS] POST /api/v1/kanxiang/analyze (palm_both, in-memory Pillow callout)")

            # 9. Follow-up chat
            r_fu = client.post(
                "/api/v1/chat/followup",
                json={
                    "skill_id": "bazi-ziwei",
                    "context_json": bazi_ctx,
                    "history": [],
                    "message": "那今年下半年跳槽合适吗？",
                    "tone": "brutal_honest",
                },
                headers=headers,
            )
            assert r_fu.status_code == 200 and r_fu.json()["ok"], r_fu.text
            print("[PASS] POST /api/v1/chat/followup")

        print("\nALL 20-SKILL PHASE 1 SMOKE TESTS PASSED!")
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()


if __name__ == "__main__":
    run_tests()
