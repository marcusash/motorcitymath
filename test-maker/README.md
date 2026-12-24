# Test maker

Questions in, printable PDFs out, always in the same layout. An AI assistant or a person
writes the questions in one text file. A parent checks them before the test is made.
Everything in `example/` is made up.

You need [Node](https://nodejs.org) 22 or later. In the repo's top folder, run these once:

    npm install --omit=dev                           the test maker, without the website's tools
    npx playwright install --only-shell chromium     the browser that makes the PDFs

    node test-maker/make.mjs check test-maker/example/test.md    question-check.pdf, to read first
    node test-maker/make.mjs final test-maker/example/test.md    practice-test.pdf and answer-key.pdf
    node test-maker/report.mjs test-maker/example/record.json    report.pdf, for a graded test

The PDFs are written beside the file you name. **Keep real tests and scores out of this
repo**: put them in a private folder and name that instead.

`final` stops until the questions are approved, and prints the line to add at the top,
such as `approved: 2027-01-05 a1b2c3`. Changing the questions later cancels the approval.

## Writing a test

Copy `example/test.md`. Each question is `## Title | skill | points`, then the question,
then `### Key` and the answer. Every skill must be listed in `skills.json`.

| Write | For |
|---|---|
| `$x^2$`, `$$...$$` | Equations. Math typed as plain text stops the build. |
| `\$12` | A dollar amount |
| `(a) ...` | A part |
| `[work 4]` | Four lines of space |
| `[cols 2]` ... `[/cols]` | Side-by-side parts |
| `[side]` ... `[\|]` ... `[/side]` | Text beside a graph |
| `____` | A blank to fill in |
| `[graph-analysis]` or `[graph-analysis -6 6 -10 10]` | A standard exponential graphing question, with an optional x and y range |
| `# Part A ...` | A section heading |
| `[page]` | A new page |

Graphs go in a `graph` block. `given` lines always show, `key` lines only in the key.

    x: -6 6 1
    y: -6 6 1
    given curve 2^x-2 from -3 to 3
    key line 3
    key vline 1
    key dot 1 2 label
    key open 2 4

## Recording a graded test

Copy `example/record.json`, and save a picture of each page beside it. There are two more
examples, in `example/fractions/` and `example/rational-expressions/`.

| Field | What it holds |
|---|---|
| `opening` | A few sentences to the child, at the top of the report |
| `goal` | Optional. The grade the child is aiming for, and the percent it takes if you know it. Ask, never guess. |
| `parents` | The last page: a `summary`, and one to three `help` entries with a `title` and `text` |
| `questions` | `number`, `title`, `skill`, `earned`, `possible` and `lost` |

`lost` explains every point not earned, and the points must add up. Each entry has:

- `reason`: `concept` (the idea was wrong), `slip` (a small mistake), `incomplete`,
  `blank`, or `unknown` (the paper does not show why)
- `points`
- `note`: what happened
- `fix`: what to do next time, with the right answer
- `work`: the picture of that answer, such as
  `{ "image": "page-1.png", "box": [0.05, 0.43, 1, 0.66] }`. The image is a PNG or JPEG
  beside the record. The box is its left, top, right and bottom edges, as parts of the
  image from 0 to 1. Only that piece goes into the PDF. Use `null` when no picture shows it.

Equations go between dollar signs here too. Write a dollar amount as `\\$12`.

Every report has the same layout: the score, the opening, a table of questions, "What to
fix" with each answer beside its explanation, and a last page for parents. The report
stops if something is missing, runs long or uses grader words. The
[math-tests skill](../.agents/skills/math-tests/SKILL.md) says how to write the words.

The report shows one test. To show its score on the site, also add it to that child's
summary files, as the [main README](../README.md) explains.
