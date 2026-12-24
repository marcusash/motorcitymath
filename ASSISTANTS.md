# Turn a graded test into practice

You need photos of the test and any AI chat that can read pictures, such as ChatGPT, Claude,
Gemini or Copilot. There is nothing to install.

1. Start a new chat and add a photo of every page.
2. Paste this message and send it.

```
I'm a parent. These are photos of my child's graded math test. Write a short report for my child, then new practice questions.

First, read every mark on every page. Copy the teacher's scores exactly and never regrade. If the scores don't add up to the total, or something is hard to read, tell me. Don't guess.

The report, written to my child as "you", in short, everyday words:
- The score, and one specific thing that went well.
- For each question that lost points: what was right, what went wrong, and how to do it next time, using the numbers from that problem.
- If the paper doesn't show why points were lost, say so.

Then a part for me. I don't remember the math. Give me two questions to ask my child, in everyday words with no algebra, and the answers to listen for.

The practice: 5 new questions on what was missed, as hard as the test, with new numbers and different answers. Check every answer. At the very end, so I can hide them, give one short solution for each.
```

You get the report and the practice in the chat. Check the scores against the paper before
you share them, because an AI can misread a mark. For more, just ask: "Make them harder", or
"5 more like question 2".

What you share goes to the company that runs your AI. Cover your child's name if you like.

## Optional: printed PDFs

The chat is enough for most families. Setting up the test maker on a computer adds:

- A printed report in the same layout every time, with a picture of your child's answer beside
  each mistake.
- A practice test with room to write, and a separate answer key.
- A check, done by code and not the AI, that the scores add up.
- A saved record of each test, so new practice can use the earlier ones. Without it, keep
  using the same chat.

To set it up, copy this repo to your computer and install [Node](https://nodejs.org) 22 or
later. In the repo's folder, run:

    npm install --omit=dev
    npx playwright install --only-shell chromium

Then open the folder in an AI app that can run commands, such as Claude Code, Codex or GitHub
Copilot. Add your photos and say:

> Read `.agents/skills/math-tests/SKILL.md` and follow it. I'm the parent. Log this graded
> test and make the report.

Many of these apps find the steps by themselves, so "Log this graded test" may be enough. Your
AI always shows you new questions and waits for your yes before it makes the final test.

## Try it with a made-up test

Use the two pictures in `test-maker/example/try-it/`, then compare with
[the expected scores](test-maker/example/try-it/answers-for-parents.md).

| Assistant | The pasted message | With the test maker |
|---|---|---|
| ChatGPT | Passed, December 2026 | Not tried yet |
| GitHub Copilot, on the web | Passed, December 2026 | See the command line, below |
| Microsoft 365 Copilot, chat | Passed with an earlier, longer version | Can't run it |
| Claude Code; Codex and GitHub Copilot, command line | Not tried yet | They find the steps. The made-up test is not tried yet. |
| Others | Not tried yet | Not tried yet |

If you try one, please open an issue with the assistant, the model and what happened. Never
put a child's work in an issue.

The message changed a little after these tries. It now asks for one solution to each question
instead of two, answers that differ from the test's, and everyday words in the parent's part.

## Changing the test maker's steps

They are kept twice, in `.agents/skills/` and `.claude/skills/`, because AI apps look in
different folders. Change both. `npm test` checks that they match.
