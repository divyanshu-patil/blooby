# MCP

An MCP server gives an AI app tools of its own. Blooby has two. They share the same everyday tools, and differ in whose files they work on.

| | On your computer | In the cloud |
|---|---|---|
| Works on | Files in one folder | The projects in your Blooby account |
| Account | None | Yours. You approve each app |
| Good for | Cursor, Claude Desktop, any app without a terminal | Claude.ai, ChatGPT, or working on what is open in the Studio |
| Address | `npx -y @divyanshu-patil/blooby mcp` | `https://blooby-opal.vercel.app/mcp` |

Does your agent have a terminal, like Claude Code or Codex? Then [the skill](/docs/agents) is enough, and costs less.

## On your computer

**Claude Code**

```sh
claude mcp add blooby -- npx -y @divyanshu-patil/blooby mcp
```

**Codex**

```sh
codex mcp add blooby -- npx -y @divyanshu-patil/blooby mcp
```

**Cursor**: put this in `.cursor/mcp.json`. **Claude Desktop**: Settings, Developer, Edit config, and the same.

```json
{
  "mcpServers": {
    "blooby": { "command": "npx", "args": ["-y", "@divyanshu-patil/blooby", "mcp"] }
  }
}
```

It touches nothing outside the folder it starts in. `--root <folder>` gives it another one.

## In the cloud

1. Copy the link: `https://blooby-opal.vercel.app/mcp`. In Blooby it is under **AI apps**, and in the Studio's **MCP** tab.
2. Paste it into your app:
   - **Claude** (web and desktop): Settings, Connectors, Add custom connector.
   - **ChatGPT**: Settings, Apps & Connectors, Advanced settings, turn on Developer mode, then Create.
   - **Claude Code**: `claude mcp add --transport http blooby https://blooby-opal.vercel.app/mcp`, then `/mcp` and Authenticate.
   - **Cursor**: `{ "mcpServers": { "blooby": { "url": "https://blooby-opal.vercel.app/mcp" } } }` in `.cursor/mcp.json`.
3. A Blooby page opens. Choose what the app may do: **look only**, **ask me first**, or **everything**. Click **Allow**.
4. Ask for something: "Open my project Nori and make it wave twice."

Its changes appear in your Studio as it makes them, and you can undo every one. Disconnect an app under **AI apps** at any time.

An app that cannot sign in takes a personal token instead: **AI apps**, **Personal tokens**, then send it as `Authorization: Bearer <token>`.

## What it can do

It lists about two dozen everyday tools, so that they take little room in the conversation. `search` finds the other two hundred, and `invoke` runs them. An app that can search its own tools may ask for all of them at once: add `?tools=full` to the link.

[Every tool, with its arguments](https://github.com/divyanshu-patil/blooby/blob/main/docs/mcp/tools.md)

## Limits

Per account and minute: 300 calls, 300 pictures, 120 exports. Twelve calls may run at once. `batch_execute` counts as one call however many edits are in it. An app that is refused is told how long to wait.
