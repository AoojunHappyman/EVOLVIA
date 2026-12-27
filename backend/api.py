import hashlib
import os
import re
from contextlib import asynccontextmanager
from pathlib import Path
from uuid import UUID

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Response
from starlette.datastructures import Headers, MutableHeaders
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse, FileResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.gzip import GZipMiddleware
from psycopg import OperationalError
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from psycopg_pool import ConnectionPool, PoolTimeout

from .models import World


@asynccontextmanager
async def lifespan(app):
    with ConnectionPool(os.environ["DATABASE_URL"], min_size=1, max_size=5,
                        timeout=5, kwargs={"row_factory": dict_row}) as pool:
        with pool.connection() as db:
            db.execute("SELECT pg_advisory_xact_lock(655001)")
            db.execute(Path(__file__).with_name("001_worlds.sql").read_text())
        app.state.pool = pool
        yield


app = FastAPI(title="EVOLVIA", version="8.0", lifespan=lifespan, docs_url="/api/docs",
              openapi_url="/api/openapi.json", redoc_url=None)
app.add_middleware(GZipMiddleware, minimum_size=1024, compresslevel=5)

dist = Path(__file__).resolve().parents[1] / "dist"
if (dist / "index.html").is_file() and (dist / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=dist / "assets"))

    @app.get("/icon.svg", include_in_schema=False)
    def icon():
        return FileResponse(dist / "icon.svg")

    def frontend():
        return FileResponse(dist / "index.html")

    for route in ("", "worlds", "analytics", "organisms", "experiments", "history", "guide", "settings"):
        app.add_api_route("/" + route, frontend, methods=["GET"], include_in_schema=False)


class Delivery:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        if scope["method"] == "POST":
            length = Headers(scope=scope).get("content-length", "")
            if not length.isdecimal() or len(length) > 9 or int(length) > 50_000_000:
                return await Response(status_code=413)(scope, receive, send)

        async def with_cache(message):
            if message["type"] == "http.response.start":
                hashed = scope["path"].startswith("/assets/") and message["status"] == 200
                MutableHeaders(scope=message)["Cache-Control"] = (
                    "public, max-age=31536000, immutable" if hashed else "no-store"
                )
            await send(message)

        await self.app(scope, receive, with_cache)


app.add_middleware(Delivery)


@app.exception_handler(RequestValidationError)
async def invalid(request, exc):
    return JSONResponse({"detail": "Invalid world or parameters"}, status_code=422)


@app.exception_handler(OperationalError)
@app.exception_handler(PoolTimeout)
async def unavailable(request, exc):
    return JSONResponse({"detail": "Database unavailable"}, status_code=503)


def vault(authorization: str = Header("")):
    if not re.fullmatch(r"Bearer [a-f0-9]{64}", authorization):
        raise HTTPException(401, "Vault key required")
    return hashlib.sha256(authorization[7:].encode()).digest()


@app.get("/api/health")
def health():
    with app.state.pool.connection() as db:
        db.execute("SELECT 1 FROM evolvia_worlds LIMIT 1")
    return {"status": "ok"}


@app.post("/api/worlds", status_code=201)
def save(world: World, owner=Depends(vault)):
    payload = world.model_dump(mode="json", by_alias=True)
    if world.experimentName is None:
        del payload["experimentName"]
    if world.favorite is None:
        del payload["favorite"]
    with app.state.pool.connection() as db:
        result = db.execute("""
            INSERT INTO evolvia_worlds
            (owner_hash,world_id,experiment_id,run_id,updated,name,tick,population,payload)
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)
            ON CONFLICT (owner_hash,world_id,updated) DO NOTHING RETURNING backup_id
        """, (owner, world.id, world.experimentId, world.runId, world.updated,
              world.name, world.point.tick, world.point.population, Jsonb(payload))).fetchone()
        if not result:
            raise HTTPException(409, "Version already stored")
        return result


@app.get("/api/worlds")
def worlds(offset: int = Query(0, ge=0), limit: int = Query(20, ge=1, le=100), owner=Depends(vault)):
    with app.state.pool.connection() as db:
        return db.execute("""
            SELECT backup_id,world_id,experiment_id,run_id,name,tick,population,saved_at
            FROM evolvia_worlds WHERE owner_hash=%s
            ORDER BY saved_at DESC, backup_id DESC LIMIT %s OFFSET %s
        """, (owner, limit, offset)).fetchall()


@app.get("/api/worlds/{backup_id}")
def load(backup_id: UUID, owner=Depends(vault)):
    with app.state.pool.connection() as db:
        row = db.execute("SELECT payload FROM evolvia_worlds WHERE owner_hash=%s AND backup_id=%s",
                         (owner, backup_id)).fetchone()
        if not row:
            raise HTTPException(404)
        return row["payload"]


@app.delete("/api/worlds/{backup_id}", status_code=204)
def remove(backup_id: UUID, owner=Depends(vault)):
    with app.state.pool.connection() as db:
        if not db.execute("DELETE FROM evolvia_worlds WHERE owner_hash=%s AND backup_id=%s",
                          (owner, backup_id)).rowcount:
            raise HTTPException(404)
    return Response(status_code=204)
