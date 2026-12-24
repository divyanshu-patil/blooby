# Start here

Blooby makes animated characters that live in your app. They follow the pointer, react to what people do, and ship as one file you own. There are three ways in, and they all work on the same character.

- **[In your terminal](/docs/cli)**: one command makes a character, another turns it into a component. No account.
- **[With your coding agent](/docs/agents)**: ask Claude Code, Codex or Cursor for a mascot. It uses the same command line.
- **[In the browser](/docs/studio)**: draw and animate by hand in the Studio, with a free account.

## Your first character, in two minutes

You need [Node.js](https://nodejs.org) 22 or later. Open a terminal in your project and run these one at a time:

```sh
npm install -D @divyanshu-patil/blooby
npx blooby new nori.bloobypuppet --from buddy
npx blooby preview nori.bloobypuppet
```

The last one prints an address. Open it: Nori blinks and watches your pointer. Click it and it hops.

Now open `nori.bloobypuppet` in your editor. It is 60 lines of text. Change `fur=#f2a44f` on the `colors` line to `fur=#7cc47f`, save, and look at the browser: it is green.

Put it in your app:

```sh
npx blooby export nori.bloobypuppet --format live -o src/
```

That writes `src/Nori.tsx` in a React project, or a React Native component or a plain JavaScript file if that is what your project uses. The command prints the line to paste:

```tsx
import { Nori } from './Nori';

<Nori mood="happy" style={{ width: 240 }} />
```

Watch somebody do all of it, key by key: **[Your first character in the terminal](/docs/tutorial-cli)**.

## Which kind of character?

| | Blooby Puppet | Blooby Classic |
|---|---|---|
| What it is | Any character: layers that each follow a rule | The round Blooby: one body, two eyes |
| Best for | Your own mascot, anything that reacts to people | A quick wave, a loader, an empty state |
| You start from | A ready character, a drawing (SVG), or nothing | More than a hundred finished animations |
| File | `.bloobypuppet`, short text | `.blooby.json`, a project |
| In your app | React, React Native, web, Lottie, video | Lottie, dotLottie, React Native, video |

Not sure? Take a Puppet.

## Where things are

| You are looking for | It is here |
|---|---|
| The command line | npm: [`@divyanshu-patil/blooby`](https://www.npmjs.com/package/@divyanshu-patil/blooby). [Every command](/docs/cli) |
| The skill for coding agents | `npx skills add divyanshu-patil/blooby`. [Agents](/docs/agents) |
| The MCP server | On your computer: `npx blooby mcp`. In the cloud: `https://blooby-opal.vercel.app/mcp`. [MCP](/docs/mcp) |
| The Studio | [Sign in](/login), then **New project**. [Studio guide](/docs/studio) |
| Tutorials with recordings | [All tutorials](/docs/tutorials) |
| What the files mean | [Files](/docs/files) |
| The source | [github.com/divyanshu-patil/blooby](https://github.com/divyanshu-patil/blooby) |
