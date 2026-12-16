"""Start the speech-recognition server:  asr\\.venv\\Scripts\\python asr\\serve.py

Settings come from environment variables; see README.md.
"""

from __future__ import annotations

import ipaddress
import logging
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import uvicorn  # noqa: E402

from lekka_asr.config import Settings  # noqa: E402
from lekka_asr.server import create_app  # noqa: E402


def _is_loopback(host: str) -> bool:
    if host == "localhost":
        return True
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    for noisy in ("httpx", "faster_whisper", "huggingface_hub"):
        logging.getLogger(noisy).setLevel(logging.WARNING)
    settings = Settings.from_env()
    if not _is_loopback(settings.host) and not settings.token:
        sys.exit(
            f"Refusing to listen on {settings.host} without a token: anyone on the network could use it.\n"
            "Set LEKKA_ASR_TOKEN to a long random string (the app sends it), or use LEKKA_ASR_HOST=127.0.0.1."
        )
    app = create_app(settings)
    log = logging.getLogger("lekka_asr")
    log.info("engine=%s models=%s; loading…", settings.engine, settings.models)
    if "kannada" not in settings.model_for("kn").lower() and settings.engine == "whisper":
        log.warning("Not a Kannada model: Kannada will be poor. See README 'Get the Kannada model'.")
    app.state.engine.warm()
    log.info("ready on http://%s:%d", settings.host, settings.port)
    uvicorn.run(app, host=settings.host, port=settings.port, log_level="warning")


if __name__ == "__main__":
    main()
