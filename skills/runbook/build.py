#!/usr/bin/env python3
"""Build a runbook page: check a runbook JSON file and put it into template.html.

Usage: build.py <runbook.json> [<out.html>]

The JSON holds TITLE, LEAD and PLAN in the format SKILL.md describes. Every problem is
listed and nothing is written while any remain. Lines starting with "warning:" do not
stop the build. Prints the page path when done.
"""
import html
import json
import re
import sys
from pathlib import Path

TEMPLATE = Path(__file__).with_name("template.html")
DATA_START = "DATA: replace this with the plan"
DATA_END = "/* " + "=" * 76 + " */"

STEP_KEYS = {"t", "w", "do", "c", "ex", "no"}
REQUIRED_STEP = ("t", "w", "do", "ex", "no")
ROLES = ("agent", "human")
HTML_TAG = re.compile(r"</?(a|b|i|u|em|strong|code|br|p|div|span|ul|ol|li|pre|h[1-6]|img|table|script|style)\b[^>]*>", re.I)
NUMBERED = re.compile(r"^\s*(step\s+)?\d+(\.\d+)*[.):]?\s", re.I)
VAGUE_EXPECT = re.compile(r"\bit works\b", re.I)
VAGUE_FIX = re.compile(r"^\s*try again\.?\s*$", re.I)


def check(data):
    problems, warnings = [], []
    if not isinstance(data, dict):
        return ["the file must hold one object with TITLE, LEAD and PLAN"], warnings
    extra = set(data) - {"TITLE", "LEAD", "PLAN"}
    if extra:
        problems.append(f"unknown top-level keys: {', '.join(sorted(extra))}")
    for key in ("TITLE", "LEAD"):
        text(data.get(key), key, problems, warnings)
    plan = data.get("PLAN")
    if not isinstance(plan, list) or not plan:
        problems.append("PLAN must be a non-empty list of sections")
        return problems, warnings
    for i, sec in enumerate(plan, 1):
        where = f"section {i}"
        if not isinstance(sec, dict):
            problems.append(f"{where}: must be an object with n, s and steps")
            continue
        extra = set(sec) - {"n", "s", "steps"}
        if extra:
            problems.append(f"{where}: unknown keys: {', '.join(sorted(extra))}")
        name = sec.get("n")
        if text(name, f"{where} n", problems, warnings):
            where = f"section {i} ({name})"
            if NUMBERED.match(name):
                problems.append(f"{where}: the name starts with a number; numbers are generated")
            if len(name.split()) > 3:
                warnings.append(f"{where}: the name has more than 3 words")
        summary = sec.get("s")
        if text(summary, f"{where} s", problems, warnings) and len(summary) > 100:
            warnings.append(f"{where} s: the summary is {len(summary)} characters; aim for under 100")
        steps = sec.get("steps")
        if not isinstance(steps, list) or not steps:
            problems.append(f"{where}: steps must be a non-empty list")
            continue
        if len(steps) > 8:
            problems.append(f"{where}: {len(steps)} steps; split it into sections of at most 8")
        for j, step in enumerate(steps, 1):
            check_step(step, f"step {i}.{j}", problems, warnings)
    return problems, warnings


def check_step(step, where, problems, warnings):
    if not isinstance(step, dict):
        problems.append(f"{where}: must be an object")
        return
    extra = set(step) - STEP_KEYS
    if extra:
        problems.append(f"{where}: unknown keys: {', '.join(sorted(extra))}")
    for key in REQUIRED_STEP:
        text(step.get(key), f"{where} {key}", problems, warnings)
    title = step.get("t")
    if isinstance(title, str):
        if NUMBERED.match(title):
            problems.append(f"{where}: the title starts with a number; ids are generated")
        if len(title) > 50:
            warnings.append(f"{where}: the title is {len(title)} characters; aim for under 50")
    if isinstance(step.get("w"), str) and step["w"] not in ROLES:
        problems.append(f"{where} w: must be \"agent\" or \"human\", not \"{step['w']}\"")
    if isinstance(step.get("ex"), str) and VAGUE_EXPECT.search(step["ex"]):
        warnings.append(f"{where} ex: says \"it works\"; name something observable")
    if isinstance(step.get("no"), str) and VAGUE_FIX.match(step["no"]):
        warnings.append(f"{where} no: only says \"try again\"; name the likely failure and its fix")
    if "c" in step:
        cmds = step["c"] if isinstance(step["c"], list) else [step["c"]]
        if not cmds:
            problems.append(f"{where} c: an empty list; leave c out when nothing runs")
        for cmd in cmds:
            if not isinstance(cmd, str) or not cmd.strip():
                problems.append(f"{where} c: every command must be a non-empty string")
            elif "\n" in cmd:
                problems.append(f"{where} c: one command per entry; split the lines into a list")


def text(value, where, problems, warnings):
    if not isinstance(value, str) or not value.strip():
        problems.append(f"{where}: must be a non-empty string")
        return False
    if HTML_TAG.search(re.sub(r"`[^`]*`", "", value)):
        problems.append(f"{where}: contains HTML; use backticks for code and plain text otherwise")
    if value.count("`") % 2:
        warnings.append(f"{where}: an odd number of backticks; one will show as a stray `")
    return True


def js(value):
    out = json.dumps(value, ensure_ascii=False)
    return out.replace("</", "<\\/").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


def render(data):
    page = TEMPLATE.read_text(encoding="utf-8")
    lines = page.split("\n")
    start = next(i for i, l in enumerate(lines) if DATA_START in l)
    end = next(i for i in range(start + 1, len(lines)) if lines[i].strip() == DATA_END)
    plan = ",\n".join(" " + js(sec) for sec in data["PLAN"])
    block = [
        f"const TITLE = {js(data['TITLE'])};",
        f"const LEAD  = {js(data['LEAD'])};",
        f"const PLAN = [\n{plan}\n];",
    ]
    lines[start + 1:end] = block
    page = "\n".join(lines)
    return re.sub(r"<title>.*?</title>", lambda _: f"<title>{html.escape(data['TITLE'])}</title>", page, count=1)


def main(argv):
    if len(argv) not in (2, 3):
        print(__doc__.strip(), file=sys.stderr)
        return 2
    src = Path(argv[1])
    try:
        data = json.loads(src.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as e:
        print(f"{src}: {e}", file=sys.stderr)
        return 1
    problems, warnings = check(data)
    for w in warnings:
        print(f"warning: {w}")
    if problems:
        for p in problems:
            print(p, file=sys.stderr)
        return 1
    out = Path(argv[2]) if len(argv) == 3 else src.with_suffix(".html")
    out.write_text(render(data), encoding="utf-8")
    print(out)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
