"""Check canonical URLs, metadata, structured data and local links before publishing."""

from collections import defaultdict
from html.parser import HTMLParser
import json
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit
from xml.etree import ElementTree

ROOT = Path(__file__).resolve().parents[1]
ORIGIN = "https://realife-corporate.vercel.app"
HOST = urlsplit(ORIGIN).netloc
GOOGLE_VERIFICATION_PREFIX = "google-site-verification:"
REQUIRED_META = ("description", "og:title", "og:description", "og:image", "og:url")


class Page(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.title_parts = []
        self.in_title = False
        self.canonical = []
        self.icons = []
        self.meta = defaultdict(list)
        self.ids = set()
        self.links = []
        self.h1_count = 0
        self.schemas = []
        self.in_schema = False
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get("id"):
            self.ids.add(attrs["id"])
        if tag == "title":
            self.in_title = True
        elif tag == "h1":
            self.h1_count += 1
        elif tag == "meta":
            key = attrs.get("name") or attrs.get("property")
            if key:
                self.meta[key.lower()].append(attrs.get("content") or "")
        elif tag == "script" and attrs.get("type") == "application/ld+json":
            self.in_schema = True
            self.schemas.append("")
        elif tag == "link" and attrs.get("rel") == "canonical":
            self.canonical.append(attrs.get("href"))
        elif tag == "link" and "icon" in (attrs.get("rel") or "").split() and attrs.get("href"):
            self.icons.append(attrs["href"])
        elif tag == "a" and attrs.get("href"):
            self.links.append(attrs["href"])

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False
        elif tag == "script":
            self.in_schema = False

    def handle_data(self, data):
        if self.in_title:
            self.title_parts.append(data)
        if self.in_schema:
            self.schemas[-1] += data


def read_pages():
    pages = {}
    for path in sorted(ROOT.glob("*.html")):
        text = path.read_text(encoding="utf-8")
        if path.name.startswith("google") and text.startswith(GOOGLE_VERIFICATION_PREFIX):
            continue
        url = ORIGIN + ("/" if path.name == "index.html" else "/" + path.name)
        pages[url] = Page(text)
    return pages


def main():
    pages = read_pages()
    errors = []
    unique = {"title": {}, "description": {}}
    sitemap = ElementTree.parse(ROOT / "sitemap.xml").getroot()
    locations = [entry.text for entry in sitemap.findall(".//{*}loc")]
    if set(locations) != pages.keys() or len(set(locations)) != len(locations):
        errors.append("sitemap.xml: expected each static canonical page exactly once")
    robots = (ROOT / "robots.txt").read_text(encoding="utf-8")
    if "Sitemap: " + ORIGIN + "/sitemap.xml" not in robots.splitlines():
        errors.append("robots.txt: canonical sitemap URL missing")
    if not (ROOT / "favicon.ico").is_file():
        errors.append("Missing favicon.ico fallback")

    for url, page in pages.items():
        if page.canonical != [url]:
            errors.append(f"{url}: expected exactly one self-referencing canonical")
        if not page.icons:
            errors.append(f"{url}: missing favicon link")
        if page.h1_count != 1:
            errors.append(f"{url}: expected exactly one H1")
        for key in REQUIRED_META:
            values = page.meta[key]
            if len(values) != 1 or not values[0].strip():
                errors.append(f"{url}: missing or duplicate {key}")
        if page.meta["og:url"] != [url]:
            errors.append(f"{url}: og:url differs from canonical")
        if page.meta["og:image"] and not page.meta["og:image"][0].startswith(ORIGIN + "/"):
            errors.append(f"{url}: og:image is not an absolute URL on the production origin")
        if any("noindex" in value.lower() for value in page.meta["robots"]):
            errors.append(f"{url}: unintended noindex")
        if not page.schemas:
            errors.append(f"{url}: structured data missing")
        for schema in page.schemas:
            try:
                data = json.loads(schema)
                if not isinstance(data, dict) or not data.get("@context"):
                    errors.append(f"{url}: JSON-LD context missing")
            except json.JSONDecodeError as error:
                errors.append(f"{url}: invalid JSON-LD ({error.msg})")

        title = "".join(page.title_parts).strip()
        description = (page.meta["description"] or [""])[0].strip()
        for field, value in (("title", title), ("description", description)):
            previous = unique[field].setdefault(value, url)
            if not value or previous != url:
                errors.append(f"{url}: empty or duplicate {field} (first seen on {previous})")

        for href in page.links + page.icons:
            target = urlsplit(urljoin(url, href))
            if target.scheme not in ("http", "https") or target.netloc != HOST:
                continue
            path = unquote(target.path)
            canonical = ORIGIN + ("/" if path == "/index.html" else path)
            if canonical in pages:
                if target.fragment and unquote(target.fragment) not in pages[canonical].ids:
                    errors.append(f"{url}: broken fragment {href}")
            elif not (ROOT / path.lstrip("/")).is_file():
                errors.append(f"{url}: broken internal link {href}")

    if errors:
        raise SystemExit("\n".join(dict.fromkeys(errors)))
    print(f"{len(pages)} pages: metadata, canonical URLs, JSON-LD, sitemap and internal links validated")


if __name__ == "__main__":
    main()
