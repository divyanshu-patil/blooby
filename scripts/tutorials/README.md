# The tutorial films

The recordings on [the documentation's tutorial pages](https://blooby-editor.vercel.app/docs/tutorials), made by using Blooby and filming the browser window.

```sh
node scripts/tutorials/record.mjs              # all of them
node scripts/tutorials/record.mjs draw states  # some
node scripts/tutorials/record.mjs draw --out /tmp/look   # without touching the ones on the site
```

It needs Node 22, Chrome, ffmpeg, python3 (for a real terminal) and a built command line (`pnpm --filter @divyanshu-patil/blooby build`).
Films land in `apps/web/public/docs/`, their steps in `apps/web/src/features/docs/films/`, and the page shows both. After changing the Studio, film again what changed.

| File | |
|---|---|
| `chrome.mjs` | A browser with a visible pointer and pressed keys, and the camera |
| `terminal.mjs` | A window with a real shell in it, and a Claude Code with nothing of yours |
| `studio.mjs`, `app.mjs` | The Studio on this computer, with an empty practice account |
| `cli` `agent` `draw` `animate` `states` `classic` `connect` | One tutorial each. `step('…')` is what the page says, with the second it was said |

## What is real in them

- **The terminal** is a shell. Every command runs, and what it prints is what it printed.
- **The agent** is a real Claude Code on your own plan, so `agent` and `connect` cost some dollars' worth of tokens each time. It starts without personal settings, servers or memory. Only the waiting is cut (`skip`).
- **The Studio** is the app from `apps/web`, used with real mouse and key events. Behind it is a small server in memory instead of the cloud (`app.mjs`), so nothing here can touch a real account.
- **Two things a camera cannot see:** the system's own dropdown lists (the choice is made without showing the open list), and the mouse pointer, which is drawn on top.
