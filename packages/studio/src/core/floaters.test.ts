import { it } from 'vitest';
import { applyCalls, validateBatch } from '../copilot/tools';
import { activeTimeline } from './types';
import { applyEasing, springAt } from './easing';
import { compOf } from './comp';
import { defaultProject, makeTimeline } from './defaults';
import { MASCOT_KINDS } from './mascot';
import { primitivePath } from './path';
import { sceneAt } from './scene';
import { useEditor } from './store';
import { check, near } from './testkit';

// --- a spring --------------------------------------------------------------------------
{
  const s = { stiffness: 210, damping: 20, mass: 1 };
  const curve = [0, 0.1, 0.2, 0.3, 0.5, 1].map((t) => springAt(t, s));
  it('a spring starts still, passes its mark and settles on it', check(curve[0] === 0 && Math.max(...curve) > 1.01 && near(curve[5], 1, 1e-3), curve.join()));
  it('enough damping and it never passes', check([0.1, 0.3, 0.6, 1].every((t) => springAt(t, { ...s, damping: 60 }) < 1)));
  it('no stiffness means no arrival at all', check(springAt(0, { ...s, stiffness: 0 }) === 1));
  const e = { type: 'spring' as const, ...s };
  it('as an easing it lands exactly on the next key', check(applyEasing(e, 1, 200) === 1 && applyEasing(e, 0, 200) === 0));
  it('and runs in real time: a longer gap is not a slower spring', check(near(applyEasing(e, 0.5, 1000), applyEasing(e, 0.25, 2000), 0.02)));
}

// --- shapes that can be a face ---------------------------------------------------------
{
  const badges = ['flower', 'softStar', 'clover', 'burst', 'sunburst'] as const;
  const paths = badges.map((b) => primitivePath(b));
  it('five badge shapes, all different', check(new Set(paths).size === 5 && paths.every((d) => d.endsWith('Z') && !/NaN/.test(d))));
  it('each fills the box', check(paths.every((d) => { const n = d.match(/-?\d*\.?\d+/g)!.map(Number); return near(Math.max(...n.map(Math.abs)), 0.5, 0.05); })));
  it('and each is a mascot to pick', check(['flower', 'star', 'clover', 'burst', 'sunburst'].every((k) => k in MASCOT_KINDS)));
}

// --- floating shapes -------------------------------------------------------------------
{
  const ed = useEditor.getState();
  const load = () => {
    const p = defaultProject(), tl = makeTimeline('A');
    tl.timelineDurationMs = tl.durationOverrideMs = 5000;
    ed.loadProject({ ...p, timelines: [tl], activeTimelineId: tl.id });
  };
  const at = (id: string, ms: number) => { const p = useEditor.getState().project; return sceneAt(p, ms, compOf(p)).find((s) => s.id === id); };
  load();
  const ring = ed.addFloaters({ distance: 200, sway: 0, pulse: 0 });
  const kid = (i: number) => `${ring}.${i}`;
  const far = (id: string, ms: number) => { const a = at(id, ms)!, b = at('body', ms)!; return Math.hypot(a.cx - b.cx, a.cy - b.cy); };
  it('six of them, behind the mascot', check(!!at(kid(6), 2000) && at(kid(1), 2000)!.zIndex < at('body', 2000)!.zIndex));
  it('none are out at the start', check(!at(kid(1), 0)?.w));
  const most = Math.max(...[200, 250, 300, 350, 400].map((t) => far(kid(1), t)));
  it('they spring past their distance and settle on it', check(most > 203 && near(far(kid(1), 2000), 200, 0.5), `${most} ${far(kid(1), 2000)}`));
  it('one after another', check(far(kid(1), 120) > far(kid(2), 150), `${far(kid(1), 120)} ${far(kid(2), 150)}`));

  const call = (name: string, args: Record<string, unknown>) => {
    const [wrong] = validateBatch(useEditor.getState().project, [{ name, args }]);
    if (!wrong) applyCalls([{ name, args }]);
    return wrong;
  };
  it('one shape is given its own distance', check(call('set_property', { nodeId: kid(2), property: 'ring.distance', value: 1.5 }) === null));
  it('and only that one moves', check(near(far(kid(2), 2000), 300, 0.5) && near(far(kid(3), 2000), 200, 0.5)));
  it('the group takes one too', check(call('set_property', { nodeId: ring, property: 'fx.amplitude', value: 100 }) === null));
  it('which moves them all, on top of what each one does', check(near(far(kid(2), 2000), 150, 0.5) && near(far(kid(3), 2000), 100, 0.5)));
  it('a key can leave on a spring', check(call('add_keyframe', { nodeId: 'body', property: 'flatOffset.y', atMs: 0, value: 0, easing: { stiffness: 300, damping: 12 } }) === null
    && JSON.stringify(activeTimeline(useEditor.getState().project).tracks).includes('"stiffness":300')));
  it('but not on one that makes no sense', check(!!call('add_keyframe', { nodeId: 'body', property: 'flatOffset.y', atMs: 0, value: 0, easing: { stiffness: 'lots' } })));

  load();
  const loop = ed.addFloaters({ loop: true });
  const a = at(`${loop}.1`, 0)!, b = at(`${loop}.1`, 4999.99)!;
  it('a looping ring ends where it began', check(near(a.cx, b.cx, 0.5) && near(a.cy, b.cy, 0.5) && near(a.w, b.w, 0.5), `${a.cx},${a.cy} ${b.cx},${b.cy}`));

  // on a timeline of clips, a seam blends the mascot's pose; the ring goes round regardless
  ed.loadProject(defaultProject());
  const over = ed.addFloaters({ stiffness: 0, pulse: 0, sway: 0 });
  const tl = activeTimeline(useEditor.getState().project), seam = tl.blocks[0].durationMs;
  const turn = (ms: number) => { const s = at(`${over}.1`, ms)!; return Math.atan2(s.cy - 360, s.cx - 360) * 180 / Math.PI; };
  const steps = [0, 60, 120, 180, 240].map((d) => turn(seam - 60 + d + 60) - turn(seam - 60 + d));
  it('no stall where one clip hands over to the next', check(steps.every((d) => near(d, 36 * 0.06, 0.05)), steps.join()));

  // --- the Thanks preset ---------------------------------------------------------------
  ed.loadProject(defaultProject());
  const start = activeTimeline(useEditor.getState().project).blocks.reduce((s, x) => s + x.durationMs, 0);
  ed.addBlock('p_cr_thanks');
  const p = useEditor.getState().project;
  const seen = sceneAt(p, start + 1500, compOf(p)).filter((s) => (s.color.a ?? 1) > 0.5 && s.w > 1).map((s) => s.name);
  it('Thanks: a face, two eyes, six shapes and the word', check(seen.length >= 10 && seen.some((n) => /Clover/i.test(n)) && seen.some((n) => /Thanks/.test(n)), seen.join()));

  ed.loadProject(defaultProject());
  const loopAt = activeTimeline(useEditor.getState().project).blocks.reduce((s, x) => s + x.durationMs, 0);
  ed.addBlock('p_cr_thanks_loop');
  const q = useEditor.getState().project, pose = (ms: number) => sceneAt(q, loopAt + ms, compOf(q));
  const from = pose(2000), to = new Map(pose(11998).map((s) => [s.id, s]));
  const off = from.map((s) => { const t = to.get(s.id); return t ? Math.max(Math.abs(s.cx - t.cx), Math.abs(s.cy - t.cy), Math.abs(s.w - t.w)) : 999; });
  it('Thanks Loop: ten seconds on from two, everything is back where it was', check(from.length >= 10 && Math.max(...off) < 1, off.map((n) => n.toFixed(1)).join()));
}
