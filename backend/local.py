"""Private development cluster, separate from existing PostgreSQL services."""
import os
from pathlib import Path
import secrets
import subprocess
import sys

root = Path.home() / ".evolvia" / "phase6"
data = root / "pgdata"
password = root / "password"
port = 55436


def pg(*args):
    return subprocess.run(args, check=True)


def main():
    action = sys.argv[1] if len(sys.argv) > 1 else "serve"
    if action == "stop":
        pg("pg_ctl", "-D", data, "stop", "-m", "fast")
        return
    if not os.getenv("DATABASE_URL"):
        root.mkdir(parents=True, exist_ok=True, mode=0o700)
        if not password.exists():
            with password.open("x") as f:
                f.write(secrets.token_hex(32))
            if os.name != "nt":
                password.chmod(0o600)
        if not (data / "PG_VERSION").exists():
            pg("initdb", "-D", data, "-U", "evolvia", "--auth=scram-sha-256",
               "--encoding=UTF8", "--locale=C", "--pwfile", password)
        if subprocess.run(["pg_ctl", "-D", data, "status"], stdout=subprocess.DEVNULL).returncode:
            pg("pg_ctl", "-D", data, "-l", root / "postgres.log", "-o",
               f"-h 127.0.0.1 -p {port}", "-w", "start")
        os.environ["DATABASE_URL"] = (
            f"postgresql://evolvia:{password.read_text().strip()}@127.0.0.1:{port}/postgres"
        )
    if action == "test":
        import pytest
        raise SystemExit(pytest.main(["-q", "backend"]))
    if action == "serve":
        import uvicorn
        uvicorn.run("backend.api:app", host="127.0.0.1", port=int(os.getenv("EVOLVIA_PORT", "8000")))


if __name__ == "__main__":
    main()
