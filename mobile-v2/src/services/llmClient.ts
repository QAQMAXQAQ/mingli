import { loadSettings } from "../storage";
import { buildUnifiedPrompt } from "./promptBuilder";
import { loadSkillSystemPrompt } from "./skillLoader";
import type { ChatMessage, KanxiangFeature, ToneMode } from "../types";

function extractJsonBlock(text: string): string {
  const stripped = text.trim();
  const match = stripped.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/);
  if (match) return match[1];
  const s = stripped.indexOf("{");
  const e = stripped.lastIndexOf("}");
  if (s !== -1 && e > s) return stripped.slice(s, e + 1);
  return stripped;
}

async function callOpenAiCompat(
  baseUrl: string,
  apiKey: string,
  model: string,
  systemPrompt: string,
  userContent: string | Array<Record<string, unknown>>,
  jsonMode = false
): Promise<string> {
  if (!apiKey.trim()) {
    throw new Error("请先点击右上角 ⚙️ 设置，填入你的 DeepSeek 或其他大模型 API Key");
  }
  const url = `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
  const body: Record<string, unknown> = {
    model,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userContent },
    ],
    temperature: 0.6,
  };
  if (jsonMode) {
    body.response_format = { type: "json_object" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120000);
  try {
    const resp = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey.trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await resp.text();
    if (!resp.ok) {
      throw new Error(`API 请求失败 (${resp.status})：${text.slice(0, 220)}`);
    }
    const parsed = JSON.parse(text);
    return parsed?.choices?.[0]?.message?.content || "";
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") {
      throw new Error("大模型响应超时（120 秒），请检查网络后重试");
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiDirect(
  baseUrl: string,
  apiKey: string,
  model: string,
  systemPrompt: string,
  parts: Array<Record<string, unknown>>,
  jsonMode = false
): Promise<string> {
  if (!apiKey.trim()) {
    throw new Error("请先点击右上角 ⚙️ 设置，填入你的 Gemini API Key");
  }
  const root = (baseUrl || "https://generativelanguage.googleapis.com").replace(/\/+$/, "");
  const url = `${root}/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey.trim())}`;

  const payload: Record<string, unknown> = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: "user", parts }],
    generationConfig: jsonMode ? { responseMimeType: "application/json" } : {},
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 120000);
  try {
    const resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const text = await resp.text();
    if (!resp.ok) {
      throw new Error(`Gemini API 失败 (${resp.status})：${text.slice(0, 220)}`);
    }
    const parsed = JSON.parse(text);
    const outParts = parsed?.candidates?.[0]?.content?.parts || [];
    return outParts.map((p: { text?: string }) => p.text || "").join("");
  } finally {
    clearTimeout(timer);
  }
}

export async function testLlmConnection(): Promise<string> {
  const s = loadSettings();
  if (s.llmProvider === "gemini") {
    const reply = await callGeminiDirect(
      s.llmBaseUrl,
      s.llmApiKey,
      s.llmModel,
      "你是连接测试助手。",
      [{ text: "请只回复：OK" }]
    );
    return `Gemini (${s.llmModel}) 连通成功：${reply.trim().slice(0, 30)}`;
  }
  const reply = await callOpenAiCompat(
    s.llmBaseUrl,
    s.llmApiKey,
    s.llmModel,
    "你是连接测试助手。",
    "请只回复：OK"
  );
  return `${s.llmModel} 连通成功：${reply.trim().slice(0, 30)}`;
}

export async function interpretChartOrCastDirect(params: {
  skillId: string;
  skillName?: string;
  question: string;
  contextJson: Record<string, unknown>;
  tone: ToneMode;
  transitDate?: string;
  transitScope?: "natal_only" | "single_day" | "next_7_days";
}): Promise<string> {
  const s = loadSettings();
  const built = await buildUnifiedPrompt({
    skillId: params.skillId,
    skillName: params.skillName || params.skillId,
    question: params.question,
    contextJson: params.contextJson,
    tone: params.tone,
    ruleMode: "matched",
    transitDate: params.transitDate,
    transitScope: params.transitScope,
  });

  if (s.llmProvider === "gemini") {
    return callGeminiDirect(s.llmBaseUrl, s.llmApiKey, s.llmModel, built.systemPrompt, [{ text: built.userPrompt }]);
  }
  return callOpenAiCompat(s.llmBaseUrl, s.llmApiKey, s.llmModel, built.systemPrompt, built.userPrompt);
}

export async function sendFollowupDirect(params: {
  skillId: string;
  contextJson: Record<string, unknown>;
  history: ChatMessage[];
  message: string;
  tone: ToneMode;
}): Promise<string> {
  const s = loadSettings();
  const baseSysPrompt = await loadSkillSystemPrompt(params.skillId, params.tone);
  const sysPrompt =
    s.language === "zh-TW"
      ? `${baseSysPrompt}\n\n【輸出語言要求】請全程使用規範繁體中文（繁體中文）撰寫回覆。`
      : baseSysPrompt;
  const histText = params.history
    .slice(-10)
    .map((m) => `${m.role === "user" ? "用户" : "命理师"}：${m.content}`)
    .join("\n");

  const userPrompt = [
    `当前追问模块：${params.skillId}`,
    "【已锁定的原始确定性盘面/卦象数据（严禁重排、严禁改卦）】",
    "```json",
    JSON.stringify(params.contextJson).slice(0, 12000),
    "```",
    histText ? `\n【历史对话】\n${histText}\n` : "",
    `【本轮用户追问】\n${params.message}`,
  ].join("\n");

  if (s.llmProvider === "gemini") {
    return callGeminiDirect(s.llmBaseUrl, s.llmApiKey, s.llmModel, sysPrompt, [{ text: userPrompt }]);
  }
  return callOpenAiCompat(s.llmBaseUrl, s.llmApiKey, s.llmModel, sysPrompt, userPrompt);
}

export interface KanxiangApiResult {
  image_valid: boolean;
  retake_advice: string;
  annotations: KanxiangFeature[];
  report_markdown: string;
}

export async function analyzeKanxiangDirect(params: {
  type: string;
  focus: string;
  imagesBase64: string[];
  tone: ToneMode;
}): Promise<KanxiangApiResult> {
  const s = loadSettings();
  const refKey =
    params.type === "face"
      ? "kanxiang-face"
      : params.type === "guxiang"
      ? "kanxiang-guxiang"
      : params.type === "tixiang"
      ? "kanxiang-tixiang"
      : "kanxiang-palm";

  const baseSysPrompt = await loadSkillSystemPrompt("tenpai-kanxiang", params.tone, refKey);
  const sysPrompt =
    s.language === "zh-TW"
      ? `${baseSysPrompt}\n\n【輸出語言要求】JSON 中的 label、detail、retake_advice、report_markdown 全部使用規範繁體中文撰寫。`
      : baseSysPrompt;
  const instruction = [
    `分析类型：${params.type}`,
    `图片数量：${params.imagesBase64.length}`,
    `用户关注重点：${params.focus || "综合观察"}`,
    "请严格只返回一个 JSON 对象，包含字段：",
    '{"image_valid": true/false, "retake_advice": "不达标时的重拍建议", "annotations": [{"label": "4-8字中文短标签", "anchor_xy": [x(0-1000), y(0-1000)], "image_index": 0, "detail": "客观形态观察与相术寓意"}], "report_markdown": "先分部位后总评的中文 Markdown 报告（文末注明仅供参考不做医疗诊断）"}',
  ].join("\n");

  // Use dedicated Vision config if provided; otherwise fall back to main LLM if it supports vision
  const useVisionCustom = Boolean(s.visionApiKey.trim() && s.visionBaseUrl.trim() && s.visionModel.trim());
  let rawJson = "";

  if (useVisionCustom) {
    const blocks: Array<Record<string, unknown>> = [{ type: "text", text: instruction }];
    params.imagesBase64.forEach((b64) => {
      blocks.push({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${b64}` } });
    });
    rawJson = await callOpenAiCompat(s.visionBaseUrl, s.visionApiKey, s.visionModel, sysPrompt, blocks, true);
  } else if (s.llmProvider === "gemini") {
    const parts: Array<Record<string, unknown>> = [{ text: instruction }];
    params.imagesBase64.forEach((b64) => {
      parts.push({ inlineData: { mimeType: "image/jpeg", data: b64 } });
    });
    rawJson = await callGeminiDirect(s.llmBaseUrl, s.llmApiKey, s.llmModel, sysPrompt, parts, true);
  } else {
    if (s.llmBaseUrl.includes("deepseek")) {
      throw new Error(
        "DeepSeek 官方接口暂不支持识图。请在右上角 ⚙️ 设置的「视觉看相模型（选填）」中填入通义千问（qwen-vl-max）、智谱（glm-4v-plus）或 Gemini API Key。"
      );
    }
    const blocks: Array<Record<string, unknown>> = [{ type: "text", text: instruction }];
    params.imagesBase64.forEach((b64) => {
      blocks.push({ type: "image_url", image_url: { url: `data:image/jpeg;base64,${b64}` } });
    });
    rawJson = await callOpenAiCompat(s.llmBaseUrl, s.llmApiKey, s.llmModel, sysPrompt, blocks, true);
  }

  const parsed = JSON.parse(extractJsonBlock(rawJson));
  return {
    image_valid: Boolean(parsed.image_valid ?? true),
    retake_advice: String(parsed.retake_advice || ""),
    annotations: Array.isArray(parsed.annotations) ? parsed.annotations : [],
    report_markdown: String(parsed.report_markdown || ""),
  };
}

export async function analyzeVedicImageDirect(params: {
  imageBase64: string;
  question: string;
  tone: ToneMode;
}): Promise<string> {
  const s = loadSettings();
  const baseSysPrompt = await loadSkillSystemPrompt("vedic-reader", params.tone);
  const sysPrompt =
    s.language === "zh-TW"
      ? `${baseSysPrompt}\n\n【輸出語言要求】請全程使用規範繁體中文（繁體中文）撰寫完整解讀。`
      : baseSysPrompt;
  const text = `用户需求：${params.question}\n请提取该吠陀星盘截图中的上升、行星落座、星宿、D1/D9 与大运信息并给出结构化中文解读。`;

  if (s.visionApiKey.trim() && s.visionBaseUrl.trim() && s.visionModel.trim()) {
    return callOpenAiCompat(s.visionBaseUrl, s.visionApiKey, s.visionModel, sysPrompt, [
      { type: "text", text },
      { type: "image_url", image_url: { url: `data:image/jpeg;base64,${params.imageBase64}` } },
    ]);
  }
  if (s.llmProvider === "gemini") {
    return callGeminiDirect(s.llmBaseUrl, s.llmApiKey, s.llmModel, sysPrompt, [
      { text },
      { inlineData: { mimeType: "image/jpeg", data: params.imageBase64 } },
    ]);
  }
  if (s.llmBaseUrl.includes("deepseek")) {
    throw new Error("吠陀星盘识图需要视觉模型，请在设置中填写视觉模型 Key（如通义千问 qwen-vl-max / 智谱 glm-4v-plus / Gemini）。");
  }
  return callOpenAiCompat(s.llmBaseUrl, s.llmApiKey, s.llmModel, sysPrompt, [
    { type: "text", text },
    { type: "image_url", image_url: { url: `data:image/jpeg;base64,${params.imageBase64}` } },
  ]);
}
