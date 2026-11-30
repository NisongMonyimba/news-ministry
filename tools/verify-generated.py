"""Check the complete committed public output after running the build."""
import json
import subprocess
from pathlib import Path

root = Path(__file__).resolve().parents[1]


def git(*args):
    return subprocess.run(["git", *args], cwd=root, check=True, capture_output=True, text=True).stdout.splitlines()


records = [json.loads(path.read_text()) for path in sorted((root / "content/publications").glob("*/publication.json"))]
expected = {"index.html", "sitemap.xml", "content/catalog.json", "publications/.generated.json"}
expected.update(f"publications/{p['id']}/index.html" for p in records if p["status"] == "published" and p["approved"] is True)
actual = {path.relative_to(root).as_posix() for path in (root / "publications").rglob("index.html") if path.is_file()}
if (root / "publications/.generated.json").is_file():
    actual.add("publications/.generated.json")
generated = {p for p in expected if p.startswith("publications/")}
if actual != generated:
    raise SystemExit(f"Unexpected or missing publication output: {sorted(actual ^ generated)}")
tracked = set(git("ls-files"))
if not expected <= tracked:
    raise SystemExit(f"Generated files not tracked: {sorted(expected - tracked)}")
untracked = [p for p in git("ls-files", "--others", "--exclude-standard", "--", "publications")]
if untracked:
    raise SystemExit(f"Unexpected untracked publication files: {untracked}")
if git("diff", "--name-only", "HEAD", "--", *sorted(expected)):
    raise SystemExit("Generated files differ from committed versions")
private = git("ls-files", "--cached", "--ignored", "--exclude-standard")
private += [p for p in tracked if p.startswith((".news-private/", "content/drafts/", "preview/", ".git/"))]
if private:
    raise SystemExit(f"Private files tracked: {sorted(set(private))}")
print(f"Verified {len(expected)} deterministic generated files and no tracked private files.")
