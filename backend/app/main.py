"""SportTop backend — kirish nuqtasi.

Ishga tushirish:  uvicorn app.main:app --reload
API hujjati:      http://localhost:8000/docs
"""
import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from .config import settings
from .errors import ApiError, api_error_handler
from .routers import auth, games, messages, requests, social, stats, system, users, webauthn
from .seed import init_db
from .services import telegram
from .services.realtime import hub
from .services.scheduler import scheduler_loop

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("sporttop")


@asynccontextmanager
async def lifespan(_: FastAPI):
    if settings.is_prod and settings.secret_key.startswith("DEV-ONLY"):
        raise RuntimeError("Production rejimida SECRET_KEY o'rnatilishi shart!")
    await asyncio.to_thread(init_db)
    hub.attach_loop()
    tasks = []
    if settings.scheduler_enabled:
        tasks.append(asyncio.create_task(scheduler_loop()))
    if telegram.enabled():
        if settings.telegram_mode == "webhook":
            await asyncio.to_thread(telegram.set_webhook)
        else:
            tasks.append(asyncio.create_task(telegram.polling_loop()))
    log.info("SportTop ishga tushdi: %s", settings.public_url)
    yield
    for t in tasks:
        t.cancel()


app = FastAPI(
    title="SportTop API",
    description="Sport jamoasi va o'yinchi topish platformasi uchun REST API. "
                "Avtorizatsiya: `POST /api/auth/login` dan olingan tokenni **Authorize** tugmasiga kiriting.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(GZipMiddleware, minimum_size=1000)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_list, allow_credentials=False,
                   allow_methods=["*"], allow_headers=["*"])
app.add_exception_handler(ApiError, api_error_handler)


@app.exception_handler(RequestValidationError)
async def validation_handler(_: Request, exc: RequestValidationError):
    return JSONResponse({"detail": "Ma'lumotlar noto'g'ri to'ldirilgan", "errors": exc.errors()}, status_code=422)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    resp = await call_next(request)
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    resp.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    return resp


for r in (auth, webauthn, users, games, requests, messages, social, stats, system):
    app.include_router(r.router)


# ---------------------------------------------------------------- frontend
@app.get("/js/config.js", include_in_schema=False)
def frontend_config():
    """Frontend shu fayl orqali backend bilan ishlashni biladi (demo rejim o'chadi)."""
    js = (f'window.SPORTTOP_API = "/api";\nwindow.SPORTTOP_DEMO = {str(settings.demo_mode).lower()};\n'
          f'window.SPORTTOP_TELEGRAM = {str(telegram.enabled()).lower()};\n')
    return Response(js, media_type="application/javascript", headers={"Cache-Control": "no-store"})


if settings.serve_frontend and settings.frontend_dir.exists():
    app.mount("/", StaticFiles(directory=settings.frontend_dir, html=True), name="frontend")
