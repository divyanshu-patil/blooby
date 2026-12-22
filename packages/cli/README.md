# blooby

Design, animate and export mascots from the command line or a coding agent. It runs on your computer and needs no account.

<img src="https://raw.githubusercontent.com/divyanshu-patil/blooby/main/docs/readme/thanks.gif" width="320" alt="A round green mascot pops up and six bright shapes float round it above the word Thanks!" />

```bash
npm install -D blooby
npx blooby init                                          # teaches your coding agent, prints the MCP setup
npx blooby new mascot.blooby.json --preset "Thanks"      # the one above; blooby find lists the rest
npx blooby preview mascot.blooby.json                    # plays it in your browser and follows the file
npx blooby export mascot.blooby.json --format lottie -o mascot.json
```

A project is one `.blooby.json` file, the same one the [Blooby editor](https://blooby.app) opens and saves. Keep it in your repo: git is its undo between commands.

`npx blooby --help` lists every command. `npx blooby help <capability>` explains one of the 200 and more things it can do to a project.

## Formats

| `--format` | What you get |
|---|---|
| `live` | One component you own, for React Native or React. The head turns, the eyes blink and the mood changes while the app runs: follow a finger, react to a tap, show live data. No player library |
| `react-native` | A component, a `.lottie` and a state machine, for animations the app switches between |
| `dotlottie`, `lottie` | For the web, or any player |
| `mp4`, `webm`, `gif` | Up to 60 fps. Needs `ffmpeg`; without it you get numbered PNGs |
| `png`, `svg` | One moment |

An export says what it had to leave out. `--strict` makes that a failure.

`live` draws the body, the face, the eyes and shapes attached to the face. Hands, legs, text and particles are only in the others.

## With your Blooby account

Optional. These commands are the only ones that talk to Blooby.

```bash
npx blooby login                                   # you approve it in your browser
npx blooby cloud                                   # your projects there
npx blooby pull "My mascot" -o mascot.blooby.json  # a copy here
npx blooby push mascot.blooby.json                 # and back to the same project
npx blooby cloud find "bouncy entrance"            # community presets and your own library
npx blooby cloud add mascot.blooby.json "<preset>" # put one on the file's timeline
npx blooby cloud save mascot.blooby.json "My wave" # keep the file's animation in your library
```

- **Nothing is overwritten by surprise.** If the file and the project have both changed, `pull` and `push` stop and say so. `--force` picks a side. `push` never guesses by name; `--new` makes a second project.
- **The login** is kept in `~/.config/blooby/account.json`, readable only by you. End it with `npx blooby logout`, or in Blooby under *AI apps*.
- **On a machine with no browser**, make a token in the editor's MCP tab and set it as `BLOOBY_TOKEN`.
- **Your own server:** `npx blooby login --server http://localhost:3000`.

## MCP

`npx blooby mcp` is a local MCP server over stdio, with the same tools as Blooby's cloud one. It works on files, and only inside the folder it was started in (`--root` picks another).

```bash
claude mcp add blooby -- npx blooby mcp
```

## Privacy

No analytics. The network is used for fonts, once each, when a project has text, and for the account commands above.

## Working on it

The engine is `packages/studio/src/engine.ts`; this package is only the way in. `pnpm --filter blooby build` writes `dist/`, `pnpm --filter blooby test` runs every command block in the skill on that build. After a capability changes, `npx vitest run src/skill.test.ts -u` rewrites `skill/blooby/references/capabilities.md`.
