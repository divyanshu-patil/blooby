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
| `chrome.mjs` | A browser with a visible pointer, and the camera. Words and pressed keys go in a strip UNDER the picture, so they never cover anything; keys fade after 2.5 s |
| `terminal.mjs` | A window with a real shell in it, and a Claude Code with nothing of yours |
| `studio.mjs`, `app.mjs` | The Studio on this computer, with an empty practice account |
| `cli` `agent` `draw` `animate` `rig` `weights` `states` `classic` `connect` | One tutorial each. `step('…')` is what the page says, with the second it was said, and it stays up long enough to be read |
| `volt.mjs` | The robot in six pieces: `volt-bones` `volt-reach` `volt-walk` `volt-battery` `volt-toss` `volt-states` |
| `stilt.mjs` | The stork on the bike, for the film in `scripts/launch-film/rig.ts`: `leg` `copy` `neck` `letgo` `states` `deliver`, recorded by `takes.mjs` there as pictures without a pointer or words. The film draws those itself |
| `landing.mjs` | The Studio on the landing page, without words: `landing-studio-draw`… and the close-ups, into `apps/web/public/landing/` |

Name things and type numbers inside `fast(() => …)`: it plays three times as fast and says so. What is Blooby's own idea stays at the speed of a person.
`BLOOBY_PACE=.3` shortens every pause, to try a film out. `TUTORIAL_PORT` lets two be recorded side by side.

## What is real in them

- **The terminal** is a shell. Every command runs, and what it prints is what it printed.
- **The agent** is a real Claude Code on your own plan, so `agent` and `connect` cost some dollars' worth of tokens each time. It starts without personal settings, servers or memory. Only the waiting is cut (`skip`).
- **The Studio** is the app from `apps/web`, used with real mouse and key events. Behind it is a small server in memory instead of the cloud (`app.mjs`), so nothing here can touch a real account.
- **Two things a camera cannot see:** the system's own dropdown lists (the choice is made without showing the open list), and the mouse pointer, which is drawn on top.
