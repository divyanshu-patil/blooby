import { useEffect, useRef } from 'react';
import { PandaMotion, WAVE_SECONDS, Z_COUNT, smooth, type Pose } from './motion';

// Drawn in the coordinates of reference.png: he stands on y = 529 and his middle is x = 280.
const MID = 280;
const TOP = 113;
const GROUND = 529;
const HALF_WIDTH = 220;

const FUR = '#c8553d';
const CREAM = '#fff1dc';
const BROWN = '#4a2a22';
const INK = '#2b1611';
const STRIPE = '#9b3b28';
const GREEN = '#3fa37a';
const GREEN_DARK = '#2f8463';
const PAD = '#d98a78';
const TONGUE = '#ea766b';

const n = (x: number) => Math.round(x * 100) / 100;

/* ---- Tail: its points are bent around the base, more the higher they are. ---- */

type Shape = (string | number)[];
const TAIL: Shape = ['M', 148, 235, 'C', 122, 235, 107, 249, 98, 270, 'C', 84, 303, 66, 338, 66, 381, 'C', 66, 452, 112, 511, 180, 511, 'C', 200, 511, 216, 507, 232, 500, 'L', 240, 440, 'L', 186, 440, 'C', 178, 425, 174, 408, 174, 385, 'C', 174, 356, 179, 330, 188, 304, 'C', 200, 268, 188, 235, 148, 235, 'Z'];
const TIP: Shape = ['M', 94, 270, 'C', 130, 266, 162, 279, 188, 311, 'L', 210, 290, 'L', 190, 230, 'L', 110, 230, 'Z'];
const STRIPES: Shape[] = [
  ['M', 74, 311.5, 'C', 112, 303, 146, 306, 182, 342, 'L', 180, 364, 'C', 146, 337, 110, 331, 66, 343.5, 'Z'],
  ['M', 60, 384.5, 'C', 98, 366, 132, 363, 180, 384, 'L', 180, 398, 'C', 140, 385, 106, 391, 64, 419, 'Z'],
  ['M', 78, 457, 'C', 106, 423, 130, 410, 182, 411, 'L', 184, 417, 'C', 146, 424, 122, 440, 99, 484, 'Z'],
  ['M', 133, 508, 'C', 137, 462, 152, 442, 186, 424, 'L', 194, 430, 'C', 160, 446, 154, 474, 167, 516, 'Z'],
];
const bend = (shape: Shape, base: number, tip: number) => {
  let d = '';
  for (let i = 0; i < shape.length; ) {
    const x = shape[i];
    if (typeof x === 'string') {
      d += x;
      i++;
      continue;
    }
    const y = shape[i + 1] as number;
    const up = Math.min(1.05, Math.max(0, (505 - y) / 270));
    const a = ((base * Math.min(1, up * 1.6) + tip * up * up) * Math.PI) / 180;
    const dx = x - 212, dy = y - 478, c = Math.cos(a), s = Math.sin(a);
    d += `${n(212 + dx * c - dy * s)} ${n(478 + dx * s + dy * c)} `;
    i += 2;
  }
  return d;
};

/* ---- Head: cream below, fur on top of it; turning slides the edge between the two. ---- */

const HEAD_LOW = 'M396 222C399 236 407 244 407 257C407 290 365 306 336 312C318 317 300 319.500 280 319.500S242 317 224 312C195 306 153 290 153 257C153 244 161 236 164 222Z';
const headFur = (turn: number) => {
  const t = turn * 7;
  return `M280 141C345 141 391 168 396.500 223C${n(374 + t * 0.5)} 229 ${n(361 + t)} 244 ${n(360 + t)} 263C${n(358 + t)} 281 ${n(347 + t)} 295 ${n(336 + t)} ${n(312 - t * 0.3)}C318 317 300 319.500 280 319.500S242 317 ${n(224 + t)} ${n(312 + t * 0.3)}C${n(213 + t)} 295 ${n(202 + t)} 281 ${n(200 + t)} 263C${n(199 + t)} 244 ${n(186 + t * 0.5)} 229 163.500 223C169 168 215 141 280 141Z`;
};

/* ---- Eyes: an oval that closes into a line, curved down (1) or up (-1). ---- */

const lid = (curve: number, half: number) => {
  const end = n(2 - 4 * curve), mid = n(-0.25 + 11.75 * curve);
  return `M${n(-half)} ${end}C${n(-half * 0.62)} ${mid} ${n(half * 0.62)} ${mid} ${n(half)} ${end}`;
};

/* ---- Arms: a thick curve from the shoulder to the hand, pulled towards the elbow. ---- */

const polar = (x: number, y: number, deg: number, len: number) => [x + Math.cos((deg * Math.PI) / 180) * len, y + Math.sin((deg * Math.PI) / 180) * len] as const;
const arm = (up: number, swing: number, out: number) => {
  const mix = (a: number, b: number) => a + (b - a) * up;
  const lift = Math.sin(Math.min(1, up) * Math.PI);
  const short = 1 - 0.2 * lift; // keeps the curve about as long on the way up as at either end
  const [ex, ey] = polar(331, 350, mix(33.5, 53.4) + 8 * lift - out * 0.6 - swing * 2, mix(52.5, 77) * short);
  const fore = mix(101.5, -70) - out * 1.2 + swing * 17;
  const [hx, hy] = polar(ex, ey, fore, mix(55, 77) * short);
  return { d: `M331 350Q${n(ex)} ${n(ey)} ${n(hx)} ${n(hy)}`, hand: `translate(${n(hx)} ${n(hy)}) rotate(${n(fore + 77)})` };
};

const LEG = 'M211.500 455V484C211.500 500 206 504 206 516C206 525 212 529 221 529H254C263 529 268 524 268 512V455Z';
const EYES = [231, 329];
const REST_ARM = arm(0, 0, 0);

/** Writes a pose into the drawing. Each part is found once, by its data-p name. */
function painter(svg: SVGSVGElement) {
  const parts = new Map<string, SVGElement>();
  svg.querySelectorAll<SVGElement>('[data-p]').forEach((el) => parts.set(el.dataset.p!, el));
  const last = new Map<string, string>();
  const set = (name: string, attr: string, value: string | number) => {
    const key = `${name}/${attr}`, v = String(value);
    if (last.get(key) === v) return;
    last.set(key, v);
    parts.get(name)!.setAttribute(attr, v);
  };
  const move = (name: string, value: string) => set(name, 'transform', value);

  return (p: Pose) => {
    const wide = 1 + p.squash * 0.55, tall = 1 - p.squash;
    move('all', `translate(${MID} ${n(GROUND - p.hop)}) skewX(${n(-p.lean)}) scale(${wide.toFixed(4)} ${tall.toFixed(4)}) translate(${-MID} ${-GROUND})`);
    const air = Math.max(0, p.hop / 36);
    move('shadow', `translate(${MID} ${GROUND}) scale(${n((1 - air * 0.24) * wide)} ${n(1 - air * 0.24)})`);
    set('shadow', 'opacity', n(1 - air * 0.35));
    move('legL', `rotate(${n(air * 5)} 240 470)`);
    move('legR', `rotate(${n(-air * 5)} 320 470)`);

    const b = p.breath;
    move('torso', `translate(${MID} 499) scale(${(1 + b * 0.007).toFixed(4)} ${(1 + b * 0.009).toFixed(4)}) translate(${-MID} -499)`);
    move('chest', `translate(0 ${n(-b * 1.4)})`);

    const tail = bend(TAIL, p.tailBase, p.tailTip);
    set('tail', 'd', tail);
    set('tailClip', 'd', tail);
    set('tip', 'd', bend(TIP, p.tailBase, p.tailTip));
    STRIPES.forEach((s, i) => set(`stripe${i}`, 'd', bend(s, p.tailBase, p.tailTip)));

    const left = arm(0, 0, -p.armL), right = arm(p.armUp, p.armSwing, -p.armL * (1 - Math.min(1, p.armUp)));
    set('armL', 'd', left.d);
    move('handL', left.hand);
    set('armR', 'd', right.d);
    move('handR', right.hand);
    const palm = smooth(0.4, 0.95, p.armUp);
    move('pads', `scale(${n(palm)} ${n(0.6 + palm * 0.4)})`);
    set('pads', 'opacity', n(smooth(0, 0.3, palm)));
    move('scarf', `translate(311 328) rotate(${n(-8.5 + p.scarf)})`);

    const x = p.lookX, y = p.lookY;
    move('head', `translate(${n(x * 7)} ${n(y * 5 + p.headDrop - b * 1.9)}) rotate(${n(p.headRot)} ${MID} 330)`);
    set('fur', 'd', headFur(x));
    move('earL', `translate(${n(-x * 3)} ${n(-y * 2.5)}) rotate(${n(p.earL)} 212 178)`);
    move('earR', `translate(${n(-x * 3)} ${n(-y * 2.5)}) rotate(${n(p.earR)} 348 178)`);
    move('brows', `translate(${n(x * 6)} ${n(y * 5 - p.eyeHappy * 1.5)})`);
    move('muzzle', `translate(${n(x * 12)} ${n(y * 6)})`);
    move('nose', `translate(${n(x * 2.5)} ${n(y * 1.5)})`);

    const line = 1 - smooth(0.12, 0.34, p.eyeOpen), oval = smooth(0.04, 0.22, p.eyeOpen);
    const curve = lid(1 - 2 * p.eyeHappy, 13 + 4.5 * line);
    EYES.forEach((ex, i) => {
      move(`eye${i}`, `translate(${n(ex + x * 6 + p.eyeX * 4)} ${n(229 + y * 4 + p.eyeY * 4)})`);
      move(`oval${i}`, `translate(0 ${n((1 - p.eyeOpen) * 5 * (1 - 2 * p.eyeHappy))}) scale(1 ${n(Math.max(0.05, p.eyeOpen))})`);
      set(`oval${i}`, 'opacity', n(oval));
      move(`glint${i}`, `translate(${n(-4 + p.eyeX * 2.5)} ${n(-6 + p.eyeY * 2.5)})`);
      set(`glint${i}`, 'opacity', n(smooth(0.35, 0.75, p.eyeOpen)));
      set(`lid${i}`, 'd', curve);
      set(`lid${i}`, 'opacity', n(line));
    });

    set('smile', 'opacity', n(1 - smooth(0.1, 0.4, p.mouth)));
    move('mouth', `translate(280.500 279) scale(${n(0.7 + 0.3 * p.mouth)} ${n(Math.max(0.01, p.mouth))}) translate(-280.500 -279)`);
    set('mouth', 'opacity', n(smooth(0.05, 0.3, p.mouth)));

    p.zs.forEach((z, i) => {
      const size = 13.5 + 15.5 * z.p;
      move(`z${i}`, `translate(${n(373 + 88 * z.p + Math.sin(z.p * 9) * 3)} ${n(132 - 78 * z.p)}) scale(${n(size)})`);
      set(`z${i}`, 'opacity', n(z.alpha));
    });
  };
}

export function Panda({ asleep }: { asleep: boolean }) {
  const svg = useRef<SVGSVGElement>(null);
  const motion = useRef<PandaMotion>(null);
  const greet = useRef(() => {});
  const repaint = useRef(() => {});

  useEffect(() => {
    const el = svg.current!;
    const m = (motion.current ??= new PandaMotion());
    const paint = painter(el);
    repaint.current = () => paint(m.pose);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0, before = 0, stillWave = 0;

    const loop = (now: number) => {
      // A tab that was hidden carries on from where it was.
      m.step(Math.min(0.05, before ? (now - before) / 1000 : 1 / 60));
      before = now;
      paint(m.pose);
      frame = requestAnimationFrame(loop);
    };
    const begin = () => {
      cancelAnimationFrame(frame);
      clearTimeout(stillWave);
      before = 0;
      m.hold(reduced.matches);
      paint(m.pose);
      if (!reduced.matches) frame = requestAnimationFrame(loop);
    };
    greet.current = () => {
      if (!m.greet() || !m.still) return;
      paint(m.pose);
      clearTimeout(stillWave);
      stillWave = window.setTimeout(() => {
        m.endStillWave();
        paint(m.pose);
      }, WAVE_SECONDS * 1000);
    };
    const look = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height * 0.28);
      const far = Math.hypot(dx, dy, 170);
      m.lookAt(dx / far, dy / far);
    };
    const lookAhead = () => m.lookAt(0, 0);

    begin();
    reduced.addEventListener('change', begin);
    window.addEventListener('pointermove', look, { passive: true });
    document.documentElement.addEventListener('pointerleave', lookAhead);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(stillWave);
      reduced.removeEventListener('change', begin);
      window.removeEventListener('pointermove', look);
      document.documentElement.removeEventListener('pointerleave', lookAhead);
    };
  }, []);

  useEffect(() => {
    const m = motion.current!;
    if (m.asleep === asleep) return;
    if (m.still) m.endStillWave();
    m.setAsleep(asleep);
    if (m.still) repaint.current();
  }, [asleep]);

  return (
    <svg ref={svg} className="panda" viewBox={`${MID - HALF_WIDTH} ${TOP} ${HALF_WIDTH * 2} ${GROUND - TOP}`}>
      <defs>
        <clipPath id="panda-tail"><path data-p="tailClip" d={bend(TAIL, 0, 0)} /></clipPath>
        <clipPath id="panda-mouth"><path d={MOUTH} /></clipPath>
      </defs>
      <ellipse data-p="shadow" rx="104" ry="9" fill={BROWN} fillOpacity=".13" transform={`translate(${MID} ${GROUND})`} />
      <g
        id="panda" data-p="all" role="button" tabIndex={0} aria-label={asleep ? 'Red panda, asleep' : 'Red panda: say hello'}
        onClick={() => greet.current()}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          if (!e.repeat) greet.current();
        }}
      >
        <path data-p="tail" d={bend(TAIL, 0, 0)} fill={FUR} />
        <g clipPath="url(#panda-tail)">
          <path data-p="tip" d={bend(TIP, 0, 0)} fill={BROWN} />
          {STRIPES.map((s, i) => <path key={i} data-p={`stripe${i}`} d={bend(s, 0, 0)} fill={STRIPE} />)}
        </g>

        <path data-p="legL" d={LEG} fill={BROWN} />
        <g transform={`translate(${MID * 2} 0) scale(-1 1)`}><g data-p="legR"><path d={LEG} fill={BROWN} /></g></g>

        <g data-p="torso">
          <path d="M280 325C330 325 357 375 357 430C357 475 325 499 280 499S203 475 203 430C203 375 230 325 280 325Z" fill={FUR} />
          <ellipse cx="280" cy="431" rx="50" ry="62" fill={BROWN} />
        </g>

        <g data-p="chest">
          <g fill="none" stroke={BROWN} strokeWidth="33" strokeLinecap="round">
            <g transform={`translate(${MID * 2} 0) scale(-1 1)`}>
              <path data-p="armL" d={REST_ARM.d} />
              <circle data-p="handL" transform={REST_ARM.hand} r="19" fill={BROWN} stroke="none" />
            </g>
            <path data-p="armR" d={REST_ARM.d} />
          </g>
          <g data-p="handR" transform={REST_ARM.hand}>
            <circle r="19" fill={BROWN} />
            <g data-p="pads" fill={PAD} opacity="0">
              <ellipse cy="3" rx="8" ry="7" />
              <circle cx="-10" cy="-9" r="3.700" />
              <circle cy="-13" r="3.700" />
              <circle cx="10" cy="-9" r="3.700" />
            </g>
          </g>

          {/* The far side of the scarf, seen when the head lifts */}
          <path d="M210 313C228 298 332 298 350 313L340 330H220Z" fill={GREEN_DARK} />
          <g data-p="scarf" transform="translate(311 328) rotate(-8.500)">
            <rect x="-19" width="38" height="64" rx="7" fill={GREEN_DARK} />
            <rect x="-19" y="40" width="38" height="9" fill={CREAM} />
          </g>
          <path d="M210 312C232 324 328 324 350 312C355 314 357 320 357 327C357 334 354 341 350 343C318 356.500 242 356.500 210 343C206 341 203.500 334 203.500 327C203.500 320 205 314 210 312Z" fill={GREEN} />
        </g>

        <g data-p="head">
          <g data-p="earL">
            <ellipse cx="200" cy="150.500" rx="36.500" ry="38" fill={FUR} />
            <ellipse cx="201.500" cy="157" rx="22.500" ry="27" fill={CREAM} />
          </g>
          <g data-p="earR">
            <ellipse cx="360" cy="150.500" rx="36.500" ry="38" fill={FUR} />
            <ellipse cx="358.500" cy="157" rx="22.500" ry="27" fill={CREAM} />
          </g>
          <path d={HEAD_LOW} fill={CREAM} />
          <path data-p="fur" d={headFur(0)} fill={FUR} />
          <g data-p="brows" fill={CREAM}>
            <ellipse rx="20" ry="11.500" transform="translate(232 187) rotate(-12)" />
            <ellipse rx="20" ry="11.500" transform="translate(328 187) rotate(12)" />
          </g>
          {EYES.map((x, i) => (
            <g key={x} data-p={`eye${i}`} transform={`translate(${x} 229)`}>
              <g data-p={`oval${i}`}>
                <ellipse rx="13" ry="16" fill={INK} />
                <circle data-p={`glint${i}`} r="4.700" fill="#fff" transform="translate(-4 -6)" />
              </g>
              <path data-p={`lid${i}`} d={lid(1, 17.5)} fill="none" stroke={INK} strokeWidth="6.500" strokeLinecap="round" opacity="0" />
            </g>
          ))}
          <g data-p="muzzle">
            <ellipse cx="280" cy="279" rx="47" ry="33" fill={CREAM} />
            <path data-p="smile" d="M260 277C263 284 278 283 280 270C282 283 297 284 300 277" fill="none" stroke={INK} strokeWidth="4.300" strokeLinecap="round" strokeLinejoin="round" />
            <g data-p="mouth" opacity="0">
              <path d={MOUTH} fill={INK} />
              <ellipse cx="280" cy="301.500" rx="9.500" ry="6.500" fill={TONGUE} clipPath="url(#panda-mouth)" />
            </g>
            <path data-p="nose" d="M270 251H290C294 251 296 254 295 258C293.500 264 286 267 282.500 270C281 271.300 279 271.300 277.500 270C274 267 266.500 264 265 258C264 254 266 251 270 251Z" fill={INK} />
          </g>
        </g>
      </g>
      <g fill="none" stroke={GREEN} strokeWidth=".24" strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" aria-hidden="true">
        {Array.from({ length: Z_COUNT }, (_, i) => <path key={i} data-p={`z${i}`} d="M-.34-.38H.34L-.38.38H.38" opacity="0" />)}
      </g>
    </svg>
  );
}

const MOUTH = 'M263.500 279.500Q280.500 284 297.500 279.500C297.500 296 291 307 280.500 307C270 307 263.500 296 263.500 279.500Z';
