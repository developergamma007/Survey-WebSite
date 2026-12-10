/** Smoke test pie export helper loads without runtime. */
import assert from "node:assert/strict";
import {
  captureChartCardAsPng,
  downloadChartCardAsPng,
  downloadChartCardsAsPdf,
  downloadSvgChartAsPng,
} from "../src/lib/pieChartExport.ts";

assert.equal(typeof downloadSvgChartAsPng, "function");
assert.equal(typeof downloadChartCardAsPng, "function");
assert.equal(typeof captureChartCardAsPng, "function");
assert.equal(typeof downloadChartCardsAsPdf, "function");
console.log("pieChartExport: OK");