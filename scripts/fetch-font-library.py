"""Refresh the curated Google Fonts Latin assets; no API key or runtime request."""
import concurrent.futures
import hashlib
import json
import re
import time
import urllib.parse
import urllib.request
import urllib.error
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
CATALOG = json.loads((ROOT / "core/font-library.json").read_text())
EXISTING = {("Funnel", 500), ("Inter", 400), ("Inter", 600), ("DM Serif Display", 400), ("Fraunces", 600), ("Manrope", 400), ("Manrope", 600), ("Nunito Sans", 700), ("Space Grotesk", 600)}


def fetch(url):
    for attempt in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=30) as response:
                return response.read()
        except Exception:
            if attempt == 2:
                raise
            time.sleep(attempt + 1)


def family_assets(item):
    family, weights = item
    slug = re.sub(r"[^a-z0-9]", "", family.lower())
    filename_slug = re.sub(r"[^a-z0-9]+", "-", family.lower())
    apache = family == "Roboto Slab"
    license_url = f"https://raw.githubusercontent.com/google/fonts/main/{'apache' if apache else 'ofl'}/{slug}/{'LICENSE.txt' if apache else 'OFL.txt'}"
    license_path = ROOT / f"web/public/font-licenses/{slug}-{'LICENSE' if apache else 'OFL'}.txt"
    license_path.parent.mkdir(exist_ok=True)
    if not license_path.exists():
        license_path.write_bytes(fetch(license_url))
    rows = []
    for weight in sorted(weights):
        css_url = f"https://fonts.googleapis.com/css2?family={urllib.parse.quote_plus(family)}:wght@{weight}&display=swap"
        css = fetch(css_url).decode()
        latin = css.split("/* latin */")[-1]
        url = re.search(r"src: url\(([^)]+)\)", latin)[1]
        data = fetch(url)
        if not data.startswith(b"wOF2"):
            raise ValueError(f"Expected WOFF2 for {family} {weight}")
        filename = f"{filename_slug}-{weight}.woff2"
        (ROOT / f"web/src/fonts/{filename}").write_bytes(data)
        rows.append({"family": family, "weight": str(weight), "filename": filename, "source": url, "css": css_url, "license": license_url, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest(), "subset": "Latin"})
    return rows


if __name__ == "__main__":
    families = {}
    for pair in CATALOG:
        for family, weight in [(pair["display"], pair["weight"]), (pair["body"], 400)]:
            if (family, weight) not in EXISTING:
                families.setdefault(family, set()).add(weight)
    rows = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        for batch in pool.map(family_assets, families.items()):
            rows.extend(batch)
            print(batch[0]["family"], "downloaded", flush=True)
    css = "\n".join(f"@font-face {{ font-family: '{r['family']}'; font-style: normal; font-weight: {r['weight']}; font-display: swap; src: url('./fonts/{r['filename']}') format('woff2'); }}" for r in rows)
    (ROOT / "web/src/font-library.css").write_text(css + "\n")
    (ROOT / "docs/v2/font-library-sources.json").write_text(json.dumps(rows, indent=2) + "\n")
    print(f"{len(rows)} assets, {sum(r['bytes'] for r in rows):,} bytes")
