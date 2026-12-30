import assert from "node:assert/strict";
import test from "node:test";
import { calculateVedicChartOffline } from "../../src/engines/vedicEngine.ts";
import { castVedicPrashnaOffline } from "../../src/engines/vedic/prashnaEngine.ts";
import { extractGuidedPilotOverview } from "../../src/services/guideExplainerPilot.ts";

const NATAL_A = calculateVedicChartOffline({
  solar_date: "1990-05-12",
  time_str: "12:30",
  latitude: 31.2304,
  longitude: 121.4737,
  timezone: "Asia/Shanghai",
}).chart;

const NATAL_B = calculateVedicChartOffline({
  solar_date: "1986-11-22",
  time_str: "06:15",
  latitude: 39.9042,
  longitude: 116.4074,
  timezone: "Asia/Shanghai",
}).chart;

const KP42_CTX = castVedicPrashnaOffline({
  mode: "kp249",
  kp_number: 42,
  question: "下周面试进展",
  city: "上海",
  latitude: 31.2304,
  longitude: 121.4737,
  timestamp: "2026-12-28T10:30:00",
  cast_timezone: "Asia/Shanghai",
}).contextJson;

const CLASSICAL_PRASHNA_CTX = castVedicPrashnaOffline({
  mode: "classical",
  question: "下周面试进展",
  city: "上海",
  latitude: 31.2304,
  longitude: 121.4737,
  timestamp: "2026-12-28T10:30:00",
  cast_timezone: "Asia/Shanghai",
}).contextJson;

test("V5-S6-C2-VEDIC-GUARD-01: Rejects natal, synastry, rectifier, and reader real charts from vedic-prashna and enforces mutual Vedic cross-purpose isolation", () => {
  const natalCtx: Record<string, unknown> = { chart_a: NATAL_A };
  const synastryCtx: Record<string, unknown> = { chart_a: NATAL_A, chart_b: NATAL_B };
  const rectifierCtx: Record<string, unknown> = {
    chart_a: NATAL_A,
    life_events: "2018年毕业、2022年晋升",
  };
  const readerCtx: Record<string, unknown> = {
    source: "uploaded_chart_image",
    chart_a: NATAL_A,
  };

  // 1. Natal / synastry / rectifier / reader MUST ALL be rejected by vedic-prashna
  for (const [name, ctx] of [
    ["natal", natalCtx],
    ["synastry", synastryCtx],
    ["rectifier", rectifierCtx],
    ["reader", readerCtx],
  ] as const) {
    const ov = extractGuidedPilotOverview("vedic-prashna", ctx, "事业");
    assert.ok(ov, `${name} -> vedic-prashna overview should exist`);
    assert.equal(
      ov.focuses.length,
      0,
      `${name} real chart MUST NOT produce vedic-prashna focuses (got: ${ov.focuses.map((f) => f.label).join(", ")})`
    );
    assert.ok(ov.emptyChartNotice?.includes("无据不编"));
  }

  // 2. Prashna (KP42 & Classical) MUST NOT leak into any non-prashna Vedic module
  for (const sid of [
    "vedic-calculator",
    "vedic-core",
    "vedic-career",
    "vedic-love",
    "vedic-synastry",
    "vedic-rectifier",
    "vedic-reader",
  ] as const) {
    assert.equal(
      extractGuidedPilotOverview(sid, KP42_CTX, "事业")?.focuses.length,
      0,
      `KP42 prashna leaked into ${sid}`
    );
    assert.equal(
      extractGuidedPilotOverview(sid, CLASSICAL_PRASHNA_CTX, "事业")?.focuses.length,
      0,
      `Classical prashna leaked into ${sid}`
    );
  }

  // 3. Synastry MUST NOT leak into single-person natal, rectifier, or reader
  for (const sid of [
    "vedic-calculator",
    "vedic-core",
    "vedic-career",
    "vedic-love",
    "vedic-rectifier",
    "vedic-reader",
  ] as const) {
    assert.equal(
      extractGuidedPilotOverview(sid, synastryCtx, "感情")?.focuses.length,
      0,
      `synastry leaked into ${sid}`
    );
  }

  // 4. Rectifier MUST NOT leak into natal, synastry, or reader
  for (const sid of [
    "vedic-calculator",
    "vedic-core",
    "vedic-career",
    "vedic-love",
    "vedic-synastry",
    "vedic-reader",
  ] as const) {
    assert.equal(
      extractGuidedPilotOverview(sid, rectifierCtx, "事业")?.focuses.length,
      0,
      `rectifier leaked into ${sid}`
    );
  }

  // 5. Reader MUST NOT leak into natal, synastry, or rectifier; bare natal MUST NOT leak into reader or synastry
  for (const sid of [
    "vedic-calculator",
    "vedic-core",
    "vedic-career",
    "vedic-love",
    "vedic-synastry",
    "vedic-rectifier",
  ] as const) {
    assert.equal(
      extractGuidedPilotOverview(sid, readerCtx, "事业")?.focuses.length,
      0,
      `reader leaked into ${sid}`
    );
  }
  assert.equal(extractGuidedPilotOverview("vedic-reader", natalCtx, "事业")?.focuses.length, 0);
  assert.equal(extractGuidedPilotOverview("vedic-synastry", natalCtx, "感情")?.focuses.length, 0);
});

test("V5-S6-C2-VEDIC-GUARD-02: Invalid, missing, or mismatched KP fields on real KP42 full context MUST NOT fall back to Classical Prashna or 未来7日", () => {
  const mutatedKpCases: Array<[string, Record<string, unknown>]> = [
    ["kp_number=0", { ...KP42_CTX, kp_number: 0 }],
    ["kp_number=250", { ...KP42_CTX, kp_number: 250 }],
    ["kp_number=-1", { ...KP42_CTX, kp_number: -1 }],
    ["kp_number=42.5", { ...KP42_CTX, kp_number: 42.5 }],
    ["kp_number=NaN", { ...KP42_CTX, kp_number: Number.NaN }],
    ["kp_number=null", { ...KP42_CTX, kp_number: null }],
    ["kp_number=undefined", { ...KP42_CTX, kp_number: undefined }],
    ["kp_number='42' (string)", { ...KP42_CTX, kp_number: "42" }],
    ["kp_number=43 (mismatch with #42 mapping)", { ...KP42_CTX, kp_number: 43 }],
    ["kp_mapping=null", { ...KP42_CTX, kp_mapping: null }],
    ["kp_mapping={}", { ...KP42_CTX, kp_mapping: {} }],
    [
      "kp_mapping.sub_lord tampered",
      {
        ...KP42_CTX,
        kp_mapping: { ...(KP42_CTX.kp_mapping as Record<string, unknown>), sub_lord: "Saturn (土星)" },
      },
    ],
    [
      "kp_mapping.sign_zh tampered",
      {
        ...KP42_CTX,
        kp_mapping: { ...(KP42_CTX.kp_mapping as Record<string, unknown>), sign_zh: "白羊座" },
      },
    ],
    [
      "KP42 + conflicting tajika_contact",
      { ...KP42_CTX, tajika_contact: "Ithasala（入相吉合 · 成事信号强）" },
    ],
    [
      "Classical + conflicting kp_number=42",
      { ...CLASSICAL_PRASHNA_CTX, kp_number: 42 },
    ],
    [
      "Classical + conflicting kp_number=0",
      { ...CLASSICAL_PRASHNA_CTX, kp_number: 0 },
    ],
  ];

  for (const [label, badCtx] of mutatedKpCases) {
    const ov = extractGuidedPilotOverview("vedic-prashna", badCtx, "下周面试进展");
    assert.ok(ov, `${label}: overview should exist`);
    assert.equal(
      ov.focuses.length,
      0,
      `${label}: MUST return 0 focuses without falling back to Classical or 未来7日 (got: ${ov.focuses.map((f) => f.label).join(", ")})`
    );
    assert.ok(ov.emptyChartNotice?.includes("无据不编"));
  }
});

test("V5-S6-C2-VEDIC-GUARD-03: Valid KP249 (1/42/249), valid Classical Prashna, and shared natal-chart capability all work cleanly", () => {
  // 1. Valid KP #42
  const ovKp42 = extractGuidedPilotOverview("vedic-prashna", KP42_CTX, "下周面试进展");
  assert.ok(ovKp42 && ovKp42.focuses.length >= 2);
  const kp42Json = JSON.stringify(ovKp42.focuses);
  assert.ok(kp42Json.includes("#42"));
  assert.ok(kp42Json.includes("双子"));
  assert.ok(kp42Json.includes("水星"));
  assert.ok(kp42Json.includes("即时上升"));
  assert.ok(kp42Json.includes("未来7日"));
  assert.equal(kp42Json.includes("Tajika"), false);
  assert.equal(kp42Json.includes("Prashna Lagna"), false);
  assert.equal(kp42Json.includes("大运许可"), false);

  // 2. Valid KP boundaries (#1 and #249)
  for (const num of [1, 249] as const) {
    const ctx = castVedicPrashnaOffline({
      mode: "kp249",
      kp_number: num,
      question: "近期合作进展",
      city: "上海",
      latitude: 31.2304,
      longitude: 121.4737,
      timestamp: "2026-12-28T10:30:00",
      cast_timezone: "Asia/Shanghai",
    }).contextJson;
    const ov = extractGuidedPilotOverview("vedic-prashna", ctx, "近期合作进展");
    assert.ok(ov && ov.focuses.length >= 2, `KP #${num} must succeed`);
    assert.ok(JSON.stringify(ov.focuses).includes(`#${num}`));
    assert.equal(JSON.stringify(ov.focuses).includes("Tajika"), false);
  }

  // 3. Valid Classical Prashna
  const ovCl = extractGuidedPilotOverview("vedic-prashna", CLASSICAL_PRASHNA_CTX, "下周面试进展");
  assert.ok(ovCl && ovCl.focuses.length >= 3);
  const clJson = JSON.stringify(ovCl.focuses);
  assert.ok(clJson.includes("Tajika"));
  assert.ok(clJson.includes("Prashna Lagna"));
  assert.ok(clJson.includes("未来7日"));
  assert.equal(clJson.includes("KP"), false);
  assert.equal(clJson.includes("大运许可"), false);

  // 4. Shared natal-chart capability across vedic-calculator / vedic-core / vedic-career / vedic-love
  const sharedNatal: Record<string, unknown> = { chart_a: NATAL_A };
  for (const sid of ["vedic-calculator", "vedic-core", "vedic-career", "vedic-love"] as const) {
    const ov = extractGuidedPilotOverview(sid, sharedNatal, "事业与感情发展");
    assert.ok(ov && ov.focuses.length >= 3, `${sid} must preserve shared natal chart capability`);
    assert.ok(ov.focuses.some((f) => f.category === "恒星上升"));
  }
});
