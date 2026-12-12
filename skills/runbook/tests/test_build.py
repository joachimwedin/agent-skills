"""Tests for build.py. Run: python3 -I tests/test_build.py"""
import copy
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
BUILD = HERE.parent / "build.py"
FIXTURE = json.loads((HERE / "fixtures" / "react-setup.json").read_text(encoding="utf-8"))


def build(data):
    with tempfile.TemporaryDirectory() as d:
        src = Path(d) / "plan.json"
        src.write_text(json.dumps(data), encoding="utf-8")
        run = subprocess.run([sys.executable, "-I", str(BUILD), str(src)], capture_output=True, text=True)
        out = src.with_suffix(".html")
        page = out.read_text(encoding="utf-8") if out.exists() else None
        return run, page


def with_step(**fields):
    data = copy.deepcopy(FIXTURE)
    data["PLAN"][0]["steps"][0].update(fields)
    return data


class Build(unittest.TestCase):
    def test_given_the_sample_plan_when_built_then_the_page_holds_its_data_and_title(self):
        run, page = build(FIXTURE)
        self.assertEqual(run.returncode, 0, run.stderr)
        self.assertIn("<title>React repo setup</title>", page)
        self.assertIn('"t": "Check Node and pnpm"', page)
        self.assertEqual(page.count("const PLAN = ["), 1)

    def test_given_text_with_a_closing_script_tag_when_built_then_it_cannot_end_the_script(self):
        run, page = build(with_step(do="Print `</script>` literally."))
        self.assertEqual(run.returncode, 0, run.stderr)
        script = page.split("<script>", 1)[1]
        self.assertIn("<\\/script>", script.split("</script>", 1)[0])

    def test_given_a_title_with_html_characters_when_built_then_the_title_element_is_escaped(self):
        data = copy.deepcopy(FIXTURE)
        data["TITLE"] = "Setup & <deploy>"
        run, page = build(data)
        self.assertEqual(run.returncode, 0, run.stderr)
        self.assertIn("<title>Setup &amp; &lt;deploy&gt;</title>", page)

    def test_given_a_placeholder_in_angle_brackets_when_built_then_it_is_not_taken_for_html(self):
        run, _ = build(with_step(c="gh repo create <repo-name>"))
        self.assertEqual(run.returncode, 0, run.stderr)


class Rejects(unittest.TestCase):
    def assertRejected(self, data, message):
        run, page = build(data)
        self.assertEqual(run.returncode, 1)
        self.assertIn(message, run.stderr)
        self.assertIsNone(page)

    def test_given_an_unknown_role_then_it_is_rejected(self):
        self.assertRejected(with_step(w="bot"), 'must be "agent" or "human"')

    def test_given_a_missing_expect_then_it_is_rejected(self):
        data = copy.deepcopy(FIXTURE)
        del data["PLAN"][0]["steps"][0]["ex"]
        self.assertRejected(data, "step 1.1 ex: must be a non-empty string")

    def test_given_a_numbered_title_then_it_is_rejected(self):
        self.assertRejected(with_step(t="2.3 Add CI"), "ids are generated")

    def test_given_html_in_text_then_it_is_rejected(self):
        self.assertRejected(with_step(do="Run <b>this</b>."), "contains HTML")

    def test_given_two_commands_in_one_string_then_it_is_rejected(self):
        self.assertRejected(with_step(c="cd app\npnpm install"), "one command per entry")

    def test_given_nine_steps_in_a_section_then_it_is_rejected(self):
        data = copy.deepcopy(FIXTURE)
        data["PLAN"][0]["steps"] = [copy.deepcopy(FIXTURE["PLAN"][0]["steps"][0]) for _ in range(9)]
        self.assertRejected(data, "split it into sections of at most 8")

    def test_given_a_section_without_a_summary_then_it_is_rejected(self):
        data = copy.deepcopy(FIXTURE)
        del data["PLAN"][0]["s"]
        self.assertRejected(data, "s: must be a non-empty string")

    def test_given_an_unknown_key_then_it_is_rejected(self):
        self.assertRejected(with_step(id="1.1"), "unknown keys: id")


class Warns(unittest.TestCase):
    def test_given_a_vague_expect_then_it_warns_and_still_builds(self):
        run, page = build(with_step(ex="It works."))
        self.assertEqual(run.returncode, 0, run.stderr)
        self.assertIn('warning: step 1.1 ex: says "it works"', run.stdout)
        self.assertIsNotNone(page)


if __name__ == "__main__":
    unittest.main()
