import React, { useEffect, useRef, useState } from "react";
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
  { num: 3, level: "中平", title: "董永遇仙 · 劳而有获", poem: ["冲风冒雨去还归", "役役劳心似燕儿", "衔得泥来成垒后", "到头垒坏复成泥"], meaning: "前期奔波辛苦且易反复，需留意成果巩固与边界保护。", advice: "别只顾埋头苦干，及时复盘产出并做好风险兜底，避免白忙。", classicSource: "观音灵签·第三签" },
  { num: 11, level: "上吉", title: "书荐姜维 · 贵人提携", poem: ["欲求胜事可非常", "争奈亲姻日暂忙", "到头竟必成鹿箭", "贵人指引贵人乡"], meaning: "核心突破口在于人脉引荐与关键贵人点拨，终得良机。", advice: "主动向前辈、同行或关键决策者请教展示，莫闭门造车。", classicSource: "观音灵签·第十一签" },
  { num: 19, level: "中吉", title: "子仪封王 · 顺水行舟", poem: ["急水滩头放船归", "风波作浪欲何为", "若要安然求稳静", "等待浪静过此危"], meaning: "大方向可行，但当下节奏过急易起波澜，宜稳中求进。", advice: "避开情绪化冲动拍板，等关键信息落地再顺势加速。", classicSource: "观音灵签·第十九签" },
  { num: 27, level: "中吉", title: "刘基谏主 · 谋定后动", poem: ["一谋一用一番书", "虑后思前不敢为", "时至贵人相助力", "如山墙立可安居"], meaning: "审慎谋划虽显迟疑，但一旦时机成熟并得助力便根基稳固。", advice: "把方案和退路写清楚再出手，宁可慢半拍也不要草率上马。", classicSource: "观音灵签·第二十七签" },
  { num: 33, level: "中吉", title: "咬金聘仁贵 · 藏器待时", poem: ["内藏无价宝和珍", "得玉何须外界寻", "不如等待高人识", "宽心犹且更宽心"], meaning: "自身已具备解决问题的底气与能力，不必盲目向外焦虑求索。", advice: "深挖自身现有优势与筹码，静候懂行之人与合适场景。", classicSource: "观音灵签·第三十三签" },
  { num: 42, level: "上上签", title: "目莲救母 · 恩泽广被", poem: ["君垂恩泽润无边", "覆祷祈禳没党偏", "一切有情皆受用", "均沾乐利得周全"], meaning: "人缘与合作运极佳，互利共赢之象，所谋顺遂圆满。", advice: "放宽胸怀共享利益，善用团队协作，容易收获超预期回报。", classicSource: "观音灵签·第四十二签" },
  { num: 54, level: "下下签", title: "马超追曹 · 谨防陷阱", poem: ["梦中得宝醒来无", "自谓南山只是锄", "若问婚姻并问病", "别寻条路为相扶"], meaning: "表面诱人的机会可能暗藏泡沫或落空风险，切忌轻信画饼。", advice: "核实每一项口头承诺，别把全部筹码押在单一虚幻预期上。", classicSource: "观音灵签·第五十四签" },
  { num: 61, level: "中吉", title: "苏小妹难夫 · 巧思破局", poem: ["日落吟诗月下歌", "逢场作戏笑呵呵", "相逢会处难藏隐", "喝彩齐声连哩啰"], meaning: "以巧破力、以创意与沟通化解僵局，过程轻松且有收获。", advice: "换个角度看待问题，用灵活策略和幽默沟通打破僵持。", classicSource: "观音灵签·第六十一签" },
  { num: 72, level: "中平", title: "王莽求贤 · 慎辨真伪", poem: ["弄蜂须要求他蜜", "只怕遭他尾上针", "虽是眼前有异路", "暗里深藏荆棘林"], meaning: "利弊并存，收益背后伴随隐性成本或条款陷阱。", advice: "逐条核查合同、成本与责任边界，确认风险可控再入局。", classicSource: "观音灵签·第七十二签" },
  { num: 81, level: "上上签", title: "风送滕王阁 · 顺风万里", poem: ["庭前叶落暮秋时", "行客奔程势若飞", "谢得天公轻着力", "顺风船载宝珍归"], meaning: "时势造英雄，借大势东风事半功倍，名利双收之象。", advice: "顺应当前趋势果断发力，重点推进最具杠杆效应的目标。", classicSource: "观音灵签·第八十一签" },
  { num: 91, level: "中吉", title: "三战吕布 · 破茧突围", poem: ["好展愁眉出众来", "前途改变喜多财", "一条大路如天阔", "凡有施为总称怀"], meaning: "久困之局迎来破冰，格局打开后财路与选择面明显拓宽。", advice: "果断走出舒适区或消耗型关系，拥抱更广阔的新赛道。", classicSource: "观音灵签·第九十一签" },
  { num: 95, level: "中吉", title: "曹丕称帝 · 勤勉成事", poem: ["志气功业在朝朝", "今将酒色不胜饶", "若见金鸡报君语", "钱财福禄与君招"], meaning: "持之以恒必见实效，谨防安逸懈怠，酉时/秋日或有喜讯。", advice: "保持自律节奏，拒绝分心消耗，按既定里程碑稳步收官。", classicSource: "观音灵签·第九十五签" },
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
  const shakeTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (shakeTimerRef.current !== null) {
        window.clearTimeout(shakeTimerRef.current);
      }
    };
  }, []);

  const handleShake = () => {
    if (shaking) return;
    const prevNum = lot?.num;
    setLot(null);
    setShaking(true);
    shakeTimerRef.current = window.setTimeout(() => {
      if (!mountedRef.current) return;
      const pool = prevNum ? LOTS.filter((item) => item.num !== prevNum) : LOTS;
      const rand = new Uint32Array(1);
      crypto.getRandomValues(rand);
      const picked = pool[rand[0] % pool.length];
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
        <button type="button" aria-label="返回" onClick={onBack} className="p-2 rounded-xl bg-panel border border-line text-ink btn-press">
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
