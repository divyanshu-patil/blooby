# Ask a coding agent for one

One sentence to Claude Code, and a character is on the page of your app. It works the same in Codex, Cursor and others.

[[film]]

The agent in the film is real, and so are its answers. Only the waiting is cut out.

## Try it yourself

```sh
npm install -D @divyanshu-patil/blooby
npx blooby init
```

Then open your agent in that folder and ask. `init` is needed once per project: it is how the agent finds out what Blooby can do.

## What to say

Four things, in any order:

| Say | For example |
|---|---|
| Who it is, with **one** thing that is only theirs | "a small round owl with a letter under one wing" |
| Where it goes | "in the middle of the page in src/App.tsx" |
| What it does when | "hops when you click him, sleeps when nothing happens" |
| That it is Blooby | "with Blooby" |

And afterwards, say what you see: "his eyes are a bit small". You do not need to know what it is called.

## The keys, in Claude Code

| Key | Does |
|---|---|
| [[↵ Enter]] | Send |
| [[⇧ ⇥ Tab]] | Let it edit files without asking each time |
| [[Esc]] | Stop it, to say something else |
| [[⌃ C]] twice | Leave |

`claude -p "…"`, as in the film, asks one thing and stops. `claude -c` goes on with the last conversation.

## What it costs

Making a character takes an agent 5 to 10 minutes. A change takes one or two. In our own test, one character used about 1.7 million tokens, 9 in 10 of them read from the cache, which costs a tenth. [How to use fewer](/docs/agents)

## Keep what it made

It leaves two files in `src/`. The `.bloobypuppet` is the drawing: a short text you or the agent can change. The `.tsx` is made from it. Commit both, and never edit the second by hand.
