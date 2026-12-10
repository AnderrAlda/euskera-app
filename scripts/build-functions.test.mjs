import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { bundle, OUT } from "./build-functions.mjs";

test("supabase/functions/_shared/core.js está al día con packages/core", async () => {
  assert.equal(readFileSync(OUT, "utf8"), await bundle(), "regenera con: node scripts/build-functions.mjs");
});
