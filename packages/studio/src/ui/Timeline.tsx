import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { HexColorPicker } from './ColorPicker';
import { createPortal } from 'react-dom';
import { useEditor, keyframeTimes, writeKeyframe } from '../core/store';
import { compOf } from '../core/comp';
import { appearanceSpans, sceneAt } from '../core/scene';
import { shapeById, shapeIdOf } from '../core/emitters';
import { blockStarts, blocksEnd, characteristicTime, DEFAULT_TRANSITION_EASING, DEFAULT_TRANSITION_MS, explicitTransitionFor, fmtSec } from '../core/timeline';
import { applyEasing, easingLabel, easingShape } from '../core/easing';
import { activeTimeline, MODIFIERS, type Block, type EasingCurve, type Keyframe, type KeyValue, type Project, type Timeline, type Track, type Transition } from '../core/types';
import { findEffect, PROP_LABEL } from '../core/props';
import { MascotThumb } from './Mascot';
import { mascotLabel, mascotOf, mascotsOf } from '../core/mascot';
import { textName } from '../core/layers';
import { GraphEditor } from './GraphEditor';
import { CurveEditor } from './CurveEditor';
import { Icon, NumberField, useDismiss } from './bits';

const FPS_OPTIONS = [12, 15, 24, 25, 30, 50, 60];

const kfKey = (trackId: string, kfId: string) => `${trackId} ${kfId}`;
const parseKfKey = (key: string) => { const [trackId, kfId] = key.split(' '); return { trackId, kfId }; };

/** The color a clip reads as everywhere (strip, track lane, graph) — its own override,
 * else its source preset's, else undefined (no accent, exactly like before clip colors
 * existed). Never the gallery/blank case's problem: those just show no accent either. */
export function clipColor(project: { presets: { id: string; color?: string }[] }, block: Block | undefined): string | undefined {
  if (!block) return undefined;
  return block.color ?? project.presets.find((p) => p.id === block.presetId)?.color;
}

/** `onOpenEffects` lets the editor switch the right rail to the Effects tab when a span
 *  on the strip is clicked — the timeline has no business knowing about tabs itself. */
/** Prefix of keyframes on the system clipboard, so a paste can tell them from text or an SVG. */
const KEYS_MARK = 'blooby-keyframes:';

export function Timeline({ onOpenEffects }: { onOpenEffects?: () => void } = {}) {
  const project = useEditor((s) => s.project);
  const tl = activeTimeline(project);
  // no playhead subscription here: this component is every lane and key, and re-rendering it
  // each frame of playback was most of what made a busy project stutter. The few things that
  // follow the playhead are their own small components below; handlers read it when they run.
  const playheadNow = () => useEditor.getState().playhead;
  const setPlayhead = useEditor((s) => s.setPlayhead);
  const playing = useEditor((s) => s.playing);
  const setPlaying = useEditor((s) => s.setPlaying);
  const loop = useEditor((s) => s.loop);
  const setLoop = useEditor((s) => s.setLoop);
  const autoKey = useEditor((s) => s.autoKey);
  const toggleAutoKey = useEditor((s) => s.toggleAutoKey);
  const selection = useEditor((s) => s.selection);
  const addBlock = useEditor((s) => s.addBlock);
  const removeBlock = useEditor((s) => s.removeBlock);
  const selectedBlockId = useEditor((s) => s.selectedBlockId);
  const selectBlock = useEditor((s) => s.selectBlock);
  const moveBlock = useEditor((s) => s.moveBlock);
  const setBlockDuration = useEditor((s) => s.setBlockDuration);
  const setTransition = useEditor((s) => s.setTransition);
  const removeTransition = useEditor((s) => s.removeTransition);
  const setDurationMode = useEditor((s) => s.setDurationMode);
  const setTimelineDuration = useEditor((s) => s.setTimelineDuration);
  const moveKeyframe = useEditor((s) => s.moveKeyframe);
  const moveKeyframes = useEditor((s) => s.moveKeyframes);
  const deleteKeyframe = useEditor((s) => s.deleteKeyframe);
  const deleteKeyframes = useEditor((s) => s.deleteKeyframes);
  const setEasing = useEditor((s) => s.setEasing);
  const savePreset = useEditor((s) => s.savePreset);
  const setBlockColor = useEditor((s) => s.setBlockColor);
  const commit = useEditor((s) => s.commit);
  const setAppearance = useEditor((s) => s.setAppearance);
  // one lane of clips per mascot; the strip shows the one being worked on
  const activeLane = useEditor((s) => s.activeLane);
  const setActiveLane = useEditor((s) => s.setActiveLane);
  const mascots = mascotsOf(project.rig);
  const lane = activeLane && activeLane !== project.rig.rootId && project.rig.nodes[activeLane]?.kind === 'body' ? activeLane : '';
  const laneMascot = lane || undefined;
  const inLane = tl.blocks.map((b, i) => ({ b, i })).filter(({ b }) => (b.mascotId ?? '') === lane);
  /** a position in this lane's clips, as the index in the timeline's one list of them */
  const globalAt = (k: number) => (k < inLane.length ? inLane[k].i : inLane.length ? inLane[inLane.length - 1].i + 1 : tl.blocks.length);

  const [view, setView] = useState<'tracks' | 'graph'>('tracks');
  const [zoom, setZoom] = useState(1);
  const laneScroll = useRef(0);
  const [stripZoom, setStripZoom] = useState(1);
  const [isolatedBlockId, setIsolatedBlockId] = useState<string | null>(null);
  // multi-select: every selected keyframe as `${trackId} ${kfId}`, click to replace,
  // shift/cmd-click to add or remove one from the set. `sel` (below) is the *primary* one
  // — the easing/curve editor in the transport only makes sense for exactly one at a time.
  const [selKeys, setSelKeys] = useState<Set<string>>(new Set());
  // rubber-band selection over the lanes. `box` is null except while dragging, so the
  // overlay only exists mid-gesture.
  const marquee = useRef<{ x0: number; y0: number; additive: boolean } | null>(null);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  // copied keyframes, held relative to the earliest one so a paste lands as a group at
  // the playhead rather than snapping back to wherever it was cut from
  const clipboard = useRef<{ nodeId: string; property: string; offset: number; value: KeyValue; easingOut: EasingCurve }[]>([]);
  const sel = selKeys.size === 1 ? parseKfKey([...selKeys][0]) : null;
  const setSel = (s: { trackId: string; kfId: string } | null) => setSelKeys(s ? new Set([kfKey(s.trackId, s.kfId)]) : new Set());
  const [curveOpen, setCurveOpen] = useState(false);
  const curveRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  /** whether the last click landed in the timeline — Delete means "these keys" only then */
  const inTimeline = useRef(false);
  useEffect(() => {
    const down = (e: PointerEvent) => { inTimeline.current = !!rootRef.current?.contains(e.target as Node); };
    window.addEventListener('pointerdown', down, true);
    return () => window.removeEventListener('pointerdown', down, true);
  }, []);
  useDismiss(curveOpen, () => setCurveOpen(false), [curveRef]);
  useEffect(() => { if (!sel) setCurveOpen(false); }, [sel]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const lanesRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(760);
  const [stripWidth, setStripWidth] = useState(600);
  /** a keyframe drag: where it was grabbed, and whether it has moved past the click threshold */
  const kfDrag = useRef<{ keys: { trackId: string; kfId: string; startTime: number }[]; anchorStartTime: number; grabX: number; grabMs: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const resize = useRef<{ id: string; startX: number; startMs: number } | null>(null);
  const resizing = useRef(false);
  const durDrag = useRef<{ startX: number; startMs: number } | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  // property-level focus, independent of (and layered on top of) the layer selection
  // that already narrows `visible` — click a track row to solo it, shift-click to build
  // up a multi-focus set. Local to the timeline: it's a view concern, not project data.
  const [focus, setFocus] = useState<Set<string>>(new Set());
  const toggleFocus = (id: string, additive: boolean) => setFocus((f) => {
    if (additive) { const n = new Set(f); n.has(id) ? n.delete(id) : n.add(id); return n; }
    return f.size === 1 && f.has(id) ? new Set() : new Set([id]);
  });
  const dimmed = (id: string) => focus.size > 0 && !focus.has(id);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    // the lanes are as wide as the content, so measure the viewport that holds them
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, e.contentRect.width - 168)));
    ro.observe(el);
    // the Graph view unmounts the lanes: coming back is a NEW element, which has to be
    // observed again (the old observer watched a detached node, and the lanes kept a stale
    // width) and put back where it was scrolled to
    el.scrollLeft = laneScroll.current;
    const keep = () => { laneScroll.current = el.scrollLeft; };
    el.addEventListener('scroll', keep);
    return () => { ro.disconnect(); el.removeEventListener('scroll', keep); };
  }, [view]);

  useEffect(() => {
    const el = stripRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setStripWidth(Math.max(120, e.contentRect.width - 16)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // a selected clip can vanish out from under isolate mode (removed, or a different one
  // picked) — never leave the timeline silently stuck showing a dead clip's empty tracks.
  useEffect(() => {
    if (isolatedBlockId && selectedBlockId !== isolatedBlockId) setIsolatedBlockId(null);
  }, [selectedBlockId, isolatedBlockId]);

  const duration = Math.max(tl.timelineDurationMs, 1);
  const pxPerMs = ((width - 12) / duration) * zoom;
  const laneW = duration * pxPerMs;
  // clip width in the strip is proportional to its own duration, fit to the strip's own
  // viewport at stripZoom=1 (a literal "resize to viewport") — the +/- buttons scale that
  // baseline, same convention as the Tracks/Graph zoom just above it.
  const blockPxPerMs = (stripWidth / Math.max(blocksEnd(tl), 1)) * stripZoom;

  const selectedEmitterId = useEditor((s) => s.selectedEmitterId);
  const visible = useMemo(
    () => {
      // an effect's tracks are keyed by its own id, so selecting one narrows the lanes to
      // it exactly the way selecting a layer does — that IS what opening a band shows you
      const ids = selectedEmitterId ? [...selection, selectedEmitterId] : selection;
      const byNode = ids.length ? tl.tracks.filter((t) => ids.includes(t.nodeId)) : tl.tracks;
      return isolatedBlockId ? byNode.filter((t) => t.blockId === isolatedBlockId) : byNode;
    },
    [tl.tracks, selection, selectedEmitterId, isolatedBlockId],
  );
  const jumps = useMemo(() => keyframeTimes(visible.length ? visible : tl.tracks), [visible, tl.tracks]);
  // the lanes grouped by whose they are: each mascot, then each text, curve and layer
  const grouped = useMemo(() => groupTracks(project, visible), [project, visible]);
  const starts = blockStarts(tl);
  const selectEmitter = useEditor((s) => s.selectEmitter);
  const [showBands, setShowBands] = useState(true);

  /**
   * Open the effect a span belongs to: show the panel it lives in, and scope that panel
   * the same way the effect is scoped, or a clip-scoped effect would not be in the list.
   */
  const openEffect = (id: string, kind: 'modifier' | 'emitter') => {
    const owner = effectSpans.find((e) => e.id === id);
    selectBlock(owner?.blockId ?? null);
    selectEmitter(kind === 'emitter' ? id : null);
    onOpenEffects?.();
  };

  // where each effect actually runs, in absolute timeline time: its scope, narrowed by
  // its own range. One list for modifiers and emitters — they are scoped identically.
  const effectSpans = [
    ...tl.modifiers.map((m) => ({ ...m, label: MODIFIERS[m.kind].label, kind2: 'modifier' as const })),
    ...(tl.emitters ?? []).map((e) => ({ ...e, label: e.name, kind2: 'emitter' as const })),
  ].map((e) => {
    const i = e.blockId ? tl.blocks.findIndex((b) => b.id === e.blockId) : -1;
    const origin = i >= 0 ? blockStarts(tl)[i] : 0;
    const limit = i >= 0 ? tl.blocks[i].durationMs : tl.timelineDurationMs;
    return {
      id: e.id, label: e.label, kind: e.kind2, blockId: e.blockId,
      from: origin + Math.max(0, e.startMs ?? 0),
      to: origin + Math.min(limit, e.endMs ?? limit),
    };
  }).filter((e) => e.to > e.from);

  // Stack overlapping spans into rows. Two effects running at once drew on top of each
  // other, so "SHAKE" and "CONFETTI" came out as one unreadable smear. Greedy: each band
  // takes the first row where it does not touch one already there.
  // A stable hue each, with collisions resolved rather than hoped away: hashing four
  // effects into twelve slots collides about two times in five, and two bands the same
  // colour is exactly what the colour is meant to prevent. Deterministic for a given set.
  const takenHues = new Set<number>();
  const hueOf = effectSpans.map((e) => {
    let slot = hueSlot(e.id, e.label);
    for (let i = 0; i < HUE_SLOTS && takenHues.has(slot); i++) slot = (slot + 1) % HUE_SLOTS;
    takenHues.add(slot);
    return slot * (360 / HUE_SLOTS);
  });

  const effectRows: number[] = [];
  const laneOf = effectSpans.map((e) => {
    let lane = effectRows.findIndex((busyUntil) => busyUntil <= e.from);
    if (lane < 0) { lane = effectRows.length; effectRows.push(0); }
    effectRows[lane] = e.to;
    return lane;
  });

  // a focused track can fall out of `visible` (layer selection changed, track deleted) —
  // an orphaned focus set would just dim every remaining track with nothing emphasized,
  // so drop whatever no longer applies instead of leaving a confusing all-dim view.
  useEffect(() => {
    if (!focus.size) return; // a drag changes `visible` on every move: nothing to set then
    setFocus((f) => {
      const next = new Set([...f].filter((id) => visible.some((t) => t.id === id)));
      return next.size === f.size ? f : next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only what is visible can orphan a focus
  }, [visible]);

  const thumbs = useMemo(
    () => tl.blocks.map((b, i) => {
      const preset = project.presets.find((p) => p.id === b.presetId);
      const rel = preset ? (characteristicTime(preset) / preset.durationMs) * b.durationMs : b.durationMs * 0.45;
      return sceneAt(project, starts[i] + rel, compOf(project));
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tl.blocks, tl.tracks, project.rig, tl.modifiers],
  );

  const goto = (dir: -1 | 1) => {
    const t = Math.round(playheadNow());
    const next = dir < 0 ? [...jumps].reverse().find((k) => k < t - 1) : jumps.find((k) => k > t + 1);
    setPlayhead(next ?? (dir < 0 ? 0 : duration));
  };

  /**
   * Move the playhead. Scrubbing is the ruler's gesture and only the ruler's — dragging
   * anywhere else in the timeline selects keyframes instead.
   *
   * stopPropagation matters here: the ruler is nested inside `.track-lanes`, which owns
   * the marquee, so without it a scrub would start a selection box at the same time.
   */
  const scrub = (e: React.PointerEvent) => {
    if (e.type === 'pointermove' && e.buttons === 0) return;
    e.stopPropagation();
    const r = lanesRef.current!.getBoundingClientRect();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setPlayhead(Math.max(0, Math.min(duration, (e.clientX - r.left) / pxPerMs)));
  };

  /**
   * Rubber-band select. Hit-testing reads the rendered `.kfd` rects rather than
   * recomputing row geometry from track order — the DOM already knows where every
   * diamond ended up, including inside expanded lanes and horizontal scroll.
   */
  const marqueeDown = (e: React.PointerEvent) => {
    // the ruler, keyframes, playhead and duration all handle their own drags and stop
    // the event before it reaches here
    if ((e.target as Element).closest('.kfd, .playhead, .dur-end, .ruler')) return;

    const additive = e.shiftKey || e.metaKey || e.ctrlKey;
    const r = lanesRef.current!.getBoundingClientRect();
    marquee.current = { x0: e.clientX - r.left, y0: e.clientY - r.top, additive };
    lanesRef.current!.setPointerCapture?.(e.pointerId);
    if (!additive) setSelKeys(new Set());
    setBox(null);
  };

  const marqueeMove = (e: React.PointerEvent) => {
    const m = marquee.current;
    if (!m || e.buttons === 0) return;
    const r = lanesRef.current!.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    setBox({ x: Math.min(m.x0, x), y: Math.min(m.y0, y), w: Math.abs(x - m.x0), h: Math.abs(y - m.y0) });
  };

  const marqueeUp = () => {
    const m = marquee.current;
    marquee.current = null;
    // a click with no drag is "clear the selection", already done on pointerdown
    if (!m || !box || (box.w < 3 && box.h < 3)) { setBox(null); return; }

    const r = lanesRef.current!.getBoundingClientRect();
    const hits = new Set(m.additive ? selKeys : []);
    for (const el of lanesRef.current!.querySelectorAll<HTMLElement>('.kfd[data-k]')) {
      const b = el.getBoundingClientRect();
      const cx = b.left + b.width / 2 - r.left, cy = b.top + b.height / 2 - r.top;
      if (cx >= box.x && cx <= box.x + box.w && cy >= box.y && cy <= box.y + box.h) hits.add(el.dataset.k!);
    }
    setSelKeys(hits);
    setBox(null);
  };

  /** Copy/paste of a keyframe selection. Times are stored relative to the earliest key
   *  in the set, so pasting reproduces the group's shape starting at the playhead. */
  const copyKeys = () => {
    const picked = [...selKeys].map(parseKfKey)
      .map(({ trackId, kfId }) => {
        const track = tl.tracks.find((x) => x.id === trackId);
        const kf = track?.keyframes.find((x) => x.id === kfId);
        return track && kf ? { track, kf } : null;
      })
      .filter((x): x is { track: Track; kf: Keyframe } => x !== null);
    if (!picked.length) return false;

    const base = Math.min(...picked.map((p) => p.kf.time));
    clipboard.current = picked.map(({ track, kf }) => ({
      nodeId: track.nodeId,
      property: track.property,
      offset: kf.time - base,
      value: kf.value,
      easingOut: kf.easingOut,
    }));
    return true;
  };

  const pasteKeys = () => {
    if (!clipboard.current.length) return;
    // the playhead NOW, not as of the last render: a paste straight after moving it used the old one
    const at = useEditor.getState().playhead;
    commit((p) => {
      for (const c of clipboard.current) {
        writeKeyframe(p, c.nodeId, c.property, at + c.offset, c.value, c.easingOut);
      }
    }, 'paste keyframes');
  };

  // Timeline-wide shortcuts. Ignored while typing so a name field still receives ⌘C.
  // Copy and paste are clipboard EVENTS, not ⌘C/⌘V keydowns: cancelling the keydown killed every
  // paste in the app (an SVG copied from Figma could never arrive), and a keydown check missed
  // ⌘C with caps lock on. The copy also writes the keys to the system clipboard — otherwise an
  // SVG copied earlier stayed there, Editor.tsx took the paste as a new layer, and the keys never came.
  useEffect(() => {
    const typing = (el: HTMLElement | null) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
    // Delete / Backspace with keys selected in the timeline removes the KEYS — caught first, so
    // the editor's own Delete never takes the whole layer with them
    const onDelete = (e: KeyboardEvent) => {
      if ((e.key !== 'Delete' && e.key !== 'Backspace') || typing(e.target as HTMLElement | null)) return;
      if (!inTimeline.current || !selKeys.size) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      deleteKeyframes([...selKeys].map(parseKfKey));
      setSelKeys(new Set());
    };
    const onKey = (e: KeyboardEvent) => {
      if (typing(e.target as HTMLElement | null)) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setSelKeys(new Set(tl.tracks.flatMap((t) => t.keyframes.map((k) => kfKey(t.id, k.id)))));
      } else if (e.key === 'Escape') setSelKeys(new Set());
    };
    const onCopy = (e: ClipboardEvent) => {
      // keys only when the timeline was the last thing clicked — otherwise ⌘C copies the layers (Editor.tsx)
      if (typing(e.target as HTMLElement | null) || !inTimeline.current) return;
      if (!copyKeys()) return;
      e.clipboardData?.setData('text/plain', KEYS_MARK + JSON.stringify(clipboard.current));
      e.preventDefault();
    };
    const onPaste = (e: ClipboardEvent) => {
      if (typing(e.target as HTMLElement | null)) return;
      const text = e.clipboardData?.getData('text/plain') ?? '';
      if (text.startsWith(KEYS_MARK)) {
        try { clipboard.current = JSON.parse(text.slice(KEYS_MARK.length)); } catch { /* keep what we had */ }
      }
      if (!clipboard.current.length) return;
      e.preventDefault();
      pasteKeys();
    };
    window.addEventListener('keydown', onDelete, true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('copy', onCopy, true);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onDelete, true); window.removeEventListener('keydown', onKey);
      window.removeEventListener('copy', onCopy, true); window.removeEventListener('paste', onPaste);
    };
  });

  const selKf = sel && tl.tracks.find((t) => t.id === sel.trackId)?.keyframes.find((k) => k.id === sel.kfId);
  // A curve belongs to a SEGMENT, stored on the key it leaves. The last key of a track leaves
  // nothing, so editing "its" curve used to change nothing on screen — there the curve shown
  // and edited is the one arriving at it, which is the tween the user is looking at.
  const curveKf = (() => {
    const track = sel && tl.tracks.find((t) => t.id === sel.trackId);
    if (!track || !selKf) return null;
    const i = track.keyframes.indexOf(selKf);
    return i === track.keyframes.length - 1 && i > 0 ? { kf: track.keyframes[i - 1], into: true } : { kf: selKf, into: false };
  })();
  const isolatedBlock = isolatedBlockId ? tl.blocks.find((b) => b.id === isolatedBlockId) : null;
  const colorForBlockId = (id: string | undefined) => (id ? clipColor(project, tl.blocks.find((b) => b.id === id)) : undefined);

  const tickStep = duration > 12000 ? 2000 : duration > 5000 ? 1000 : 500;

  // When the selected layer is on screen: its own lane, above the property lanes, with
  // the range as a bar you drag by either end or by the middle.
  const appearNode = selection.length === 1 && selection[0] !== project.rig.rootId ? project.rig.nodes[selection[0]] : undefined;
  const appearSpans = appearNode ? appearanceSpans(tl, appearNode.id) : [];
  const dragAppear = (entryId: string, grab: 'a' | 'b' | 'both', from: number, to: number) => (down: React.PointerEvent) => {
    if (!appearNode) return;
    const appearSnaps = [...jumps, playheadNow(), ...starts, duration];
    down.preventDefault();
    down.stopPropagation();
    const x0 = down.clientX;
    const reach = 6 / pxPerMs;
    const snap = (v: number, free: boolean) => {
      if (free) return v;
      const hit = appearSnaps.reduce((best, s2) => (Math.abs(s2 - v) < Math.abs(best - v) ? s2 : best), appearSnaps[0]);
      return Math.abs(hit - v) <= reach ? hit : v;
    };
    const move = (e: PointerEvent) => {
      const d = (e.clientX - x0) / pxPerMs;
      let a = from, b = to;
      if (grab === 'a') a = Math.max(0, Math.min(to - 40, snap(from + d, e.shiftKey)));
      else if (grab === 'b') b = Math.min(duration, Math.max(from + 40, snap(to + d, e.shiftKey)));
      else { const w = to - from; a = Math.max(0, Math.min(duration - w, snap(from + d, e.shiftKey))); b = a + w; }
      setAppearance(appearNode.id, { startMs: Math.round(a), endMs: Math.round(b) }, `appear.${appearNode.id}`, entryId);
    };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  // an index, so this re-renders when the playhead crosses into another clip, not every frame
  const activeBlock = useEditor((s) => starts.findIndex((st, i) => s.playhead >= st && s.playhead < st + tl.blocks[i].durationMs));

  return (
    <div className="timeline" ref={rootRef}>
      <div className="transport">
        <button className="btn ghost icon" title="Previous keyframe (,)" aria-label="Previous keyframe" onClick={() => goto(-1)}><Icon name="prev" size={15} /></button>
        {/* the one big control: round to play, squaring off while it plays — M3's shape morph */}
        <button className="play-fab" data-playing={playing} title={playing ? 'Pause (space)' : 'Play (space)'} aria-label={playing ? 'Pause' : 'Play'}
          onClick={() => setPlaying(!playing)}>
          <Icon name={playing ? 'pause' : 'play'} size={18} />
        </button>
        <button className="btn ghost icon" title="Next keyframe (.)" aria-label="Next keyframe" onClick={() => goto(1)}><Icon name="next" size={15} /></button>
        <button className="btn ghost sm" data-tour="loop" aria-pressed={loop} title="Loop playback" onClick={() => setLoop(!loop)}><Icon name="loop" size={14} />Loop</button>
        <Timecode duration={duration} fps={project.fps} />
        <button className="btn ghost sm rec" aria-pressed={autoKey} title="Record every change as a keyframe" onClick={toggleAutoKey}>
          <span className="rec-dot" aria-hidden />Auto-key
        </button>
        <span className="spacer" />
        {selKf && (
          <>
            <span className="hint">{curveKf?.into ? 'easing in' : 'easing'}</span>
            <div style={{ position: 'relative' }} ref={curveRef}>
              <button className="btn sm" data-tour="curve" aria-pressed={curveOpen} onClick={() => setCurveOpen((v) => !v)}
                title="Edit this keyframe's curve">
                {(curveKf?.kf ?? selKf).bakedAs ?? easingLabel((curveKf?.kf ?? selKf).easingOut)} ⌃
              </button>
              {curveOpen && (
                <div style={{ position: 'absolute', top: '100%', right: 0, marginTop: 6, zIndex: 20 }}>
                  <CurveEditor value={(curveKf?.kf ?? selKf).bakedAs ? { type: 'preset', name: (curveKf?.kf ?? selKf).bakedAs! } : (curveKf?.kf ?? selKf).easingOut} onChange={(c) => setEasing(sel!.trackId, (curveKf?.kf ?? selKf).id, c)} />
                </div>
              )}
            </div>
            <button className="btn sm" onClick={() => { deleteKeyframe(sel!.trackId, sel!.kfId); setSel(null); }}>Delete key</button>
          </>
        )}
        {!sel && selKeys.size > 1 && (
          <button className="btn sm" onClick={() => { deleteKeyframes([...selKeys].map(parseKfKey)); setSelKeys(new Set()); }}>
            Delete {selKeys.size} keys
          </button>
        )}
        <div className="seg">
          <button aria-pressed={view === 'tracks'} onClick={() => setView('tracks')}>Tracks</button>
          <button data-tour="graph-toggle" aria-pressed={view === 'graph'} onClick={() => setView('graph')}>Graph</button>
        </div>
        <button className="btn icon sm" title="Zoom out" onClick={() => setZoom((z) => Math.max(1, z / 1.5))}>−</button>
        <button className="btn icon sm" title="Zoom in" onClick={() => setZoom((z) => Math.min(24, z * 1.5))}>+</button>
        <button className="btn sm" disabled={!visible.length}
          title="Save the visible tracks as a reusable preset"
          onClick={() => {
            const name = prompt('Preset name', selection.length ? project.rig.nodes[selection[0]]?.name : 'My preset');
            if (name) savePreset(name, visible.map((t) => t.id), Math.max(200, Math.round(duration)));
          }} data-tour="save-preset">Save preset</button>
      </div>

      <div className="strip-wrap" data-tour="strip">
        <label className="dur-field" title="Total timeline length. Shrinking it clamps any keyframe past the new end onto it — nothing is deleted. It can never go shorter than the blocks tiled below.">
          <span className="t">Duration</span>
          <NumberField className="prop-num" value={Math.round(duration) / 1000} step={0.1}
            onChange={(sec) => setTimelineDuration(Math.max(0.2, sec) * 1000)} />
          <span className="t">s</span>
        </label>
        <select className="sel" style={{ alignSelf: 'center' }} value={tl.durationMode}
          title="How block durations are decided"
          onChange={(e) => setDurationMode(e.target.value as 'custom' | 'even')}>
          <option value="custom">custom</option>
          <option value="even">even</option>
        </select>
        <button className="btn sm" aria-pressed={tl.loop} style={{ alignSelf: 'center' }}
          title="Ease the last moment back to the first, so playback and export loop with no seam"
          onClick={() => commit((p) => { const t2 = activeTimeline(p); t2.loop = !t2.loop; }, 'projloop')}>
          {tl.loop ? 'Loops' : 'Loop'}
        </button>
        <div style={{ display: 'flex', alignSelf: 'center', gap: 2 }}>
          <button className="btn icon sm" title="Shrink clips (fit more of the strip in view)" onClick={() => setStripZoom((z) => Math.max(0.25, z / 1.4))}>−</button>
          <button className="btn icon sm" title="Grow clips" onClick={() => setStripZoom((z) => Math.min(6, z * 1.4))}>+</button>
        </div>
        {isolatedBlock && (
          <button className="btn sm" style={{ alignSelf: 'center' }}
            title="Tracks/Graph below are showing only this clip's own keyframes"
            onClick={() => setIsolatedBlockId(null)}>
            Editing "{isolatedBlock.name}" only · show all
          </button>
        )}
        {mascots.length > 1 && (
          <div className="lane-chips" role="tablist" aria-label="Whose clips">
            {mascots.slice().reverse().map((m) => {
              const key = m.id === project.rig.rootId ? '' : m.id;
              const n = tl.blocks.filter((b) => (b.mascotId ?? '') === key).length;
              return (
                <button key={m.id} role="tab" className="lane-chip" aria-selected={lane === key}
                  title={`${mascotLabel(project.rig, m)}'s clips — they play alongside the other mascots'`} onClick={() => setActiveLane(key)}>
                  <span className="lane-chip-name">{mascotLabel(project.rig, m)}</span><span className="lane-chip-n">{n}</span>
                </button>
              );
            })}
          </div>
        )}
        <div ref={stripRef} className={inLane.length ? 'strip' : 'strip empty'}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes('text/blooby-preset') || e.dataTransfer.types.includes('text/blooby-block-reorder')) {
              e.preventDefault();
              e.dataTransfer.dropEffect = e.dataTransfer.types.includes('text/blooby-block-reorder') ? 'move' : 'copy';
            }
          }}
          onDrop={(e) => {
            const kids = [...e.currentTarget.querySelectorAll('.block')];
            const idx = kids.findIndex((k) => e.clientX < k.getBoundingClientRect().left + k.getBoundingClientRect().width / 2);
            // a place among THIS lane's clips, turned into the timeline's own index
            const target = globalAt(idx < 0 ? kids.length : idx);

            const reorderId = e.dataTransfer.getData('text/blooby-block-reorder');
            if (reorderId) {
              e.preventDefault();
              const from = tl.blocks.findIndex((b) => b.id === reorderId);
              moveBlock(reorderId, from >= 0 && target > from ? target - 1 : target);
              return;
            }
            const presetId = e.dataTransfer.getData('text/blooby-preset');
            if (presetId) { e.preventDefault(); addBlock(presetId, target, laneMascot); }
          }}>
          {!inLane.length && (mascots.length > 1 ? `No clips for ${mascotLabel(project.rig, project.rig.nodes[lane || project.rig.rootId])} yet — drag a preset here, or click one.` : 'Drag a preset here, or click one to append it.')}
          {inLane.map(({ b, i }, li) => {
            const start = starts[i];
            const color = clipColor(project, b);
            return (
              <Fragment key={b.id}>
              <div className="block" data-active={activeBlock === i} data-dragging={dragging === b.id}
                data-selected={selectedBlockId === b.id}
                style={{ width: Math.max(56, b.durationMs * blockPxPerMs), ...(color ? { borderTopColor: color, borderTopWidth: 3 } : {}) }}
                draggable title="Drag to reorder · click to select for editing (effects, inspector) · double-click to isolate its keyframes below"
                onDragStart={(e) => {
                  // a resize just starting on the child handle still targets this
                  // element for native dragstart (per spec, the ancestor draggable
                  // element is always the drag source) — refuse it in that case, or
                  // dragging the resize handle silently reorders the block instead.
                  if (resizing.current) { e.preventDefault(); return; }
                  e.dataTransfer.setData('text/blooby-block-reorder', b.id); e.dataTransfer.effectAllowed = 'move'; setDragging(b.id);
                }}
                onDragEnd={() => setDragging(null)}
                onClick={() => {
                  setPlayhead(start);
                  if (isolatedBlockId && isolatedBlockId !== b.id) setIsolatedBlockId(null);
                  selectBlock(selectedBlockId === b.id ? null : b.id);
                }}
                onDoubleClick={() => { setPlayhead(start); selectBlock(b.id); setIsolatedBlockId(b.id); }}>
                <BlockTick start={start} span={b.durationMs} />
                <button className="x" title="Remove block" onClick={(e) => { e.stopPropagation(); removeBlock(b.id); }}>✕</button>
                <span className="block-color-wrap" title="Clip accent color — shows in the strip, track lanes and graph"
                  onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
                  <HexColorPicker label="Clip accent" value={color ?? '#FBBF79'} onChange={(hex) => setBlockColor(b.id, hex)} />
                </span>
                <MascotThumb className="thumb" scene={thumbs[i]} view={compOf(project)} />
                <span style={{ font: '600 10.5px var(--ui)', width: '100%', textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{b.name}</span>
                <DurInput ms={b.durationMs} label={`${b.name} duration`} locked={tl.durationMode === 'even'}
                  onCommit={(sec) => setBlockDuration(b.id, sec * 1000)} />
                {tl.durationMode === 'custom' && (
                  <div className="block-resize" title="Drag to change duration"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      (e.target as Element).setPointerCapture?.(e.pointerId);
                      resizing.current = true;
                      resize.current = { id: b.id, startX: e.clientX, startMs: b.durationMs };
                    }}
                    onPointerMove={(e) => {
                      const r = resize.current;
                      if (!r || r.id !== b.id) return;
                      const next = r.startMs + (e.clientX - r.startX) / blockPxPerMs;
                      setBlockDuration(b.id, Math.max(60, next));
                    }}
                    onPointerUp={() => { resize.current = null; resizing.current = false; }}
                    onPointerCancel={() => { resize.current = null; resizing.current = false; }} />
                )}
              </div>
              {li < inLane.length - 1 && (
                <TransitionConnector
                  transition={explicitTransitionFor(tl, b.id)}
                  onChange={(patch) => setTransition(b.id, patch)}
                  onRemove={() => removeTransition(b.id)} />
              )}
              </Fragment>
            );
          })}
          <button className="btn icon add-blank-clip" title="Add a blank clip — the rig's own rest pose, ready to animate from scratch"
            onClick={() => addBlock('p_neutral', undefined, laneMascot)}>+</button>
        </div>
      </div>

      <div className="panel flush" style={{ minHeight: 172, flex: 1 }}>
        {view === 'graph' ? (
          <GraphEditor tracks={visible} selected={sel} onSelect={setSel}
            focus={focus} onToggleFocus={toggleFocus} onClearFocus={() => setFocus(new Set())} />
        ) : (
          <div className="tracks" ref={scrollRef}>
            <div className="track-names">
              <div className="ruler" style={{ paddingLeft: 8, display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ position: 'static', transform: 'none' }}>
                  {selection.length || isolatedBlockId
                    ? `${visible.length} track${visible.length === 1 ? '' : 's'}${selection.length ? ' · selected' : ''}`
                    : `${tl.tracks.length} tracks`}
                </span>
                {focus.size > 0 && (
                  <button className="btn ghost sm" style={{ height: 18, padding: '0 6px', fontSize: 10 }}
                    title="Clear property focus" onClick={() => setFocus(new Set())}>
                    {focus.size} focused · show all
                  </button>
                )}
              </div>
              {/* the effect bands sit above the lanes in the other column, so this side
                  needs the same height or every label slips out of line with its lane */}
              {effectSpans.length > 0 && (
                <button className="fxbands-toggle" aria-expanded={showBands}
                  style={{ height: showBands ? effectRows.length * 15 + 3 : 18 }}
                  title={showBands ? 'Hide the effect spans' : 'Show the effect spans'}
                  onClick={() => setShowBands((v) => !v)}>
                  <span className="fold-caret" aria-hidden>›</span>
                  {effectSpans.length} effect{effectSpans.length === 1 ? '' : 's'}
                </button>
              )}
              {appearNode && (
                <div className="appear-name" title="When this layer is on screen — drag the bar's ends">
                  <span>On screen</span><span className="node">{appearNode.name}</span>
                </div>
              )}
              {grouped.map((row) => {
                if (!row.track) return <div key={row.key} className="tgroup"><span className="tgroup-name">{row.group}</span><span className="tgroup-tag">{row.tag}</span></div>;
                const t = row.track;
                const numeric = t.keyframes.every((k) => typeof k.value === 'number');
                return (
                  <div key={t.id} style={{ display: 'contents' }}>
                    <div className="trow" aria-selected={sel?.trackId === t.id}
                      data-focused={focus.has(t.id)} data-dim={dimmed(t.id)}
                      style={!focus.has(t.id) && colorForBlockId(t.blockId) ? { boxShadow: `inset 2.5px 0 0 ${colorForBlockId(t.blockId)}` } : undefined}
                      title="Click to focus this property in Tracks and Graph · shift-click to focus several"
                      onClick={(e) => toggleFocus(t.id, e.shiftKey)}>
                      {numeric ? (
                        <button className="expand" aria-pressed={expanded.has(t.id)} title="Show the value curve"
                          onClick={(e) => { e.stopPropagation(); setExpanded((s) => { const n = new Set(s); if (n.has(t.id)) n.delete(t.id); else n.add(t.id); return n; }); }}>
                          ▸
                        </button>
                      ) : <span className="expand-spacer" />}
                      <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {PROP_LABEL[t.property] ?? t.property}
                      </span>
                      <span className="node">{trackOwner(project, tl, t.nodeId)}</span>
                    </div>
                    {expanded.has(t.id) && numeric && <div className="trow-detail" />}
                  </div>
                );
              })}
              {!visible.length && <div className="empty-note" style={{ padding: 10 }}>Click a stopwatch to animate a property.</div>}
            </div>

            <div className="track-lanes" ref={lanesRef} style={{ width: laneW }}
              onPointerDown={marqueeDown} onPointerMove={marqueeMove} onPointerUp={marqueeUp}>
              {box && <div className="marquee" style={{ left: box.x, top: box.y, width: box.w, height: box.h }} />}
              <div style={{ position: 'relative' }}>
                <div className="ruler" onPointerDown={scrub} onPointerMove={scrub}>
                  {inLane.map(({ b, i }) => (
                    <div key={b.id} className="blockband" title={b.name}
                      style={{ left: starts[i] * pxPerMs, width: b.durationMs * pxPerMs, borderLeftColor: clipColor(project, b) || undefined }}>
                      {b.name}
                    </div>
                  ))}
                  {Array.from({ length: Math.floor(duration / tickStep) + 1 }, (_, i) => i * tickStep).map((t) => (
                    <span key={t} style={{ left: t * pxPerMs }}>{(t / 1000).toFixed(t % 1000 ? 1 : 0)}s</span>
                  ))}
                </div>

                {/* every effect's span, drawn where it actually runs. Dragging a range in
                    the inspector moves a bar here, so "runs from 0.3s to 1.4s" is a thing
                    you can see against the clips rather than two numbers to picture. */}
                {effectSpans.length > 0 && (
                  <div className="fxbands" style={{ height: showBands ? effectRows.length * 15 + 3 : 18 }}>
                    {showBands && effectSpans.map((e, i) => (
                      <button key={e.id} className={`fxband${e.id === selectedEmitterId ? ' on' : ''}`}
                        title={`${e.label} — ${fmtSec(e.from)} to ${fmtSec(e.to)} · click to open it`}
                        // clicking a span opens the thing that drew it: an effect visible
                        // on the strip with no way to reach it from there is a dead end.
                        // The pointerdown has to stop here too — .track-lanes owns the
                        // marquee, and it captures the pointer, so the click never forms.
                        onPointerDown={(ev) => ev.stopPropagation()}
                        onClick={(ev) => { ev.stopPropagation(); openEffect(e.id, e.kind); }}
                        style={{
                          left: e.from * pxPerMs, width: Math.max(2, (e.to - e.from) * pxPerMs), top: laneOf[i] * 15,
                          // a colour per effect, so two spans running at once are told
                          // apart at a glance rather than by reading them
                          '--fx': `${hueOf[i]}`,
                        } as React.CSSProperties}>
                        <span>{e.label}</span>
                      </button>
                    ))}
                  </div>
                )}
                {appearNode && (
                  <div className="appear-lane" onPointerDown={(e) => e.stopPropagation()}>
                    {appearSpans.length ? appearSpans.map(({ entry, from, to }) => (
                      <div key={entry.id} className="appear-bar" style={{ left: from * pxPerMs, width: Math.max(4, (to - from) * pxPerMs) }}
                        title={`${appearNode.name} on screen ${fmtSec(from)} → ${fmtSec(to)} — drag to move, drag an end to trim (shift: no snapping)`}
                        onPointerDown={dragAppear(entry.id, 'both', from, to)}>
                        {!!entry.fadeInMs && <span className="appear-fade in" style={{ width: Math.min(entry.fadeInMs * pxPerMs, (to - from) * pxPerMs) }} />}
                        {!!entry.fadeOutMs && <span className="appear-fade out" style={{ width: Math.min(entry.fadeOutMs * pxPerMs, (to - from) * pxPerMs) }} />}
                        <span className="appear-grip a" onPointerDown={dragAppear(entry.id, 'a', from, to)} />
                        <span className="appear-grip b" onPointerDown={dragAppear(entry.id, 'b', from, to)} />
                      </div>
                    )) : (
                      <AppearAdd pxPerMs={pxPerMs}
                        onSet={(at) => setAppearance(appearNode.id, { startMs: Math.round(at), endMs: Math.round(duration) })} />
                    )}
                  </div>
                )}
                {grouped.map((row) => {
                  if (!row.track) return <div key={row.key} className="tgroup-lane" />;
                  const t = row.track;
                  const numeric = t.keyframes.every((k) => typeof k.value === 'number');
                  return (
                    <div key={t.id} style={{ display: 'contents' }}>
                      <div className="lane" data-focused={focus.has(t.id)} data-dim={dimmed(t.id)}>
                        {t.keyframes.length > 1 && (
                          <span className="seg-fill" style={{ left: t.keyframes[0].time * pxPerMs, width: (t.keyframes[t.keyframes.length - 1].time - t.keyframes[0].time) * pxPerMs }} />
                        )}
                        {t.keyframes.map((k) => (
                          <span key={k.id} className="kfd" data-k={kfKey(t.id, k.id)}
                            data-sel={selKeys.has(kfKey(t.id, k.id))} data-shape={easingShape(k.easingOut)}
                            style={{ left: k.time * pxPerMs }}
                            title={`${(k.time / 1000).toFixed(2)}s · ${typeof k.value === 'string' ? `${shapeById(shapeIdOf(k.value) ?? '')?.name ?? 'custom shape'} · ` : ''}${easingLabel(k.easingOut)} — shift/cmd-click to select several`}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              (e.target as Element).setPointerCapture?.(e.pointerId);
                              const key = kfKey(t.id, k.id);
                              const additive = e.shiftKey || e.metaKey || e.ctrlKey;
                              let next: Set<string>;
                              if (additive) { next = new Set(selKeys); next.has(key) ? next.delete(key) : next.add(key); }
                              else next = selKeys.has(key) && selKeys.size > 1 ? new Set(selKeys) : new Set([key]);
                              setSelKeys(next);
                              if (!next.has(key)) { kfDrag.current = null; return; }
                              const group = [...next].map(parseKfKey).map(({ trackId, kfId }) => {
                                const kf = tl.tracks.find((x) => x.id === trackId)?.keyframes.find((x) => x.id === kfId);
                                return { trackId, kfId, startTime: kf?.time ?? 0 };
                              });
                              const r0 = lanesRef.current!.getBoundingClientRect();
                              kfDrag.current = { keys: group, anchorStartTime: k.time, grabX: e.clientX, grabMs: (e.clientX - r0.left) / pxPerMs, moved: false };
                            }}
                            onPointerMove={(e) => {
                              const d = kfDrag.current;
                              if (!d) return;
                              e.stopPropagation();
                              // a click is not a drag: nothing moves until the pointer has travelled 3px
                              if (!d.moved && Math.abs(e.clientX - d.grabX) < 3) return;
                              d.moved = true;
                              const r = lanesRef.current!.getBoundingClientRect();
                              // RELATIVE to where it was grabbed — a key grabbed by its edge must not
                              // jump so its centre sits under the pointer
                              const wanted = d.anchorStartTime + (e.clientX - r.left) / pxPerMs - d.grabMs;
                              const snap = [...jumps, playheadNow()].find((j) => Math.abs(j - wanted) < 6 / pxPerMs && Math.abs(j - d.anchorStartTime) > 0.5);
                              const delta = (snap ?? wanted) - d.anchorStartTime;
                              if (d.keys.length > 1) moveKeyframes(d.keys.map((x) => ({ trackId: x.trackId, kfId: x.kfId, time: x.startTime + delta })));
                              else moveKeyframe(d.keys[0].trackId, d.keys[0].kfId, d.keys[0].startTime + delta);
                            }}
                            onPointerUp={() => { kfDrag.current = null; }}
                            onDoubleClick={() => {
                              if (selKeys.size > 1 && selKeys.has(kfKey(t.id, k.id))) deleteKeyframes([...selKeys].map(parseKfKey));
                              else deleteKeyframe(t.id, k.id);
                              setSelKeys(new Set());
                            }} />
                        ))}
                      </div>
                      {expanded.has(t.id) && numeric && (
                        <div className="lane-detail">
                          <Sparkline track={t} width={laneW} height={40} pxPerMs={pxPerMs} />
                        </div>
                      )}
                    </div>
                  );
                })}
                <PlayheadLine pxPerMs={pxPerMs} />
                <div className="dur-end" style={{ left: duration * pxPerMs }} title="Drag to change the timeline's total duration"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    (e.target as Element).setPointerCapture?.(e.pointerId);
                    durDrag.current = { startX: e.clientX, startMs: duration };
                  }}
                  onPointerMove={(e) => {
                    const d = durDrag.current;
                    if (!d) return;
                    e.stopPropagation();
                    setTimelineDuration(d.startMs + (e.clientX - d.startX) / pxPerMs);
                  }}
                  onPointerUp={() => { durDrag.current = null; }}
                  onPointerCancel={() => { durDrag.current = null; }} />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Seconds in, milliseconds out — only on Enter or blur, so typing "1." works. */
/* The parts of the timeline that follow the playhead, each subscribed on its own. */
function Timecode({ duration, fps }: { duration: number; fps: number }) {
  const playhead = useEditor((s) => s.playhead);
  return (
    <>
      <span className="tc">{(playhead / 1000).toFixed(2)}<span className="dim">s / {(duration / 1000).toFixed(2)}s</span></span>
      <span className="tc dim">f{Math.round((playhead / 1000) * fps)}</span>
    </>
  );
}

function PlayheadLine({ pxPerMs }: { pxPerMs: number }) {
  const at = useEditor((s) => s.playhead);
  return <div className="playhead" style={{ transform: `translateX(${at * pxPerMs}px)` }} />;
}

/** where the playhead is inside this clip's card — null (and no re-render) while it is elsewhere */
function BlockTick({ start, span }: { start: number; span: number }) {
  const f = useEditor((s) => (s.playhead >= start && s.playhead < start + span ? (s.playhead - start) / span : null));
  return f === null ? null : <span className="tick" style={{ left: `${f * 100}%` }} />;
}

function AppearAdd({ pxPerMs, onSet }: { pxPerMs: number; onSet: (at: number) => void }) {
  const at = useEditor((s) => s.playhead);
  return (
    <button className="appear-add" style={{ left: at * pxPerMs }}
      title="Always on screen. Click to make it appear from the playhead to the end."
      onClick={() => onSet(at)}>
      always · set range from here
    </button>
  );
}

function DurInput({ ms, label, locked, onCommit }: { ms: number; label: string; locked: boolean; onCommit: (sec: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input className="dur" aria-label={label} readOnly={locked}
      value={draft ?? fmtSec(ms)}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => {
        const n = parseFloat(draft ?? '');
        if (Number.isFinite(n) && n > 0) onCommit(n);
        setDraft(null);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') { setDraft(null); (e.target as HTMLInputElement).blur(); }
      }} />
  );
}

/**
 * The visible, editable seam between two clips (spec §9) — never invisible metadata.
 * Every seam morphs by default now (no more silent hard cuts), so this reads three states:
 * a faint "⋯" means the implicit default (250ms easeInOut, nothing stored yet) is doing
 * the work; a filled "◆" means someone customized it; a hollow "–" means it was explicitly
 * turned off (`durationMs: 0`) for an intentional hard cut, the one opt-out that exists.
 */
function TransitionConnector({ transition, onChange, onRemove }: {
  transition: Transition | undefined;
  onChange: (patch: Partial<Pick<Transition, 'durationMs' | 'easing'>>) => void;
  onRemove: () => void;
}) {
  const isNone = transition?.durationMs === 0;
  const effective = transition ?? { durationMs: DEFAULT_TRANSITION_MS, easing: DEFAULT_TRANSITION_EASING };
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const btn = useRef<HTMLButtonElement>(null);
  const popover = useRef<HTMLDivElement>(null);

  // .strip clips overflow-y (the same reason the cut-button hit area had to move inline
  // rather than hang off the block's edge) — an absolutely-positioned popover here would
  // be invisible, not just clipped at the corner. Portal it to <body> as position:fixed
  // instead, computed from the trigger's real screen position, and close on scroll/outside
  // click since it's no longer anchored in the DOM to move or get dismissed automatically.
  useEffect(() => {
    if (!open) return;
    const place = () => {
      const r = btn.current?.getBoundingClientRect();
      if (r) setPos({ top: r.bottom + 6, left: r.left + r.width / 2 });
    };
    place();
    const onOutside = (e: PointerEvent) => {
      const t = e.target as Node;
      if (btn.current?.contains(t) || popover.current?.contains(t)) return;
      setOpen(false);
    };
    window.addEventListener('scroll', () => setOpen(false), { capture: true, once: true });
    document.addEventListener('pointerdown', onOutside, true);
    return () => document.removeEventListener('pointerdown', onOutside, true);
  }, [open]);

  return (
    <div className="flex w-[22px] flex-none items-center justify-center self-stretch">
      <button ref={btn}
        className={`flex h-6 w-6 items-center justify-center rounded-full border text-[11px] leading-none transition-colors ${isNone
          ? 'border-line text-muted hover:border-ink-2 hover:text-ink-2'
          : transition ? 'border-signal bg-signal-soft text-signal' : 'border-line-soft text-muted/70 hover:border-ink-2 hover:text-ink-2'}`}
        title={isNone ? 'Hard cut — no morph. Click to change.'
          : `Transition: ${easingLabel(effective.easing)} · ${(effective.durationMs / 1000).toFixed(2)}s${transition ? '' : ' (default)'} — click to edit`}
        onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }}>
        {isNone ? '–' : transition ? '◆' : '⋯'}
      </button>
      {open && createPortal(
        <div ref={popover} className="fixed z-50 -translate-x-1/2" style={{ top: pos.top, left: pos.left }}
          onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
          <div className="flex flex-col gap-2 rounded-lg border border-line-soft bg-panel p-2.5 shadow-lg">
            <div className="flex items-center gap-1.5 text-[10px] font-medium text-muted">
              <span className="flex-1 text-ink-2">Transition</span>
              {!isNone && (
                <>
                  <span>duration</span>
                  <input type="number" min={20} step={20} className="w-14 rounded border border-line bg-field px-1 py-0.5 text-[11px] text-ink"
                    value={effective.durationMs}
                    onChange={(e) => onChange({ durationMs: Math.max(20, Math.round(+e.target.value)) })} />
                  <span>ms</span>
                </>
              )}
            </div>
            {!isNone && <CurveEditor value={effective.easing} onChange={(easing) => onChange({ easing })} />}
            <div className="flex items-center gap-2">
              {transition && !isNone && (
                <button className="text-[10px] font-medium text-muted underline decoration-dotted underline-offset-2 self-start"
                  onClick={() => { onRemove(); setOpen(false); }}>
                  Reset to default
                </button>
              )}
              <button className="text-[10px] font-medium text-hot underline decoration-dotted underline-offset-2 self-start"
                onClick={() => { isNone ? onRemove() : onChange({ durationMs: 0 }); setOpen(false); }}>
                {isNone ? 'Turn morphing back on' : 'None — hard cut'}
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}

/**
 * A track's own value-vs-time curve, inline in its row — the "expand" affordance.
 * Just enough to see the shape without leaving Tracks view for the full Graph editor.
 */
function Sparkline({ track, width, height, pxPerMs }: { track: Track; width: number; height: number; pxPerMs: number }) {
  const ks = track.keyframes;
  if (ks.length < 2) return null;
  const vals = ks.map((k) => k.value as number);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (hi - lo < 1e-6) { lo -= 0.5; hi += 0.5; }
  const pad = (hi - lo) * 0.12;
  lo -= pad; hi += pad;
  const y = (v: number) => height - 4 - ((v - lo) / (hi - lo)) * (height - 8);

  let d = '';
  for (let i = 0; i < ks.length - 1; i++) {
    const a = ks[i], b = ks[i + 1];
    const STEPS = 20;
    for (let s = 0; s <= STEPS; s++) {
      const u = s / STEPS;
      const v = (a.value as number) + ((b.value as number) - (a.value as number)) * applyEasing(a.easingOut, u);
      const x = (a.time + (b.time - a.time) * u) * pxPerMs;
      d += `${s === 0 && i === 0 ? 'M' : 'L'}${x},${y(v)} `;
    }
  }
  return (
    <svg width={width} height={height} style={{ display: 'block' }}>
      <path d={d} fill="none" stroke="var(--signal)" strokeWidth={1.4} />
      {ks.map((k) => <circle key={k.id} cx={k.time * pxPerMs} cy={y(k.value as number)} r={2} fill="var(--signal)" />)}
    </svg>
  );
}

/**
 * Which of twelve evenly spaced hues an effect prefers.
 *
 * Twelve slots 30° apart rather than any hue the hash lands on: an arbitrary hash gave two
 * neighbouring effects colours a few degrees apart, which is no better than one colour.
 * Keyed on the id, not the label — two Shakes on different layers are different effects
 * and should not share a colour just because they share a name. The caller resolves
 * collisions, because within twelve slots they are common rather than rare.
 */
const HUE_SLOTS = 12;
function hueSlot(id: string, label: string): number {
  let h = 0;
  for (const ch of id + label) h = (h * 31 + ch.charCodeAt(0)) % 4096;
  return h % HUE_SLOTS;
}

export function DurationField() {
  const project = useEditor((s) => s.project);
  const commit = useEditor((s) => s.commit);
  const setFps = (v: number) => commit((p) => { p.fps = Math.min(60, Math.max(6, Math.round(v))); }, 'fps');
  const isStandard = FPS_OPTIONS.includes(project.fps);
  return (
    <div className="fps" title="Frames per second — the rate every export bakes at">
      <span className="prop-label"><span className="t">fps</span></span>
      <select className="sel" value={isStandard ? project.fps : 'custom'}
        onChange={(e) => { if (e.target.value !== 'custom') setFps(+e.target.value); }}>
        {FPS_OPTIONS.map((f) => <option key={f} value={f}>{f}</option>)}
        {!isStandard && <option value="custom">{project.fps} (custom)</option>}
      </select>
    </div>
  );
}

/**
 * The track rows under headings: one per mascot (its body, eyes, limbs and anything hung
 * on it), then one per text, curve and other layer, then the effects. With a single owner
 * there are no headings — a heading over the only group says nothing.
 */
function groupTracks(project: Project, tracks: Track[]): { key: string; group?: string; tag?: string; track?: Track }[] {
  const rig = project.rig;
  const owner = (id: string) => {
    const m = mascotOf(rig, id);
    if (m) return { key: `m:${m.id}`, rank: [0, -m.zIndex], group: mascotLabel(rig, m), tag: 'Mascot' };
    const n = rig.nodes[id];
    if (!n) return { key: 'fx', rank: [4, 0], group: 'Effects', tag: 'Effect' };
    if (n.kind === 'text') return { key: `n:${id}`, rank: [1, -n.zIndex], group: `“${textName(n.text?.content ?? '')}”`, tag: 'Text' };
    return { key: `n:${id}`, rank: [n.curve ? 2 : 3, -n.zIndex], group: n.name, tag: n.curve ? 'Curve' : n.kind === 'svgLayer' ? 'SVG' : n.kind === 'group' ? 'Group' : 'Shape' };
  };
  const buckets = new Map<string, ReturnType<typeof owner> & { tracks: Track[] }>();
  for (const t of tracks) {
    const o = owner(t.nodeId);
    const b = buckets.get(o.key) ?? { ...o, tracks: [] };
    b.tracks.push(t);
    buckets.set(o.key, b);
  }
  const sorted = [...buckets.values()].sort((a, b) => a.rank[0] - b.rank[0] || a.rank[1] - b.rank[1]);
  if (sorted.length <= 1) return tracks.map((t) => ({ key: t.id, track: t }));
  return sorted.flatMap((b) => [{ key: `g:${b.key}`, group: b.group, tag: b.tag }, ...b.tracks.map((t) => ({ key: t.id, track: t }))]);
}

/** What a lane belongs to: a layer, or an effect addressed by its own id. */
function trackOwner(project: Project, tl: Timeline, nodeId: string): string {
  const node = project.rig.nodes[nodeId];
  if (node) return node.name;
  const fx = findEffect(tl, nodeId);
  return fx ? ('name' in fx ? fx.name : fx.kind) : nodeId;
}
