"""Send a recording to the running server and print what it heard (for testing).

    asr\\.venv\\Scripts\\python asr\\client.py voice-tests\\01.m4a --hints "akki,sakkare,togari bele"
"""

from __future__ import annotations

import argparse
import json
import mimetypes
import os
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("files", nargs="+", type=Path)
    p.add_argument("--url", default=os.environ.get("LEKKA_ASR_URL", "http://127.0.0.1:8765"))
    p.add_argument("--lang", default="kn")
    p.add_argument("--hints", default="")
    args = p.parse_args()
    token = os.environ.get("LEKKA_ASR_TOKEN")

    for f in args.files:
        query = urllib.parse.urlencode({"lang": args.lang, "hints": args.hints})
        req = urllib.request.Request(f"{args.url}/transcribe?{query}", data=f.read_bytes(), method="POST")
        req.add_header("Content-Type", mimetypes.guess_type(f.name)[0] or "application/octet-stream")
        if token:
            req.add_header("Authorization", f"Bearer {token}")
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                out = json.load(r)
            print(f"{f.name}: {out['text']!r}  (confidence {out.get('confidence')}, {out['ms']} ms)")
        except urllib.error.HTTPError as e:
            print(f"{f.name}: HTTP {e.code} {e.read().decode(errors='replace')}", file=sys.stderr)


if __name__ == "__main__":
    main()
