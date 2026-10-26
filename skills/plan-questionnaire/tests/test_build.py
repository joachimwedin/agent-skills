"""Build tests: python3 -I tests/test_build.py  (run from anywhere)."""
import json
import re
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
BUILD = HERE.parent / "build.py"


def question(code_parts, kind="existing"):
    return {"questions": [{"id": "Q1", "condition": "always", "question": "Which one?",
        "options": [{"title": "One", "text": "First."}, {"title": "Two", "text": "Second."}],
        "background": {"code": [{"n": 1, "reason": "Why.", "kind": kind, "parts": code_parts}]}}]}


class Build(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        (self.dir / "repo" / "src").mkdir(parents=True)
        (self.dir / "repo" / "src" / "a.ts").write_text("line1\nline2\nline3\nline4\n")

    def tearDown(self):
        self.tmp.cleanup()

    def run_build(self, data, *extra):
        src = self.dir / "q.json"
        src.write_text(json.dumps(data))
        out = self.dir / "q.html"
        r = subprocess.run([sys.executable, "-I", str(BUILD), str(src), str(out), "--title", "T", "--repo", str(self.dir / "repo"), *extra],
                           capture_output=True, text=True)
        return r, out

    def page_data(self, out):
        return json.loads(re.search(r"const DATA = (.*?);\nconst STORE", out.read_text(), re.S).group(1).replace("<\\/", "</"))

    def test_lines_are_read_from_the_repo(self):
        r, out = self.run_build(question([{"file": "src/a.ts", "lines": "2-3"}]))
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(self.page_data(out)["questions"][0]["background"]["code"][0]["parts"][0]["code"], "line2\nline3")

    def test_single_line(self):
        r, out = self.run_build(question([{"file": "src/a.ts", "lines": "4"}]))
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(self.page_data(out)["questions"][0]["background"]["code"][0]["parts"][0]["code"], "line4")

    def test_lines_past_the_end_fail(self):
        r, _ = self.run_build(question([{"file": "src/a.ts", "lines": "3-9"}]))
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("outside src/a.ts, which has 4 lines", r.stderr)

    def test_range_that_cuts_a_statement_warns(self):
        (self.dir / "repo" / "src" / "b.ts").write_text("function f() {\n  g();\n}\n")
        r, _ = self.run_build(question([{"file": "src/b.ts", "lines": "1-2"}]))
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("warning:", r.stderr)
        r, _ = self.run_build(question([{"file": "src/b.ts", "lines": "1-3"}]))
        self.assertNotIn("warning:", r.stderr)

    def test_cited_files_are_embedded_for_expanding_hidden_lines(self):
        r, out = self.run_build(question([{"file": "src/a.ts", "lines": "2-3"}]))
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertEqual(self.page_data(out)["files"], [{"file": "src/a.ts", "lines": ["line1", "line2", "line3", "line4"]}])

    def test_no_files_leaves_them_out(self):
        r, out = self.run_build(question([{"file": "src/a.ts", "lines": "2-3"}]), "--no-files")
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertNotIn("files", self.page_data(out))

    def test_missing_file_fails(self):
        r, _ = self.run_build(question([{"file": "src/none.ts", "lines": "1"}]))
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("cannot read src/none.ts", r.stderr)

    def test_path_outside_the_repo_fails(self):
        (self.dir / "secret.txt").write_text("x\n")
        r, _ = self.run_build(question([{"file": "../secret.txt", "lines": "1"}]))
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("is outside", r.stderr)

    def test_existing_part_needs_file_and_lines_or_code(self):
        r, _ = self.run_build(question([{"file": "src/a.ts"}]))
        self.assertNotEqual(r.returncode, 0)
        self.assertIn('needs "code", or a "file" and "lines"', r.stderr)

    def test_sketch_keeps_inline_code(self):
        r, out = self.run_build(question([{"code": "const x = 1;"}], kind="sketch"))
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("11.12.0", out.read_text())

    def test_inline_code_still_allowed(self):
        r, _ = self.run_build(question([{"file": "src/a.ts", "code": "pasted"}]))
        self.assertEqual(r.returncode, 0, r.stderr)

    def test_page_without_code_does_not_carry_highlight_js(self):
        data = question([], kind="none")
        r, out = self.run_build(data)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertNotIn("11.12.0", out.read_text())

    def test_unknown_background_field_fails(self):
        data = question([{"code": "x"}], kind="sketch")
        data["questions"][0]["background"]["extra"] = 1
        r, _ = self.run_build(data)
        self.assertIn('unknown field "extra"', r.stderr)

    def test_questionnaire_without_background_is_unchanged(self):
        data = json.loads((HERE / "fixtures" / "plain.json").read_text())
        r, out = self.run_build(data)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertNotIn("codeRevision", self.page_data(out))


if __name__ == "__main__":
    unittest.main()
