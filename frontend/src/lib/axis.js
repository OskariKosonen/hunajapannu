/**
 * Picks gridlines for a peak: the smallest 1/2/2.5/5 x 10^n step that covers
 * it in at most five intervals. Rounding the maximum alone to 1/2/5 x 10^n
 * wasted up to half the plot: a peak of 2,258 got an axis to 5,000.
 */
export const axisTicks = (value) => {
  const peak = Math.max(value, 1);
  // Counts are whole numbers, so steps are too.
  const magnitude = Math.max(1, 10 ** Math.floor(Math.log10(peak / 5)));
  for (const m of [1, 2, 2.5, 5, 10, 20]) {
    const step = m * magnitude;
    if (!Number.isInteger(step)) continue;
    const count = Math.ceil(peak / step);
    if (count <= 5) return Array.from({ length: count + 1 }, (_, i) => i * step);
  }
  return [0, peak];
};
