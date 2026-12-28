import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import { DEFAULT_SETTINGS, saveHistoryItem, saveSettings } from "../../src/storage.ts";

const ROOT = process.cwd();

test("V4-ISO-01: V4 uses independent packageId, appName, version 4.1.2 (versionCode 5) and v4 storage namespace", async () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
  assert.equal(pkg.name, "shushu-pocket-mobile-v4");
  assert.equal(pkg.version, "4.1.2");

  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, "package-lock.json"), "utf8"));
  assert.equal(lock.name, "shushu-pocket-mobile-v4");
  assert.equal(lock.version, "4.1.2");
  assert.equal(lock.packages?.[""]?.version, "4.1.2");

  const capTs = fs.readFileSync(path.join(ROOT, "capacitor.config.ts"), "utf8");
  assert.ok(capTs.includes('appId: "com.shushu.pocket.v4"'));
  assert.ok(capTs.includes('appName: "术数口袋 V4"'));

  const gradle = fs.readFileSync(path.join(ROOT, "android/app/build.gradle"), "utf8");
  assert.ok(gradle.includes('namespace "com.shushu.pocket.v4"'));
  assert.ok(gradle.includes('applicationId "com.shushu.pocket.v4"'));
  assert.ok(gradle.includes("versionCode 5"));
  assert.ok(gradle.includes('versionName "4.1.2"'));

  const stringsXml = fs.readFileSync(path.join(ROOT, "android/app/src/main/res/values/strings.xml"), "utf8");
  assert.ok(stringsXml.includes("<string name=\"app_name\">术数口袋 V4</string>"));
  assert.ok(stringsXml.includes("<string name=\"package_name\">com.shushu.pocket.v4</string>"));

  const mainAct = fs.readFileSync(
    path.join(ROOT, "android/app/src/main/java/com/shushu/pocket/v4/MainActivity.java"),
    "utf8"
  );
  assert.ok(mainAct.includes("package com.shushu.pocket.v4;"));

  const capJsonPath = path.join(ROOT, "android/app/src/main/assets/capacitor.config.json");
  if (fs.existsSync(capJsonPath)) {
    const capJson = fs.readFileSync(capJsonPath, "utf8");
    assert.ok(capJson.includes('"com.shushu.pocket.v4"'));
    assert.ok(capJson.includes('"术数口袋 V4"'));
  }

  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  saveSettings({ ...DEFAULT_SETTINGS, theme: "obsidian" });
  saveHistoryItem({
    id: "v4_iso_1",
    createdAt: new Date().toISOString(),
    skillId: "bazi",
    skillName: "四柱八字",
    tone: "balanced",
    question: "V4隔离测试",
    contextJson: {},
    readingMarkdown: "ok",
    aiInterpreted: false,
    imagesBase64: [],
    history: [],
  });
  const keys: string[] = [];
  for (let i = 0; i < env.storage.length; i += 1) {
    const k = env.storage.key(i);
    if (k) keys.push(k);
  }
  assert.ok(keys.length >= 2);
  assert.ok(keys.every((k) => k.startsWith("shushu_v4_")), `Found non-v4 storage key: ${keys.join(", ")}`);
  env.reset();
});

test("S5.1-GUARD-02: All 35-module entry screens guard against late responses and lock random casts on AI failure", () => {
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
