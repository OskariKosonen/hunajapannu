/**
 * Regenerates src/assets/world.json, the outlines behind the Origins map.
 *
 *   node scripts/build-world-map.mjs countries-110m.json codes.json > src/assets/world.json
 *
 * countries-110m.json is from the world-atlas package (Natural Earth, public
 * domain); codes.json, from i18n-iso-countries, maps its numeric ids to the
 * two-letter codes the API uses. Neither is a dependency: the outlines change
 * about as often as borders do, so the result is committed and the site ships
 * paths instead of a map library.
 *
 * Projected with Equal Earth, because the shading compares areas and Mercator
 * would make Russia and Canada shout.
 */
import { readFileSync } from "node:fs";

const [topoFile, codesFile] = process.argv.slice(2);
const topo = JSON.parse(readFileSync(topoFile, "utf8"));
const alpha2 = Object.fromEntries(JSON.parse(readFileSync(codesFile, "utf8")).map((c) => [c[2], c[0]]));

const WIDTH = 1000;
const A = [1.340264, -0.081106, 0.000893, 0.003796];
const project = ([lon, lat]) => {
  const l = (lon * Math.PI) / 180;
  const t = Math.asin((Math.sqrt(3) / 2) * Math.sin((lat * Math.PI) / 180));
  const t2 = t * t;
  const t6 = t2 ** 3;
  const x =
    (2 * Math.sqrt(3) * l * Math.cos(t)) /
    (3 * (9 * A[3] * t6 * t2 + 7 * A[2] * t6 + 3 * A[1] * t2 + A[0]));
  const y = t * (A[3] * t6 * t2 + A[2] * t6 + A[1] * t2 + A[0]);
  return [x, y];
};
const [maxX] = project([180, 0]);
const [, top] = project([0, 84]);
const [, bottom] = project([0, -56]); // Antarctica sends no attacks
const scale = WIDTH / (2 * maxX);
const HEIGHT = Math.round((top - bottom) * scale);
const place = (p) => {
  const [x, y] = project(p);
  return [(x + maxX) * scale, (top - y) * scale];
};
const r1 = (n) => Math.round(n * 10) / 10;

const { scale: k, translate } = topo.transform;
const arcs = topo.arcs.map((arc) => {
  let x = 0;
  let y = 0;
  return arc.map(([dx, dy]) => {
    x += dx;
    y += dy;
    return [x * k[0] + translate[0], y * k[1] + translate[1]];
  });
});
const joined = (ids) =>
  ids.flatMap((i, n) => {
    const pts = i < 0 ? [...arcs[~i]].reverse() : arcs[i];
    return n ? pts.slice(1) : pts;
  });

/**
 * Russia and Fiji cross the 180th meridian, where longitude jumps from 180 to
 * -180 and a straight line between the two streaks across the whole map.
 * Counting on past 180 keeps the outline in one piece on the eastern edge.
 */
const ringOf = (ids) => {
  let turn = 0;
  const ring = joined(ids).map(([lon, lat], i, all) => {
    if (i) {
      const step = lon - all[i - 1][0];
      if (step > 180) turn -= 360;
      if (step < -180) turn += 360;
    }
    return [lon + turn, lat];
  });
  return Math.min(...ring.map((p) => p[0])) < -180 ? ring.map(([lon, lat]) => [lon + 360, lat]) : ring;
};

/** Relative coordinates, one decimal: a third of the size of absolute ones. */
const pathOf = (ring) => {
  const pts = ring.map(place).map(([x, y]) => [r1(x), r1(y)]);
  let [px, py] = pts[0];
  let d = `M${px} ${py}l`;
  const steps = [];
  for (const [x, y] of pts.slice(1)) {
    const dx = r1(x - px);
    const dy = r1(y - py);
    if (dx || dy) steps.push(`${dx} ${dy}`);
    [px, py] = [x, y];
  }
  d += steps.join(" ");
  return steps.length > 1 ? `${d}z` : "";
};

const shapes = {};
for (const g of topo.objects.countries.geometries) {
  const polygons = g.type === "Polygon" ? [g.arcs] : g.arcs;
  const iso = alpha2[g.id] || (g.properties.name === "Kosovo" ? "XK" : null);
  if (iso === "AQ") continue;
  const d = polygons.flatMap((p) => p.map(ringOf)).map(pathOf).join("");
  // Territories without a code still belong on the map, just never coloured.
  const key = iso || "none";
  shapes[key] = (shapes[key] || "") + d;
}

// Places too small for a 1:110m outline, as dots. [lon, lat]
const SMALL = {
  SG: [103.8, 1.35], HK: [114.17, 22.32], MO: [113.55, 22.2], SC: [55.45, -4.68], MU: [57.55, -20.3],
  MC: [7.42, 43.73], MT: [14.38, 35.94], BH: [50.55, 26.07], VG: [-64.62, 18.42], VI: [-64.9, 18.34],
  RE: [55.53, -21.11], MQ: [-61.02, 14.64], GP: [-61.55, 16.25], IM: [-4.55, 54.23], CV: [-23.6, 15.1],
  CW: [-68.98, 12.17], BB: [-59.55, 13.19], AD: [1.52, 42.51], BQ: [-68.27, 12.18], GU: [144.79, 13.44],
  AS: [-170.7, -14.3], KM: [43.35, -11.7], MV: [73.5, 3.2], LI: [9.55, 47.16], SM: [12.45, 43.94],
  GI: [-5.35, 36.14], JE: [-2.13, 49.21], GG: [-2.58, 49.46], AW: [-69.97, 12.52], KY: [-81.25, 19.31],
  BM: [-64.75, 32.3], AG: [-61.8, 17.07], DM: [-61.37, 15.41], GD: [-61.68, 12.12], KN: [-62.75, 17.3],
  LC: [-60.98, 13.91], VC: [-61.2, 13.25], SX: [-63.06, 18.04], MF: [-63.08, 18.07], AI: [-63.05, 18.22],
  TC: [-71.8, 21.7], WS: [-172.1, -13.76], TO: [-175.2, -21.18], PF: [-149.5, -17.6], FM: [158.2, 6.9],
  PW: [134.6, 7.5], MH: [171.2, 7.1], KI: [173, 1.4], ST: [6.61, 0.19], YT: [45.17, -12.83],
  GF: [-53.1, 3.9], FO: [-6.9, 62], AX: [19.95, 60.2], MP: [145.75, 15.19],
};
const dots = Object.fromEntries(
  Object.entries(SMALL)
    .filter(([iso]) => !shapes[iso])
    .map(([iso, p]) => [iso, place(p).map(r1)])
);

process.stdout.write(JSON.stringify({ width: WIDTH, height: HEIGHT, shapes, dots }));
