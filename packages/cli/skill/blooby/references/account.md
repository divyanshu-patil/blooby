# Mixing in the person's Blooby account

Only when the person asks for something of theirs in Blooby: a project they drew in the editor, a preset from the community, or this file in their account. Everything else works without it.

`npx @divyanshu-patil/blooby login` opens their browser. They approve there, and it waits up to five minutes. Say so before you run it. `npx @divyanshu-patil/blooby whoami` tells if this computer is linked already. Where there is no browser, the person can set `BLOOBY_TOKEN` themselves, with a token made in the editor's MCP tab.

## Projects

| | |
|---|---|
| `npx @divyanshu-patil/blooby cloud` | what is in the account |
| `npx @divyanshu-patil/blooby pull "Buddy" -o assets/buddy.blooby.json` | a copy here, to edit and export like any other file |
| `npx @divyanshu-patil/blooby push assets/buddy.blooby.json` | send it back: the same project, or a new one the first time |

A copy remembers which project it came from. When both sides changed, `pull` and `push` stop and say so. Tell the person and let them choose: `--force` throws one side away. An open editor takes a push in by itself, unless it has unsaved work of its own.

## Presets

| | |
|---|---|
| `npx @divyanshu-patil/blooby cloud find "bouncy entrance"` | the community's presets and the person's own library |
| `npx @divyanshu-patil/blooby cloud add assets/buddy.blooby.json "Happy Entrance"` | puts one on the file's timeline; from then on it is part of the file |
| `npx @divyanshu-patil/blooby cloud save assets/buddy.blooby.json "My wave"` | keeps the file's animation in their library, private to them |

## Anything else

`npx @divyanshu-patil/blooby cloud call <capability> '<json>'` runs what the account's Blooby can do, on the project in the account. `npx @divyanshu-patil/blooby cloud call capabilities_search '{"query":"publish"}'` finds them.
