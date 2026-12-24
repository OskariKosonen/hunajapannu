/**
 * The shades of the world map, one per power of ten, most first.
 *
 * Not in proportion: the Netherlands alone sends over a fifth of everything,
 * and on an even scale it would be the only country with any colour.
 *
 *   MAP_STEPS          [{ from, color }]
 *   stepFor(total)     the step a count falls on, or undefined for none
 *   NO_EVENTS          { fill, stroke }: an outline, so that nothing at all
 *                      looks different and not just darker
 */
export const MAP_STEPS = [
  { from: 1_000_000, color: "rgb(var(--map-6))" },
  { from: 100_000, color: "rgb(var(--map-5))" },
  { from: 10_000, color: "rgb(var(--data))" },
  { from: 1_000, color: "rgb(var(--data-2))" },
  { from: 100, color: "rgb(var(--data-3))" },
  { from: 1, color: "rgb(var(--map-1))" },
];

export const NO_EVENTS = { fill: "none", stroke: "rgb(var(--line))" };

export const stepFor = (total) => MAP_STEPS.find((s) => Number(total) >= s.from);
