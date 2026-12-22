# Every capability

Written from the engine; do not edit. Run one with `npx @divyanshu-patil/blooby call <file> <name> '<json>'`; `npx @divyanshu-patil/blooby help <name>` prints its arguments in full. Names starting with `editor_` are the editor's own buttons: prefer the others.

## mascot

- `set_eye_params` { nodeId, openness?, distanceFromCenter?, length?, scaleX?, scaleY?, rotation?, atMs? } — The editor's set eye params.
- `set_hand_points` { nodeId, shoulder?, hand?, atMs? } — body px, +y down
- `set_hand_rig` { nodeId, rubberHose?, length?, thickness?, bend?, roundness?, taper?, atMs? } — The editor's set hand rig.
- `set_leg_points` { nodeId, hip?, knee?, ankle?, atMs? } — The editor's set leg points.
- `set_leg_rig` { nodeId, rubberHose?, length?, thickness?, bend?, roundness?, taper?, footAngle?, footLength?, footWidth?, atMs? } — footAngle?, footLength?, footWidth?, atMs? }
- `add_mascot` { kind?, name?, x?, y? } — x/y px from the composition centre; left out, it goes in the widest free gap
- `remove_mascot` { mascot } — its parts and clips go; things hung on it stay, in the world
- `duplicate_mascot` { mascot } — a copy beside it, with its own lane of the same clips
- `rename_mascot` { mascot, name } — The editor's rename mascot.
- `set_mascot_transform` { mascot, x?, y?, scale?, rotation?, yaw?, pitch?, atMs? } — x/y its position (px from the centre, or from its leader when it follows one);
- `set_mascot_shape` { mascot, shape, atMs? } — pebble, capsule, roundedRect, blob, octopus, circle…
- `set_mascot_parent` { mascot, follows? } — it follows that mascot's moves, turns and scale;
- `set_face` { nodeId, face } — make a shape or group the mascot's FACE: the eyes
- `add_face` { mascot? } — a face group for a mascot whose face was deleted
- `pin_limb` { nodeId, pinned, point? } — point: "hip"|"knee"|"ankle"|"shoulder"|"elbow"|"hand" (default the end).
- `set_role` { nodeId, role } — the part a layer plays; a hand made a leg gains a knee, a world shape made "body" is a mascot
- `set_pose` { mascot?, pose, atMs? } — move every hand and foot of a mascot into a named pose:
- `editor_add_mascot` { kind, opts? } — A new mascot — a look, or a saved one by template id — selected. Returns its body id.
- `editor_set_face_role` { nodeId, on } — make a layer its mascot's face (any shape or group), or an ordinary layer again
- `editor_apply_pose` { mascotId, pose, keyed } — put every hand and foot of a mascot into a named pose, as keyframes at the playhead when `keyed`
- `editor_set_role` { nodeId, role } — give a layer a part to play ('' for none) — see core/layers.ts setRole
- `editor_add_face` { mascotId } — a face group for a mascot that has none (after its face was deleted), with its eyes and hands
- `editor_pin_limb` { nodeId, on } — plant a limb's end on the ground where it is now, or lift it without a jump
- `editor_pin_limb_point` { nodeId, key, on } — pin (or lift) ONE point of a limb — 'a' hip/shoulder, 'b' knee/elbow (or the end of a two-point limb), 'c' ankle/hand —…
- `editor_apply_eye_action` { eyeIds, actionId } — a blink, squint or close on these eyes, as openness keyframes from the playhead — see core/squish.ts
- `editor_apply_squish_to` { nodeIds, presetId } — a squish preset on several layers at once, in one undo step
- `editor_save_mascot_template` { bodyId, name? } — The Studio's saveMascotTemplate action.
- `character_get` — The project's rule-based character as its whole text (the .bloobypuppet format: guide_get { topic: "character" }), with…
- `character_edit` { from?, text?, edits? } — Makes the project a rule-based character, or changes the one it has: layers with rules (gaze, lag, swing, limits, blink…

## animation

- `set_property` { nodeId, property, value, atMs? } — atMs writes a keyframe, otherwise the base pose.
- `clear_animation` { nodeId?, property? } — drop tracks; omit both to clear the whole timeline
- `add_floaters` { shapes?, mascot?, distance?, size?, lapSeconds?, spin?, pulse?, sway?, staggerMs?, stiffness?, damping?, mass?, startMs?, endMs?, follow?, loop?, name?, x?, y? } — stiffness?, damping?, mass?, startMs?, endMs?, follow?: true|false, loop?: true|false, name?, x?, y? }
- `editor_set_puppet` { text, label? } — Sets the project's rule-based character: the whole text of a .bloobypuppet file (guide: puppet). Its canvas becomes the…
- `editor_set_value` { nodeId, property, value, label? } — The Studio's setValue action.
- `editor_toggle_track` { nodeId, property } — The Studio's toggleTrack action.
- `editor_add_floaters` { opts? } — Shapes that spring out from behind a mascot and float round it, as a group you can tune together or one by one. Returns…
- `editor_apply_scale_as_base` { mascotId } — bake a mascot's current scale into its size, so scale is 1 again and nothing moves
- `get_values` { nodeId, properties, atMs } — what those properties evaluate to at that time
- `evaluate` { times, nodeIds? } — Where every layer is drawn at each time: x, y, w, h, rotation, alpha in composition px. The exact-numbers counterpart o…

## keyframe

- `add_keyframe` { nodeId, property, atMs, value, easing? } — easing anywhere: a name, or a spring { stiffness, damping, mass? } that runs in real time to the next key
- `remove_keyframe` { nodeId, property, atMs } — atMs must match a keyframe listed under "Keyframes"
- `move_keyframe` { nodeId, property, fromMs, toMs } — retime one keyframe; fromMs must match an existing one
- `editor_toggle_keyframe` { nodeId, property } — The Studio's toggleKeyframe action.
- `editor_add_keyframe_now` { nodeId, property } — The Studio's addKeyframeNow action.
- `editor_move_keyframe` { trackId, kfId, time } — The Studio's moveKeyframe action.
- `editor_move_keyframes` { entries } — set several keyframes (from a multi-select drag) to explicit absolute times in one undo step — the caller (drag handler…
- `editor_delete_keyframe` { trackId, kfId } — The Studio's deleteKeyframe action.
- `editor_delete_keyframes` { ids } — The Studio's deleteKeyframes action.
- `editor_set_easing` { trackId, kfId, easing } — The Studio's setEasing action.
- `editor_tween_property` { nodeId, property, target, durationMs, easing } — CURRENT → TARGET for one property: a keyframe holding whatever it reads right now at the playhead, and one at `target` …

## expression

- `create_expression` { name, snapshot } — The editor's create expression.
- `apply_expression` { expression, atMs, easing? } — expression = id or name
- `editor_capture_expression` { name } — The Studio's captureExpression action.
- `editor_rename_expression` { id, name } — The Studio's renameExpression action.
- `editor_apply_expression` { expressionId, atMs, easing? } — The Studio's applyExpression action.

## preset

- `create_preset` { name, durationMs, tracks } — The editor's create preset.
- `add_preset_to_timeline` { preset, index?, mascot? } — preset = id or name; appended if index omitted
- `edit_preset` { preset, name?, durationMs?, tracks? } — tracks REPLACE the preset's tracks; clips already on
- `apply_squish_preset` { nodeId, preset, atMs? } — writes squish.x/squish.y keyframes starting at atMs
- `editor_apply_squish_preset` { nodeId, presetId } — drop a squish preset onto a layer, starting at the playhead — see core/squish.ts
- `editor_save_preset` { name, trackIds, durationMs } — The Studio's savePreset action.
- `editor_rename_preset` { id, name } — The Studio's renamePreset action.
- `editor_delete_preset` { id } — The Studio's deletePreset action.
- `editor_update_preset_from_block` { blockId } — Overwrite the preset a clip came from with that clip's current keyframes.
- `editor_set_preset_color` { id, color } — The Studio's setPresetColor action.
- `search_presets` { query, limit? } — presets whose DATA matches: "squash", "hand wave", "path drawing", "curved text", "multiple mascots", "empty state"… Re…
- `get_preset` { preset } — one preset's actual layers, tracks and keyframes [ms, value, easing], effects and ranges — learn timing and amplitude f…

## effect

- `add_modifier` { nodeId, kind, amount, frequency, amplitude, seed?, phase? } — amount is an intensity percentage, 0-200, where 100 is normal
- `set_camera` { property, value } — perspective is the field-of-view angle
- `add_emitter` { name, glyphs, path?, fromNode?, fromX?, fromY?, toNode?, toX?, toY?, color?, colorTo?, size?, bow?, rateMs?, lifeMs?, count?, fadeStart?, spin?, wobble?, radiusX?, radiusY?, startMs?, endMs?, parts?, velocity?, velocityJitter?, angle?, spread?, drag?, gravity?, turbulence?, attract? } — color?, colorTo?, size?, bow?, rateMs?, lifeMs?, count?, fadeStart?, spin?,
- `set_effect_range` { effect, startMs?, endMs? } — effect = an effect's or emitter's name. Times are from the start of its
- `set_emitter_parts` { emitter, parts } — what an emitter throws. shape is one of:
- `set_layer_effect` { nodeId, kind, params?, color?, enabled?, remove? } — adds or updates ONE effect of a kind on a layer. kind: glow, blur, shadow, rgbSplit, slices, scanlines, flicker, jitter…
- `editor_add_modifier` { m } — The Studio's addModifier action.
- `editor_remove_modifier` { id } — The Studio's removeModifier action.
- `editor_select_emitter` { id } — The Studio's selectEmitter action.
- `editor_add_emitter` { e } — The Studio's addEmitter action.
- `editor_remove_emitter` { id } — The Studio's removeEmitter action.

## shape

- `morph_between` { from, to, atMs, durationMs, easing? } — from/to = expression id or name
- `set_shape` { nodeId, shape, points?, innerRatio?, cornerRadius?, vertexRadius?, rotation?, atMs? } — shape is any id from the shape library: circle, pill, rect, polygon, star, pebble, capsule, roundedRect, blob, octopus,…
- `set_shape_morph` { nodeId, atMs, mode, durationMs? } — how the shape keyframe at atMs becomes the next one; durationMs moves the next
- `editor_set_shape_morph` { nodeId, mode, durationMs? } — how the shape keyframe under the playhead becomes the next one
- `editor_morph_between` { fromId, toId, atMs, durationMs, easing } — The Studio's morphBetween action.

## timeline

- `set_timeline` { durationMs?, loop?, fps? } — loop eases the last frame back onto the first
- `set_block_duration` { block, durationMs } — block = id, name, or 0-based index on the strip
- `remove_block` { block } — The editor's remove block.
- `move_block` { block, index } — The editor's move block.
- `add_timeline` { name, copyLayers? } — a new timeline = a new exported Lottie state. Every state has its OWN layers: copyLayers (default true) starts it with …
- `editor_set_loop` { loop } — The Studio's setLoop action.
- `editor_select_block` { id } — The Studio's selectBlock action.
- `editor_set_active_lane` { lane } — The Studio's setActiveLane action.
- `editor_add_block` { presetId, index?, mascotId? } — `mascotId` puts the clip in that mascot's lane, the preset animating that mascot
- `editor_duplicate_block` { id } — The Studio's duplicateBlock action.
- `editor_remove_block` { id } — The Studio's removeBlock action.
- `editor_set_block_duration` { id, ms } — The Studio's setBlockDuration action.
- `editor_rename_block` { id, name } — The Studio's renameBlock action.
- `editor_set_block_speed` { id, speed } — The Studio's setBlockSpeed action.
- `editor_set_block_loop` { id, loop } — The Studio's setBlockLoop action.
- `editor_set_block_color` { id, color } — The Studio's setBlockColor action.
- `editor_move_block` { id, index } — The Studio's moveBlock action.
- `editor_set_duration_mode` { mode } — The Studio's setDurationMode action.
- `editor_set_timeline_loop` { loop } — The Studio's setTimelineLoop action.
- `editor_set_timeline_duration` { ms } — The Studio's setTimelineDuration action.
- `editor_add_timeline` { name?, opts? } — a new timeline — the base mascot only, or with `copyLayers` a copy of this state's layers (not its animation)
- `editor_duplicate_timeline` { id } — a copy of a timeline: its own copy of the layers, and its clips, keys, effects and ranges
- `editor_rename_timeline` { id, name } — The Studio's renameTimeline action.
- `editor_delete_timeline` { id } — The Studio's deleteTimeline action.
- `editor_set_active_timeline` { id } — The Studio's setActiveTimeline action.
- `editor_adopt_keys_into_block` { blockId } — keys made on the timeline (not in any clip) that fall inside this clip's span become the clip's own — so "Save to prese…
- `timeline_get` { nodeId?, property? } — The active state's timeline with ids: duration, fps, loop, clips, and every track with its keyframes (id, atMs, value, …

## state

- `add_input` { name, type, default?, description? } — a STATE MACHINE input the app sets at runtime. A name that already exists
- `add_transition` { from, to, conditions, logic?, durationMs?, easing? } — from/to are STATE names (timelines). operator is one of:
- `set_state` { state } — make that state (timeline) the active one
- `set_transition` { to, from?, durationMs?, easing?, input? } — CURRENT -> TARGET as ONE direct edge, on a String input "state" set to the
- `add_rule` { input, operator?, value?, state, durationMs?, easing? } — "when <input> <operator> <value>, play <state>" FROM WHATEVER STATE IS CURRENT —
- `show_layer_in_state` { nodeId, everywhere? } — a layer made in ANOTHER state is not on screen here
- `editor_set_state_node_position` { id, at } — where a node sits in the state editor's graph (a state id, or ANY_STATE)
- `editor_set_transition` { afterBlockId, patch } — The Studio's setTransition action.
- `editor_remove_transition` { afterBlockId } — The Studio's removeTransition action.
- `editor_set_state_transition` { id, durationMs, easing? } — the authored blend into a state — what setState uses when given no duration
- `editor_set_state` { nameOrId, opts? } — Programmatic state-machine control (spec §14) — each Timeline is a "state" (matching the dotLottie export, where every …
- `editor_enable_state` { nameOrId, opts? } — The Studio's enableState action.
- `editor_return_to_previous_state` { opts? } — The Studio's returnToPreviousState action.
- `editor_cancel_scheduled_state` — The Studio's cancelScheduledState action.
- `editor_clear_state_transition` — The Studio's clearStateTransition action.
- `editor_set_input` { name, value } — The Studio's setInput action.
- `editor_set_inputs` { values } — several at once, evaluated once — what <Mascot inputs={{...}} /> does per render
- `editor_fire_input` { name } — an Event input: true for exactly one evaluation, then gone
- `editor_reset_inputs` { name? } — Drop the live override for one input, or all of them, so the DECLARED default is what the machine reads again. Deletes …
- `editor_add_input` { input } — Reuses an input already declared under that name rather than duplicating it (§4) — returns the name that ended up in th…
- `editor_update_input` { name, patch } — The Studio's updateInput action.
- `editor_remove_input` { name } — The Studio's removeInput action.
- `editor_add_state_transition` { from, to, conditions? } — The Studio's addStateTransition action.
- `editor_update_state_transition` { id, patch } — The Studio's updateStateTransition action.
- `editor_remove_state_transition` { id } — The Studio's removeStateTransition action.
- `editor_set_initial_state` { timelineId } — The Studio's setInitialState action.
- `editor_go_to_state` { targetId, opts } — CURRENT → TARGET: a direct transition from the active state (or every state) to the target, on the `state` input, then …
- `editor_set_machine_id` { id } — The Studio's setMachineId action.
- `editor_reset_machine` — Clear the machine — every input and every transition — leaving the states and their animation work untouched. Undoable,…
- `editor_reset_state_transition` { timelineId } — Put a state's own blend (the one `setState` uses) back to the defaults.

## layer

- `add_layer` { type, shape?, name?, x?, y?, width?, height?, fill?, attach?, side? } — fill?, attach?: "world"|"mascot", side?: "left"|"right"|"both" }
- `add_svg` { markup, name?, x?, y?, attach? } — a whole <svg>…</svg>; becomes vector paths
- `remove_layer` { nodeId } — The editor's remove layer.
- `duplicate_layer` { nodeId } — The editor's duplicate layer.
- `reorder_layer` { nodeId, to } — the one draw order
- `set_layer_visibility` { nodeId, visible } — the layer list's eye, not animated
- `set_layer_lock` { nodeId, locked } — The editor's set layer lock.
- `set_layer_attachment` { nodeId, mode, anchor? } — "mascot" makes it follow the head (anchor defaults to the body); it lands ON
- `set_layer_appearance_range` { nodeId, startMs?, endMs?, fadeInMs?, fadeOutMs?, clear? } — absolute ms: when the layer EXISTS. Keyframe "opacity" for how it looks.
- `set_layer_parent` { nodeId, parent } — a layer or a mascot to ride; null = the world.
- `set_layer_order` { nodeId, above?, below?, to? } — above/below another layer or MASCOT — a mascot moves as one, parts and all
- `editor_add_node` { node } — The Studio's addNode action.
- `editor_delete_node` { id } — The Studio's deleteNode action.
- `editor_add_layer` { node, opts? } — Layer operations. Each is one commit — one undo step — over the pure function of the same name in core/layers.ts, which…
- `editor_duplicate_layer` { id } — The Studio's duplicateLayer action.
- `editor_copy_layers` { ids? } — the layers `ids` (default: the selection) — a mascot with its parts, keys and clips — as clipboard text for `pasteLayer…
- `editor_paste_layers` { text } — clipboard text from `copyLayers` → NEW layers or mascots in this state, keys and clips included; a part lands on the sa…
- `editor_reorder_layer` { id, to } — The Studio's reorderLayer action.
- `editor_set_attachment` { id, mode, anchorId? } — world ↔ mascot, keeping the layer where it is on screen
- `editor_group_layers` { ids } — The Studio's groupLayers action.
- `editor_ungroup_layer` { id } — The Studio's ungroupLayer action.
- `editor_set_appearance` { nodeId, range, label?, entryId? } — in absolute ms; `null` removes every range so the layer is simply always there
- `editor_show_layers_in` { nodeIds, where } — bring layers owned by another state into this one, or into every state
- `editor_move_into` { nodeId, parentId } — move a layer into another layer (null: the world), keeping it where it is on screen
- `editor_add_svg_asset` { name, markup, viewBox } — Keeps an SVG with the project, so it survives a save and an emitter can point at it.
- `editor_remove_svg_asset` { id } — The Studio's removeSvgAsset action.
- `get_layer` { nodeId } — one layer's settings and every keyframe on it
- `layer_find` { name?, kind?, role?, text?, color?, tolerance? } — Layers by name (contains, any case), kind (body, primitive, svgLayer, limb, group, text…), role (face, eyeL, armR…), wo…

## style

- `set_svg_fill` { nodeId, color?, opacity?, enabled?, atMs? } — any layer's colour: body, eyes, shapes. color [r,g,b] or "#rrggbb"
- `set_svg_stroke` { nodeId, color?, width?, opacity?, enabled?, cap?, join?, atMs? } — any layer's outline
- `set_svg_stroke_width` { nodeId, width, atMs? } — fill and stroke are separate tracks: with atMs each writes a keyframe, so
- `set_layer_style` { nodeId, blend?, mask?, gradient?, charOrient? } — blend: normal|screen|add|multiply|overlay|difference. mask clips the layer (and all it holds) to

## composition

- `set_composition` { width?, height?, preset? } — The editor's set composition.
- `editor_set_composition` { patch } — The Studio's setComposition action.

## text

- `add_text` { content, x?, y?, font?, weight?, size?, color?, attach? } — x/y px from the composition centre (or from the mascot when attach names one).
- `set_text` { nodeId, content, atMs? } — with atMs the words switch at that keyframe
- `set_text_font` { nodeId, family, weight?, italic? } — The editor's set text font.
- `set_text_style` { nodeId, align?, valign?, lineHeight?, letterSpacing?, width?, atMs? } — lineHeight?, letterSpacing?, width?, atMs? }   // width px wraps lines; 0 = no wrap
- `set_text_size` { nodeId, size, atMs? } — px
- `set_text_weight` { nodeId, weight, atMs? } — 100-900: 400 regular, 700 bold
- `set_text_color` { nodeId, color, opacity?, atMs? } — The editor's set text color.
- `set_text_stroke` { nodeId, color?, width?, opacity?, enabled?, atMs? } — The editor's set text stroke.
- `set_text_curve` { nodeId, mode, amount?, radius?, start?, end?, underneath? } — arc: amount 0-1 bends the words that fraction of a full circle (0.3 is a gentle arc),
- `set_text_path` { nodeId, path, offset?, baseline?, reverse?, flip? } — the words run along another layer's outline, live: a curve, any shape, or a MASCOT
- `set_text_path_offset` { nodeId, offset, atMs? } — keyframe it to make the words travel along the path
- `animate_text` { nodeId, effect, startMs?, durationMs?, stagger? } — startMs?, durationMs?, stagger? }
- `editor_add_text` { content?, opts? } — A text layer, selected. `at` is a composition point (where the Text tool was clicked).

## path

- `add_curve` { points, closed?, type?, guide?, name?, attach? } — at least two points; smooth (the default) flows through every one. guide: true
- `add_curve_point` { nodeId, x, y } — joins the curve at the segment nearest (x, y)
- `move_curve_point` { nodeId, index, x, y, atMs? } — index into its points, from 0. With atMs it is a
- `remove_curve_point` { nodeId, index } — a curve keeps at least two points
- `close_curve` { nodeId, closed } — The editor's close curve.
- `reverse_curve` { nodeId } — runs it the other way; text on it starts from the other end
- `editor_curve_to_hose` { nodeId } — a drawn curve becomes a rubber-hose limb through its start, middle and end — see core/layers.ts
- `editor_add_curve` { points, opts? } — A drawn curve from composition points — a pen stroke — selected. Null for under two points.
- `editor_set_curve_type` { nodeId, type } — Smooth, polyline or hand-edited Bézier — switching to Bézier keeps the shape it had.

## selection

- `editor_select_track` { id } — The Studio's selectTrack action.
- `selection_set` { nodeIds } — Selects layers by id or name, like clicking them in the Layers panel. Store actions that act on "the selection" use it.

## project

- `inspect_project` — the project NOW: layers, states, clips, tracks

## agent

- `editor_get_state` { level? } — Everything about the editor right now: revision, unsaved changes, undo depth, the active state, playhead, selection, co…
- `critique` { request } — The copilot's second gate, for you: reads the presets this session wrote — or, with none, the whole active timeline — a…
- `batch_execute` { calls, atomic? } — Runs capability calls in order, each validated and applied exactly as if called alone. atomic (default true): if one fa…

## inspector

- `inspector_get` { nodeId, atMs? } — The inspector for one layer as semantic controls: every property it has, its value at atMs (default the playhead), rest…

## discovery

- `search` { query, scope? } — One search across capabilities, presets (by what their keyframes actually do), layers, properties, effects and easings.…
- `guide_get` { topic } — The knowledge the in-app copilot works from. topic "workflow": the loop to follow. "craft": timing, easing, squash and …
- `capabilities_search` { query?, category?, mutates? } — What Blooby can do, filtered: by words, category, read/write. Returns ids with one-line summaries; capability_get gives…
- `capability_get` { id } — A capability's full description with usage, its argument schema, scope, what it requires and examples.

## playback

- `playhead_set` { atMs } — Moves the playhead. With no atMs on set_property, values land at the playhead; render_frame without atMs renders it.

## viewport

- `viewport_get` — The view onto the canvas: zoom and centre in composition px, and the window render_frame { viewport: true } draws.
- `viewport_set` { zoom?, centerX?, centerY?, fit?, focus?, padding? } — zoom (0.1-8), centerX/centerY (composition px), fit: true to show the whole composition, focus: a layer id or name to f…

## history

- `history_get` — How many steps can be undone and redone, the last step's label, the open transaction and the checkpoints.
- `history_undo` { steps? } — Undoes the last step (or `steps` of them) — exactly the editor's Cmd+Z.
- `history_redo` { steps? } — Redoes what was undone (or `steps` of it).
- `transaction_begin` { label? } — Marks the start of a multi-step change. transaction_rollback puts the document AND its history back exactly as they wer…
- `transaction_commit` — Keeps everything since transaction_begin.
- `transaction_rollback` — Throws away everything since transaction_begin — the document and the undo history return to exactly that moment.
- `checkpoint_create` { name } — Saves the exact document under a name ("before redesign"), for checkpoint_restore or checkpoint_diff later in this sess…
- `checkpoint_list` — Every checkpoint in this session with its time and revision.
- `checkpoint_restore` { name } — Puts the document back exactly as it was at the checkpoint — not regenerated, the same data. It is one undoable step, s…
- `checkpoint_diff` { name } — A structured diff from the checkpoint to now: entities created, deleted, and every changed field with from → to.
