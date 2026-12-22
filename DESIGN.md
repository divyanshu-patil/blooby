# Design — one dark room, blooby apricot

> the character is the brightest thing on the screen; everything round it is quiet, close to hand,
> and springs when you touch it

The tokens live once, in `packages/studio/src/index.css` `:root`; every app (web, admin, both
editors) loads that file, then `kit/kit.css` (shell, dashboard, sign-in, legal) and
`kit/tour.css`. Old token names (`--ink`, `--paper`, `--signal`, `--hot`…) are kept as
aliases onto the roles, so a rule written against them is already correct — prefer the
role names in new CSS. There is one theme, dark, as in the tools people animate with.

Roles, springs and state layers come from Material 3 Expressive; the density and the small
corners from editing suites (DaVinci Resolve, After Effects, Figma).

## Colour — roles, not hex

One warm mark, **#FBBF79**, on near-black greys with a hint of violet.

| Role | Value | Use |
|---|---|---|
| `--brand` = `--primary` | `#FBBF79` | **fills**: the one filled button, the picked tool, selected keyframes, handles |
| `--on-primary` | `#472A00` | text and icons on those fills (8:1) — never white |
| `--accent` (`--signal`) / `--primary-text` | `#FBBF79` | **lines and words**: focus rings, sliders, playhead, selection outlines, links (10:1 on a panel) |
| `--primary-container` / `--on-…` | `#4B3A26` / `#FFDDB9` | toggles that are on, selected rows, hovered picks |
| `--secondary-container` / `--on-…` | `#3A332C` / `#F3E1CC` | tonal buttons, nav and tab indicators, tags, filter chips when on |
| `--tertiary` (+ container) | `#C5D06F` / `#3E4412` | olive: "new" dots, badges, clip-driven keyframes, publish chips |
| `--error` (+ container) | `#FF8A80` / `#5C1A17` | destructive and recording only |
| `--success` | `#7BD3A0` | saved, connected |
| `--stage` | `#0F0E12` | the canvas and every thumbnail or preview of it |
| `--paper` | `#131216` | behind the panels |
| `--surface-lowest` (`--panel`) | `#1D1C21` | cards and panels |
| `--surface-low` / `--surface-container` (`--field`) | `#232228` / `#2A292F` | sheets and menus / resting inputs |
| `--surface-high` / `-highest` | `#333138` / `#3D3B43` | hovered fields / slider track |
| `--on-surface` (`--ink`) / `--on-surface-variant` | `#ECE7E1` / `#C2BAB1` | text / secondary text and icons |
| `--muted` | `#A49C94` | helper text (5.3:1 on a field) |
| `--line` / `--line-soft` | `#37353D` / `#2A2930` | hairlines between panels |
| `--inverse-surface` / `--inverse-on-surface` | `#ECE7E1` / `#1D1C21` | snackbars, tooltips |

Higher is lighter: something that floats is a step brighter than what it floats over, and that,
not a shadow, is what separates them. State layers (M3): hover `--hover` (on-surface 8%), press
`--press` (12%), laid over a fill as a `background-image` gradient so one rule works for every tone.

## Shape — small corners

`--r-xs 3 · --r-sm 5 · --r-md 7 · --r-lg 10 · --r-lg-inc 12 · --r-xl 14 · --r-xl-inc 16 · --r-2xl 24 · --r-full`

- Anything you press rests at `--r-btn` (7) and tightens to `--r-press` (5) while pressed.
- Panels 10, dialogs and the stage 14. The mascot is the round thing on the screen.
- Nested radius = outer − padding; never the same radius inside and out.

## Motion — springs

| Token | Curve | Duration | For |
|---|---|---|---|
| `--spring-fast` | `cubic-bezier(.42,1.67,.21,.90)` | `--t-fast` 350ms | presses, toggles, pops, carets |
| `--spring` | `cubic-bezier(.38,1.21,.22,1)` | `--t` 500ms | menus, dialogs, sheets, folds |
| `--spring-slow` | `cubic-bezier(.39,1.29,.35,.98)` | `--t-slow` 650ms | hero moments, chart bars |
| `--fx` / `--fx-fast` | `(.34,.8,.34,1)` / `(.31,.94,.34,1)` | 200 / 150ms | colour and opacity — never overshoot |

These are M3 Expressive's own web fallbacks for its spatial and effects springs. Spatial
things (position, size, shape) bounce; colour never does. Shared keyframes at the end of
index.css: `pop-in`, `scrim-in`, `dialog-in`, `menu-in`, `item-in`, `loading` (the morphing
loading indicator). **Everything stands still under `prefers-reduced-motion`** — one rule, the
last in index.css; don't add motion that bypasses it.

## Type

Google Sans Flex (UI and display) and Google Sans Code (numbers, timecode) from Google
Fonts. The editor is dense: 11.5–13px labels, 13.5px panel titles in sentence case (no
uppercase tracking), 20–36px display on the dashboard and legal pages. Numbers are always
mono with `tabular-nums`.

## Components

- **Top app bar** (editor): wordmark, editable project name pill, undo/redo, then on the right
  composition chip, What's new, help, the ⋯ menu (everything about the file), and **Export**,
  the single filled button.
- **Rail tabs**: icon over label with a pill indicator (`.tabs .tab-ico`) — Design, Effects,
  Eyes, States, AI.
- **Folds** (`Collapsible`, or `Panel fold={…}`): the header is one big press target; the body
  springs in. Rarely-used sections nest under a folded "More options".
- **Floating toolbar**: the stage tools, at the bottom centre of the canvas.
- **Menus / sheets / dialogs**: `--surface-low`, `--shadow-3`, spring in from where they hang.
- **Snackbar** (`.toast`) and **tooltip** (`.m3-tooltip`): inverse surface. `ui/Tooltips.tsx`
  turns every `title` into the styled tooltip — keep writing `title`s.
- **Slider**: 4px track filled in `--accent` to a slim bar handle that narrows while held;
  set `--fill` on the input where the value is known (PropRow does).

## Do / don't

- Do use roles; don't introduce a new hex. Canvas code that can't read variables (the graph
  editor) spells out the same role values with a comment.
- Do keep colour meaningful: brand for "active/selected", tertiary for "new/special", error
  for destructive. Don't use error red for anything that isn't.
- Don't put white text on `--brand`. Do keep `--accent` for lines and `--primary-text` for words
  even though they are the same colour today.
- Do give every new control a `title` — it becomes its tooltip.
- Don't animate colour with a spatial spring, or anything with a duration longer than 650ms.
- Don't put new controls straight into the top bar — the ⋯ menu or a fold is where
  occasional things go.
