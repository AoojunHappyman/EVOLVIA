import secrets
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from .api import app, dist


@pytest.mark.skipif(not (dist / "index.html").exists(), reason="requires npm run build")
def test_delivery(client):
    page = client.get("/history")
    assert page.status_code == 200 and 'lang="th"' in page.text
    assert page.headers["cache-control"] == "no-store"
    path = next((dist / "assets").glob("index-*.js"))
    asset = client.get("/assets/" + path.name, headers={"accept-encoding": "gzip"})
    assert asset.headers["content-encoding"] == "gzip"
    assert "immutable" in asset.headers["cache-control"]
    assert asset.content == path.read_bytes()
    assert client.get("/api/missing").status_code == 404
    assert client.get("/backend/api.py").status_code == 404
    assert client.post("/api/worlds", headers={"content-length": "50000001"}).status_code == 413


def credentials():
    return {"Authorization": "Bearer " + secrets.token_hex(32)}


@pytest.fixture
def client():
    with TestClient(app) as client:
        yield client


@pytest.fixture
def world():
    config = dict(version=1, controller="rules", decisionHz=10, sharedBrain=False,
                  brainScale=100, brainRate=3, brainStrength=10, population=100,
                  abundance=75, regeneration=8, mutation=5, strength=10, variation=100,
                  shockTick=0, shockLoss=50, temperature=24, seed=48291, width=2400,
                  height=1600, maxPopulation=1000, maxFood=400, cellSize=120,
                  lifespan=120, maturity=12, cooldown=18, transfer=0.38, threshold=0.8,
                  restThreshold=0.28, activityCost=0.00023, nutrition=32)
    point = dict(schema=1, engine="5.5.0", initial=config, tick=0, mission=None,
                 speed=1, edits=[], rng=123, state="[]", population=100,
                 births=0, deaths=0, dots=[])
    return dict(id=str(uuid4()), experimentId=str(uuid4()), runId=str(uuid4()),
                name="โลกทดสอบ", started="2026-01-01T00:00:00Z", ended=None,
                updated="2026-01-01T00:00:01Z", phase="PAUSED", point=point)


url = "/api/worlds"


def test_database(client):
    assert client.get("/api/health").json() == {"status": "ok"}
    assert client.get(url).status_code == 401
    assert client.get(url + "?limit=101", headers=credentials()).status_code == 422


def test_private_versions(client, world):
    mine, other = credentials(), credentials()
    ids = []
    try:
        for second in [1, 2]:
            if second == 2:
                world["experimentName"] = "ก" * 100
            world["updated"] = f"2026-01-01T00:00:0{second}Z"
            res = client.post(url, headers=mine, json=world)
            assert res.status_code == 201
            path = url + "/" + res.json()["backup_id"]
            ids.append(path)
            assert client.get(path, headers=mine).json() == world
            assert client.post(url, headers=mine, json=world).status_code == 409
            assert client.get(path, headers=other).status_code == 404
            assert client.delete(path, headers=other).status_code == 404
        assert client.get(url, headers=other).json() == []
        rows = client.get(url + "?limit=1&offset=1", headers=mine).json()
        assert len(rows) == 1 and "payload" not in rows[0]
        assert url + "/" + rows[0]["backup_id"] == ids[0]
    finally:
        for path in ids:
            assert client.delete(path, headers=mine).status_code == 204
            assert client.get(path, headers=mine).status_code == 404


@pytest.mark.parametrize("change", [
    {"schema": 2}, {"engine": "old"}, {"population": -1},
    {"initial": {}}, {"edits": [{"type": "ASSIST", "tick": 1, "power": "cool"}]},
])
def test_invalid(client, world, change):
    world["point"].update(change)
    assert client.post(url, headers=credentials(), json=world).status_code == 422
