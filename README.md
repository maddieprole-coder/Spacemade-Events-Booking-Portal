# Mini Claude

Your own small Claude Code and Claude chat, living in this repo.

| What | Command | What it does |
|---|---|---|
| **Mini Claude Code** | `npm run code` | A coding agent in your terminal. It can look through your project, read and edit files, and run commands. It asks you first before it changes a file or runs a command. |
| **Mini Claude Chat** | `npm run chat` | A chat page in your browser at http://localhost:3000, like claude.ai. |

Both use **Claude Opus 5.5** through the Claude API.

## Setup (one time)

You need [Node.js 22+](https://nodejs.org).

```bash
npm install
```

Then sign in to the Claude API (this uses a Claude Console account at platform.claude.com, which is separate from a claude.ai subscription and is billed per use):

```bash
ant auth login        # recommended: browser sign-in, no key to copy
```

**Or** use an API key: copy `.env.example` to `.env` and paste your key after `ANTHROPIC_API_KEY=`. `.env` is git-ignored, so your key won't be committed.

## Using Mini Claude Code

Run it from the folder you want it to work on:

```bash
npm run code
```

```
✻ Mini Claude Code
> add a dark mode toggle to the booking page

  ⏺ List files in .
  ⏺ Read src/booking.html
● Edit src/booking.html
- <body>
+ <body class="theme-light">
  Allow? [y]es / [n]o / [a]lways for edit_file:
```

- `y`: allow this once · `n`: say no (Claude will ask what you want instead) · `a`: always allow this kind of action for this session
- `/clear` starts over · `/exit` quits
- `npm run code -- --yes` skips all approval prompts. Use it with care.

To work on a different folder, set `MINI_CLAUDE_ROOT=/path/to/project`.

**What it can do:** `list_files`, `read_file`, `search` (regex over file contents), `write_file`, `edit_file`, `run_command`.
It can't read or write files outside the project folder. `run_command` runs real shell commands on your machine, so read each one before you approve it.

## Using Mini Claude Chat

```bash
npm run chat
```

Open http://localhost:3000. The server only listens on your own computer by default. Conversations are kept in memory until you restart the server or click **New chat**.

## Your old Claude history

You can import your past Claude chats and Claude Code sessions, then search and reopen them from the **History** button on the chat page.

**Claude Code sessions** (the ones saved on this computer):

```bash
npm run import
```

**claude.ai chats**: go to claude.ai → Settings → Privacy → **Export data**. You get an email with a `.zip` file. Download it, then run:

```bash
npm run import -- ~/Downloads/your-export.zip
```

Then run `npm run chat` and click **History**:
- Search finds words in titles and in every message. Matches are highlighted.
- The **All / Chats / Code** tabs filter by where the conversation came from.
- Click a conversation to read it. Type a reply (or click **Continue this chat**) and Claude picks it up with the old conversation as context.

You can run the import again at any time. It updates conversations you already imported and doesn't add duplicates.

Your history is saved in `data/history.json` on your computer only. `data/` is git-ignored, so it's never committed or pushed.

## Settings

Put these in `.env` (all optional):

| Variable | Default | Meaning |
|---|---|---|
| `MINI_CLAUDE_MODEL` | `claude-opus-5-5` | Which Claude model to use |
| `MINI_CLAUDE_EFFORT` | `high` | How hard the coding agent thinks: `low` `medium` `high` `xhigh` `max` |
| `MINI_CLAUDE_CHAT_EFFORT` | `low` | Same, for chat (lower = faster replies) |
| `MINI_CLAUDE_ROOT` | current folder | Project folder the agent may touch |
| `PORT` | `3000` | Chat page port |

## How it works

```
src/
  config.ts       model, effort, API client
  tools.ts        the agent's tools + safety checks (stays inside the project folder)
  agent.ts        the agent loop: ask Claude → run the tools it asks for → send results back → repeat
  cli.ts          terminal UI for the agent, with approval prompts
  chat-server.ts  small web server for the chat page (streams replies, serves history)
  history.ts      reads claude.ai exports and Claude Code logs; searches imported history
  import-history.ts  the `npm run import` command
public/
  index.html      the chat page
```

Some details:
- Replies stream in as Claude writes them.
- Prompt caching is on, so repeated context in long sessions costs less.
- If Claude declines a request on safety grounds, the API automatically retries it on a fallback model (`fallbacks: "default"`, a beta feature). To turn this off, remove `betas` and `fallbacks` from the requests in `agent.ts` and `chat-server.ts`.

To add a new tool, add a schema, a definition and a `case` to `src/tools.ts`. If the tool changes anything, add it to `NEEDS_APPROVAL`.

`npm run typecheck` checks the code for type errors.
