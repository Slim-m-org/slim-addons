#!/usr/bin/env python3
"""Rebuilds every module's web app page and compares it to the one its manifest pins.

Run from the repo root: python3 scripts/check-web-builds.py

check-catalogue.py only ties a page to the sha256 in its own manifest, so a module
whose web/ source changed while its app.html did not would pass. This runs the
module's own build (npm ci, then web/build/build.mjs) into a scratch file and fails
on any difference. A web/ directory with no committed package-lock.json fails too:
it would build against whatever the registry serves that day.
"""
import hashlib
import json
import pathlib
import subprocess
import sys
import tempfile

root = pathlib.Path(__file__).resolve().parent.parent
problems = []


def fail(module, message):
    problems.append(f"{module}: {message}")


def run(args, cwd):
    return subprocess.run(args, cwd=cwd, capture_output=True, text=True)


for manifest_path in sorted((root / "modules").glob("*/manifest.json")):
    manifest = json.loads(manifest_path.read_text())
    block = manifest.get("web_app")
    if block is None:
        continue
    mid = manifest["id"]
    web = manifest_path.parent / "web"
    if not (web / "package-lock.json").is_file():
        fail(mid, "web/ has no package-lock.json; commit one so the build is reproducible")
        continue
    with tempfile.TemporaryDirectory() as tmp:
        out = pathlib.Path(tmp) / "app.html"
        steps = [["npm", "ci", "--ignore-scripts", "--no-audit", "--no-fund"], ["node", "build/build.mjs", "--out", str(out)]]
        for step in steps:
            done = run(step, web)
            if done.returncode != 0:
                fail(mid, f"{' '.join(step[:2])} failed: {(done.stderr or done.stdout)[-1500:]}")
                break
        else:
            built = hashlib.sha256(out.read_bytes()).hexdigest()
            if built != block["artifact"]["sha256"]:
                fail(mid, f"rebuilding web/ gives sha256 {built}, but the manifest pins {block['artifact']['sha256']}; run scripts/package-module.sh")

for p in problems:
    print(p, file=sys.stderr)
sys.exit(1 if problems else 0)
