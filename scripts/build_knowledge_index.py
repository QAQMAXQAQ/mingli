"""
Build-time script: scan backend/skills/ (all 20 skills' SKILL.md and references/*.md)
and generate mobile/public/skills/knowledge_index.json for offline citation lookup
and smart prompt rule injection.
"""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SKILLS_SRC = ROOT / "backend" / "skills"
OUT_PATH = ROOT / "mobile" / "public" / "skills" / "knowledge_index.json"

VALID_SKILLS = [
    "bazi-ziwei", "mingyu", "liuyao-divination", "dayan-yijing", "lianshan-yi",
    "meihua-yishu", "xiaoliuren-divination", "qimen-forecast", "liuren-skill", "taiyi-skill",
    "vedic-calculator", "vedic-reader", "vedic-core", "vedic-career", "vedic-love",
    "vedic-prashna", "vedic-rectifier", "vedic-synastry", "tarot", "tenpai-kanxiang",
]

HEADING_RE = re.compile(r"^(#{2,3})\s+(.+?)\s*$")
TOKEN_RE = re.compile(r"[\u4e00-\u9fff]{2,6}|[A-Za-z][A-Za-z0-9_-]{2,}")


def extract_keywords(title: str, body: str) -> list[str]:
    seen: list[str] = []
    for text in (title, body[:400]):
        for tok in TOKEN_RE.findall(text):
            low = tok.lower()
            if low not in seen:
                seen.append(low)
            if len(seen) >= 16:
                return seen
    return seen


def split_markdown_sections(skill_id: str, rel_file: str, md_text: str) -> list[dict]:
    # Strip YAML frontmatter (--- ... ---) to avoid English metadata noise
    md_text = re.sub(r"^---\s*\n[\s\S]*?\n---\s*\n", "", md_text.lstrip())
    lines = md_text.splitlines()
    sections: list[tuple[str, list[str]]] = []
    cur_title = "核心规则总览"
    cur_buf: list[str] = []

    for line in lines:
        m = HEADING_RE.match(line)
        if m:
            if cur_buf:
                sections.append((cur_title, cur_buf))
            cur_title = m.group(2).strip().strip("#*` ")
            cur_buf = []
        else:
            cur_buf.append(line)
    if cur_buf:
        sections.append((cur_title, cur_buf))

    entries: list[dict] = []
    for idx, (title, buf) in enumerate(sections):
        content = "\n".join(buf).strip()
        if len(content) < 35:
            continue
        # Keep each entry compact for fast mobile offline search
        trimmed = content[:1100] + ("…" if len(content) > 1100 else "")
        summary_lines = [l.strip() for l in content.splitlines() if l.strip() and not l.strip().startswith("#")]
        summary = (summary_lines[0] if summary_lines else title)[:120]
        entries.append(
            {
                "id": f"{skill_id}:{rel_file}:{idx}",
                "skill_id": skill_id,
                "source_file": rel_file,
                "section_title": title[:60],
                "keywords": extract_keywords(title, trimmed),
                "summary": summary,
                "content": trimmed,
            }
        )
    return entries


def collect_md_files(skill_dir: Path) -> list[Path]:
    files: list[Path] = []
    for p in sorted(skill_dir.rglob("*.md")):
        parts = set(p.parts)
        if any(skip in parts for skip in ("node_modules", ".git", "experiments", "tests", "plugin")):
            continue
        if p.name.lower() in ("readme.md", "readme.en.md", "changelog.md", "artwork.md"):
            continue
        files.append(p)
    return files


def main() -> None:
    all_entries: list[dict] = []
    per_skill_limit = 32  # Keep mobile bundle snappy (~400-700 KB)

    for skill_id in VALID_SKILLS:
        sdir = SKILLS_SRC / skill_id
        if not sdir.exists():
            continue
        skill_entries: list[dict] = []
        for md_file in collect_md_files(sdir):
            rel = md_file.relative_to(sdir).as_posix()
            text = md_file.read_text(encoding="utf-8", errors="replace")
            skill_entries.extend(split_markdown_sections(skill_id, rel, text))
            if len(skill_entries) >= per_skill_limit:
                break
        all_entries.extend(skill_entries[:per_skill_limit])

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(all_entries, ensure_ascii=False), encoding="utf-8")
    size_kb = OUT_PATH.stat().st_size / 1024
    print(f"KNOWLEDGE_INDEX_BUILT: {len(all_entries)} entries across {len(VALID_SKILLS)} skills ({size_kb:.1f} KB)")


if __name__ == "__main__":
    main()
