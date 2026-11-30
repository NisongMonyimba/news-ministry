import json
import subprocess
import unittest
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse, unquote


ROOT = Path(__file__).resolve().parents[1]
BASE = "https://nisongmonyimba.github.io/news-ministry/"
COLLECTIONS = ("teachings", "bible-studies", "audio-sermons", "worship", "resources", "about")


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.links = []
        self.ids = set()
        self.canonical = None
        self.nav = []
        self.in_nav = False
        self.cards = []
        self.h1 = 0

    def handle_starttag(self, tag, attrs):
        data = dict(attrs)
        if data.get("id"):
            self.ids.add(data["id"])
        if tag == "nav" and data.get("class") == "news-desktop-nav":
            self.in_nav = True
        if tag == "a":
            self.links.append(data.get("href"))
            if self.in_nav:
                self.nav.append((data.get("href"), data.get("aria-current")))
            if "news-resource-card" in data.get("class", ""):
                self.cards.append(data.get("data-id"))
        if tag == "link" and data.get("rel") == "canonical":
            self.canonical = data.get("href")
        if tag == "h1":
            self.h1 += 1

    def handle_endtag(self, tag):
        if tag == "nav" and self.in_nav:
            self.in_nav = False


def parse(path):
    page = Page()
    page.feed(path.read_text())
    return page


class LibraryTests(unittest.TestCase):
    def test_search_index_uses_only_approved_publications_and_text(self):
        records = json.loads((ROOT / "content/search-index.json").read_text())
        self.assertEqual({p["id"] for p in records}, {"message-001", "message-002", "song-001"})
        for record in records:
            self.assertTrue(record["text"])
            self.assertNotIn(".news-private", json.dumps(record))
            self.assertNotIn("content/drafts", json.dumps(record))
            self.assertNotIn("preview/", json.dumps(record))
            self.assertNotIn("<script", record["text"])
        second = next(p for p in records if p["id"] == "message-002")
        self.assertIn("Galatians", second["books"])
        self.assertIn("Acts", second["books"])
        self.assertIn("The Question Every Christian Must Confront", second["text"])
        self.assertTrue(second["audio"] and second["pdf"])
        self.assertFalse(any(p["video"] for p in records))

    def test_combined_search_and_filters(self):
        script = """import {matches} from './library-filter.mjs';
import {readFileSync} from 'node:fs';
const records=JSON.parse(readFileSync('content/search-index.json','utf8'));
const ids=f=>records.filter(p=>matches(p,f)).map(p=>p.id);
const checks=[
  [ids({q:'MESSAGE 002',type:'publication',book:'Galatians',topic:'the gospel',category:'Bible study',media:'PDF'}),['message-002']],
  [ids({q:'Bereans',media:'Audio'}),['message-002']],
  [ids({q:'The Word Is Alive',type:'song'}),['song-001']],
  [ids({type:'song',media:'Audio'}),[]],
  [ids({book:'Romans'}),[]]
];
if(checks.some(([actual,expected])=>JSON.stringify(actual)!==JSON.stringify(expected))) {console.error(checks);process.exit(1)}
"""
        result = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_collections_navigation_and_internal_links(self):
        pages = [ROOT / "index.html", ROOT / "gospel.html", *(ROOT / name / "index.html" for name in COLLECTIONS), *(ROOT / "publications").glob("*/index.html")]
        expected_nav = ["index.html", "teachings/index.html", "bible-studies/index.html", "audio-sermons/index.html", "worship/index.html", "resources/index.html", "about/index.html"]
        records = json.loads((ROOT / "content/search-index.json").read_text())
        expected_cards = {
            "teachings": {"message-001", "message-002"},
            "bible-studies": {"message-002"},
            "audio-sermons": {"message-001", "message-002"},
            "worship": {"song-001"},
            "resources": {p["id"] for p in records},
            "about": {p["id"] for p in records},
        }
        for page in pages:
            with self.subTest(page=page.relative_to(ROOT)):
                parsed = parse(page)
                self.assertEqual(parsed.h1, 1)
                self.assertEqual(len(parsed.nav), len(expected_nav))
                self.assertEqual([((page.parent / href).resolve() / "index.html" if href.endswith("/") else (page.parent / href).resolve()).relative_to(ROOT).as_posix() for href, _ in parsed.nav], expected_nav)
                self.assertEqual(sum(current == "page" for _, current in parsed.nav), 1)
                self.assertEqual(parsed.canonical, BASE + (page.parent.relative_to(ROOT).as_posix() + "/" if page.name == "index.html" and page.parent != ROOT else page.name if page.name != "index.html" else ""))
                for href in parsed.links:
                    self.assertTrue(href)
                    url = urlparse(href)
                    if url.scheme:
                        self.assertEqual(url.scheme, "https")
                        continue
                    target = (page.parent / unquote(url.path)).resolve() if url.path else page
                    if url.path.endswith("/"):
                        target /= "index.html"
                    self.assertTrue(target.is_file(), f"{page}: {href}")
                    if url.fragment and target.suffix == ".html":
                        self.assertIn(url.fragment, parse(target).ids, f"{page}: {href}")
        for name, ids in expected_cards.items():
            self.assertEqual(set(parse(ROOT / name / "index.html").cards), ids)


if __name__ == "__main__":
    unittest.main()
