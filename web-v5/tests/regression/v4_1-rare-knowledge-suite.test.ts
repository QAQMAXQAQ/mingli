import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";
import { castXiaochengtuOffline } from "../../src/engines/chinese/xiaochengtuEngine.ts";
import { castYapaiOffline } from "../../src/engines/chinese/yapaiEngine.ts";
import { calculateHuangjiJingshiOffline } from "../../src/engines/chinese/huangjiJingshiEngine.ts";
import { calculateHuangjiGuiceOffline } from "../../src/engines/chinese/huangjiGuiceEngine.ts";
import { castYanqinOffline } from "../../src/engines/chinese/yanqinEngine.ts";
import { castCeziOffline } from "../../src/engines/chinese/ceziEngine.ts";
import {
  matchRareTreasuryKnowledge,
  RARE_TREASURY_KNOWLEDGE_SPECS,
  type RareTreasurySkillId,
} from "../../src/services/rareTreasuryKnowledge.ts";
import { searchClassics, searchDualCitations } from "../../src/services/knowledgeIndex.ts";
import { buildUnifiedPrompt, formatChartDataChinese } from "../../src/services/promptBuilder.ts";

const ROOT = process.cwd();
const SIX_SKILLS: RareTreasurySkillId[] = [
  "xiaochengtu",
  "yapai-shenshu",
  "huangji-jingshi",
  "huangji-guice",
  "yanqin",
  "cezi",
];

test("V4.1-KB-01: All 6 new modules have rich structured entries and strictly reject empty/cross-system/question-only triggers", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    // 1. Each of the 6 modules must have >= 6 distinct structured entries (not single static copy)
    for (const sid of SIX_SKILLS) {
      const count = RARE_TREASURY_KNOWLEDGE_SPECS.filter((s) => s.skill_id === sid).length;
      assert.ok(count >= 6, `${sid} must have >= 6 structured knowledge entries, got ${count}`);
    }

    // 2. Empty chart {} + rich question MUST return 0 classics, 0 full books, 0 project rules
    const richQuestion = "请问今年事业、财运、感情、健康、大运和成败应期如何？";
    for (const sid of SIX_SKILLS) {
      const res = await searchDualCitations(sid, ["小成图", "牙牌", "皇极", "轨策", "演禽", "测字"], {
        strict: true,
        question: richQuestion,
        contextJson: {},
      });
      assert.equal(res.classics.length, 0, `${sid} empty chart must return 0 classics`);
      assert.equal(res.fullBookExcerpts.length, 0, `${sid} empty chart must return 0 fullBookExcerpts`);
      assert.equal(res.projectRules.length, 0, `${sid} empty chart must return 0 projectRules (no question-only fabrication)`);
    }

    // 3. Cross-system contamination check: passing Yanqin chart into Xiaochengtu or Cezi into Yapai returns 0
    const yqChart = castYanqinOffline({ question: "合作成败", target_date: "2000-01-01", time_str: "10:00" });
    const cross1 = await searchDualCitations("xiaochengtu", ["小成图", "九宫"], {
      strict: true,
      question: richQuestion,
      contextJson: yqChart.contextJson,
    });
    assert.equal(cross1.classics.length, 0);
    assert.equal(cross1.projectRules.length, 0);

    const czChart = castCeziOffline({ characters: "明", question: "求职" });
    const cross2 = await searchDualCitations("yapai-shenshu", ["牙牌神数"], {
      strict: true,
      question: richQuestion,
      contextJson: czChart.contextJson,
    });
    assert.equal(cross2.classics.length, 0);
    assert.equal(cross2.projectRules.length, 0);
  } finally {
    env.reset();
  }
});

test("V4.1-KB-02: Chart-swap, question-swap, and verified-classic provenance across all 6 new modules", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    // 1. Xiaochengtu: moving chart vs static chart + question intent re-ranking
    const xctMoving = castXiaochengtuOffline({ question: "求职创业", cast_mode: "manual", manual_input: "789786" });
    const xctStatic = castXiaochengtuOffline({ question: "守成存财", cast_mode: "manual", manual_input: "777888" });
    const rXctA = matchRareTreasuryKnowledge("xiaochengtu", xctMoving.contextJson, { question: "求职创业能否破局", topK: 9 });
    const rXctB = matchRareTreasuryKnowledge("xiaochengtu", xctStatic.contextJson, { question: "守成存财", topK: 9 });
    assert.ok(rXctA.some((r) => r.id === "rt-xct-gua-moving" && r.matched_reason?.includes("第 3、6 爻")));
    assert.ok(rXctB.some((r) => r.id === "rt-xct-gua-moving" && r.matched_reason?.includes("六爻安静")));
    const rXctCareer = matchRareTreasuryKnowledge("xiaochengtu", xctMoving.contextJson, { question: "事业求职破局", topK: 4 });
    const rXctWealth = matchRareTreasuryKnowledge("xiaochengtu", xctMoving.contextJson, { question: "感情复合回款", topK: 4 });
    assert.ok(rXctCareer.some((r) => r.matched_reason?.includes("事业/学业意图")));
    assert.ok(rXctWealth.some((r) => r.matched_reason?.includes("情感/人际意图")));

    // 2. Yapai Shenshu: different seeds yield different formed_count/patterns; 0 fabricated classics
    const ypCharts = Array.from({ length: 12 }, (_, s) => castYapaiOffline({ question: "谈判成败", seed: s + 1 }));
    const ypDistinct = new Set(ypCharts.map((c) => matchRareTreasuryKnowledge("yapai-shenshu", c.contextJson, { topK: 4 }).map((r) => r.id).join(",")));
    assert.ok(ypDistinct.size >= 2, "Different Yapai casts must trigger distinct rule sets");
    const ypClassics = await searchClassics("yapai-shenshu", ["牙牌神数"], 6, { strict: true, contextJson: ypCharts[0].contextJson });
    assert.equal(ypClassics.length, 0, "Yapai must never fabricate 125-verse classics");

    // 3. Huangji Jingshi: 2026 (in range) vs 4500 (out of range) + verified verbatim v4-hjjs-1
    const hj2026 = calculateHuangjiJingshiOffline({ target_year: 2026, question: "今年宏观大势" });
    const hj4500 = calculateHuangjiJingshiOffline({ target_year: 4500, question: "远期周期" });
    const rHj2026 = matchRareTreasuryKnowledge("huangji-jingshi", hj2026.contextJson, { question: "今年宏观大势", topK: 6 });
    const rHj4500 = matchRareTreasuryKnowledge("huangji-jingshi", hj4500.contextJson, { question: "远期周期", topK: 6 });
    assert.ok(rHj2026.some((r) => r.id === "rt-hjjs-epoch-valid"));
    assert.ok(rHj2026.some((r) => r.id === "rt-hjjs-yeargua" && r.matched_reason?.includes("天火同人")));
    assert.ok(rHj4500.some((r) => r.id === "rt-hjjs-epoch-oob"));
    const hjClassics = await searchClassics("huangji-jingshi", ["皇极经世", "元会运世"], 6, { strict: true, contextJson: hj2026.contextJson });
    assert.ok(hjClassics.some((c) => c.id === "v4-hjjs-1" && c.original_text.includes("月经天之会") && c.original_text.includes("元之元一")));
    assert.ok(hjClassics.every((c) => !c.original_text.includes("月纬地之会")), "Old paraphrased text must be replaced with verified verbatim quote");

    // 4. Huangji Guice: two profiles trigger real ce_shu / tiyong rules
    const profA = { id: "p1", name: "甲", gender: "male" as const, solar_date: "1992-05-18", time_str: "10:30", city: "北京", latitude: 39.9, longitude: 116.4, timezone: "Asia/Shanghai" };
    const profB = { id: "p2", name: "乙", gender: "female" as const, solar_date: "1988-11-03", time_str: "21:15", city: "上海", latitude: 31.2, longitude: 121.4, timezone: "Asia/Shanghai" };
    const gcA = calculateHuangjiGuiceOffline({ profile: profA, question: "先天格局" });
    const gcB = calculateHuangjiGuiceOffline({ profile: profB, question: "财务规划" });
    const rGcA = matchRareTreasuryKnowledge("huangji-guice", gcA.contextJson, { question: "先天格局", topK: 6 });
    const rGcB = matchRareTreasuryKnowledge("huangji-guice", gcB.contextJson, { question: "财务规划", topK: 6 });
    assert.ok(rGcA.some((r) => r.matched_reason?.includes(String((gcA.contextJson as any).ce_shu))));
    assert.ok(rGcB.some((r) => r.matched_reason?.includes(String((gcB.contextJson as any).ce_shu))));

    // 5. Yanqin: day/night & host-guest relation swap; unreliable old v4-yq-1 removed from classics
    const yqDay = castYanqinOffline({ question: "竞标谈判", target_date: "2000-01-01", time_str: "10:00" });
    const yqNight = castYanqinOffline({ question: "合作求财", target_date: "2000-01-02", time_str: "22:00" });
    const rYqDay = matchRareTreasuryKnowledge("yanqin", yqDay.contextJson, { question: "竞标谈判", topK: 6 });
    const rYqNight = matchRareTreasuryKnowledge("yanqin", yqNight.contextJson, { question: "合作求财", topK: 6 });
    assert.ok(rYqDay.some((r) => r.id === "rt-yq-daynight-daojiang" && r.matched_reason?.includes("昼占")));
    assert.ok(rYqNight.some((r) => r.id === "rt-yq-daynight-daojiang" && r.matched_reason?.includes("夜占")));
    assert.ok(rYqDay.some((r) => r.id === "rt-yq-day-mansion" && r.matched_reason?.includes("胃土雉")));
    assert.ok(rYqNight.some((r) => r.id === "rt-yq-day-mansion" && r.matched_reason?.includes("昴日鸡")));
    const yqClassics = await searchClassics("yanqin", ["演禽", "二十八宿", "胃土雉"], 6, { strict: true, contextJson: yqDay.contextJson });
    assert.equal(yqClassics.length, 0, "Unverified v4-yq-1 summary must not appear as an authentic classic");

    // 6. Cezi: verified single vs multi vs unverified rare char + verified verbatim v4-cz-1
    const czSingle = castCeziOffline({ characters: "明", question: "求职" });
    const czMulti = castCeziOffline({ characters: "明吉", question: "合作" });
    const czRare = castCeziOffline({ characters: "龖", question: "决策" });
    const rCzSingle = matchRareTreasuryKnowledge("cezi", czSingle.contextJson, { question: "求职", topK: 6 });
    const rCzMulti = matchRareTreasuryKnowledge("cezi", czMulti.contextJson, { question: "合作", topK: 6 });
    const rCzRare = matchRareTreasuryKnowledge("cezi", czRare.contextJson, { question: "决策", topK: 6 });
    assert.ok(rCzSingle.some((r) => r.id === "rt-cz-strokes-ok") && rCzSingle.some((r) => r.id === "rt-cz-single") && rCzSingle.some((r) => r.id === "rt-cz-meihua"));
    assert.ok(rCzMulti.some((r) => r.id === "rt-cz-multi"));
    assert.ok(rCzRare.some((r) => r.id === "rt-cz-strokes-missing" && r.matched_reason?.includes("龖")));
    assert.ok(!rCzRare.some((r) => r.id === "rt-cz-meihua"), "Rare char must not trigger Meihua hexagram rule");
    const czClassics = await searchClassics("cezi", ["测字", "装头"], 6, { strict: true, contextJson: czSingle.contextJson });
    assert.ok(czClassics.some((c) => c.id === "v4-cz-1" && c.original_text.includes("字从太极出，各具首尾")));
  } finally {
    env.reset();
  }
});

test("V4.1-KB-03: Actual generated single-system and cross-system prompts include field-triggered project rules with hit reasons and zero fabricated classics", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    const xct = castXiaochengtuOffline({ question: "近期项目能否推进", cast_mode: "manual", manual_input: "789786" });
    const yp = castYapaiOffline({ question: "合作能否成局", seed: 7 });
    const hj = calculateHuangjiJingshiOffline({ target_year: 2026, question: "2026年宏观趋势" });
    const yq = castYanqinOffline({ question: "谈判胜负", target_date: "2000-01-01", time_str: "10:00" });

    // Single-system Yanqin: 0 classics, has project rules with 命中依据
    const yqPrompt = await buildUnifiedPrompt({
      skillId: "yanqin",
      skillName: "演禽（二十八宿）",
      question: "谈判胜负如何？",
      contextJson: yq.contextJson,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: "2026-12-28",
    });
    assert.equal(yqPrompt.classics.length, 0);
    assert.ok((yqPrompt.projectRules?.length || 0) >= 2);
    assert.ok(yqPrompt.fullStandalonePrompt.includes("【项目整理规则说明（非古籍原典，严禁当作古籍引文引用）】"));
    assert.ok(yqPrompt.fullStandalonePrompt.includes("命中依据："));
    assert.ok(!yqPrompt.fullStandalonePrompt.includes("【参考古籍原典精解】"));
    assert.ok(!yqPrompt.fullStandalonePrompt.includes("距今前后 5 年"), "S6.1 guard: divination must not leak 5-year natal section");

    // Single-system Yapai: 0 classics, explicit 125-verse boundary
    const ypPrompt = await buildUnifiedPrompt({
      skillId: "yapai-shenshu",
      skillName: "牙牌神数（32牌）",
      question: "合作能否成局？",
      contextJson: yp.contextJson,
      tone: "balanced",
      ruleMode: "matched",
      transitDate: "2026-12-28",
    });
    assert.equal(ypPrompt.classics.length, 0);
    assert.ok(ypPrompt.fullStandalonePrompt.includes("项目整理释义"));
    assert.ok(!ypPrompt.fullStandalonePrompt.includes("【参考古籍原典精解】"));

    // Cross-system synthesis with Xiaochengtu + Huangji Jingshi + Yanqin
    const crossBuilt = await buildUnifiedPrompt({
      skillId: "cross-system",
      skillName: "多盘合参（冷门三系）",
      question: "2026年合作大势与谈判节奏",
      contextJson: {
        school: "cross-system",
        target_date: "2026-12-28",
        evidence_cards: [
          { system_id: "xiaochengtu", system_name: "周易小成图九宫", summary_zh: formatChartDataChinese("xiaochengtu", xct.contextJson) },
          { system_id: "huangji-jingshi", system_name: "皇极经世", summary_zh: formatChartDataChinese("huangji-jingshi", hj.contextJson) },
          { system_id: "yanqin", system_name: "演禽（二十八宿）", summary_zh: formatChartDataChinese("yanqin", yq.contextJson) },
        ],
      },
      tone: "balanced",
      ruleMode: "matched",
      transitDate: "2026-12-28",
    });
    assert.ok(crossBuilt.fullStandalonePrompt.includes("#### 【周易小成图九宫】项目整理规则说明"));
    assert.ok(crossBuilt.fullStandalonePrompt.includes("#### 【皇极经世】项目整理规则说明"));
    assert.ok(crossBuilt.fullStandalonePrompt.includes("#### 【演禽（二十八宿）】项目整理规则说明"));
    assert.ok(crossBuilt.fullStandalonePrompt.includes("命中依据："));
  } finally {
    env.reset();
  }
});
