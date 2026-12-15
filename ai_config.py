"""Read only the AI settings. Never derive provider URLs from user input."""
import os
from pathlib import Path

CLOUD_URL = "https://foundation-models.api.cloud.ru/v1/chat/completions"
CLOUD_MODEL = "GigaChat/GigaChat-4-708B-A41"
OPENAI_URL = "https://api.openai.com/v1/chat/completions"
ENV_FILE = Path(__file__).with_name(".env")


def settings():
    # Local development reads a simple KEY=value file on each request.
    # Compose supplies the same values through the process environment.
    local = {}
    try:
        lines = ENV_FILE.read_text(encoding="utf-8-sig").splitlines()
    except FileNotFoundError:
        lines = []
    for line in lines:
        name, sep, value = line.partition("=")
        if sep and name.strip() in {"CLOUD_RU_API_KEY", "CLOUD_RU_MODEL"}:
            local[name.strip()] = value.strip().strip(chr(34) + chr(39))

    def get(name):
        return os.environ.get(name, local.get(name, "")).strip()

    key = get("CLOUD_RU_API_KEY")
    if key:
        return CLOUD_URL, get("CLOUD_RU_MODEL") or CLOUD_MODEL, key
    return OPENAI_URL, get("OPENAI_MODEL") or "gpt-4o-mini", get("OPENAI_API_KEY")


def configured():
    return bool(settings()[2])
