/**
 * V5-S8.2: 独立隐私脱敏与动态盘面归一化过滤模块
 * - 覆盖深层嵌套对象/数组、大小写与命名风格（camelCase/snake_case/kebab-case/UPPER_CASE）及常见敏感字段别名
 * - 严格保留全部 41 套术数的合法盘面字段（如 image_index、key_points、personScopeKey 等）
 */

export interface PrivacyScrubStats {
  strippedSecrets: boolean;
  strippedPhotos: boolean;
}

export const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/** 明确合法的业务/盘面字段（即使包含 key/image 等词根也绝不误删） */
const SAFE_LEGITIMATE_NORMALIZED_KEYS = new Set([
  "imageindex",
  "imagecount",
  "photocount",
  "personscopekey",
  "scopekey",
  "domainkey",
  "primarykey",
  "palacekey",
  "guakey",
  "starkey",
  "elementkey",
  "signkey",
  "housekey",
  "daymasterkey",
  "keypoints",
  "keyfactors",
  "keyevents",
  "keywords",
  "keyword",
  "keydates",
  "keyinfo",
]);

/** 精确归一化后直接判定的敏感密钥/凭证/端点键名 */
const EXACT_SECRET_NORMALIZED_KEYS = new Set([
  "llmapikey",
  "visionapikey",
  "llmbaseurl",
  "visionbaseurl",
  "llmmodel",
  "visionmodel",
  "llmprovider",
  "visionprovider",
  "apikey",
  "apisecret",
  "secret",
  "secrets",
  "accesskey",
  "privatekey",
  "secretkey",
  "clientsecret",
  "appsecret",
  "sharedsecret",
  "webhooksecret",
  "token",
  "tokens",
  "idtoken",
  "accesstoken",
  "refreshtoken",
  "bearertoken",
  "authtoken",
  "sessiontoken",
  "csrftoken",
  "oauthtoken",
  "apitoken",
  "authorization",
  "authheader",
  "password",
  "passwd",
  "pwd",
  "passphrase",
  "credential",
  "credentials",
  "cookie",
  "cookies",
  "setcookie",
  "sessioncookie",
  "bearer",
  "jwt",
  "endpoint",
  "baseurl",
  "apiurl",
  "apiendpoint",
  "proxyurl",
  "openaiapikey",
  "openaikey",
  "openaibaseurl",
  "deepseekapikey",
  "deepseekkey",
  "geminiapikey",
  "geminikey",
  "anthropicapikey",
  "claudeapikey",
  "qwenapikey",
  "zhipuapikey",
  "glmapikey",
]);

/** 敏感密钥词元（拆词后命中即视为敏感密钥/凭证） */
const ALWAYS_SECRET_TOKENS = new Set([
  "secret",
  "secrets",
  "token",
  "tokens",
  "password",
  "passwd",
  "pwd",
  "passphrase",
  "credential",
  "credentials",
  "authorization",
  "cookie",
  "cookies",
  "jwt",
  "bearer",
  "apikey",
  "apisecret",
  "privatekey",
  "accesskey",
  "secretkey",
  "endpoint",
]);

/** 与 "key" 组合时表示密钥的前缀词元 */
const SECRET_KEY_QUALIFIER_TOKENS = new Set([
  "api",
  "llm",
  "vision",
  "openai",
  "deepseek",
  "gemini",
  "anthropic",
  "claude",
  "qwen",
  "zhipu",
  "glm",
  "moonshot",
  "kimi",
  "azure",
  "aws",
  "gcp",
  "google",
  "access",
  "private",
  "secret",
  "auth",
  "oauth",
  "session",
  "signing",
  "encryption",
  "master",
  "client",
  "app",
  "service",
  "provider",
  "bearer",
  "jwt",
  "webhook",
  "token",
]);

/** 与 "url" / "host" / "gateway" 组合时表示私密模型网关的前缀词元 */
const SECRET_URL_QUALIFIER_TOKENS = new Set([
  "api",
  "llm",
  "vision",
  "openai",
  "deepseek",
  "gemini",
  "anthropic",
  "claude",
  "qwen",
  "zhipu",
  "base",
  "proxy",
  "gateway",
  "webhook",
  "auth",
]);

/** 精确归一化后直接判定的照片/图像/生物特征键名 */
const EXACT_PHOTO_NORMALIZED_KEYS = new Set([
  "imagesbase64",
  "imagebase64",
  "photobase64",
  "facephotobase64",
  "palmphotobase64",
  "handphotobase64",
  "faceimagebase64",
  "palmimagebase64",
  "rawimage",
  "imagedata",
  "imagedataurl",
  "photodataurl",
  "isprivatephoto",
  "base64image",
  "avatarbase64",
  "facephoto",
  "palmphoto",
  "handphoto",
  "faceimage",
  "palmimage",
  "handimage",
  "selfie",
  "biometric",
]);

/** 拆词后直接判定的照片/图像词元 */
const ALWAYS_PHOTO_TOKENS = new Set([
  "base64",
  "photo",
  "photos",
  "selfie",
  "biometric",
  "avatar",
]);

/** 与 image/img/pic 组合时判定的图像载荷词元 */
const PHOTO_IMAGE_QUALIFIER_TOKENS = new Set([
  "base64",
  "data",
  "url",
  "blob",
  "bytes",
  "raw",
  "face",
  "palm",
  "hand",
  "private",
  "upload",
  "file",
  "buffer",
  "uri",
  "src",
]);

export const DATA_IMAGE_URL_RE = /data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=_-]*/gi;
const SAFE_LOCAL_TAROT_ASSET_RE = /^\.\/tarot\/[a-z0-9._-]+\.(?:webp|png|jpg|jpeg)$/i;

export function isSafeLocalAssetImageField(key: string, value: unknown): boolean {
  const norm = normalizeFieldKey(key);
  return (
    norm === "imageurl" &&
    typeof value === "string" &&
    SAFE_LOCAL_TAROT_ASSET_RE.test(value.trim())
  );
}

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === "object" && !Array.isArray(v);
}

export function normalizeFieldKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * 将任意命名风格（camelCase / PascalCase / snake_case / kebab-case / UPPER_CASE）拆分为小写词元数组。
 * 例如:
 * - "openaiApiKey" -> ["openai", "api", "key"]
 * - "CLIENT_SECRET" -> ["client", "secret"]
 * - "idToken" -> ["id", "token"]
 * - "facePhotoBase64" -> ["face", "photo", "base64"]
 * - "APIKey" -> ["api", "key"]
 */
export function tokenizeFieldKey(key: string): string[] {
  if (!key) return [];
  const separated = key
    // 处理连续大写后接小写: "APIKey" -> "API_Key", "IDToken" -> "ID_Token"
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1_$2")
    // 处理小写/数字后接大写: "openaiApiKey" -> "openai_Api_Key", "base64Image" -> "base64_Image"
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    // 处理字母后接 64 以外的分隔符号
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .toLowerCase();
  return separated.split("_").filter(Boolean);
}

export function classifySensitiveFieldKey(key: string): "secret" | "photo" | null {
  if (!key) return null;
  const norm = normalizeFieldKey(key);
  if (!norm || SAFE_LEGITIMATE_NORMALIZED_KEYS.has(norm)) return null;

  if (EXACT_PHOTO_NORMALIZED_KEYS.has(norm)) return "photo";
  if (EXACT_SECRET_NORMALIZED_KEYS.has(norm)) return "secret";

  const tokens = tokenizeFieldKey(key);
  if (tokens.length === 0) return null;

  // 1. 照片 / Base64 / 生物特征判定
  for (const t of tokens) {
    if (ALWAYS_PHOTO_TOKENS.has(t)) return "photo";
  }
  const hasImageToken = tokens.some((t) => t === "image" || t === "images" || t === "img" || t === "pic" || t === "picture");
  if (hasImageToken && tokens.some((t) => PHOTO_IMAGE_QUALIFIER_TOKENS.has(t))) {
    return "photo";
  }
  if (norm.endsWith("base64") || norm.startsWith("base64")) {
    return "photo";
  }

  // 2. 密钥 / Token / 凭证 / 端点判定
  for (const t of tokens) {
    if (ALWAYS_SECRET_TOKENS.has(t)) return "secret";
  }

  // 组合词判定：xxxKey（且前序含敏感限定词，如 openaiApiKey / deepseek_key / clientKey）
  if (tokens[tokens.length - 1] === "key" || tokens.includes("keys")) {
    if (tokens.some((t) => SECRET_KEY_QUALIFIER_TOKENS.has(t))) {
      return "secret";
    }
  }

  // 组合词判定：xxxUrl / xxxGateway / xxxHost（含模型/API/代理限定词）
  const hasUrlToken = tokens.some((t) => t === "url" || t === "uri" || t === "gateway");
  if (hasUrlToken && tokens.some((t) => SECRET_URL_QUALIFIER_TOKENS.has(t))) {
    return "secret";
  }

  // 组合词判定：auth + header/config/cred
  if (tokens.includes("auth") && tokens.some((t) => t === "header" || t === "headers" || t === "config" || t === "cred")) {
    return "secret";
  }

  return null;
}

export function scrubDataImageUrlsInString(val: string, stats: PrivacyScrubStats): string {
  if (!DATA_IMAGE_URL_RE.test(val)) {
    DATA_IMAGE_URL_RE.lastIndex = 0;
    return val;
  }
  DATA_IMAGE_URL_RE.lastIndex = 0;
  stats.strippedPhotos = true;
  return val.replace(DATA_IMAGE_URL_RE, "").trim();
}

export function inspectDroppedValueForPrivacy(
  key: string,
  val: unknown,
  stats: PrivacyScrubStats,
  depth = 0
): void {
  if (depth > 16 || val === null || val === undefined) return;
  const kind = classifySensitiveFieldKey(key);
  if (kind === "secret") {
    if (typeof val === "string" ? val.trim().length > 0 : Boolean(val)) {
      stats.strippedSecrets = true;
    }
    return;
  }
  if (kind === "photo") {
    if (Array.isArray(val) ? val.length > 0 : Boolean(val)) {
      stats.strippedPhotos = true;
    }
    return;
  }
  if (typeof val === "string") {
    if (DATA_IMAGE_URL_RE.test(val)) {
      stats.strippedPhotos = true;
    }
    DATA_IMAGE_URL_RE.lastIndex = 0;
    return;
  }
  if (Array.isArray(val)) {
    for (const item of val) inspectDroppedValueForPrivacy("", item, stats, depth + 1);
    return;
  }
  if (isPlainObject(val)) {
    for (const [k, v] of Object.entries(val)) {
      if (DANGEROUS_KEYS.has(k)) continue;
      inspectDroppedValueForPrivacy(k, v, stats, depth + 1);
    }
  }
}

export function scanUnknownObjectKeys(
  obj: Record<string, unknown>,
  allowedKeys: ReadonlySet<string>,
  stats: PrivacyScrubStats
): void {
  for (const [k, v] of Object.entries(obj)) {
    if (DANGEROUS_KEYS.has(k) || allowedKeys.has(k)) continue;
    inspectDroppedValueForPrivacy(k, v, stats);
  }
}

/**
 * 递归清洗动态盘面 JSON（contextJson 及任意深层对象/数组）：
 * - 丢弃原型污染键（__proto__/constructor/prototype）
 * - 按归一化与词元别名过滤所有敏感密钥/凭证/端点键与照片/Base64键
 * - 清洗字符串值中内嵌的 data:image/...;base64,...
 * - 完整保留所有合法盘面字段（字符串、数字、布尔、数组、嵌套宫位/星体/卦象对象）
 */
export function sanitizeDynamicChartContext(
  val: unknown,
  stats: PrivacyScrubStats,
  depth = 0
): unknown {
  if (depth > 32) return null;
  if (val === null || val === undefined) return val;
  if (typeof val === "string") {
    return scrubDataImageUrlsInString(val, stats);
  }
  if (typeof val === "number" || typeof val === "boolean") return val;
  if (Array.isArray(val)) {
    return val.map((item) => sanitizeDynamicChartContext(item, stats, depth + 1));
  }
  if (isPlainObject(val)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val)) {
      if (DANGEROUS_KEYS.has(k)) continue;
      const kind = classifySensitiveFieldKey(k);
      if (kind === "secret") {
        if (typeof v === "string" ? v.trim().length > 0 : Boolean(v)) {
          stats.strippedSecrets = true;
        }
        continue;
      }
      if (kind === "photo") {
        if (isSafeLocalAssetImageField(k, v)) {
          out[k] = v;
          continue;
        }
        if (Array.isArray(v) ? v.length > 0 : Boolean(v)) {
          stats.strippedPhotos = true;
        }
        continue;
      }
      out[k] = sanitizeDynamicChartContext(v, stats, depth + 1);
    }
    return out;
  }
  return undefined;
}
