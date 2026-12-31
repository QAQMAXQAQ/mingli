import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import {
  DEFAULT_SETTINGS,
  saveAppMode,
  saveHistoryItem,
  saveQuestionDraft,
  saveSettings,
  toggleFavoriteSkill,
} from "../../src/storage.ts";

const ROOT = process.cwd();

test("V5-ISO-01: V5 is an independent pure-Web package (V5, no Android/Capacitor, isolated ports and shushu_v5_* storage)", async () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  assert.equal(pkg.name, "shushu-pocket-web-v5");
  assert.match(pkg.version, /^5\.0\.0(?:-rc\.[1-9]\d*)?$/);
  const apk = JSON.parse(fs.readFileSync(path.join(ROOT, "apk/package.json"), "utf8"));
  const apkLock = JSON.parse(fs.readFileSync(path.join(ROOT, "apk/package-lock.json"), "utf8"));
  assert.equal(apk.version, pkg.version);
  assert.equal(apkLock.version, pkg.version);
  assert.equal(apkLock.packages?.[""]?.version, pkg.version);
  assert.equal(pkg.scripts?.dev, "vite --host 0.0.0.0 --port 5175");
  assert.equal(pkg.scripts?.preview, "vite preview --host 0.0.0.0 --port 4175");
  const allDeps = { ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) };
  for (const depName of Object.keys(allDeps)) {
    assert.ok(!depName.startsWith("@capacitor/"), `web-v5 must not depend on ${depName}`);
  }

  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, "package-lock.json"), "utf8"));
  assert.equal(lock.name, "shushu-pocket-web-v5");
  assert.equal(lock.version, pkg.version);
  assert.equal(lock.packages?.[""]?.version, pkg.version);

  assert.equal(fs.existsSync(path.join(ROOT, "android")), false, "web-v5 must not include android/");
  assert.equal(
    fs.existsSync(path.join(ROOT, "capacitor.config.ts")),
    false,
    "web-v5 must not include capacitor.config.ts"
  );

  const pwConfig = fs.readFileSync(path.join(ROOT, "playwright.config.ts"), "utf8");
  assert.ok(pwConfig.includes("4190"), "web-v5 Playwright must use independent port 4190");

  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  // Seed sentinel V4 storage keys and confirm V5 never touches or imports them
  env.storage.setItem("shushu_v4_settings", JSON.stringify({ theme: "obsidian", sentinel: "keep_v4" }));
  env.storage.setItem("shushu_v4_history", JSON.stringify([{ id: "v4_keep_1" }]));

  saveSettings({ ...DEFAULT_SETTINGS, theme: "obsidian" });
  saveAppMode("pro");
  saveQuestionDraft({ text: "测试草稿", categoryId: "career" });
  toggleFavoriteSkill("bazi");
  saveHistoryItem({
    id: "v5_iso_1",
    createdAt: new Date().toISOString(),
    skillId: "bazi",
    skillName: "四柱八字",
    tone: "balanced",
    question: "V5隔离测试",
    contextJson: {},
    readingMarkdown: "ok",
    aiInterpreted: false,
    imagesBase64: [],
    history: [],
  });

  const v5Keys: string[] = [];
  for (let i = 0; i < env.storage.length; i += 1) {
    const k = env.storage.key(i);
    if (k && !k.startsWith("shushu_v4_")) v5Keys.push(k);
  }
  assert.ok(v5Keys.length >= 5);
  assert.ok(
    v5Keys.every((k) => k.startsWith("shushu_v5_")),
    `Found non-v5 storage key: ${v5Keys.join(", ")}`
  );
  // Confirm V4 sentinel keys are untouched
  assert.equal(
    env.storage.getItem("shushu_v4_settings"),
    JSON.stringify({ theme: "obsidian", sentinel: "keep_v4" })
  );
  assert.equal(env.storage.getItem("shushu_v4_history"), JSON.stringify([{ id: "v4_keep_1" }]));
  env.reset();
});

test("S5.1-GUARD-02: All 41-module entry screens guard against late responses and lock random casts on AI failure", () => {
  const lateResponseScreens = [
    "src/screens/TarotScreen.tsx",
    "src/screens/VedicPrashnaScreen.tsx",
    "src/screens/ChartFormScreen.tsx",
    "src/screens/KanxiangScreen.tsx",
    "src/screens/CastScreen.tsx",
    "src/screens/NewSystemsScreen.tsx",
    "src/screens/CrossSystemScreen.tsx",
  ];
  for (const rel of lateResponseScreens) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.ok(src.includes("mountedRef"), `${rel} missing mountedRef`);
    assert.ok(src.includes("reqSeqRef"), `${rel} missing reqSeqRef`);
  }

  // ChartForm isVedicReader branch must check mountedRef before onComplete
  const chartForm = fs.readFileSync(path.join(ROOT, "src/screens/ChartFormScreen.tsx"), "utf8");
  const readerStart = chartForm.indexOf("if (isVedicReader)");
  const onCompleteInReader = chartForm.indexOf("onComplete({", readerStart);
  assert.ok(readerStart > 0 && onCompleteInReader > readerStart);
  const readerBlock = chartForm.slice(readerStart, onCompleteInReader);
  assert.ok(
    readerBlock.includes("if (!mountedRef.current || reqId !== reqSeqRef.current) return;"),
    "ChartFormScreen isVedicReader branch missing mountedRef guard before onComplete"
  );

  // TarotScreen must lock auto draw and provide explicit redraw
  const tarot = fs.readFileSync(path.join(ROOT, "src/screens/TarotScreen.tsx"), "utf8");
  assert.ok(tarot.includes("lockedAutoDraftRef"), "TarotScreen missing lockedAutoDraftRef");
  assert.ok(tarot.includes("重新抽牌"), "TarotScreen missing explicit redraw button");
});
