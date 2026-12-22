import { useEffect, useLayoutEffect, useRef } from 'react';
import { Rig, Z_COUNT } from './rig';
import { BODY, CHEEK, COLOR, LEG, NOSE, SCARF, SCARF_BACK, SCARF_END, SCARF_STRIPE, TAIL, TAIL_BANDS, Z, face } from './shapes';

const MIRROR = 'matrix(-1 0 0 1 560 0)';

function Ear() {
  return (
    <>
      <ellipse cx="199" cy="151.5" rx="35.5" ry="39" transform="rotate(-16 199 151.5)" fill={COLOR.fur} />
      <ellipse cx="201" cy="158.5" rx="22" ry="29" transform="rotate(-14 201 158.5)" fill={COLOR.cream} />
    </>
  );
}

function Arm({ side }: { side: 'L' | 'R' }) {
  return (
    <>
      <path data-part={`arm${side}`} fill="none" stroke={COLOR.brown} strokeWidth="35" strokeLinecap="round" />
      <g data-part={`hand${side}`}>
        <circle r="19" fill={COLOR.brown} />
        {side === 'R' && (
          <g data-part="palmR" fill={COLOR.pad}>
            <ellipse cy="3" rx="8.2" ry="7.2" />
            <circle cx="-10" cy="-9" r="3.6" />
            <circle cy="-13" r="3.6" />
            <circle cx="10" cy="-9" r="3.6" />
          </g>
        )}
      </g>
    </>
  );
}

function Eye({ side }: { side: 'L' | 'R' }) {
  return (
    <g data-part={`eye${side}`}>
      <path data-part={`lid${side}`} fill={COLOR.ink} stroke={COLOR.ink} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      <circle data-part={`glint${side}`} r="4.7" fill="#fff" />
    </g>
  );
}

type Props = { asleep: boolean; onWake: () => void };

export function Panda({ asleep, onWake }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const rig = useRef<Rig | null>(null);

  useLayoutEffect(() => {
    const r = new Rig(svg.current!);
    rig.current = r;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const begin = () => r.start(reduced.matches);
    const look = (e: PointerEvent) => r.lookAt(e.clientX, e.clientY);
    const ahead = () => r.lookAhead();
    const lift = (e: PointerEvent) => e.pointerType !== 'mouse' && r.lookAhead();
    begin();
    reduced.addEventListener('change', begin);
    window.addEventListener('pointermove', look);
    window.addEventListener('pointerup', lift);
    window.addEventListener('pointercancel', ahead);
    document.documentElement.addEventListener('pointerleave', ahead);
    return () => {
      r.stop();
      reduced.removeEventListener('change', begin);
      window.removeEventListener('pointermove', look);
      window.removeEventListener('pointerup', lift);
      window.removeEventListener('pointercancel', ahead);
      document.documentElement.removeEventListener('pointerleave', ahead);
    };
  }, []);

  useEffect(() => rig.current?.setAsleep(asleep), [asleep]);

  const greet = () => {
    if (asleep) {
      // Wake first; the greeting follows once his head is up.
      rig.current?.setAsleep(false);
      onWake();
    }
    rig.current?.greet(asleep ? 0.6 : 0);
  };

  return (
    // The box runs from the tips of his ears to the soles of his feet; tail, arm and z's may reach past it.
    <svg
      id="panda"
      ref={svg}
      viewBox="60 113 440 416"
      role="button"
      tabIndex={0}
      aria-label={asleep ? 'Red panda, asleep. Wake him' : 'Red panda. Say hello'}
      onClick={greet}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        if (!e.repeat) greet();
      }}
    >
      <defs>
        <clipPath id="panda-tail"><path data-part="tail" d={TAIL} /></clipPath>
        <clipPath id="panda-mouth"><path data-part="mouthClip" /></clipPath>
      </defs>

      <ellipse data-part="shadow" rx="104" ry="9" fill={COLOR.brown} fillOpacity=".12" />

      <g data-part="rump">
        <g clipPath="url(#panda-tail)">
          <rect x="-40" y="140" width="340" height="440" fill={COLOR.fur} />
          {TAIL_BANDS.map((b, i) => (
            <path key={i} data-part={`band${i}`} d={b.d} fill={b.tip ? COLOR.brown : COLOR.stripe} />
          ))}
        </g>
      </g>

      <g data-part="legs" fill={COLOR.brown}>
        <path d={LEG} />
        <path d={LEG} transform={MIRROR} />
      </g>

      <g data-part="upper">
        <g data-part="torso">
          <path d={BODY} fill={COLOR.fur} />
          <ellipse cx="280" cy="431" rx="50" ry="62" fill={COLOR.brown} />
        </g>
        <Arm side="L" />
        <Arm side="R" />

        <g data-part="scarf">
          <path d={SCARF_BACK} fill={COLOR.scarfDark} />
          <path data-part="end" d={SCARF_END} fill={COLOR.scarfDark} />
          <path data-part="endStripe" d={SCARF_STRIPE} fill={COLOR.cream} />
          <path d={SCARF} fill={COLOR.scarf} />
        </g>

        <g data-part="head">
          <g data-part="earL"><Ear /></g>
          <g data-part="earR"><g transform={MIRROR}><Ear /></g></g>
          <path d={CHEEK} fill={COLOR.cream} />
          <path d={CHEEK} transform={MIRROR} fill={COLOR.cream} />
          <path data-part="face" d={face(0)} fill={COLOR.fur} />
          <g data-part="brows" fill={COLOR.cream}>
            <ellipse cx="232" cy="187" rx="20" ry="11.5" transform="rotate(-14 232 187)" />
            <ellipse cx="328" cy="187" rx="20" ry="11.5" transform="rotate(14 328 187)" />
          </g>
          <Eye side="L" />
          <Eye side="R" />
          <g data-part="muzzle">
            <ellipse cx="280" cy="279" rx="47" ry="33" fill={COLOR.cream} />
            <g data-part="snout">
              <path data-part="mouth" fill={COLOR.ink} stroke={COLOR.ink} strokeLinecap="round" strokeLinejoin="round" />
              <g clipPath="url(#panda-mouth)">
                <ellipse data-part="tongue" cx="280" rx="10" fill={COLOR.tongue} />
              </g>
              <path d={NOSE} fill={COLOR.ink} />
            </g>
          </g>
        </g>
      </g>

      <g fill="none" stroke={COLOR.scarf} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" pointerEvents="none">
        {Array.from({ length: Z_COUNT }, (_, i) => <path key={i} data-part={`z${i}`} d={Z} opacity="0" />)}
      </g>
    </svg>
  );
}
