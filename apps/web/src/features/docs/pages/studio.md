# The Studio

The Studio is Blooby in the browser. [Sign in](/login) and click **New project**. You choose one of two kinds, and each has its own editor.

- **Blooby Puppet**: draw a character, give its parts rules, animate it, connect it to your app.
- **Blooby Classic**: the round mascot, with 128 finished animations to drop on a timeline.

Everything saves by itself. [[⌘ Z]] undoes, [[⇧ ⌘ Z]] does it again. On Windows and Linux, [[⌘]] is [[Ctrl]] and [[⌥]] is [[Alt]].

## Blooby Puppet

Five pages, in the order you work. They are at the top, and [[⌘ 1]] to [[⌘ 5]].

| Page | What you do there |
|---|---|
| **Draw** [[⌘ 1]] | Shapes, colours, order. The layers are on the left, what is selected is on the right |
| **Rig** [[⌘ 2]] | Bones and IK for limbs, and a rule for each part: does it follow the gaze, swing, trail behind, answer a tap? |
| **Animate** [[⌘ 3]] | Clips: move the playhead, move the part, and a key is written |
| **States** [[⌘ 4]] | What it can be in (calm, happy, asleep), and what takes it from one to the next |
| **Deliver** [[⌘ 5]] | Try it as your app would, then download it |

Never used it before? Follow the tutorials in this order: [draw](/docs/tutorial-draw), [animate](/docs/tutorial-animate), [rig](/docs/tutorial-rig), [states and export](/docs/tutorial-states). Then [build a robot](/docs/tutorial-volt-bones).

**Docs** at the top opens these pages beside your work, at the one for the page you are on.

### Keys on every page

| Key | Does |
|---|---|
| [[⌘ Z]] / [[⇧ ⌘ Z]] | Undo / redo |
| [[L]] | Live: the character moves and follows your pointer while you work |
| [[0]] | Fit the character in the window |
| [[⌘ scroll]] | Zoom, where the pointer is |
| [[Space]] and drag | Move the view (Draw and Rig) |
| [[Esc]] | Leave the tool, then go up to the parent part |

### Keys in Draw and Rig

| Key | Does |
|---|---|
| [[V]] [[H]] | Select, hand |
| [[R]] [[O]] [[P]] | Rectangle, ellipse, pen |
| [[N]] | Pin: holds one point of an outline to another part |
| [[B]] | Bone: click where it starts and where it ends, and go on for the next. [Watch it](/docs/tutorial-rig) |
| [[↵ Enter]] | Edit the points of a drawn shape |
| [[]]] / [[[]] | Forward / back one step |
| [[⇧ ]]] / [[⇧ []] | In front of everything / behind everything, and behind the part it is on |
| [[⌘ G]] | Group |
| [[⌘ D]] | Duplicate |
| [[⌘ A]] | Select everything |
| [[←]] [[→]] [[↑]] [[↓]] | Move by 1. With [[⇧]], by 10 |
| [[⌫ Backspace]] | Delete |

### Keys in Animate

| Key | Does |
|---|---|
| [[Space]] | Play and stop |
| [[←]] / [[→]] | 10 ms back / on. With [[⇧]], 100 ms |
| [[J]] / [[K]] | Previous / next key |
| [[⌥ ←]] / [[⌥ →]] | Move the selected keys |
| [[⌘ C]] / [[⌘ V]] | Copy keys / paste them at the playhead, onto the selected part |
| [[⌘ A]] | Every key of the clip |
| [[G]] | The graph of the movement |
| [[Home]] / [[End]] | Start / end of the clip |

### The same file everywhere

A Puppet project *is* the text of a `.bloobypuppet` file. Download it under **Deliver**, or fetch it with `npx blooby pull "Nori"`. Edit it in the terminal, `npx blooby push` it back, and go on in the browser. [What is in the file](/docs/files)

## Blooby Classic

The stage is in the middle, the timeline under it. Layers are on the left. On the right are the tabs: **Design** for what is selected, **Eyes**, **Effects**, **States**, **Copilot** and **MCP**.

The quickest way in: open **Library** on the left, find an animation, click it. It lands on the timeline as a block. Change its speed, put another after it, and export. [Watch it](/docs/tutorial-classic)

### Keys

| Key | Does |
|---|---|
| [[Space]] | Play and stop |
| [[Home]] | To the start |
| [[V]] [[H]] | Select, hand |
| [[S]] [[P]] [[T]] | Shape, pen, text |
| [[R]] | Turn the mascot's head |
| [[G]] | Guides |
| [[⌘ Z]] / [[⇧ ⌘ Z]] | Undo / redo |
| [[⌘ D]] | Duplicate the layer |
| [[←]] [[→]] [[↑]] [[↓]] | Move by 1. With [[⇧]], by 10 |
| [[⌫ Backspace]] | Delete the layer, or the selected keys |
| [[⌘ C]] / [[⌘ V]] | Copy and paste keys or layers. Paste an SVG and it becomes a layer |
| [[⌘ A]] | Every key on the timeline, after you click in it |
| [[⌘ scroll]] | Zoom. Scroll alone moves the view |
| [[↑]] / [[↓]] in a number field | One up / one down. With [[⇧]], ten |

### Copilot

The **Copilot** tab makes changes from a sentence, in the project you have open: "make the wave slower and add confetti at the end". [[⌘ ↵]] sends. It needs a key for a model, unless the site has one: the tab tells you. Prefer your own AI app? Connect it with [MCP](/docs/mcp).

## Library and Examples

**Examples** holds twelve finished puppets. Opening one makes a copy, yours to take apart. **Library** holds the animations and faces for Blooby Classic: ours, and those other people published.
