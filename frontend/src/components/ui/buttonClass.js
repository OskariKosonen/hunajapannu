import { cx } from "../../lib/cx";

const VARIANTS = {
  // One per page: the thing to do here.
  primary: "border-transparent bg-fg font-medium text-canvas hover:bg-honey disabled:hover:bg-transparent disabled:hover:text-fg-subtle",
  secondary: "border-line-strong text-fg hover:border-honey hover:text-honey",
  // Reads as a link and sits in a sentence's place.
  ghost: "border-transparent px-0 link",
};

const SIZES = {
  sm: "min-h-11 px-4 text-sm gap-2 nav:min-h-10",
  md: "min-h-12 px-[1.35rem] text-base gap-2",
};

const base =
  "inline-flex items-center justify-center rounded-md border whitespace-nowrap transition-colors duration-100 disabled:cursor-not-allowed disabled:border-line disabled:bg-transparent disabled:text-fg-subtle";

/** Button classes, shared by <Button> and by links that should look like one. */
export const buttonClass = ({ variant = "secondary", size = "sm", className = "" } = {}) =>
  cx(base, SIZES[size], VARIANTS[variant], className);
