import * as OpenCC from "opencc-js";
import type { ScriptLocale } from "../types";

const cnToTwRaw = OpenCC.Converter({ from: "cn", to: "tw" });

/**
 * 命理与术数专有词繁体正字修正表
 * 避免通用简繁词典将「天干/占卜/历法」等专业字误转（如 年干→年幹、地占→地佔、玛雅历→瑪雅歷）
 */
const METAPHYSICS_TW_FIXES: Array<[RegExp, string]> = [
  [/([年月日時宮藏透十])幹/g, "$1干"],
  [/幹支/g, "干支"],
  [/([天地])佔/g, "$1占"],
  [/佔([卜星斷卦課術])/g, "占$1"],
  [/(瑪雅|黃|農|公|陽|陰|月亮|萬年|西)歷/g, "$1曆"],
  [/([0-9一二三四五六七八九十]+)月亮歷/g, "$1月亮曆"],
  [/歷法/g, "曆法"],
];

export function detectDefaultLocale(): ScriptLocale {
  if (typeof navigator === "undefined") return "zh-CN";
  const lang = (navigator.language || "").toLowerCase();
  if (/^zh-(tw|hk|mo|hant)/.test(lang)) return "zh-TW";
  return "zh-CN";
}

export function convertToTraditional(text: string): string {
  if (!text) return text;
  let out = cnToTwRaw(text);
  for (const [pattern, replacement] of METAPHYSICS_TW_FIXES) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

export function formatByLocale(text: string, locale: ScriptLocale): string {
  if (locale === "zh-TW") return convertToTraditional(text);
  return text;
}

// ===== 全局 DOM 简繁实时同步器（支持双向无损切换，不干扰用户输入与原始代码） =====
const SKIP_TAGS = new Set(["SCRIPT", "STYLE", "NOSCRIPT", "TEXTAREA", "INPUT", "CODE", "PRE"]);
const ATTRS_TO_CONVERT = ["placeholder", "title", "aria-label"] as const;

const originalTextMap = new WeakMap<Text, string>();
const lastAppliedTwMap = new WeakMap<Text, string>();
const originalAttrMap = new WeakMap<Element, Record<string, string>>();
const lastAppliedAttrTwMap = new WeakMap<Element, Record<string, string>>();

let currentLocale: ScriptLocale = "zh-CN";
let observer: MutationObserver | null = null;
let isApplying = false;

function isSkippedElement(el: Element | null): boolean {
  let cur: Element | null = el;
  while (cur) {
    if (SKIP_TAGS.has(cur.tagName)) return true;
    if (cur.getAttribute("data-no-i18n") === "true") return true;
    cur = cur.parentElement;
  }
  return false;
}

function processTextNode(node: Text, locale: ScriptLocale): void {
  const parent = node.parentElement;
  if (!parent || isSkippedElement(parent)) return;

  const val = node.nodeValue;
  if (!val || !val.trim()) return;

  if (locale === "zh-TW") {
    const lastTw = lastAppliedTwMap.get(node);
    // 若 React 重新渲染了新的简体文本，则更新原文基线
    if (lastTw === undefined || val !== lastTw) {
      originalTextMap.set(node, val);
    }
    const orig = originalTextMap.get(node) ?? val;
    const tw = convertToTraditional(orig);
    if (tw !== val) {
      lastAppliedTwMap.set(node, tw);
      node.nodeValue = tw;
    } else {
      lastAppliedTwMap.set(node, val);
    }
  } else {
    const orig = originalTextMap.get(node);
    const lastTw = lastAppliedTwMap.get(node);
    // 仅当当前值仍是上次转换后的繁体值时才还原，避免覆盖 React 最新更新的文本
    if (orig !== undefined && lastTw !== undefined && val === lastTw && orig !== val) {
      node.nodeValue = orig;
    }
    lastAppliedTwMap.delete(node);
  }
}

function processElementAttrs(el: Element, locale: ScriptLocale): void {
  if (el.getAttribute("data-no-i18n") === "true") return;
  if (el.tagName === "SCRIPT" || el.tagName === "STYLE") return;

  let origRec = originalAttrMap.get(el);
  let lastTwRec = lastAppliedAttrTwMap.get(el);

  for (const attr of ATTRS_TO_CONVERT) {
    const val = el.getAttribute(attr);
    if (!val) continue;

    if (locale === "zh-TW") {
      if (!origRec) {
        origRec = {};
        originalAttrMap.set(el, origRec);
      }
      if (!lastTwRec) {
        lastTwRec = {};
        lastAppliedAttrTwMap.set(el, lastTwRec);
      }
      if (lastTwRec[attr] === undefined || val !== lastTwRec[attr]) {
        origRec[attr] = val;
      }
      const orig = origRec[attr] ?? val;
      const tw = convertToTraditional(orig);
      lastTwRec[attr] = tw;
      if (tw !== val) {
        el.setAttribute(attr, tw);
      }
    } else if (origRec && lastTwRec) {
      if (origRec[attr] !== undefined && lastTwRec[attr] === val && origRec[attr] !== val) {
        el.setAttribute(attr, origRec[attr]);
      }
      delete lastTwRec[attr];
    }
  }
}

function walkSubtree(root: Node, locale: ScriptLocale): void {
  if (root.nodeType === Node.TEXT_NODE) {
    processTextNode(root as Text, locale);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE && root.nodeType !== Node.DOCUMENT_NODE) {
    return;
  }

  if (root.nodeType === Node.ELEMENT_NODE) {
    processElementAttrs(root as Element, locale);
  }

  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let node: Node | null = walker.nextNode();
  while (node) {
    if (node.nodeType === Node.TEXT_NODE) {
      processTextNode(node as Text, locale);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      processElementAttrs(node as Element, locale);
    }
    node = walker.nextNode();
  }
}

export function applyDocumentScript(locale: ScriptLocale): void {
  currentLocale = locale;
  if (typeof document === "undefined") return;

  document.documentElement.lang = locale;
  document.documentElement.setAttribute("data-locale", locale);

  const root = document.getElementById("root") || document.body;
  if (!root) return;

  isApplying = true;
  try {
    walkSubtree(root, locale);
    if (document.title) {
      document.title = locale === "zh-TW" ? "術數口袋 V5 · AI 術數導遊" : "术数口袋 V5 · AI 术数导游";
    }
  } finally {
    isApplying = false;
  }

  if (locale === "zh-TW") {
    if (!observer) {
      observer = new MutationObserver((mutations) => {
        if (isApplying || currentLocale !== "zh-TW") return;
        isApplying = true;
        try {
          for (const m of mutations) {
            if (m.type === "characterData" && m.target.nodeType === Node.TEXT_NODE) {
              processTextNode(m.target as Text, "zh-TW");
            } else if (m.type === "childList") {
              m.addedNodes.forEach((n) => walkSubtree(n, "zh-TW"));
            } else if (m.type === "attributes" && m.target.nodeType === Node.ELEMENT_NODE) {
              processElementAttrs(m.target as Element, "zh-TW");
            }
          }
        } finally {
          isApplying = false;
        }
      });
      observer.observe(root, {
        subtree: true,
        childList: true,
        characterData: true,
        attributes: true,
        attributeFilter: [...ATTRS_TO_CONVERT],
      });
    }
  } else if (observer) {
    observer.disconnect();
    observer = null;
  }
}
