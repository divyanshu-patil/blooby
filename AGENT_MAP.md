# Agent map — how the code actually flows

CLAUDE.md says where files are. This says how data moves between them, so an agent can
change something without re-reading 5,000 lines. Terse on purpose. Code wins on conflict.

## Render pipeline (one path for everything)

```
Project ─ evaluateRig(p, t) ─► Rig (tracks sampled, modifiers, appearance → opacity)
        └ composeScene / sceneAt(p, t, comp) ─► SceneItem[]  (buildScene + emitters)
SceneItem[] ─► ui/Mascot.tsx <Shapes>   stage, thumbs, admin splash, raster export
            ─► export/lottie.ts bakeLottie   samples sceneAt per frame, writes shapes
```
- `core/scene.ts buildScene(rig, view, frames?)` walks parent→child. Each layer gets a
  `LayerFrame {x,y,rot,kx,ky,cum,R,head,squash,alpha,parentCum}`. Children use the parent
  frame. `toFrame/fromFrame` convert local↔screen. Stage drags + `placeUnder` use the same frames.
- body: `mascot()` inner fn. Mapped (`surface.mapped`) children project onto the sphere
  of radius `f.R` with head turn `f.head`; flat children use `flatOffset * kx/ky`.
- limb: points a/b/c live in the PARENT frame; `rubberHose(hoseInputOf(...))` → outline.
- text laid out last (may follow another layer's outline via `placed`).
- Anything added to SceneItem must be handled in `Shapes` (preview) AND `bakeLottie`.
- `stretchOf(node)` = scale × clamped `squish`; `pivoted()` moves the centre so roll/scale/
  squish turn about `node.anchor` (CSS transform-origin semantics — anchor alone moves nothing).
- A body with a face GROUP defers its drawing (`heads` map) and emits it in the face's frame.
- A `group`/role `face` on a sphere (`f.R > 0`) passes R, head(+own yaw/pitch), squash down;
  eyes inside a face stay mapped. `pinned()` rewrites a limb's end point to `limb.pin` (WORLD px).
- `SceneItem.trim` → `Shapes` draws the stroke unscaled in px with one measured dash
  (`trimStroke`); lottie writes a `tm` shape in `paintGroups`.
- Per-frame cost (don't regress): `indexTracks` groups tracks by node and node+property once per
  evaluation and `activeTrackFor(…, candidates, nodeTracks)` / `laneOf(…, tracks)` scan only those;
  `valueAt` resolves just its own key (`resolveTracks(p, {nodeId, property})`); `cloneData` (not
  structuredClone) copies the rig; `buildScene` builds a parent→children map once; `path.ts`
  memoises parses by string. Guarded by the valueAt-vs-evaluateRig test in scene.test.ts.

## Motion systems (round 4)
- `core/effects.ts EFFECTS` = the effect stack; params are props `effect.<kind>.<param>`.
  scene.ts: flicker/jitter evaluated (alpha / `boil` path), echo in `composeScene` (re-evaluated
  rig at earlier t → `id~echoK`), the rest travel as `SceneItem.fx` and are drawn by `withEffects`
  in ui/Mascot.tsx. rgbSplit/slices/scanlines/blur are handed down to children (`handedDown`).
- `blend`, `gradient`, `mask` (→ `SceneItem.clip` post-pass from `placed` outlines), goo (parent +
  children share one filter group). Lottie: `bm`, trim `o`; the rest → `bakeLottie().warnings`.
- 2.5D: `depthFrame(z)` = 1000/(1000+z) on world layers; rotateX/Y cos-narrow; on a body they
  add to yaw/pitch. Camera `zoom`; modifiers with nodeId `CAMERA_ID` move the camera.
- Modifiers `walk` (planted feet, `holdUntilMs`, two-bone `knee` IK, `footFacing`), `follow` (spring over past samples), `jelly`
  (outline from vertical velocity). `past` sampler = resolved timeline cache + `modifierMotion` (float/shake/pendulum/walk
  displacement), so drivers feel modifier motion too. Per-kind defaults: `MODIFIERS[k].defaults`.
- Emitters `path:'burst'`: closed-form physics in `emitterItems`; `attract` onto an outline or
  text glyphs (hidden target rebuilt); `emitterPathAt` shared with TrajectoryHandles. Glyphless
  particles draw as dots; `emitterFrame` unit ignores a mascot scaled below 0.1.
- Text `charOffsets` (props `text.char.<i>.*`, `group` rows kept out of PROP_ALIAS), `charOrient`.
- Limb pins: `limb.pin` (end) + `limb.pins[a|b|c]` world px; `pinned()` stretches length to reach.
  How held = `limb.pinOff[k]` (0..1 let go; legacy `true` = 1), keyed as the weight `limb.pin.<k>.on`; `pinned()` lerps each
  point toward its pin by `pinWeight()` (limb.ts) — never read `l.pin` directly. Once that track exists, `pinLimbPoint`
  writes a PIN_BLEND_MS ramp instead of deleting the pin.
- Presets: `core/cinematicPresets.ts` (`settled` = open on rest + looped; `sequence()` joins
  presets). Negative preset-layer zIndex → behind the rig (`addPresetLayers`). Migration 9.

## App mascot kit
- `core/mascotKit.ts mascotKitPresets()` + `KIT_ASSETS` (file → input → state → preset id). Lottie-safe only
  (no filter effects; `mascotKit.test.ts` bakes each). Loops authored closed with `sine()` (no seam snap, tested).
  Hands in front of the body = `mitten{L,R}` art riding the arm point (`mittenHand`). Builds 5 app presets
  (refresh = scrubbed, search, noresults, nosaved, nodecks); migration 10 swaps builtin copies.
- Hit slop: `:where(...)::before` behind children in index.css (end of file).

## Values & keyframes
- `core/props.ts PROPS` table + `getProp/setProp` switch = every animatable property.
  Inspector `PropRow`, timeline lanes, copilot validation all read it.
- `sampleTrack` uses the EARLIER keyframe's `easingOut`. `valueAt(p,node,prop,t)` = what the
  inspector shows; `activeTrackFor` picks the track (clip-sealed, per mascot lane).
- Store writes: `setValue` (autokey/track aware), `writeKeyframe(p,…)`, `layers.writeValue`.
- Undo: `commit(fn,label)` clones project; same label within 700ms coalesces.

## Layers / ownership
- Every timeline has its OWN rig. `p.rig` is the ACTIVE timeline's (every editor action reads/writes it);
  inactive ones keep theirs in `tl.rig`. Change the active timeline only through `switchTimeline(p,id)`
  (types.ts — parks/unparks rigs). Draw/export another state with `asTimeline(p,id)` / `rigOf(p,tl)`, never
  `{...p, activeTimelineId}` (that would pair its tracks with the wrong layers). New timeline = the first mascot only
  (`baseRig`; `emptyRig`, rootId '' until `addMascot`, is the fallback); `addTimeline(name,{copyLayers})`, `duplicateTimeline`.
  Copilot `add_timeline` copies layers unless `copyLayers:false`. Both go through `layers.startLayers`, which brings the
  whole-state ranges along too: without them a copied `ranged` layer is in the new state and never on screen. Migration 11 gave old timelines copies.
- Layer ops in layers.ts touch only the active timeline's tracks; `showLayerIn(...,'everywhere')` copies
  the layer into every other timeline's rig.
- Visibility per timeline: `appearanceAt(tl,node,t)` — no entry → visible unless `node.ranged`.
  A range touching its scope's start/end is stored WITHOUT that number (`layers.openEnded`) so it follows the clip/timeline
  length; `setAppearance(null)` = Reset → a ranged layer gets one open whole-timeline range (never zero, which hides it).
- Floating shapes = `addFloaters` → a world `group` + a `ring` modifier on it. `scene.ts floatRing` moves the group's children
  (index = place and arrival order), times each child's `node.ring`; it writes flatOffset/scale/rotation, so a child's own keys add on top.
  A timeline-scoped ring is left out of clip-seam blends. Spring = `EasingCurve {type:'spring'}` / `easing.ts springAt`, in real ms.
- Badge shapes (flower, softStar, clover, burst, sunburst) = `BADGES` in path.ts; also `MASCOT_KINDS`.
- `core/layers.ts` = every layer op (store + copilot both call it). `removeLayer` cleans
  tracks/appearances/links in the active timeline (the others have their own layers).
- NEW layers are owned by the active state: `ownLayer()` (store.addLayer + copilot add_*)
  sets `ranged` + a whole-timeline appearance. Mascots/faces are not owned (shared rig).
- Mascot = `body` node + parts with `role`. Roles: body, face (group), eyeL/R (in face),
  armL/R (in face via `limbParent`), legL/R (on body). `setFaceRole`, `pinLimb`, `adopt()`
  (reparent keeping screen position, mapped children included) live in layers.ts.
  `mascotOf`, `partOf(rig, mascotId, role)`, `retargetId` map preset ids onto a mascot.

## Presets
- Registry: `defaults.builtinPresets()` = `showcasePresets()` + `textPresets()` + `appPresets()` + moods.
  Builtins must close on their opening pose (`looped()`); showcase.test runs every one.
- Squish presets are NOT presets: `core/squish.ts applySquish` writes keys at the playhead.
  Old projects get new builtins through a `migrate.ts` step (append-only, bump SCHEMA_VERSION).
- Placing: store `addBlock` → tracks offset by clip start + `attachPresetEffects` (modifiers,
  emitters, `addPresetLayers`, appearances). Preview: `presetPreviewProject(project, preset)`.
- Authoring helpers in `core/showcase.ts`: `k, tr, both, squash, uniform, point, words, art, limb`.
- `core/sailorsPresets.ts`: motion as functions of t → `sample()` keeps only needed keys, each with its exact slope as a
  bezier handle (C1, seamless loops). `puppet()` writes a whole character (body over planted feet via the inverted body
  frame, face, arc eyes, front arms/mittens); `framesOf()` maps face px ↔ world (aim a hand at another character).
  Built once and cloned (~100ms). Scenes bring extra mascots as prefixed preset layers (`f1.body`…).
- `derivedDuration`: a `loop` timeline whose `durationOverrideMs` covers its keys ends there (no 200ms tail = no seam hold).

## State machine
- States = timelines. `SmTransition {from,to,conditions,logic,durationMs,easing}`.
  `from === ANY_STATE ('*')` is a RULE: from whatever state is current.
- `concreteTransitions(p)` fans rules out (own edges first, never into itself). Use it
  everywhere the engine's view is needed: `nextTransition`, `toDotLottie`, runtime pack.
- Preview: store `setInputs` → `nextTransition(p, activeId, values)` (chains hops per write).
- UI: `ui/StateGraph.tsx` node editor (drag ports to wire), `Rules` in `ui/StateMachine.tsx`.
- Export: `toDotLottie`, `export/runtime.ts` (RN pack), `export/dotlottie.ts` (import back).
  Contract: `export/engineContract.test.ts`.

## Copilot
- `copilot/tools.ts`: TOOL_NAMES, TOOL_DOCS, `validate`, `describe`, `applyCalls` (runs in one commit).
  Motion tools: set_layer_effect, set_layer_style, add_emitter (burst/attract), add_modifier (camera).
- `copilot/prompt.ts systemPrompt(p, made, playhead, protocol?)` dumps layers/timeline;
  `copilot/client.ts chatJson` → Ollama `/api/chat`, returns `usage`.
- `copilot/agent.ts runAgent`: loop of `{plan,status,calls,done}`; edit tools → `applyCalls`
  per call; agent tools (`runAgentTool`) read/preview/move UI; `find_functions` parses
  `interface Editor` from `store.ts?raw` — doc-comment new store actions there.
- UI `ui/Copilot.tsx` (`RunCard`: activity, tokens, revert/reapply via
  `store.restoreProject`), thread store `copilot/session.ts` (`Turn.run` checkpoint).
- Right-rail tab is store state (`railTab`) so the agent can switch it.

## MCP (docs/mcp/)
- Registry `engine/registry.ts capabilities()`: edit tools (TOOL_DOCS parsed to JSON Schema), store actions
  (`editorFunctions()`, excluded ones in `excludedActions()` with reasons), agent reads, session + host caps via
  `registerCapabilities`. `EditorSession.invoke(id, args)` swaps the session's store snapshot into `useEditor` under a
  global lock → validate (schema, then `normaliseCall`/`validateBatch` for edit tools) → apply → `diffProjects` → OpResult.
  Transactions/checkpoints/idempotency/dryRun/expectedRevision live there.
- API: `routes/mcp.routes.ts` (`/mcp` STATELESS Streamable HTTP — a server per POST — + SDK `mcpAuthRouter` + `/api/mcp/*`), `services/mcp/server.ts`
  (tool list per scope/mode/profile, `callTool`, resources, audit, limits), `host.ts` (project/preset/render/export/job
  caps), `workspace.ts` (cached session per user+project, saved before every mutating call answers, `sync` vs stored version,
  proposals), `auth.service.ts`. Open project/run/jobs/proposals/live feed are in `utils/sharedState.ts` (Redis or memory), so
  any instance serves any call — same code on Render and Vercel. Undo/checkpoints/transactions stay per instance.
- `blooby` (packages/cli) signs in through the same OAuth and calls `project_pull` / `project_push` (host.ts) through `invoke`:
  whole documents, never the "open project", push is compare-and-set on the version the file came from. Which file is
  which project is remembered in the person's config folder (`links.json`), not in the document.
- Editor: `useMcpLive` polls `/api/mcp/live`; CloudEditor adopts a newer AI save via `useAutosave().adoptRemote`.

## Blooby Puppet (packages/studio/src/puppet/)
- `Project.puppet` (text) → `parse` (doc.ts) → `compile` → `Doc` → `start`/`tick`/`markup` (runtime.js). Same path in the Studio,
  the CLI, MCP renders and every export; exports carry `runtime.js` + the `Doc` as they are.
- One `tick`: inputs (spring) → state machine per layer → pose + clip channels `[part, slot]` (−1 = an input, so clips move
  `look`/`turn`) → rules (look, swing, lag, limit, aim, drive) → matrices → pins and hoses → `st.d` (outlines) and `st.m`.
- Twins (`twin=eyeR`) are made in compile, not in the document. `names(p)` lists them, `baseOf` finds the part one mirrors,
  `targets` resolves `eye*` / `a+b`. Any edit that removes or renames a part goes through `forget` / `renamePart` so nothing
  is left pointing at a name that is gone.
- `ik=hand` on the lower bone makes it and its parent reach `hand` (`tick`, after the rules, parents first). The hand hangs from the body, never from
  the arm. Lengths are the drawn ones; `ik=hand,-1` bends the other way; `review.ts` says when it cannot reach. More: `bones:3`, `stretch`, `soft:12`, `mix:.5`
  and the property `ik`, which clips and poses can animate. In the compiled doc the solver sits on the FIRST bone of the limb; the Studio finds a limb with `limbOf`.
- `name bone 80 at=x,y rot=90` is drawn by nobody: a turn, a length and what hangs from it. A bone on a bone starts at its tip. `skin=a,b` on a shape: `compile`
  gives every point a share per bone (nearest first, `blend:` = how wide the joint is), `weights=3:1/0` says otherwise, `runtime.js` moves the points (`q.skin`, `st.B`).
  Points are added where a joint would crease. Soft drawings are bound; plates hang from bones. `copy=part,prop,amount` takes some of what another part does.
- A `hose` with `thick=a,b` is a filled limb (`hose` → `limb` in `runtime.js`): always the same number of points, so it exports as one shape. `side=±2` is an arm:
  the bow flips from outside to below as the hand rises, passing through straight.
- Eyes shut as one outline: variants `/happy` and `/shut` are `arc … thick=` (16 pieces, as an ellipse is split into, so the lids meet evenly) and `blink=shut[,colour]`
  is a weight on them, taken only from what a pose has left (`tick`). `kits.ts` has them; never fade an eye out over a line.
- Gaze: `point()` measures from the parts that blink; those (and what is on them) take `look` at once, every other part has `late: 1` and takes it
  through a second spring (`st.late`), for `look=` and `drive=look.x`. A character where nothing blinks has one spring, as before.
- What swings leans from where it rests and never turns over (`tick`, swing): a quick hop would leave a hat behind and above its head.
- `nodesToPath` rounds corners beside curves too (`fit` is measured along the curve). A pen handle that doubles back is reported by `review.ts`, not corrected.
- `hover` and `press` exist as inputs only when something asks for them (`compile` → `asks`). dotLottie sets them with PointerEnter/Exit/Down/Up.
- Reduced motion: `settle` runs it to where it stops and shows that; web and React Native both.
- Words are outlines (`shape.ts lettering`), so a font must be loaded first: `ensureFonts` / CLI `loadFonts`; `film` forgets its frames when one lands.
- Agent reports: CLI `report.ts` or MCP `report_issue` → `POST /api/reports` (no account, rate-limited) → `agent_reports` → admin Reports.

## Native player (packages/native)
```
compile() → Doc → toBinary() → .blooby → doc.cpp → Instance (runtime.js in C++) → Scene (what to draw)
   → Mesh → BloobyMetal (iPhone) | BloobyGL (Android) | BloobyPainter (iOS simulator, tests)
```
- Down: `source`, `setup` (all props as lines) and `call(op, name, text, x, y)`. Up: `told(type, name, detail)`. Nothing else crosses, so a control is TypeScript and C++ only.
- `setup` is what should be so: new lines are done, lines that have gone are undone.
- Tests: `engine` (same numbers as the web), `pixels` (same picture as the SVG), `gpu` (Metal and OpenGL against CoreGraphics, Mac only), `files` (broken files, with sanitizers).

## Latency (why the API is shaped this way)
- One round trip to the Supabase pooler measures ~580ms from the deployment; an S3 GET ~270ms;
  the median project is 320KB. Request time = the COUNT of serial hops, so the rule is: add a
  hop only if the answer can change.
- `utils/ttlCache.ts` = read-through cache holding the PROMISE (a burst shares one load).
  `utils/invalidate.ts shared(name, forget)` publishes the eviction over Redis so every instance
  drops it; `listenForInvalidations()` in index.ts subscribes. No Redis → local forget + the TTL.
- Cached: the profile behind `req.user` (30s, evicted by every profile write), a project's OWNER
  (10min — a project never changes hands, so it cannot go stale), auth identities (60s).
  Visibility/access are NEVER cached: the owner flips them at will.
- Project JSON never passes through the API. `/data` and every listing carry a presigned
  `dataUrl`; the browser fetches S3 directly. Objects are stored gzipped with `ContentEncoding`,
  so the browser inflates them and a card moves ~7× less; the reader sniffs gzip's magic bytes,
  so pre-compression objects still open. `cloud/client.ts` gzips request bodies too (Express
  inflates them with no server change).
- An owner's autosave is ONE query: `writeAndBump` puts the object, then compare-and-sets the
  version. Order is load-bearing — a failed upload must leave the row on the whole object.
- `config/redis.ts` is optional everywhere. It backs the HTTP rate limiters (so "60 a minute"
  is not 60 per instance), the invalidation channel and `utils/sharedState.ts` (MCP state). The MCP throttle stays in memory.

- Many people at once: what is the same for everybody is made once. The community's first page 30s (`firstPages`, emptied by any project
  update or delete; whether a project is public is still read live when it is opened), the public insights 5min, link cards a day at the CDN.
- One thread answers everybody, so nothing slow may run on it. PNGs are drawn on resvg's own threads (`host.ts png` = `threadedRasterizer`):
  ten cards at once used to stop the server for two seconds. Limits, one per kind of work, are all in `middlewares/rateLimiter.ts`.

## Token use (what an agent pays for)
- It pays for what it writes, and again at every step for all it has read. So: less to read, less to write, fewer steps. The measured rounds are
  in `docs/agent-test/` (`tokens.json`); run one before claiming a change helped, and count cache reads.
- Read: `SKILL.md` + `references/characters.md` make a character (14 KB); the other pages are each for one special case. `help puppet` lists the
  words, `help puppet <word>` explains one (`guide.ts`), and `help puppet all` is the only way to get everything.
- MCP lists `EVERYDAY` (`engine/mcpTools.ts`) and `invoke`; `capabilities_search` finds the other ~230. A tool added there costs every conversation.
- Write: `buddy` to dress instead of drawing, `use wave` (`kits.ts MOTIONS`) instead of keys.
- Steps: `look` = picture + critique in one answer; `export` says what to paste; `init` answers in five lines. Answers name what changed, never
  repeat the document.

## Sharing (Open Graph)
- The site's own card is `apps/web/public/og.png` (`node scripts/launch-film/render.mjs card <out.png>`, after its `build.mjs`).
- `/og/card.png` and `/og/projects/:id.png` (api `routes/og.routes.ts` + `services/og.service.ts`)
  render a 1200×630 card with the SAME renderer as the stage (`sceneAt` → `sceneToSvg` → resvg),
  cropped to `sceneBounds` rather than the composition or the mascot is a dot. PUBLIC projects only —
  a private one gets the generic card and generic words, because an unfurl is done by a stranger's server.
- The app is an SPA, so crawlers can't see per-project tags. `apps/web/vercel.json` rewrites
  `/projects/:id` to `/og/projects/:id` on the API **for known bot user-agents only**; humans get the app.
  That rewrite is the one place the API origin is hardcoded — change it if the API moves.
- `apps/web/index.html` holds the site-wide tags; `%VITE_API_URL%` is substituted by Vite at build.

## Admin
- `apps/admin/src/features/Splashscreens.tsx` builds splash data; `SplashPreview.tsx` renders
  via `sceneAt` + `MascotThumb` (same renderer as the editor).

## UI conventions added
- Design system: DESIGN.md (dark, #FBBF79 as the one warm mark). Right rail = Design, Effects, Eyes, States, AI
  (`railTab` 'ai' and 'mcp' both show the AI tab, with a Copilot / Connect AI apps switch). Inspector
  order: Transform → Fill → content (text/curve/rig/limb/shape) → Stroke → Effects → "More options"
  (nested folds). Project-file actions live in Editor.tsx `MoreMenu`. `Panel fold={{storageKey}}`
  makes any panel collapsible.
- `ui/Tooltips.tsx` (mounted by Editor and Shell) lifts `title` onto an M3 tooltip on hover/focus.
- `kit/Legal.tsx LegalPage` = /privacy and /terms in both apps; its claims must match the code.
- Playback re-renders: `usePlayhead()` for panels; Timeline's `Timecode`/`PlayheadLine`/`BlockTick`/
  `AppearAdd` are the only per-frame parts of the timeline.
- Menus/popovers close on outside click via `useDismiss(open, close, [refs])` in `ui/bits.tsx`.
- Colour text entry: `readHex` (core/color.ts) behind the hex field in `ColorField`.
- Timeline easing popover on a track's last key edits the incoming segment (`curveKf`);
  GraphEditor `segmentOf` does the same for handles. Key drags move BY the drag (3px threshold).
- `setEasingIn` bakes bounce/elastic into keys (`bakedFrom`/`bakedAs`).
- Colours: `ui/ColorPicker.tsx` (portal popover, PASTELS in core/color.ts), `HexColorPicker` for hex strings.
- Roles: `layers.setRole` / `rolesFor` / `ROLE_LABEL`; Layers panel double-click on the tag.
- `layers.applyScaleAsBase` bakes mascot scale into sizes; `PropRow linkTo` links scale X/Y.
- `layers.moveInto` reparents keeping screen position (Layers drag "into", Move out, limb "Attached to").
- `layers.absentHere` / `showLayerIn` — layers owned by other states, "+ here" in Layers.
- `core/poses.ts` POSES + `applyPose` (limbs by role; arms may have an elbow: a,b=elbow,c=hand).
  Stage shows pose handles for every limb of the selected mascot.
- State graph node positions persist in `StateMachineDef.layout` (`setStateNodePosition`).
- Copilot `normaliseCall` splits "body.transform.scale.x" nodeIds; missing-keyframe errors list real times.
- Previews built from a fresh timeline must copy the state's clip-less appearances
  (`presetPreviewProject`, `effectPreviewProject`, SquishPreview) or owned layers vanish.
- Headless visual check: `apps/web/harness.html` exposes `window.__editor` (dev-only).
- Keyframe copy/paste: `copy`/`paste` events in Timeline.tsx, clipboard text `blooby-keyframes:` + JSON.
- Layer/mascot copy/paste (also cross-project, via the system clipboard): `layers.copyLayers` → `LayerClip` (nodes, tracks,
  ranges, modifiers, emitters + their fx tracks (keyed by the effect's id), a mascot's lane blocks + their presets/svgAssets;
  anything scoped to a clip left behind is unscoped onto the timeline's clock, speed undone) → text `blooby-layers:` + JSON;
  `layers.pasteLayers` remaps every id, hangs a part on the same role of the selected mascot, and re-files each unscoped
  key into the target clip of the new layer's lane it lands in (a blockless track is dead under a clip — activeTrackFor). Editor.tsx `copy` (bubble) / `paste` (capture, before keys); Timeline's key copy is capture
  and only when the timeline was clicked last, so it wins over layers.
- `valueAt` samples loop-resolved tracks, same as `evaluateRig`.

## What's New
- `packages/studio/src/whatsNew.ts` RELEASES (newest first) + `unseenReleases(seen)`; seen = `profiles.last_seen_release`
  (session user `lastSeenRelease`, PUT `/api/auth/whats-new`, never backwards) wired by web `App` via `configureWhatsNew`,
  localStorage otherwise. UI `kit/WhatsNew.tsx WhatsNewButton` (editor toolbar, dashboard footer); item tours = driver steps
  on `data-tour` anchors, checked by `whatsNew.test.ts`. Every user-visible change adds an item (CLAUDE.md).

## Docs site and tutorials
- `/docs` = `apps/web/src/features/docs`: `pages.ts` is the list, `pages/*.md` the text, `films/*.json` a tutorial's steps and times. `vite.docs.ts`
  serves the same pages to agents as `/docs/<id>.md` and `/llms.txt`. `docs.test.tsx` checks every link, anchor, command, film and limit in them.
- Both editors open them in a dock beside the stage (`kit/Docs.tsx useDocs`, given the site's `/docs` by `CloudEditor`; `ABOUT` in `puppet/studio/Studio.tsx` is which page belongs to which part).
- The films are recordings of the real terminal and the real Studio: `scripts/tutorials/record.mjs <name>` (its README has the rest), the landing page's too (`landing-*`). A changed
  screen means a new recording, never an edited one. `agent` uses `claude -p`, since the interactive screen shows the owner's name.

## Tests
- `pnpm --filter @blooby/studio test` (vitest, node). Style: script of `it(name, check(v, detail))`.
- `pnpm ci` = lint + typecheck + test across the workspace.
