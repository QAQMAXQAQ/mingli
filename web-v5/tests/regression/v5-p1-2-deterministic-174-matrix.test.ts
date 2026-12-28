import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import { SKILL_CATALOG } from "../../src/registry/skillRegistry.ts";
import {
  buildDeterministicChartForSkill,
  FIXED_ANCHOR_YEAR,
  FIXED_DATE,
  FIXED_TIMESTAMP,
  runDeterministic174Matrix,
  sha256Text,
  stableStringify,
  type DeterministicScenarioRecord,
} from "../helpers/deterministicFixtures.ts";

const ROOT = process.cwd();
const BASELINE_PATH = path.join(ROOT, "tests/baseline/v5_174_prompt_baseline.json");

test("V5-P1.2-REG-01: Fixed timestamp & integer seed make all 41 module engines 100% deterministic and seed-sensitive", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    assert.equal(SKILL_CATALOG.length, 41);

    for (const s of SKILL_CATALOG) {
      const run1 = await buildDeterministicChartForSkill(s.id, 10001);
      const run2 = await buildDeterministicChartForSkill(s.id, 10001);
      assert.equal(
        sha256Text(stableStringify(run1)),
        sha256Text(stableStringify(run2)),
        `Deterministic chart mismatch for ${s.id} across identical fixed-time + seed runs`
      );
    }

    // Verify random-based engines genuinely respond to seed changes (proving RNG is real, not hardcoded)
    const seededRandomSkills = [
      "liuyao-divination",
      "dayan-yijing",
      "meihua-yishu",
      "qimen-forecast",
      "liuren-skill",
      "tarot",
      "jinkoujue",
      "lingqijing",
      "lenormand",
      "runes",
      "geomancy",
      "xiaochengtu",
      "yapai-shenshu",
    ];
    for (const sid of seededRandomSkills) {
      const hashes = new Set<string>();
      for (const seed of [101, 202, 303, 404]) {
        const chart = await buildDeterministicChartForSkill(sid, seed);
        hashes.add(sha256Text(stableStringify(chart)));
      }
      assert.ok(hashes.size >= 2, `${sid} should produce distinct charts across distinct seeds`);
    }
  } finally {
    env.reset();
  }
});

test("V5-P1.2-REG-02: Full 41-module 174-prompt matrix is byte-for-byte reproducible and matches saved baseline snapshot", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    const pass1 = await runDeterministic174Matrix();
    const pass2 = await runDeterministic174Matrix();

    assert.equal(pass1.length, 174, `Expected 174 deterministic scenarios, got ${pass1.length}`);
    assert.equal(pass2.length, 174);

    // 1. Dual-run exact byte-for-byte parity across all 174 charts & prompts
    for (let i = 0; i < 174; i += 1) {
      assert.deepEqual(
        pass1[i],
        pass2[i],
        `Non-deterministic drift detected in scenario ${pass1[i].key}`
      );
      assert.ok(pass1[i].standaloneLength > 100, `${pass1[i].key} prompt too short`);
    }

    // 2. Compare 1:1 against saved deterministic baseline snapshot
    assert.ok(
      fs.existsSync(BASELINE_PATH),
      `Missing deterministic 174-prompt baseline file: ${BASELINE_PATH}`
    );
    const saved = JSON.parse(fs.readFileSync(BASELINE_PATH, "utf8")) as {
      fixed_timestamp: string;
      fixed_date: string;
      anchor_year: number;
      total_scenarios: number;
      matrix_sha256: string;
      records: DeterministicScenarioRecord[];
    };

    assert.equal(saved.fixed_timestamp, FIXED_TIMESTAMP);
    assert.equal(saved.fixed_date, FIXED_DATE);
    assert.equal(saved.anchor_year, FIXED_ANCHOR_YEAR);
    assert.equal(saved.total_scenarios, 174);
    assert.equal(saved.records.length, 174);

    for (let i = 0; i < 174; i += 1) {
      assert.deepEqual(
        pass1[i],
        saved.records[i],
        `Baseline drift detected in ${pass1[i].key} (saved vs current)`
      );
    }

    const currentMatrixHash = sha256Text(stableStringify(pass1));
    assert.equal(currentMatrixHash, saved.matrix_sha256, "Overall 174-prompt matrix hash drifted from baseline");
  } finally {
    env.reset();
  }
});
