from __future__ import annotations

from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

from app.config import BACKEND_DIR

SKILLS_DIR = BACKEND_DIR / "skills"


@dataclass(frozen=True)
class SkillSpec:
    id: str
    name: str
    category: str
    category_label: str
    ui_template: str
    description: str
    skill_md_rel: str
    form_fields: list[str] = field(default_factory=list)
    sub_options: list[str] = field(default_factory=list)


SKILL_CATALOG: list[SkillSpec] = [
    # 1. 中式命理与综合 (2)
    SkillSpec(
        id="bazi-ziwei",
        name="八字 + 紫微综合排盘",
        category="chart",
        category_label="命理综合",
        ui_template="chart",
        description="真太阳时四柱八字与紫微斗数十二宫联合排盘，支持三方四正、六吉六煞、生年四化与纯挑短板模式。",
        skill_md_rel="bazi-ziwei/SKILL.md",
        form_fields=["solar_date", "time_str", "longitude", "gender", "question", "tone"],
    ),
    SkillSpec(
        id="mingyu",
        name="命宇综合（48 项术数）",
        category="chart",
        category_label="命理综合",
        ui_template="chart",
        description="涵盖西洋占星、宿曜、人类图、玛雅历、卢恩符文、风水择日与黄历等 48 项跨体系分析。",
        skill_md_rel="mingyu/skills/mingyu/SKILL.md",
        form_fields=["solar_date", "time_str", "longitude", "gender", "subsystem", "question", "tone"],
        sub_options=[
            "西洋占星", "宿曜星占", "人类图", "玛雅历", "卢恩符文",
            "奇门择日", "居家风水", "老黄历择吉", "姓名学分析", "综合命理",
        ],
    ),
    # 2. 周易与三式占卜 (8)
    SkillSpec(
        id="liuyao-divination",
        name="六爻纳甲占卜",
        category="divination",
        category_label="周易三式",
        ui_template="divination",
        description="确定性三币摇卦 + 四柱干支 + 世应六亲伏神完整排盘。",
        skill_md_rel="liuyao-divination/SKILL.md",
        form_fields=["question", "intent", "manual_input", "tone"],
        sub_options=["通用", "求财", "官运", "学业", "感情", "健康", "出行", "失物", "词讼", "天气"],
    ),
    SkillSpec(
        id="dayan-yijing",
        name="大衍筮法（周易十八变）",
        category="divination",
        category_label="周易三式",
        ui_template="divination",
        description="严格模拟《系辞》大衍之数五十、十八变成卦，支持真随机或手动六爻值。",
        skill_md_rel="dayan-yijing/SKILL.md",
        form_fields=["question", "manual_input", "tone"],
    ),
    SkillSpec(
        id="lianshan-yi",
        name="连山易（艮首古易）",
        category="divination",
        category_label="周易三式",
        ui_template="divination",
        description="以艮山为首的古易推演体系，侧重阶段停顿、根基与转折势能。",
        skill_md_rel="lianshan-yi/SKILL.md",
        form_fields=["question", "manual_input", "tone"],
    ),
    SkillSpec(
        id="meihua-yishu",
        name="梅花易数",
        category="divination",
        category_label="周易三式",
        ui_template="divination",
        description="支持当前时间起卦、报数起卦（如 6,8,9）与体用生克速断。",
        skill_md_rel="meihua-yishu/SKILL.md",
        form_fields=["question", "cast_mode", "manual_input", "tone"],
        sub_options=["time", "time-shichen", "num"],
    ),
    SkillSpec(
        id="xiaoliuren-divination",
        name="小六壬速占",
        category="divination",
        category_label="周易三式",
        ui_template="divination",
        description="大安、留连、速喜、赤口、小吉、空亡六宫掌诀，支持时间或三数速占。",
        skill_md_rel="xiaoliuren-divination/SKILL.md",
        form_fields=["question", "manual_input", "tone"],
    ),
    SkillSpec(
        id="qimen-forecast",
        name="奇门遁甲（时家奇门）",
        category="divination",
        category_label="周易三式",
        ui_template="divination",
        description="确定性阴遁/阳遁起局，排布地盘、天盘、八门、九星、八神，适合择策与趋避。",
        skill_md_rel="qimen-forecast/SKILL.md",
        form_fields=["question", "date", "time", "purpose", "tone"],
        sub_options=["综合", "事业", "财运", "感情", "合作", "出行", "健康"],
    ),
    SkillSpec(
        id="liuren-skill",
        name="大六壬（三传四课）",
        category="divination",
        category_label="周易三式",
        ui_template="divination",
        description="月将加时排天地盘、四课、三传、十二天将、九宗门与核心神煞。",
        skill_md_rel="liuren-skill/SKILL.md",
        form_fields=["question", "date", "time", "tone"],
    ),
    SkillSpec(
        id="taiyi-skill",
        name="太乙神数（大势推演）",
        category="divination",
        category_label="周易三式",
        ui_template="divination",
        description="太乙积年、十六神将、主客算与九宫宏观大势推演。",
        skill_md_rel="taiyi-skill/SKILL.md",
        form_fields=["question", "year", "tone"],
    ),
    # 3. 印度吠陀占星全套 (8)
    SkillSpec(
        id="vedic-calculator",
        name="吠陀星盘计算器（Jyotish）",
        category="vedic",
        category_label="吠陀占星",
        ui_template="vedic",
        description="生成恒星黄道（Lahiri Ayanamsa）D1/D9 星盘、Nakshatra 与 Vimshottari 大运结构数据。",
        skill_md_rel="vedic-calculator/SKILL.md",
        form_fields=["solar_date", "time_str", "latitude", "longitude", "timezone", "question", "tone"],
    ),
    SkillSpec(
        id="vedic-reader",
        name="吠陀星盘识图 / PDF 解析",
        category="vedic",
        category_label="吠陀占星",
        ui_template="vedic",
        description="上传外部软件导出的吠陀星盘截图或报告，提取结构化星盘数据供后续模块分析。",
        skill_md_rel="vedic-reader/SKILL.md",
        form_fields=["file", "question", "tone"],
    ),
    SkillSpec(
        id="vedic-core",
        name="吠陀本命核心分析",
        category="vedic",
        category_label="吠陀占星",
        ui_template="vedic",
        description="结合 D1/D9、行星尊贵度与主次大运进行全盘性格与人生主线解读。",
        skill_md_rel="vedic-core/SKILL.md",
        form_fields=["solar_date", "time_str", "latitude", "longitude", "timezone", "question", "tone"],
    ),
    SkillSpec(
        id="vedic-career",
        name="吠陀事业与财富专题",
        category="vedic",
        category_label="吠陀占星",
        ui_template="vedic",
        description="聚焦第 10 宫、D10 事业盘与财帛宫，剖析职业路径与财富窗口。",
        skill_md_rel="vedic-career/SKILL.md",
        form_fields=["solar_date", "time_str", "latitude", "longitude", "timezone", "question", "tone"],
    ),
    SkillSpec(
        id="vedic-love",
        name="吠陀感情与婚姻专题",
        category="vedic",
        category_label="吠陀占星",
        ui_template="vedic",
        description="聚焦第 7 宫、金星/木星与 D9 婚姻盘，分析伴侣特质与情感节点。",
        skill_md_rel="vedic-love/SKILL.md",
        form_fields=["solar_date", "time_str", "latitude", "longitude", "timezone", "question", "tone"],
    ),
    SkillSpec(
        id="vedic-prashna",
        name="吠陀卜卦（Prashna）",
        category="vedic",
        category_label="吠陀占星",
        ui_template="vedic",
        description="以起问当下天象起卜卦盘，针对具体事件给出时机与成败研判。",
        skill_md_rel="vedic-prashna/SKILL.md",
        form_fields=["question", "latitude", "longitude", "timezone", "tone"],
    ),
    SkillSpec(
        id="vedic-rectifier",
        name="吠陀生时校准（BTR）",
        category="vedic",
        category_label="吠陀占星",
        ui_template="vedic",
        description="结合过往重大人生事件时间线，反推并校准模糊出生时间。",
        skill_md_rel="vedic-rectifier/SKILL.md",
        form_fields=["solar_date", "time_str", "latitude", "longitude", "timezone", "life_events", "tone"],
    ),
    SkillSpec(
        id="vedic-synastry",
        name="吠陀双人合盘（Synastry）",
        category="vedic",
        category_label="吠陀占星",
        ui_template="vedic",
        description="对比双方月亮星宿（Ashtakoot）与行星相位，评估关系契合度与磨合点。",
        skill_md_rel="vedic-synastry/SKILL.md",
        form_fields=["person_a", "person_b", "question", "tone"],
    ),
    # 4. 塔罗牌阵 (1)
    SkillSpec(
        id="tarot",
        name="塔罗抽牌与高清合图",
        category="tarot",
        category_label="塔罗",
        ui_template="tarot",
        description="内置 78 张韦特塔罗原图，支持单牌/三牌/钻石/月亮/马蹄/凯尔特十字及洗牌自选校验翻牌。",
        skill_md_rel="tarot/SKILL.md",
        form_fields=["spread", "question", "mode", "tone"],
        sub_options=["single", "three", "diamond", "moon", "horseshoe", "celtic"],
    ),
    # 5. 视觉相术 (1)
    SkillSpec(
        id="tenpai-kanxiang",
        name="AI 拍照看相（面/手/骨/体）",
        category="kanxiang",
        category_label="相术",
        ui_template="kanxiang",
        description="照片全程内存处理不落盘，多模态坐标识别 + Pillow 左右分栏防重叠原图引线标注。",
        skill_md_rel="tenpai-kanxiang/skills/tenpai-kanxiang/SKILL.md",
        form_fields=["type", "images", "focus", "tone"],
        sub_options=["face", "palm_left", "palm_right", "palm_both", "guxiang", "tixiang"],
    ),
]

SKILL_MAP: dict[str, SkillSpec] = {s.id: s for s in SKILL_CATALOG}


def list_skills_metadata() -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    for spec in SKILL_CATALOG:
        md_path = SKILLS_DIR / spec.skill_md_rel
        data = asdict(spec)
        data["ready"] = md_path.exists()
        data.pop("skill_md_rel", None)
        items.append(data)
    return items


def load_skill_prompt(
    skill_id: str,
    extra_ref_rels: list[str] | None = None,
    tone: str = "balanced",
    max_chars: int = 22000,
) -> str:
    """Strictly load ONLY the requested skill's SKILL.md and optional reference files."""
    spec = SKILL_MAP.get(skill_id)
    parts: list[str] = []

    if spec:
        md_path = SKILLS_DIR / spec.skill_md_rel
        if md_path.exists():
            parts.append(md_path.read_text(encoding="utf-8", errors="replace"))

    for rel in extra_ref_rels or []:
        ref_path = SKILLS_DIR / rel
        if ref_path.exists():
            parts.append(f"\n---\n# 参考规则 ({ref_path.name})\n" + ref_path.read_text(encoding="utf-8", errors="replace"))

    combined = "\n".join(parts)
    if len(combined) > max_chars:
        combined = combined[:max_chars] + "\n\n[规则文档已按上下文上限截断，请严格基于已提供的确定性盘面数据客观解读。]"

    tone_block = get_tone_instruction(tone)
    return (
        f"{combined}\n\n"
        "---\n"
        "【系统硬性约束】\n"
        "1. 严禁篡改或编造确定性脚本算出的排盘、干支、星曜、卦象或抽牌结果。\n"
        "2. 保持客观克制，不做医疗、法律或绝对化宿命断言，文末注明仅供传统文化与自我观察参考。\n"
        f"{tone_block}"
    )


def get_tone_instruction(tone: str) -> str:
    if tone in ("brutal_honest", "audit_flaws"):
        return (
            "3. 【纯挑短板不画饼模式】：跳过客套夸奖与心灵鸡汤，直击盘面/卦象中 4–6 条最容易导致决策失误、"
            "内耗、人际摩擦或财务漏洞的结构性短板（每条必须给出盘面依据），并配一条可落地的现实防呆对策。"
        )
    return "3. 【平衡客观模式】：先客观呈现结构特征与优势，再如实指出潜在短板与风险，给出务实可执行的行动建议。"
