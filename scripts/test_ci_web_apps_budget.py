#!/usr/bin/env python3
"""The web-apps job runs every game's suite one after another, so its time limit must leave room on a slow runner.

Run from the repo root: python3 -m unittest discover -s scripts -p 'test_*.py'
"""
import pathlib
import re
import unittest

ci = pathlib.Path(__file__).resolve().parent.parent / ".github" / "workflows" / "ci.yml"
MIN_MINUTES = 25


def web_apps_timeout():
    job = re.search(r"^  web-apps:\n(.*?)(?=^  \S)", ci.read_text(), re.S | re.M).group(1)
    return int(re.search(r"timeout-minutes:\s*(\d+)", job).group(1))


class WebAppsBudget(unittest.TestCase):
    def test_limit_leaves_room_for_a_slow_runner(self):
        self.assertGreaterEqual(web_apps_timeout(), MIN_MINUTES)


if __name__ == "__main__":
    unittest.main()
