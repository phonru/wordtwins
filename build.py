"""Bundle local classic scripts and styles into a single offline HTML release."""
import base64
import hashlib
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent


def bundle(folder):
    folder = Path(folder).resolve()
    html = (folder / "index.html").read_text(encoding="utf-8")

    def asset(name):
        path = (folder / name).resolve()
        if not path.is_relative_to(folder):
            raise ValueError("asset outside project")
        return path.read_text(encoding="utf-8")

    def style(match):
        css = asset(match[1])
        if "</style" in css.lower():
            raise ValueError("unexpected closing style tag")
        return "<style>\n" + css + "\n</style>"

    scripts, policy = [], []

    def script(match):
        js = "\n" + asset(match[1]) + "\n"
        if "</script" in js.lower():
            raise ValueError("unsafe closing script tag in " + match[1])
        digest = base64.b64encode(hashlib.sha256(js.encode("utf-8")).digest()).decode()
        policy.append("'sha256-" + digest + "'")
        scripts.append("<script>" + js + "</script>")
        return ""

    html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', style, html)
    html = re.sub(r'<script (?:defer )?src="([^"]+)"></script>', script, html)
    if not policy or "script-src 'self'" not in html or html.count("</body>") != 1:
        raise ValueError("Expected local scripts, a CSP and one body")
    html = html.replace("script-src 'self'", "script-src " + " ".join(policy), 1)
    return html.replace("</body>", "\n".join(scripts) + "\n</body>")


if __name__ == "__main__":
    dest = ROOT / "releases" / "wordtwins-1.0.0.html"
    dest.parent.mkdir(exist_ok=True)
    license_text = (ROOT / "LICENSE").read_text(encoding="utf-8")
    if "--" in license_text:
        raise ValueError("License contains an HTML comment delimiter")
    compiled = bundle(ROOT).rstrip() + "\n<!--\n" + license_text + "-->\n"
    dest.write_bytes(compiled.encode("utf-8"))
    print(dest.name, dest.stat().st_size, "bytes")
