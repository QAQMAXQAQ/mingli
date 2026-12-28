import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { SKILL_CATALOG } from "../../src/registry/skillRegistry";

const rootDir = process.cwd();

test("S0-U14: 35 registered modules exist and match S0 registry manifest 1:1", () => {
  const manifestPath = path.resolve(rootDir, "tests/baseline/module_registry_manifest.json");
  assert.ok(fs.existsSync(manifestPath), "module_registry_manifest.json must exist");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8"));

  assert.equal(SKILL_CATALOG.length, 41, "V4 SKILL_CATALOG must have 41 modules (35 baseline + 6 Rare Shushu Treasury)");
  assert.equal(manifest.totalRegistered, 35, "S0 baseline manifest records original 35 modules");

  const catalogIds = new Set(SKILL_CATALOG.map((s) => s.id));
  const manifestIds = manifest.modules.map((m: any) => m.id);
  for (const id of manifestIds) {
    assert.ok(catalogIds.has(id), `V4 SKILL_CATALOG must preserve baseline module ${id}`);
  }

  for (const mod of manifest.modules) {
    assert.ok(mod.engineEntry, `module ${mod.id} must have engineEntry`);
    assert.ok(mod.expectedSource, `module ${mod.id} must have expectedSource`);
    assert.ok(mod.verificationStatus, `module ${mod.id} must have verificationStatus`);
  }
});

test("S0-Baseline: immutable truncation limits remain intact in source files", () => {
  const crossSrc = fs.readFileSync(path.resolve(rootDir, "src/screens/CrossSystemScreen.tsx"), "utf-8");
  const promptSrc = fs.readFileSync(path.resolve(rootDir, "src/services/promptBuilder.ts"), "utf-8");
  const llmSrc = fs.readFileSync(path.resolve(rootDir, "src/services/llmClient.ts"), "utf-8");

  assert.ok(crossSrc.includes(".slice(0, 1200)"), "CrossSystemScreen must preserve .slice(0, 1200)");
  assert.ok(promptSrc.includes(".slice(0, 3500)"), "promptBuilder must preserve .slice(0, 3500)");
  assert.ok(promptSrc.includes(".slice(0, 320)"), "promptBuilder must preserve .slice(0, 320)");
  assert.ok(promptSrc.includes(".slice(0, 4000)"), "promptBuilder must preserve .slice(0, 4000)");
  assert.ok(llmSrc.includes(".slice(0, 12000)"), "llmClient followup must preserve .slice(0, 12000)");
});

test("S0-Baseline: anonymous before-S1 snapshots exist for bazi, ziwei, liuyao, and cross-system", () => {
  const snapPath = path.resolve(rootDir, "tests/baseline/s0_snapshots_before.json");
  assert.ok(fs.existsSync(snapPath), "s0_snapshots_before.json must exist");
  const snap = JSON.parse(fs.readFileSync(snapPath, "utf-8"));

  assert.equal(snap.question, "2027 年换工作，哪些条件值得关注？");
  assert.ok(snap.cases.bazi.fullStandalonePrompt.length > 200);
  assert.ok(snap.cases.ziwei.fullStandalonePrompt.length > 200);
  assert.ok(snap.cases.liuyao.fullStandalonePrompt.length > 200);
  assert.ok(snap.cases.crossSystem.fullStandalonePrompt.length > 200);
  assert.equal(snap.cases.crossSystem.mockBuiltInRequestCaptured, true);
});
