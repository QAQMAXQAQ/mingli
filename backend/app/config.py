from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[1]
PROMPTS_DIR = Path(__file__).resolve().parent / "prompts"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Provider: "openai_compat" (DeepSeek / Qwen / GLM / Ollama / OpenAI) or "gemini"
    LLM_PROVIDER: str = "openai_compat"

    # OpenAI-compatible text LLM (defaults to DeepSeek)
    LLM_BASE_URL: str = "https://api.deepseek.com/v1"
    LLM_API_KEY: str = ""
    LLM_MODEL: str = "deepseek-chat"

    # Optional separate Vision LLM for photo kanxiang / vedic-reader (e.g. qwen-vl-max / glm-4v-plus / gpt-4o)
    VISION_BASE_URL: str = ""
    VISION_API_KEY: str = ""
    VISION_MODEL: str = ""

    # Gemini API (optional, also used as vision fallback if GEMINI_API_KEY is set)
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-4-hydrogen"

    # Static app token required in X-App-Token header
    APP_TOKEN: str = "dev-secret-token"

    # Set to true to run without calling any live LLM API
    MOCK_GEMINI: bool = False
    FONT_PATH: str = ""


@lru_cache
def get_settings() -> Settings:
    return Settings()


def load_prompt(filename: str) -> str:
    path = PROMPTS_DIR / filename
    return path.read_text(encoding="utf-8")
