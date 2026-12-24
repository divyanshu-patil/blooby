import { useLayoutEffect, useRef } from 'react';
import { BEADS, Rig, TAIL_SPINES, Z_COUNT } from './rig';

const INK = '#1f463f';
const SKIN = '#57b08d', SHADE = '#3f957a', LIGHT = '#83cda6';
const CREAM = '#fdf0cf', CREAM_SHADE = '#f0d9a4';
const LEAF = '#c0da62', LEAF_DARK = '#98bd48';
const CLAY = '#e07f54', CLAY_DARK = '#c4643f', CLAY_LIGHT = '#f0a077';
const BERRY = '#6474b8';

const BODY = 'M0 212C44 212 68 234 80 274C95 314 106 342 98 372C90 400 48 405 0 405C-48 405 -90 400 -98 372C-106 342 -95 314 -80 274C-68 234 -44 212 0 212Z';
const BELLY = 'M0 226C36 226 50 262 58 298C68 340 62 394 0 394C-62 394 -68 340 -58 298C-50 262 -36 226 0 226Z';
const HEAD = 'M0 -88C54 -88 92 -58 98 -10C100 8 113 22 111 44C107 78 60 91 0 91C-60 91 -107 78 -111 44C-113 22 -100 8 -98 -10C-92 -58 -54 -88 0 -88Z';
const HORN = 'M36 -72C42 -92 46 -112 74 -131C78 -134 83 -130 81 -125C76 -106 84 -88 74 -52Z';
const WING = 'M-6 8C10 -34 34 -62 64 -68C86 -72 104 -70 122 -84C117 -62 120 -46 126 -30C110 -31 100 -22 98 -4C84 -9 72 -2 66 16C46 6 24 12 2 30Z';
const FOOT = 'M-33 9C-37 -14 -20 -29 0 -29C20 -29 37 -14 33 9C31 19 -31 19 -33 9Z';
const POT = 'M-25 -12L-19 27C-18 32 18 32 19 27L25 -12Z';

type Side = 'L' | 'R';
const SIDES: Side[] = ['L', 'R'];

/** A two-tone leaf growing along +x from the origin. */
function Leaf({ size, fat = 1.1, line = 4 }: { size: number; fat?: number; line?: number }) {
  const x = (n: number) => n * size, y = (n: number) => n * size * fat;
  const top = `M0 0C${x(0.08)} ${y(-0.5)} ${x(0.6)} ${y(-0.52)} ${x(1)} 0`;
  const low = `C${x(0.6)} ${y(0.52)} ${x(0.08)} ${y(0.5)} 0 0Z`;
  return (
    <>
      <path d={top + low} fill={LEAF} />
      <path d={`M0 0L${x(1)} 0${low}`} fill={LEAF_DARK} />
      <path d={top + low} fill="none" stroke={INK} strokeWidth={line} />
      <path d={`M${x(0.12)} 0H${x(0.72)}`} stroke={INK} strokeWidth={line * 0.55} opacity=".7" />
    </>
  );
}

const Eye = ({ k }: { k: Side }) => (
  <g data-p={`eye${k}`}>
    <clipPath id={`j-eye-${k}`}><path data-p={`clip${k}`} /></clipPath>
    <path data-p={`white${k}`} fill="#fffdf4" />
    <g clipPath={`url(#j-eye-${k})`}>
      <g data-p={`iris${k}`}>
        <ellipse rx="16.5" ry="19" fill="#173833" />
        <path d="M-12.5 6C-9 19 9 19 12.5 6C7 11 -7 11 -12.5 6Z" fill="#4d9f8b" />
        <circle cx="-5.5" cy="-8" r="6" fill="#fff" />
        <circle cx="6.5" cy="4" r="2.8" fill="#fff" />
      </g>
    </g>
    <path data-p={`rim${k}`} fill="none" stroke={INK} strokeWidth="3" />
    <path data-p={`lid${k}`} fill="none" stroke={INK} strokeWidth="6" />
  </g>
);

const Foot = ({ k }: { k: Side }) => (
  <g data-p={`foot${k}`}>
    <path d={FOOT} fill={SKIN} stroke={INK} strokeWidth="5" />
    <path d="M-20 -13C-14 -21 -6 -23 2 -23" fill="none" stroke={LIGHT} strokeWidth="5" />
    {[-20, 0, 20].map((x) => (
      <path key={x} d={`M${x - 7} 14C${x - 7} 1 ${x + 7} 1 ${x + 7} 14C${x + 4} 18 ${x - 4} 18 ${x - 7} 14Z`} fill={CREAM} stroke={INK} strokeWidth="3.5" />
    ))}
  </g>
);

const Wing = ({ k }: { k: Side }) => (
  <g data-p={`wing${k}`}>
    <path d={WING} fill={LEAF} />
    <path d="M58 -66C64 -36 72 -14 66 16C46 6 24 12 2 30L-6 8Z" fill={LEAF_DARK} opacity=".55" />
    <path d="M60 -65Q98 -56 124 -31M60 -65Q88 -40 97 -6M60 -65Q72 -28 66 14" fill="none" stroke={INK} strokeWidth="3" />
    <path d={WING} fill="none" stroke={INK} strokeWidth="5" />
  </g>
);

/** The plant she is minding, and the arm that holds it. */
const PotAndArm = () => (
  <>
    <g transform="translate(30 330) rotate(3)">
      <g data-p="sprout">
        <path d="M0 4C-2 -10 2 -20 0 -31" fill="none" stroke={INK} strokeWidth="5" />
        <g transform="translate(0 -17) rotate(-158)"><Leaf size={30} /></g>
        <g transform="translate(0 -27) rotate(-52)"><Leaf size={31} /></g>
      </g>
      <path d={POT} fill={CLAY} />
      <path d="M8 -12L6 31C14 31 18 30 19 27L25 -12Z" fill={CLAY_DARK} />
      <path d={POT} fill="none" stroke={INK} strokeWidth="5" />
      <rect x="-30" y="-22" width="60" height="15" rx="5" fill={CLAY} stroke={INK} strokeWidth="5" />
      <path d="M-23 -16H4" stroke={CLAY_LIGHT} strokeWidth="4" />
    </g>
    <path d="M60 240C90 254 110 294 101 326C96 343 78 353 54 355C41 356 36 346 42 341C33 338 33 328 42 327C36 320 43 312 53 315C64 318 73 315 73 305C73 297 70 290 65 284" fill={SKIN} stroke={INK} strokeWidth="5" />
    <path d="M97 302C99 328 84 343 62 348" fill="none" stroke={SHADE} strokeWidth="6" />
  </>
);

const Head = () => (
  <g data-p="head">
    <g data-p="horns">
      {[-1, 1].map((s) => (
        <g key={s} transform={`scale(${s} 1)`}>
          <path d={HORN} fill={CREAM} />
          <g clipPath="url(#j-horn)" fill="none" stroke={CLAY_LIGHT} strokeWidth="6">
            <path d="M34 -84Q60 -72 88 -80M38 -101Q60 -90 90 -98M48 -117Q66 -107 90 -113" />
          </g>
          <path d={HORN} fill="none" stroke={INK} strokeWidth="5" />
        </g>
      ))}
    </g>
    <path d={HEAD} fill={SKIN} />
    <g clipPath="url(#j-head)">
      <path d="M84 -70C104 0 96 70 -40 88L0 110H130V-70Z" fill={SHADE} />
      <path d="M-78 -26C-72 -52 -56 -66 -36 -72" fill="none" stroke={LIGHT} strokeWidth="11" />
      <circle cx="-80" cy="-6" r="5" fill={LIGHT} />
    </g>
    <path d={HEAD} fill="none" stroke={INK} strokeWidth="5" />
    <g data-p="face">
      {[[-13, -58, 5], [6, -64, 6], [17, -49, 4]].map(([x, y, r]) => <ellipse key={x} cx={x} cy={y} rx={r * 1.2} ry={r} fill={LIGHT} />)}
      <ellipse cx="-76" cy="34" rx="16" ry="10.5" fill="#f3a58e" />
      <ellipse cx="76" cy="34" rx="16" ry="10.5" fill="#f3a58e" />
      <g data-p="muzzle">
        <path d="M0 5C30 5 58 18 58 44C58 66 32 77 0 77C-32 77 -58 66 -58 44C-58 18 -30 5 0 5Z" fill={CREAM} />
        <g data-p="nose"><path d="M-19 23Q-15 18 -11 23M11 23Q15 18 19 23" fill="none" stroke={INK} strokeWidth="5.5" /></g>
        <path data-p="mouth" fill="#8c3340" stroke={INK} strokeWidth="5" />
        <g clipPath="url(#j-mouth)"><ellipse cx="0" cy="72" rx="13" ry="10" fill="#f3877c" /></g>
        <g data-p="fang"><path d="M-5 -1L-1 10L5.5 3Z" fill="#fff" stroke={INK} strokeWidth="2" /></g>
        <path data-p="smile" fill="none" stroke={INK} strokeWidth="5" />
      </g>
      {SIDES.map((k) => <Eye key={k} k={k} />)}
      {SIDES.map((k) => (
        <g key={k} data-p={`brow${k}`}><path d="M-9 1Q0 -5 9 1" fill="none" stroke={SHADE} strokeWidth="6" /></g>
      ))}
    </g>
  </g>
);

const Vine = ({ k }: { k: number }) => (
  <>
    <path data-p={`vine${k}`} fill="none" stroke={INK} strokeWidth="5" />
    {Array.from({ length: BEADS - 2 }, (_, i) => (
      <g key={i} data-p={`leaf${k}-${i + 1}`}><Leaf size={26 - i * 1.6} fat={1.15} line={3.5} /></g>
    ))}
    <g data-p={`leaf${k}-${BEADS - 1}`} stroke={INK} strokeWidth="3.5" fill={BERRY}>
      <circle cx="-7" cy="0" r="8" /><circle cx="7" cy="2" r="8" /><circle cx="-1" cy="12" r="8.5" />
      <path d="M-5 9Q-3 7 -1 7M-11 -3Q-9 -5 -7 -5" stroke="#b9c3ee" strokeWidth="3" fill="none" />
    </g>
  </>
);

/** Leaves where the vines grow from, and the sprout on her crown. */
const HeadLeaves = () => (
  <g data-p="headTop">
    {[-1, 1].map((s) => (
      <g key={s} transform={`translate(${s * 84} -48) scale(${s} 1)`}>
        <g transform="rotate(-62)"><Leaf size={30} /></g>
        <g transform="rotate(168)"><Leaf size={27} /></g>
        <g transform="rotate(12)"><Leaf size={31} /></g>
        <circle r="7" cx="1" cy="1" fill={BERRY} stroke={INK} strokeWidth="3.5" />
      </g>
    ))}
    <g data-p="crest">
      <path d="M0 2C-2 -8 1 -14 0 -22" fill="none" stroke={INK} strokeWidth="6" />
      <g data-p="crestL"><Leaf size={36} line={4.5} /></g>
      <g data-p="crestR"><Leaf size={42} line={4.5} /></g>
    </g>
  </g>
);

export default function Juniper({ asleep }: { asleep: boolean }) {
  const svg = useRef<SVGSVGElement>(null);
  const act = useRef({ poke: () => {}, sleep: (_on: boolean) => {} });

  useLayoutEffect(() => {
    const el = svg.current!, rig = new Rig(el);
    const calm = matchMedia('(prefers-reduced-motion: reduce)');
    const stop = new AbortController(), on = { signal: stop.signal };
    let frame = 0, last = 0, timer = 0;

    const tick = (now: number) => {
      const dt = last ? Math.min((now - last) / 1000, 1 / 15) : 1 / 60; // a hidden tab must not leap on return
      last = now;
      if (dt > 0) rig.step(dt);
      frame = requestAnimationFrame(tick);
    };
    const begin = () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      rig.still(false);
      last = 0;
      if (!calm.matches) frame = requestAnimationFrame(tick);
    };
    act.current = {
      sleep: (asleepNow) => {
        rig.setAsleep(asleepNow);
        if (calm.matches) begin();
      },
      poke: () => {
        if (!calm.matches) return rig.poke();
        clearTimeout(timer);
        rig.still(true); // a wave held still, then back
        timer = window.setTimeout(() => rig.still(false), 1600);
      },
    };
    const look = (e: PointerEvent) => {
      const b = el.getBoundingClientRect(), x = e.clientX - (b.x + b.width / 2), y = e.clientY - (b.y + b.height * 0.36);
      const reach = Math.hypot(x, y) || 1, k = Math.tanh(reach / 210) / reach;
      rig.lookAt(x * k, y * k);
    };
    const away = () => rig.lookAt(0, 0);
    const lift = (e: PointerEvent) => { if (e.pointerType !== 'mouse') away(); };

    begin();
    calm.addEventListener('change', begin, on);
    window.addEventListener('pointermove', look, on);
    window.addEventListener('pointerup', lift, on);
    window.addEventListener('pointercancel', lift, on);
    document.documentElement.addEventListener('pointerleave', away, on);
    return () => {
      stop.abort();
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, []);

  useLayoutEffect(() => act.current.sleep(asleep), [asleep]);

  return (
    <svg ref={svg} className="juniper" viewBox="-220 14 440 402" width="460" height="420" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <clipPath id="j-body"><path d={BODY} /></clipPath>
        <clipPath id="j-belly"><path d={BELLY} /></clipPath>
        <clipPath id="j-head"><path d={HEAD} /></clipPath>
        <clipPath id="j-horn"><path d={HORN} /></clipPath>
        <clipPath id="j-mouth"><path data-p="mouthClip" /></clipPath>
      </defs>
      <g data-p="shadow"><ellipse rx="122" ry="9" fill="#c6d6bf" /></g>

      <g
        id="juniper"
        role="button"
        tabIndex={0}
        aria-label={asleep ? 'Juniper the dragon, asleep' : 'Juniper the dragon. Say hello'}
        onClick={() => act.current.poke()}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          if (!e.repeat) act.current.poke();
        }}
      >
        <g data-p="bodyBack">
          {SIDES.map((k) => <Wing key={k} k={k} />)}
          <g data-p="tailLeaf"><Leaf size={62} fat={1.05} line={5} /></g>
          {TAIL_SPINES.map((_, i) => (
            <g key={i} data-p={`spine${i}`}><path d="M-10 5C-6 -6 0 -13 9 -16C8 -8 9 0 12 5Z" fill={LEAF} stroke={INK} strokeWidth="4" /></g>
          ))}
          <path data-p="tail" fill={SKIN} />
          <path data-p="tailShade" fill={SHADE} />
          <path data-p="tailLine" fill="none" stroke={INK} strokeWidth="5" />
        </g>

        <g data-p="body">
          <path d={BODY} fill={SKIN} />
          <g clipPath="url(#j-body)">
            <path d="M70 200C84 290 92 350 40 410H130V200Z" fill={SHADE} />
            <path d={BELLY} fill={CREAM} />
            <g clipPath="url(#j-belly)" fill="none" stroke={CREAM_SHADE} strokeWidth="5">
              {[284, 314, 344, 374].map((y) => <path key={y} d={`M-72 ${y - 8}Q0 ${y + 13} 72 ${y - 8}`} />)}
              <path d="M46 220C62 290 76 350 20 400H90V220Z" fill={CREAM_SHADE} stroke="none" opacity=".6" />
            </g>
            <ellipse cx="0" cy="226" rx="68" ry="27" fill={INK} opacity=".2" />
          </g>
          <path d={BODY} fill="none" stroke={INK} strokeWidth="5" />
        </g>
        {SIDES.map((k) => <Foot key={k} k={k} />)}

        <g data-p="potArm"><PotAndArm /></g>

        <Head />
        <Vine k={0} />
        <Vine k={1} />
        <HeadLeaves />
        <g data-p="waveArm">
          <path data-p="arm" fill={SKIN} stroke={INK} strokeWidth="5" />
          <g data-p="hand">
            <path d="M-13 -6C-14 2 -21 8 -20 18C-19 28 -8 29 -6.5 22C-6 33 6 33 6.5 22C8 29 19 28 20 18C21 8 14 2 13 -6" fill={SKIN} stroke={INK} strokeWidth="5" />
            <ellipse data-p="palm" cy="9" rx="8.5" ry="7" fill={CREAM} />
          </g>
        </g>
      </g>

      <g aria-hidden="true" pointerEvents="none">
        {Array.from({ length: Z_COUNT }, (_, i) => (
          <path key={i} data-p={`z${i}`} opacity="0" d="M-8 -9H8L-8 9H8" fill="none" stroke={BERRY} strokeWidth="5.5" />
        ))}
      </g>
    </svg>
  );
}
