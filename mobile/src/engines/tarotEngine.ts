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

function secureShuffle<T>(items: T[]): T[] {
  const arr = [...items];
  const rand = new Uint32Array(arr.length);
  crypto.getRandomValues(rand);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = rand[i] % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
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

export async function revealSelfDrawOffline(commitment: string, picks: number[]) {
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
  const imageBase64 = await renderTarotSpreadCanvas(cfg.name, commitment.slice(0, 16), cards);
  _localSelfSessions.delete(commitment);
  return { spread: sess.spread, spread_name: cfg.name, seed: commitment.slice(0, 16), cards, imageBase64 };
}

export async function drawTarotOffline(spread: string) {
  const cfg = SPREAD_CONFIG[spread] || SPREAD_CONFIG.three;
  const shuffled = secureShuffle(FULL_TAROT_DECK);
  const revBytes = new Uint8Array(cfg.positions.length);
  crypto.getRandomValues(revBytes);
  const seed = Array.from(crypto.getRandomValues(new Uint8Array(8)))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  const cards: DrawnTarotCard[] = cfg.positions.map((pos, i) => {
    const isRev = (revBytes[i] & 1) === 1;
    return {
      ...shuffled[i],
      position: pos,
      orientation: isRev ? "逆位" : "正位",
      rotation_degrees: isRev ? 180 : 0,
    };
  });

  const imageBase64 = await renderTarotSpreadCanvas(cfg.name, seed, cards);
  return {
    spread,
    spread_name: cfg.name,
    seed,
    time_factor: new Date().toISOString(),
    cards,
    imageBase64,
  };
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function renderTarotSpreadCanvas(
  spreadName: string,
  seed: string,
  cards: DrawnTarotCard[]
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
  ctx.fillText(`Seed: ${seed} · 本地真随机抽牌`, canvasW / 2, 56);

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
    if (card.rotation_degrees === 180) {
      ctx.translate(x + cardW / 2, y + cardH / 2);
      ctx.rotate(Math.PI);
      if (img) ctx.drawImage(img, -cardW / 2, -cardH / 2, cardW, cardH);
    } else if (img) {
      ctx.drawImage(img, x, y, cardW, cardH);
    } else {
      ctx.fillStyle = "#1a2033";
      ctx.fillRect(x, y, cardW, cardH);
      ctx.fillStyle = "#e8cc8c";
      ctx.font = "bold 20px sans-serif";
      ctx.fillText(card.name_zh, x + cardW / 2, y + cardH / 2);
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

  const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
  return dataUrl.split(",")[1] || "";
}
