---
name: plan-question-background
description: Add background (terms, why, code) to the questions in a plan-question-tree questionnaire (questions.json), so the answer page can show what the reader needs to answer each one. Use after plan-question-tree and before plan-questionnaire, when the questions concern code or words a reader may not know.
---

Idea: a question is easy to answer only if the reader can see what the words mean and what the code does today and would do under each option. Put that next to the question, not in the question.

Input: a `questions.json` from `plan-question-tree` and the repo it is about (the working directory unless told otherwise). Output: the same file with a `background` object on the questions that need one, in the shape under "Background" in [`plan-question-tree/format.md`](../plan-question-tree/format.md). Nothing else in the file changes: not a question, option, recommendation or condition. Work without asking the user anything.

1. **Pick the questions.** If the user named some, use those. Otherwise a question needs background when answering it takes a term the reader may not know, or knowledge of what the code does now. Skip plain preference questions (naming, wording, a yes/no about scope).
2. **Dispatch one agent per question, or per few related ones, in parallel.** Give each the question, its options, the repo path and the rules below. Each returns the `background` object only.
3. **Read it cold.** For each question, dispatch a fresh agent that gets only the question, its options and the `background` the first agent wrote, not the plan and not the repo. It lists every phrase it still cannot explain from those alone (a "the X" with no definition, a name, an abbreviation, a step the question assumes). Give each listed phrase a term, then run the cold read once more. Stop after two rounds; anything still listed goes in your report.
4. **Merge and build.** Add each object to its question and run `python3 ../plan-questionnaire/build.py questions.json --title "<plan name>" --repo <repo root>` (path relative to this skill's folder; the page lands beside the questionnaire). Fix every error it lists, and every `warning:` (a range whose brackets do not close starts or stops inside a statement; widen or move it). Then read each cited range in the repo file: it must begin and end on a whole statement and make sense alone.

## What each agent writes

**terms.** First read the question and each option as a reader who has not read the plan or the code. List every phrase they could not explain without looking it up: a name from the plan ("the save request"), a "the X" the question never introduces, a code name, an abbreviation, a step the question assumes has happened. Each becomes a term, also when it looks ordinary ("the request", "members"). If the question text itself is unclear in a way a definition cannot fix, say so in your report; do not change the question. Set `match` to the exact words as they appear in the question when they differ from the term, so the page can mark them there; a term that does not appear in the question text still works but is listed on an "also explained" line. Only phrases from the question or its options become terms: the reader does not see the recommendation or your notes in the Background view, so words that appear only there get no term.
For each term, give a `short` (one sentence that stands on its own, shown on the term's row) and a `definition` (plain words, as a new team member would need it, with where it lives in the code, shown when the reader opens the row). Add an `example` with real values from the repo (a real id, a real number), not a description of an example.

**why.** What the plan leaves open, why a builder could reasonably go either way, and what later work depends on the answer.

**code.** Show what a reader must see to choose between the options, not only the code behind the recommended one.
- One `existing` excerpt for each place the answer touches: the stored shape, the function that builds it, the callers, the code that reacts when it changes, the code that saves it. Find them by reading the repo.
- For each option that needs code that does not exist yet, a `sketch` (kind `sketch`, `option` set to its letter) that is short and shows the change. For an option that needs no code, a `none` entry saying so. If you cannot write something for an option, say why in its `reason`.
- Existing code goes in as `{"file", "lines"}`. Never paste existing code. Pick ranges that begin and end on whole statements; a range that stops mid-function is wrong. Prefer several small excerpts, each with a `reason`, over one long one. A function and its caller are two excerpts.
- `reason` says why the reader sees it, and may point at another excerpt ("Called by buildFoldedNode (#2)"). Use `note` for worked arithmetic with the real numbers, or a catch.
- Number the excerpts in reading order: how the thing is stored, how it is built, how it is used, how it is saved, then the options' sketches.

Check every claim in `reason`, `note` and `why` against the code you cite: a sentence that says a layer clips, a function runs once or a field is read must be true of those lines.

Done when every chosen question has a `background`, a cold reader has no phrase left to flag, the build prints the page path, and no existing field of the questionnaire changed.
