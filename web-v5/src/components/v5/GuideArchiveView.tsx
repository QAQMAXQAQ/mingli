import React, { useState } from "react";
import {
  ChevronRight,
  History,
  Star,
  Trash2,
  User,
  UserPlus,
} from "lucide-react";
import { SKILL_CATALOG } from "../../registry/skillRegistry";
import { getModuleV5Meta } from "../../registry/moduleMetadataV5";
import type { BirthProfile, ReportSession, SkillMeta } from "../../types";

interface Props {
  profiles: BirthProfile[];
  activeProfileId: string;
  history: ReportSession[];
  favoriteSkills: string[];
  onSelectActiveProfile: (id: string) => void;
  onOpenProfilesModal: () => void;
  onOpenReport: (session: ReportSession) => void;
  onDeleteHistory: (id: string) => void;
  onOpenSkill: (skill: SkillMeta) => void;
  onToggleFavorite: (skillId: string) => void;
}

export const GuideArchiveView: React.FC<Props> = ({
  profiles,
  activeProfileId,
  history,
  favoriteSkills,
  onSelectActiveProfile,
  onOpenProfilesModal,
  onOpenReport,
  onDeleteHistory,
  onOpenSkill,
  onToggleFavorite,
}) => {
  const [section, setSection] = useState<"history" | "profiles" | "favorites">("history");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const favSkillObjects = favoriteSkills
    .map((id) => SKILL_CATALOG.find((s) => s.id === id))
    .filter((s): s is SkillMeta => Boolean(s));

  return (
    <div className="space-y-5 animate-fade-up" data-testid="v5-guide-archive">
      {/* Sub-tabs inside Archive */}
      <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="档案分类">
        <button
          type="button"
          role="tab"
          aria-selected={section === "history"}
          data-testid="v5-archive-tab-history"
          onClick={() => setSection("history")}
          className={`min-h-[42px] px-2.5 py-2 rounded-2xl text-xs font-semibold border btn-press flex items-center justify-center gap-1.5 ${
            section === "history"
              ? "bg-gold text-btnInk border-gold shadow-sm"
              : "bg-panel text-inkMuted border-line hover:text-ink"
          }`}
        >
          <History className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">历史 ({history.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === "profiles"}
          data-testid="v5-archive-tab-profiles"
          onClick={() => setSection("profiles")}
          className={`min-h-[42px] px-2.5 py-2 rounded-2xl text-xs font-semibold border btn-press flex items-center justify-center gap-1.5 ${
            section === "profiles"
              ? "bg-gold text-btnInk border-gold shadow-sm"
              : "bg-panel text-inkMuted border-line hover:text-ink"
          }`}
        >
          <User className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">生辰 ({profiles.length})</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === "favorites"}
          data-testid="v5-archive-tab-favorites"
          onClick={() => setSection("favorites")}
          className={`min-h-[42px] px-2.5 py-2 rounded-2xl text-xs font-semibold border btn-press flex items-center justify-center gap-1.5 ${
            section === "favorites"
              ? "bg-gold text-btnInk border-gold shadow-sm"
              : "bg-panel text-inkMuted border-line hover:text-ink"
          }`}
        >
          <Star className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">收藏 ({favSkillObjects.length})</span>
        </button>
      </div>

      {/* History List */}
      {section === "history" && (
        <section className="space-y-3" aria-label="历史问事记录">
          {history.length === 0 ? (
            <div
              data-testid="v5-archive-history-empty"
              className="rounded-2xl bg-panel border border-dashed border-line p-6 text-center text-xs text-inkMuted space-y-1.5"
            >
              <div className="font-semibold text-ink">暂无历史问事记录</div>
              <p>所有排盘与占卜记录仅保存在当前浏览器本地，不会自动上传。</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {history.map((item) => (
                <div
                  key={item.id}
                  data-testid={`v5-history-item-${item.id}`}
                  className="rounded-2xl bg-panel border border-line p-3.5 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onOpenReport(item)}
                    className="flex-1 text-left min-w-0 space-y-1"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-cn-serif text-sm font-bold text-gold truncate">
                        {item.skillName}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-obsidian border border-line text-inkMuted">
                        {item.aiInterpreted ? "已解读" : "已生成提示词"}
                      </span>
                    </div>
                    <div className="text-xs text-ink truncate">
                      {item.question || "综合排盘与分析"}
                    </div>
                    <div className="text-[11px] text-inkMuted">
                      {new Date(item.createdAt).toLocaleString()}
                    </div>
                  </button>

                  {confirmDeleteId === item.id ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteHistory(item.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[34px] px-2.5 rounded-lg alert-danger border text-xs font-semibold"
                      >
                        确认删除
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[34px] px-2 rounded-lg bg-obsidian border border-line text-xs text-inkMuted"
                      >
                        取消
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      aria-label={`删除历史记录 ${item.skillName}`}
                      onClick={() => setConfirmDeleteId(item.id)}
                      className="w-9 h-9 rounded-xl bg-obsidian border border-line text-inkMuted hover:text-danger flex items-center justify-center shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Birth Profiles */}
      {section === "profiles" && (
        <section className="space-y-3" aria-label="生辰档案">
          <div className="space-y-2.5">
            {profiles.map((p) => {
              const active = p.id === activeProfileId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectActiveProfile(p.id)}
                  className={`w-full text-left rounded-2xl border p-3.5 flex items-center justify-between gap-3 btn-press ${
                    active
                      ? "bg-gold/10 border-gold shadow-sm"
                      : "bg-panel border-line hover:border-gold/55"
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-cn-serif text-sm font-bold text-ink truncate">{p.name}</span>
                      <span className="text-[11px] text-inkMuted">
                        {p.gender === "male" ? "男" : "女"}
                      </span>
                      {active && (
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-gold text-btnInk font-semibold">
                          当前使用
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-inkMuted truncate">
                      {p.solar_date} {p.time_str} · {p.city}（{p.timezone}）
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-gold shrink-0" />
                </button>
              );
            })}
          </div>
          <button
            type="button"
            data-testid="v5-archive-manage-profiles"
            onClick={onOpenProfilesModal}
            className="w-full min-h-[44px] rounded-2xl bg-panel border border-gold/45 text-gold text-xs font-semibold flex items-center justify-center gap-1.5 btn-press hover:bg-gold/10"
          >
            <UserPlus className="w-4 h-4" />
            <span>新增或管理生辰档案</span>
          </button>
        </section>
      )}

      {/* Favorite Skills */}
      {section === "favorites" && (
        <section className="space-y-3" aria-label="收藏的术数">
          {favSkillObjects.length === 0 ? (
            <div
              data-testid="v5-archive-favorites-empty"
              className="rounded-2xl bg-panel border border-dashed border-line p-6 text-center text-xs text-inkMuted space-y-1.5"
            >
              <div className="font-semibold text-ink">暂未收藏常用术数</div>
              <p>可在「探索」页点亮星标，将高频使用的术数收藏到这里快速进入。</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {favSkillObjects.map((skill) => {
                const meta = getModuleV5Meta(skill.id);
                return (
                  <div
                    key={skill.id}
                    className="rounded-2xl bg-panel border border-line p-3.5 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenSkill(skill)}
                      className="flex-1 text-left min-w-0 space-y-1"
                    >
                      <div className="font-cn-serif text-sm font-bold text-ink truncate">
                        {skill.name}
                      </div>
                      <div className="text-xs text-inkMuted truncate">{meta.purpose}</div>
                    </button>
                    <button
                      type="button"
                      aria-label={`移除收藏 ${skill.name}`}
                      onClick={() => onToggleFavorite(skill.id)}
                      className="w-9 h-9 rounded-xl bg-gold/15 border border-gold text-gold flex items-center justify-center shrink-0"
                    >
                      <Star className="w-4 h-4 fill-current" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
