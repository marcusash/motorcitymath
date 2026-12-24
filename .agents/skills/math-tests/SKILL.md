---
name: math-tests
description: Log a graded math test and make the next practice test. Use when a parent shares a photo or PDF of a graded or completed math test, asks for new practice problems, or asks what a child should work on next.
---

# Math tests

Run every command from the top folder of this repo. Read `test-maker/README.md` first: it
has the file formats and the setup. If the packages are missing, run
`npm install --omit=dev` and `npx playwright install --only-shell chromium`.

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
2. Make the test's folder and save the pages in it as PNG or JPEG pictures.
3. Write `record.json` there, in the format of `test-maker/example/record.json`.
   - Graded by a teacher: copy the teacher's marks exactly. Never regrade. If a mark looks
     wrong or unclear, keep it and tell the parent.
   - Practice: score it against the answer key. Accept any correct method, and do not take
     points twice for one mistake.
   - Use `unknown` or `blank` when the paper does not show why points were lost.
   - Each skill must be in `test-maker/skills.json`. Add the ones the test needs.
   - Write the words as described in "How to write a report". Add `work`, a crop of each
     wrong answer, whenever there is a picture of the page.
4. Run `node test-maker/report.mjs <folder>/record.json` and look at every page of the PDF.
   Check that each picture shows the whole answer.
5. Reply with the score, the two or three things most worth fixing, anything unclear, and
   where `report.pdf` is. Keep teacher and practice scores separate, and never call either
   one a school grade.

## How to write a report

Write like a great math teacher: warm, quick, specific and sure the student can do this.
Never talk down or pad.

**To the child** (`opening`, `note`, `fix` and question titles)

- Look at the picture of the answer first. Say what is really on the page.
- `opening`: one true, specific thing that went well, then the one or two things most worth
  practicing. Name the question numbers.
- `note`: what happened, in one or two sentences. Start with what was right, if something was.
- `fix`: one move to use on the next problem, then that move with the numbers from this one,
  including the right answer.
- Say "you". Use short sentences and everyday words. Keep a math word only if the class uses
  it. Match the course: younger students get smaller steps.
- A picture from real life is welcome when it makes the math clearer. Never joke about the
  student.
- If the paper does not show why, say so. Do not guess what they were thinking.
- Titles say what the question asked them to do: "Find a missing side", not "Similarity 2".

**Be honest about where it stands**

- If the parent gave a goal, put it in `goal`, and say plainly how the score compares in
  `opening` and in the parents' `summary`. Name the gap, then the way across it.
- With no goal, ask the parent once. Until they answer, do not mention one or guess what an
  A takes.
- If the work was not there, say so once, about the work and never about the child. Then
  give the next step.
- Praise the work, not talent. Do not call a score strong or close unless it is.

**To the parent** (`parents`)

- Assume they last did this math 25 years ago. Use no symbols they would have to look up.
- `summary`: how it went and what kind of points were lost, in two or three sentences.
- `help`: one to three things to do in about five minutes. Give the exact question to ask,
  the answer to listen for, and what to do if it does not come.
- The child will read this page too. Write nothing you would not say in front of them.

| Instead of | Write |
|---|---|
| "Correct setup; computational error in final step." | "Your proportion was right, and so was 4x = 60. Then 60 ÷ 4 became 24. It's 15." |
| "Points deducted for incomplete solution." | "This is the hard part, and you got it. It just stops there." |
| "Student lacks understanding of common denominators." | "Halves and thirds are different-size pieces, so you can't count them together yet." |
| "Great job! Keep practicing!" | "You explained question 1 perfectly: every side is 2 times as long." |
| To a parent: "Review division of fractions." | "Ask, 'How many half cups fit in three quarters of a cup?' Listen for 'one and a half.'" |

Read it aloud before you make the PDF. If it sounds like software, write it again.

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
