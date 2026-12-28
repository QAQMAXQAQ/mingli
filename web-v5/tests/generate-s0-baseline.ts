import fs from "node:fs";
import path from "node:path";
import { installOfflineTestEnv } from "./helpers/offlineEnv";
import { SKILL_CATALOG } from "../src/registry/skillRegistry";
import { calculateBaziZiweiOffline } from "../src/engines/baziZiweiEngine";
import { castDivinationOffline } from "../src/engines/divinationEngine";
import { buildUnifiedPrompt, formatChartDataChinese } from "../src/services/promptBuilder";
import { interpretChartOrCastDirect } from "../src/services/llmClient";
import { saveSettings, DEFAULT_SETTINGS } from "../src/storage";
import type { BirthProfile } from "../src/types";

const rootDir = path.resolve(process.cwd());
const publicDir = path.resolve(rootDir, "public");
const baselineDir = path.resolve(rootDir, "tests/baseline");

const env = installOfflineTestEnv(publicDir);

const ENGINE_MAP: Record<string, { engineEntry: string; expectedSource: string; testType: string }> = {
  bazi: { engineEntry: "src/engines/baziZiweiEngine.ts#calculateBaziZiweiOffline", expectedSource: "lunar-javascript + 真太阳时换算（子平格局）", testType: "deterministic-standard" },
  ziwei: { engineEntry: "src/engines/baziZiweiEngine.ts#calculateBaziZiweiOffline", expectedSource: "iztro 三合/飞星四化", testType: "deterministic-standard" },
  "qizheng-siyu": { engineEntry: "src/engines/qizhengEngine.ts#calculateQizhengOffline", expectedSource: "果老星宗回归黄道近似算法", testType: "registry-smoke" },
  "western-astro": { engineEntry: "src/engines/astroEngine.ts#calculateWesternAstroOffline", expectedSource: "西洋回归黄道近似算法", testType: "registry-smoke" },
  mingyu: { engineEntry: "src/engines/baziZiweiEngine.ts#calculateBaziZiweiOffline", expectedSource: "八字+紫微双盘合参引擎", testType: "registry-smoke" },
  "liuyao-divination": { engineEntry: "src/engines/divinationEngine.ts#castDivinationOffline", expectedSource: "纳甲六爻固定卦例（manual_input）", testType: "deterministic-fixed-cast" },
  "dayan-yijing": { engineEntry: "src/engines/divinationEngine.ts#castDivinationOffline", expectedSource: "大衍筮法（manual_input）", testType: "registry-smoke" },
  "lianshan-yi": { engineEntry: "src/engines/divinationEngine.ts#castDivinationOffline", expectedSource: "连山易（manual_input）", testType: "registry-smoke" },
  "meihua-yishu": { engineEntry: "src/engines/divinationEngine.ts#castDivinationOffline", expectedSource: "梅花易数（manual_input）", testType: "registry-smoke" },
  "xiaoliuren-divination": { engineEntry: "src/engines/divinationEngine.ts#castDivinationOffline", expectedSource: "小六壬六宫掌诀（manual_input）", testType: "registry-smoke" },
  "qimen-forecast": { engineEntry: "src/engines/divinationEngine.ts#castDivinationOffline", expectedSource: "时家奇门九宫（manual_input）", testType: "registry-smoke" },
  "liuren-skill": { engineEntry: "src/engines/divinationEngine.ts#castDivinationOffline", expectedSource: "大六壬四课三传（manual_input）", testType: "registry-smoke" },
  "taiyi-skill": { engineEntry: "src/engines/divinationEngine.ts#castDivinationOffline", expectedSource: "太乙神数积年排局", testType: "registry-smoke" },
  tarot: { engineEntry: "src/engines/tarotEngine.ts#drawTarotOffline", expectedSource: "78 张韦特塔罗牌库（随机/固定）", testType: "registry-smoke" },
  "tenpai-kanxiang": { engineEntry: "src/services/llmClient.ts#analyzeKanxiangDirect", expectedSource: "视觉模型模拟请求", testType: "mock-vision" },
  jinkoujue: { engineEntry: "src/engines/chinese/jinkoujueEngine.ts#castJinkoujueOffline", expectedSource: "大六壬金口诀四位课体", testType: "registry-smoke" },
  "xuankong-feixing": { engineEntry: "src/engines/chinese/xuankongEngine.ts#calculateXuankongOffline", expectedSource: "沈氏玄空九宫飞星", testType: "registry-smoke" },
  lingqijing: { engineEntry: "src/engines/chinese/lingqijingEngine.ts#castLingqijingOffline", expectedSource: "灵棋经十二棋卦象", testType: "registry-smoke" },
  "heluo-lishu": { engineEntry: "src/engines/chinese/heluoEngine.ts#calculateHeluoOffline", expectedSource: "河洛理数前后天卦", testType: "registry-smoke" },
  "xiuyao-hehun": { engineEntry: "src/engines/chinese/xiuyaoEngine.ts#calculateXiuyaoHehunOffline", expectedSource: "宿曜经二十七宿合婚", testType: "registry-smoke" },
  "zeri-huangli": { engineEntry: "src/engines/chinese/zeriEngine.ts#calculateZeriOffline", expectedSource: "建除十二神与黄黑道择日", testType: "registry-smoke" },
  lenormand: { engineEntry: "src/engines/world/lenormandEngine.ts#drawLenormandOffline", expectedSource: "36 张雷诺曼牌库", testType: "registry-smoke" },
  runes: { engineEntry: "src/engines/world/runesEngine.ts#drawRunesOffline", expectedSource: "24 枚古弗萨克卢恩符文", testType: "registry-smoke" },
  geomancy: { engineEntry: "src/engines/world/geomancyEngine.ts#castGeomancyOffline", expectedSource: "16 符象盾牌盘", testType: "registry-smoke" },
  numerology: { engineEntry: "src/engines/world/numerologyEngine.ts#calculateNumerologyOffline", expectedSource: "毕达哥拉斯九宫灵数", testType: "registry-smoke" },
  "mayan-tzolkin": { engineEntry: "src/engines/world/mayanTzolkinEngine.ts#calculateMayanTzolkinOffline", expectedSource: "玛雅 260 Kin 历法", testType: "registry-smoke" },
  "human-design": { engineEntry: "src/engines/world/humanDesignEngine.ts#calculateHumanDesignOffline", expectedSource: "人类图闸门与能量中心", testType: "registry-smoke" },
};

const manifest = SKILL_CATALOG.map((skill) => {
  const isVedic = skill.id.startsWith("vedic");
  const mapped = ENGINE_MAP[skill.id] || {
    engineEntry:
      skill.id === "vedic-reader"
        ? "src/services/llmClient.ts#analyzeVedicImageDirect"
        : "src/engines/vedicEngine.ts#calculateVedicChartOffline",
    expectedSource: isVedic ? "Lahiri 恒星黄道吠陀引擎" : "待补充",
    testType: skill.id === "vedic-reader" ? "mock-vision" : "registry-smoke",
  };
  const isS1Pilot = skill.id === "bazi" || skill.id === "ziwei" || skill.id === "liuyao-divination";
  return {
    id: skill.id,
    name: skill.name,
    category: skill.category,
    ui_template: skill.ui_template,
    engineEntry: mapped.engineEntry,
    ruleVersion: isS1Pilot ? "v2-s1-pilot" : "v1-baseline",
    inputContract: skill.form_fields,
    expectedSource: mapped.expectedSource,
    testType: mapped.testType,
    verificationStatus: isS1Pilot ? "s1_pilot_target" : "s0_registry_entry_only",
  };
});

fs.writeFileSync(
  path.join(baselineDir, "module_registry_manifest.json"),
  JSON.stringify({ totalRegistered: manifest.length, modules: manifest }, null, 2),
  "utf-8"
);

// Anonymous 3-chart cases + 3-system cross-system case (BEFORE S1 edits)
const anonProfile: BirthProfile = {
  id: "anon-s0-profile",
  name: "匿名测试档案",
  gender: "male",
  solar_date: "1992-05-18",
  time_str: "09:30",
  city: "上海",
  latitude: 31.2304,
  longitude: 121.4737,
  timezone: "Asia/Shanghai",
  use_true_solar_time: true,
};
const question = "2027 年换工作，哪些条件值得关注？";
const fixedTransitDate = "2026-12-25";

async function main() {
  saveSettings({
    ...DEFAULT_SETTINGS,
    llmApiKey: "mock-s0-key",
    llmBaseUrl: "https://mock.local/v1",
    llmModel: "mock-model",
  });

  env.setLlmHandler(async (_url, _init, call) => {
    return new Response(
      JSON.stringify({
        choices: [{ message: { content: `[MOCK_LLM_OK len=${call.bodyText.length}]` } }],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  });

  const bzZw = calculateBaziZiweiOffline({
    solar_date: anonProfile.solar_date,
    time_str: anonProfile.time_str,
    longitude: anonProfile.longitude,
    gender: anonProfile.gender,
    use_true_solar_time: true,
  });

  const baziCtx = {
    true_solar_time_info: bzZw.contextJson.true_solar_time_info,
    gender: "男",
    bazi: bzZw.contextJson.bazi,
  };
  const ziweiCtx = {
    true_solar_time_info: bzZw.contextJson.true_solar_time_info,
    ziwei: bzZw.contextJson.ziwei,
  };
  const liuyaoRes = castDivinationOffline({
    skill_id: "liuyao-divination",
    question,
    intent: "官运",
    manual_input: "7,8,9,7,8,6",
  });

  const crossCtx = {
    school: "cross-system",
    target_date: `${fixedTransitDate}（丙午年 庚子月 癸酉日）`,
    systems_count: 3,
    evidence_cards: [
      { system_id: "bazi", system_name: "四柱八字", summary_zh: formatChartDataChinese("bazi", baziCtx).slice(0, 1200) },
      { system_id: "ziwei", system_name: "紫微斗数", summary_zh: formatChartDataChinese("ziwei", ziweiCtx).slice(0, 1200) },
      { system_id: "liuyao-divination", system_name: "六爻纳甲", summary_zh: formatChartDataChinese("liuyao-divination", liuyaoRes.contextJson) },
    ],
  };

  const baziPrompt = await buildUnifiedPrompt({
    skillId: "bazi",
    skillName: "四柱八字（问真细盘）",
    question,
    contextJson: baziCtx,
    tone: "balanced",
    ruleMode: "matched",
    transitDate: fixedTransitDate,
    transitScope: "single_day",
  });

  const ziweiPrompt = await buildUnifiedPrompt({
    skillId: "ziwei",
    skillName: "紫微斗数（吉真飞星方盘）",
    question,
    contextJson: ziweiCtx,
    tone: "balanced",
    ruleMode: "matched",
    transitDate: fixedTransitDate,
    transitScope: "single_day",
  });

  const liuyaoPrompt = await buildUnifiedPrompt({
    skillId: "liuyao-divination",
    skillName: "六爻纳甲占卜",
    question,
    contextJson: liuyaoRes.contextJson,
    tone: "balanced",
    ruleMode: "matched",
    transitDate: fixedTransitDate,
    transitScope: "natal_only",
  });

  const crossPrompt = await buildUnifiedPrompt({
    skillId: "cross-system",
    skillName: "多盘合参（四柱八字+紫微斗数+六爻纳甲）",
    question,
    contextJson: crossCtx,
    tone: "balanced",
    ruleMode: "matched",
    transitDate: fixedTransitDate,
    transitScope: "single_day",
  });

  await interpretChartOrCastDirect({
    skillId: "cross-system",
    skillName: "多盘合参（四柱八字+紫微斗数+六爻纳甲）",
    question,
    contextJson: crossCtx,
    tone: "balanced",
    transitDate: fixedTransitDate,
    transitScope: "single_day",
  });

  const snapshot = {
    capturedStage: "S0_BEFORE_S1",
    anonProfile,
    question,
    fixedTransitDate,
    cases: {
      bazi: {
        contextJson: baziCtx,
        classicsCount: baziPrompt.classics.length,
        classicsBooks: baziPrompt.classics.map((c) => `${c.book}·${c.chapter}`),
        fullStandalonePrompt: baziPrompt.fullStandalonePrompt,
      },
      ziwei: {
        contextJson: ziweiCtx,
        classicsCount: ziweiPrompt.classics.length,
        classicsBooks: ziweiPrompt.classics.map((c) => `${c.book}·${c.chapter}`),
        fullStandalonePrompt: ziweiPrompt.fullStandalonePrompt,
      },
      liuyao: {
        contextJson: liuyaoRes.contextJson,
        classicsCount: liuyaoPrompt.classics.length,
        classicsBooks: liuyaoPrompt.classics.map((c) => `${c.book}·${c.chapter}`),
        fullStandalonePrompt: liuyaoPrompt.fullStandalonePrompt,
      },
      crossSystem: {
        contextJson: crossCtx,
        classicsCount: crossPrompt.classics.length,
        classicsBooks: crossPrompt.classics.map((c) => `${c.book}·${c.chapter}`),
        fullStandalonePrompt: crossPrompt.fullStandalonePrompt,
        mockBuiltInRequestCaptured: env.fetchCalls.length > 0,
      },
    },
  };

  fs.writeFileSync(
    path.join(baselineDir, "s0_snapshots_before.json"),
    JSON.stringify(snapshot, null, 2),
    "utf-8"
  );
  console.log(`Generated S0 manifest (${manifest.length} modules) and before-S1 snapshots.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
