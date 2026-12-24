# With your coding agent

Claude Code, Codex, Cursor and others can make a character for you with the same command line you would use. Give them the skill once, then ask in plain words.

## Set it up

Either of these. Both put the same short guide where coding agents look for it.

```sh
npx skills add divyanshu-patil/blooby
```

```sh
npm install -D @divyanshu-patil/blooby
npx blooby init
```

`init` writes `.agents/skills/blooby` (Codex, Cursor and most others) and `.claude/skills/blooby` (Claude Code), and a pointer in `AGENTS.md`. Commit them, and everybody on the project has it.

No MCP server is needed for this. An agent with a terminal is better off with the skill: it loads only when a character is asked for, while an MCP server's tools are read in every conversation.

## Ask for it

Say who it is, where it goes, and what it does when. Leave the drawing to the agent.

> Make a mascot for our plant-care app: Juniper, a small round dragon who looks after your plants. Put her on the empty state in src/Home.tsx. She watches the pointer, waves when you click her, and falls asleep after a minute. Use Blooby.

What helps:

- **One thing that makes it yours.** "Holds a potted seedling" does more than "cute and friendly".
- **The moments, by name.** "Happy when a task is done, sad when one is late" become states your app can switch between.
- **Your colours,** as numbers, if you have them.
- **A picture, if you have one.** Put `reference.png` in the project and say so. The agent can measure itself against it: `blooby look nori.bloobypuppet 0 --against reference.png`.

And when you want it changed, say what you see: "her arms look too long when she waves". It edits a line or two and exports again.

## What it costs

A coding agent pays for everything it reads again on each later step, so we count what it has to read.

- One page of the skill is enough to make a whole character. The others are for special cases.
- `buddy` and the ready-made movements (`use wave`, `use hop`, `use zzz` and ten more) save it from writing hundreds of keyframes.
- `look` answers with a picture and the notes in one step.
- `export` prints the component's inputs and the line to paste, so the generated file is never opened.

You can help:

- Start a fresh conversation for the character. A long one is read again with every step.
- Ask for one character at a time, and say when it is good enough.
- Let it keep the `.bloobypuppet` file in the project. Changing two lines of it is far cheaper than drawing again.

The numbers of our own test, with and without Blooby, are [in the repository](https://github.com/divyanshu-patil/blooby/tree/main/docs/agent-test), prompts and results included.

## If it goes wrong

- **It draws SVG by hand instead.** It did not see the skill. Say "use Blooby: npx blooby", or check that `npx blooby doctor` finds the skill in this folder.
- **It uses an old version.** `npm install -D @divyanshu-patil/blooby@latest`, then `npx blooby init --force`.
- **Something in Blooby fails.** The agent reports it to us with one command, without your code or names. `BLOOBY_NO_REPORTS=1` turns that off.
