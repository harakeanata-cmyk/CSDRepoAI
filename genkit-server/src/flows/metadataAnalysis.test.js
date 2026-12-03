import test from "node:test";
import assert from "node:assert/strict";
import { SDG_LIST } from "../../../src/lib/sdgList.js";
import { validateSdgClassification } from "./metadataAnalysis.js";

test("validates SDG ids and rebuilds their official names", () => {
  const result = validateSdgClassification([0, 1, 1, 4, 18, 5, 6, 7, 9.5]);

  assert.deepEqual(result.sdgTags, [1, 4, 5]);
  assert.deepEqual(result.sdgNames, [1, 4, 5].map((id) => SDG_LIST.find((sdg) => sdg.id === id).title));
});
