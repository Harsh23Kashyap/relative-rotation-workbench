import fs from "node:fs";
import zlib from "node:zlib";
import { pairError } from "./site/math.mjs";
const study = JSON.parse(
  fs.readFileSync(new URL("./site/study.json", import.meta.url)),
);
let extrema = 0;
for (const row of study.settings) {
  for (const g of row.gaps) {
    const part = row.traces[Math.floor(g.frequency / 8)];
    const raw = zlib.gunzipSync(
      fs.readFileSync(new URL("./site/" + part.file, import.meta.url)),
    );
    const values = new Float32Array(
      raw.buffer,
      raw.byteOffset,
      raw.byteLength / 4,
    );
    const p = pairError(
      values,
      8,
      g.m,
      g.n,
      g.frequency % 8,
      row.theta[g.frequency],
    );
    if (Math.abs(p.error - g.maximum) > 2e-11) throw Error(row.id + " error");
    if (Math.abs(Math.hypot(...p.k) - 1) > 2e-12)
      throw Error(row.id + " witness");
    const attained = p.delta[0] * p.k[0] - p.delta[1] * p.k[1];
    if (Math.abs(attained - p.error) > 2e-11)
      throw Error(row.id + " attainment");
    extrema++;
  }
}
console.log(
  JSON.stringify({
    state: "passed",
    all_saved_extrema: extrema,
    unit_witnesses: extrema,
  }),
);
