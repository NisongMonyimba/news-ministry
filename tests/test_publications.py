import hashlib
import json
import shutil
import subprocess
import tempfile
import os
import socket
import time
import urllib.error
import urllib.request
import unittest
from html.parser import HTMLParser
from pathlib import Path
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://nisongmonyimba.github.io/news-ministry/"


class Resources(HTMLParser):
    def __init__(self):
        super().__init__()
        self.refs = []
        self.ids = set()
        self.headings = 0

    def handle_starttag(self, tag, attrs):
        data = dict(attrs)
        if data.get("id"):
            self.ids.add(data["id"])
        if tag == "h1":
            self.headings += 1
        for attr in ("href", "src"):
            if data.get(attr):
                self.refs.append(data[attr])


class PublicationTests(unittest.TestCase):
    def test_generated_file_audit_detects_drift_and_private_tracking(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = Path(tmp)
            (site / "tools").mkdir()
            shutil.copy2(ROOT / "tools/verify-generated.py", site / "tools/verify-generated.py")
            source = site / "content/publications/message-003"
            source.mkdir(parents=True)
            (source / "publication.json").write_text(json.dumps({"id": "message-003", "status": "published", "approved": True}))
            for name in ("index.html", "gospel.html", "404.html", "sitemap.xml", "content/catalog.json", "content/search-index.json", "publications/.generated.json", "publications/message-003/index.html", *(f"{name}/index.html" for name in ("teachings", "bible-studies", "audio-sermons", "worship", "resources", "videos", "subscribe", "about")), *(f"feeds/{group}.{format}.xml" for group in ("all", "teachings", "studies", "sermons", "worship") for format in ("rss", "atom")), *(f"social-art/message-003/{format}.png" for format in ("landscape", "square", "portrait", "whatsapp", "youtube"))):
                path = site / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text("fixture")
            (site / ".gitignore").write_text(".news-private/\n")
            for command in (["git", "init", "-q"], ["git", "config", "user.email", "test@example.invalid"], ["git", "config", "user.name", "Test"], ["git", "add", "."], ["git", "commit", "-qm", "fixture"]):
                subprocess.run(command, cwd=site, check=True)
            def audit():
                return subprocess.run(["python3", "tools/verify-generated.py"], cwd=site, capture_output=True, text=True)
            self.assertEqual(audit().returncode, 0)
            page = site / "publications/message-003/index.html"
            page.write_text("changed")
            self.assertIn("differ", audit().stderr)
            page.write_text("fixture")
            page.unlink()
            self.assertIn("missing", audit().stderr)
            page.write_text("fixture")
            extra = site / "publications/message-004/index.html"
            extra.parent.mkdir()
            extra.write_text("extra")
            self.assertIn("Unexpected", audit().stderr)
            extra.unlink()
            extra_collection = site / "resources/rogue.txt"
            extra_collection.write_text("unexpected")
            self.assertIn("Unexpected", audit().stderr)
            extra_collection.unlink()
            (site / ".news-private").mkdir()
            secret = site / ".news-private/secret.txt"
            secret.write_text("private")
            subprocess.run(["git", "add", "-f", ".news-private/secret.txt"], cwd=site, check=True)
            self.assertIn("Private files tracked", audit().stderr)

    def test_generated_pages_and_local_resources(self):
        records = [json.loads(p.read_text()) for p in (ROOT / "content/publications").glob("*/publication.json")]
        self.assertGreaterEqual(len(records), 3)
        for record in records:
            with self.subTest(record=record["id"]):
                page = ROOT / record["url"] / "index.html"
                html = page.read_text()
                parsed = Resources()
                parsed.feed(html)
                self.assertEqual(parsed.headings, 1)
                self.assertIn(BASE + record["url"], html)
                for href in parsed.refs:
                    if href.startswith(("https://", "http://", "mailto:")):
                        continue
                    if href.startswith("#"):
                        self.assertIn(href[1:], parsed.ids)
                        continue
                    target, _, fragment = href.partition("#")
                    target_path = (page.parent / target).resolve()
                    self.assertTrue(target_path.is_relative_to(ROOT), href)
                    if target.endswith("/"):
                        target_path /= "index.html"
                    self.assertTrue(target_path.is_file(), href)
                    if fragment and target_path.suffix == ".html":
                        other = Resources()
                        other.feed(target_path.read_text())
                        self.assertIn(fragment, other.ids)
                for optional, marker in [
                    ("transcription", 'id="transcription"'),
                    ("writtenMessage", 'id="written-message"'),
                    ("essay", 'id="bible-study"'),
                    ("lyrics", 'id="worship-lyrics"'),
                    ("pdf", 'Download PDF publication'),
                    ("infographic", 'Download infographic'),
                    ("youtube", 'id="video"'),
                ]:
                    self.assertEqual(optional in record, marker in html)
                self.assertNotIn("—", html)

    def test_legacy_pages_and_sitemap(self):
        self.assertTrue((ROOT / "gospel.html").is_file())
        home = (ROOT / "index.html").read_text()
        for anchor in ('id="message"', 'id="worship"', 'id="upcoming"'):
            self.assertIn(anchor, home)
        catalog = json.loads((ROOT / "content/catalog.json").read_text())
        self.assertEqual(json.loads((ROOT / "publications/.generated.json").read_text()), [p["id"] for p in catalog])
        urls = {x.text for x in ElementTree.parse(ROOT / "sitemap.xml").findall(".//{*}loc")}
        collections = {BASE + name + "/" for name in ("teachings", "bible-studies", "audio-sermons", "worship", "resources", "videos", "subscribe", "about")}
        research = json.loads((ROOT / "content/research-pages.json").read_text())
        self.assertEqual(urls, {BASE} | collections | {BASE + p["url"] for p in catalog} | {BASE + path for path in research})

    def test_private_staging_is_not_tracked(self):
        tracked = subprocess.run(
            ["git", "ls-files", ".news-private", "content/drafts", "preview"],
            cwd=ROOT, capture_output=True, text=True, check=True,
        )
        self.assertEqual(tracked.stdout.strip(), "")
        for path in (".news-private/example.json", "content/drafts/example.html", "preview/example.html"):
            result = subprocess.run(["git", "check-ignore", path], cwd=ROOT, capture_output=True)
            self.assertEqual(result.returncode, 0, path)

    def test_deterministic_build(self):
        tracked = [ROOT / "index.html", ROOT / "sitemap.xml", ROOT / "content/catalog.json", *sorted((ROOT / "publications").glob("*/index.html"))]
        before = [hashlib.sha256(p.read_bytes()).hexdigest() for p in tracked]
        result = subprocess.run(["node", "tools/build.mjs"], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(before, [hashlib.sha256(p.read_bytes()).hexdigest() for p in tracked])

    def test_disposable_draft_and_validation_failures(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = Path(tmp)
            (site / "tools").mkdir()
            for name in ("build.mjs", "publications.mjs", "publish.mjs", "preview-server.mjs", "distribution.mjs", "scripture.mjs", "research.mjs"):
                shutil.copy2(ROOT / "tools" / name, site / "tools" / name)
            shutil.copy2(ROOT / "scripture-core.mjs", site / "scripture-core.mjs")
            (site / "content").mkdir()
            shutil.copy2(ROOT / "content/analytics.json", site / "content/analytics.json")
            shutil.copy2(ROOT / "content/feed-config.json", site / "content/feed-config.json")
            shutil.copy2(ROOT / "content/biblical-books.json", site / "content/biblical-books.json")
            shutil.copy2(ROOT / "content/topics.json", site / "content/topics.json")
            shutil.copy2(ROOT / "content/translations.json", site / "content/translations.json")
            (site / "package.json").write_text('{"type":"module"}')
            (site / "index.html").write_text('<span class="discover-note">0 PUBLISHED RESOURCES</span><!-- catalog:start --><!-- catalog:end --><!-- announcement:start --><!-- announcement:end -->')
            announcements = site / "content/announcements"
            announcements.mkdir(parents=True)
            shutil.copy2(ROOT / "content/announcements/upcoming-teaching.json", announcements / "upcoming-teaching.json")
            directory = site / "content/publications/message-003"
            directory.mkdir(parents=True)
            (directory / "written.html").write_text("<p>Fixture text.</p>")
            published = {
                "id": "message-003", "number": "MESSAGE 003", "kind": "sermon",
                "title": "Fixture", "summary": "Fixture summary", "status": "published",
                "approved": True, "url": "publications/message-003/",
                "writtenMessage": "content/publications/message-003/written.html",
            }
            metadata = directory / "publication.json"
            metadata.write_text(json.dumps(published))
            private = site / ".news-private"
            private.mkdir()
            draft = dict(published, id="message-004", number="MESSAGE 004", url="publications/message-004/", status="draft", approved=False, writtenMessage=None)
            (private / "message-004.json").write_text(json.dumps(draft))
            created = subprocess.run(["node", "tools/publish.mjs", "create", "message-005"], cwd=site, capture_output=True, text=True)
            self.assertEqual(created.returncode, 0, created.stderr)
            self.assertTrue((private / "message-005.json").is_file())
            readiness = subprocess.run(["node", "tools/publish.mjs", "readiness", "message-005"], cwd=site, capture_output=True, text=True)
            self.assertNotEqual(readiness.returncode, 0)
            self.assertIn("explicit approval", readiness.stderr)
            def build():
                return subprocess.run(["node", "tools/build.mjs"], cwd=site, capture_output=True, text=True)
            self.assertEqual(build().returncode, 0)
            self.assertFalse((site / "publications/message-004").exists())
            public_index = (site / "content/search-index.json").read_text()
            self.assertIn("message-003", public_index)
            self.assertNotIn("message-004", public_index)
            (private / "secret.html").write_text("<p>Private fixture.</p>")
            (private / "secret.mp3").write_bytes(b"ID3fixture")
            (site / "content/drafts").mkdir()
            (site / "content/drafts/secret.html").write_text("<p>Draft fixture.</p>")
            for change, expected in [
                (dict(published, writtenMessage=".news-private/secret.html"), "private reference"),
                (dict(published, writtenMessage="content/drafts/secret.html"), "private reference"),
                (dict(published, audio=[".news-private/secret.mp3"]), "private reference"),
                (dict(published, summary="See .news-private/secret.html"), "private reference"),
            ]:
                metadata.write_text(json.dumps(change))
                result = build()
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(expected, result.stderr)
            metadata.write_text(json.dumps(published))
            (directory / "written.html").write_text('<a href="../../.news-private/secret.html">Private</a>')
            result = build()
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("private reference", result.stderr)
            (directory / "written.html").write_text('<a href="../../content/drafts/secret.html">Draft</a>')
            result = build()
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("private reference", result.stderr)
            (directory / "written.html").write_text("<p>Fixture text.</p>")
            (directory / "linked.html").symlink_to(private / "secret.html")
            metadata.write_text(json.dumps(dict(published, writtenMessage="content/publications/message-003/linked.html")))
            result = build()
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("resource outside allowed directory", result.stderr)
            metadata.write_text(json.dumps(published))
            draft["audio"] = [".news-private/secret.mp3"]
            (private / "message-004.json").write_text(json.dumps(draft))
            preview = subprocess.run(["node", "tools/build.mjs", "message-004"], cwd=site, capture_output=True, text=True)
            self.assertEqual(preview.returncode, 0, preview.stderr)
            with socket.socket() as sock:
                sock.bind(("127.0.0.1", 0))
                port = sock.getsockname()[1]
            server = subprocess.Popen(["node", "tools/preview-server.mjs", "message-004"], cwd=site, env={**os.environ, "NEWS_PREVIEW_PORT": str(port)}, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
            try:
                for _ in range(30):
                    if server.poll() is not None:
                        self.fail(server.stderr.read().decode())
                    try:
                        urllib.request.urlopen(f"http://127.0.0.1:{port}/news-ministry/preview/message-004/", timeout=0.2)
                        break
                    except urllib.error.URLError:
                        time.sleep(0.05)
                def status(path):
                    try:
                        return urllib.request.urlopen(f"http://127.0.0.1:{port}{path}", timeout=2).status
                    except urllib.error.HTTPError as error:
                        return error.code
                self.assertEqual(status("/news-ministry/.news-private/secret.mp3"), 200)
                hostile = urllib.request.Request(f"http://127.0.0.1:{port}/news-ministry/preview/message-004/", headers={"Host": f"evil.example:{port}"})
                with self.assertRaises(urllib.error.HTTPError) as denied:
                    urllib.request.urlopen(hostile, timeout=2)
                self.assertEqual(denied.exception.code, 400)
                for path in ("/.git/config", "/news-ministry/.git/config", "/news-ministry/.news-private/secret.html", "/news-ministry/content/drafts/secret.html", "/news-ministry/preview/message-005/", "/news-ministry/tools/build.mjs"):
                    self.assertEqual(status(path), 404, path)
            finally:
                server.terminate()
                server.wait(timeout=3)
                server.stderr.close()
            self.assertNotIn("message-004", (site / "sitemap.xml").read_text())
            preview = subprocess.run(["node", "tools/build.mjs", "message-004"], cwd=site, capture_output=True, text=True)
            self.assertEqual(preview.returncode, 0, preview.stderr)
            self.assertIn('name="robots" content="noindex,nofollow"', (site / "preview/message-004/index.html").read_text())
            self.assertFalse((site / "publications/message-004").exists())
            for change, expected in [
                (dict(published, approved=False), "explicit approval"),
                (dict(published, pdf="assets/missing.pdf"), "missing file"),
                (dict(published, pdf="content/publications/message-003/written.html"), "unsupported file type"),
                (dict(published, writtenMessage="../outside.html"), "Unsafe path"),
                (dict(published, primaryScripture="Galatians nope"), "invalid Scripture"),
                (dict(published, recordingClassification="assumed_excerpt"), "invalid recording classification"),
                (dict(published, recordingClassification="unknown", completeSermon=True), "conflicts with recording classification"),
                (dict(published, status="released"), "invalid status"),
                (dict(published, status="draft"), "unpublished record"),
            ]:
                metadata.write_text(json.dumps(change))
                result = build()
                self.assertNotEqual(result.returncode, 0)
                self.assertIn(expected, result.stderr)
            metadata.write_text(json.dumps(published))
            duplicate_dir = site / "content/publications/message-006"
            duplicate_dir.mkdir()
            (duplicate_dir / "publication.json").write_text(json.dumps(dict(published, id="message-006", number="MESSAGE 006")))
            result = build()
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("duplicate ID, URL, or number", result.stderr)
            shutil.rmtree(duplicate_dir)
            announcement_file = announcements / "upcoming-teaching.json"
            announcement = json.loads(announcement_file.read_text())
            announcement_file.write_text(json.dumps(dict(announcement, status="draft")))
            result = build()
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("Invalid approved upcoming teaching announcement", result.stderr)
            announcement_file.write_text(json.dumps(announcement))
            shutil.rmtree(directory)
            result = build()
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertFalse((site / "publications/message-003/index.html").exists())
            self.assertNotIn("message-003", (site / "sitemap.xml").read_text())


if __name__ == "__main__":
    unittest.main()
