import React, { useState } from "react";
import { BookOpen } from "lucide-react";

interface Props {
  data: any;
  onLookup?: (title: string, terms: string[]) => void;
}

// Traditional LuoShu 3x3 grid order: 巽4 离9 坤2 / 震3 中5 兑7 / 艮8 坎1 乾6
const LUOSHU_KEYS = ["巽四宫", "离九宫", "坤二宫", "震三宫", "中五宫", "兑七宫", "艮八宫", "坎一宫", "乾六宫"];

const PALACE_META: Record<string, { dir: string; wx: string; desc: string }> = {
  "巽四宫": { dir: "东南", wx: "木", desc: "主风行、传播、利市交易、文书与顺势推进" },
  "离九宫": { dir: "正南", wx: "火", desc: "主光明、名声、文书视觉、显露与急躁变动" },
  "坤二宫": { dir: "西南", wx: "土", desc: "主承载、稳重、母性大众、滞缓与后勤基础" },
  "震三宫": { dir: "正东", wx: "木", desc: "主雷动、突发启动、冲劲、声响与开拓" },
  "中五宫": { dir: "中央", wx: "土", desc: "主枢纽核心、寄坤二宫，定全局阴阳遁势" },
  "兑七宫": { dir: "正西", wx: "金", desc: "主口舌谈判、喜悦交易、缺损与收敛裁决" },
  "艮八宫": { dir: "东北", wx: "土", desc: "主止步沉淀、门槛阻隔、房产积累与转折蓄势" },
  "坎一宫": { dir: "正北", wx: "水", desc: "主险陷潜流、智慧谋略、流动财源与暗中变化" },
  "乾六宫": { dir: "西北", wx: "金", desc: "主领导权威、规章制度、长辈贵人与果断决断" },
};

const SHEN_DESC: Record<string, string> = {
  "值符": "诸神之首，主贵人庇护、权威正道、逢凶化吉",
  "螣蛇": "主虚惊缠绕、反复变化、思虑多疑或突发怪异",
  "太阴": "主阴佑暗助、细腻策划、宜静守与私下协商",
  "六合": "主合作联姻、中介撮合、谈判和顺与多方共赢",
  "白虎": "主刚猛肃杀、突发阻力、硬碰硬压力或执法威严",
  "玄武": "主暗昧不明、信息失真、防小人算计或遗失耗损",
  "九地": "主潜伏稳守、屯兵积蓄、宜静不宜动、利长远",
  "九天": "主高远扬名、主动出击、远行拓展与公开造势",
};

const XING_DESC: Record<string, string> = {
  "天蓬": "属水 · 主大谋略与冒险，吉则成大事，凶则防破耗失控",
  "天任": "属土 · 吉星，主忠厚稳健、任重道远、利求财与踏实推进",
  "天冲": "属木 · 次吉，主雷厉风行、行动力强，但防急躁冲动",
  "天辅": "属木 · 大吉，主文教智慧、贵人辅佐、利考试策划与合作",
  "天英": "属火 · 中平，主声名外显、文书热烈，易虎头蛇尾或急躁",
  "天芮": "属土 · 凶星，主问题病灶、漏洞隐患，亦主师友结交与复盘",
  "天柱": "属金 · 凶星，主口舌惊恐、中流砥柱之压，宜固守修补",
  "天心": "属金 · 大吉，主医药调理、统筹管理、谋划决断与贵人解厄",
  "天禽": "属土 · 大吉，主中正平和、统筹居中，百事皆宜",
};

const MEN_DESC: Record<string, string> = {
  "开门": "大吉 · 主开创、事业晋升、公开洽谈、开业求职皆利",
  "休门": "大吉 · 主休养生息、贵人提携、和顺融洽、利公关调解",
  "生门": "大吉 · 主生发求财、生意置业、项目增长与生机勃勃",
  "伤门": "凶门 · 主竞争博弈、索债讨伐、耗损擦伤，慎防冲突",
  "杜门": "中平 · 主隐藏闭塞、技术保密、退守蛰伏，不利公开扩张",
  "景门": "中平 · 主文书方案、展示宣传、宴请信息，防虚浮口舌",
  "死门": "凶门 · 主停滞终结、执拗不通，宜断舍离与复盘止损",
  "惊门": "凶门 · 主惊疑口舌、官非诉讼、心理焦虑，宜冷静核实",
};

export const QimenGridView: React.FC<Props> = ({ data, onLookup }) => {
  const palaces: Array<{ palace: string; shen: string; xing: string; men: string }> = data?.palaces || [];
  const [selected, setSelected] = useState<string>("巽四宫");

  const findPalace = (prefix: string) => palaces.find((p) => p.palace.startsWith(prefix));
  const selectedData = findPalace(selected);
  const selectedMeta = PALACE_META[selected] || PALACE_META["中五宫"];

  return (
    <div className="rounded-2xl bg-panel border border-line overflow-hidden shadow-sm">
      <div className="px-3 py-2 border-b border-line bg-panelLight/60 flex items-center justify-between text-xs">
        <span className="font-semibold text-gold">奇门九宫 · {data?.dun || "时家奇门"}（点宫看详析）</span>
        <span className="text-[11px] text-inkMuted">{data?.jieqi} · {data?.sizhu}</span>
      </div>

      <div className="grid grid-cols-3">
        {LUOSHU_KEYS.map((key) => {
          const isSel = selected === key;
          if (key === "中五宫") {
            return (
              <button
                key={key}
                type="button"
                onClick={() => setSelected(key)}
                className={`border p-2 flex flex-col items-center justify-center min-h-[92px] text-center transition btn-press ${
                  isSel ? "border-gold bg-gold/15 ring-1 ring-gold z-10" : "border-line bg-obsidian/70"
                }`}
              >
                <div className="text-xs font-bold text-gold">中五宫</div>
                <div className="text-[10px] text-inkMuted mt-1">{data?.dun}</div>
                <div className="text-[10px] text-inkMuted">{data?.purpose || "综合"}</div>
              </button>
            );
          }
          const p = findPalace(key);
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelected(key)}
              className={`border p-2 min-h-[92px] flex flex-col justify-between text-left transition btn-press ${
                isSel ? "border-gold bg-gold/15 ring-1 ring-gold z-10" : "border-line bg-panel hover:bg-panelLight/50"
              }`}
            >
              <div className="flex justify-between text-[10px]">
                <span className="text-[#2665a8] font-medium">{p?.shen || "-"}</span>
                <span className={isSel ? "text-gold font-semibold" : "text-inkMuted"}>{key}</span>
              </div>
              <div className="text-center text-sm font-bold text-[#c83e37]">{p?.xing || "-"}</div>
              <div className="text-center text-xs font-semibold text-[#2e7d47]">{p?.men || "-"}</div>
            </button>
          );
        })}
      </div>

      {/* Live Inline Palace Detail Panel */}
      <div key={selected} className="p-3 border-t border-line bg-obsidian/60 space-y-2 animate-fade-up">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-bold text-gold">
            {selected} · {selectedMeta.dir}方（五行属{selectedMeta.wx}）
          </div>
          {onLookup && (
            <button
              type="button"
              onClick={() => {
                const terms = selectedData
                  ? [selectedData.men, selectedData.xing, selectedData.shen, selected, "奇门"]
                  : [selected, "奇门", "中五宫"];
                onLookup(`奇门古籍 · ${selected}`, terms);
              }}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-gold/15 border border-gold/30 text-[10px] text-gold font-medium btn-press"
            >
              <BookOpen className="w-3 h-3" />
              查本宫古籍出处
            </button>
          )}
        </div>
        <div className="text-[11px] text-inkMuted leading-relaxed">{selectedMeta.desc}</div>
        {selectedData && (
          <div className="space-y-1 text-[11px] pt-0.5">
            <div>
              <span className="font-semibold text-[#2665a8]">八神【{selectedData.shen}】：</span>
              <span className="text-ink">{SHEN_DESC[selectedData.shen] || "观其隐性助力与变动趋势"}</span>
            </div>
            <div>
              <span className="font-semibold text-[#c83e37]">九星【{selectedData.xing}】：</span>
              <span className="text-ink">{XING_DESC[selectedData.xing] || "观其天时大势与能量强弱"}</span>
            </div>
            <div>
              <span className="font-semibold text-[#2e7d47]">八门【{selectedData.men}】：</span>
              <span className="text-ink">{MEN_DESC[selectedData.men] || "观其人事行动方式与吉凶"}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
