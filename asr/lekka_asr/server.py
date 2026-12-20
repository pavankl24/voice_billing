"""HTTP API.

POST   /transcribe    audio in, text out (one utterance, up to 30 s);
                      once the shopkeeper's voice is set up, other voices are ignored
POST   /voice/enroll  one set-up sentence of the shopkeeper's voice
GET    /voice         set-up progress;  DELETE /voice  forget the voice
GET    /health        which engine and models are set up

Audio and text are never logged or stored; the log has only timings.
"""

from __future__ import annotations

import asyncio
import hmac
import logging
import re
import time

from fastapi import FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import JSONResponse, Response

from . import __version__, audio
from .config import LANGS, Settings
from .engines import Engine, make_engine
from .hints import parse_hints
from .speaker import SetupError, VoiceGuard

log = logging.getLogger("lekka_asr")


def _error(status: int, message: str) -> JSONResponse:
    return JSONResponse({"error": message}, status_code=status)


def origin_matcher(origins: tuple[str, ...]):
    """-> is_allowed(origin). Exact entries, "*" for any origin, or "*" inside an entry
    for one run of letters, digits, dots and dashes (never "/" or ":")."""
    if "*" in origins:
        return lambda origin: True
    exact = {o for o in origins if "*" not in o}
    patterns = [re.compile("^" + "[A-Za-z0-9.-]+".join(re.escape(p) for p in o.split("*")) + "$") for o in origins if "*" in o]
    return lambda origin: origin in exact or any(p.match(origin) for p in patterns)


def create_app(settings: Settings | None = None, engine: Engine | None = None, guard: VoiceGuard | None = None) -> FastAPI:
    settings = settings or Settings.from_env()
    engine = engine or make_engine(settings)
    if guard is None and settings.voice_check:
        import importlib.util

        if importlib.util.find_spec("speechbrain") is None:
            log.warning("voice check off: install asr/requirements-voice.txt to ignore customers' voices")
        else:
            guard = VoiceGuard(threshold=settings.voice_threshold)
    app = FastAPI(title="Opeska speech recognition", version=__version__, docs_url=None, redoc_url=None)
    app.state.settings = settings
    app.state.engine = engine
    busy = asyncio.Semaphore(settings.workers)
    origin_allowed = origin_matcher(settings.origins)

    @app.middleware("http")
    async def cors(request: Request, call_next):
        origin = request.headers.get("origin")
        allowed = origin is not None and origin_allowed(origin)
        if request.method == "OPTIONS" and request.headers.get("access-control-request-method"):
            if not allowed:
                return Response(status_code=403)
            response = Response(status_code=204)
            response.headers["Access-Control-Allow-Methods"] = "GET, POST, DELETE, OPTIONS"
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

    async def read_audio(request: Request):
        """-> (wav, params) or an error response. Audio as the body or a form field 'audio'."""
        if not authorised(request):
            return _error(401, "missing or wrong token")
        length = request.headers.get("content-length")
        if length and length.isdigit() and int(length) > settings.max_bytes:
            return _error(413, "audio too large")
        params = dict(request.query_params)
        if request.headers.get("content-type", "").startswith("multipart/form-data"):
            form = await request.form()
            upload = form.get("audio")
            if upload is None or isinstance(upload, str):
                return _error(400, "send the recording in a form field named 'audio'")
            data = await upload.read()
            for k, v in form.items():
                if k != "audio" and isinstance(v, str):
                    params[k] = v
        else:
            data = await request.body()  # raw audio body, options in the query string
        if len(data) > settings.max_bytes:
            return _error(413, "audio too large")
        try:
            wav = audio.decode(data)
        except audio.AudioError as e:
            return _error(400, str(e))
        if audio.duration(wav) > settings.max_seconds:
            return _error(413, f"recording longer than {int(settings.max_seconds)} s; send one sentence at a time")
        return audio.clean(wav), params

    @app.post("/transcribe")
    async def transcribe(request: Request):
        got = await read_audio(request)
        if isinstance(got, Response):
            return got
        wav, params = got
        lang = (params.get("lang") or "kn").lower()
        if lang not in LANGS and lang != "auto":
            return _error(400, f"lang must be one of {', '.join(LANGS)} or auto")
        hints = parse_hints(params.get("hints"))

        t = time.perf_counter()
        speaker = None
        if guard is not None and params.get("voice", "check") != "off":
            try:
                speaker = await run_in_threadpool(guard.check, wav, params.get("name") or "shopkeeper")
            except Exception:  # an unreadable voice profile or model must not stop billing
                log.exception("voice check failed; transcribing without it")
                speaker = None
            if speaker is not None and speaker.verdict == "other":
                # a customer, a helper or the TV: don't even transcribe it
                ms = (time.perf_counter() - t) * 1000
                log.info("ignored another voice (score %.2f) in %.0fms", speaker.score, ms)
                return {"text": "", "ignored": "not the shopkeeper's voice", "speaker": speaker.to_json(), "ms": round(ms)}
        async with busy:
            result = await run_in_threadpool(engine.transcribe, wav, lang, hints)
        ms = (time.perf_counter() - t) * 1000
        log.info("lang=%s audio=%.1fs speech=%.1fs took=%.0fms", lang, result.duration, result.speech, ms)
        out = {**result.to_json(), "ms": round(ms)}
        if speaker is not None:
            out["speaker"] = speaker.to_json()
        return out

    # --- shopkeeper voice set-up ---------------------------------------------------

    def no_guard():
        return _error(404, "voice check is off on this server (LEKKA_ASR_VOICE=off)")

    @app.post("/voice/enroll")
    async def voice_enroll(request: Request):
        """One set-up sentence per call; repeat until `ready` is true."""
        if guard is None:
            return no_guard()
        got = await read_audio(request)
        if isinstance(got, Response):
            return got
        wav, params = got
        try:
            return await run_in_threadpool(guard.enroll, wav, params.get("name") or "shopkeeper")
        except SetupError as e:
            return _error(422, str(e))

    @app.get("/voice")
    async def voice_status(request: Request, name: str = "shopkeeper"):
        if not authorised(request):
            return _error(401, "missing or wrong token")
        return no_guard() if guard is None else guard.status(name)

    @app.delete("/voice")
    async def voice_delete(request: Request, name: str = "shopkeeper"):
        if not authorised(request):
            return _error(401, "missing or wrong token")
        return no_guard() if guard is None else {"deleted": guard.delete(name)}

    return app
