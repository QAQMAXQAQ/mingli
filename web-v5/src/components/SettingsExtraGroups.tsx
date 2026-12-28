import React, { useState } from "react";
import { Check, Copy, Database, Info } from "lucide-react";
import {
  CITATION_MODE_OPTIONS,
  DEPTH_OPTIONS,
  EXPRESSION_OPTIONS,
  STANCE_OPTIONS,
} from "../services/promptWorkspaceUtils";
import {
  exportSanitizedBackupJson,
  loadHistory,
  loadReaderAnnotations,
  loadReaderBookmarks,
  loadUserPromptTemplates,
} from "../storage";
import type { AppSettings } from "../types";

interface Props {
  group: "chart" | "prompt" | "data" | "about";
  settings: AppSettings;
  profileCount: number;
  onPatchSettings: (patch: Partial<AppSettings>) => void;
  onJumpProfiles: () => void;
}

export const SettingsExtraGroups: React.FC<Props> = ({
  group,
  settings,
  profileCount,
  onPatchSettings,
  onJumpProfiles,
}) => {
  const [copiedBackup, setCopiedBackup] = useState(false);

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
    const historyCount = loadHistory().length;
    const tplCount = loadUserPromptTemplates().length;
    const bmCount = loadReaderBookmarks().length;
    const noteCount = loadReaderAnnotations().length;

    const handleCopyBackup = async () => {
      const json = exportSanitizedBackupJson();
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

    return (
      <div className="space-y-3">
        <div className="rounded-2xl border border-line bg-obsidian p-3.5 space-y-2 text-xs">
          <div className="flex items-center gap-1.5 font-semibold text-gold">
            <Database className="w-4 h-4" />
            <span>本机数据概览（仅存本机）</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-inkMuted pt-1">
            <div>生辰档案：{profileCount} 份</div>
            <div>历史报告：{historyCount} 条</div>
            <div>个人模板：{tplCount} 个</div>
            <div>古籍书签/批注：{bmCount} / {noteCount}</div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void handleCopyBackup()}
          className="w-full min-h-[44px] flex items-center justify-center gap-1.5 rounded-2xl bg-gold text-btnInk text-xs font-semibold btn-press"
        >
          {copiedBackup ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          <span>{copiedBackup ? "已复制脱敏 JSON 备份（不含 API Key）" : "复制本机脱敏数据备份（JSON）"}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-line bg-obsidian p-4 space-y-2.5 text-xs text-inkMuted leading-relaxed">
      <div className="flex items-center gap-1.5 font-cn-serif font-bold text-sm text-gold">
        <Info className="w-4 h-4" />
        <span>术数口袋 V5 · AI 术数导游网页版（v5.0.0 · S0–S1）</span>
      </div>
      <p>零后端纯网页架构：完整继承 V4.1.2（e3afc4e）41 套离线排盘/起卦引擎、KP 1–249 独立引擎、冷门术数藏经阁与双层出处检索，无需账号、无收费项、无平台额度与强制联网。</p>
      <p>隐私边界：API Key、问题草稿、生辰档案、历史报告、古籍书签与批注均仅保存在当前浏览器本地（`shushu_v5_*` 独立命名空间，与旧版 V4 完全隔离）；看相原图仅在内存处理，绝不写入本地历史。</p>
    </div>
  );
};
