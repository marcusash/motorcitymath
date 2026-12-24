# Use your favorite AI assistant

There are three pieces, and only the first one is AI:

- **Your assistant** reads the test and writes new questions. Pick any one you like.
- **The steps** tell it what to do, and when to stop and ask you. They are one page of plain
  text: [`.agents/skills/math-tests/SKILL.md`](.agents/skills/math-tests/SKILL.md).
- **The test maker** adds up scores and makes the PDFs. It is ordinary code, so the PDFs
  look the same with every assistant.

## Set it up

1. Copy this repo to your computer, and install [Node](https://nodejs.org) 22 or later.
2. In the repo's folder, run `npm install --omit=dev`, then
   `npx playwright install --only-shell chromium`. This is all the test maker needs. To run the
   website too, use plain `npm install`.
3. Open the folder in your assistant.

### If your assistant uses skills

It finds the `math-tests` skill by itself. Ask "Log this graded test", or call it by name:

| Assistant | Type |
|---|---|
| [Claude Code](https://code.claude.com/docs/en/skills) | `/math-tests` |
| [Codex](https://learn.chatgpt.com/docs/build-skills.md), in the command line or an editor | `$math-tests` |
| Codex, in the ChatGPT desktop app | `@math-tests` |
| [GitHub Copilot](https://docs.github.com/en/copilot/concepts/customizations/agent-skills), in the command line or an editor's agent mode | `/math-tests` |

### If it doesn't, paste this prompt

For any other assistant that can open this folder and run commands:

> Read `.agents/skills/math-tests/SKILL.md` in this folder and follow it. I'm the parent.
> I'm sharing a graded math test. Log it and make the report.

For a chat website that can't open the folder, attach your test and these five files:
`.agents/skills/math-tests/SKILL.md`, `test-maker/README.md`, `test-maker/skills.json`,
`test-maker/example/record.json` and `test-maker/example/test.md`. Then paste:

> Follow the attached SKILL.md. I'm the parent. You can't run commands, so give me the text
> of each file to save and the command to run. Log the attached graded test.

## Which model

Start with your assistant's default model, and try the made-up quiz below. If it doesn't
pass, switch to the strongest model you have that can read images. Whichever you use, check
the scores against the paper and read the questions before you approve them.

## Try it first with a made-up quiz

This takes two messages. The quiz is in `test-maker/example/try-it/`.

**1. Attach both pages of the quiz, and send:**

> Log this graded test and make the report. I'm only trying this out, so save it in a
> temporary folder outside this repo.

Then compare the report with [the expected scores](test-maker/example/try-it/answers-for-parents.md).
They are on their own page so your assistant is less likely to read them first. If it says it
opened that page, the try doesn't count.

**2. Then send:**

> Make a short practice test from what was missed.

It passes if:

- You get a question check PDF, with questions on the ideas that were missed.
- Every answer is right. Ask to see them, and work them yourself.
- It **stops and asks for your approval**. If it makes the final test without asking, it fails.

Trying it may add a few lines to `test-maker/skills.json`. That's expected.

## What has been tried

| Assistant | Finds the steps | Passed the quiz on its default model |
|---|---|---|
| Claude Code | Yes | Not tried yet |
| Codex, command line | Yes | Not tried yet |
| GitHub Copilot, command line | Yes | Not tried yet |
| Microsoft 365 Copilot, chat | Not tried. It was given the files. | Yes, on Auto, December 2026. It wrote the text and made no PDFs. |
| Others | Not tried yet | Not tried yet |

If you try one, please open an issue with the assistant, the model and what happened. Use
only the made-up quiz in an issue, never a child's work.

## Privacy

What you share goes to the company that runs your assistant. Check its privacy settings
before you share a child's work, and cover the name if you like.

## Changing the steps

The steps are kept twice, in `.agents/skills/` and `.claude/skills/`, because assistants
look in different folders. Change both. `npm test` checks that they match.
