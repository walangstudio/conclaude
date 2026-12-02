# Changelog

## [0.2.0] - 2026-12-02

### Added
- Claude Desktop gets its own pane layout: cards that lead with the TL;DR under a small prompt label, an always-visible search field, native buttons, bordered confirm dialogs naming what they remove. Color only means something: a blue number, a green ✓ when done, a colored word for any other state.
- In Claude Desktop, pressing a prompt (or `/conClaude <n>`, or Enter in find) opens it in the pane: the full prompt and Claude's full answer as Markdown, with Back, Copy answer, and Previous/Next. Back returns focus to the prompt you were reading. The app doesn't let plugins scroll its transcript. With a terminal attached to the same session, pressing a prompt of the current session jumps in the transcript instead, since the pane is shared; a saved session's prompts still open in the pane.
- Answers are saved in a side file per session (`<sessionId>.answers.json`), up to 20,000 characters each, marked where cut, keeping the newest answers that fit 800,000 characters; prompts queued into one turn share one stored copy.
- An answer's own `TL;DR:` line is used as its TL;DR, as plain text up to 300 characters, with no Haiku call; one in a list item counts, a quoted one doesn't. Its Markdown emphasis is unwrapped the way a renderer pairs it, while globs like `src/**/*.ts` and `2*3` keep their stars. Haiku's summaries state the point directly instead of "The reply says...".
- A minimized Claude Desktop pane (widget) shows the prompt count and the newest TL;DR.
- The whole TL;DR shows on the list (up to 300 characters), as plain text: in Claude Desktop as each card's headline, in the terminal wrapping under its row. A done row's ↳ is now a green ✓.

### Fixed
- Short answers got wrong TL;DRs: Haiku read a one-word reply as a message to itself. A one-line answer up to 120 characters is now its own TL;DR, and longer ones go to Haiku marked as a reply to summarize.
- In Claude Desktop, the divider under the header wrapped onto a second line.
- A one-line reply like `(none)` no longer shows as an error state.
- Prompts and answers drop control characters, so pasted terminal output can't break the pane.
- TL;DRs keep link text when a URL holds parentheses, and a glob star at the end of the line. An italic `*TL;DR: ...*` line loses its closing star. A reply of only escape codes counts as no reply.
- Bidi controls are dropped from prompts and answers, and line separators become line breaks.
- A prompt typed while a subagent ran could stay Working: subagent turns no longer take the running turn's place. Turns no prompt in the pane started (task notifications, hook prompts) cost no Haiku call. A code block opened on a list item's own line (`- ```bash`), nested items included, is seen, and a cut inside one closes at the item's indent. A summary whose saved session is briefly locked (antivirus, a sync client) waits and retries for about a minute instead of being lost at once.
- Enter in an empty Desktop search does nothing; in the terminal's Find it still picks the only prompt. A restored prompt no longer shows a caption contradicting its note.

## [0.1.1] - 2026-10-08

### Fixed
- Toasts no longer repeat the name: Claude Code already shows them under the plugin's name.
- On Claude Desktop, pressing a prompt explains that the app doesn't let plugins scroll the transcript, instead of a raw engine error. The jump works in the terminal.

## [0.1.0] - 2026-10-07

### Added
- `/conClaude` toggles a pane listing every prompt you sent this session, numbered, newest last. It runs mid-turn.
- A TL;DR under each prompt, written by Haiku: "queued", "…working" and "…summarizing" while it has none, yellow when interrupted, red on an API error.
- Press a prompt, or `/conClaude <n>`, to scroll the transcript to it.
- A small dim tail on each TL;DR: when the prompt was sent and how long you waited for the answer, queue time included (`· 14:02 · 1m 4s`).
- Find (`f`) by text, `#n` or a time like `14:`. Enter jumps on a single match.
- Autosave per session to `~/.conclaude/sessions/<sessionId>.json`. `claude --resume` brings the list back, and a quit right after a prompt still saves.
- Saved sessions (`v`): browse by date, prompt count and folder, copy the `claude --resume` command (`c`), delete with a confirm (`d`).
- Clear (`x`) with a confirm. It also drops the saved copy, unless that file couldn't be read.
- The pane's footer only shows up for problems: a failed autosave, or a saved session it couldn't read.
- Colors come from your Claude Code theme: the ↳ before each TL;DR is green when done, yellow when interrupted, red on an error, muted while pending. Prompt numbers are a colored column, and the pane follows new prompts to the bottom.
