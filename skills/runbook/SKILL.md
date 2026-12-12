---
name: runbook
description: Turn a plan into a runbook page — one self-contained HTML checklist of numbered sections with Human/Agent step cards (Do, Expect, If not) that a person ticks off. Use when the user wants a plan as a runbook or checklist page.
---

Turn a plan into a runbook: a page where every step is a card a person can tick off, marked as done by a Human or an Agent. The design is finished and lives in `template.html`; you write only the content.

1. **Read the plan.** Use the path the user gave. Read all of it: phases, steps, commands, decisions and open questions.
2. **Write the runbook JSON.** Write the plan's steps as `TITLE`, `LEAD` and `PLAN` in the format below, following every writing rule. Save it beside the plan as `<plan name>-runbook.json`, unless the user names another place (in the vault, the project's `artifacts/` folder).
3. **Build.** Run `python3 -I <this skill's folder>/build.py <runbook.json>`. It lists every format problem and writes nothing until they are fixed. Fix the JSON and rebuild. Read each `warning:` line and fix it unless the plan really calls for it. Done when the build prints the page path (the JSON's name with `.html`; pass a second path to put it elsewhere).
4. **Check in a browser.** Run `PLAYWRIGHT=<path to playwright-core> node <this skill's folder>/check.mjs <page.html> <runbook.json>`. Look for `playwright-core` in a nearby `node_modules`. It opens the page, checks that steps start closed and the index shows every summary and the right Agent/Human counts, ticks one section, reloads, and resizes to 390px. Done when every line says `PASS`. Without playwright-core, tell the user it was not run and give them those checks to do by hand.
5. **Hand over.** Give the page path, the number of sections and steps, and the Agent/Human split. List every `human` step with the reason an agent can't do it. List every placeholder you used (such as `<repo-name>`) and every step you added that the plan does not state (a sign-in, a decision), so the user can confirm them.

## Format

One JSON object. Never write ids, numbers or HTML: the page numbers sections and steps itself (2.3) and escapes all text.

| Field | Type | Meaning |
| --- | --- | --- |
| `TITLE` | string | Page title; names the outcome, e.g. "React repo setup". |
| `LEAD` | string | One or two sentences: where the plan starts and ends, and how work splits between agent and human. |
| `PLAN` | array | The sections, in order. |
| `n` | string | Section name, a short noun of 1–3 words. |
| `s` | string | Section summary: one sentence, under 100 characters, on what the section achieves. Shown in the index and under the heading. |
| `steps` | array | The section's steps in order, 1–8 of them. |
| `t` | string | Step title, imperative, under 50 characters. |
| `w` | `"agent"` or `"human"` | Who does the step. |
| `do` | string | One or two sentences on what to do. |
| `c` | string or array of strings | Optional. Commands: a string is one command; an array is several lines in one box, copied together. |
| `ex` | string | Expect: what success looks like. |
| `no` | string | If not: the most likely failure and its fix. |

Every field is required except `c`. Steps start closed, showing only their title; a finished section stays in place with its heading marked Complete. Text in backticks shows as inline code.

```json
{"TITLE": "React repo setup",
 "LEAD": "Steps that take an empty folder to a deployed app. Agents do the work and the checks; a human signs in and approves.",
 "PLAN": [{"n": "Scaffold", "s": "A running app on your machine, from an empty folder.", "steps": [
   {"t": "Install dependencies", "w": "agent", "do": "Install packages and create the lockfile.",
    "c": ["cd lumen-web", "pnpm install"], "ex": "`pnpm-lock.yaml` exists and the install ends without `ERR_`.",
    "no": "Delete `node_modules` and run `pnpm install --force`."}]}]}
```

`tests/fixtures/react-setup.json` is a full example.

## Writing rules

- Sections follow the plan's phases. Split a phase with more than 8 steps.
- Summaries say what the section achieves, not which steps it has: "A running app on your machine", not "Install, start and check".
- One step is one action with one check. Two outcomes to verify make two steps.
- Titles are imperative and specific: "Add the CI workflow", not "CI".
- Each step stands alone: someone who has read only this page can act on it. Name files by their path, explain any term from the plan or its discussion where it first appears, and when a step's reason isn't obvious, give it in one clause ("a small first test of X before Y").
- Aim for high autonomy: every step is `agent` unless an agent can't do it. A step is `human` only when it needs:
  - the person's own login or rights the agent doesn't hold (an org owner action, a host machine outside the agent's reach, a mailbox);
  - money, or accepting terms on the person's behalf;
  - a decision that is the person's to make.
- An agent prepares every human decision: put an agent step first that drafts the options with a recommendation, so the human step is to approve or pick. That approval replaces a review afterwards.
- Checks are agent steps: an agent opens pages with a browser tool, compares screenshots and reads dashboards through their APIs.
- Keep each human step as small as possible: split the part only a person can do from the rest, and give the rest to an agent.
- Do: one or two sentences, with files and settings in backticks.
- Commands: exact, copy-pasteable, in run order, one per array entry. When the plan gives no value, use an obvious placeholder like `<repo-name>` and say so in Do. Leave `c` out when nothing runs.
- Expect: something the person can observe: output text, a file, a green check, a page that loads.
- If not: the single most likely failure and its fix, or who to ask.
- Plain English, short sentences, no emoji.
- Stay within the plan: every step comes from something it states or implies. Add a missing prerequisite (an account, a decision) as a step, `human` only by the rules above.

## Files

`template.html` is the finished page with sample data; `build.py` replaces the block between its `DATA` markers and the `<title>`. Keep the template's markup, CSS and script as they are. Tests: `python3 -I tests/test_build.py`.
