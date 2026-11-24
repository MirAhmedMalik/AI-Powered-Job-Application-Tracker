"""Settings from environment variables or agent/.env (see .env.example)."""
from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", extra="ignore")

    # shared with the Node server (AGENT_SECRET in server/.env). Every request must carry it.
    agent_secret: str = Field(min_length=16)

    # optional: https://developer.adzuna.com (does not cover Pakistan)
    adzuna_app_id: str = ""
    adzuna_app_key: str = ""
    adzuna_countries: str = "gb,us"
    adzuna_query: str = "software developer"

    # optional: Claude explains a match when the user asks. Scores work without it.
    anthropic_api_key: str = ""
    claude_model: str = "claude-haiku-5-5"

    # text similarity: "light" (default, nothing to download) or "fastembed"
    embeddings: str = "light"

    # form filler: "local" opens a browser on THIS computer, "off" for servers without a screen
    apply_mode: str = "local"
    # a second switch beside the user's own setting. Off: the agent never presses Submit.
    allow_auto_submit: bool = False

    cache_dir: Path = ROOT / ".cache"
    cv_timeout_seconds: int = 25


MAX_CV_BYTES = 5 * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()
