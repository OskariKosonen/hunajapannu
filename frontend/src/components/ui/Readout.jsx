import { cx } from "../../lib/cx";

/**
 * The line under a chart that says what the pointer, the finger or the arrow
 * keys are on. In place of a tooltip, which on a phone sits under the finger
 * that asked for it. Two lines tall whatever it says, so it moves nothing.
 *
 * <Readout><strong>22 May 2026</strong> 173,719 events</Readout>
 */
const Readout = ({ className = "", children }) => (
  <p
    className={cx(
      "mt-3.5 min-h-[46px] max-w-[62em] text-sm tabular-nums text-fg-muted [&_strong]:mr-1.5 [&_strong]:font-medium [&_strong]:text-fg",
      className
    )}
  >
    {children}
  </p>
);

export default Readout;
