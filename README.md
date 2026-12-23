# Motor City Math

A private math practice site for a family, made with love by Dad. Each child signs
in with their own PIN and sees their test scores, a score trend and their PDFs, in
their own theme. A parent sees everyone, with the answer keys.

Every name, score and PIN in this repo is made up.

## Try it

You need [Node](https://nodejs.org) 22 or later. Nothing goes online.

    npm install
    npm start

This opens the site at http://localhost:8787 with two made-up children, and prints
their PINs and the parent password. `npm test` checks sign-in, privacy, the design, the
test maker and the AI skill.

## Make it yours

1. **Words.** The front page is in `src/pages.mjs`. The site's name is in each theme's
   `words.json`, and in the front page's `og:title`.
2. **Themes.** Copy a folder in `site/themes/`, change its colors, words and pictures,
   and add it to `src/themes.mjs`. Then run `npm test`.
3. **Put it online.** It runs on [Cloudflare Workers](https://developers.cloudflare.com/workers/).
   Run `npx wrangler deploy`, then `npx wrangler secret put PARENT_PASSWORD` with a
   password of 12 characters or more. Sign in at `/parent` to add your children and
   set their PINs. Don't use the sample PINs or password from this repo.
4. **Add your own scores.** Until you do, the site shows the made-up ones. See below.

## Your own scores

**Keep real scores and tests out of this repo**, and out of any public copy of it. Put
them in private storage, such as a Cloudflare R2 bucket, behind a second Worker with no
public address (`"workers_dev": false` and no routes). `tests/records-worker.mjs` is a
complete example. Then connect it as `RECORDS` in `wrangler.jsonc`.

It serves one folder for each child, `learner-1`, `learner-2` and so on, in the order
you add them on the site:

    learners/<id>/summary/student.json      what the child sees
    learners/<id>/summary/parent.json       the same, plus answer keys
    learners/<id>/pdf/student/<pdf id>.pdf  tests and graded reports
    learners/<id>/pdf/parent/<pdf id>.pdf   what a child must not open, such as answer keys

Copy the shape of the files in `site/sample/`, with the newest term first. To change the
made-up scores themselves, edit those files and run `node scripts/sample-pdfs.mjs`.

## Make tests

`test-maker/` turns a text file of questions into a printable test and answer key, and a
graded test into a report. See [its README](test-maker/README.md).

### With an AI assistant

The `math-tests` skill is a set of written steps for an AI assistant. Share a photo or PDF
of a graded test, and it logs every question and makes the report. Ask for practice, and it
writes questions, then waits for your approval before making the test.

Copy this repo to your computer, open its folder in your assistant, and ask, for example,
"Log this graded test" or "Make a practice test from what was missed". Your assistant needs
to read images and run commands on your computer.

| Assistant | Reads the skill from | To ask for it by name |
|---|---|---|
| [Claude Code](https://code.claude.com/docs/en/skills) | `.claude/skills/` | `/math-tests` |
| [GitHub Copilot](https://docs.github.com/en/copilot/concepts/customizations/agent-skills) (CLI, or agent mode in an editor) | `.agents/skills/` or `.claude/skills/` | `/math-tests` |
| [Codex](https://learn.chatgpt.com/docs/build-skills.md), OpenAI's coding agent (CLI, editor extension, or ChatGPT desktop app) | `.agents/skills/` | `$math-tests`, or `@math-tests` in the ChatGPT app |
| Anything else that can run commands | | "Follow `.agents/skills/math-tests/SKILL.md`" |

Claude has followed the steps with made-up work. Copilot CLI and Codex CLI both find the
skill, but nobody has run the steps in them yet. If you do, please open an issue and say how
it went.

Uploading the skill by itself to a chat website isn't enough, because it uses the test maker
in this repo. The two copies of the skill must match, and `npm test` checks that they do.
What you share goes to the company that runs your assistant, so check its privacy settings
before you share a child's work.

## How it works

One Worker answers every request, so no file is public unless the Worker says so.

- `src/worker.mjs`: addresses, sign-in, and who may open what.
- `src/gate.mjs`: profiles, PINs, sessions and wrong tries, in one small database.
- `src/records.mjs`: reads scores and PDFs.
- `src/pages.mjs`: the pages.
- `src/design/parts.mjs`: the shared page parts, including the chart. No scripts or inline styles.
- `src/design/preview.mjs`: writes sample pages to `preview/`, for checking a theme.
- `site/styles/base.css`: shared sizes, and the light and dark base colors.
- `site/themes/<id>/`: `theme.css`, `words.json`, SVG pictures and fonts. A theme never changes the base colors.

## License

The code is under the [MIT License](LICENSE). The fonts have their own open licenses,
in each theme's `fonts/` folder.
