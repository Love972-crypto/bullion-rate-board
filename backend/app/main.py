import asyncio

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.bootstrap import seed_defaults
from app.config import get_settings
from app.database import Base, SessionLocal, engine
from app.routers import audit, auth, display, integrations, rate_locks, rates, settings
from app.services.fyers_feed import fyers_feed_loop
from app.services.mock_feed import mock_feed_loop

app = FastAPI(title="Bullion Rate Board", version="1.0.0")
settings_obj = get_settings()

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings_obj.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(rates.router)
app.include_router(display.router)
app.include_router(settings.router)
app.include_router(rate_locks.router)
app.include_router(integrations.router)
app.include_router(audit.router)


@app.on_event("startup")
async def startup() -> None:
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_defaults(db)
    finally:
        db.close()
    asyncio.create_task(mock_feed_loop())
    asyncio.create_task(fyers_feed_loop())


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
