import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import { SKILL_CATALOG } from "../../src/registry/skillRegistry.ts";
import { calculateBaziZiweiOffline } from "../../src/engines/baziZiweiEngine.ts";
import {
  CHART_LINK_RULE_REGISTRY,
  extractChartClassicFocuses,
  resolveClassicForChartLookup,
  resolveClassicForFocus,
} from "../../src/services/chartClassicLinker.ts";

const ROOT = process.cwd();

test("V3-LINK-01: all 41 registered modules have structured chart-classic linkage rules", () => {
  assert.equal(SKILL_CATALOG.length, 41);
  for (const s of SKILL_CATALOG) {
    assert.ok(
      typeof CHART_LINK_RULE_REGISTRY[s.id] === "function",
      `Missing chart-classic rule extractor for skillId: ${s.id}`
    );
  }
});

test("V3-LINK-02: same-system chart swap produces distinct focuses, reasons, and matched classics", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));

  const chartA = calculateBaziZiweiOffline({
    solar_date: "1990-01-15",
    time_str: "08:30",
    longitude: 116.4,
    gender: "male",
    use_true_solar_time: true,
  });
  const chartB = calculateBaziZiweiOffline({
    solar_date: "1996-07-20",
    time_str: "19:15",
    longitude: 121.47,
    gender: "female",
    use_true_solar_time: true,
  });

  const focA = extractChartClassicFocuses("bazi", { bazi: chartA.contextJson.bazi });
  const focB = extractChartClassicFocuses("bazi", { bazi: chartB.contextJson.bazi });
  assert.ok(focA.length >= 2 && focB.length >= 2);
  assert.notEqual(focA[0].label, focB[0].label, "Different Bazi charts must produce different primary Day-Master/Month focuses");
  assert.notEqual(focA[0].reason, focB[0].reason);

  const resA = await resolveClassicForFocus("bazi", focA[0]);
  const resB = await resolveClassicForFocus("bazi", focB[0]);
  assert.equal(resA.matched, true);
  assert.equal(resB.matched, true);
  assert.ok(resA.matchReason.length > 5 && resA.structuralInterpretation.length > 5);
  assert.ok(resA.fullBookExcerpts.length > 0 || resA.classics.length > 0);
  // Strict separation: Bazi results must NEVER contain Ziwei or Zhouyi books
  for (const ex of [...resA.fullBookExcerpts, ...resB.fullBookExcerpts]) {
    assert.notEqual(ex.bookId, "ziweiquanshu");
    assert.notEqual(ex.bookId, "zhouyi");
  }

  // Ziwei same-system swap
  const zwA = extractChartClassicFocuses("ziwei", { ziwei: chartA.contextJson.ziwei });
  const zwB = extractChartClassicFocuses("ziwei", { ziwei: chartB.contextJson.ziwei });
  assert.ok(zwA.length >= 2 && zwB.length >= 2);
  assert.notEqual(zwA[0].label, zwB[0].label, "Different Ziwei charts must produce different Ming-Palace/Mutagen focuses");

  // Liuyao moving vs static swap
  const lyMoving = extractChartClassicFocuses("liuyao-divination", {
    original_hexagram: "乾为天",
    changed_hexagram: "天风姤",
    moving_lines: [1],
  });
  const lyStatic = extractChartClassicFocuses("liuyao-divination", {
    original_hexagram: "坤为地",
    moving_lines: [],
  });
  assert.equal(lyMoving[0].category, "动爻变卦");
  assert.equal(lyStatic[0].category, "本卦静象");
  assert.notEqual(lyMoving[0].label, lyStatic[0].label);

  env.reset();
});

test("V3-LINK-03: cross-system strict isolation & no-match never fabricates or leaks", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));

  // Cross-system: Ziwei only matches Ziwei books, Lenormand never leaks Chinese full books
  const zwRes = await resolveClassicForChartLookup("ziwei", "命宫·紫微", ["紫微", "命宫"]);
  assert.equal(zwRes.matched, true);
  for (const ex of zwRes.fullBookExcerpts) {
    assert.equal(ex.bookId, "ziweiquanshu");
  }

  const lenRes = await resolveClassicForChartLookup("lenormand", "雷诺曼·骑士", ["骑士"]);
  assert.equal(lenRes.fullBookExcerpts.length, 0, "Lenormand must NEVER leak Chinese full books like Zhouyi");

  // Unmatched synthetic term: must return matched=false, zero excerpts, explicit notice
  const noMatch = await resolveClassicForChartLookup("bazi", "虚构星曜测试", ["不存在的虚拟星曜XYZ999"]);
  assert.equal(noMatch.matched, false);
  assert.equal(noMatch.fullBookExcerpts.length, 0);
  assert.equal(noMatch.classics.length, 0);
  assert.ok(noMatch.noMatchNotice && noMatch.noMatchNotice.includes("不强行匹配") && noMatch.noMatchNotice.includes("不编造"));

  env.reset();
});

test("V3-FONT-04: font-size controls exist ONLY inside Settings -> Appearance submenu and nowhere else", () => {
  const settingsSrc = fs.readFileSync(path.join(ROOT, "src/screens/SettingsModal.tsx"), "utf8");
  assert.ok(settingsSrc.includes("useState<SettingsGroup | null>(null)"), "Settings home must default to submenu list (group=null)");
  assert.ok(settingsSrc.includes('group === "appearance"'), "Font size must live inside Appearance submenu");
  assert.ok(settingsSrc.includes("返回设置"), "Submenu must provide Back to Settings navigation");

  // Ensure no other screen renders a font-size picker
  const otherScreens = [
    "src/App.tsx",
    "src/components/v5/GuideHomeView.tsx",
    "src/components/v5/GuideExploreView.tsx",
    "src/components/v5/GuideArchiveView.tsx",
    "src/components/v5/GuideMeView.tsx",
    "src/components/v5/GuideRecommendationView.tsx",
    "src/components/v5/QuestionClarifierView.tsx",
    "src/screens/ReportChatScreen.tsx",
    "src/screens/ClassicsLibraryScreen.tsx",
  ];
  for (const rel of otherScreens) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.ok(!src.includes("选择字号"), `${rel} must NOT contain font-size picker`);
  }
});
