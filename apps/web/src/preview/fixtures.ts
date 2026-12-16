import samplesJson from "./fixtures/samples.json";
import seedJson from "./fixtures/seed.json";
import type { Sample, Seed } from "./state";

// Written by scripts/preview-fixtures/export.mjs from the API's own responses, so they carry the API's shapes.
export const seed = seedJson as unknown as Seed;
export const samples = samplesJson as unknown as Sample[];
