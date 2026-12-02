# conClaude

![tests](https://img.shields.io/badge/tests-81%20passing-brightgreen) ![version](https://img.shields.io/badge/version-0.2.0-blue)

conClaude is a list of every prompt you sent Claude, with the TL;DR of each answer.

It's for people who type the next prompt before Claude finished the last one. Three prompts later you've lost track of what you asked and what came back. conClaude sits in a pane next to your session and keeps that list for you. Press a prompt and the transcript scrolls back to it. In Claude Desktop, the prompt opens in the pane with Claude's full answer.

It's a mod: a plugin built on Claude Code's function hooks.

```
conClaude        13 prompts · 2 pending
Find  Saved  Clear  Close
────────────────────────────────────────
10 why is CI red
   ✓ Two flaky tests failed; retry passed
   after pinning Node. · 13:41 · 2m 5s
11 rename Foo to Bar across the repo
   ↳ …summarizing
12 add retries to the uploader
   ↳ …working
13 bump deps
   ↳ queued
```

## Requirements

- Claude Code 2.1.292 or later in the terminal. In Claude Desktop, its bundled Claude Code 2.1.326 or later. Older builds are untested.
- Mods turned on. They're still early access. Add this to the `env` block of `~/.claude/settings.json`:

  ```json
  "CLAUDE_CODE_ENABLE_FUNCTION_HOOKS": "1"
  ```

## Install

```
/plugin marketplace add walangstudio/marketplace
/plugin install conclaude@walangstudio
```

Restart Claude Code, then `/conClaude`.

Working from a checkout instead: `claude --plugin-dir path/to/conclaude`, or put the folder in `CLAUDE_CODE_PLUGIN_DIRS` in the `env` block of `~/.claude/settings.json`.

## Commands

| Command | Does |
| --- | --- |
| `/conClaude` | Open the pane, or close it if it's open |
| `/conClaude 12` | Scroll the transcript to prompt 12. In Claude Desktop, open it in the pane |

It runs at once, even while Claude is mid-reply.

In fullscreen the pane docks beside the transcript from 110 columns. Narrower than that, it sits above the prompt.

## The pane

Each prompt gets a number, and the newest is at the bottom. Under it is the whole TL;DR of Claude's answer, behind a green ✓, or where the answer is at:

- `queued`: Claude hasn't started on it.
- `…working`: Claude is answering.
- `…summarizing`: the answer is done and the TL;DR is being written.
- `(interrupted)` in yellow, or an API error in red.

The dim tail on each TL;DR, `· 14:02 · 1m 4s`, is when you sent the prompt and how long you waited for the answer. The wait includes time spent in the queue. Prompts from an earlier day show the date too.

Press a prompt to jump to it, or Tab to it and press Enter.

## In Claude Desktop

The desktop app gets its own layout. Each prompt is a card: a small blue number and the prompt as its label, then the full TL;DR as the headline, then a green ✓ and when you sent it. The TL;DR is the point of the list; open a prompt only when you want the whole answer. A prompt that isn't done says so in a colored word instead of the ✓: Queued, Working, Summarizing, Interrupted, No reply, Error, or Restored. The search field is always there; Enter opens the match. Clear is a quiet link and asks first, naming how many prompts go.

The app doesn't let plugins scroll its transcript, so pressing a prompt opens it in the pane instead (with a terminal attached to the same session, it jumps there as in the terminal): your full prompt, then Claude's full answer as Markdown. Long answers open at about 6,000 characters, with a button for the rest. Previous and Next (`p`, `n`) step through the list, `b` goes back to the list, on the prompt you were reading, `c` copies the answer.

Minimized to a widget, the pane shows the prompt count and the newest TL;DR.

Answers are saved too, so this works for saved sessions. Each answer keeps up to 20,000 characters, marked where cut, and a session keeps as many of its newest answers as fit 800,000 characters. Prompts saved before 0.2.0 have no answer to show.

## Keys

With the pane focused. Esc hands the keyboard back to the prompt.

| Key | Does |
| --- | --- |
| `f` | Find a prompt by its text, its number (`#12`) or the time you sent it (`14:` or `9:4`). Enter jumps when there's one match. Terminal only: the desktop search field is always shown |
| `v` | Switch between this session and saved sessions |
| `x` | Clear this session's list (asks first) |
| `q` | Close the pane. Terminal only: the desktop pane has its own close button |

In a saved session:

| Key | Does |
| --- | --- |
| `b` | Back to the list |
| `c` | Copy its `claude --resume` command |
| `d` | Delete it (asks first) |

## Saved sessions

Every session saves itself to `~/.conclaude/sessions/<sessionId>.json`, one file per session, with its answers beside it in `<sessionId>.answers.json`. That folder is outside anything Claude Code cleans up. Resume a session with `claude --resume` and its list comes back, TL;DRs included.

Press `v` to browse older sessions by date, prompt count and folder. A session keeps its last 200 prompts.

Slash commands aren't listed, and neither are prompts sent through `claude -p`.

## Cost

When an answer has its own `TL;DR:` line (the last one outside code blocks and quotes; one in a list item counts), that line is the TL;DR, with no call. Otherwise it comes from Claude Haiku at low effort, through your normal Claude Code login: one short call per answer. A one-line answer up to 120 characters is its own TL;DR, with no call. When a call fails, the TL;DR is the start of the answer instead.

conClaude writes its own TL;DRs. It doesn't need anything in your CLAUDE.md.

## Develop

```
claude plugin validate .
claude plugin test .
```

For type-checking, load the mod once (`--plugin-dir` or `CLAUDE_CODE_PLUGIN_DIRS`) so Claude Code writes `.claude-plugin/types/`, then run `npx -y -p typescript@5 tsc -p .`.

Everything lives in `hooks/register.tsx`. Its pure helpers are exported, and `tests/conclaude.test.tsx` covers them along with the hooks.

## License

MIT, © walangstudio.
