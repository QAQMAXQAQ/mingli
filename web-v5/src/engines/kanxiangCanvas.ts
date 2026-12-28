import type { KanxiangFeature } from "../types";

function layoutColumnY(ys: number[], minY: number, maxY: number, minGap: number): number[] {
  if (ys.length === 0) return [];
  const res = ys.map((y) => Math.max(minY, Math.min(maxY, y)));
  for (let i = 1; i < res.length; i++) {
    if (res[i] < res[i - 1] + minGap) res[i] = res[i - 1] + minGap;
  }
  if (res[res.length - 1] > maxY) {
    res[res.length - 1] = maxY;
    for (let i = res.length - 2; i >= 0; i--) {
      if (res[i] > res[i + 1] - minGap) res[i] = Math.max(minY, res[i + 1] - minGap);
    }
  }
  return res;
}

/**
 * Draw non-overlapping left/right column callout labels with leader lines and solid anchor dots
 * directly in phone memory via HTML5 Canvas. Never touches disk.
 */
export async function annotateKanxiangOnCanvas(
  imageDataUrl: string,
  annotations: KanxiangFeature[]
): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("无法加载原图进行标注"));
    el.src = imageDataUrl;
  });

  const imgW = img.naturalWidth || img.width;
  const imgH = img.naturalHeight || img.height;
  const sideMargin = Math.max(200, Math.round(imgW * 0.28));
  const padY = 24;
  const canvasW = imgW + sideMargin * 2;
  const canvasH = imgH + padY * 2;

  const canvas = document.createElement("canvas");
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext("2d")!;

  ctx.fillStyle = "#12141c";
  ctx.fillRect(0, 0, canvasW, canvasH);
  ctx.drawImage(img, sideMargin, padY, imgW, imgH);

  ctx.strokeStyle = "#4a526c";
  ctx.lineWidth = 2;
  ctx.strokeRect(sideMargin - 1, padY - 1, imgW + 2, imgH + 2);

  const fontSize = Math.max(15, Math.min(22, Math.round(imgH * 0.024)));
  const boxH = fontSize + 18;
  const minGap = boxH + 12;
  ctx.font = `600 ${fontSize}px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif`;

  interface Item {
    index: number;
    label: string;
    px: number;
    py: number;
  }

  const leftItems: Item[] = [];
  const rightItems: Item[] = [];

  annotations.forEach((ann, idx) => {
    const nx = Math.max(0, Math.min(1000, Number(ann.anchor_xy?.[0] ?? 500)));
    const ny = Math.max(0, Math.min(1000, Number(ann.anchor_xy?.[1] ?? 500)));
    const px = sideMargin + Math.round((nx / 1000) * imgW);
    const py = padY + Math.round((ny / 1000) * imgH);
    const entry: Item = { index: idx + 1, label: String(ann.label || `特征${idx + 1}`).slice(0, 14), px, py };
    if (nx < 500) leftItems.push(entry);
    else rightItems.push(entry);
  });

  leftItems.sort((a, b) => a.py - b.py);
  rightItems.sort((a, b) => a.py - b.py);

  const minY = padY + boxH / 2 + 4;
  const maxY = padY + imgH - boxH / 2 - 4;
  const leftYs = layoutColumnY(leftItems.map((i) => i.py), minY, maxY, minGap);
  const rightYs = layoutColumnY(rightItems.map((i) => i.py), minY, maxY, minGap);

  const drawCallout = (item: Item, labelY: number, isLeft: boolean) => {
    const text = `${item.index}. ${item.label}`;
    const textW = ctx.measureText(text).width;
    const pillW = Math.min(sideMargin - 20, textW + 24);

    const boxX1 = isLeft ? Math.max(8, sideMargin - 14 - pillW) : sideMargin + imgW + 14;
    const boxX2 = boxX1 + pillW;
    const boxY1 = labelY - boxH / 2;
    const startX = isLeft ? boxX2 : boxX1;
    const elbowX = isLeft ? sideMargin - 6 : sideMargin + imgW + 6;

    // Leader line
    ctx.beginPath();
    ctx.strokeStyle = "#f2c662";
    ctx.lineWidth = 2;
    ctx.moveTo(startX, labelY);
    ctx.lineTo(elbowX, labelY);
    ctx.lineTo(item.px, item.py);
    ctx.stroke();

    // Anchor dot
    ctx.beginPath();
    ctx.arc(item.px, item.py, 7, 0, Math.PI * 2);
    ctx.fillStyle = "#181a24";
    ctx.fill();
    ctx.beginPath();
    ctx.arc(item.px, item.py, 4, 0, Math.PI * 2);
    ctx.fillStyle = "#f2c662";
    ctx.fill();

    // Label pill
    ctx.fillStyle = "#202536";
    ctx.strokeStyle = "#f2c662";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(boxX1, boxY1, pillW, boxH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#f6f4ee";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, (boxX1 + boxX2) / 2, labelY);
  };

  leftItems.forEach((item, i) => drawCallout(item, leftYs[i], true));
  rightItems.forEach((item, i) => drawCallout(item, rightYs[i], false));

  const outUrl = canvas.toDataURL("image/jpeg", 0.88);
  return outUrl.split(",")[1] || "";
}
