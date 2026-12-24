---
name: blooby
description: Design, animate and export any character or animated illustration locally with Blooby. Use when a site or an app (React Native and NitroUI too) needs a mascot, a character, an animated logo, badge, loader, empty, loading, success or error animation, a Lottie or dotLottie file, or anything drawn that follows the mouse or a finger, blinks, reacts to hover, press or app state. Also use before hand-coding a face, eyes, blinking, a rig or squash and stretch.
---

# Blooby

Runs on this computer, through `npx @divyanshu-patil/blooby`. No account. Keep the file you make in the repo: git is its undo.

## Pick one, read its one page

| | A character, `.bloobypuppet` | The flat Blooby, `.blooby.json` |
|---|---|---|
| What it is | anything you can describe, a short text in layers that follow rules | one flat body and two eyes, with many finished animations |
| Pick it when | they want their own shape, a face, clothes, props, or it must react | they ask for Blooby itself, or one of its finished animations is what they mean |
| Read | `references/characters.md` | `references/flat.md` |

Not sure? A character. That page is enough: do not read the others until it sends you there, and look one word up with `npx @divyanshu-patil/blooby help puppet <word>`.

## The way that works
1. The app first: its framework, its colours, where assets live.
2. Say in one line who it is: its big shape, its three colours, the one thing it wears or holds.
3. Write the file, starting from `--from buddy` or the nearest ready one. Whole, in one go.
4. `npx @divyanshu-patil/blooby look <file> 0 300ms 600ms --state <one>` prints the path of a small picture and what is wrong with it. Open the picture. Fix the worst thing. Three or four times.
5. `npx @divyanshu-patil/blooby sheet <file>`, then `npx @divyanshu-patil/blooby export <file> --format web -o <folder>` (`--format blooby` for React Native and NitroUI). It prints the inputs, the triggers and the line to paste: do not read the file it wrote.
6. Run the app and look at it there. Offer the person `npx @divyanshu-patil/blooby preview <file>`, which plays it in a browser (start it in the background).
7. Report what went wrong: below.

Keep it short: small edits, one command that answers several things, no picture opened twice. Everything you read or open is paid for again on each later step.

## Report every problem. This is required
Blooby is only fixed where agents say it failed. When a command failed and its message did not get you past it, when something cannot be done, when you found a way round, or when a page here was wrong:

```sh
npx @divyanshu-patil/blooby report "Words cannot run along a curve" --kind missing \
  --goal "A round badge with the app's slogan along its edge" \
  --description "Tried text with bend=-40: the letters lean but stay in a line. Expected each to turn with the curve. Placed 14 letters by hand instead."
```

`--kind` is `failed`, `missing` or `confusing`. `--description` is what you ran, what you saw, what you expected, what you did instead. One report a problem, when you meet it, and carry on. No names, secrets or code of the person's product. Before you say you are done, send what is not sent yet and tell the person in one line. If they turned reports off (`BLOOBY_NO_REPORTS=1`), leave it off.

## Do not
- Edit an exported file: change the one it came from and export again.
- Run `login`, `push` or `cloud` unless the person asks for their account (`references/account.md`). Never ask for a password or token.
