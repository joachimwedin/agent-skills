# Questionnaire format

One JSON file. The strings are plain text: no markdown, no backticks.

```json
{
  "facts": "Docker works here, but there is no GPU (10 CPU cores, 11 GB RAM).",
  "questions": [
    {
      "id": "Q7",
      "condition": "Q3 = A",
      "question": "What should happen when the model's answer doesn't cleanly fit one of the five categories?",
      "options": [
        {"title": "Leave untouched and log", "text": "The email stays in the inbox and is logged as unclassified."},
        {"title": "Use a default bucket", "text": "Force it into a fallback category such as FYI."},
        {"title": "Retry once", "text": "Ask the model a second time, then leave it alone.", "guess": true}
      ],
      "recommended": {"option": "A", "reason": "In fully automatic mode a wrong guess is worse than no action."}
    }
  ]
}
```

| Field | Rule |
|---|---|
| `facts` | Optional. Facts you looked up that apply to the whole plan. |
| `id` | `Q1`, `Q2`, ... in order, each used once. |
| `condition` | `always`, or an expression over earlier questions: `Q3 = A`, `Q3 = A and Q5 = B`, `Q2 = A or Q2 = C`. Each term names an earlier question and the letter of an option. |
| `question` | The question as the user reads it, with the context needed to answer it. It must make sense to someone who has not read the plan: it names the thing instead of saying "the request" or "the group", unless it introduces it, and it says what a plan item states instead of pointing at it ("Done-when 8"). |
| `options` | The likely answers, each with a `title` of a few words and a `text` of one or two sentences. The first option is `A`, the second `B`, and so on. Leave the list empty for a yes/no question: `A` is Yes and `B` is No. |
| `options[].guess` | Optional. `true` marks an answer you are guessing at because the plan gives no hint. |
| `recommended` | The answer you recommend. Leave it out when you have no preference; the question then shows no suggestion. |
| `recommended.option` | The letter of the recommended option. When the best answer is a mix of the options, add an option that names the mix and recommend that one. |
| `recommended.reason` | Why this answer, and what a wrong choice costs. |

At least one question has the condition `always`.

## Background (optional)

A question can carry a `background` object: what the reader needs to know to answer it. The page then offers a second view of that question, opened with `B`. Questions without it look and work as before. Writing it is the job of `plan-question-background`; this is its shape.

```json
"background": {
  "terms": [{"term": "folded group", "short": "A group collapsed into one small box that is not stored.", "definition": "A group of boxes collapsed into one box. The box is built from the group's container each time.", "example": "The group \"fraud\" in demo-groups.json."}],
  "why": "Why the plan leaves this open and what depends on the answer.",
  "code": [
    {"n": 1, "title": "Where the box comes from", "reason": "Built from the container each time.", "kind": "existing",
     "parts": [{"file": "src/lib/collapseFlow.ts", "lines": "38-54"}], "note": "Worked: 12 chars * 7.3 + 30 = 118."},
    {"n": 2, "title": "Move the container", "reason": "The drag changes the group position:", "kind": "sketch", "option": "A",
     "parts": [{"code": "group.x += dx;\ngroup.y += dy;"}]},
    {"n": 3, "reason": "No code. Folded boxes ignore the drag.", "kind": "none", "option": "B", "parts": []}
  ]
}
```

| Field | Rule |
|---|---|
| `terms[]` | Words the question uses that a reader may not know. `term` is the bare name, `short` is one sentence that stands on its own and is the first thing the reader sees (without it the page uses the first sentence of `definition`), `definition` is plain text shown on request (a blank line starts a new paragraph), `example` is optional and uses real values. `match` is optional: the exact words to mark in the question text when they differ from `term` ("dragged too" for the term "drag"). The page marks the first occurrence of `match` (or `term`), case-insensitive, and lists terms it cannot find on an "also explained" line. |
| `why` | Optional. Why the plan leaves this open, and what depends on the answer. |
| `code[]` | Numbered excerpts, `n` = 1, 2, ... each used once. Other notes can refer to "#2". |
| `code[].kind` | `existing` (code that is in the repo now), `sketch` (code that does not exist yet), or `none` (this option needs no code; `parts` is empty). |
| `code[].reason` | One line: why the reader sees this excerpt. `title` is an optional short name in front of it. |
| `code[].option` | Optional. The letter of the option this excerpt belongs to. Use it for sketches and `none`. |
| `code[].note` | Optional. Worked arithmetic or a catch, shown under the last part. |
| `parts[]` | One or more pieces, each shown with its own copy button. An `existing` part is `{"file", "lines"}`: `lines` is `38-54` or `83`, counted from 1, relative to the repo root. The build reads the code from the repo and fails if the file or lines are missing. A sketch part is `{"code"}`. `context` is an optional few-word label such as `inside collapseFlow`. |
