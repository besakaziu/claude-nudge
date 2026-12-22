# claude-nudge

A Claude Code mod that notices when a chat is filling up and helps you move on at a good
moment: continue in a fresh chat from a written handoff note, compact, or park the open work
for later. You choose; it explains why. It also asks before you continue a chat that has
sat idle for an hour (see Reopening an idle chat).

## Why

Every reply sends the whole chat to the model again. The fuller the chat, the less sharply
Claude recalls what happened early on, and the more each reply costs (the prompt cache makes
the rereading cheaper, not free). When the chat is nearly
full, Claude Code compacts it on its own: it replaces the older part with a summary,
without asking, at whatever moment that happens to be.

This mod steps in earlier and lets you pick the moment, ideally right after a task is finished.

## How it works

**By itself.** After each of Claude's replies, the mod checks how full the chat is. That
check is local and costs nothing. Below 55% nothing happens. At 55% you get a dialog. If
you choose "Keep going here", it asks again 10 points later (65%, then 75%), never after
every reply.

**When you ask.** Type `/fresh-chat` at any time to see where the chat stands and what to do.

When the dialog comes up:

1. A line appears right away: *Checking this chat (N% used)…*. The first time in a chat it
   also explains context in a few sentences, so the short wait is reading time.
2. From 40% on, a small model (Haiku) reads the last 12 messages, each cut short, and
   suggests whether to keep going, start a new chat or compact. That typically costs a few
   thousand tokens, and a line shows the exact number. Below 40% no call is made: there is
   plenty of room, and only you know whether you are about to switch topics.
3. The dialog shows advice for how full the chat is, when Claude Code would compact by
   itself, and the suggestion, listed first and marked "(Recommended)".

## The choices

| Choice | What happens |
|---|---|
| **Continue in a new tab** (VS Code) | Claude writes a handoff note: the goal, what is done, the current state, decisions and the next step. A new chat tab opens with "read the note and continue" in its box; press Enter. The old chat stays open, so you can still read it. |
| **Continue in a new chat** (terminal) | Same note, then the chat is cleared and continues from it. The old chat can be brought back with `/resume`. |
| **Compact this chat** | The same as `/compact`: the chat carries on with its older part summarised. Compacting is itself a large request, because the model reads the chat to summarise it. |
| **Add to handover list** | Claude adds the open work to the project's handover or TODO file, if it has one, or to a new note, so you can pick it up another day. |
| **Keep going here** | Nothing changes. It asks again 10 points later. |

Rules of thumb: start a new chat right after finishing a task, even at 30%. Compact when you
are in the middle of a task and the recent details still matter. Avoid starting fresh in
the middle of something just because of the percentage.

## Reopening an idle chat

When you reopen a chat that has sat idle for 60 minutes or more, its prompt cache has most
likely expired, so your next message sends the whole chat again with no cache discount. The mod asks
before you send anything, showing the size in tokens and as a share of the window.

The [cache lasts](https://code.claude.com/docs/en/prompt-caching) 1 hour on a subscription
within its plan limits, and 5 minutes by default with an API key or on usage credits. In those
cases, lower "Idle offer after (minutes)" to 5.

| Choice | What happens |
|---|---|
| **Continue in a new tab / chat** | Haiku writes a handoff note from a condensed copy of the chat, and a new chat continues from it. |
| **Add to handover list** | Haiku adds the open work to `HANDOVER.md` or `TODO.md` (in the project root or `docs/`), or else to `.claude/handoffs/handover-list.md`. |
| **Keep going here** | Nothing changes. |
| **Never ask** | Turns this offer off. Remembered across projects, sessions and plugin updates. |

Compact is not offered here on purpose: compacting an idle chat also sends all of it again
with no cache discount.

Each time a chat starts or is resumed, one line says why the mod did or did not ask, for example
`Idle check: idle 12 min, below the 1 h limit, so no offer.`

## Settings

Change these from Claude Code's `/config` menu, under this plugin's name:

| Setting | Default | What it does |
|---|---|---|
| Ask at (%) | 55 | How full the chat must be (percent of its context window) before the mod first asks what to do. |
| Ask again every (%) | 10 | How many more percentage points to wait before asking again after "Keep going here". |
| Recommend a choice | On | Whether to ask Haiku for a recommendation each time, from 40% on (see Privacy and cost below). Turn it off to skip that call and its tokens; you still get the dialog and the advice text, just no suggestion. |
| Idle offer after (minutes) | 60 | How long a chat must have sat idle before reopening it brings up the offer. |

## Notes

Each handoff gets its own file in `.claude/handoffs/` (for example
`.claude/handoffs/2026-10-26-1432-k3f9.md`), so two chats never overwrite each other's notes
and you keep a history you can reread. A note can quote anything from the chat, so it should
never be committed: if `.claude/handoffs/` is not git-ignored in your project, Claude tells
you and leaves `.gitignore` for you to change.

## Privacy and cost

- The suggestion sends an excerpt of the chat's last 12 messages to Haiku, and the idle
  offer's note sends a condensed copy of the whole chat (up to about 60,000 characters) once
  you pick it. Both go through your own Claude account, like any other request Claude Code
  makes. Nothing goes anywhere else.
- Notes stay on your machine, in your project folder.
- What costs tokens: the suggestion (a few thousand tokens, from 40% on), writing the note
  (about one normal reply; on an idle chat Haiku writes it from the condensed copy, up to
  about 15,000 tokens), and the new chat's start. After a move to a fresh
  chat each reply costs less, because there is much less to send.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install nudge --marketplace besakaziu/claude-nudge
```

From a shell:

```
claude plugin install nudge --marketplace besakaziu/claude-nudge
```

## Platforms

- **The new tab** (VS Code only) opens through the editor's own URI handler: `rundll32.exe` on
  Windows, `open` on macOS, `xdg-open` on Linux. The first time, VS Code asks whether the
  Claude extension may open the link; tick "Do not ask me again" to skip that from then on.
  **The tab opened from the context dialog is tested end to end on Windows; from the idle
  offer it is not yet verified. macOS and Linux follow the same approach but have not been
  run as the mod itself.** If a tab does not open there, the clipboard fallback below still
  works, so the handoff itself is never blocked.
- **The clipboard fallback**, used whenever no tab can be opened (not VS Code, or opening one
  failed): `clip.exe` on Windows, `pbcopy` on macOS, `wl-copy` or `xclip` on Linux (Wayland
  tried first, then X11). A message tells you to paste the resume prompt into a new chat.
- Everything else (the dialog, the suggestion, compacting, the notes) works wherever Claude
  Code runs.

## Contributing

Issues and pull requests are welcome.

To run a cloned copy without installing it, point Claude Code at the folder for one session:

```
claude --plugin-dir /path/to/claude-nudge
```

or set `CLAUDE_CODE_PLUGIN_DIRS` the same way in your shell, or in `~/.claude/settings.json`'s
`env` block, to load it every session; an interactive session then reloads it on every save.
Before sending a change:

```
claude plugin validate .
claude plugin test .
```

Once the mod has loaded at least once, it writes its own `.claude-plugin/types/`, and
`tsc -p .` type-checks it against the engine's API from that folder.

## Known limits

- The mod API (function hooks) is early access and may change between Claude Code releases.
- The VS Code `/open` URI handler, and the `ELECTRON_RUN_AS_NODE` workaround the new tab needs
  to start a real process rather than a no-op Node one, are undocumented editor behaviour, not
  a stable interface. A future VS Code or extension update could change or break either.
- Tested on Windows only (see Platforms above); macOS and Linux use the same reasoning but are
  unverified.
- The idle offer only fires on resuming or forking a chat; a brand new chat or `/clear` has
  nothing to expire. The idle time and the token/cost estimate come from Claude Code itself
  and are not independently checked by this mod.
- The idle offer's note is written by a small model from a shortened copy of the chat, so
  it can miss things. The old chat stays available to check it against.

## Licence

MIT
