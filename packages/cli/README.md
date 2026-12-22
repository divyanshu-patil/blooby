# blooby

Design, animate and export mascots and whole characters from the command line or a coding agent. It runs on your computer and needs no account.

<img src="https://raw.githubusercontent.com/divyanshu-patil/blooby/main/docs/readme/thanks.gif" width="320" alt="A round green mascot pops up and six bright shapes float round it above the word Thanks!" />

```bash
npm install -D @blooby/cli
npx @blooby/cli init                                          # teaches your coding agent, prints the MCP setup
npx @blooby/cli new mascot.blooby.json --preset "Thanks"      # the one above; blooby find lists the rest
npx @blooby/cli preview mascot.blooby.json                    # plays it in your browser and follows the file
npx @blooby/cli export mascot.blooby.json --format lottie -o mascot.json
```

A project is one `.blooby.json` file, the same one the [Blooby editor](https://blooby.app) opens and saves. Keep it in your repo: git is its undo between commands.

`npx @blooby/cli --help` lists every command. After `npm install -g @blooby/cli` it is just `blooby`. `npx @blooby/cli help <capability>` explains one of the 200 and more things it can do to a project.

## Characters

<img src="https://raw.githubusercontent.com/divyanshu-patil/blooby/main/docs/readme/film-pointer.webp" width="720" alt="Four characters watch one cursor cross the frame and each answers its click in its own way" />

A mascot is Blooby's round one with an animation on it. A **character** is anything you can draw: layers, each with a rule of its own for how it follows the gaze, trails, swings, stretches or answers your app. It is one small text file.

```bash
npx @blooby/cli new cat.bloobypuppet --from bram                       # copy a finished one, or start from drawing.svg
npx @blooby/cli preview cat.bloobypuppet                               # alive in your browser, following the file
npx @blooby/cli look cat.bloobypuppet 0s 1.2s 2s --do "poke@1s"        # those moments as one picture
npx @blooby/cli look cat.bloobypuppet 0s..1s/100ms                     # a range, at that interval
npx @blooby/cli critique cat.bloobypuppet                              # what a person would notice, in words
npx @blooby/cli export cat.bloobypuppet --format react -o src/
```

| `--format` | What you get |
|---|---|
| `react`, `react-native`, `web` | One file, 55 to 75 KB (about 20 KB zipped), no player library. It follows the pointer, answers taps, hovers and drags, and takes your app's inputs as props |
| `html` | A page to try it on |
| `dotlottie` | Its states, for a dotLottie player |
| `lottie`, `mp4`, `webm`, `gif`, `png`, `svg` | One state or clip, with whatever `--do` does to it |

`npx @blooby/cli help puppet` is the whole format on one page.

## Formats

For a `.blooby.json` mascot:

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
npx @blooby/cli login                                   # you approve it in your browser
npx @blooby/cli cloud                                   # your projects there
npx @blooby/cli pull "My mascot" -o mascot.blooby.json  # a copy here
npx @blooby/cli push mascot.blooby.json                 # and back to the same project
npx @blooby/cli cloud find "bouncy entrance"            # community presets and your own library
npx @blooby/cli cloud add mascot.blooby.json "<preset>" # put one on the file's timeline
npx @blooby/cli cloud save mascot.blooby.json "My wave" # keep the file's animation in your library
```

- **Nothing is overwritten by surprise.** If the file and the project have both changed, `pull` and `push` stop and say so. `--force` picks a side. `push` never guesses by name; `--new` makes a second project.
- **The login** is kept in `~/.blooby/account.json`, readable only by you. End it with `npx @blooby/cli logout`, or in Blooby under *AI apps*.
- **On a machine with no browser**, make a token in the editor's MCP tab and set it as `BLOOBY_TOKEN`.
- **Your own server:** `npx @blooby/cli login --server http://localhost:3000`.

## When something does not work

```bash
npx @blooby/cli report "swing= has no effect on a mirrored part" \
  --goal "A cat whose two ears swing when its head turns" \
  --description "What was run, what happened, what was expected, and the way round it."
```

It goes to the people who make Blooby, with no account. The skill asks agents to do this whenever they get stuck or have to settle for less, so the tool gets better at what people ask for. It carries the words written, which agent, and the version of blooby, node and system. Your home folder, email addresses and keys are taken out first. `BLOOBY_NO_REPORTS=1` turns it off.

## MCP

`npx @blooby/cli mcp` is a local MCP server over stdio, with the same tools as Blooby's cloud one. It works on files, and only inside the folder it was started in (`--root` picks another).

```bash
claude mcp add blooby -- npx @blooby/cli mcp
```

## Privacy

No analytics. The network is used for fonts, once each, when a project has text, for the account commands, and for `report`.

## Working on it

The engine is `packages/studio/src/engine.ts`; this package is only the way in. `pnpm --filter @blooby/cli build` writes `dist/`, `pnpm --filter @blooby/cli test` runs every command block in the skill on that build. After a capability changes, `npx vitest run src/skill.test.ts -u` rewrites `skill/blooby/references/capabilities.md`.
