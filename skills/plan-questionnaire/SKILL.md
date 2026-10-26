---
name: plan-questionnaire
description: Turn a plan-question-tree questionnaire (questions.json) into one self-contained HTML page the user answers in a browser and copies back. Use when the user wants to answer a plan's questions in a page instead of in chat.
---

Build the answer page for a questionnaire written by `plan-question-tree`.

1. **Find the questionnaire.** Use the path the user gave. Without one, use the newest `questions.json` in the working directory.
2. **Build.** Run `python3 <this skill's folder>/build.py <questions.json> --title "<plan name>"`. The title is the plan's name in a few words; it heads the page and the copied answers. The page lands beside the questionnaire as `questions.html`; pass a second path to put it elsewhere. If any question has `background` code that points at repo files, add `--repo <repo root>` (default: the current directory).
3. **Fix what the build rejects.** It lists every format problem against [`plan-question-tree/format.md`](../plan-question-tree/format.md). Correct the JSON (a stray quote, a condition pointing at a later question, a recommended letter with no option, a code range outside its file) without changing what a question asks, then rebuild. A `warning:` line means a code range has brackets that do not close, so it probably starts or stops inside a statement: widen or move the range, or check that it is a false alarm. Done when the build prints the page path.
4. **Hand over.** Give the user the path to the page and say what it does: it shows only the questions on the path their answers create, adds and removes follow-ups as they change an earlier answer, and ends on a review screen with a copy button. They paste the copied answers back into the session. If questions carry `background`, say that `B` opens it.

The page needs no server and stores answers in the browser, keyed to the questionnaire's content, so a rebuilt questionnaire starts clean. Without a network it falls back to system fonts.

The copied text lists each answered question as `Q3 <question>`, `Answer: A · <option title>` (or `Answer (own words): ...`), and whether it matches the suggestion. Questions skipped by path are left out; open ones are listed under `Unanswered:`. Resolve letters against the option order in `questions.json`. A question whose background the user opened has an extra line `opened: background`, plus `, term: <name>` for each term they opened.

## Background view

A question with a `background` object (see the format) gets a two-pill switch (question / B background) above it and the `B` key. The background view shows the question with each term marked by a dotted underline where it first appears (hover, focus or tap shows a tooltip with the gist; click, Enter or tap pins it; "+ more" adds the definition and example; terms not found in the text are listed on an "also explained" line), the why, and the code. The code is one panel per file at its real line numbers: the excerpts are the visible lines with their sentence as a hint above, and every gap between them is a collapsed row that opens to the hidden lines. The build embeds the text of each cited file for that (`--no-files` leaves it out, and a collapsed row then says the lines are not in the page's data). A file list on the left filters the panels, and each excerpt has its own copy button. `Esc`, `B` or Backspace returns to the question with the answer kept. Code is highlighted by the bundled `vendor/highlight.min.js` (highlight.js 11.12.0, BSD-3-Clause); other languages use a small built-in scanner.

Layout: `background/` holds the view's CSS and JS, which `build.py` inlines into `template.html`. `tests/` has `test_build.py` (`python3 -I tests/test_build.py`) and `test_background.cjs`, a browser test that needs playwright-core (see its header).
