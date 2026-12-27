"""Package only deployable files. Run after npm run verify."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

root = Path(__file__).resolve().parents[1]
dist = root / "dist"
if not (dist / "index.html").exists() or not list((dist / "assets").glob("index-*.js")):
    raise SystemExit("Missing frontend build")

target = root / "release" / "evolvia.zip"
target.parent.mkdir(exist_ok=True)
files = [dist / "index.html", dist / "icon.svg", root / "docs" / "deployment.md"]
files.extend(p for p in (dist / "assets").iterdir() if p.suffix in {".js", ".css", ".woff2"})
files.extend(root / "backend" / name for name in (
    "__init__.py", "api.py", "models.py", "local.py", "001_worlds.sql", "runtime.txt"
))
with ZipFile(target, "w", compression=ZIP_DEFLATED) as archive:
    for file in sorted(files):
        archive.write(file, file.relative_to(root).as_posix())
with ZipFile(target) as archive:
    if archive.testzip():
        raise SystemExit("Corrupt release")
digest = sha256(target.read_bytes()).hexdigest()
target.with_suffix(".zip.sha256").write_text(f"{digest}  {target.name}\n", encoding="ascii")
print(target, target.stat().st_size, digest)
