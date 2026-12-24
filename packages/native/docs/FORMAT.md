# The `.blooby` file

A compiled character: what `compile()` makes of a `.bloobypuppet`, as bytes. You edit the `.bloobypuppet` and export again; nothing turns a `.blooby` back into one.

The table in [`packages/studio/src/puppet/binary.ts`](../../studio/src/puppet/binary.ts) **is** the format. The TypeScript writer and reader are made from it, and so is `cpp/schema.gen.hpp`, which the C++ reader (`cpp/doc.cpp`) is written against.

## The first 20 bytes

| At | Bytes | What |
|---|---|---|
| 0 | 4 | `BLBY` |
| 4 | 1 | Version: 1 |
| 5 | 1 | Bit 0: what follows is deflated |
| 6 | 2 | 0 |
| 8 | 4 | `NEEDS`: a bit for each thing a reader has to know |
| 12 | 4 | Size when unpacked |
| 16 | 4 | CRC-32 of that |

Little-endian. Then records: a field's number, its length, its bytes, and 0 at the end.

## What a value looks like

- **Whole numbers**: seven bits at a time.
- **Numbers**: whole, in hundredths, in hundred-thousandths, or all eight bytes, whichever is the shortest that gives back **the very same double**.
- **Outlines**: as steps from one point to the next.
- **Colours**: four bytes.
- **Names of a list** (eases, caps, blends): their place in it.

## What may change, and how

| Change | What to do | An older player |
|---|---|---|
| A new field that can be ignored | Give it the next number | Passes over it |
| A new field that must not be ignored | The next number, and a bit in `NEEDS` | Says `too-new` |
| A new name in a list | At the **end** of the list, and a bit in `NEEDS` | Says `too-new` |
| Another layout | A new version | Says `too-new` |

Never use a number again for something else, and never change the order of a list. A newer player reads every older file: there is one version so far, and that is the promise.

After a change: `npx vitest run src/puppet/binary.test.ts -u` in `packages/studio` writes `schema.gen.hpp` again.

## What is refused

More than 16 MB unpacked, 4,096 parts, a million points or 64 levels of nesting; a size, a checksum or an index that is wrong; a number that is not finite. `test/files.test.ts` reads 36,000 broken files with the address and undefined-behaviour sanitizers on.

## What goes in

Everything a `.bloobypuppet` can say. Words are in it as outlines, so no font is needed. Blooby Classic (`.blooby.json`) has another model and does not go in.
