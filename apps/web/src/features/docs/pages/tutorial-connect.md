# Connect an AI app

Blooby's MCP server gives an AI app tools to look at a character, change it and check it. One line adds it.

[[film]]

The film adds the server **on your computer** to Claude Code. It works on the files of one folder and needs no account.

> Does your agent have a terminal? Then it can already use Blooby with [the skill](/docs/tutorial-agent), which costs less. The server is for apps without one.

## Every other app, on your computer

These lines are all there is to it. Only the place differs:

```json
{
  "mcpServers": {
    "blooby": { "command": "npx", "args": ["-y", "@divyanshu-patil/blooby", "mcp"] }
  }
}
```

| App | Where |
|---|---|
| Cursor | `.cursor/mcp.json` in the project |
| Claude Desktop | **Settings**, **Developer**, **Edit config** |
| Claude Code | `claude mcp add blooby -- npx -y @divyanshu-patil/blooby mcp` |
| Codex | `codex mcp add blooby -- npx -y @divyanshu-patil/blooby mcp` |

## Claude.ai and ChatGPT: the one in the cloud

These cannot reach your computer, so they work on the projects in your Blooby account.

1. In Blooby, open **AI apps** on the left and copy the link: `https://blooby-opal.vercel.app/mcp`
2. In **Claude**: **Settings**, **Connectors**, **Add custom connector**, paste it. In **ChatGPT**: **Settings**, **Apps & Connectors**, **Advanced settings**, turn on **Developer mode**, then **Create**.
3. A Blooby page opens. Choose how much it may do. **Ask me first** shows you each change before it is made. Click **Allow**.
4. Ask: "Open my project Nori and make it wave twice." Keep the Studio open beside it, and you see it happen.

To disconnect: **AI apps**, then **Disconnect** beside its name.

## If it does not work

| You see | Do this |
|---|---|
| No tools, or "failed to connect" | Start the app again. It reads its servers when it starts |
| `npx` not found, in Claude Desktop | It needs [Node 22](https://nodejs.org) or newer |
| It cannot find your file | The server sees one folder. Add `"--root", "/the/folder"` after `"mcp"` |
| "Too many calls" | It says how long to wait. [The limits](/docs/mcp) |
