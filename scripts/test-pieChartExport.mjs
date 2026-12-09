/** Smoke test pie export helper loads without runtime. */
import assert from "node:assert/strict";
import { downloadChartCardAsPng, downloadSvgChartAsPng } from "../src/lib/pieChartExport.ts";

assert.equal(typeof downloadSvgChartAsPng, "function");
assert.equal(typeof downloadChartCardAsPng, "function");
console.log("pieChartExport: OK");