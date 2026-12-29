import type { DstPreference } from "../types";
import { createSeededRng, resolveCastMoment } from "../utils/seededRandom";

export interface TarotCard {
  id: string;
  name_zh: string;
  name_en: string;
  is_major: boolean;
  image_url: string;
}

export interface DrawnTarotCard extends TarotCard {
  position: string;
  orientation: "正位" | "逆位";
  rotation_degrees: 0 | 180;
}

const MAJOR: Array<[string, string, string]> = [
  ["major-00", "愚者", "The Fool"], ["major-01", "魔术师", "The Magician"], ["major-02", "女祭司", "The High Priestess"],
  ["major-03", "皇后", "The Empress"], ["major-04", "皇帝", "The Emperor"], ["major-05", "教皇", "The Hierophant"],
  ["major-06", "恋人", "The Lovers"], ["major-07", "战车", "The Chariot"], ["major-08", "力量", "Strength"],
  ["major-09", "隐士", "The Hermit"], ["major-10", "命运之轮", "Wheel of Fortune"], ["major-11", "正义", "Justice"],
  ["major-12", "倒吊人", "The Hanged Man"], ["major-13", "死神", "Death"], ["major-14", "节制", "Temperance"],
  ["major-15", "恶魔", "The Devil"], ["major-16", "高塔", "The Tower"], ["major-17", "星星", "The Star"],
  ["major-18", "月亮", "The Moon"], ["major-19", "太阳", "The Sun"], ["major-20", "审判", "Judgement"],
  ["major-21", "世界", "The World"],
];

const SUITS: Array<[string, string, string]> = [
  ["wands", "权杖", "Wands"],
  ["cups", "圣杯", "Cups"],
  ["swords", "宝剑", "Swords"],
  ["pentacles", "星币", "Pentacles"],
];

const RANKS: Array<[string, string, string]> = [
  ["01", "王牌", "Ace"], ["02", "二", "Two"], ["03", "三", "Three"], ["04", "四", "Four"],
  ["05", "五", "Five"], ["06", "六", "Six"], ["07", "七", "Seven"], ["08", "八", "Eight"],
  ["09", "九", "Nine"], ["10", "十", "Ten"], ["11", "侍从", "Page"], ["12", "骑士", "Knight"],
  ["13", "王后", "Queen"], ["14", "国王", "King"],
];

export const FULL_TAROT_DECK: TarotCard[] = [
  ...MAJOR.map(([id, zh, en]) => ({
    id,
    name_zh: zh,
    name_en: en,
    is_major: true,
    image_url: `./tarot/${id}.webp`,
  })),
  ...SUITS.flatMap(([sKey, sZh, sEn]) =>
    RANKS.map(([rNum, rZh, rEn]) => ({
      id: `${sKey}-${rNum}`,
      name_zh: `${sZh}${rZh}`,
      name_en: `${rEn} of ${sEn}`,
      is_major: false,
      image_url: `./tarot/${sKey}-${rNum}.webp`,
    }))
  ),
];

export const SPREAD_CONFIG: Record<string, { name: string; positions: string[] }> = {
  single: { name: "单牌指引", positions: ["核心指引"] },
  three: { name: "三牌阵", positions: ["过去 / 根源", "现在 / 现状", "未来 / 趋势"] },
  diamond: { name: "五牌钻石阵", positions: ["现状核心", "外部阻碍", "潜意识动因", "行动建议", "阶段结果"] },
  moon: { name: "六牌月亮阵", positions: ["显性问题", "隐性情绪", "内在恐惧", "隐藏资源", "转化方向", "明朗结果"] },
  horseshoe: { name: "七牌马蹄阵", positions: ["过去", "现在", "隐忧", "障碍", "环境影响", "建议", "结果"] },
  celtic: { name: "十牌凯尔特十字", positions: ["现状", "挑战", "根基", "过去", "目标", "近期未来", "自我态度", "外部环境", "希望与恐惧", "最终结果"] },
};

function secureRandomInt(maxExclusive: number): number {
  if (maxExclusive <= 1) return 0;
  const limit = Math.floor(0x100000000 / maxExclusive) * maxExclusive;
  const arr = new Uint32Array(1);
  let v = 0;
  do {
    crypto.getRandomValues(arr);
    v = arr[0];
  } while (v >= limit);
  return v % maxExclusive;
}

function secureShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = secureRandomInt(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Keep a rolling memory of recently drawn card IDs in this session so repeated draws
// explore all 78 cards instead of feeling repetitive back-to-back.
const _recentDrawnCardIds: string[] = [];

function drawFreshShuffledCards(count: number): TarotCard[] {
  const recentSet = new Set(_recentDrawnCardIds);
  const freshPool = FULL_TAROT_DECK.filter((c) => !recentSet.has(c.id));
  const usedPool = FULL_TAROT_DECK.filter((c) => recentSet.has(c.id));

  const combined = [...secureShuffle(freshPool), ...secureShuffle(usedPool)];
  const picked = combined.slice(0, count);

  for (const c of picked) {
    _recentDrawnCardIds.push(c.id);
  }
  while (_recentDrawnCardIds.length > 24) {
    _recentDrawnCardIds.shift();
  }
  return picked;
}

async function sha256Hex(text: string): Promise<string> {
  const buf = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export interface SelfDrawSession {
  spread: string;
  commitment: string;
  count: number;
  positions: string[];
  shuffledDeck: Array<{ card: TarotCard; reversed: boolean }>;
}

const _localSelfSessions = new Map<string, SelfDrawSession>();

export async function prepareSelfDrawOffline(spread: string): Promise<SelfDrawSession> {
  const cfg = SPREAD_CONFIG[spread] || SPREAD_CONFIG.three;
  const revBytes = new Uint8Array(FULL_TAROT_DECK.length);
  crypto.getRandomValues(revBytes);
  const shuffledDeck = secureShuffle(FULL_TAROT_DECK).map((card, i) => ({
    card,
    reversed: (revBytes[i] & 1) === 1,
  }));
  const salt = Array.from(crypto.getRandomValues(new Uint8Array(8)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const payloadStr = `${salt}|${shuffledDeck.map((d) => `${d.card.id}:${d.reversed ? "R" : "U"}`).join(",")}`;
  const commitment = await sha256Hex(payloadStr);

  const session: SelfDrawSession = {
    spread,
    commitment,
    count: cfg.positions.length,
    positions: cfg.positions,
    shuffledDeck,
  };
  _localSelfSessions.set(commitment, session);
  return session;
}

export async function revealSelfDrawOffline(commitment: string, picks: number[], deckName?: string) {
  const sess = _localSelfSessions.get(commitment);
  if (!sess) throw new Error("洗牌会话已失效，请重新洗牌");
  const cfg = SPREAD_CONFIG[sess.spread] || SPREAD_CONFIG.three;
  const cards: DrawnTarotCard[] = picks.map((slot, idx) => {
    const item = sess.shuffledDeck[(slot - 1) % sess.shuffledDeck.length];
    return {
      ...item.card,
      position: cfg.positions[idx] || `第${idx + 1}位`,
      orientation: item.reversed ? "逆位" : "正位",
      rotation_degrees: item.reversed ? 180 : 0,
    };
  });
  const imageBase64 = await renderTarotSpreadCanvas(cfg.name, commitment.slice(0, 16), cards, deckName);
  _localSelfSessions.delete(commitment);
  return { spread: sess.spread, spread_name: cfg.name, seed: commitment.slice(0, 16), cards, imageBase64 };
}

export async function drawTarotOffline(
  spread: string,
  deckName?: string,
  options?: { seed?: number; timestamp?: string; castTimezone?: string; dstPreference?: DstPreference }
) {
  const cfg = SPREAD_CONFIG[spread] || SPREAD_CONFIG.three;
  const cm = resolveCastMoment({
    timestamp: options?.timestamp,
    castTimezone: options?.castTimezone,
    dstPreference: options?.dstPreference,
  });
  const rng = typeof options?.seed === "number" ? createSeededRng(options.seed) : null;
  const pickedCards = rng
    ? rng.shuffle(FULL_TAROT_DECK).slice(0, cfg.positions.length)
    : drawFreshShuffledCards(cfg.positions.length);
  const revBytes = rng ? rng.nextBytes(cfg.positions.length) : new Uint8Array(cfg.positions.length);
  if (!rng) crypto.getRandomValues(revBytes);
  const seedBytes = rng ? rng.nextBytes(8) : crypto.getRandomValues(new Uint8Array(8));
  const seed = Array.from(seedBytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const cards: DrawnTarotCard[] = cfg.positions.map((pos, i) => {
    const isRev = (revBytes[i] & 1) === 1;
    return {
      ...pickedCards[i],
      position: pos,
      orientation: isRev ? "逆位" : "正位",
      rotation_degrees: isRev ? 180 : 0,
    };
  });

  const imageBase64 = await renderTarotSpreadCanvas(cfg.name, seed, cards, deckName);
  return {
    spread,
    spread_name: cfg.name,
    seed,
    time_factor: cm.utcIso,
    cast_time: cm.timeStr,
    cast_timezone: cm.castTimezone,
    cast_utc_iso: cm.utcIso,
    cards,
    imageBase64,
  };
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    // Do NOT set crossOrigin on local relative assets — Capacitor WebView can fail CORS on local files.
    if (/^https?:\/\//i.test(src)) {
      img.crossOrigin = "anonymous";
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function renderTarotSpreadCanvas(
  spreadName: string,
  seed: string,
  cards: DrawnTarotCard[],
  deckName?: string
): Promise<string> {
  const count = cards.length;
  const cols = Math.min(count, count <= 6 ? 3 : 5);
  const rows = Math.ceil(count / cols);
  const cardW = count <= 5 ? 210 : 170;
  const cardH = count <= 5 ? 360 : 292;
  const gapX = 24;
  const gapY = 72;
  const padX = 36;
  const headerH = 78;
  const footerPad = 68;

  const canvasW = padX * 2 + cols * cardW + Math.max(0, cols - 1) * gapX;
  const canvasH = headerH + rows * cardH + Math.max(0, rows - 1) * gapY + footerPad;

  const canvas = document.createElement("canvas");
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#0e111b";
  ctx.fillRect(0, 0, canvasW, canvasH);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#e8cc8c";
  ctx.font = "bold 24px sans-serif";
  ctx.fillText(`塔罗牌阵 · ${spreadName}`, canvasW / 2, 30);
  ctx.fillStyle = "#929ab4";
  ctx.font = "14px monospace";
  ctx.fillText(`${deckName ? `${deckName} · ` : ""}随机码 ${seed}`, canvasW / 2, 56);

  const loadedImages = await Promise.all(cards.map((c) => loadImage(c.image_url)));

  cards.forEach((card, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const itemsInRow = r < rows - 1 || count % cols === 0 ? cols : count % cols;
    const rowW = itemsInRow * cardW + Math.max(0, itemsInRow - 1) * gapX;
    const rowStartX = (canvasW - rowW) / 2;
    const x = rowStartX + c * (cardW + gapX);
    const y = headerH + r * (cardH + gapY);

    // Gold border
    ctx.strokeStyle = "#c4a662";
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 1, y - 1, cardW + 2, cardH + 2);

    const img = loadedImages[idx];
    ctx.save();
    if (img) {
      if (card.rotation_degrees === 180) {
        ctx.translate(x + cardW / 2, y + cardH / 2);
        ctx.rotate(Math.PI);
        ctx.drawImage(img, -cardW / 2, -cardH / 2, cardW, cardH);
      } else {
        ctx.drawImage(img, x, y, cardW, cardH);
      }
    } else {
      ctx.fillStyle = "#1a2033";
      ctx.fillRect(x, y, cardW, cardH);
      ctx.fillStyle = "#e8cc8c";
      ctx.font = "bold 20px sans-serif";
      ctx.fillText(card.name_zh, x + cardW / 2, y + cardH / 2 - 12);
      ctx.fillStyle = "#929ab4";
      ctx.font = "14px sans-serif";
      ctx.fillText(`（${card.orientation}）`, x + cardW / 2, y + cardH / 2 + 18);
    }
    ctx.restore();

    const cx = x + cardW / 2;
    ctx.fillStyle = "#e8cc8c";
    ctx.font = "bold 15px sans-serif";
    ctx.fillText(`${idx + 1}. ${card.position}`, cx, y + cardH + 22);
    ctx.fillStyle = "#dfe3ef";
    ctx.font = "14px sans-serif";
    ctx.fillText(`${card.name_zh}（${card.orientation}）`, cx, y + cardH + 44);
  });

  try {
    const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
    return dataUrl.split(",")[1] || "";
  } catch {
    return "";
  }
}
