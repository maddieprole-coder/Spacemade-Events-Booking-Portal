# Mini Claude

Your own small Claude Code and Claude chat, living in this repo.

| What | Command | What it does |
|---|---|---|
| **Mini Claude Code** | `npm run code` | A coding agent in your terminal. It can look through your project, read and edit files, and run commands. It asks you first before it changes a file or runs a command. |
| **Mini Claude Chat** | `npm run chat` | A chat page in your browser at http://localhost:3000, like claude.ai. It can search the web and look things up in your integrations. |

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

## Integrations (GitHub and more)

Mini Claude connects to other services through **MCP** (Model Context Protocol), the same system Claude Code uses. The servers are listed in [`mcp.json`](mcp.json), which uses the same format as Claude Code's `.mcp.json`.

**Web search and web page reading** are always on. They need no setup.

**GitHub** is set up already. To turn it on:
1. Create a token at https://github.com/settings/personal-access-tokens. Give it access to the repos you want and the permissions you want Claude to have, e.g. Contents, Issues and Pull requests.
2. Add it to `.env`: `GITHUB_TOKEN=github_pat_...`
3. Restart. You'll see `integrations: github ✓` when Mini Claude Code starts.

Then you can ask things like *"what open issues do I have on the booking portal?"* or *"open a PR with this fix"*.

**More integrations** are already in `mcp.json`, switched off. To use one, delete its `"disabled": true` line and add the token it mentions to `.env`:

| Name | What it does | Needs |
|---|---|---|
| `browser` | Opens and clicks through web pages in a real browser | nothing |
| `docs` | Up-to-date docs for code libraries | nothing |
| `notion` | Search and edit Notion pages | `NOTION_TOKEN` |
| `stripe` | Customers, invoices, payment links | `STRIPE_SECRET_KEY` (use a test or restricted key) |
| `supabase` | Database tables and SQL (read-only by default) | `SUPABASE_ACCESS_TOKEN` |

**Adding any other service:** most services publish an MCP server. Add it to `mcp.json` in one of these forms:

```json
"name": { "type": "http", "url": "https://example.com/mcp", "headers": { "Authorization": "Bearer ${MY_TOKEN}" } }
"name": { "command": "npx", "args": ["-y", "some-mcp-server"], "env": { "API_KEY": "${MY_TOKEN}" } }
```

`${MY_TOKEN}` is read from `.env`, so tokens never go in `mcp.json`. A server whose token isn't set is skipped and the app tells you which variable to set.

**Safety:**
- In **Mini Claude Code**, any integration action that changes something (creating an issue, merging a PR, sending a message) asks you first, the same as file edits. Lookups that the service marks as read-only run without asking.
- The **chat page** has no approval prompts, so it only gets the read-only lookups. Use Mini Claude Code for actions.
- Type `/integrations` in Mini Claude Code to see what's connected.

**Not supported yet:** services that only allow sign-in through a browser pop-up (OAuth), such as Gmail and Google Drive. Only services that accept a token or key work for now.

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
  integrations.ts connects to the MCP servers in mcp.json (GitHub, …)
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
