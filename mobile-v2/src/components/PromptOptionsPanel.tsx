import React, { useState } from "react";
import { AlertTriangle, BookmarkPlus, Trash2 } from "lucide-react";
import {
  CITATION_MODE_OPTIONS,
  DEPTH_OPTIONS,
  detectPromptOptionConflict,
  EXPRESSION_OPTIONS,
  STANCE_OPTIONS,
} from "../services/promptWorkspaceUtils";
import type {
  ClassicCitationMode,
  PromptDepth,
  PromptExpression,
  PromptStance,
  UserPromptTemplate,
} from "../types";

interface Props {
  stance: PromptStance;
  expression: PromptExpression;
  depth: PromptDepth;
  citationMode: ClassicCitationMode;
  availableDirections: string[];
  selectedDirections: string[];
  templates: UserPromptTemplate[];
  onChangeStance: (v: PromptStance) => void;
  onChangeExpression: (v: PromptExpression) => void;
  onChangeDepth: (v: PromptDepth) => void;
  onChangeCitationMode: (v: ClassicCitationMode) => void;
  onChangeDirections: (next: string[]) => void;
  onResetDirections: () => void;
  onSaveTemplate: (name: string) => void;
  onApplyTemplate: (tpl: UserPromptTemplate) => void;
  onDeleteTemplate: (id: string) => void;
}

export const PromptOptionsPanel: React.FC<Props> = ({
  stance,
  expression,
  depth,
  citationMode,
  availableDirections,
  selectedDirections,
  templates,
  onChangeStance,
  onChangeExpression,
  onChangeDepth,
  onChangeCitationMode,
  onChangeDirections,
  onResetDirections,
  onSaveTemplate,
  onApplyTemplate,
  onDeleteTemplate,
}) => {
  const [tplName, setTplName] = useState("");
  const conflictMsg = detectPromptOptionConflict(expression, citationMode);

  const toggleDir = (dir: string) => {
    onChangeDirections(
      selectedDirections.includes(dir)
        ? selectedDirections.filter((d) => d !== dir)
        : [...selectedDirections, dir]
    );
  };

  return (
    <div className="space-y-3.5">
      {/* U04: 独立解读立场 */}
      <div className="space-y-1.5">
        <div className="text-xs font-medium text-inkMuted">解读立场（单选）</div>
        <div className="grid grid-cols-3 gap-1.5">
          {STANCE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeStance(opt.id)}
              className={`min-h-[40px] px-2 py-1.5 rounded-xl text-xs border btn-press ${
                stance === opt.id
                  ? "border-gold bg-gold/15 text-gold font-semibold"
                  : "border-line bg-panel text-inkMuted"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* U04: 独立表达方式 */}
      <div className="space-y-1.5">
        <div className="text-xs font-medium text-inkMuted">表达方式（与立场独立生效）</div>
        <div className="flex flex-wrap gap-1.5">
          {EXPRESSION_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeExpression(opt.id)}
              className={`min-h-[38px] px-2.5 py-1 rounded-xl text-xs border btn-press ${
                expression === opt.id
                  ? "border-gold bg-gold/15 text-gold font-semibold"
                  : "border-line bg-panel text-inkMuted"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* U06: 四档详细程度 */}
      <div className="space-y-1.5">
        <div className="text-xs font-medium text-inkMuted">详细程度（四档）</div>
        <div className="grid grid-cols-4 gap-1.5">
          {DEPTH_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeDepth(opt.id)}
              className={`min-h-[40px] px-1.5 py-1.5 rounded-xl text-xs border btn-press ${
                depth === opt.id
                  ? "border-gold bg-gold/15 text-gold font-semibold"
                  : "border-line bg-panel text-inkMuted"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* 古籍引用模式 + 冲突提示 */}
      <div className="space-y-1.5">
        <div className="text-xs font-medium text-inkMuted">古籍引用策略</div>
        <div className="grid grid-cols-3 gap-1.5">
          {CITATION_MODE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeCitationMode(opt.id)}
              className={`min-h-[40px] px-2 py-1.5 rounded-xl text-xs border btn-press ${
                citationMode === opt.id
                  ? "border-gold bg-gold/15 text-gold font-semibold"
                  : "border-line bg-panel text-inkMuted"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
        {conflictMsg && (
          <div role="alert" className="rounded-xl border p-2.5 text-xs alert-danger flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{conflictMsg}</span>
          </div>
        )}
      </div>

      {/* U05: 专属分析方向多选 */}
      {availableDirections.length > 0 && (
        <div className="space-y-2 rounded-2xl bg-panel border border-line p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink">
              分析方向（多选 · 已选 {selectedDirections.length}/{availableDirections.length}）
            </span>
            <div className="flex items-center gap-1.5 text-[11px]">
              <button type="button" onClick={() => onChangeDirections([...availableDirections])} className="text-gold underline">
                全选
              </button>
              <button type="button" onClick={() => onChangeDirections([])} className="text-inkMuted underline">
                清空
              </button>
              <button type="button" onClick={onResetDirections} className="text-inkMuted underline">
                恢复默认
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {availableDirections.map((dir) => {
              const active = selectedDirections.includes(dir);
              return (
                <button
                  key={dir}
                  type="button"
                  onClick={() => toggleDir(dir)}
                  className={`min-h-[36px] px-2.5 py-1 rounded-xl text-xs border btn-press ${
                    active ? "border-gold bg-gold/15 text-gold font-medium" : "border-line bg-obsidian text-inkMuted"
                  }`}
                >
                  {dir}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* U08: 个人模板 */}
      <div className="space-y-2 rounded-2xl bg-panel border border-line p-3">
        <div className="text-xs font-medium text-inkMuted">个人偏好模板</div>
        <div className="flex items-center gap-1.5">
          <input
            value={tplName}
            onChange={(e) => setTplName(e.target.value)}
            placeholder="模板名（如：只讲缺点+古籍溯源）"
            className="flex-1 min-w-0 min-h-[38px] rounded-xl bg-obsidian border border-line px-2.5 py-1.5 text-xs text-ink outline-none focus:border-gold"
          />
          <button
            type="button"
            disabled={!tplName.trim()}
            onClick={() => {
              if (!tplName.trim()) return;
              onSaveTemplate(tplName.trim());
              setTplName("");
            }}
            className="min-h-[38px] px-2.5 rounded-xl bg-gold text-btnInk text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-45 shrink-0 btn-press"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            存模板
          </button>
        </div>
        {templates.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {templates.map((tpl) => (
              <div key={tpl.id} className="inline-flex items-center rounded-xl bg-obsidian border border-line overflow-hidden">
                <button
                  type="button"
                  onClick={() => onApplyTemplate(tpl)}
                  className="px-2.5 py-1.5 text-xs text-ink hover:text-gold"
                >
                  {tpl.name}
                </button>
                <button
                  type="button"
                  aria-label={`删除模板 ${tpl.name}`}
                  onClick={() => onDeleteTemplate(tpl.id)}
                  className="px-1.5 py-1.5 text-inkMuted hover:text-[var(--danger)] border-l border-line"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
