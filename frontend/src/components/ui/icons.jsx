import { useId } from "react";

/**
 * The dozen icons the UI needs, as inline SVG. An icon library would be the
 * second-largest dependency in the bundle to draw these.
 *
 * 24x24 grid, 1.75 stroke, currentColor, so they follow the text they sit in.
 */

const Svg = ({ size = 16, className = "", children, ...rest }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
    className={`shrink-0 ${className}`}
    {...rest}
  >
    {children}
  </svg>
);

export const SearchIcon = (p) => (
  <Svg {...p}><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></Svg>
);
export const XIcon = (p) => (
  <Svg {...p}><path d="M18 6 6 18M6 6l12 12" /></Svg>
);
export const ChevronDownIcon = (p) => (
  <Svg {...p}><path d="m6 9 6 6 6-6" /></Svg>
);

export const ArrowLeftIcon = (p) => (
  <Svg {...p}><path d="M19 12H5M11 18l-6-6 6-6" /></Svg>
);

/**
 * The brand mark: a honey pot with a shell prompt cut out of its belly.
 * Hunajapannu is Finnish for honey pot, and what this one catches is typed
 * into a terminal.
 *
 * Built on a 48 grid rather than drawn: a lid (29 x 4.4) floating a fixed gap
 * above a narrow neck (14), opening into a belly that is one circle (r 15)
 * cut flat at the shoulder and the base. A 1.6 stroke in the fill colour gives
 * every corner the same radius. The lid is a shade deeper than the pot, which
 * separates the two at sizes where the gap alone would close up. Honey amber
 * is the one colour in the brand that is not the UI's emerald. The prompt is
 * a mask, so it shows the surface beneath.
 */
const LOGO_BODY = "M14.2 17.9H33.8A15 15 0 0 1 31.58 42.2H16.42A15 15 0 0 1 14.2 17.9Z";
const LOGO_PROMPT = "M18 27l3.7 3.2-3.7 3.2M25 33.4h5";

export const LogoMark = ({ size = 22, className = "" }) => {
  const id = useId();
  const pot = "rgb(var(--honey))";
  const lid = "rgb(var(--honey-deep))";
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className={`shrink-0 ${className}`}>
      <mask id={id}>
        <rect width="48" height="48" fill="#fff" />
        <path
          d={LOGO_PROMPT}
          fill="none"
          stroke="#000"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </mask>
      <g strokeWidth="1.6" strokeLinejoin="round" mask={`url(#${id})`}>
        <rect x="9.5" y="5.8" width="29" height="4.4" rx="1.2" fill={lid} stroke={lid} />
        <rect x="17" y="13.6" width="14" height="5.3" rx="0.6" fill={pot} stroke={pot} />
        <path d={LOGO_BODY} fill={pot} stroke={pot} />
      </g>
    </svg>
  );
};
