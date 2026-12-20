"""Regenerate Opeska's Android launcher icons and store icons from assets/icon-src/*.svg.

The mark (an ear listening to a coral voice dot) is drawn the same way as in
src/components/Logo.tsx. No image libraries needed: each SVG is rendered at its
exact target size by Microsoft Edge (or Chrome) in headless mode.

    python assets/make_icons.py            # from the repo root
    python assets/make_icons.py --browser "C:/path/to/chrome.exe"
"""
import argparse
import os
import pathlib
import shutil
import subprocess
import struct
import tempfile
import time
import zlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "icon-src"
RES = ROOT / "android" / "app" / "src" / "main" / "res"

DENSITIES = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}

# (svg, output path, width px[, height px])
JOBS = [
    ("square.svg", ROOT / "assets" / "icon-1024.png", 1024),
    ("square.svg", ROOT / "assets" / "play-store-icon-512.png", 512),
    ("feature-graphic.svg", ROOT / "assets" / "play-feature-graphic-1024x500.png", 1024, 500),
]
for d, f in DENSITIES.items():
    JOBS += [
        ("legacy.svg", RES / f"mipmap-{d}" / "ic_launcher.png", round(48 * f)),
        ("round.svg", RES / f"mipmap-{d}" / "ic_launcher_round.png", round(48 * f)),
        ("foreground.svg", RES / f"mipmap-{d}" / "ic_launcher_foreground.png", round(108 * f)),
        ("monochrome.svg", RES / f"mipmap-{d}" / "ic_launcher_monochrome.png", round(108 * f)),
    ]

CANDIDATES = [
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
]

PAGE = """<!doctype html><html><head><meta charset="utf-8"><style>
html,body{{margin:0;padding:0;background:transparent;overflow:hidden}}
svg{{display:block;width:{w}px;height:{h}px}}</style></head><body>{svg}</body></html>"""


def force_rgba(path):
    """Re-save an opaque RGB PNG as 32-bit RGBA (Play wants the 512 icon as "32-bit PNG with alpha")."""
    data = path.read_bytes()
    pos, idat, ihdr = 8, b"", None
    while pos < len(data):
        (length,) = struct.unpack(">I", data[pos:pos + 4])
        kind, body = data[pos + 4:pos + 8], data[pos + 8:pos + 8 + length]
        if kind == b"IHDR":
            ihdr = body
        elif kind == b"IDAT":
            idat += body
        pos += 12 + length
    w, h, depth, ctype = struct.unpack(">IIBB", ihdr[:10])
    if ctype == 6:
        return
    assert depth == 8 and ctype == 2 and ihdr[12] == 0, "unexpected PNG format"
    raw, stride, bpp = zlib.decompress(idat), w * 3, 3
    prev, out, o = bytearray(stride), bytearray(), 0
    for _ in range(h):
        f = raw[o]
        line = bytearray(raw[o + 1:o + 1 + stride])
        o += 1 + stride
        for x in range(stride):
            a = line[x - bpp] if x >= bpp else 0
            b = prev[x]
            c = prev[x - bpp] if x >= bpp else 0
            if f == 1:
                line[x] = (line[x] + a) & 255
            elif f == 2:
                line[x] = (line[x] + b) & 255
            elif f == 3:
                line[x] = (line[x] + (a + b) // 2) & 255
            elif f == 4:
                pa, pb, pc = abs(b - c), abs(a - c), abs(a + b - 2 * c)
                line[x] = (line[x] + (a if pa <= pb and pa <= pc else b if pb <= pc else c)) & 255
        prev = line
        out.append(0)
        for x in range(0, stride, 3):
            out += line[x:x + 3] + b"\xff"

    def chunk(kind, body):
        return struct.pack(">I", len(body)) + kind + body + struct.pack(">I", zlib.crc32(kind + body))

    path.write_bytes(b"\x89PNG\r\n\x1a\n"
                     + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
                     + chunk(b"IDAT", zlib.compress(bytes(out), 9)) + chunk(b"IEND", b""))


def wait_for_file(path, timeout=60):
    """Wait until the browser has finished writing path (exists, ends with IEND, size steady)."""
    deadline, last = time.time() + timeout, -1
    while time.time() < deadline:
        if path.exists():
            size = path.stat().st_size
            if size == last and path.read_bytes()[-8:-4] == b"IEND":
                return
            last = size
        time.sleep(0.25)
    raise SystemExit(f"browser did not write {path}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--browser")
    args = ap.parse_args()
    browser = args.browser or next((c for c in CANDIDATES if os.path.exists(c)), None)
    if not browser:
        raise SystemExit("Edge/Chrome not found; pass --browser")

    tmp = pathlib.Path(tempfile.mkdtemp(prefix="opeska-icons-"))
    try:
        for n, (svg_name, out, w, *rest) in enumerate(JOBS):
            h = rest[0] if rest else w
            svg = (SRC / svg_name).read_text(encoding="utf-8")
            page = tmp / f"{svg_name}-{w}x{h}.html"
            page.write_text(PAGE.format(w=w, h=h, svg=svg), encoding="utf-8")
            out.parent.mkdir(parents=True, exist_ok=True)
            out.unlink(missing_ok=True)
            # A fresh profile per job, so a new Edge never hands its command line to the previous
            # instance. Newer Edge builds return before the screenshot is written, so wait for it.
            subprocess.run(
                [browser, "--headless=new", "--disable-gpu", "--hide-scrollbars",
                 "--force-device-scale-factor=1", f"--user-data-dir={tmp / f'profile-{n}'}",
                 f"--window-size={w},{h}", f"--screenshot={out}", page.as_uri()]
                # transparent page for icons; the feature graphic must be opaque (Play: no alpha)
                + ([] if svg_name == "feature-graphic.svg" else ["--default-background-color=00000000"]),
                check=True, capture_output=True,
            )
            wait_for_file(out)
            if svg_name != "feature-graphic.svg":
                force_rgba(out)
            print(f"{w:5d}x{h:<5d} {out.relative_to(ROOT)}")
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
