import React, { useState } from "react";
import { ArrowLeft, Check, Copy, Sparkles } from "lucide-react";
import type { ReportSession, ToneMode } from "../types";

interface FortuneLot {
  num: number;
  level: "上上签" | "上吉" | "中吉" | "中平" | "下下签";
  title: string;
  poem: string[];
  meaning: string;
  advice: string;
  classicSource: string;
}

const LOTS: FortuneLot[] = [
  { num: 1, level: "上上签", title: "钟离成道 · 乾元启运", poem: ["开天辟地作良缘", "吉日良时万物全", "若得此签非小可", "人行忠正帝王宣"], meaning: "万象更新、格局大开之象，所谋正道之事得天时与贵人相助。", advice: "宜果断启动核心计划，守正笃行，切忌犹豫错失窗口。", classicSource: "观音灵签·第一签" },
  { num: 8, level: "上上签", title: "裴度还带 · 厚德载福", poem: ["茂林松柏正兴旺", "雨雪风霜总莫为", "异日忽然成大用", "功名成就栋梁材"], meaning: "根基稳固、经得起考验，前期积累将在关键节点厚积薄发。", advice: "继续深耕主业与口碑，近期阻力只是试金石，稳步推进必成。", classicSource: "观音灵签·第八签" },
  { num: 15, level: "中平", title: "苏秦得志 · 先难后易", poem: ["行人怨日气难吞", "忽有灾事勿近前", "鸟破林巢无所宿", "可寻深处稳安身"], meaning: "当前节奏略急躁，外部环境尚有变数，不宜硬碰硬。", advice: "先稳住基本盘、收敛锋芒，避开情绪化争执，静待时机明朗。", classicSource: "观音灵签·第十五签" },
  { num: 22, level: "上吉", title: "六郎逢救 · 旱苗得雨", poem: ["旱时田里皆枯槁", "谢天甘露落淋淋", "花果草木皆润泽", "始知一雨值千金"], meaning: "久滞之局迎来转机，外部资源、资金或关键人物即将到位。", advice: "主动对接可合作对象，顺势承接新机会，不必再困于旧愁。", classicSource: "观音灵签·第二十二签" },
  { num: 36, level: "上吉", title: "湘子遇宾 · 拨云见日", poem: ["目前病讼不须忧", "实地资财尽可求", "恰好系猿今脱锁", "得归仙洞去来游"], meaning: "束缚与顾虑正在解除，思路豁然开朗，适合务实求财与推进项目。", advice: "甩掉不必要的心理包袱，聚焦能落地见效的 1–2 件事。", classicSource: "观音灵签·第三十六签" },
  { num: 49, level: "中平", title: "王祥求鲤 · 静守待变", poem: ["天寒地冻水成冰", "何须贪吝取功名", "只好守己静处坐", "待叶舒时自然明"], meaning: "时机未至，强求易耗心力；目前重在蓄势与打磨内功。", advice: "放缓扩张节奏，多做复盘、学习与流程梳理，切忌盲目跟风投入。", classicSource: "观音灵签·第四十九签" },
  { num: 66, level: "下下签", title: "霸王被困 · 戒急防损", poem: ["路险马行多失足", "兵微将寡势难全", "不如退步回头看", "留得青山在眼前"], meaning: "风险大于收益之象，若孤注一掷易损精力与财物。", advice: "立刻设好止损线，暂缓高风险决定，先核实信息与退路再行动。", classicSource: "观音灵签·第六十六签" },
  { num: 78, level: "上上签", title: "临潼救驾 · 冰炭相济", poem: ["冷水来浇白雪洋", "不寒不热自温凉", "要行天下无他事", "惟有中藏一艺强"], meaning: "刚柔并济、以专业立身之象，凭借核心硬实力可稳步突围。", advice: "把注意力放在不可替代的核心能力上，顺势合作双赢。", classicSource: "观音灵签·第七十八签" },
  { num: 88, level: "中吉", title: "庞洪畏包公 · 虚惊无碍", poem: ["木为一虎在当门", "须是有威不害人", "分明说是无防事", "忧恼何须自苦心"], meaning: "看似压力重重，实则多为虚惊或纸老虎，稳住阵脚即可化解。", advice: "别被表面噪音吓住，按事实和规则逐项拆解，问题自然迎刃而解。", classicSource: "观音灵签·第八十八签" },
  { num: 99, level: "上吉", title: "陶三春挂帅 · 终成正果", poem: ["等闲骑马着鞭来", "半有忧危半有财", "似火方烧头上屋", "天教一雨荡殃灾"], meaning: "先有波折压力，终得化解与实利，关键在于临危不乱。", advice: "直面眼前的难点，妥善沟通协同，越过此坎便是新阶段。", classicSource: "观音灵签·第九十九签" },
];

interface Props {
  defaultTone: ToneMode;
  onBack: () => void;
  onOpenReport: (session: ReportSession) => void;
}

export const QiuqianScreen: React.FC<Props> = ({ defaultTone, onBack, onOpenReport }) => {
  const [question, setQuestion] = useState("");
  const [shaking, setShaking] = useState(false);
  const [lot, setLot] = useState<FortuneLot | null>(null);
  const [copied, setCopied] = useState(false);

  const handleShake = () => {
    if (shaking) return;
    setLot(null);
    setShaking(true);
    setTimeout(() => {
      const rand = new Uint32Array(1);
      crypto.getRandomValues(rand);
      const picked = LOTS[rand[0] % LOTS.length];
      setLot(picked);
      setShaking(false);
    }, 1150);
  };

  const handleCopyLot = async () => {
    if (!lot) return;
    const text = `【${lot.classicSource} · ${lot.level}】${lot.title}\n所问：${question || "今日指引"}\n签诗：${lot.poem.join("，")}\n圣意：${lot.meaning}\n建议：${lot.advice}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // ignore
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDeepAi = () => {
    if (!lot) return;
    onOpenReport({
      id: `lot_${Date.now()}`,
      createdAt: new Date().toISOString(),
      skillId: "dayan-yijing",
      skillName: `灵签求签 · 第${lot.num}签（${lot.level}）`,
      tone: defaultTone,
      question: question.trim() || "请结合此签诗与当下流日做深度解签",
      contextJson: {
        lot_number: lot.num,
        level: lot.level,
        title: lot.title,
        poem: lot.poem.join(" / "),
        meaning: lot.meaning,
        classic: lot.classicSource,
      },
      readingMarkdown: `## ${lot.classicSource} · ${lot.level}\n### ${lot.title}\n\n> ${lot.poem.join("  \n> ")}\n\n- **签意解析**：${lot.meaning}\n- **行动建议**：${lot.advice}`,
      aiInterpreted: false,
      imagesBase64: [],
      history: [],
    });
  };

  return (
    <div className="min-h-screen bg-obsidian pb-20 animate-page-enter">
      <header className="sticky top-0 z-10 flex items-center gap-3 bg-obsidian/95 backdrop-blur border-b border-line px-4 py-3.5">
        <button onClick={onBack} className="p-2 rounded-xl bg-panel border border-line text-ink btn-press">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div>
          <h1 className="text-base font-bold text-ink">诚心摇签 · 离线灵签</h1>
          <p className="text-xs text-inkMuted">密码学真随机 · 零联网秒出签诗与解签</p>
        </div>
      </header>

      <div className="p-4 max-w-lg mx-auto space-y-5">
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="心中默念所求之事（如：近期工作/情感/抉择）"
          className="w-full rounded-2xl bg-panel border border-line px-4 py-3.5 text-sm text-ink outline-none focus:border-gold shadow-sm"
        />

        {/* Animated Bamboo Lot Tube */}
        <div className="rounded-3xl bg-panel border border-line p-6 flex flex-col items-center justify-center min-h-[260px] shadow-sm relative overflow-hidden">
          <div className={`relative flex flex-col items-center ${shaking ? "animate-shake-lot" : ""}`}>
            {/* Sticks peeking out */}
            <div className="flex gap-1.5 -mb-2">
              {[-10, -4, 3, 9].map((rot, i) => (
                <div
                  key={i}
                  style={{ transform: `rotate(${rot}deg)` }}
                  className="w-2.5 h-16 rounded-t-full bg-gradient-to-b from-[#d4b483] to-[#a67532] border border-[#7a521d]/40"
                />
              ))}
            </div>
            {/* Bamboo Tube */}
            <div className="w-24 h-36 rounded-b-3xl rounded-t-xl bg-gradient-to-b from-[#b85a3a] via-[#964226] to-[#6e2d18] border-2 border-[#d4b483]/60 shadow-xl flex flex-col items-center justify-center text-[#f7f5f0]">
              <span className="text-xl font-bold tracking-widest" style={{ writingMode: "vertical-rl" }}>
                诚心求签
              </span>
            </div>
          </div>

          <p className="text-xs text-inkMuted mt-5">
            {shaking ? "正在摇动签筒，凝神静气…" : lot ? `已摇出第 ${lot.num} 签 · ${lot.level}` : "点击下方大按钮摇动签筒"}
          </p>
        </div>

        {/* Big Primary CTA */}
        <button
          onClick={handleShake}
          disabled={shaking}
          className="w-full py-4 rounded-2xl bg-gold text-btnInk font-bold text-base shadow-md btn-press disabled:opacity-70"
        >
          {shaking ? "摇签中…" : lot ? "重新摇签" : "🎋 立即摇签筒求签"}
        </button>

        {/* Lot Result Card */}
        {lot && (
          <div className="rounded-3xl bg-panel border-2 border-gold/40 p-5 space-y-3.5 shadow-md animate-stick-rise">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-inkMuted">{lot.classicSource}</span>
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold ${
                  lot.level.includes("上")
                    ? "bg-[#c83e37]/15 text-[#c83e37]"
                    : lot.level.includes("下")
                    ? "bg-[#7a3e9d]/15 text-[#7a3e9d]"
                    : "bg-[#a67532]/15 text-[#a67532]"
                }`}
              >
                第 {lot.num} 签 · {lot.level}
              </span>
            </div>

            <h2 className="text-lg font-bold text-gold text-center">{lot.title}</h2>

            <div className="rounded-2xl bg-obsidian border border-line p-4 text-center space-y-1.5">
              {lot.poem.map((line, i) => (
                <div key={i} className="text-base font-semibold text-ink tracking-widest">
                  {line}
                </div>
              ))}
            </div>

            <div className="text-xs text-ink leading-relaxed space-y-1.5">
              <p><strong className="text-gold">圣意：</strong>{lot.meaning}</p>
              <p><strong className="text-gold">建议：</strong>{lot.advice}</p>
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={handleCopyLot}
                className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-obsidian border border-line text-xs font-semibold text-ink btn-press"
              >
                {copied ? <Check className="w-4 h-4 text-[#2e7d47]" /> : <Copy className="w-4 h-4 text-gold" />}
                {copied ? "已复制签文" : "一键复制签文"}
              </button>
              <button
                onClick={handleDeepAi}
                className="flex items-center justify-center gap-1.5 py-3 rounded-xl bg-gold text-btnInk text-xs font-bold btn-press"
              >
                <Sparkles className="w-4 h-4" />
                AI 深度解签 / 提示词
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
