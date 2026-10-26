#!/usr/bin/env python3
"""Check a plan-question-tree questionnaire and write it as one self-contained HTML page.

    build.py questions.json [out.html] [--title "Plan name"] [--repo path] [--no-files]

The page goes beside the input as <name>.html unless out.html is given.
A part of a question's "background" code may give {"file", "lines"} instead of "code"; the code is then read from --repo (default: the
current directory) and the build fails if the file or the lines are missing. The text of every such file is embedded as "files" so
the page can expand the lines between the excerpts; --no-files leaves it out (the page then says the lines are not in its data).
"""
import argparse
import hashlib
import html
import json
import re
import subprocess
import sys
from pathlib import Path

TERM = r"Q[1-9]\d*\s*=\s*[A-Z]"
CONDITION = re.compile(rf"^{TERM}(\s+and\s+{TERM})*(\s+or\s+{TERM}(\s+and\s+{TERM})*)*$")
TERM_PARTS = re.compile(r"(Q[1-9]\d*)\s*=\s*([A-Z])")


def check(data):
    errors = []
    if not isinstance(data, dict) or not isinstance(data.get("questions"), list) or not data["questions"]:
        return ['top level must be an object with a non-empty "questions" list']
    if "facts" in data and not isinstance(data["facts"], str):
        errors.append('"facts" must be a string')

    option_counts = {}
    for n, q in enumerate(data["questions"], 1):
        where = f"question #{n}"
        if not isinstance(q, dict):
            errors.append(f"{where}: must be an object")
            continue
        qid = q.get("id")
        if not isinstance(qid, str) or not re.fullmatch(r"Q[1-9]\d*", qid):
            errors.append(f'{where}: "id" must look like Q1')
            continue
        where = qid
        if qid in option_counts:
            errors.append(f"{where}: id used twice")
        if not isinstance(q.get("question"), str) or not q["question"].strip():
            errors.append(f'{where}: "question" must be a non-empty string')

        options = q.get("options", [])
        if not isinstance(options, list) or len(options) == 1:
            errors.append(f'{where}: "options" must be empty (yes/no) or hold at least 2 options')
            options = []
        for i, o in enumerate(options):
            ok = isinstance(o, dict) and all(isinstance(o.get(k), str) and o[k].strip() for k in ("title", "text"))
            if not ok:
                errors.append(f'{where}: option {chr(65 + i)} needs a non-empty "title" and "text"')
        count = len(options) or 2
        option_counts[qid] = count
        if "background" in q:
            errors += check_background(qid, q["background"], count)

        if "recommended" in q:
            rec = q["recommended"]
            letter = rec.get("option") if isinstance(rec, dict) else None
            if not (isinstance(letter, str) and len(letter) == 1 and "A" <= letter < chr(65 + count)):
                errors.append(f'{where}: recommended.option must be one of the {count} option letters')
            if not isinstance(rec, dict) or not isinstance(rec.get("reason"), str) or not rec["reason"].strip():
                errors.append(f'{where}: "recommended" needs a non-empty "reason"')

        cond = q.get("condition")
        if cond == "always":
            continue
        if not isinstance(cond, str) or not CONDITION.match(cond):
            errors.append(f'{where}: condition "{cond}" must be "always" or terms like "Q3 = A and Q5 = B"')
            continue
        for ref, letter in TERM_PARTS.findall(cond):
            if ref not in option_counts or ref == qid:
                errors.append(f"{where}: condition refers to {ref}, which is not an earlier question")
            elif ord(letter) - 65 >= option_counts[ref]:
                errors.append(f"{where}: condition uses {ref} = {letter}, but {ref} has {option_counts[ref]} options")

    if not any(isinstance(q, dict) and q.get("condition") == "always" for q in data["questions"]):
        errors.append('at least one question needs the condition "always"')
    return errors


KINDS = ("existing", "sketch", "none")
LINES = re.compile(r"^\d+(-\d+)?$")


def _text(v):
    return isinstance(v, str) and v.strip() != ""


def check_background(where, bg, option_count):
    errors = []
    if not isinstance(bg, dict):
        return [f'{where}: "background" must be an object']
    for key in bg:
        if key not in ("terms", "why", "code"):
            errors.append(f'{where}: background has an unknown field "{key}"')
    terms = bg.get("terms", [])
    if not isinstance(terms, list):
        errors.append(f'{where}: background.terms must be a list')
        terms = []
    for i, t in enumerate(terms, 1):
        if not (isinstance(t, dict) and _text(t.get("term")) and _text(t.get("definition"))):
            errors.append(f'{where}: background.terms #{i} needs a "term" and a "definition"')
        elif "example" in t and not _text(t["example"]):
            errors.append(f'{where}: background.terms #{i} "example" must be non-empty text when present')
        elif "short" in t and not _text(t["short"]):
            errors.append(f'{where}: background.terms #{i} "short" must be non-empty text when present')
        elif "match" in t and not _text(t["match"]):
            errors.append(f'{where}: background.terms #{i} "match" must be non-empty text when present')
    if "why" in bg and not _text(bg["why"]):
        errors.append(f'{where}: background.why must be non-empty text when present')
    code = bg.get("code", [])
    if not isinstance(code, list):
        return errors + [f'{where}: background.code must be a list']
    seen = set()
    for i, s in enumerate(code, 1):
        at = f'{where}: background.code #{i}'
        if not isinstance(s, dict):
            errors.append(f'{at} must be an object')
            continue
        n = s.get("n")
        if not isinstance(n, int) or isinstance(n, bool) or n < 1:
            errors.append(f'{at}: "n" must be a whole number from 1')
        elif n in seen:
            errors.append(f'{at}: "n" {n} used twice')
        else:
            seen.add(n)
        if not _text(s.get("reason")):
            errors.append(f'{at}: needs a one-line "reason"')
        kind = s.get("kind")
        if kind not in KINDS:
            errors.append(f'{at}: "kind" must be one of {", ".join(KINDS)}')
        opt = s.get("option")
        if opt is not None and not (isinstance(opt, str) and len(opt) == 1 and "A" <= opt < chr(65 + option_count)):
            errors.append(f'{at}: "option" must be one of the {option_count} option letters')
        parts = s.get("parts", [])
        if not isinstance(parts, list):
            errors.append(f'{at}: "parts" must be a list')
            continue
        if kind == "none" and parts:
            errors.append(f'{at}: kind "none" must have no parts')
        if kind in ("existing", "sketch") and not parts:
            errors.append(f'{at}: kind "{kind}" needs at least one part')
        for j, p in enumerate(parts, 1):
            if not isinstance(p, dict):
                errors.append(f'{at}: part {j} must be an object')
                continue
            if kind == "existing" and not _text(p.get("file")):
                errors.append(f'{at}: part {j} of an existing snippet needs a "file"')
            if "lines" in p and not (isinstance(p["lines"], str) and LINES.match(p["lines"])):
                errors.append(f'{at}: part {j} "lines" must look like 38-54 or 83')
            if "code" in p and not _text(p["code"]):
                errors.append(f'{at}: part {j} "code" must be non-empty text when present')
            elif "code" not in p and not (kind == "existing" and _text(p.get("file")) and "lines" in p):
                errors.append(f'{at}: part {j} needs "code", or a "file" and "lines" to read it from')
    return errors


LITERALS = re.compile(r"\"(?:[^\"\\\n]|\\.)*\"|'(?:[^'\\\n]|\\.)*'|`[^`]*`|//[^\n]*")


def cuts_a_statement(code):
    """True when the brackets in code do not close, which means a range that starts or stops inside a statement."""
    bare = LITERALS.sub("", code)
    return any(bare.count(o) != bare.count(c) for o, c in ("()", "{}", "[]"))


def collect_files(data, repo):
    """The full text of every repo file that an existing excerpt cites with lines, as [{"file", "lines"}]."""
    root = repo.resolve()
    found = {}
    for q in data["questions"]:
        for s in (q.get("background") or {}).get("code", []):
            for p in s["parts"]:
                f = p.get("file")
                if s["kind"] != "existing" or not f or "lines" not in p or f in found:
                    continue
                path = (root / f).resolve()
                try:
                    ok = root in path.parents
                    found[f] = path.read_text(encoding="utf-8").split("\n") if ok else None
                except (OSError, UnicodeDecodeError):
                    found[f] = None
                if found[f] and found[f][-1] == "":
                    found[f].pop()
    return [{"file": f, "lines": ls} for f, ls in found.items() if ls]


def resolve_code(data, repo, warnings=None):
    """Fill in "code" for every part that points at a file and lines. Returns the error list; unbalanced ranges go to warnings."""
    errors = []
    root = repo.resolve()
    cache = {}
    for q in data["questions"]:
        for s in (q.get("background") or {}).get("code", []):
            for j, p in enumerate(s["parts"], 1):
                if "code" in p:
                    continue
                at = f'{q["id"]}: background.code #{s["n"]} part {j}'
                path = (root / p["file"]).resolve()
                if root not in path.parents:
                    errors.append(f'{at}: "{p["file"]}" is outside {root}')
                    continue
                if path not in cache:
                    try:
                        cache[path] = path.read_text(encoding="utf-8").split("\n")
                    except (OSError, UnicodeDecodeError) as e:
                        cache[path] = e
                text = cache[path]
                if isinstance(text, Exception):
                    errors.append(f'{at}: cannot read {p["file"]} under {root} ({text.__class__.__name__})')
                    continue
                first, _, last = p["lines"].partition("-")
                first, last = int(first), int(last or first)
                count = len(text) - 1 if text and text[-1] == "" else len(text)
                if not 1 <= first <= last <= count:
                    errors.append(f'{at}: lines {p["lines"]} are outside {p["file"]}, which has {count} lines')
                    continue
                p["code"] = "\n".join(text[first - 1:last])
                if not p["code"].strip():
                    errors.append(f'{at}: lines {p["lines"]} of {p["file"]} are blank')
                elif warnings is not None and cuts_a_statement(p["code"]):
                    warnings.append(f'{at}: {p["file"]} lines {p["lines"]} have brackets that do not close, so the range probably starts or stops inside a statement')
    return errors


def repo_revision(repo):
    try:
        out = subprocess.run(["git", "-C", str(repo), "rev-parse", "--short", "HEAD"], capture_output=True, text=True, timeout=10)
    except (OSError, subprocess.SubprocessError):
        return ""
    return out.stdout.strip() if out.returncode == 0 else ""


def has_code(data):
    return any(s.get("parts") for q in data["questions"] for s in (q.get("background") or {}).get("code", []))


def script_json(value):
    return json.dumps(value, ensure_ascii=False).replace("</", "<\\/").replace("<!--", "<\\!--")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("questions", type=Path)
    ap.add_argument("output", type=Path, nargs="?")
    ap.add_argument("--title", help="plan name shown in the header and the copied answers")
    ap.add_argument("--no-files", action="store_true", help="do not embed the text of cited files")
    ap.add_argument("--repo", type=Path, default=Path("."), help="repository that code references (file + lines) are read from")
    args = ap.parse_args()

    try:
        data = json.loads(args.questions.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as e:
        sys.exit(f"{args.questions}: {e}")

    errors = check(data)
    if errors:
        sys.exit("\n".join([f"{args.questions} is not a valid questionnaire:"] + [f"- {e}" for e in errors]))

    warnings = []
    errors = resolve_code(data, args.repo, warnings)
    if errors:
        sys.exit("\n".join([f"{args.questions} points at code that cannot be read:"] + [f"- {e}" for e in errors]))
    if any("background" in q for q in data["questions"]) and has_code(data):
        if not args.no_files:
            files = collect_files(data, args.repo)
            if files:
                data["files"] = files
        rev = repo_revision(args.repo)
        if rev:
            data["codeRevision"] = rev

    title = args.title or args.questions.resolve().parent.name
    page = dict(data, title=title)
    digest = hashlib.sha256(json.dumps(data, sort_keys=True).encode()).hexdigest()[:12]
    here = Path(__file__).parent
    part = lambda name: (here / name).read_text(encoding="utf-8")
    hljs = "<script>" + part("vendor/highlight.min.js") + "</script>" if has_code(data) else ""
    fills = {"TITLE": html.escape(title), "HASH": digest, "DATA": script_json(page), "BG_CSS": part("background/bg.css"),
             "BG_HEAD": part("background/bg_head.js"), "BG_VIEW": part("background/bg_view.js"), "BG_HLJS": hljs}

    template = part("template.html")
    out = re.sub(r"__(TITLE|HASH|DATA|BG_CSS|BG_HEAD|BG_VIEW|BG_HLJS)__", lambda m: fills[m.group(1)], template)

    target = args.output or args.questions.with_suffix(".html")
    target.write_text(out, encoding="utf-8")
    for w in warnings:
        print(f"warning: {w}", file=sys.stderr)
    print(f"{target}  ({len(data['questions'])} questions, {len(out) // 1024} KB)")


if __name__ == "__main__":
    main()
