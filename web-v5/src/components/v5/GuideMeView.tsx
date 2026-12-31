import React, { useEffect, useState } from "react";
import {
  ChevronRight,
  Layers,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import type { SettingsGroup } from "../../screens/SettingsModal";
import type { AppSettings } from "../../types";
import {
  getOfflineCacheSnapshot,
  retryOfflineCachePreparation,
  subscribeOfflineCacheStatus,
  type OfflineCacheSnapshot,
} from "../../utils/offlineCache";

interface Props {
  settings: AppSettings;
  profileCount: number;
  historyCount: number;
  onOpenSettingsGroup: (group: SettingsGroup) => void;
  onSwitchToPro: () => void;
}

const ME_GROUPS: ReadonlyArray<{ id: SettingsGroup; label: string; desc: string }> = [
  { id: "appearance", label: "外观显示", desc: "主题、简繁中文与字号调节（二级菜单）" },
  { id: "chart", label: "排盘偏好", desc: "默认真太阳时换算与生辰档案" },
  { id: "prompt", label: "提示词偏好", desc: "解读立场、表达风格、深度与古籍引用" },
  { id: "ai", label: "AI 模型", desc: "个人 API Key、主模型与视觉模型（可选）" },
  { id: "data", label: "隐私与数据管理", desc: "本机数据概览与脱敏备份导出" },
  { id: "about", label: "关于 V5", desc: "版本信息、基线来源与离线说明" },
];

export const GuideMeView: React.FC<Props> = ({
  settings,
  profileCount,
  historyCount,
  onOpenSettingsGroup,
  onSwitchToPro,
}) => {
  const [offlineSnap, setOfflineSnap] = useState<OfflineCacheSnapshot>(() =>
    getOfflineCacheSnapshot()
  );

  useEffect(() => {
    setOfflineSnap(getOfflineCacheSnapshot());
    return subscribeOfflineCacheStatus(setOfflineSnap);
  }, []);

  const offlineStatusText =
    offlineSnap.status === "ready"
      ? `已就绪（${offlineSnap.version || "v5"} · ${offlineSnap.verifiedCount} 项核心资源已校验）`
      : offlineSnap.status === "failed"
        ? `缓存未就绪（${offlineSnap.lastError || "部分核心资源拉取失败"}）`
        : offlineSnap.status === "unsupported"
          ? "当前浏览器不支持离线缓存"
          : offlineSnap.status === "retrying"
            ? `重试缓存中（第 ${offlineSnap.attempts}/${offlineSnap.maxAttempts} 次）…`
            : "正在校验离线核心资源…";

  return (
    <div className="space-y-5 animate-fade-up" data-testid="v5-guide-me">
      {/* Local Privacy & Mode Overview Card */}
      <section className="rounded-3xl bg-panel border border-line p-4 sm:p-5 shadow-sm space-y-3.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-1.5 text-gold font-cn-serif font-bold text-base">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>本地离线网页版 · 无需登录</span>
            </div>
            <p className="text-xs text-inkMuted leading-relaxed">
              当前为 V5 智能模式（离线排盘 · 动态提示词 · 双通道）。所有档案（{profileCount} 份）、记录（{historyCount} 条）与个人密钥均仅存于当前浏览器 `shushu_v5_*` 空间。
            </p>
          </div>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-obsidian border border-line text-inkMuted shrink-0">
            V5.0 RC1
          </span>
        </div>

        <div
          className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line/70 text-xs"
          data-testid="v5-me-offline-status"
          data-status={offlineSnap.status}
        >
          <span className={offlineSnap.status === "failed" ? "text-cinnabar" : "text-inkMuted"}>
            离线核心缓存：{offlineStatusText}
          </span>
          {(offlineSnap.status === "failed" || offlineSnap.status === "ready") && (
            <button
              type="button"
              data-testid="v5-me-offline-retry"
              onClick={() => void retryOfflineCachePreparation()}
              className="min-h-[32px] px-2.5 py-1 rounded-lg bg-obsidian border border-line text-inkMuted hover:border-gold/50 hover:text-gold text-[11px] inline-flex items-center gap-1 btn-press"
            >
              <RefreshCw className="w-3 h-3" />
              <span>{offlineSnap.status === "failed" ? "重试缓存" : "重新校验"}</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line/70">
          <div className="text-xs text-inkMuted">
            内置 AI：{settings.llmApiKey ? `已配置（${settings.llmModel}）` : "未配置（离线排盘与复制可用）"}
          </div>
          <button
            type="button"
            data-testid="v5-me-switch-pro"
            onClick={onSwitchToPro}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-obsidian border border-gold/45 text-gold text-xs font-semibold inline-flex items-center gap-1.5 btn-press hover:bg-gold/10"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>切换至专业模式</span>
          </button>
        </div>
      </section>

      {/* Six Settings Groups (Font size lives strictly inside Settings -> Appearance submenu) */}
      <section className="space-y-2.5" aria-label="我的设置分组">
        <div className="flex items-center gap-2 px-0.5">
          <span className="w-1 h-4 rounded-full bg-gold" aria-hidden="true" />
          <h3 className="font-cn-serif text-sm font-bold tracking-wider text-ink">偏好与设置</h3>
        </div>

        <nav aria-label="我的设置菜单" className="space-y-2">
          {ME_GROUPS.map((g) => (
            <button
              key={g.id}
              type="button"
              data-testid={`v5-me-group-${g.id}`}
              onClick={() => onOpenSettingsGroup(g.id)}
              className="w-full flex items-center justify-between gap-3 rounded-2xl border border-line bg-panel px-4 py-3.5 text-left hover:border-gold/60 btn-press"
            >
              <div className="min-w-0">
                <div className="text-sm font-semibold text-ink">{g.label}</div>
                <div className="text-xs text-inkMuted mt-0.5 truncate">{g.desc}</div>
              </div>
              <ChevronRight className="w-4 h-4 text-inkMuted shrink-0" />
            </button>
          ))}
        </nav>
      </section>
    </div>
  );
};
