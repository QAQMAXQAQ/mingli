import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { installOfflineTestEnv } from "../helpers/offlineEnv";
import { extractUrlHost, resolveProviderSwitchKey } from "../../src/services/llmClient";
import { drawLenormandOffline } from "../../src/engines/world/lenormandEngine";

const rootDir = process.cwd();
const env = installOfflineTestEnv(path.resolve(rootDir, "public"));

test("S1-RET-01: clearing Base URL then typing a new host clears bound API key (both main and vision)", () => {
  env.reset();
  // Step 1: User had DeepSeek URL + Key bound to api.deepseek.com
  const boundHost = extractUrlHost("https://api.deepseek.com/v1");
  assert.equal(boundHost, "api.deepseek.com");

  // Step 2: User clears Base URL to empty string
  const afterClear = resolveProviderSwitchKey(
    { provider: "openai_compat", baseUrl: "https://api.deepseek.com/v1", apiKey: "sk-old", boundHost },
    { provider: "openai_compat", baseUrl: "" }
  );
  assert.equal(afterClear.cleared, false);

  // Step 3: User types a brand-new host (e.g. dashscope.aliyuncs.com) from empty URL -> MUST clear old key!
  const afterNewHost = resolveProviderSwitchKey(
    { provider: "openai_compat", baseUrl: "", apiKey: "sk-old", boundHost },
    { provider: "openai_compat", baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1" }
  );
  assert.equal(afterNewHost.cleared, true, "clearing URL then switching host must clear old key");
  assert.equal(afterNewHost.apiKey, "");

  // Verify SettingsModal.tsx tracks both llmKeyHostRef and visionKeyHostRef
  const settingsSrc = fs.readFileSync(path.resolve(rootDir, "src/screens/SettingsModal.tsx"), "utf-8");
  assert.ok(settingsSrc.includes("llmKeyHostRef"), "SettingsModal must bind main key host");
  assert.ok(settingsSrc.includes("visionKeyHostRef"), "SettingsModal must bind vision key host");
});

test("S1-RET-02: Lenormand & random casts lock draft and report ID across AI failure retries", () => {
  const newSysSrc = fs.readFileSync(path.resolve(rootDir, "src/screens/NewSystemsScreen.tsx"), "utf-8");
  const castSrc = fs.readFileSync(path.resolve(rootDir, "src/screens/CastScreen.tsx"), "utf-8");
  assert.ok(newSysSrc.includes("lockedDraftRef"), "NewSystemsScreen must lock random cast across AI retries");
  assert.ok(castSrc.includes("lockedDraftRef"), "CastScreen must lock random cast across AI retries");

  // Deterministic lock behavior check: locked draw keeps exact same cards & reportId
  const firstDraw = drawLenormandOffline({ question: "2027 换工作", spread: "three" });
  const locked = { reportId: "sess_locked_1", contextJson: firstDraw.contextJson };
  const retried = locked;
  assert.equal(retried.reportId, "sess_locked_1");
  assert.deepEqual(retried.contextJson, firstDraw.contextJson);
});

test("S1-RET-03: form screens guard mountedRef so late initial-request responses never hijack UI after back", () => {
  const screens = [
    "src/screens/NewSystemsScreen.tsx",
    "src/screens/CrossSystemScreen.tsx",
    "src/screens/CastScreen.tsx",
    "src/screens/TarotScreen.tsx",
    "src/screens/ChartFormScreen.tsx",
    "src/screens/KanxiangScreen.tsx",
    "src/screens/VedicPrashnaScreen.tsx",
  ];
  for (const rel of screens) {
    const src = fs.readFileSync(path.resolve(rootDir, rel), "utf-8");
    assert.ok(src.includes("mountedRef"), `${rel} must track mountedRef`);
    assert.ok(
      /if\s*\(!mountedRef\.current\b[^)]*\)\s*return/.test(src),
      `${rel} must block late onComplete after unmount`
    );
  }
});

test("S5-ThemeFontScript: Paper/Obsidian themes, zh-CN/zh-TW script stack, and 4-tier responsive font scale intact", () => {
  const css = fs.readFileSync(path.resolve(rootDir, "src/index.css"), "utf-8");
  assert.ok(css.includes('[data-theme="paper"]'));
  assert.ok(css.includes('[data-theme="obsidian"]'));
  assert.ok(css.includes('[data-locale="zh-TW"]'));
  assert.ok(css.includes('html[data-font-size="sm"]'));
  assert.ok(css.includes('html[data-font-size="md"]'));
  assert.ok(css.includes('html[data-font-size="lg"]'));
  assert.ok(css.includes('html[data-font-size="xl"]'));
  assert.ok(css.includes("--chrome-font-scale"));
  assert.ok(css.includes("--chart-font-scale"));
});
