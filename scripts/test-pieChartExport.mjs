/** Smoke test pie export helper loads without runtime. */
import assert from "node:assert/strict";
import { downloadSvgChartAsPng } from "../src/lib/pieChartExport.ts";

assert.equal(typeof downloadSvgChartAsPng, "function");
console.log("pieChartExport: OK");