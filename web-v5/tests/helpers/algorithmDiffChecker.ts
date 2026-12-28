import crypto from "node:crypto";

export interface AlgorithmModuleSnapshot {
  skillId: string;
  schoolRule: string;
  deterministic: boolean;
  structuralKeys: string[];
  fingerprint: string;
  sampleSummary: Record<string, unknown>;
}

export interface AlgorithmDiffEntry {
  skillId: string;
  kind: "added" | "removed" | "schema_changed" | "value_changed";
  detail: string;
}

function stableStringify(val: unknown): string {
  if (val === null || typeof val !== "object") return JSON.stringify(val);
  if (Array.isArray(val)) return `[${val.map(stableStringify).join(",")}]`;
  const obj = val as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`;
}

export function computeAlgorithmFingerprint(payload: unknown): string {
  return crypto.createHash("sha256").update(stableStringify(payload)).digest("hex").slice(0, 16);
}

export function buildModuleSnapshot(
  skillId: string,
  schoolRule: string,
  deterministic: boolean,
  contextJson: Record<string, unknown>,
  sampleSummary: Record<string, unknown>
): AlgorithmModuleSnapshot {
  const structuralKeys = Object.keys(contextJson).sort();
  const fingerprint = computeAlgorithmFingerprint(deterministic ? sampleSummary : { structuralKeys });
  return {
    skillId,
    schoolRule,
    deterministic,
    structuralKeys,
    fingerprint,
    sampleSummary,
  };
}

export function diffAlgorithmSnapshots(
  before: Record<string, AlgorithmModuleSnapshot>,
  after: Record<string, AlgorithmModuleSnapshot>
): AlgorithmDiffEntry[] {
  const diffs: AlgorithmDiffEntry[] = [];
  const allIds = Array.from(new Set([...Object.keys(before), ...Object.keys(after)])).sort();

  for (const id of allIds) {
    const b = before[id];
    const a = after[id];
    if (!b && a) {
      diffs.push({ skillId: id, kind: "added", detail: `New module snapshot added (${a.fingerprint})` });
      continue;
    }
    if (b && !a) {
      diffs.push({ skillId: id, kind: "removed", detail: `Module snapshot removed (was ${b.fingerprint})` });
      continue;
    }
    if (!b || !a) continue;

    if (b.structuralKeys.join(",") !== a.structuralKeys.join(",")) {
      diffs.push({
        skillId: id,
        kind: "schema_changed",
        detail: `Keys changed: [${b.structuralKeys.join(",")}] -> [${a.structuralKeys.join(",")}]`,
      });
    } else if (b.deterministic && b.fingerprint !== a.fingerprint) {
      diffs.push({
        skillId: id,
        kind: "value_changed",
        detail: `Deterministic fingerprint drifted: ${b.fingerprint} -> ${a.fingerprint}`,
      });
    }
  }
  return diffs;
}
