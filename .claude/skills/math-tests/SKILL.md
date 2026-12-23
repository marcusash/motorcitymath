---
name: math-tests
description: Log a graded math test and make the next practice test. Use when a parent shares a photo or PDF of a graded or completed math test, asks for new practice problems, or asks what a child should work on next.
---

# Math tests

Run every command from the top folder of this repo. Read `test-maker/README.md` first: it
has the file formats and the setup. If the packages are missing, run `npm install` and
`npx playwright install chromium`.

If you cannot run commands or save files, give the parent the full text of each file, where
to save it, and the command to run. Then wait for them to say what it printed.

## Where files go

Real tests and scores never go in this repo, because copies of it are public. Ask the
parent once for a private folder outside it, then keep one folder for each test:

    <private folder>/<child>/<date>-<teacher or practice>-<topic>/

If the parent only wants to try it out, use a temporary folder and `test-maker/example/`.
If it is not clear which child a test belongs to, ask. Do not guess.

## When a graded or completed test arrives

1. Look at every page. Zoom in on margins and faint pencil. If you cannot open images or
   PDFs, say so and stop. Never guess at marks.
   Check that the marks add up to the total written on the test. If they don't, a page may
   be missing: ask for it before you make the report.
2. Make the test's folder and save the pages in it.
3. Write `record.json` there, in the format of `test-maker/example/record.json`.
   - Graded by a teacher: copy the teacher's marks exactly. Never regrade. If a mark looks
     wrong or unclear, keep it and tell the parent.
   - Practice: score it against the answer key. Accept any correct method, and do not take
     points twice for one mistake.
   - Use `unknown` or `blank` when the paper does not show why points were lost.
   - Each skill must be in `test-maker/skills.json`. Add the ones the test needs.
4. Run `node test-maker/report.mjs <folder>/record.json` and look at the PDF.
5. Reply with the score, the two or three things most worth fixing, anything unclear, and
   where `report.pdf` is. Keep teacher and practice scores separate, and never call either
   one a school grade.

## When the parent wants new problems

1. Read the child's `record.json` files, newest first. Start with the skills that lost the
   most points in the latest tests. With no records yet, follow the test the parent shares.
2. Write `test.md` in a new test folder, in the format of `test-maker/example/test.md`.
   Match the course, notation and difficulty of the child's tests. Change the thinking a
   question needs, not only its numbers.
3. Work every problem yourself without looking at the key, then compare.
4. Run `node test-maker/make.mjs check <folder>/test.md`, look at `question-check.pdf`, and
   give it to the parent. **Stop there and wait for an answer.**
5. For changes, edit `test.md`, raise `draft`, and make a new check.
6. Only when the parent approves that check, add the `approved` line with its code, run
   `node test-maker/make.mjs final <folder>/test.md`, look at both PDFs, and hand them over.
   Never approve the questions yourself.

Do not write new layout code, HTML or scripts for a test. If the test maker cannot do
something a question needs, tell the parent.

## Privacy

Do not put a child's name, scores or work in web searches, other services, commits, issues
or pull requests.
