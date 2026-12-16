"""HTTP API.

POST /transcribe   audio in, text out (one utterance, up to 30 s)
GET  /health       which engine and models are set up

Audio and text are never logged or stored; the log has only timings.
"""

from __future__ import annotations

import asyncio
import hmac
import logging
import time

from fastapi import FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse, Response

from . import __version__, audio
from .config import LANGS, Settings
from .engines import Engine, make_engine
from .hints import parse_hints

log = logging.getLogger("lekka_asr")


def _error(status: int, message: str) -> JSONResponse:
    return JSONResponse({"error": message}, status_code=status)


def create_app(settings: Settings | None = None, engine: Engine | None = None) -> FastAPI:
    settings = settings or Settings.from_env()
    engine = engine or make_engine(settings)
    app = FastAPI(title="Lekka speech recognition", version=__version__, docs_url=None, redoc_url=None)
    app.state.settings = settings
    app.state.engine = engine
    busy = asyncio.Semaphore(settings.workers)

    @app.middleware("http")
    async def cors(request: Request, call_next):
        origin = request.headers.get("origin")
        allowed = origin is not None and ("*" in settings.origins or origin in settings.origins)
        if request.method == "OPTIONS" and request.headers.get("access-control-request-method"):
            if not allowed:
                return Response(status_code=403)
            response = Response(status_code=204)
            response.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
            response.headers["Access-Control-Allow-Headers"] = "Authorization, Content-Type"
            response.headers["Access-Control-Max-Age"] = "600"
            # Chrome asks before a public site (the live app) calls a computer on the shop's network
            if request.headers.get("access-control-request-private-network") == "true":
                response.headers["Access-Control-Allow-Private-Network"] = "true"
        else:
            response = await call_next(request)
        if allowed:
            response.headers["Access-Control-Allow-Origin"] = origin
            response.headers["Vary"] = "Origin"
        return response

    def authorised(request: Request) -> bool:
        if not settings.token:
            return True
        got = request.headers.get("authorization", "")
        return hmac.compare_digest(got.encode(), f"Bearer {settings.token}".encode())

    @app.get("/health")
    async def health():
        return {"ok": True, "version": __version__, **engine.info()}

    @app.post("/transcribe")
    async def transcribe(request: Request):
        if not authorised(request):
            return _error(401, "missing or wrong token")
        length = request.headers.get("content-length")
        if length and length.isdigit() and int(length) > settings.max_bytes:
            return _error(413, "audio too large")

        ctype = request.headers.get("content-type", "")
        params = dict(request.query_params)
        if ctype.startswith("multipart/form-data"):
            form = await request.form()
            upload = form.get("audio")
            if upload is None or isinstance(upload, str):
                return _error(400, "send the recording in a form field named 'audio'")
            data = await upload.read()
            for k in ("lang", "hints"):
                v = form.get(k)
                if isinstance(v, str):
                    params[k] = v
        else:
            data = await request.body()  # raw audio body, options in the query string
        if len(data) > settings.max_bytes:
            return _error(413, "audio too large")

        lang = (params.get("lang") or "kn").lower()
        if lang not in LANGS and lang != "auto":
            return _error(400, f"lang must be one of {', '.join(LANGS)} or auto")
        hints = parse_hints(params.get("hints"))

        try:
            wav = audio.decode(data)
        except audio.AudioError as e:
            return _error(400, str(e))
        if audio.duration(wav) > settings.max_seconds:
            return _error(413, f"recording longer than {int(settings.max_seconds)} s; send one sentence at a time")
        wav = audio.clean(wav)

        t = time.perf_counter()
        async with busy:
            result = await run_in_threadpool(engine.transcribe, wav, lang, hints)
        ms = (time.perf_counter() - t) * 1000
        log.info("lang=%s audio=%.1fs speech=%.1fs took=%.0fms", lang, result.duration, result.speech, ms)
        return {**result.to_json(), "ms": round(ms)}

    return app
