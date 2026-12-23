# Test maker

Questions in, printable PDFs out, always in the same layout. An AI assistant or a person
writes the questions in one text file. A parent checks them before the test is made.
Everything in `example/` is made up.

It needs a browser to make the PDFs. Install it once with `npx playwright install chromium`.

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

Copy `example/record.json`. `lost` explains every point not earned, and the points must
add up. The reasons are `concept` (the idea was wrong), `slip` (a small mistake),
`incomplete`, `blank` and `unknown`. `fix` is optional and says what to do next time.
Equations go between dollar signs here too. Write a dollar amount as `\\$12`.

The report shows one test. To show its score on the site, also add it to that child's
summary files, as the [main README](../README.md) explains.
