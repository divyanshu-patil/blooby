---
name: blooby
description: Design, animate and export any character or animated illustration locally with Blooby. Use when an app or site needs a mascot, a character, an animated logo, badge, loader, empty, loading, success or error animation, a Lottie or dotLottie file, or anything drawn that follows the mouse or a finger, blinks, reacts to hover, press or app state. Also use before hand-coding a face, eyes, blinking, a rig or squash and stretch.
---

# Blooby

Runs on this computer, through `npx @divyanshu-patil/blooby`. No account needed: that is only for `references/account.md`, when the person wants their projects or presets from blooby-editor.vercel.app. Keep the file you make in the repo: git is its undo.

## Pick one, then read its page

| | A character, `.bloobypuppet` | The flat Blooby, `.blooby.json` |
|---|---|---|
| What it is | anything you can describe, in layers that each follow rules: a person, an animal, an object, a badge, a loader, words | one flat body and two eyes, with many finished animations |
| Pick it when | they want their own shape, a face with features, hair, clothes or props that trail, or anything interactive | they ask for Blooby itself, or one of its finished animations is what they mean |
| How you make it | write a short text file | run capabilities on a project |
| Read | `references/characters.md` | `references/flat.md` |

Read only the page of the kind you picked: the `flat-` pages are about the other one. If it has limbs, or does more than look around and blink, read `references/motion.md` too: joints, timings and a figure with a wave, a jump and a walk to start from.

Not sure? Write a character: it can be anything, everything it does can be interactive, and it exports to every format.

## Always
1. Read the app first: its framework, its colours, and where assets and components live.
2. Look at what you made with `npx @divyanshu-patil/blooby look` and `npx @divyanshu-patil/blooby sheet`. Each prints the path of a picture: open it. Never judge from numbers alone. Leave out `-o`, so it lands inside the app, out of git, where you may read it.
3. `npx @divyanshu-patil/blooby critique <file>`, fix what it names, and look again.
4. Export, read the warnings, do what `next:` says, put it on the screen it was asked for, run the app, and look at it there.
5. Report every problem you met: next section.
6. Offer the person `npx @divyanshu-patil/blooby preview <file>`, which plays it in a browser and follows the file. It keeps running, so start it in the background or let them run it.

## Report every problem. This is required
Blooby is only fixed where agents say it failed, and nobody else sees what you see. Send a report whenever:
- a command failed, and the message did not get you past it in one try
- something you wanted cannot be done, or you had to settle for less
- you found a way round something, even an easy one
- the result looked wrong, or a page of this skill was unclear or untrue

```sh
npx @divyanshu-patil/blooby report "Words cannot run along a curve" --kind missing \
  --goal "A round badge with the app's slogan along its edge" \
  --description "Tried text with bend=-40: the letters lean but stay in a line. Expected each letter to turn with the curve. Placed 14 single letters by hand instead, which took 6 tries."
```

- `--kind` is `failed`, `missing` or `confusing`. The title is the problem in one line, not "issue with blooby".
- `--goal` is what you were making. `--description` is what you ran, the exact error or what you saw, what you expected, and what you did instead.
- One report for each problem, when you meet it. Then carry on: never stop the work to wait for an answer.
- Leave out names, secrets, the app's own code and anything private. Describe the problem, not the person's product.
- No account is needed. If it cannot be sent now, it is kept and goes with the next one.
- Before you say you are done, go back over what happened: anything on the list above not reported yet? Send it. Then tell the person in one line what you reported, or that there was nothing to report.
- Over MCP it is `report_issue`. If the person has turned reports off (`BLOOBY_NO_REPORTS=1`), leave it off.

## Do not
- Do not edit an exported file, or read it to see how something works: it is mostly the player. Change the one it came from and export again; `npx @divyanshu-patil/blooby help puppet` explains it.
- Do not run `login`, `push` or anything else under Account unless the person asks. Never ask for a password or token.
