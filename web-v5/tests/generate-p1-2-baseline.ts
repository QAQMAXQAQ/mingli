import fs from "node:fs";
import path from "node:path";
import { installOfflineTestEnv } from "./helpers/offlineEnv.ts";
import {
  BASE_SEED,
  FIXED_ANCHOR_YEAR,
  FIXED_DATE,
  FIXED_TIMESTAMP,
  runDeterministic174Matrix,
  sha256Text,
  stableStringify,
} from "./helpers/deterministicFixtures.ts";

const ROOT = process.cwd();
const OUT_PATH = path.join(ROOT, "tests/baseline/v5_174_prompt_baseline.json");

const env = installOfflineTestEnv(path.join(ROOT, "public"));
try {
  const pass1 = await runDeterministic174Matrix();
  const pass2 = await runDeterministic174Matrix();

  if (pass1.length !== 174) {
    throw new Error(`Expected 174 scenarios, got ${pass1.length}`);
  }
  const h1 = sha256Text(stableStringify(pass1));
  const h2 = sha256Text(stableStringify(pass2));
  if (h1 !== h2) {
    throw new Error(`Non-deterministic 174-prompt matrix detected: ${h1} !== ${h2}`);
  }

  const payload = {
    schema_version: "v5-p1-2-deterministic-174-1.0",
    fixed_timestamp: FIXED_TIMESTAMP,
    fixed_date: FIXED_DATE,
    anchor_year: FIXED_ANCHOR_YEAR,
    base_seed: BASE_SEED,
    total_modules: 41,
    total_scenarios: pass1.length,
    matrix_sha256: h1,
    records: pass1,
  };

  fs.writeFileSync(OUT_PATH, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
  console.log(`Wrote deterministic 174-prompt baseline (${pass1.length} scenarios, sha256=${h1.slice(0, 16)}...)`);
} finally {
  env.reset();
}
