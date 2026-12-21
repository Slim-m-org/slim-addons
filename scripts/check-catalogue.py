#!/usr/bin/env python3
"""Checks index.json against each module's manifest and pinned wasm, or, for a connector, what it may declare.

Run from the repo root: python3 scripts/check-catalogue.py [--base REF]

With --base, also refuses any change to a wasm that REF already published, and
any manifest edit that keeps the version REF had, because an installed module
only sees a change when its version is bumped.
"""
import hashlib
import json
import pathlib
import re
import subprocess
import sys
import unicodedata

root = pathlib.Path(__file__).resolve().parent.parent
problems = []


def fail(module, message):
    problems.append(f"{module}: {message}")


SEGMENT_CHARS = re.compile(r"[A-Za-z0-9._+@-]+")
VERSION_CHARS = re.compile(r"[0-9A-Za-z.+-]+")
COMMIT_SHA = re.compile(r"[0-9a-f]{40}")


def is_plain_segment(value):
    """One path segment the way slim's is_plain_relative_path allows it: no empty, dot or dot-dot, only name characters."""
    return isinstance(value, str) and value not in (".", "..") and SEGMENT_CHARS.fullmatch(value) is not None


def is_plain_relative_path(path):
    return isinstance(path, str) and all(is_plain_segment(part) for part in path.split("/"))


def check_changelog(mid, m):
    """Release notes, held to the limits slim-m's server enforces."""
    changelog = m.get("changelog", [])
    if not isinstance(changelog, list):
        return fail(mid, "changelog is not a list")
    if changelog and changelog[0].get("version") != m["version"]:
        fail(mid, f"the newest changelog entry is not version {m['version']}")
    if len(changelog) > 20:
        fail(mid, "changelog has more than 20 entries; the server keeps only the newest 20")
    for entry in changelog:
        version, changes = entry.get("version"), entry.get("changes", [])
        if not isinstance(version, str) or not 1 <= len(version.strip()) <= 64:
            fail(mid, "a changelog entry needs a version of 1 to 64 characters")
        if not isinstance(changes, list) or len(changes) > 20:
            fail(mid, f"changelog {version} needs at most 20 lines")
            continue
        for line in changes:
            if not isinstance(line, str) or not 1 <= len(line.strip()) <= 300 or any(ord(c) < 32 or 0x200E <= ord(c) <= 0x202E or 0x2066 <= ord(c) <= 0x2069 for c in line):
                fail(mid, f"changelog {version} has a line that is empty, over 300 characters, or holds hidden characters")


CONNECTOR_API = 7
# What a connector may not declare: a sandbox the host runs, or one the host starts on its own (slim-m connectors.md).
CONNECTOR_REFUSED = ("artifact", "runtime", "capabilities", "network", "schedules", "subscriptions", "interceptors", "permission_hooks", "data", "call_audio", "slots")
CONNECTOR_POINTS = ("command", "slash-command", "panel")
PINNED_IMAGE = re.compile(r"[a-z0-9][a-z0-9./_-]*@sha256:[0-9a-f]{64}")
PERMISSION_NAME = re.compile(r"[a-z][a-z_]*")


def is_connector(m):
    return m.get("provider") == "connector"


def check_connector(mid, m):
    """A connector has no wasm to pin, so what it may and may not declare is the whole check; the server has the last word."""
    if not isinstance(m.get("addon_api"), int) or m["addon_api"] < CONNECTOR_API:
        fail(mid, f"a connector needs \"addon_api\": {CONNECTOR_API} or higher, or an older server installs it as a module with no artifact")
    for key in CONNECTOR_REFUSED:
        if key in m:
            fail(mid, f"a connector declares no {key}; the server refuses the manifest")
    for e in m.get("extension_points", []):
        if e["kind"] not in CONNECTOR_POINTS:
            fail(mid, f"extension point {e['name']} is a {e['kind']}, which a connector cannot declare")
    for s in m.get("settings", []):
        if s.get("type") == "secret" and "hosts" in s:
            fail(mid, f"secret setting {s['key']} takes no hosts, since the host sends a connector the value itself")
    connector = m.get("connector")
    if not isinstance(connector, dict) or set(connector) - {"permissions", "host_run"}:
        return fail(mid, "connector must be an object with permissions and, optionally, host_run")
    names = connector.get("permissions")
    if not isinstance(names, list) or not names or not all(isinstance(n, str) and PERMISSION_NAME.fullmatch(n) for n in names) or len(set(names)) != len(names):
        fail(mid, "connector.permissions must list each core permission once, by its snake_case name")
    image = (connector.get("host_run") or {}).get("image")
    if "host_run" in connector and not (isinstance(image, str) and PINNED_IMAGE.fullmatch(image)):
        fail(mid, "connector.host_run.image must be <registry>/<path>@sha256:<64 hex>, never a tag")
    if not (root / "modules" / mid / "README.md").is_file():
        fail(mid, "has no README.md; an admin reads it before approving what the connector asks for")


WEB_APP_API = 8
WEB_APP_MAX_BYTES = 8 * 1024 * 1024
WEB_APP_TITLE_MAX = 40
WEB_APP_PLAYERS = range(1, 33)
SHA256_HEX = re.compile(r"[0-9a-f]{64}")


def check_web_app(mid, m):
    """A web app page is pinned and sized like the wasm, and the web.app capability and block come as a pair."""
    block = m.get("web_app")
    has_capability = "web.app" in m.get("capabilities", [])
    if block is None:
        if has_capability:
            fail(mid, "declares web.app but has no web_app block")
        return
    if not has_capability:
        fail(mid, "has a web_app block but does not declare the web.app capability")
    if m.get("addon_api", 0) < WEB_APP_API:
        fail(mid, f"a web app needs \"addon_api\": {WEB_APP_API} or higher, or a server refuses the install")
    title = block.get("title")
    if not (isinstance(title, str) and 0 < len(title) <= WEB_APP_TITLE_MAX):
        fail(mid, f"web_app.title must be 1 to {WEB_APP_TITLE_MAX} characters")
    if block.get("permission") not in {p["key"] for p in m.get("permissions", [])}:
        fail(mid, "web_app.permission is not a declared permission")
    players = block.get("max_players")
    if not (isinstance(players, int) and not isinstance(players, bool) and players in WEB_APP_PLAYERS):
        fail(mid, f"web_app.max_players must be a whole number from {WEB_APP_PLAYERS.start} to {WEB_APP_PLAYERS.stop - 1}")
    artifact = block.get("artifact")
    if not isinstance(artifact, dict):
        fail(mid, "web_app.artifact is missing")
        return
    expected = f"modules/{mid}/{m['version']}/app.html"
    if artifact.get("path") != expected:
        fail(mid, f"web_app artifact path {artifact.get('path')!r} is not {expected}, so version {m['version']} would ship another version's page")
        return
    if not (isinstance(artifact.get("sha256"), str) and SHA256_HEX.fullmatch(artifact["sha256"])):
        fail(mid, "web_app.artifact.sha256 is not 64 lowercase hex characters")
    page = root / expected
    if not page.is_file():
        fail(mid, f"web_app artifact {expected} is missing")
    elif page.stat().st_size > WEB_APP_MAX_BYTES:
        fail(mid, f"web_app artifact {expected} is over {WEB_APP_MAX_BYTES} bytes")
    elif hashlib.sha256(page.read_bytes()).hexdigest() != artifact.get("sha256"):
        fail(mid, "web_app artifact sha256 does not match the pinned value")


# Manifest limits the slim server enforces at install (crates/slimm-server/src/). A manifest over any of
# them is refused with a 502, so the listing page and the install both break; the comments name each source.
SLUG = re.compile(r"[a-z0-9-]{1,64}")  # http/dock/manifest.rs validate_slug, MAX_SLUG
SETTING_KEY = re.compile(r"[a-z0-9_]{1,64}")  # http/dock/manifest/settings.rs valid_key, MAX_KEY
IDENT = re.compile(r"[a-z][a-z0-9_]{0,31}")  # module_runtime/data_schema.rs check_identifier, MAX_IDENT_BYTES
MAX_SHORT, MAX_LONG, MAX_LIST = 200, 2000, 64  # http/dock/manifest.rs MAX_SHORT_FIELD, MAX_LONG_FIELD, MAX_LIST_ITEMS
MAX_TABLES, MAX_COLUMNS, MAX_MB = 8, 16, 64  # module_runtime/data_schema.rs MAX_TABLES, MAX_COLUMNS, MAX_MB_LIMIT
# http/dock/manifest/settings.rs: MAX_SETTINGS, MAX_LABEL, MAX_HELP, MAX_CHOICES, MAX_CHOICE_VALUE
MAX_SETTINGS, MAX_LABEL, MAX_HELP, MAX_CHOICES, MAX_CHOICE_VALUE = 32, 40, 140, 16, 64
# http/dock/manifest/platform.rs: MAX_SUBSCRIPTIONS, MAX_SLOTS, MAX_SLOT_NAME, MAX_SLOT_TITLE
MAX_SUBSCRIPTIONS, MAX_SLOTS, MAX_SLOT_NAME, MAX_SLOT_TITLE = 8, 4, 64, 40
MAX_INTERCEPTORS, MAX_PERMISSION_HOOKS = 4, 4  # http/dock/manifest/hooks.rs
MAX_SCHEDULES, EVERY_MINUTES = 8, range(5, 7 * 24 * 60 + 1)  # http/dock/manifest/schedule.rs
MAX_HOSTS, MAX_HOST_LEN = 16, 253  # http/dock/manifest/network.rs
MAX_PANELS, MAX_KEYWORD_BYTES = 2, 64  # http/dock/manifest/panel.rs, names.rs
CALL_AUDIO_CHARS = range(20, 241)  # http/dock/manifest/call_audio.rs MIN_CHARS, MAX_CHARS
HIDDEN_CHARS = {0xAD, 0x34F, 0x61C, 0x180E, 0x2028, 0x2029, *range(0x115F, 0x1161), *range(0x17B4, 0x17B6), *range(0x200B, 0x2010), *range(0x202A, 0x202F), *range(0x2060, 0x2070), 0xFEFF}  # hidden_chars.rs, close enough: never more lenient
# module_runtime/data_schema.rs KEYWORDS
SQLITE_KEYWORDS = frozenset("""
    abort action add after all alter always analyze and as asc attach autoincrement before begin between by cascade case
    cast check collate column commit conflict constraint create cross current current_date current_time
    current_timestamp database default deferrable deferred delete desc detach distinct do drop each else end escape
    except exclude exclusive exists explain fail filter first following for foreign from full generated glob group
    groups having if ignore immediate in index indexed initially inner insert instead intersect into is isnull join key
    last left like limit match materialized natural no not nothing notnull null nulls of offset on or order others outer
    over partition plan pragma preceding primary query raise range recursive references regexp reindex release rename
    replace restrict returning right rollback row rows savepoint select set table temp temporary then ties to
    transaction trigger unbounded union unique update using vacuum values view virtual when where window with without
    rowid oid
""".split())


def hidden(text):
    return any(unicodedata.category(c) == "Cc" or ord(c) in HIDDEN_CHARS for c in text)


def bounded(mid, field, value, limit):
    """The server's `bounded`: trimmed, 1 to limit characters, no control or hidden characters."""
    if not isinstance(value, str) or not 1 <= len(value.strip()) <= limit:
        fail(mid, f"{field} must be 1 to {limit} characters (is {len(value.strip()) if isinstance(value, str) else value!r})")
    elif hidden(value.strip()):
        fail(mid, f"{field} must not contain control or hidden text-direction characters")


def at_most(mid, field, items, limit):
    if isinstance(items, list) and len(items) > limit:
        fail(mid, f"{field} lists {len(items)} entries; the server allows at most {limit}")


def check_identifier(mid, what, name):
    if not isinstance(name, str) or not IDENT.fullmatch(name):
        fail(mid, f"data {what} name {name!r} must be 1 to 32 lowercase letters, digits or underscores, starting with a letter")
    elif name.startswith("sqlite") or name in SQLITE_KEYWORDS:
        fail(mid, f"data {what} name {name!r} is reserved by SQLite; pick another")


def check_data(mid, data):
    if not isinstance(data.get("max_mb", 8), int) or not 1 <= data.get("max_mb", 8) <= MAX_MB:
        fail(mid, f"data.max_mb must be 1 to {MAX_MB}")
    tables = data.get("tables", [])
    if not 1 <= len(tables) <= MAX_TABLES:
        fail(mid, f"data must declare 1 to {MAX_TABLES} tables")
    for i, table in enumerate(tables):
        check_identifier(mid, "table", table.get("name"))
        if table.get("name") in [t.get("name") for t in tables[:i]]:
            fail(mid, f"table {table.get('name')} is declared twice")
        columns = table.get("columns", [])
        if not 1 <= len(columns) <= MAX_COLUMNS:
            fail(mid, f"table {table.get('name')} declares {len(columns)} columns; the server allows 1 to {MAX_COLUMNS}")
        for j, column in enumerate(columns):
            check_identifier(mid, "column", column.get("name"))
            if column.get("member") and column.get("type") != "text":
                fail(mid, f"column {table.get('name')}.{column.get('name')} marks a member id, so it must be text")
            if column.get("name") in [c.get("name") for c in columns[:j]]:
                fail(mid, f"column {column.get('name')} is declared twice in {table.get('name')}")


def check_settings(mid, settings):
    at_most(mid, "settings", settings, MAX_SETTINGS)
    keys = set()
    for s in settings:
        key = s.get("key")
        if not isinstance(key, str) or not SETTING_KEY.fullmatch(key):
            fail(mid, f"setting key {key!r} must be 1 to 64 lowercase letters, digits and underscores")
        if key in keys:
            fail(mid, f"duplicate setting key {key}")
        keys.add(key)
        bounded(mid, f"setting {key} label", s.get("label"), MAX_LABEL)
        if s.get("help") is not None:
            bounded(mid, f"setting {key} help", s["help"], MAX_HELP)
        choices = s.get("choices", [])
        at_most(mid, f"setting {key} choices", choices, MAX_CHOICES)
        for c in choices:
            bounded(mid, f"setting {key} choice value", c.get("value"), MAX_CHOICE_VALUE)
            bounded(mid, f"setting {key} choice label", c.get("label"), MAX_LABEL)
        if len({c.get("value") for c in choices}) != len(choices):
            fail(mid, f"setting {key} has a duplicate choice value")


def check_limits(mid, m):
    """Every size and shape limit slim-m's manifest parser enforces, so a manifest it would refuse cannot merge."""
    if not isinstance(m.get("id"), str) or not SLUG.fullmatch(m["id"]):
        fail(mid, "id must be 1 to 64 lowercase letters, digits and hyphens")
    for field, limit in (("name", MAX_SHORT), ("version", 64), ("summary", MAX_LONG)):
        bounded(mid, field, m.get(field), limit)
    if "author" in m:
        bounded(mid, "author", m["author"], MAX_SHORT)
    for key in ("permissions", "capabilities", "extension_points"):
        at_most(mid, key, m.get(key, []), MAX_LIST)
    for p in m.get("permissions", []):
        if not isinstance(p.get("key"), str) or not SLUG.fullmatch(p["key"]):
            fail(mid, f"permission key {p.get('key')!r} must be 1 to 64 lowercase letters, digits and hyphens")
        bounded(mid, f"permission {p.get('key')} name", p.get("name"), MAX_SHORT)
        bounded(mid, f"permission {p.get('key')} description", p.get("description"), MAX_LONG)
    if len({p.get("key") for p in m.get("permissions", [])}) != len(m.get("permissions", [])):
        fail(mid, "duplicate permission key")
    for c in m.get("capabilities", []):
        bounded(mid, "capability", c, MAX_SHORT)
    seen = set()
    for e in m.get("extension_points", []):
        kind, name = e.get("kind"), e.get("name")
        bounded(mid, "extension point kind", kind, 64)
        bounded(mid, "extension point name", name, MAX_SHORT)
        if "description" in e:
            bounded(mid, f"extension point {name} description", e["description"], MAX_LONG)
        if "permission" in e:
            bounded(mid, f"extension point {name} permission", e["permission"], 64)
        if "command" in e:
            bounded(mid, f"extension point {name} command", e["command"], MAX_SHORT)
        if "language" in e and not (isinstance(e["language"], str) and SLUG.fullmatch(e["language"])):
            fail(mid, f"extension point {name} language must be a lowercase slug")
        if kind in ("command", "slash-command") and isinstance(name, str):
            if len(name.encode()) > MAX_KEYWORD_BYTES or any(c.isspace() or c == "/" for c in name):
                fail(mid, f"{kind} {name!r} must be one keyword of at most {MAX_KEYWORD_BYTES} bytes with no spaces or slashes")
        if kind in ("command", "slash-command", "app", "panel", "canvas-tile"):
            if (kind, str(name).lower()) in seen:
                fail(mid, f"extension point {name} is declared twice for kind {kind}")
            seen.add((kind, str(name).lower()))
    if sum(e.get("kind") == "panel" for e in m.get("extension_points", [])) > MAX_PANELS:
        fail(mid, f"a module may declare at most {MAX_PANELS} panels")
    check_settings(mid, m.get("settings", []))
    at_most(mid, "subscriptions", m.get("subscriptions", []), MAX_SUBSCRIPTIONS)
    at_most(mid, "slots", m.get("slots", []), MAX_SLOTS)
    for slot in m.get("slots", []):
        bounded(mid, "slot name", slot.get("name"), MAX_SLOT_NAME)
        if "title" in slot:
            bounded(mid, "slot title", slot["title"], MAX_SLOT_TITLE)
    at_most(mid, "interceptors", m.get("interceptors", []), MAX_INTERCEPTORS)
    at_most(mid, "permission_hooks", m.get("permission_hooks", []), MAX_PERMISSION_HOOKS)
    at_most(mid, "schedules", m.get("schedules", []), MAX_SCHEDULES)
    for s in m.get("schedules", []):
        if not isinstance(s.get("every_minutes"), int) or s["every_minutes"] not in EVERY_MINUTES:
            fail(mid, f"schedule every_minutes must be {EVERY_MINUTES.start} to {EVERY_MINUTES.stop - 1}")
    hosts = (m.get("network") or {}).get("hosts", [])
    at_most(mid, "network.hosts", hosts, MAX_HOSTS)
    for h in hosts:
        if not isinstance(h, str) or len(h) > MAX_HOST_LEN:
            fail(mid, f"network host {h!r} is over {MAX_HOST_LEN} characters")
    for field in ("purpose", "keeps"):
        if "call_audio" in m:
            value = m["call_audio"].get(field)
            bounded(mid, f"call_audio.{field}", value, CALL_AUDIO_CHARS.stop - 1)
            if isinstance(value, str) and len(value.strip()) < CALL_AUDIO_CHARS.start:
                fail(mid, f"call_audio.{field} must be {CALL_AUDIO_CHARS.start} to {CALL_AUDIO_CHARS.stop - 1} characters")
    if "data" in m:
        check_data(mid, m["data"])


def without_changelog(manifest):
    return {k: v for k, v in manifest.items() if k != "changelog"}


# Kept equal to WHATS_NEW_VERSIONS in web-shared/build/whatsnew.mjs; a unit test compares the two.
BAKED_CHANGELOG_ENTRIES = 3


# Exactly what JavaScript's String.prototype.trim removes, which is not what str.strip removes.
JS_SPACE = "\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff"


def js_trim(text):
    return text.strip(JS_SPACE)


def baked_changelog(manifest):
    """The entries the page bakes in, cleaned the way web-shared/build/whatsnew.mjs cleans them."""
    log = manifest.get("changelog")
    entries = []
    for e in log if isinstance(log, list) else []:
        if not isinstance(e, dict) or not isinstance(e.get("version"), str) or not isinstance(e.get("changes"), list):
            continue
        changes = [js_trim(c) for c in e["changes"] if isinstance(c, str) and js_trim(c)]
        if changes:
            entries.append({"version": e["version"], "changes": changes})
    return entries[:BAKED_CHANGELOG_ENTRIES]


index = json.loads((root / "index.json").read_text())
listed = {}
for row in index["modules"]:
    if row["id"] in listed:
        fail(row["id"], "is listed in index.json more than once")
    listed[row["id"]] = row
on_disk = {p.parent.name for p in (root / "modules").glob("*/manifest.json") if p.parent.name != "_template"}
for missing in sorted(on_disk - listed.keys()):
    fail(missing, "has a manifest but no index.json row")
for ghost in sorted(listed.keys() - on_disk):
    fail(ghost, "is in index.json but has no manifest")

for mid in sorted(on_disk & listed.keys()):
    m = json.loads((root / "modules" / mid / "manifest.json").read_text())
    row = listed[mid]
    for key in ("name", "version", "summary"):
        if m.get(key) != row.get(key):
            fail(mid, f"index.json {key} differs from the manifest")
    ref = row.get("ref")
    if ref is not None and not (isinstance(ref, str) and COMMIT_SHA.fullmatch(ref)):
        fail(mid, f"index.json ref {ref!r} is not a 40-character commit sha; a tag or branch can move after review")
    version = m.get("version")
    if not (is_plain_segment(version) and VERSION_CHARS.fullmatch(version)):
        fail(mid, f"version {version!r} is not a plain path segment (letters, digits and . + -), so the artifact path would leave the module's directory")
        continue
    if m["id"] != mid:
        fail(mid, "manifest id does not match its directory")
    if is_connector(m):
        check_connector(mid, m)
    elif "artifact" not in m:
        fail(mid, "has no artifact; only a \"provider\": \"connector\" manifest may leave it out")
    else:
        if not is_plain_relative_path(m["artifact"]["path"]):
            fail(mid, f"artifact path {m['artifact']['path']!r} is not made of plain path segments")
            continue
        wasm = root / m["artifact"]["path"]
        expected_path = f"modules/{mid}/{m['version']}/module.wasm"
        if m["artifact"]["path"] != expected_path:
            fail(mid, f"artifact path {m['artifact']['path']} is not {expected_path}, so version {m['version']} would ship another version's wasm")
        if not wasm.is_file():
            fail(mid, f"artifact {m['artifact']['path']} is missing")
        elif hashlib.sha256(wasm.read_bytes()).hexdigest() != m["artifact"]["sha256"]:
            fail(mid, "artifact sha256 does not match the pinned value")
    check_web_app(mid, m)
    keys = {p["key"] for p in m.get("permissions", [])}
    names = {e["name"] for e in m["extension_points"] if e["kind"] == "command"}
    for e in m["extension_points"]:
        if e.get("permission") not in keys:
            fail(mid, f"extension point {e['name']} uses an undeclared permission")
        if e["kind"] in ("slash-command", "code-block-runner", "app", "canvas-tile") and e.get("command") not in names:
            fail(mid, f"extension point {e['name']} runs an undeclared command")
        if e["kind"] == "canvas-tile" and m.get("addon_api", 0) < 6:
            fail(mid, f"canvas tile {e['name']} needs \"addon_api\": 6, or a server refuses the install")
    check_changelog(mid, m)
    check_limits(mid, m)


def at_base(ref, path):
    done = subprocess.run(["git", "show", f"{ref}:{path}"], cwd=root, capture_output=True)
    return done.stdout if done.returncode == 0 else None


def check_against_base(ref):
    listing = subprocess.run(["git", "ls-tree", "-r", "--name-only", ref, "modules/"], cwd=root, capture_output=True, text=True, check=True)
    for path in listing.stdout.split():
        parts = path.split("/")
        if len(parts) == 4 and parts[3] in ("module.wasm", "app.html") and parts[1] != "_template":
            now = root / path
            if not now.is_file():
                fail(parts[1], f"{path} was published and is now gone")
            elif now.read_bytes() != at_base(ref, path):
                fail(parts[1], f"{path} changed after it was published; ship a new version instead")
        if len(parts) == 3 and parts[2] == "manifest.json" and parts[1] != "_template":
            old = json.loads(at_base(ref, path))
            now = root / path
            # Release notes are read fresh from the registry, so editing only them needs no bump, unless the page bakes them in.
            if now.is_file() and without_changelog(json.loads(now.read_text())) != without_changelog(old) and json.loads(now.read_text())["version"] == old["version"]:
                fail(parts[1], f"manifest changed but version {old['version']} did not")
            elif now.is_file() and "web_app" in old and json.loads(now.read_text())["version"] == old["version"] and baked_changelog(json.loads(now.read_text())) != baked_changelog(old):
                fail(parts[1], f"the newest {BAKED_CHANGELOG_ENTRIES} changelog entries are built into the page's What's new note, so editing one needs a new version, but version {old['version']} did not change")


if "--base" in sys.argv:
    check_against_base(sys.argv[sys.argv.index("--base") + 1])

for p in problems:
    print(p, file=sys.stderr)
sys.exit(1 if problems else 0)
