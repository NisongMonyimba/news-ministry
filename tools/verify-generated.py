"""Check the complete committed public output after running the build."""
import json
import subprocess
from pathlib import Path

root = Path(__file__).resolve().parents[1]


def git(*args):
    return subprocess.run(["git", *args], cwd=root, check=True, capture_output=True, text=True).stdout.splitlines()


records = [json.loads(path.read_text()) for path in sorted((root / "content/publications").glob("*/publication.json"))]
collections = ("teachings", "bible-studies", "audio-sermons", "worship", "resources", "videos", "subscribe", "about")
expected = {"index.html", "gospel.html", "404.html", "sitemap.xml", "content/catalog.json", "content/search-index.json", "publications/.generated.json"}
expected.update(f"{name}/index.html" for name in collections)
expected.update(f"publications/{p['id']}/index.html" for p in records if p["status"] == "published" and p["approved"] is True)
expected.update(f"feeds/{name}.{format}.xml" for name in ("all", "teachings", "studies", "sermons", "worship") for format in ("rss", "atom"))
expected.update(f"social-art/{p['id']}/{format}.png" for p in records if p["status"] == "published" and p["approved"] is True for format in ("landscape", "square", "portrait", "whatsapp", "youtube"))
expected.update(f"social-art/{p['id']}/scripture.png" for p in records if p["status"] == "published" and p["approved"] is True and p.get("scriptureQuote"))
research_manifest = root / "content/research-pages.json"
research_paths = json.loads(research_manifest.read_text()) if research_manifest.exists() else []
if research_paths:
    expected.update({"content/research-pages.json", "content/scripture-index.json", "content/topic-index.json", "content/related-publications.json"})
    expected.update(f"{path}index.html" for path in research_paths)
if (root / "feeds/podcast.xml").exists():
    expected.add("feeds/podcast.xml")
directories = ("publications", *collections, "feeds", "social-art", *(("scripture", "topics", "study-tools") if research_paths else ()))
actual = {path.relative_to(root).as_posix() for directory in directories for path in (root / directory).rglob("*") if path.is_file()}
generated = {p for p in expected if p.startswith(("publications/", "feeds/", "social-art/", *(name + "/" for name in collections), *(("scripture/", "topics/", "study-tools/") if research_paths else ())))}
if actual != generated:
    raise SystemExit(f"Unexpected or missing publication output: {sorted(actual ^ generated)}")
tracked = set(git("ls-files"))
if not expected <= tracked:
    raise SystemExit(f"Generated files not tracked: {sorted(expected - tracked)}")
untracked = [p for p in git("ls-files", "--others", "--exclude-standard", "--", *directories, "content/search-index.json", "content/scripture-index.json", "content/topic-index.json", "content/related-publications.json", "content/research-pages.json")]
if untracked:
    raise SystemExit(f"Unexpected untracked publication files: {untracked}")
if git("diff", "--name-only", "HEAD", "--", *sorted(expected)):
    raise SystemExit("Generated files differ from committed versions")
private = git("ls-files", "--cached", "--ignored", "--exclude-standard")
private += [p for p in tracked if p.startswith((".news-private/", "content/drafts/", "preview/", ".git/"))]
if private:
    raise SystemExit(f"Private files tracked: {sorted(set(private))}")
print(f"Verified {len(expected)} deterministic generated files and no tracked private files.")
