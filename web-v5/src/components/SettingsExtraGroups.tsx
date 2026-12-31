import React, { useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  FileUp,
  Info,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import {
  applyArchiveImport,
  exportArchiveBackupJson,
  getArchiveOperationLabel,
  getPendingArchiveTransactionState,
  previewArchiveImport,
  recoverArchiveFromTransactionJournal,
  type ArchiveImportPreview,
} from "../services/archivePrivacyService";
import {
  CITATION_MODE_OPTIONS,
  DEPTH_OPTIONS,
  EXPRESSION_OPTIONS,
  STANCE_OPTIONS,
} from "../services/promptWorkspaceUtils";
import {
  loadFavoriteReports,
  loadFavoriteSkills,
  loadHistory,
  loadReaderAnnotations,
  loadReaderBookmarks,
  loadReportReviews,
  loadReviewReminders,
  loadUserPromptTemplates,
} from "../storage";
import type { AppSettings, ArchiveImportStrategy } from "../types";

interface Props {
  group: "chart" | "prompt" | "data" | "about";
  settings: AppSettings;
  profileCount: number;
  onPatchSettings: (patch: Partial<AppSettings>) => void;
  onJumpProfiles: () => void;
  onArchiveImported?: () => void;
}

const IMPORT_STRATEGIES: ReadonlyArray<{
  id: ArchiveImportStrategy;
  label: string;
  desc: string;
}> = [
  {
    id: "merge_keep_local",
    label: "合并（保留本机优先）",
    desc: "新增不重复的档案、报告与复盘；ID 冲突时保留本机现有内容（推荐）。",
  },
  {
    id: "merge_overwrite_conflicts",
    label: "合并（导入覆盖冲突项）",
    desc: "保留本机独有记录；ID 冲突的档案、报告或复盘改用导入版本。",
  },
  {
    id: "replace_all",
    label: "完全替换档案与历史",
    desc: "用导入备份替换生辰档案、历史报告、收藏、复盘与提醒；仍保留本机 API Key。",
  },
];

export const SettingsExtraGroups: React.FC<Props> = ({
  group,
  settings,
  profileCount,
  onPatchSettings,
  onJumpProfiles,
  onArchiveImported,
}) => {
  const [copiedBackup, setCopiedBackup] = useState(false);
  const [downloadedBackup, setDownloadedBackup] = useState(false);
  const [importRawText, setImportRawText] = useState("");
  const [importStrategy, setImportStrategy] =
    useState<ArchiveImportStrategy>("merge_keep_local");
  const [importPreview, setImportPreview] = useState<ArchiveImportPreview | null>(null);
  const [importError, setImportError] = useState<string>("");
  const [importSuccess, setImportSuccess] = useState<string>("");
  const [showPasteBox, setShowPasteBox] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (group === "chart") {
    const useTst = settings.defaultUseTrueSolarTime !== false;
    return (
      <div className="space-y-3">
        <section className="rounded-2xl border border-line bg-obsidian p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-ink">默认真太阳时换算</h3>
              <p className="text-xs text-inkMuted mt-0.5">新增档案与排盘默认按出生地经度折算真太阳时</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={useTst}
              onClick={() => onPatchSettings({ defaultUseTrueSolarTime: !useTst })}
              className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold border btn-press ${
                useTst ? "bg-gold text-btnInk border-gold" : "bg-panel text-inkMuted border-line"
              }`}
            >
              {useTst ? "已开启" : "已关闭"}
            </button>
          </div>
        </section>
        <button
          type="button"
          onClick={onJumpProfiles}
          className="w-full min-h-[44px] rounded-2xl bg-obsidian border border-line text-xs font-semibold text-gold hover:border-gold btn-press"
        >
          管理生辰档案（当前 {profileCount} 份）
        </button>
      </div>
    );
  }

  if (group === "prompt") {
    const stance = settings.defaultPromptStance ?? "objective";
    const expr = settings.defaultPromptExpression ?? "plain";
    const depth = settings.defaultPromptDepth ?? "standard";
    const cite = settings.defaultCitationMode ?? "moderate";

    return (
      <div className="space-y-3">
        <p className="text-xs text-inkMuted bg-obsidian rounded-xl p-3 border border-line">
          此处偏好自动保存并仅影响提示词默认值，不会覆盖你的 AI 模型与 API Key 配置。
        </p>
        <div className="space-y-1.5">
          <div className="text-xs text-inkMuted">默认解读立场</div>
          <div className="grid grid-cols-3 gap-1.5">
            {STANCE_OPTIONS.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => onPatchSettings({ defaultPromptStance: o.id })}
                className={`min-h-[38px] rounded-xl text-xs border btn-press ${
                  stance === o.id ? "bg-gold/15 border-gold text-gold font-semibold" : "bg-obsidian border-line text-inkMuted"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <div className="text-xs text-inkMuted">默认表达方式</div>
          <div className="flex flex-wrap gap-1.5">
            {EXPRESSION_OPTIONS.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => onPatchSettings({ defaultPromptExpression: o.id })}
                className={`min-h-[36px] px-2.5 rounded-xl text-xs border btn-press ${
                  expr === o.id ? "bg-gold/15 border-gold text-gold font-semibold" : "bg-obsidian border-line text-inkMuted"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <div className="text-xs text-inkMuted">默认详细程度</div>
          <div className="grid grid-cols-4 gap-1.5">
            {DEPTH_OPTIONS.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => onPatchSettings({ defaultPromptDepth: o.id })}
                className={`min-h-[38px] rounded-xl text-xs border btn-press ${
                  depth === o.id ? "bg-gold/15 border-gold text-gold font-semibold" : "bg-obsidian border-line text-inkMuted"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-1.5">
          <div className="text-xs text-inkMuted">默认古籍引用策略</div>
          <div className="grid grid-cols-3 gap-1.5">
            {CITATION_MODE_OPTIONS.map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => onPatchSettings({ defaultCitationMode: o.id })}
                className={`min-h-[38px] rounded-xl text-xs border btn-press ${
                  cite === o.id ? "bg-gold/15 border-gold text-gold font-semibold" : "bg-obsidian border-line text-inkMuted"
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (group === "data") {
    const historyList = loadHistory();
    const historyCount = historyList.length;
    const crossCount = historyList.filter((h) => h.skillId === "cross-system").length;
    const favReportCount = loadFavoriteReports().length;
    const favSkillCount = loadFavoriteSkills().length;
    const reviewCount = loadReportReviews().length;
    const reminderCount = loadReviewReminders().filter((r) => r.state === "active").length;
    const tplCount = loadUserPromptTemplates().length;
    const bmCount = loadReaderBookmarks().length;
    const noteCount = loadReaderAnnotations().length;

    const handleCopyBackup = async () => {
      const json = exportArchiveBackupJson();
      try {
        await navigator.clipboard.writeText(json);
      } catch {
        const ta = document.createElement("textarea");
        ta.value = json;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      setCopiedBackup(true);
      window.setTimeout(() => setCopiedBackup(false), 1800);
    };

    const handleDownloadBackup = () => {
      const json = exportArchiveBackupJson();
      const blob = new Blob([json], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const dateTag = new Date().toISOString().slice(0, 10);
      a.href = url;
      a.download = `shushu-v5-archive-backup-${dateTag}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setDownloadedBackup(true);
      window.setTimeout(() => setDownloadedBackup(false), 2000);
    };

    const runPreview = (raw: string) => {
      setImportError("");
      setImportSuccess("");
      const res = previewArchiveImport(raw);
      if (!res.ok) {
        setImportPreview(null);
        setImportError(res.error);
        return;
      }
      setImportPreview(res);
    };

    const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        setImportRawText(text);
        runPreview(text);
      } catch {
        setImportPreview(null);
        setImportError("读取本地文件失败，请确认文件完整且为 UTF-8 JSON 格式。");
      } finally {
        e.target.value = "";
      }
    };

    const handleConfirmImport = () => {
      if (!importRawText.trim()) return;
      setImportError("");
      setImportSuccess("");
      const res = applyArchiveImport(importRawText, importStrategy);
      if (!res.ok) {
        setImportError(res.error || "导入失败，现有本机数据保持不变。");
        // 若发生回滚受阻，强制同步 UI 到本机真实存储状态
        if (res.rollbackFailed) {
          onArchiveImported?.();
        }
        return;
      }
      setImportPreview(null);
      setImportRawText("");
      const baseMsg = `已完成本地导入：生辰档案 ${res.appliedSummary?.profiles ?? 0} 份、事件报告 ${res.appliedSummary?.history ?? 0} 条、复盘记录 ${res.appliedSummary?.reviews ?? 0} 条、提醒 ${res.appliedSummary?.reminders ?? 0} 条。本机 API Key 未受影响。`;
      setImportSuccess(res.warning ? `${baseMsg}（提示：${res.warning}）` : baseMsg);
      onArchiveImported?.();
    };

    const pendingTx = getPendingArchiveTransactionState();
    const pendingOpLabel = getArchiveOperationLabel(pendingTx.journal?.operation);
    const handleRecoverJournal = () => {
      setImportError("");
      setImportSuccess("");
      const rec = recoverArchiveFromTransactionJournal();
      if (!rec.ok) {
        setImportError(rec.error || "事务日志恢复失败，请释放空间后重试。");
        return;
      }
      if (rec.recovered) {
        const msg = rec.warning
          ? `已从本地事务恢复日志完整还原操作前数据（${rec.warning}）。`
          : "已从本地事务恢复日志完整还原操作前本机数据。";
        setImportSuccess(msg);
        onArchiveImported?.();
      } else if (rec.cleanedCommittedJournal) {
        setImportSuccess("已清理上次已提交操作的残留事务日志，本机新数据安全保留未受影响。");
        onArchiveImported?.();
      }
    };

    return (
      <div className="space-y-3.5" data-testid="v5-s8-data-panel">
        {pendingTx.exists && (
          <div
            role="alert"
            data-testid="v5-s8-pending-journal-banner"
            className={`rounded-2xl border p-3 text-xs space-y-2 ${
              pendingTx.needsCleanupOnly
                ? "bg-amber-500/10 border-amber-500/40 text-ink"
                : "alert-danger"
            }`}
          >
            <div className="font-semibold">
              {pendingTx.needsCleanupOnly
                ? `检测到上次「${pendingOpLabel}」的残留已提交日志`
                : pendingTx.corrupted
                  ? "检测到损坏的本地事务恢复日志"
                  : `检测到未完成的「${pendingOpLabel}」事务恢复日志`}
            </div>
            <p className="text-[11px] leading-relaxed">
              {pendingTx.needsCleanupOnly
                ? "上次操作的数据已完整提交并保存，仅清理事务日志失败。重启与清理均不会回退新数据，点击下方按钮可重试清理残留日志。"
                : pendingTx.corrupted
                  ? "本地事务日志已损坏，系统已暂停新的档案写入以保护本机数据；请点击下方按钮清理异常日志。"
                  : "上次操作写入受阻且未能立即自动回滚，系统已保留操作前快照并锁定新的档案写入（防止覆盖日志或后续写入被旧快照回退）。请恢复存储空间或权限后点击下方按钮还原原状态。"}
            </p>
            <button
              type="button"
              data-testid="v5-s8-recover-journal-btn"
              onClick={handleRecoverJournal}
              className="min-h-[36px] px-3 rounded-xl bg-gold text-btnInk text-xs font-semibold btn-press"
            >
              {pendingTx.needsCleanupOnly
                ? "清理残留已提交日志"
                : pendingTx.corrupted
                  ? "清理损坏事务日志"
                  : "从事务日志恢复操作前状态"}
            </button>
          </div>
        )}
        {/* Local Data Overview */}
        <div className="rounded-2xl border border-line bg-obsidian p-3.5 space-y-2 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-gold">
            <Database className="w-4 h-4" />
            <span>本机事件档案概览（仅存本机，不自动上传）</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-inkMuted pt-1">
            <div>生辰档案：{profileCount} 份</div>
            <div>
              事件报告：{historyCount} 条（合参 {crossCount}）
            </div>
            <div>收藏报告 / 术数：{favReportCount} / {favSkillCount}</div>
            <div>复盘记录 / 提醒：{reviewCount} / {reminderCount}</div>
            <div>个人模板：{tplCount} 个</div>
            <div>古籍书签 / 批注：{bmCount} / {noteCount}</div>
          </div>
        </div>

        {/* Export Privacy Whitelist Notice */}
        <div
          data-testid="v5-s8-export-privacy-notice"
          className="rounded-2xl border border-gold/35 bg-obsidian p-3 text-[11px] text-inkMuted leading-relaxed space-y-1.5"
        >
          <div className="flex items-center gap-1.5 text-ink font-semibold">
            <ShieldAlert className="w-3.5 h-3.5 text-gold shrink-0" />
            <span>敏感内容与白名单导出说明</span>
          </div>
          <p>
            <strong className="text-ink">包含内容：</strong>
            生辰档案（姓名/出生时间/出生地）、普通与合参事件报告、报告与术数收藏、四类复盘与事实记录、本地提醒、古籍书签与模板。含个人隐私信息，请妥善保管导出文件。
          </p>
          <p>
            <strong className="text-[#2e7d47]">白名单严格排除：</strong>
            个人 API Key、AI 模型地址/配置，以及所有看相/盘面照片与 Base64 图像数据。
          </p>
        </div>

        {/* Export Actions */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            data-testid="v5-s8-export-download-btn"
            onClick={handleDownloadBackup}
            className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-2xl bg-gold text-btnInk text-xs font-semibold btn-press px-3"
          >
            {downloadedBackup ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
            <span>{downloadedBackup ? "已导出 JSON 文件" : "下载脱敏档案备份 (.json)"}</span>
          </button>
          <button
            type="button"
            data-testid="v5-s8-export-copy-btn"
            onClick={() => void handleCopyBackup()}
            className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-2xl bg-obsidian border border-gold/45 text-gold text-xs font-semibold btn-press px-3 hover:bg-gold/10"
          >
            {copiedBackup ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copiedBackup ? "已复制脱敏 JSON" : "复制脱敏备份 JSON"}</span>
          </button>
        </div>

        {/* Import Section */}
        <section className="rounded-2xl border border-line bg-obsidian p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
              <FileUp className="w-4 h-4 text-gold shrink-0" />
              <span>安全导入 V5 档案备份（纯本地校验）</span>
            </div>
            <button
              type="button"
              data-testid="v5-s8-toggle-paste-import"
              onClick={() => setShowPasteBox((v) => !v)}
              className="text-[11px] text-gold underline"
            >
              {showPasteBox ? "收起粘贴框" : "粘贴 JSON 导入"}
            </button>
          </div>

          <p className="text-[11px] text-inkMuted leading-relaxed">
            支持导入本机导出的 V5 备份文件。导入前自动校验版本、结构完整性与冲突；若文件损坏、版本不兼容或本机存储不足，自动拒绝或回滚，绝不覆盖你的本机 API Key。
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            data-testid="v5-s8-import-file-input"
            onChange={(e) => void handleFileSelected(e)}
            className="sr-only"
          />
          <button
            type="button"
            data-testid="v5-s8-pick-import-file-btn"
            onClick={() => fileInputRef.current?.click()}
            className="w-full min-h-[42px] rounded-xl bg-panel border border-line hover:border-gold text-xs font-semibold text-ink inline-flex items-center justify-center gap-1.5 btn-press"
          >
            <FileUp className="w-3.5 h-3.5 text-gold" />
            <span>选择本地备份文件 (.json)</span>
          </button>

          {showPasteBox && (
            <div className="space-y-2">
              <textarea
                data-testid="v5-s8-import-paste-input"
                rows={4}
                value={importRawText}
                onChange={(e) => {
                  setImportRawText(e.target.value);
                  setImportPreview(null);
                  setImportError("");
                  setImportSuccess("");
                }}
                placeholder="在此粘贴 V5 脱敏备份 JSON 文本…"
                className="w-full rounded-xl bg-panel border border-line p-2.5 text-xs text-ink font-mono outline-none focus:border-gold"
              />
              <button
                type="button"
                data-testid="v5-s8-import-preview-btn"
                disabled={!importRawText.trim()}
                onClick={() => runPreview(importRawText)}
                className="w-full min-h-[38px] rounded-xl bg-panel border border-gold/45 text-gold text-xs font-semibold disabled:opacity-45 btn-press"
              >
                校验并预览导入内容
              </button>
            </div>
          )}

          {importError && (
            <div
              role="alert"
              data-testid="v5-s8-import-error"
              className="rounded-xl alert-danger border p-2.5 text-[11px] leading-relaxed flex items-start gap-1.5"
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{importError}</span>
            </div>
          )}

          {importSuccess && (
            <div
              role="status"
              data-testid="v5-s8-import-success"
              className="rounded-xl bg-[#2e7d47]/12 border border-[#2e7d47]/35 text-[#2e7d47] p-2.5 text-[11px] leading-relaxed flex items-start gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{importSuccess}</span>
            </div>
          )}

          {importPreview && (
            <div
              data-testid="v5-s8-import-preview"
              className="rounded-xl bg-panel border border-gold/40 p-3 space-y-2.5 text-[11px]"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-gold">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>校验通过 · 待导入清单预览</span>
              </div>
              <div className="grid grid-cols-2 gap-1 text-inkMuted">
                <div>生辰档案：{importPreview.counts.profiles} 份</div>
                <div>
                  事件报告：{importPreview.counts.totalReports} 条（合参{" "}
                  {importPreview.counts.crossSystemReports}）
                </div>
                <div>收藏报告：{importPreview.counts.favoriteReports} 条</div>
                <div>收藏术数：{importPreview.counts.favoriteSkills} 项</div>
                <div>复盘记录：{importPreview.counts.reviews} 条</div>
                <div>本地提醒：{importPreview.counts.reminders} 条</div>
              </div>

              {importPreview.conflicts.totalConflicts > 0 && (
                <div
                  data-testid="v5-s8-import-conflicts"
                  className="rounded-lg bg-amber-500/10 border border-amber-500/35 px-2.5 py-1.5 text-ink"
                >
                  检测到 {importPreview.conflicts.totalConflicts} 项同 ID 冲突（档案{" "}
                  {importPreview.conflicts.profileIds.length} · 报告{" "}
                  {importPreview.conflicts.reportIds.length} · 复盘{" "}
                  {importPreview.conflicts.reviewReportIds.length} · 提醒{" "}
                  {importPreview.conflicts.reminderReportIds.length}），请选择下方处理策略：
                </div>
              )}

              {importPreview.strippedWarnings.length > 0 && (
                <div
                  data-testid="v5-s8-import-stripped-warnings"
                  className="rounded-lg bg-obsidian border border-line px-2.5 py-1.5 text-inkMuted space-y-0.5"
                >
                  {importPreview.strippedWarnings.map((w, i) => (
                    <div key={i}>• {w}</div>
                  ))}
                </div>
              )}

              <div className="space-y-1.5" role="radiogroup" aria-label="导入冲突处理策略">
                {IMPORT_STRATEGIES.map((st) => (
                  <label
                    key={st.id}
                    className={`flex items-start gap-2 rounded-lg border p-2 cursor-pointer ${
                      importStrategy === st.id
                        ? "border-gold bg-gold/10"
                        : "border-line bg-obsidian"
                    }`}
                  >
                    <input
                      type="radio"
                      name="v5-s8-import-strategy"
                      value={st.id}
                      checked={importStrategy === st.id}
                      onChange={() => setImportStrategy(st.id)}
                      className="mt-0.5"
                    />
                    <span className="min-w-0">
                      <span className="block font-semibold text-ink">{st.label}</span>
                      <span className="block text-[10px] text-inkMuted">{st.desc}</span>
                    </span>
                  </label>
                ))}
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  data-testid="v5-s8-import-confirm-btn"
                  onClick={handleConfirmImport}
                  className="flex-1 min-h-[40px] rounded-xl bg-gold text-btnInk text-xs font-semibold btn-press"
                >
                  确认本地导入
                </button>
                <button
                  type="button"
                  onClick={() => setImportPreview(null)}
                  className="min-h-[40px] px-3 rounded-xl bg-obsidian border border-line text-xs text-inkMuted"
                >
                  取消
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-line bg-obsidian p-4 space-y-2.5 text-xs text-inkMuted leading-relaxed">
      <div className="flex items-center gap-1.5 font-cn-serif font-bold text-sm text-gold">
        <Info className="w-4 h-4" />
        <span>术数口袋 V5 · 智能模式网页版（V5.0 RC1）</span>
      </div>
      <p>零后端纯网页架构：完整继承 V4.1.2（e3afc4e）41 套离线排盘/起卦引擎、KP 1–249 独立引擎、冷门术数藏经阁与双层出处检索，无需账号、无收费项、无平台额度与强制联网。</p>
      <p>隐私边界：API Key、问题草稿、生辰档案、历史报告、复盘反馈、本地提醒、古籍书签与批注均仅保存在当前浏览器本地（`shushu_v5_*` 独立命名空间，与旧版 V4 完全隔离）；看相原图仅在内存处理，绝不写入本地历史或导出文件。</p>
    </div>
  );
};
