import { ARCHIVE_TX_JOURNAL_KEY, V5_ARCHIVE_STORAGE_KEYS } from "../storageKeys";

export type ArchiveTransactionOperation = "import" | "delete_report" | "cleanup_report";
export type ArchiveTransactionState = "preparing" | "committed" | "recovering";

export interface ArchiveTransactionJournalV2 {
  version: 2;
  txId: string;
  operation: ArchiveTransactionOperation;
  state: ArchiveTransactionState;
  createdAt: string;
  updatedAt: string;
  snapshot: Record<string, string | null>;
  meta?: {
    reportId?: string;
    strategy?: string;
  };
}

interface LegacyArchiveTransactionJournalV1 {
  version: 1;
  createdAt: string;
  snapshot: Record<string, string | null>;
}

export interface PendingArchiveTransactionInfo {
  exists: boolean;
  needsRollback: boolean;
  needsCleanupOnly: boolean;
  corrupted: boolean;
  journal: ArchiveTransactionJournalV2 | null;
}

export interface ArchiveTransactionExecutionResult {
  ok: boolean;
  code?: "pending_transaction_recovery" | "quota_exceeded" | "storage_error";
  error?: string;
  warning?: string;
  rolledBack?: boolean;
  rollbackFailed?: boolean;
  recoveryJournalPersisted?: boolean;
  cleanupFailed?: boolean;
  unrestoredKeys?: string[];
}

export interface ArchiveTransactionRecoveryResult {
  ok: boolean;
  recovered: boolean;
  cleanedCommittedJournal?: boolean;
  cleanupFailed?: boolean;
  action:
    | "none"
    | "recovered"
    | "recovered_cleanup_failed"
    | "cleaned_committed"
    | "cleanup_failed"
    | "rollback_failed"
    | "corrupted";
  operation?: ArchiveTransactionOperation;
  unrestoredKeys?: string[];
  warning?: string;
  error?: string;
}

const ALLOWED_ARCHIVE_KEYS = new Set<string>(Object.values(V5_ARCHIVE_STORAGE_KEYS));
const VALID_OPERATIONS = new Set<ArchiveTransactionOperation>([
  "import",
  "delete_report",
  "cleanup_report",
]);
const VALID_STATES = new Set<ArchiveTransactionState>(["preparing", "committed", "recovering"]);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === "object" && !Array.isArray(v);
}

export function isStorageQuotaError(e: unknown): boolean {
  return (
    e instanceof DOMException &&
    (e.name === "QuotaExceededError" || e.name === "NS_ERROR_DOM_QUOTA_REACHED")
  );
}

export function getArchiveOperationLabel(op?: ArchiveTransactionOperation): string {
  switch (op) {
    case "delete_report":
      return "删除报告及关联记录";
    case "cleanup_report":
      return "清理报告关联记录";
    case "import":
    default:
      return "档案导入";
  }
}

function normalizeSnapshot(raw: unknown): Record<string, string | null> | null {
  if (!isPlainObject(raw)) return null;
  const out: Record<string, string | null> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!ALLOWED_ARCHIVE_KEYS.has(k)) continue;
    if (v === null || typeof v === "string") {
      out[k] = v;
    } else {
      return null;
    }
  }
  return out;
}

function parseJournalRaw(raw: string): ArchiveTransactionJournalV2 | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isPlainObject(parsed)) return null;

  // 兼容 S8.1 旧版 V1 日志（无 state/operation 字段，按未提交 preparing 导入事务处理）
  if (parsed.version === 1) {
    const legacy = parsed as unknown as Partial<LegacyArchiveTransactionJournalV1>;
    const snap = normalizeSnapshot(legacy.snapshot);
    if (!snap) return null;
    const ts = typeof legacy.createdAt === "string" && legacy.createdAt ? legacy.createdAt : new Date().toISOString();
    return {
      version: 2,
      txId: "legacy-v1",
      operation: "import",
      state: "preparing",
      createdAt: ts,
      updatedAt: ts,
      snapshot: snap,
    };
  }

  if (parsed.version === 2) {
    const snap = normalizeSnapshot(parsed.snapshot);
    if (
      !snap ||
      typeof parsed.txId !== "string" ||
      !parsed.txId.trim() ||
      typeof parsed.operation !== "string" ||
      !VALID_OPERATIONS.has(parsed.operation as ArchiveTransactionOperation) ||
      typeof parsed.state !== "string" ||
      !VALID_STATES.has(parsed.state as ArchiveTransactionState)
    ) {
      return null;
    }
    const createdAt =
      typeof parsed.createdAt === "string" && parsed.createdAt
        ? parsed.createdAt
        : new Date().toISOString();
    const updatedAt =
      typeof parsed.updatedAt === "string" && parsed.updatedAt ? parsed.updatedAt : createdAt;
    const out: ArchiveTransactionJournalV2 = {
      version: 2,
      txId: parsed.txId,
      operation: parsed.operation as ArchiveTransactionOperation,
      state: parsed.state as ArchiveTransactionState,
      createdAt,
      updatedAt,
      snapshot: snap,
    };
    if (isPlainObject(parsed.meta)) {
      out.meta = {
        ...(typeof parsed.meta.reportId === "string" ? { reportId: parsed.meta.reportId } : {}),
        ...(typeof parsed.meta.strategy === "string" ? { strategy: parsed.meta.strategy } : {}),
      };
    }
    return out;
  }

  return null;
}

export function getPendingArchiveTransactionState(): PendingArchiveTransactionInfo {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(ARCHIVE_TX_JOURNAL_KEY);
  } catch {
    return { exists: false, needsRollback: false, needsCleanupOnly: false, corrupted: false, journal: null };
  }
  if (!raw) {
    return { exists: false, needsRollback: false, needsCleanupOnly: false, corrupted: false, journal: null };
  }
  const journal = parseJournalRaw(raw);
  if (!journal) {
    return { exists: true, needsRollback: false, needsCleanupOnly: false, corrupted: true, journal: null };
  }
  if (journal.state === "committed") {
    return { exists: true, needsRollback: false, needsCleanupOnly: true, corrupted: false, journal };
  }
  return { exists: true, needsRollback: true, needsCleanupOnly: false, corrupted: false, journal };
}

/**
 * 是否存在阻塞后续档案写入的未完成事务（preparing / recovering / corrupted）。
 * 已提交仅待清理（committed）的日志不阻塞正常读写，也不得触发回滚。
 */
export function hasBlockingArchiveTransaction(): boolean {
  const st = getPendingArchiveTransactionState();
  return st.needsRollback || st.corrupted;
}

/**
 * 是否存在需要用户关注或可触发恢复/清理的本地事务日志。
 */
export function hasPendingArchiveRecoveryJournal(): boolean {
  return getPendingArchiveTransactionState().exists;
}

function generateTxId(op: ArchiveTransactionOperation): string {
  return `tx_${op}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function tryRemoveJournal(): boolean {
  try {
    localStorage.removeItem(ARCHIVE_TX_JOURNAL_KEY);
    return localStorage.getItem(ARCHIVE_TX_JOURNAL_KEY) === null;
  } catch {
    return false;
  }
}

function tryWriteJournalState(
  journal: ArchiveTransactionJournalV2,
  nextState: ArchiveTransactionState
): boolean {
  try {
    const updated: ArchiveTransactionJournalV2 = {
      ...journal,
      state: nextState,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(ARCHIVE_TX_JOURNAL_KEY, JSON.stringify(updated));
    return true;
  } catch {
    return false;
  }
}

function rollbackFromSnapshot(
  journal: ArchiveTransactionJournalV2,
  snapshot: Map<string, string | null>,
  err: unknown,
  opLabel: string
): ArchiveTransactionExecutionResult {
  const isQuota = isStorageQuotaError(err);

  // 尽量将日志标记为 recovering（即便写入失败，原 preparing 日志仍受保护）
  tryWriteJournalState(journal, "recovering");

  for (const [key, prevVal] of snapshot.entries()) {
    try {
      if (prevVal === null) {
        localStorage.removeItem(key);
      } else {
        localStorage.setItem(key, prevVal);
      }
    } catch {
      // 下方逐键核验，严禁假报已回滚
    }
  }

  const unrestoredKeys: string[] = [];
  for (const [key, prevVal] of snapshot.entries()) {
    if (localStorage.getItem(key) !== prevVal) {
      unrestoredKeys.push(key);
    }
  }

  if (unrestoredKeys.length === 0) {
    const removed = tryRemoveJournal();
    let cleanupFailed = false;
    if (!removed) {
      // 回滚已 100% 核验完成，但删除日志失败：尝试标记为 committed 仅待清理，防止后续被误判为未恢复
      tryWriteJournalState(journal, "committed");
      cleanupFailed = true;
    }
    return {
      ok: false,
      code: isQuota ? "quota_exceeded" : "storage_error",
      rolledBack: true,
      rollbackFailed: false,
      recoveryJournalPersisted: false,
      cleanupFailed,
      error: isQuota
        ? `本机存储空间不足，${opLabel}已自动回滚并核验还原，现有档案与历史记录保持完整未受损。`
        : `写入本地存储失败，${opLabel}已自动回滚并核验还原，现有数据保持不变。`,
    };
  }

  const stillHasJournal = hasPendingArchiveRecoveryJournal();
  return {
    ok: false,
    code: isQuota ? "quota_exceeded" : "storage_error",
    rolledBack: false,
    rollbackFailed: true,
    recoveryJournalPersisted: stillHasJournal,
    unrestoredKeys,
    error: stillHasJournal
      ? `${opLabel}写入本地存储失败且自动回滚受阻（部分键值未能立即恢复）。系统已保留本地事务恢复日志并锁定新的档案写入，请释放空间或恢复写入权限后点击「从事务日志恢复」以还原操作前状态。`
      : `${opLabel}写入本地存储失败且自动回滚受阻，部分键值未能还原，请检查浏览器存储权限或释放空间。`,
  };
}

/**
 * 统一持久化事务引擎（V5-S8.2）：
 * 1. 写入前检查事务屏障：存在未恢复的 preparing/recovering 日志时直接拒绝，绝不覆盖唯一日志。
 * 2. 先写入 preparing 日志（包含操作前快照），再顺序写入目标键。
 * 3. 目标键全部成功后，先将日志状态更新为 committed，再尝试 removeItem 清理：
 *    - 若 removeItem 失败，日志保持 committed，重启/恢复绝不误回滚新数据，仅重试清理。
 *    - 若 setItem(committed) 失败，立即尝试 removeItem；若两者皆失败则触发回滚核验，确保绝不出现“返回成功却留 preparing 日志”的裂脑状态。
 * 4. 任意写入失败时进入回滚与逐键核验，未还原的键保留日志并如实返回 rollbackFailed=true。
 */
export function executeArchiveTransaction(params: {
  operation: ArchiveTransactionOperation;
  targetKeys: ReadonlyArray<string>;
  writes: ReadonlyArray<readonly [string, string | null]>;
  meta?: ArchiveTransactionJournalV2["meta"];
}): ArchiveTransactionExecutionResult {
  const { operation, targetKeys, writes, meta } = params;
  const opLabel = getArchiveOperationLabel(operation);

  // 0. 事务屏障：未恢复日志禁止覆盖，禁止新的档案写入
  const pending = getPendingArchiveTransactionState();
  if (pending.needsRollback) {
    const prevOpLabel = getArchiveOperationLabel(pending.journal?.operation);
    return {
      ok: false,
      code: "pending_transaction_recovery",
      rolledBack: false,
      rollbackFailed: false,
      recoveryJournalPersisted: true,
      error: `检测到未恢复的「${prevOpLabel}」异常事务日志，为防止覆盖原恢复快照或导致后续写入被旧快照回退，已暂停本次${opLabel}。请先完成事务恢复后再重试。`,
    };
  }
  if (pending.corrupted) {
    return {
      ok: false,
      code: "pending_transaction_recovery",
      rolledBack: false,
      rollbackFailed: false,
      recoveryJournalPersisted: true,
      error: `检测到损坏的本地事务日志，已暂停本次${opLabel}；请先清理或恢复事务日志后再重试。`,
    };
  }
  if (pending.needsCleanupOnly) {
    // 上一次事务已 committed，仅清理失败；先尽力删除，即便删除失败也可以安全开启新事务覆盖旧 committed 日志
    tryRemoveJournal();
  }

  // 1. 采集操作前快照
  const uniqueKeys = Array.from(new Set(targetKeys)).filter((k) => ALLOWED_ARCHIVE_KEYS.has(k));
  const snapshot = new Map<string, string | null>();
  for (const key of uniqueKeys) {
    snapshot.set(key, localStorage.getItem(key));
  }

  // 2. 写入 preparing 事务日志
  const now = new Date().toISOString();
  const journal: ArchiveTransactionJournalV2 = {
    version: 2,
    txId: generateTxId(operation),
    operation,
    state: "preparing",
    createdAt: now,
    updatedAt: now,
    snapshot: Object.fromEntries(snapshot.entries()),
    ...(meta ? { meta } : {}),
  };

  try {
    localStorage.setItem(ARCHIVE_TX_JOURNAL_KEY, JSON.stringify(journal));
  } catch (err) {
    const isQuota = isStorageQuotaError(err);
    return {
      ok: false,
      code: isQuota ? "quota_exceeded" : "storage_error",
      rolledBack: true,
      rollbackFailed: false,
      recoveryJournalPersisted: false,
      error: isQuota
        ? `本机存储空间不足，未能启动${opLabel}事务，现有档案与历史记录未改动。`
        : `写入本地存储受阻，未能启动${opLabel}事务，现有数据未改动。`,
    };
  }

  // 3. 顺序执行目标键写入
  try {
    for (const [key, val] of writes) {
      if (val === null) {
        localStorage.removeItem(key);
      } else {
        localStorage.setItem(key, val);
      }
    }
  } catch (err) {
    return rollbackFromSnapshot(journal, snapshot, err, opLabel);
  }

  // 4. 提交屏障：先将日志标为 committed，再 removeItem 清理
  const markedCommitted = tryWriteJournalState(journal, "committed");
  if (markedCommitted) {
    const removed = tryRemoveJournal();
    if (removed) {
      return { ok: true, cleanupFailed: false };
    }
    return {
      ok: true,
      cleanupFailed: true,
      warning: `${opLabel}已完整提交并保存，但清理本地事务日志失败；重启后不会回退新数据，可稍后点击「清理残留日志」重试。`,
    };
  }

  // 若标记 committed 写入失败，尝试直接删除日志；删除成功则数据已提交且无残留日志
  if (tryRemoveJournal()) {
    return { ok: true, cleanupFailed: false };
  }

  // 两者均失败：磁盘上仍残留 preparing 日志，严禁返回 ok:true 以免重启误回滚！立即回滚核验
  return rollbackFromSnapshot(
    journal,
    snapshot,
    new DOMException("Failed to finalize commit marker or remove journal", "QuotaExceededError"),
    opLabel
  );
}

/**
 * 从本地事务日志恢复或清理（兼容 V1 旧日志与 V2 preparing/recovering/committed 状态）：
 * - committed：绝不回滚业务数据，仅重试删除日志；重复调用安全幂等。
 * - preparing / recovering：先标记 recovering，按快照逐键恢复并核验；全部还原后清理日志。
 * - 若清理日志失败：尝试标为 committed 避免后续重启覆盖新数据，并如实返回 cleanupFailed。
 */
export function recoverArchiveFromTransactionJournal(): ArchiveTransactionRecoveryResult {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(ARCHIVE_TX_JOURNAL_KEY);
  } catch {
    return { ok: false, recovered: false, action: "rollback_failed", error: "读取本地事务恢复日志失败。" };
  }
  if (!raw) {
    return { ok: true, recovered: false, action: "none" };
  }

  const journal = parseJournalRaw(raw);
  if (!journal) {
    tryRemoveJournal();
    return {
      ok: false,
      recovered: false,
      action: "corrupted",
      error: "本地事务恢复日志格式损坏，已尝试清理，无法还原快照。",
    };
  }

  // 已提交事务：绝不回滚业务数据，仅清理残留日志
  if (journal.state === "committed") {
    const removed = tryRemoveJournal();
    if (removed) {
      return {
        ok: true,
        recovered: false,
        cleanedCommittedJournal: true,
        action: "cleaned_committed",
        operation: journal.operation,
      };
    }
    return {
      ok: false,
      recovered: false,
      cleanupFailed: true,
      action: "cleanup_failed",
      operation: journal.operation,
      error: `上次${getArchiveOperationLabel(journal.operation)}已成功提交，仅清理残留事务日志失败（本机新数据安全未回退）；请检查存储权限后重试清理。`,
    };
  }

  // preparing / recovering：进入恢复流程
  tryWriteJournalState(journal, "recovering");

  const entries = Object.entries(journal.snapshot).filter(([k]) => ALLOWED_ARCHIVE_KEYS.has(k));
  for (const [key, prevVal] of entries) {
    try {
      if (prevVal === null) {
        localStorage.removeItem(key);
      } else {
        localStorage.setItem(key, prevVal);
      }
    } catch {
      // verify below
    }
  }

  const unrestoredKeys: string[] = [];
  for (const [key, prevVal] of entries) {
    if (localStorage.getItem(key) !== prevVal) {
      unrestoredKeys.push(key);
    }
  }

  if (unrestoredKeys.length > 0) {
    return {
      ok: false,
      recovered: false,
      action: "rollback_failed",
      operation: journal.operation,
      unrestoredKeys,
      error: "存储仍不可写，部分档案键值尚未能从事务日志还原，恢复日志已继续保留。",
    };
  }

  const removed = tryRemoveJournal();
  if (!removed) {
    // 数据已完整还原，但 removeItem 失败：标记为 committed 仅待清理，防止之后正常写入又被旧快照回退
    tryWriteJournalState(journal, "committed");
    return {
      ok: true,
      recovered: true,
      cleanupFailed: true,
      action: "recovered_cleanup_failed",
      operation: journal.operation,
      warning: "已从事务日志完整还原操作前数据，但清理残留日志失败；后续重启不会再次覆盖数据。",
    };
  }

  return {
    ok: true,
    recovered: true,
    action: "recovered",
    operation: journal.operation,
  };
}
