#!/usr/bin/env python3
"""Unit tests for check-catalogue.py, run against a throwaway copy of the repo layout.

Run from the repo root: python3 -m unittest discover -s scripts -p 'test_*.py'
SCRIPTS_DIR points the tests at another copy of the scripts, for mutation checks.
"""
import json
import os
import pathlib
import re
import hashlib
import shutil
import subprocess
import sys
import tempfile
import unittest

from fixture_repo import Repo

scripts = pathlib.Path(os.environ.get("SCRIPTS_DIR", pathlib.Path(__file__).resolve().parent))
repo = pathlib.Path(__file__).resolve().parent.parent


class CatalogueTest(unittest.TestCase):
    def setUp(self):
        self.tmp = pathlib.Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.tmp)
        (self.tmp / "scripts").mkdir()
        shutil.copy(scripts / "check-catalogue.py", self.tmp / "scripts")
        shutil.copy(repo / "index.json", self.tmp)
        for source in sorted((repo / "modules").glob("*/manifest.json")):
            target = self.tmp / "modules" / source.parent.name
            target.mkdir(parents=True)
            shutil.copy(source, target)
            for version in source.parent.iterdir():
                if version.is_dir() and version.name[0].isdigit():
                    (target / version.name).symlink_to(version)
            if (source.parent / "README.md").is_file():
                shutil.copy(source.parent / "README.md", target)

    def run_check(self):
        return subprocess.run([sys.executable, str(self.tmp / "scripts" / "check-catalogue.py")], capture_output=True, text=True)

    def edit_manifest(self, module, change):
        path = self.tmp / "modules" / module / "manifest.json"
        manifest = json.loads(path.read_text())
        change(manifest)
        path.write_text(json.dumps(manifest))

    def test_the_repo_as_it_stands_passes(self):
        done = self.run_check()
        self.assertEqual(done.returncode, 0, done.stderr)

    def set_ref(self, ref):
        index = json.loads((self.tmp / "index.json").read_text())
        index["modules"][0]["ref"] = ref
        (self.tmp / "index.json").write_text(json.dumps(index))

    def test_an_index_ref_must_be_a_commit_sha(self):
        self.set_ref("3f9c1c0b1a2d4e5f60718293a4b5c6d7e8f90a1b")
        self.assertEqual(self.run_check().returncode, 0)
        for bad in ("dice-v0.3.3", "v1.2", "main", "3f9c1c0", "3F9C1C0B1A2D4E5F60718293A4B5C6D7E8F90A1B", "../main", "a/b", "", 7):
            self.set_ref(bad)
            done = self.run_check()
            self.assertEqual(done.returncode, 1, repr(bad))
            self.assertIn("is not a 40-character commit sha", done.stderr)

    def set_version(self, version):
        def bump(manifest):
            manifest["version"] = version
            manifest["artifact"]["path"] = f"modules/table/{version}/module.wasm"
            manifest["changelog"] = [{"version": version, "changes": ["x"]}]

        self.edit_manifest("table", bump)
        index = json.loads((self.tmp / "index.json").read_text())
        for row in index["modules"]:
            if row["id"] == "table":
                row["version"] = version
        (self.tmp / "index.json").write_text(json.dumps(index))

    def test_a_version_that_is_not_a_plain_path_segment_is_refused(self):
        for bad in ("../../x", "..", ".", "1.0/2", "1.0 0", "1.0\\n", "", "1.0@x"):
            self.set_version(bad)
            done = self.run_check()
            self.assertEqual(done.returncode, 1, repr(bad))
            self.assertIn("version", done.stderr)
            self.assertIn("plain path segment", done.stderr)

    def test_an_artifact_path_must_be_plain_segments(self):
        self.edit_manifest("table", lambda m: m["artifact"].update(path="modules/table/../table/0.1.0/module.wasm"))
        done = self.run_check()
        self.assertEqual(done.returncode, 1)
        self.assertIn("plain path segments", done.stderr)

    def test_a_duplicated_index_row_is_refused(self):
        index = json.loads((self.tmp / "index.json").read_text())
        index["modules"].append(dict(index["modules"][0], version="9.9.9"))
        (self.tmp / "index.json").write_text(json.dumps(index))
        done = self.run_check()
        self.assertEqual(done.returncode, 1)
        self.assertIn("more than once", done.stderr)

    def test_a_version_bump_that_keeps_the_old_artifact_path_is_refused(self):
        def bump(manifest):
            manifest["version"] = "9.9.9"

        self.edit_manifest("table", bump)
        index = json.loads((self.tmp / "index.json").read_text())
        for row in index["modules"]:
            if row["id"] == "table":
                row["version"] = "9.9.9"
        (self.tmp / "index.json").write_text(json.dumps(index))
        done = self.run_check()
        self.assertEqual(done.returncode, 1)
        self.assertIn("another version's wasm", done.stderr)

    def test_a_canvas_tile_needs_level_six_and_a_declared_command(self):
        def tile(command, level):
            def change(manifest):
                manifest["extension_points"].append({"kind": "canvas-tile", "name": "T", "permission": manifest["permissions"][0]["key"], "command": command})
                manifest["addon_api"] = level
            return change

        self.edit_manifest("table", tile("nope", 6))
        done = self.run_check()
        self.assertEqual(done.returncode, 1)
        self.assertIn("runs an undeclared command", done.stderr)

    def test_a_canvas_tile_below_level_six_is_refused(self):
        def low(manifest):
            manifest["addon_api"] = 5

        self.edit_manifest("tic-tac-toe", low)
        done = self.run_check()
        self.assertEqual(done.returncode, 1)
        self.assertIn("needs \"addon_api\": 6", done.stderr)

    def test_a_changelog_whose_newest_entry_is_another_version_is_refused(self):
        def stale(manifest):
            manifest["changelog"] = [{"version": "0.0.1", "changes": ["old"]}]

        self.edit_manifest("table", stale)
        done = self.run_check()
        self.assertEqual(done.returncode, 1)
        self.assertIn("newest changelog entry", done.stderr)

    def test_a_changelog_line_with_a_hidden_character_is_refused(self):
        def hidden(manifest):
            manifest["changelog"][0]["changes"] = ["a\u202eb"]

        self.edit_manifest("table", hidden)
        done = self.run_check()
        self.assertEqual(done.returncode, 1)
        self.assertIn("hidden characters", done.stderr)

    # A web app page is pinned by sha256 like the wasm.
    def refused_arena(self, change, message):
        self.edit_manifest("low-poly-arena", change)
        done = self.run_check()
        self.assertEqual(done.returncode, 1, done.stderr)
        self.assertIn(message, done.stderr)

    def test_a_pinned_web_app_passes(self):
        manifest = json.loads((self.tmp / "modules" / "low-poly-arena" / "manifest.json").read_text())
        self.assertIn("web_app", manifest)
        self.assertEqual(self.run_check().returncode, 0)

    def test_a_web_app_page_that_does_not_match_its_pin_is_refused(self):
        self.refused_arena(lambda m: m["web_app"]["artifact"].update(sha256="0" * 64), "web_app artifact sha256 does not match")

    def arena_dir(self):
        arena = self.tmp / "modules" / "low-poly-arena"
        return arena / json.loads((arena / "manifest.json").read_text())["version"]

    def test_a_web_app_page_that_changed_on_disk_is_refused(self):
        page = self.arena_dir() / "app.html"
        real = page.resolve()
        (self.arena_dir()).unlink()
        copy = self.arena_dir()
        copy.mkdir()
        shutil.copy(real.parent / "module.wasm", copy)
        (copy / "app.html").write_bytes(real.read_bytes() + b"<!-- x -->")
        done = self.run_check()
        self.assertEqual(done.returncode, 1)
        self.assertIn("web_app artifact sha256 does not match", done.stderr)

    def test_a_missing_web_app_page_is_refused(self):
        (self.arena_dir()).unlink()
        done = self.run_check()
        self.assertEqual(done.returncode, 1)
        self.assertIn("is missing", done.stderr)

    def test_a_web_app_page_must_sit_at_the_versioned_path(self):
        self.refused_arena(lambda m: m["web_app"]["artifact"].update(path="modules/low-poly-arena/0.0.9/app.html"), "another version's page")

    def test_a_web_app_block_needs_its_capability(self):
        self.refused_arena(lambda m: m.update(capabilities=["command.register"]), "does not declare the web.app capability")

    def test_the_capability_needs_its_web_app_block(self):
        self.refused_arena(lambda m: m.pop("web_app"), "declares web.app but has no web_app block")

    def test_a_web_app_needs_level_eight_a_short_title_a_declared_permission_and_sane_players(self):
        self.refused_arena(lambda m: m.update(addon_api=7), "needs \"addon_api\": 8")
        self.refused_arena(lambda m: m["web_app"].update(title="x" * 41), "web_app.title")
        self.refused_arena(lambda m: m["web_app"].update(title=""), "web_app.title")
        self.refused_arena(lambda m: m["web_app"].update(permission="nope"), "web_app.permission")
        for bad in (0, 33, True, "12"):
            self.refused_arena(lambda m, b=bad: m["web_app"].update(max_players=b), "web_app.max_players")

    def test_a_web_app_pin_must_be_lowercase_hex(self):
        self.refused_arena(lambda m: m["web_app"]["artifact"].update(sha256="ABC"), "not 64 lowercase hex")

    # A connector has no wasm to pin, so it is held to what a connector may declare instead.
    def refused(self, change, message):
        self.edit_manifest("pelican", change)
        done = self.run_check()
        self.assertEqual(done.returncode, 1, done.stderr)
        self.assertIn(message, done.stderr)

    def test_a_published_connector_needs_no_artifact(self):
        manifest = json.loads((self.tmp / "modules" / "pelican" / "manifest.json").read_text())
        self.assertNotIn("artifact", manifest)
        self.assertEqual(self.run_check().returncode, 0)

    def test_a_connector_below_level_seven_is_refused(self):
        self.refused(lambda m: m.update(addon_api=6), "needs \"addon_api\": 7")

    def test_a_connector_that_declares_a_sandbox_is_refused(self):
        self.refused(lambda m: m.update(artifact={"path": "x", "sha256": "0" * 64}), "declares no artifact")
        self.refused(lambda m: m.update(capabilities=["net.fetch"]), "declares no capabilities")

    def test_a_connector_extension_point_must_be_one_it_may_declare(self):
        self.refused(lambda m: m["extension_points"].append({"kind": "app", "name": "A", "permission": "view", "command": "servers"}), "which a connector cannot declare")

    def test_a_connector_still_needs_declared_permissions_and_commands(self):
        self.refused(lambda m: m["extension_points"].append({"kind": "panel", "name": "P", "permission": "nope", "command": "servers"}), "uses an undeclared permission")
        self.refused(lambda m: m["extension_points"].append({"kind": "slash-command", "name": "x", "permission": "view", "command": "nope"}), "runs an undeclared command")

    def test_connector_permissions_must_be_named_once_each(self):
        self.refused(lambda m: m["connector"].update(permissions=[]), "connector.permissions")
        self.refused(lambda m: m["connector"].update(permissions=["view_channel", "view_channel"]), "connector.permissions")
        self.refused(lambda m: m["connector"].update(permissions=["VIEW"]), "connector.permissions")

    def test_a_host_run_image_must_be_pinned_by_digest(self):
        self.refused(lambda m: m["connector"].update(host_run={"image": "ghcr.io/slim-m-org/pelican:latest"}), "never a tag")
        self.edit_manifest("pelican", lambda m: m["connector"].update(host_run={"image": "ghcr.io/slim-m-org/pelican@sha256:" + "a" * 64}))
        self.assertEqual(self.run_check().returncode, 0)

    def test_a_secret_setting_takes_no_hosts(self):
        self.refused(lambda m: m["settings"][1].update(hosts=["panel.example"]), "takes no hosts")

    def test_a_connector_without_a_readme_is_refused(self):
        (self.tmp / "modules" / "pelican" / "README.md").unlink()
        done = self.run_check()
        self.assertEqual(done.returncode, 1)
        self.assertIn("has no README.md", done.stderr)

    def test_a_wasm_module_without_an_artifact_is_reported_not_a_crash(self):
        self.edit_manifest("table", lambda m: m.pop("artifact"))
        done = self.run_check()
        self.assertEqual(done.returncode, 1)
        self.assertIn("has no artifact", done.stderr)
        self.assertNotIn("Traceback", done.stderr)


def sha256(data):
    return hashlib.sha256(data).hexdigest()

    def assert_limit(self, change, message):
        self.edit_manifest("table", change)
        done = self.run_check()
        self.assertEqual(done.returncode, 1, message)
        self.assertIn(message, done.stderr)

    @staticmethod
    def with_data(columns, name="calls"):
        return lambda m: m.update(data={"tables": [{"name": name, "columns": columns}]})

    def test_a_table_with_too_many_columns_is_refused(self):
        columns = [{"name": f"c{i}", "type": "int"} for i in range(17)]
        self.assert_limit(self.with_data(columns), "table calls declares 17 columns; the server allows 1 to 16")
        self.edit_manifest("table", self.with_data(columns[:16]))
        self.assertEqual(self.run_check().returncode, 0, "sixteen is the most the server takes")

    def test_a_data_name_the_server_would_refuse_is_refused(self):
        for name, message in (("Calls", "must be 1 to 32 lowercase"), ("9lives", "must be 1 to 32 lowercase"), ("a" * 33, "must be 1 to 32 lowercase"), ("order", "is reserved by SQLite"), ("sqlite_x", "is reserved by SQLite")):
            self.assert_limit(self.with_data([{"name": name, "type": "int"}]), message)

    def test_a_member_column_must_be_text_and_names_must_be_unique(self):
        self.assert_limit(self.with_data([{"name": "who", "type": "int", "member": True}]), "marks a member id, so it must be text")
        self.assert_limit(self.with_data([{"name": "a", "type": "int"}, {"name": "a", "type": "int"}]), "column a is declared twice in calls")

    def test_too_many_tables_or_a_big_file_cap_is_refused(self):
        def table(i):
            return {"name": f"t{i}", "columns": [{"name": "a", "type": "int"}]}

        self.assert_limit(lambda m: m.update(data={"tables": [table(i) for i in range(9)]}), "data must declare 1 to 8 tables")
        self.assert_limit(lambda m: m.update(data={"max_mb": 65, "tables": [table(0)]}), "data.max_mb must be 1 to 64")

    def test_a_setting_over_the_servers_limits_is_refused(self):
        setting = {"key": "k", "type": "string", "label": "Label", "help": "x" * 140}
        self.edit_manifest("table", lambda m: m.update(settings=[setting]))
        self.assertEqual(self.run_check().returncode, 0, "140 characters of help is allowed")
        self.assert_limit(lambda m: m.update(settings=[{**setting, "help": "x" * 141}]), "setting k help must be 1 to 140 characters")
        self.assert_limit(lambda m: m.update(settings=[{**setting, "label": "x" * 41}]), "setting k label must be 1 to 40 characters")
        self.assert_limit(lambda m: m.update(settings=[{**setting, "key": "Bad-Key"}]), "must be 1 to 64 lowercase letters, digits and underscores")
        self.assert_limit(lambda m: m.update(settings=[setting, setting]), "duplicate setting key k")
        self.assert_limit(lambda m: m.update(settings=[{**setting, "key": f"k{i}"} for i in range(33)]), "settings lists 33 entries; the server allows at most 32")

    def test_choice_limits_are_enforced(self):
        choice = {"key": "k", "type": "choice", "label": "Label", "choices": [{"value": f"v{i}", "label": "L"} for i in range(17)]}
        self.assert_limit(lambda m: m.update(settings=[choice]), "setting k choices lists 17 entries; the server allows at most 16")
        dup = {**choice, "choices": [{"value": "a", "label": "A"}, {"value": "a", "label": "B"}]}
        self.assert_limit(lambda m: m.update(settings=[dup]), "setting k has a duplicate choice value")

    def test_text_fields_are_bounded_and_hidden_characters_refused(self):
        self.assert_limit(lambda m: m.update(summary="x" * 2001), "summary must be 1 to 2000 characters")
        self.assert_limit(lambda m: m.update(name="x" * 201), "name must be 1 to 200 characters")
        self.assert_limit(lambda m: m.update(name="Tab\u202ele"), "name must not contain control or hidden text-direction characters")

    def test_list_and_slug_limits_are_enforced(self):
        self.assert_limit(lambda m: m.update(permissions=[{"key": "Not_A_Slug", "name": "n", "description": "d"}]), "permission key 'Not_A_Slug' must be")
        self.assert_limit(lambda m: m.update(subscriptions=[{"event": "message.created"}] * 9), "subscriptions lists 9 entries; the server allows at most 8")
        self.assert_limit(lambda m: m.update(schedules=[{"command": "c", "every_minutes": 4}]), "schedule every_minutes must be 5 to 10080")
        self.assert_limit(lambda m: m.update(extension_points=[{"kind": "command", "name": "two words", "permission": "p"}]), "must be one keyword")



class AgainstBaseTest(unittest.TestCase):
    """--base REF: what a pull request may not do to a module the base commit already published."""

    def setUp(self):
        self.repo = Repo()
        self.addCleanup(self.repo.cleanup)
        self.repo.write("scripts/check-catalogue.py", (scripts / "check-catalogue.py").read_text())
        self.publish("m", "0.1.0", b"wasm one")
        self.publish("_template", "0.1.0", b"template wasm")
        self.write_index(version="0.1.0")
        self.repo.commit()

    def publish(self, mid, version, wasm, **manifest_extra):
        path = f"modules/{mid}/{version}/module.wasm"
        self.repo.write(path, wasm)
        self.write_manifest(mid, version, wasm, **manifest_extra)

    def write_manifest(self, mid, version, wasm, summary="does a thing", changelog=None):
        manifest = {
            "id": mid, "name": mid, "version": version, "summary": summary,
            "artifact": {"path": f"modules/{mid}/{version}/module.wasm", "sha256": sha256(wasm)},
            "permissions": [{"key": "use", "name": "Use", "description": "Use the module."}],
            "extension_points": [{"kind": "command", "name": "run", "permission": "use"}],
        }
        if changelog is not None:
            manifest["changelog"] = changelog
        self.repo.write(f"modules/{mid}/manifest.json", json.dumps(manifest))

    def write_index(self, version, summary="does a thing"):
        row = {"id": "m", "name": "m", "version": version, "summary": summary}
        self.repo.write("index.json", json.dumps({"modules": [row]}))

    def check(self, *extra):
        return subprocess.run([sys.executable, "scripts/check-catalogue.py", *extra], cwd=self.repo.path, capture_output=True, text=True)

    def check_base(self):
        return self.check("--base", "HEAD")

    def test_nothing_changed_passes(self):
        done = self.check_base()
        self.assertEqual(done.returncode, 0, done.stderr)

    def test_a_published_wasm_that_changes_is_refused(self):
        self.publish("m", "0.1.0", b"wasm two")
        self.assertEqual(self.check().returncode, 0, "the pin follows the new bytes, so only --base can object")
        done = self.check_base()
        self.assertEqual(done.returncode, 1)
        self.assertIn("modules/m/0.1.0/module.wasm changed after it was published", done.stderr)

    def test_a_published_wasm_that_is_deleted_is_refused(self):
        self.repo.remove("modules/m/0.1.0/module.wasm")
        done = self.check_base()
        self.assertEqual(done.returncode, 1)
        self.assertIn("modules/m/0.1.0/module.wasm was published and is now gone", done.stderr)

    def test_a_manifest_edit_that_keeps_the_version_is_refused(self):
        self.write_manifest("m", "0.1.0", b"wasm one", summary="does another thing")
        self.write_index(version="0.1.0", summary="does another thing")
        self.assertEqual(self.check().returncode, 0, "the index follows the manifest, so only --base can object")
        done = self.check_base()
        self.assertEqual(done.returncode, 1)
        self.assertIn("manifest changed but version 0.1.0 did not", done.stderr)

    def test_editing_only_the_changelog_needs_no_version_bump(self):
        self.write_manifest("m", "0.1.0", b"wasm one", changelog=[{"version": "0.1.0", "changes": ["first"]}])
        done = self.check_base()
        self.assertEqual(done.returncode, 0, done.stderr)

    def publish_with_notes(self, web_app, notes):
        self.write_manifest("m", "0.1.0", b"wasm one", changelog=notes)
        if web_app:
            manifest = json.loads((self.repo.path / "modules/m/manifest.json").read_text())
            manifest["web_app"] = {"artifact": {"path": "modules/m/0.1.0/app.html", "sha256": "0" * 64}}
            self.repo.write("modules/m/manifest.json", json.dumps(manifest))
        self.repo.commit()

    def edit_notes(self, notes):
        manifest = json.loads((self.repo.path / "modules/m/manifest.json").read_text())
        manifest["changelog"] = notes
        self.repo.write("modules/m/manifest.json", json.dumps(manifest))

    def notes(self, count, text):
        return [{"version": f"0.1.{n}", "changes": [text if n == count - 1 else "x"]} for n in reversed(range(count))]

    def new_complaints(self, baseline):
        """What the check says now beyond what it said before the edit: the fixture's web_app is not otherwise valid."""
        return set(self.check_base().stderr.splitlines()) - set(baseline.splitlines())

    def edit_and_compare(self, web_app, versions, change):
        self.publish_with_notes(web_app, [{"version": v, "changes": ["x"]} for v in versions])
        baseline = self.check_base().stderr
        self.edit_notes([{"version": v, "changes": change(v)} for v in versions])
        return self.new_complaints(baseline)

    def test_a_notes_edit_on_a_web_app_module_needs_a_version_bump(self):
        added = self.edit_and_compare(True, ("0.1.0",), lambda v: ["reworded"])
        self.assertEqual(len(added), 1, added)
        self.assertIn("built into the page", next(iter(added)))

    def test_the_same_notes_edit_on_a_module_without_a_web_app_passes(self):
        self.assertEqual(self.edit_and_compare(False, ("0.1.0",), lambda v: ["reworded"]), set())

    def test_editing_an_entry_older_than_the_baked_ones_adds_no_complaint(self):
        versions = ("0.1.0", "0.0.9", "0.0.8", "0.0.7", "0.0.6")
        self.assertEqual(self.edit_and_compare(True, versions, lambda v: ["reworded" if v == "0.0.6" else "x"]), set())

    def test_editing_a_baked_entry_that_is_not_the_newest_is_refused(self):
        versions = ("0.1.0", "0.0.9", "0.0.8", "0.0.7")
        added = self.edit_and_compare(True, versions, lambda v: ["reworded" if v == "0.0.8" else "x"])
        self.assertEqual(len(added), 1, added)

    def test_a_change_the_page_would_not_bake_in_is_not_an_edit(self):
        added = self.edit_and_compare(True, ("0.1.0",), lambda v: [" x "])
        self.assertEqual(added, set())

    def test_the_trim_matches_javascripts(self):
        source = (scripts / "check-catalogue.py").read_text()
        namespace = {}
        exec(compile(source[source.index("JS_SPACE ="):source.index("def baked_changelog")], "trim", "exec"), namespace)
        trim = namespace["js_trim"]
        self.assertEqual(trim("\u00a0\ufeff x \u3000\u2028"), "x")
        self.assertEqual(trim("\u200bx\u200b"), "\u200bx\u200b", "a zero width space is not JS whitespace")
        self.assertEqual(trim("\u0085x\u180e"), "\u0085x\u180e", "nor are NEL or the Mongolian vowel separator")

    def test_the_baked_count_matches_the_page_builder(self):
        builder = (pathlib.Path(__file__).resolve().parent.parent / "web-shared/build/whatsnew.mjs").read_text()
        built = int(re.search(r"WHATS_NEW_VERSIONS = (\d+)", builder).group(1))
        source = (scripts / "check-catalogue.py").read_text()
        self.assertEqual(built, int(re.search(r"BAKED_CHANGELOG_ENTRIES = (\d+)", source).group(1)))

    def test_a_new_version_beside_the_published_one_passes(self):
        self.publish("m", "0.2.0", b"wasm two")
        self.write_index(version="0.2.0")
        done = self.check_base()
        self.assertEqual(done.returncode, 0, done.stderr)

    def test_the_template_may_change_freely(self):
        self.publish("_template", "0.1.0", b"another template wasm", summary="reworded")
        done = self.check_base()
        self.assertEqual(done.returncode, 0, done.stderr)


if __name__ == "__main__":
    unittest.main()
