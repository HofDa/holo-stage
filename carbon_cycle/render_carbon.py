#!/usr/bin/env python3
"""
Renders the carbon cycle diorama (index.html) into Holo Stage clips:
720x720, 24 fps, H.264 on pure black. Every clip turns at exactly 72 deg/s (one turn per 5 s),
so the 5 s clips loop seamlessly. Carbon rides on arrows as CO2 molecules; a gauge column
shows how much CO2 is in the air.

  cc_balance_turning.mp4         5 s loop   natural cycle in balance
  cc_photosynthesis_turning.mp4  5 s loop   focus: trees take up CO2
  cc_respiration_turning.mp4     5 s loop   focus: respiration and decay
  cc_ocean_turning.mp4           5 s loop   focus: ocean uptake, outgassing, shells sinking
  cc_rock_turning.mp4            5 s loop   focus: limestone and volcano (slow cycle)
  cc_human_turning.mp4           5 s loop   burning coal: more CO2, warmer air
  cc_story_turning.mp4          30 s        all steps in order, ending with the human phase

Usage:
  pip install playwright pillow
  python3 render_carbon.py --clips                # all clips
  python3 render_carbon.py --clips --only ocean   # one clip
  python3 render_carbon.py --inspect out_dir      # a few still frames
"""

import argparse
import base64
import http.server
import io
import os
import shutil
import subprocess
import sys
import threading

from PIL import Image
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
FPS = 24
SIZE = 720
YAW0 = -20.0          # starting view: forest left, ocean right
DEG_PER_S = 72.0

CLIPS = [
    ("balance", "cc_balance_turning.mp4", "balance", 5.0),
    ("photosynthesis", "cc_photosynthesis_turning.mp4", "photo", 5.0),
    ("respiration", "cc_respiration_turning.mp4", "resp", 5.0),
    ("ocean", "cc_ocean_turning.mp4", "ocean", 5.0),
    ("rock", "cc_rock_turning.mp4", "rock", 5.0),
    ("human", "cc_human_turning.mp4", "human", 5.0),
    ("story", "cc_story_turning.mp4", "story", 30.0),
]


def find_chrome():
    for p in [shutil.which("chromium"), shutil.which("chromium-browser"), shutil.which("google-chrome")]:
        if p:
            return p
    return None   # playwright's own Chromium


def start_server(root_dir):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **kw):
            super().__init__(*a, directory=root_dir, **kw)

        def log_message(self, *a):
            pass

    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Quiet)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, httpd.server_address[1]


def frame(page, mode, t, yaw, size=SIZE):
    url = page.evaluate("""(o) => {
        window.__RENDER_API__.renderFrame(o);
        return window.__RENDER_API__.getDataURL();
    }""", {"width": size, "height": size, "mode": mode, "t": t, "yawDeg": yaw})
    return Image.open(io.BytesIO(base64.b64decode(url.split(",", 1)[1]))).convert("RGB")


def encode_mp4(frames, out_path, size=SIZE, fps=FPS):
    cmd = [
        "ffmpeg", "-y", "-loglevel", "error",
        "-f", "rawvideo", "-vcodec", "rawvideo", "-s", f"{size}x{size}", "-pix_fmt", "rgb24",
        "-r", str(fps), "-i", "-",
        "-an", "-c:v", "libx264", "-profile:v", "high", "-level", "3.1",
        "-pix_fmt", "yuv420p", "-crf", "18", "-preset", "slow", "-movflags", "+faststart",
        out_path,
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for img in frames:
        proc.stdin.write(img.tobytes())
    proc.stdin.close()
    if proc.wait() != 0:
        raise RuntimeError(f"ffmpeg failed for {out_path}")
    print(f"  {os.path.basename(out_path)}: {os.path.getsize(out_path) / 1024:.0f} KB", flush=True)


def render_clips(page, only=None):
    for key, name, mode, seconds in CLIPS:
        if only and only != key:
            continue
        n = round(seconds * FPS)
        print(f"{name}: {n} frames", flush=True)
        encode_mp4((frame(page, mode, i / FPS, YAW0 + DEG_PER_S * i / FPS) for i in range(n)),
                   os.path.join(HERE, name))


def render_inspect(page, out_dir):
    os.makedirs(out_dir, exist_ok=True)
    for mode, t in [("balance", 0.5), ("photo", 1.0), ("resp", 1.0), ("ocean", 1.0), ("rock", 1.5), ("human", 2.0)]:
        frame(page, mode, t, YAW0 + DEG_PER_S * t).save(os.path.join(out_dir, f"cc_{mode}.png"))
    print(f"stills in {out_dir}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--clips", action="store_true")
    ap.add_argument("--only", default="", help="|".join(c[0] for c in CLIPS))
    ap.add_argument("--inspect", default="")
    args = ap.parse_args()

    httpd, port = start_server(HERE)
    launch = {"headless": True}
    chrome = find_chrome()
    if chrome:
        launch["executable_path"] = chrome
    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(**launch)
            page = browser.new_page(viewport={"width": SIZE, "height": SIZE})
            page.on("pageerror", lambda e: print("PAGEERROR:", e, file=sys.stderr))
            page.goto(f"http://127.0.0.1:{port}/index.html", wait_until="load")
            if args.inspect:
                render_inspect(page, args.inspect)
            if args.clips:
                render_clips(page, args.only or None)
            browser.close()
    finally:
        httpd.shutdown()


if __name__ == "__main__":
    main()
