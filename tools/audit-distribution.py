"""Local, dependency-free distribution validation for generated public output."""
import json
import subprocess
import sys
import urllib.request
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse, unquote
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://nisongmonyimba.github.io/news-ministry/"
COLLECTIONS = ("teachings", "bible-studies", "audio-sermons", "worship", "resources", "videos", "subscribe", "about")
GROUPS = ("all", "teachings", "studies", "sermons", "worship")
RECORDS = [json.loads(p.read_text()) for p in sorted((ROOT/"content/publications").glob("*/publication.json")) if json.loads(p.read_text()).get("status") == "published" and json.loads(p.read_text()).get("approved") is True]
RESEARCH_PATHS = json.loads((ROOT/"content/research-pages.json").read_text()) if (ROOT/"content/research-pages.json").exists() else []


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.title = ""
        self.in_title = False
        self.h1 = 0
        self.meta = {}
        self.canonical = None
        self.ids = set()
        self.links = []
        self.images = []
        self.jsonld = []
        self.in_jsonld = False

    def handle_starttag(self, tag, attrs):
        d = dict(attrs)
        if d.get("id"):
            self.ids.add(d["id"])
        if tag == "title":
            self.in_title = True
        if tag == "h1":
            self.h1 += 1
        if tag == "meta":
            self.meta[d.get("name") or d.get("property")] = d.get("content")
        if tag == "link" and d.get("rel") == "canonical":
            self.canonical = d.get("href")
        if tag in ("a", "link") and d.get("href"):
            self.links.append(d["href"])
        if tag in ("img", "script", "source") and d.get("src"):
            self.links.append(d["src"])
        if tag == "img":
            self.images.append(d)
        if tag == "script" and d.get("type") == "application/ld+json":
            self.in_jsonld = True

    def handle_data(self, data):
        if self.in_title:
            self.title += data
        if self.in_jsonld:
            self.jsonld.append(data)

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False
        if tag == "script":
            self.in_jsonld = False


def pages():
    return [ROOT/"index.html", ROOT/"gospel.html", *(ROOT/name/"index.html" for name in COLLECTIONS), *(ROOT/p["url"]/"index.html" for p in RECORDS), *(ROOT/path/"index.html" for path in RESEARCH_PATHS)]


def parse(path):
    page = Page()
    page.feed(path.read_text())
    return page


def check(condition, message):
    if not condition:
        raise ValueError(message)


def seo():
    titles = set()
    descriptions = set()
    sitemap = {n.text for n in ET.parse(ROOT/"sitemap.xml").findall(".//{*}loc")}
    expected = {BASE, *(BASE+name+"/" for name in COLLECTIONS), *(BASE+p["url"] for p in RECORDS), *(BASE+path for path in RESEARCH_PATHS)}
    check(sitemap == expected, f"Sitemap mismatch: {sorted(sitemap ^ expected)}")
    for path in pages():
        data = parse(path)
        rel = path.relative_to(ROOT).as_posix()
        legacy = next((p["url"] for p in RECORDS if p.get("legacyUrl") == "gospel.html"), None)
        canonical = BASE + ("" if rel == "index.html" else legacy if rel == "gospel.html" else rel.removesuffix("index.html"))
        check(data.canonical == canonical, f"{rel}: incorrect canonical")
        check(data.meta.get("og:url") == canonical, f"{rel}: incorrect Open Graph URL")
        check(data.h1 == 1 and data.title.strip(), f"{rel}: heading or title missing")
        desc = data.meta.get("description")
        check(desc and desc not in descriptions, f"{rel}: missing or duplicate description")
        check(data.title not in titles, f"{rel}: duplicate title")
        titles.add(data.title)
        descriptions.add(desc)
        check(data.jsonld, f"{rel}: JSON-LD missing")
        for block in data.jsonld:
            value = json.loads(block)
            check(value.get("@context") == "https://schema.org", f"{rel}: invalid schema context")
        for img in data.images:
            check(img.get("alt") is not None, f"{rel}: image alt missing")
    check("Sitemap:" in (ROOT/"robots.txt").read_text(), "robots.txt sitemap missing")
    print(f"SEO and JSON-LD valid across {len(pages())} pages; {len(sitemap)} sitemap URLs.")


def feeds():
    for name in GROUPS:
        rss = ET.parse(ROOT/"feeds"/f"{name}.rss.xml").getroot()
        atom = ET.parse(ROOT/"feeds"/f"{name}.atom.xml").getroot()
        check(rss.tag == "rss" and rss.attrib.get("version") == "2.0", f"{name}: invalid RSS root")
        check(atom.tag == "{http://www.w3.org/2005/Atom}feed", f"{name}: invalid Atom root")
        check(atom.find("{*}updated") is not None, f"{name}: Atom feed update missing")
        check(atom.findtext("{*}author/{*}name") == "Nazarite Early World Synagogue (NEWS)", f"{name}: approved Atom feed author missing")
        rss_urls = {n.text for n in rss.findall("./channel/item/guid")}
        atom_urls = {n.text for n in atom.findall("{*}entry/{*}id")}
        check(all(url.startswith(BASE+"publications/") for url in rss_urls | atom_urls), f"{name}: nonpublication URL")
        check(atom_urls <= rss_urls, f"{name}: Atom entry absent from RSS")
        for p in RECORDS:
            url = BASE+p["url"]
            if url in rss_urls:
                check((url in atom_urls) == bool(p.get("publishedAtInstant")), f"{name}: undated Atom policy mismatch: {p['id']}")
    print("All five RSS and five Atom feeds parse and obey the undated entry policy.")


def social():
    sizes = {"landscape": (1200,630), "square": (1080,1080), "portrait": (1080,1350), "whatsapp": (1200,1200), "youtube": (1280,720)}
    for p in RECORDS:
        page = (ROOT/p["url"]/"index.html").read_text()
        for service in ("api.whatsapp.com/send", "facebook.com/sharer", "t.me/share/url", "twitter.com/intent/tweet", "linkedin.com/sharing/share-offsite", "mailto:"):
            check(service in page, f"{p['id']}: missing {service} sharing link")
        for kind, (width,height) in sizes.items():
            path = ROOT/"social-art"/p["id"]/f"{kind}.png"
            check(path.is_file(), f"{p['id']}: missing {kind} artwork")
            data = path.read_bytes()[:24]
            check(data[:8] == b"\x89PNG\r\n\x1a\n" and int.from_bytes(data[16:20], 'big') == width and int.from_bytes(data[20:24], 'big') == height, f"{p['id']}: incorrect {kind} artwork dimensions")
    result = subprocess.run([sys.executable, str(ROOT/"tools/social-art.py"), "--check"], cwd=ROOT, capture_output=True, text=True)
    check(result.returncode == 0, f"Approved social artwork is stale or unsafe: {result.stderr.strip()}")
    print(f"Sharing and {len(RECORDS)*len(sizes)} artwork files valid.")


def links():
    for page in pages():
        data = parse(page)
        for href in data.links:
            url = urlparse(href)
            if url.scheme in ("https", "mailto"):
                continue
            check(not url.scheme and not url.netloc, f"{page}: unsupported scheme {href}")
            if href.startswith("/news-ministry/"):
                target = ROOT/unquote(url.path.removeprefix("/news-ministry/"))
            elif url.path:
                target = (page.parent/unquote(url.path)).resolve()
            else:
                target = page
            if url.path.endswith("/"):
                target /= "index.html"
            check(target.is_relative_to(ROOT) and target.is_file(), f"{page}: broken internal link {href}")
            if url.fragment and target.suffix == ".html":
                check(url.fragment in parse(target).ids, f"{page}: broken fragment {href}")
    print(f"Internal links and fragments valid across {len(pages())} pages.")


def endpoints():
    targets = {BASE, BASE+"sitemap.xml", BASE+"robots.txt", *(BASE+name+"/" for name in COLLECTIONS), *(BASE+p["url"] for p in RECORDS), *(BASE+path for path in RESEARCH_PATHS)}
    targets.update(BASE+"feeds/"+name+"."+format+".xml" for name in GROUPS for format in ("rss", "atom"))
    targets.update(BASE+f"social-art/{p['id']}/{format}.png" for p in RECORDS for format in ("landscape", "square", "portrait", "whatsapp", "youtube"))
    targets.update(BASE+path for p in RECORDS for path in p.get("audio", []))
    if (ROOT/"feeds/podcast.xml").is_file():
        targets.add(BASE+"feeds/podcast.xml")
    for url in sorted(targets):
        with urllib.request.urlopen(urllib.request.Request(url, method="HEAD", headers={"User-Agent":"NEWS distribution verifier"}), timeout=15) as response:
            check(response.status == 200, f"{url}: HTTP {response.status}")
            content_type = response.headers.get_content_type()
            if url.endswith(".png"):
                check(content_type == "image/png", f"{url}: expected image/png, got {content_type}")
            if url.endswith(".xml"):
                check(content_type in ("application/xml", "text/xml", "application/rss+xml", "application/atom+xml"), f"{url}: unexpected XML MIME type {content_type}")
    if (ROOT/"feeds/podcast.xml").is_file():
        for enclosure in ET.parse(ROOT/"feeds/podcast.xml").findall("./channel/item/enclosure"):
            url = enclosure.attrib["url"]
            with urllib.request.urlopen(urllib.request.Request(url, headers={"Range":"bytes=0-1", "User-Agent":"NEWS distribution verifier"}), timeout=15) as response:
                check(response.status == 206 and response.headers.get("Content-Range", "").startswith("bytes 0-1/"), f"{url}: byte-range response unavailable")
    print(f"Verified {len(targets)} deployed public endpoints.")


def main():
    command = sys.argv[1] if len(sys.argv) > 1 else "distribution-readiness"
    selected = {"seo": [seo], "feeds": [feeds], "social": [social], "links": [links], "endpoints": [endpoints], "distribution-readiness": [seo,feeds,social,links]}.get(command)
    if not selected:
        raise ValueError(f"Unknown audit command: {command}")
    for task in selected:
        task()


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, ET.ParseError, json.JSONDecodeError) as exc:
        raise SystemExit(f"Distribution audit failed: {exc}")
