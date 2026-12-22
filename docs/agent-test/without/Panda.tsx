import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { createRig, type Rig } from './rig';

const FUR = '#c8553d';
const FUR_DARK = '#8f3626';
const CREAM = '#fff1dc';
const BROWN = '#4a2a22';
const INK = '#26120e';
const GREEN = '#3fa37a';
const GREEN_DARK = '#2f8462';

const HEAD =
  'M0-166C50-166 88-142 97-102C100-88 106-80 112-67C115-60 112-56 109-50C98-20 54 4 0 4C-54 4-98-20-109-50C-112-56-115-60-112-67C-106-80-100-88-97-102C-88-142-50-166 0-166Z';

// The parts marked data-p are moved by the rig; each is drawn here around its own origin.

function Arm({ side }: { side: 'L' | 'R' }) {
  return (
    <g fill={BROWN}>
      <path data-p={`arm${side}`} />
      <circle data-p={`shoulder${side}`} r="15" />
      <g data-p={`paw${side}`}>
        <path d="M-13-8C-14-2-20 6-17 18C-13 29 13 29 17 18C20 6 14-2 13-8Z" />
        {side === 'L' && (
          <g data-p="pads" fill="#a8705d">
            <ellipse cx="0" cy="6" rx="8" ry="6" />
            <circle cx="-10" cy="14.5" r="3" />
            <circle cx="-3.5" cy="18.5" r="3" />
            <circle cx="3.5" cy="18.5" r="3" />
            <circle cx="10" cy="14.5" r="3" />
          </g>
        )}
      </g>
    </g>
  );
}

function Ear({ side }: { side: 'L' | 'R' }) {
  return (
    <g data-p={`ear${side}`}>
      <g transform={side === 'R' ? 'scale(-1 1)' : undefined}>
        <path fill={FUR} d="M-22 44C-44 6-47-46-32-57C-16-64 20-42 40-6L20 40Z" />
        <path fill={CREAM} d="M-14 26C-32-6-34-36-26-42C-15-46 8-28 22-4L10 26Z" />
      </g>
    </g>
  );
}

function Eye({ side }: { side: 'L' | 'R' }) {
  return (
    <g data-p={`eye${side}`}>
      <path data-p={`lid${side}`} fill={INK} stroke={INK} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <g data-p={`glint${side}`} fill="#fff">
        <circle cx="4" cy="-5" r="4.2" />
        <circle cx="-4" cy="5" r="2" />
      </g>
    </g>
  );
}

export function Panda({ asleep }: { asleep: boolean }) {
  const svg = useRef<SVGSVGElement>(null);
  const rig = useRef<Rig>(null);

  useLayoutEffect(() => {
    const r = createRig(svg.current!);
    rig.current = r;
    return () => r.destroy();
  }, []);
  useEffect(() => rig.current?.setAsleep(asleep), [asleep]);

  const greet = () => rig.current?.greet();
  const onKeyDown = (e: KeyboardEvent) => {
    if ((e.key !== 'Enter' && e.key !== ' ') || e.repeat) return;
    e.preventDefault();
    greet();
  };

  return (
    <svg
      ref={svg}
      id="panda"
      width="360"
      height="420"
      viewBox="0 0 360 420"
      role="button"
      tabIndex={0}
      aria-label={asleep ? 'Red panda, asleep' : 'Red panda. Say hello'}
      onClick={greet}
      onKeyDown={onKeyDown}
    >
      <defs>
        <clipPath id="panda-head">
          <path d={HEAD} />
        </clipPath>
      </defs>
      <g transform="translate(180 417.5) scale(1.0285)">
        <ellipse data-p="shadow" cy="-3" rx="104" ry="8" fill="#e6dacb" />
        <g className="body">
          <path data-p="tail" fill={FUR} />
          <path data-p="stripes" fill={FUR_DARK} />

          <path data-p="legL" fill={BROWN} />
          <path data-p="legR" fill={BROWN} />
          <path data-p="footL" fill={BROWN} d="M-32 6C-34-10-18-20 2-20C20-20 27-10 27 4C27 14 20 16 12 16H-20C-28 16-31 13-32 6Z" />
          <path data-p="footR" fill={BROWN} d="M32 6C34-10 18-20-2-20C-20-20-27-10-27 4C-27 14-20 16-12 16H20C28 16 31 13 32 6Z" />

          <g data-p="upper">
            <g data-p="torso">
              <path fill={FUR} d="M-44-162C-76-146-88-74-86-22C-84 14-50 22 0 22C50 22 84 14 86-22C88-74 76-146 44-162Z" />
              <path fill={BROWN} d="M0-146C24-146 38-98 43-48C47-8 30 6 0 6C-30 6-47-8-43-48C-38-98-24-146 0-146Z" />
            </g>
            <Arm side="R" />
            <Arm side="L" />
            <g data-p="neck">
              <path data-p="scarf" fill={GREEN} />
              <path data-p="scarfBand" fill={GREEN_DARK} />
              <path fill={GREEN} d="M-62-16C-70-2-66 12-54 18C-24 32 24 32 54 18C66 12 70-2 62-16Z" />
              <path fill={GREEN_DARK} d="M-64 1C-40 17 8 22 27 15L25 21C4 27-42 22-65 7Z" />
              <path fill={GREEN_DARK} d="M22 8C24 2 46 0 50 6C54 14 53 28 48 33C42 37 28 37 24 32C19 26 19 15 22 8Z" />
            </g>
            <g data-p="head">
              <g data-p="ears">
                <Ear side="L" />
                <Ear side="R" />
              </g>
              <path fill={FUR} d={HEAD} />
              <g clipPath="url(#panda-head)">
                <g data-p="cheeks" fill={CREAM}>
                  <path d="M-101-66C-94-76-80-72-74-58C-67-40-58-24-42-14C-36-8-44-3-54-8C-76-16-94-32-101-50C-103-56-104-61-101-66Z" />
                  <path d="M101-66C94-76 80-72 74-58C67-40 58-24 42-14C36-8 44-3 54-8C76-16 94-32 101-50C103-56 104-61 101-66Z" />
                </g>
                <g data-p="brows" fill={CREAM}>
                  <path d="M-62-112C-64-126-50-136-38-132C-27-128-27-116-36-111C-45-107-60-103-62-112Z" />
                  <path d="M62-112C64-126 50-136 38-132C27-128 27-116 36-111C45-107 60-103 62-112Z" />
                </g>
                <path data-p="muzzle" fill={CREAM} d="M0-72C22-72 30-58 38-44C48-26 34 0 0 0C-34 0-48-26-38-44C-30-58-22-72 0-72Z" />
              </g>
              <Eye side="L" />
              <Eye side="R" />
              <g data-p="nose">
                <path data-p="mouth" fill="#8a2f2b" stroke={INK} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
                <path fill={INK} d="M0-63C10-63 15-59 14-54C13-48 5-43 0-43C-5-43-13-48-14-54C-15-59-10-63 0-63Z" />
              </g>
            </g>
          </g>
        </g>
        {[0, 1, 2, 3].map((i) => (
          <path
            key={i}
            data-p={`z${i}`}
            opacity="0"
            d="M-9-10H9V-5L-1.5 5H9V10H-9V5L1.5-5H-9Z"
            fill={BROWN}
            stroke={BROWN}
            strokeWidth="2"
            strokeLinejoin="round"
          />
        ))}
      </g>
    </svg>
  );
}
