import hashlib
import importlib.util
import json
import shutil
import struct
import subprocess
import tempfile
import unittest
import wave
import zlib
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import parse_qs, urlparse
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://nisongmonyimba.github.io/news-ministry/"
PUBLICATIONS = [json.loads(path.read_text()) for path in sorted((ROOT/"content/publications").glob("*/publication.json"))]


class Head(HTMLParser):
    def __init__(self):
        super().__init__()
        self.scripts = []
        self.in_json = False
        self.links = []
        self.meta = {}

    def handle_starttag(self, tag, attrs):
        d = dict(attrs)
        if tag == "script" and d.get("type") == "application/ld+json":
            self.in_json = True
        if tag == "a":
            self.links.append(d.get("href"))
        if tag == "meta":
            self.meta[d.get("property") or d.get("name")] = d.get("content")

    def handle_data(self, data):
        if self.in_json:
            self.scripts.append(json.loads(data))

    def handle_endtag(self, tag):
        if tag == "script":
            self.in_json = False


def head(path):
    parser = Head()
    parser.feed(path.read_text())
    return parser


def cli(*args):
    return subprocess.run(["node", "tools/publish.mjs", *args], cwd=ROOT, text=True, capture_output=True)


class DistributionTests(unittest.TestCase):
    def test_seo_and_feed_audits(self):
        for command in ("seo", "feeds", "social", "links", "distribution-readiness"):
            with self.subTest(command=command):
                result = cli(command)
                self.assertEqual(result.returncode, 0, result.stderr)

    def test_publication_schema_is_grounded(self):
        for p in PUBLICATIONS:
            with self.subTest(id=p["id"]):
                graph = head(ROOT/p["url"]/"index.html").scripts[0]["@graph"]
                types = {entry["@type"] for entry in graph}
                self.assertIn("MusicComposition" if p["kind"] == "song" else "Article", types)
                self.assertIn("BreadcrumbList", types)
                self.assertEqual("AudioObject" in types, bool(p.get("audio")))
                self.assertEqual("VideoObject" in types, bool(p.get("youtube")))
                self.assertEqual(graph[1].get("datePublished"), p.get("publishedAt"))
                self.assertNotIn("author", graph[1])

    def test_feeds_use_stable_urls_and_undated_policy(self):
        for name in ("all", "teachings", "studies", "sermons", "worship"):
            rss = ET.parse(ROOT/"feeds"/f"{name}.rss.xml")
            atom = ET.parse(ROOT/"feeds"/f"{name}.atom.xml")
            rss_entries = rss.findall("./channel/item")
            atom_entries = atom.findall("{*}entry")
            atom_ids = {entry.findtext("{*}id") for entry in atom_entries}
            for item in rss_entries:
                self.assertEqual(item.findtext("guid"), item.findtext("link"))
                self.assertTrue(item.findtext("link").startswith(BASE+"publications/"))
                record = next(p for p in PUBLICATIONS if BASE+p["url"] == item.findtext("guid"))
                self.assertEqual(item.find("pubDate") is not None, bool(record.get("publishedAtInstant")))
                self.assertEqual(item.findtext("guid") in atom_ids, bool(record.get("publishedAtInstant")))

    def test_share_urls_target_permanent_edition(self):
        for p in PUBLICATIONS:
            links = head(ROOT/p["url"]/"index.html").links
            canonical = BASE+p["url"]
            services = ("api.whatsapp.com", "www.facebook.com", "t.me", "twitter.com", "www.linkedin.com")
            for service in services:
                link = next(url for url in links if service in url)
                params = parse_qs(urlparse(link).query)
                self.assertIn(canonical, " ".join(value for values in params.values() for value in values))
            email = next(url for url in links if url.startswith("mailto:"))
            self.assertIn(canonical, parse_qs(urlparse(email).query)["body"][0])

    def test_artwork_dimensions_and_open_graph(self):
        for p in PUBLICATIONS:
            page = head(ROOT/p["url"]/"index.html")
            self.assertEqual(page.meta["og:image"], BASE+f"social-art/{p['id']}/landscape.png")
            self.assertEqual(page.meta["og:image:width"], "1200")
            self.assertEqual(page.meta["og:image:height"], "630")

    @unittest.skipUnless(importlib.util.find_spec("PIL"), "Pillow is needed to render optional artwork")
    def test_disposable_social_art_generator_is_deterministic(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = Path(tmp)
            (site/"tools").mkdir()
            (site/"assets").mkdir()
            source = site/"content/publications/message-003"
            source.mkdir(parents=True)
            shutil.copy2(ROOT/"tools/social-art.py", site/"tools/social-art.py")
            shutil.copy2(ROOT/"assets/ministry-logo.webp", site/"assets/ministry-logo.webp")
            source.joinpath("publication.json").write_text(json.dumps({"id":"message-003", "number":"MESSAGE 003", "title":"Fixture artwork", "status":"published", "approved":True}))
            command = ["python3", "tools/social-art.py"]
            first = subprocess.run(command, cwd=site, capture_output=True, text=True)
            self.assertEqual(first.returncode, 0, first.stderr)
            paths = sorted((site/"social-art/message-003").glob("*.png"))
            self.assertEqual(len(paths), 5)
            digests = [hashlib.sha256(path.read_bytes()).hexdigest() for path in paths]
            second = subprocess.run(command, cwd=site, capture_output=True, text=True)
            self.assertEqual(second.returncode, 0, second.stderr)
            self.assertEqual(digests, [hashlib.sha256(path.read_bytes()).hexdigest() for path in paths])

    def test_distribution_packages_are_private_drafts(self):
        result = cli("package")
        self.assertEqual(result.returncode, 0, result.stderr)
        for p in PUBLICATIONS:
            folder = ROOT/".news-private/distribution"/p["id"]
            manifest = json.loads((folder/"manifest.json").read_text())
            self.assertEqual(manifest["permanentUrl"], BASE+p["url"])
            self.assertEqual(manifest["approvedSummary"], p["summary"])
            self.assertIn("Editorial drafts", (folder/"captions.md").read_text())
            ignored = subprocess.run(["git", "check-ignore", str(folder/"manifest.json")], cwd=ROOT)
            self.assertEqual(ignored.returncode, 0)

    def test_podcast_is_blocked_without_complete_episodes(self):
        result = cli("podcast")
        if any(p.get("podcastEpisode") for p in PUBLICATIONS):
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertTrue((ROOT/"feeds/podcast.xml").exists())
        else:
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("short excerpts", result.stderr)
            self.assertFalse((ROOT/"feeds/podcast.xml").exists())

    @unittest.skipUnless(shutil.which("ffprobe") and shutil.which("ffmpeg"), "ffmpeg and ffprobe are needed to verify test media")
    def test_disposable_complete_podcast_episode(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = Path(tmp)
            (site/"tools").mkdir()
            (site/"assets").mkdir()
            (site/"content").mkdir()
            (site/"feeds").mkdir()
            for name in ("publications.mjs", "distribution.mjs"):
                shutil.copy2(ROOT/"tools"/name, site/"tools"/name)
            (site/"package.json").write_text('{"type":"module"}')
            # A disposable blank PNG verifies actual dimensions without adding artwork to the site.
            width = height = 1400
            pixels = (b"\x00" + b"\x00\x00\x00"*width)*height
            chunk = lambda tag, data: struct.pack(">I", len(data))+tag+data+struct.pack(">I", zlib.crc32(tag+data)&0xffffffff)
            image = b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))+chunk(b"IDAT", zlib.compress(pixels))+chunk(b"IEND", b"")
            (site/"assets/art.png").write_bytes(image)
            with wave.open(str(site/"assets/episode.wav"), "wb") as audio:
                audio.setnchannels(1); audio.setsampwidth(2); audio.setframerate(8000); audio.writeframes(b"\x00\x00"*8000)
            subprocess.run(["ffmpeg", "-v", "error", "-i", str(site/"assets/episode.wav"), "-codec:a", "libmp3lame", str(site/"assets/episode.mp3")], check=True)
            (site/"content/podcast.json").write_text(json.dumps({"title":"Fixture podcast", "description":"Approved fixture only", "language":"en", "category":"Religion & Spirituality", "approved":True, "artwork":{"path":"assets/art.png","width":1400,"height":1400,"approved":True}, "explicit":False}))
            episode = {"id":"message-003", "url":"publications/message-003/", "title":"Fixture episode", "episodeDescription":"Fixture description", "podcastEpisode":True, "completeSermon":True, "publishedAt":"2025-01-02", "publishedAtInstant":"2025-01-02T12:00:00Z", "explicit":False, "audio":["assets/episode.mp3"], "audioDuration":"00:00:01"}
            script = "import {generatePodcast,podcastIssues} from './tools/distribution.mjs'; const p=JSON.parse(process.argv[1]); const issues=podcastIssues([p]).issues; if(issues.length || !generatePodcast([p])) {console.error(issues);process.exit(1)}"
            result = subprocess.run(["node", "--input-type=module", "-e", script, json.dumps(episode)], cwd=site, capture_output=True, text=True)
            self.assertEqual(result.returncode, 0, result.stderr)
            item = ET.parse(site/"feeds/podcast.xml").find("./channel/item")
            self.assertEqual(item.find("guid").text, BASE+episode["url"])
            enclosure = item.find("enclosure")
            self.assertEqual(enclosure.attrib["length"], str((site/"assets/episode.mp3").stat().st_size))
            self.assertEqual(enclosure.attrib["type"], "audio/mpeg")
            episode["audioDuration"] = "00:00:20"
            result = subprocess.run(["node", "--input-type=module", "-e", script, json.dumps(episode)], cwd=site, capture_output=True, text=True)
            self.assertNotEqual(result.returncode, 0)

    def test_analytics_and_verification_are_disabled(self):
        config = json.loads((ROOT/"content/analytics.json").read_text())
        self.assertFalse(config["enabled"])
        for page in (ROOT/"index.html", ROOT/"resources/index.html", ROOT/"publications/message-001/index.html"):
            self.assertNotIn('src="analytics.js"', page.read_text())
            self.assertNotIn('data-endpoint=', page.read_text())
        self.assertFalse(head(ROOT/"index.html").meta.get("google-site-verification"))

    def test_multiple_media_filters_use_any_match(self):
        script = """import {matches} from './library-filter.mjs';
const a={title:'A',number:'MESSAGE 003',summary:'S',kind:'sermon',scriptures:[],topics:[],categories:[],text:'',books:[],audio:true,pdf:false,video:false};
if(!matches(a,{media:['Audio','PDF']}) || matches(a,{media:['PDF','Video']}) || matches(a,{media:['Audio','PDF'],type:'song'})) process.exit(1);
"""
        result = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_public_artifacts_are_deterministic(self):
        paths = sorted((ROOT/"feeds").glob("*.xml")) + sorted((ROOT/"social-art").glob("*/*.png"))
        before = {str(path): hashlib.sha256(path.read_bytes()).hexdigest() for path in paths}
        result = subprocess.run(["node", "tools/build.mjs"], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(before, {str(path): hashlib.sha256(path.read_bytes()).hexdigest() for path in paths})

    def test_private_records_never_enter_distribution(self):
        public = " ".join((ROOT/"feeds"/name).read_text() for name in ("all.rss.xml", "all.atom.xml"))
        public += (ROOT/"content/search-index.json").read_text()
        self.assertNotIn(".news-private", public)
        self.assertNotIn("content/drafts", public)
        self.assertNotIn("preview/", public)


if __name__ == "__main__":
    unittest.main()
