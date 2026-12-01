import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://nisongmonyimba.github.io/news-ministry/"


def node(script):
    return subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT, capture_output=True, text=True)


class ResearchTests(unittest.TestCase):
    def test_registry_and_parser_boundaries(self):
        result = node("""import {books,parseReference,overlaps,validateRegistry} from './tools/scripture.mjs';
if(validateRegistry()!==66 || books.reduce((n,b)=>n+b.verseCounts.length,0)!==1189)process.exit(1);
for(const text of ['Gen 1:1','1 Cor. 13:1-3, 5-7','II John 1:1','John 3:16-4:2']) {
  parseReference(text);
}
const a=parseReference('Galatians 1:11-12'),b=parseReference('Gal 1:12'),c=parseReference('Gal 1:13');
if(!overlaps(a,b)||overlaps(a,c))process.exit(2);
for(const bad of ['Unknown 1:1','Genesis 51:1','Galatians 1:999','John 3:17-16','John 0:1','Revelation 22:22']) {
  try{parseReference(bad);process.exit(3)}catch(e){if(e.message==='exit')throw e}
}
""")
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_approved_and_detected_references_have_provenance(self):
        index = json.loads((ROOT / "content/scripture-index.json").read_text())
        self.assertEqual({p["id"] for p in index["publications"]}, {"message-001", "message-002", "song-001"})
        second = next(p for p in index["publications"] if p["id"] == "message-002")
        declared = [r for r in second["references"] if r["approval"] == "editorially-declared"]
        detected = [r for r in second["references"] if r["relationship"] == "detected"]
        self.assertEqual(len(declared), 4)
        self.assertTrue(detected)
        self.assertTrue(all(r["source"].endswith("essay.html") and r["offset"] >= 0 and r["line"] >= 1 and r["approval"] == "editorial-review-required" for r in detected))
        self.assertNotIn("law-of-the-spirit-of-life", json.dumps(index))
        self.assertNotIn(".news-private", json.dumps(index))

    def test_reference_search_handles_abbreviations_and_overlap(self):
        result = node("""import {readFileSync} from 'node:fs';
import {matches,configureBooks} from './library-filter.mjs';
configureBooks(JSON.parse(readFileSync('content/biblical-books.json')).books);
const records=JSON.parse(readFileSync('content/search-index.json'));
const found=q=>records.filter(p=>matches(p,{q})).map(p=>p.id);
if(!found('Gal 1:12').includes('message-002') || !found('Galatians 1:13').includes('message-002') || found('Romans 8:2').length || !found('John 16:10').includes('message-002'))process.exit(1);
""")
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_book_topic_pages_and_sitemap(self):
        paths = json.loads((ROOT / "content/research-pages.json").read_text())
        self.assertIn("scripture/books/galatians/", paths)
        self.assertNotIn("scripture/books/romans/", paths)
        self.assertIn("topics/scripture/", paths)
        for path in paths:
            html = (ROOT / path / "index.html").read_text()
            self.assertIn(f'<link rel="canonical" href="{BASE}{path}">', html)
            self.assertNotIn(".news-private", html)
        explorer = (ROOT / "scripture/index.html").read_text()
        self.assertIn("Old Testament", explorer)
        self.assertIn("New Testament", explorer)
        self.assertIn("No published NEWS resources indexed yet", explorer)
        sitemap = {n.text for n in ElementTree.parse(ROOT / "sitemap.xml").findall(".//{*}loc")}
        self.assertTrue({BASE + path for path in paths} <= sitemap)

    def test_relationships_distinguish_editorial_and_mechanical(self):
        related = json.loads((ROOT / "content/related-publications.json").read_text())
        self.assertEqual(related["message-001"][0]["id"], "message-002")
        self.assertEqual(related["message-001"][0]["reason"], "Editorially related publication")
        for source, targets in related.items():
            self.assertNotIn(source, [target["id"] for target in targets])
            self.assertEqual(len(targets), len({target["id"] for target in targets}))

    def test_disposable_future_study_and_malicious_metadata(self):
        with tempfile.TemporaryDirectory() as tmp:
            site = Path(tmp)
            (site / "tools").mkdir()
            (site / "content").mkdir()
            for name in ("build.mjs", "publications.mjs", "distribution.mjs", "scripture.mjs", "research.mjs"):
                shutil.copy2(ROOT / "tools" / name, site / "tools" / name)
            for name in ("analytics.json", "feed-config.json", "biblical-books.json", "topics.json", "translations.json"):
                shutil.copy2(ROOT / "content" / name, site / "content" / name)
            (site / "content/announcements").mkdir()
            shutil.copy2(ROOT / "content/announcements/upcoming-teaching.json", site / "content/announcements/upcoming-teaching.json")
            (site / "package.json").write_text('{"type":"module"}')
            (site / "index.html").write_text('<span class="discover-note">0 PUBLISHED RESOURCES</span><!-- catalog:start --><!-- catalog:end --><!-- announcement:start --><!-- announcement:end -->')
            source = site / "content/publications/study-003"
            source.mkdir(parents=True)
            (source / "written.html").write_text("<p>John 3:16 is a fixture reference.</p>")
            record = {"id":"study-003","number":"STUDY 003","kind":"publication","title":"Fixture study","summary":"Disposable fixture","status":"published","approved":True,"url":"publications/study-003/","primaryScripture":"John 3:16","topics":["Scripture"],"writtenMessage":"content/publications/study-003/written.html","studyGuide":{"approved":True,"title":"Fixture guide","objectives":["Fixture objective"]},"researchReferences":[{"type":"book","approved":True,"title":"Fixture source","author":"Verified fixture author"}],"sourceCitations":[{"sourceField":"writtenMessage","referenceIndex":0,"locator":"Fixture paragraph"}]}
            metadata = source / "publication.json"
            metadata.write_text(json.dumps(record))
            def build():
                return subprocess.run(["node", "tools/build.mjs"], cwd=site, capture_output=True, text=True)
            result = build()
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("Fixture objective", (site / "publications/study-003/index.html").read_text())
            self.assertIn("Fixture paragraph", (site / "publications/study-003/index.html").read_text())
            self.assertIn("scripture/books/john/", (site / "content/research-pages.json").read_text())
            self.assertIn("topics/scripture/", (site / "content/research-pages.json").read_text())
            self.assertIn("study-003", (site / "content/scripture-index.json").read_text())
            metadata.write_text(json.dumps(dict(record, researchReferences=[{"type":"book","approved":True,"title":"<script>alert(1)</script>"}])))
            self.assertNotEqual(build().returncode, 0)
            metadata.write_text(json.dumps(dict(record, primaryScripture="John 99:1")))
            self.assertNotEqual(build().returncode, 0)
            metadata.write_text(json.dumps(dict(record, status="draft", approved=False)))
            self.assertNotEqual(build().returncode, 0)
            shutil.rmtree(source)
            self.assertEqual(build().returncode, 0)
            self.assertFalse((site / "scripture/books/john/index.html").exists())
            self.assertFalse((site / "topics/scripture/index.html").exists())
            self.assertNotIn("study-003", (site / "content/scripture-index.json").read_text())

    def test_personal_study_is_local_only(self):
        script = (ROOT / "research-browser.mjs").read_text()
        self.assertIn("localStorage", script)
        self.assertIn("URL.createObjectURL", script)
        self.assertIn("removeItem", script)
        self.assertNotIn("fetch(endpoint", script)
        analytics = (ROOT / "analytics.js").read_text()
        self.assertNotIn("study-notes", analytics)
        self.assertNotIn("saved-reference", analytics)


if __name__ == "__main__":
    unittest.main()
