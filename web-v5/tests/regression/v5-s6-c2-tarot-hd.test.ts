import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  FULL_TAROT_DECK,
  SPREAD_CONFIG,
  computeTarotSpreadLayout,
  drawTarotOffline,
  renderTarotSpreadCanvas,
  resolveTarotCardImageUrl,
  type DrawnTarotCard,
} from "../../src/engines/tarotEngine.ts";
import { loadHistory, saveHistoryItem } from "../../src/storage.ts";
import { installOfflineTestEnv } from "../helpers/offlineEnv.ts";

const ROOT = process.cwd();
const TAROT_PUBLIC_DIR = path.join(ROOT, "public", "tarot");
const BACKEND_DECK_DIR = path.resolve(ROOT, "..", "backend", "skills", "tarot", "assets", "deck-v0.1");

function parseWebpDimensions(buf: Buffer): { width: number; height: number; chunk: string } | null {
  if (buf.length < 30) return null;
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WEBP") {
    return null;
  }
  const chunk = buf.toString("ascii", 12, 16);
  if (chunk === "VP8X") {
    return {
      width: 1 + buf.readUIntLE(24, 3),
      height: 1 + buf.readUIntLE(27, 3),
      chunk,
    };
  }
  if (chunk === "VP8 ") {
    return {
      width: buf.readUInt16LE(26) & 0x3fff,
      height: buf.readUInt16LE(28) & 0x3fff,
      chunk,
    };
  }
  if (chunk === "VP8L") {
    const b0 = buf[21];
    const b1 = buf[22];
    const b2 = buf[23];
    const b3 = buf[24];
    return {
      width: 1 + (((b1 & 0x3f) << 8) | b0),
      height: 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)),
      chunk,
    };
  }
  return null;
}

test("V5-S6-C2-HD-REG-01: All 78 tarot WebP assets match FULL_TAROT_DECK & backend 768x1152 originals with exact 2:3 ratio and balanced mobile bundle size", () => {
  assert.equal(FULL_TAROT_DECK.length, 78, "FULL_TAROT_DECK must contain exactly 78 cards");
  assert.equal(fs.existsSync(TAROT_PUBLIC_DIR), true, "public/tarot directory must exist");

  const webpFiles = fs
    .readdirSync(TAROT_PUBLIC_DIR)
    .filter((f) => f.endsWith(".webp"))
    .sort();
  assert.equal(webpFiles.length, 78, "public/tarot must contain exactly 78 .webp files");

  const expectedFiles = FULL_TAROT_DECK.map((c) => `${c.id}.webp`).sort();
  assert.deepEqual(webpFiles, expectedFiles, "78 WebP filenames must match FULL_TAROT_DECK IDs 1-to-1");

  let totalWebpBytes = 0;
  for (const card of FULL_TAROT_DECK) {
    assert.equal(card.image_url, `./tarot/${card.id}.webp`, `Unexpected image_url for ${card.id}`);
    const fullPath = path.join(TAROT_PUBLIC_DIR, `${card.id}.webp`);
    assert.equal(fs.existsSync(fullPath), true, `Missing HD asset ${card.id}.webp`);
    const buf = fs.readFileSync(fullPath);
    totalWebpBytes += buf.length;
    const dims = parseWebpDimensions(buf);
    assert.ok(dims, `Invalid WebP header for ${card.id}.webp`);
    assert.equal(dims.width, 768, `${card.id}.webp width must be 768 (got ${dims.width})`);
    assert.equal(dims.height, 1152, `${card.id}.webp height must be 1152 (got ${dims.height})`);
    assert.equal(dims.width * 3, dims.height * 2, `${card.id}.webp must be exact 2:3 aspect ratio`);
  }

  // Verify against read-only backend deck-v0.1 manifest when present in repo
  const manifestPath = path.join(BACKEND_DECK_DIR, "manifest.json");
  if (fs.existsSync(manifestPath)) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf-8")) as {
      cards: Array<{ path: string; width: number; height: number; sha256: string }>;
    };
    assert.equal(manifest.cards.length, 78);
    let totalJpgBytes = 0;
    for (const item of manifest.cards) {
      const jpgPath = path.join(BACKEND_DECK_DIR, item.path);
      const jpgBuf = fs.readFileSync(jpgPath);
      totalJpgBytes += jpgBuf.length;
      const sha = crypto.createHash("sha256").update(jpgBuf).digest("hex");
      assert.equal(sha, item.sha256, `Read-only source JPG SHA-256 mismatch for ${item.path}`);
      const mappedWebp = item.path.replace(/\.jpg$/i, ".webp");
      assert.equal(
        webpFiles.includes(mappedWebp),
        true,
        `Missing V5 WebP mapping for backend card ${item.path}`
      );
    }
    assert.ok(
      totalWebpBytes < totalJpgBytes,
      `HD WebP total (${totalWebpBytes}B) should stay smaller than raw JPGs (${totalJpgBytes}B)`
    );
  }

  // Verify legacy report compatibility resolver
  assert.equal(resolveTarotCardImageUrl({ id: "major-00", image_url: "./tarot/major-00.webp" }), "./tarot/major-00.webp");
  assert.equal(resolveTarotCardImageUrl({ id: "major-18" }), "./tarot/major-18.webp");
  assert.equal(resolveTarotCardImageUrl({ name_zh: "愚者" }), "./tarot/major-00.webp");
  assert.equal(resolveTarotCardImageUrl({ name_zh: "女皇" }), "./tarot/major-03.webp");
  assert.equal(resolveTarotCardImageUrl({ card: "权杖Ace" }), "./tarot/wands-01.webp");
  assert.equal(resolveTarotCardImageUrl({ name: "星币皇后" }), "./tarot/pentacles-13.webp");
  assert.equal(resolveTarotCardImageUrl({ id: "nonexistent-99", name_zh: "" }), "");
  assert.equal(resolveTarotCardImageUrl({}), "");
});

test("V5-S6-C2-HD-REG-02: tarotEngine composite layout enforces exact 2:3 card aspect ratio, higher physical resolution, mobile RAM ceiling, and orientation fidelity", async () => {
  const spreadKeys = Object.keys(SPREAD_CONFIG);
  assert.deepEqual(spreadKeys, ["single", "three", "diamond", "moon", "horseshoe", "celtic"]);

  for (const key of spreadKeys) {
    const count = SPREAD_CONFIG[key].positions.length;
    const layout = computeTarotSpreadLayout(count);

    // Exact 2:3 aspect ratio (zero stretching!)
    assert.equal(
      layout.cardW * 3,
      layout.cardH * 2,
      `Spread ${key} (${count} cards) cardW:cardH (${layout.cardW}x${layout.cardH}) must be exact 2:3`
    );
    // Significant physical resolution upgrade over legacy 210x360 / 170x292
    assert.ok(layout.cardW >= 360, `Spread ${key} cardW must be >= 360 (got ${layout.cardW})`);
    assert.ok(layout.cardH >= 540, `Spread ${key} cardH must be >= 540 (got ${layout.cardH})`);
    // Mobile WebView texture/memory safety (<= 2560px max edge, <= 3.5 MP / ~14 MB RGBA)
    assert.ok(layout.canvasW <= 2560, `Spread ${key} canvasW (${layout.canvasW}) exceeds mobile limit`);
    assert.ok(layout.canvasH <= 2560, `Spread ${key} canvasH (${layout.canvasH}) exceeds mobile limit`);
    assert.ok(
      layout.canvasW * layout.canvasH <= 3_500_000,
      `Spread ${key} pixel area (${layout.canvasW * layout.canvasH}) exceeds mobile memory budget`
    );
  }

  // Specifically verify 3-card spread upgraded from legacy 750x506 to 1640x960
  const threeLayout = computeTarotSpreadLayout(3);
  assert.equal(threeLayout.canvasW, 1640);
  assert.equal(threeLayout.canvasH, 960);
  assert.equal(threeLayout.cardW, 480);
  assert.equal(threeLayout.cardH, 720);

  // Verify renderTarotSpreadCanvas applies real layout, high smoothing, aspect-safe drawImage, and 180deg rotation for reversed cards
  const origDocument = (globalThis as any).document;
  const origImage = (globalThis as any).Image;
  const drawCalls: Array<{ dx: number; dy: number; dw: number; dh: number }> = [];
  const rotateCalls: number[] = [];
  let createdCanvasW = 0;
  let createdCanvasH = 0;
  let smoothingQuality = "";

  try {
    (globalThis as any).Image = class FakeHdImage {
      naturalWidth = 768;
      naturalHeight = 1152;
      width = 768;
      height = 1152;
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_v: string) {
        queueMicrotask(() => this.onload?.());
      }
    };

    const fakeCtx: Record<string, any> = {
      imageSmoothingEnabled: false,
      set imageSmoothingQuality(v: string) {
        smoothingQuality = v;
      },
      get imageSmoothingQuality() {
        return smoothingQuality;
      },
      fillStyle: "",
      strokeStyle: "",
      lineWidth: 0,
      textAlign: "",
      textBaseline: "",
      font: "",
      fillRect: () => {},
      strokeRect: () => {},
      fillText: () => {},
      save: () => {},
      restore: () => {},
      translate: () => {},
      rotate: (rad: number) => rotateCalls.push(rad),
      drawImage: (_img: unknown, dx: number, dy: number, dw: number, dh: number) => {
        drawCalls.push({ dx, dy, dw, dh });
      },
    };

    (globalThis as any).document = {
      createElement: () => {
        const c = {
          _w: 0,
          _h: 0,
          set width(v: number) {
            this._w = v;
            createdCanvasW = v;
          },
          get width() {
            return this._w;
          },
          set height(v: number) {
            this._h = v;
            createdCanvasH = v;
          },
          get height() {
            return this._h;
          },
          getContext: () => fakeCtx,
          toDataURL: () => "data:image/jpeg;base64,HD_CANVAS_OK",
        };
        return c;
      },
    };

    const sampleCards: DrawnTarotCard[] = [
      { ...FULL_TAROT_DECK[0], position: "过去 / 根源", orientation: "正位", rotation_degrees: 0 },
      { ...FULL_TAROT_DECK[18], position: "现在 / 现状", orientation: "逆位", rotation_degrees: 180 },
      { ...FULL_TAROT_DECK[21], position: "未来 / 趋势", orientation: "正位", rotation_degrees: 0 },
    ];

    const b64 = await renderTarotSpreadCanvas("三牌阵", "deadbeef12345678", sampleCards, "莱德·韦特（1909 公版）");
    assert.equal(b64, "HD_CANVAS_OK");
    assert.equal(createdCanvasW, 1640);
    assert.equal(createdCanvasH, 960);
    assert.equal(smoothingQuality, "high");
    assert.equal(drawCalls.length, 3);
    for (const call of drawCalls) {
      assert.equal(call.dw, 480);
      assert.equal(call.dh, 720);
      assert.equal(call.dw * 3, call.dh * 2);
    }
    assert.deepEqual(rotateCalls, [Math.PI], "Exactly one reversed card must rotate by Math.PI");
  } finally {
    (globalThis as any).document = origDocument;
    (globalThis as any).Image = origImage;
  }
});

test("V5-S6-C2-HD-REG-03: Drawing algorithm stays deterministic & unchanged, localStorage stays quota-safe, and prod offline manifest covers all 78 HD cards", async () => {
  const env = installOfflineTestEnv(path.join(ROOT, "public"));
  try {
    const draw1 = await drawTarotOffline("three", "莱德·韦特（1909 公版）", {
      seed: 20260401,
      timestamp: "2026-04-01T12:00:00",
      castTimezone: "Asia/Shanghai",
    });
    const draw2 = await drawTarotOffline("three", "莱德·韦特（1909 公版）", {
      seed: 20260401,
      timestamp: "2026-04-01T12:00:00",
      castTimezone: "Asia/Shanghai",
    });
    assert.deepEqual(draw1.cards, draw2.cards, "Seeded tarot draw must remain 100% deterministic");
    assert.equal(draw1.seed, draw2.seed);
    assert.equal(draw1.cards.length, 3);

    // localStorage strips imagesBase64 while retaining card metadata for HD single-card rendering on reopen
    const res = saveHistoryItem({
      id: "rep_tarot_hd_quota",
      createdAt: "2026-04-01T12:00:00.000Z",
      skillId: "tarot",
      skillName: "塔罗 · 三牌阵",
      tone: "balanced",
      question: "近期项目推进趋势如何？",
      contextJson: { spread: draw1.spread_name, seed: draw1.seed, cards: draw1.cards },
      readingMarkdown: "## 离线塔罗抽牌",
      aiInterpreted: false,
      imagesBase64: ["A".repeat(200_000)],
      history: [],
    });
    assert.equal(res.ok, true);
    const saved = loadHistory().find((x) => x.id === "rep_tarot_hd_quota");
    assert.ok(saved);
    assert.deepEqual(saved.imagesBase64, [], "Large base64 composite must not bloat localStorage");
    assert.equal((saved.contextJson as any).cards.length, 3);

    // Verify vite.config.ts includes tarot image precaching
    const viteCfg = fs.readFileSync(path.join(ROOT, "vite.config.ts"), "utf-8");
    assert.equal(viteCfg.includes('path.join(outDir, "tarot")'), true);
    assert.equal(viteCfg.includes("...tarotImageFiles"), true);

    // When dist/ is built, verify dist/offline-manifest.json and dist/sw.js include all 78 ./tarot/*.webp
    const distManifestPath = path.join(ROOT, "dist", "offline-manifest.json");
    if (fs.existsSync(distManifestPath)) {
      const manifest = JSON.parse(fs.readFileSync(distManifestPath, "utf-8")) as { coreUrls: string[] };
      const tarotUrls = manifest.coreUrls.filter((u) => u.startsWith("./tarot/") && u.endsWith(".webp"));
      assert.equal(tarotUrls.length, 78, `dist/offline-manifest.json must precache all 78 tarot WebPs (got ${tarotUrls.length})`);
    }
  } finally {
    env.reset();
  }
});
