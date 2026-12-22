import React, { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { BookOpen, ChevronDown, ChevronUp, X } from "lucide-react";
import type { KnowledgeEntry } from "../services/knowledgeIndex";

interface Props {
  title: string;
  entries: KnowledgeEntry[];
  onClose: () => void;
}

export const KnowledgeCitationSheet: React.FC<Props> = ({ title, entries, onClose }) => {
  const [expandedId, setExpandedId] = useState<string>(entries[0]?.id || "");

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4">
      <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-panel border border-line p-5 shadow-2xl">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <BookOpen className="w-4 h-4 text-gold shrink-0" />
            <h2 className="text-sm font-semibold text-ink truncate">{title}</h2>
          </div>
          <button onClick={onClose} className="p-1 text-inkMuted hover:text-ink">
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-[11px] text-inkMuted mb-3">
          以下内容检索自手机本地内置的 20-Skill 知识库原文（100% 离线可查）。
        </p>

        {entries.length === 0 ? (
          <div className="py-10 text-center text-xs text-inkMuted">
            未在本地知识库中检索到完全匹配的条目。
          </div>
        ) : (
          <div className="space-y-2.5">
            {entries.map((entry) => {
              const isOpen = expandedId === entry.id;
              return (
                <div key={entry.id} className="rounded-xl bg-obsidian border border-line overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? "" : entry.id)}
                    className="w-full text-left p-3 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-ink">{entry.section_title}</div>
                      <div className="text-[10px] text-gold mt-0.5 font-mono truncate">
                        出处：{entry.skill_id} / {entry.source_file} §{entry.section_title}
                      </div>
                      {!isOpen && (
                        <div className="text-[11px] text-inkMuted mt-1 line-clamp-2">{entry.summary}</div>
                      )}
                    </div>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-inkMuted shrink-0 mt-0.5" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-inkMuted shrink-0 mt-0.5" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-3 pb-3 pt-1 border-t border-line markdown-body text-xs">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{entry.content}</ReactMarkdown>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
