import React from "react";
import { XiaochengtuGridView } from "./XiaochengtuGridView";

interface Props {
  skillId: string;
  data: Record<string, unknown>;
  onLookup?: (title: string, terms: string[]) => void;
}

export const NEW_SYSTEM_IDS = new Set([
  "jinkoujue",
  "xuankong-feixing",
  "lingqijing",
  "heluo-lishu",
  "xiuyao-hehun",
  "zeri-huangli",
  "lenormand",
  "runes",
  "geomancy",
  "numerology",
  "mayan-tzolkin",
  "human-design",
  "xiaochengtu",
  "yapai-shenshu",
  "huangji-jingshi",
  "huangji-guice",
  "yanqin",
  "cezi",
]);

export const NewSystemChartView: React.FC<Props> = ({ skillId, data, onLookup }) => {
  const c = data as any;

  if (skillId === "jinkoujue" && Array.isArray(c?.four_positions)) {
    return (
      <div className="rounded-2xl bg-panel border border-line p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-gold">大六壬金口诀 · 四位课体</span>
          <span className="text-inkMuted">{c.yue_jiang} · {c.gui_ren_mode}</span>
        </div>
        <div className="space-y-2">
          {c.four_positions.map((pos: any) => (
            <button
              key={pos.position}
              type="button"
              onClick={() => onLookup?.(`金口诀 · ${pos.position}`, [pos.position, pos.symbol, "金口诀"])}
              className="w-full text-left rounded-xl bg-obsidian border border-line hover:border-gold/50 px-3.5 py-2.5 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2.5">
                <span className="text-xs px-2 py-0.5 rounded-lg bg-gold/15 text-gold font-semibold">{pos.position}</span>
                <span className="text-sm font-bold text-ink">{pos.symbol}</span>
                <span className="text-[11px] text-inkMuted">（{pos.element}）</span>
              </div>
              <span className="text-[11px] text-inkMuted truncate max-w-[45%]">{pos.role}</span>
            </button>
          ))}
        </div>
        <div className="text-xs text-gold bg-gold/10 rounded-xl px-3 py-2 border border-gold/25">
          用爻定性：{c.yong_yao}
        </div>
      </div>
    );
  }

  if (skillId === "xuankong-feixing" && Array.isArray(c?.palaces)) {
    return (
      <div className="rounded-2xl bg-panel border border-line p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-gold">{c.chart_title}</span>
          <span className="text-inkMuted">{c.year}年 · {c.annual_center}</span>
        </div>
        <div className="text-xs font-semibold text-ink bg-gold/10 border border-gold/25 rounded-xl px-3 py-2">
          格局：{c.pattern}
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {c.palaces.map((p: any) => (
            <div
              key={p.palace_num}
              className={`rounded-xl bg-obsidian border p-2.5 text-center space-y-1 ${
                p.is_sitting || p.is_facing ? "border-gold/70 ring-1 ring-gold/30" : "border-line"
              }`}
            >
              <div className="flex items-center justify-between text-[10px] text-inkMuted">
                <span>{p.direction}</span>
                <span className="text-gold">{p.is_sitting ? "坐" : p.is_facing ? "向" : p.palace.slice(0, 2)}</span>
              </div>
              <div className="flex items-center justify-between px-1 text-xs font-bold">
                <span className="text-[#2e7d47]">山{p.mountain_star}</span>
                <span className="text-[#2665a8]">向{p.facing_star}</span>
              </div>
              <div className="text-lg font-bold text-ink">{p.base_star}</div>
              <div className="text-[10px] text-inkMuted">流年：{p.annual_star}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (skillId === "lingqijing" && Array.isArray(c?.tiers)) {
    return (
      <div className="rounded-2xl bg-panel border border-line p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-base font-bold text-gold">第 {c.hex_index} 象 · {c.hex_name}</div>
            <div className="text-xs text-inkMuted">{c.code}</div>
          </div>
          <span className="px-3 py-1 rounded-full bg-gold/15 border border-gold/40 text-gold text-xs font-bold">
            {c.grade}
          </span>
        </div>
        <div className="space-y-2">
          {c.tiers.map((t: any) => (
            <div key={t.label} className="flex items-center justify-between rounded-xl bg-obsidian border border-line px-3 py-2">
              <span className="text-xs text-inkMuted">{t.label}</span>
              <div className="flex gap-1.5">
                {(t.faces as boolean[]).map((up, i) => (
                  <span
                    key={i}
                    className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold border ${
                      up ? "bg-gold text-btnInk border-gold" : "bg-panel text-inkMuted border-line"
                    }`}
                  >
                    {up ? t.glyph : "○"}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
        <div className="rounded-xl bg-obsidian/80 border-l-4 border-gold px-3 py-2 text-xs text-ink font-serif">
          「{c.verse}」
        </div>
      </div>
    );
  }

  if (skillId === "heluo-lishu" && c?.pre_hex) {
    return (
      <div className="rounded-2xl bg-panel border border-line p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-gold">河洛理数 · 前后天命卦</span>
          <span className="text-inkMuted">天数 {c.tian_sum} · 地数 {c.di_sum}</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-obsidian border border-line p-3 text-center">
            <div className="text-[10px] text-inkMuted">先天命卦</div>
            <div className="text-sm font-bold text-gold mt-1">{c.pre_hex.name}</div>
            <div className="text-[11px] text-inkMuted mt-0.5">{c.pre_hex.upper}/{c.pre_hex.lower}</div>
          </div>
          <div className="rounded-xl bg-obsidian border border-line p-3 text-center">
            <div className="text-[10px] text-inkMuted">后天命卦</div>
            <div className="text-sm font-bold text-ink mt-1">{c.post_hex.name}</div>
            <div className="text-[11px] text-inkMuted mt-0.5">元堂：{c.yuan_tang_yao.slice(0, 2)}</div>
          </div>
          <div className="rounded-xl bg-obsidian border border-gold/40 p-3 text-center">
            <div className="text-[10px] text-gold">{c.target_year} 流年卦</div>
            <div className="text-sm font-bold text-gold mt-1">{c.annual_hex.name}</div>
            <div className="text-[11px] text-inkMuted mt-0.5">{c.annual_hex.active_yao}</div>
          </div>
        </div>
      </div>
    );
  }

  if (skillId === "xiuyao-hehun" && c?.relation) {
    return (
      <div className="rounded-2xl bg-panel border border-line p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-gold">二十八宿 · 宿曜合婚</span>
          <span className="px-2.5 py-0.5 rounded-full bg-gold/15 text-gold text-xs font-bold">
            契合度 {c.relation.score} / 100
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-obsidian border border-line p-3">
            <div className="text-[10px] text-inkMuted">甲方 · {c.person_a.name}</div>
            <div className="text-base font-bold text-ink mt-0.5">{c.person_a.mansion}</div>
            <div className="text-[10px] text-inkMuted mt-0.5">农历{c.person_a.lunar_date}</div>
          </div>
          <div className="rounded-xl bg-obsidian border border-line p-3">
            <div className="text-[10px] text-inkMuted">乙方 · {c.person_b.name}</div>
            <div className="text-base font-bold text-ink mt-0.5">{c.person_b.mansion}</div>
            <div className="text-[10px] text-inkMuted mt-0.5">农历{c.person_b.lunar_date}</div>
          </div>
        </div>
        <div className="rounded-xl bg-gold/10 border border-gold/30 p-3 text-xs space-y-1">
          <div className="font-bold text-gold">{c.relation.type}（{c.relation.distance}）</div>
          <div className="text-inkMuted">{c.relation.summary}</div>
        </div>
      </div>
    );
  }

  if (skillId === "zeri-huangli" && Array.isArray(c?.top_days)) {
    return (
      <div className="rounded-2xl bg-panel border border-line p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-gold">【{c.event_type}】精选黄道吉日</span>
          <span className="text-inkMuted">未来 30 天 Top {c.top_days.length}</span>
        </div>
        <div className="space-y-2">
          {c.top_days.slice(0, 5).map((d: any) => (
            <div key={d.date} className="rounded-xl bg-obsidian border border-line p-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-sm font-bold text-ink">
                  {d.date} <span className="text-xs font-normal text-gold">{d.weekday} · {d.lunar}</span>
                </div>
                <div className="text-[11px] text-inkMuted mt-0.5 truncate">
                  {d.zhixing} · {d.tianshen}({d.tianshen_type}) · {d.xiu} · {d.chong_sha}
                </div>
              </div>
              <span className="shrink-0 px-2.5 py-1 rounded-xl bg-gold/15 border border-gold/30 text-gold text-xs font-bold">
                {d.score}分
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (skillId === "lenormand" && Array.isArray(c?.cards)) {
    return (
      <div className="rounded-2xl bg-panel border border-line p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-gold">雷诺曼 · {c.spread}</span>
          <span className="text-inkMuted">{c.overall_mood}</span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {c.cards.map((card: any, idx: number) => (
            <div key={idx} className="rounded-xl bg-obsidian border border-gold/35 p-2.5 text-center space-y-1">
              <div className="text-[10px] text-inkMuted truncate">{card.position}</div>
              <div className="text-2xl">{card.glyph}</div>
              <div className="text-xs font-bold text-ink">{card.num}. {card.name}</div>
              <div className="text-[10px] text-gold">{card.polarity} · {card.suit}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (skillId === "runes" && Array.isArray(c?.runes)) {
    return (
      <div className="rounded-2xl bg-panel border border-line p-4 space-y-3">
        <div className="text-xs font-bold text-gold">北欧卢恩 · {c.spread}</div>
        <div className={`grid gap-2 ${c.runes.length === 1 ? "grid-cols-1" : "grid-cols-3"}`}>
          {c.runes.map((r: any, idx: number) => (
            <div key={idx} className="rounded-xl bg-obsidian border border-gold/35 p-3 text-center space-y-1">
              <div className="text-[10px] text-inkMuted">{r.position}</div>
              <div className={`text-3xl font-bold text-gold ${r.reversed ? "rotate-180 inline-block" : ""}`}>
                {r.glyph}
              </div>
              <div className="text-xs font-bold text-ink">{r.zh}</div>
              <div className="text-[10px] text-inkMuted">{r.orientation}</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (skillId === "geomancy" && c?.shield) {
    const s = c.shield;
    const renderDots = (bits: number[]) => (
      <div className="flex flex-col items-center gap-0.5 my-1">
        {bits.map((b, i) => (
          <div key={i} className="text-[10px] leading-none text-gold tracking-widest">
            {b === 1 ? "●" : "● ●"}
          </div>
        ))}
      </div>
    );
    return (
      <div className="rounded-2xl bg-panel border border-line p-4 space-y-3">
        <div className="text-xs font-bold text-gold">中世纪地占术 · 15 位盾牌核心</div>
        <div className="grid grid-cols-2 gap-2">
          {[s.right_witness, s.left_witness, s.judge, s.reconciler].map((item: any) => (
            <div key={item.role} className="rounded-xl bg-obsidian border border-line p-2.5 text-center">
              <div className="text-[10px] text-inkMuted">{item.role}</div>
              {renderDots(item.bits)}
              <div className="text-xs font-bold text-ink">{item.zh}</div>
              <div className="text-[10px] text-gold">{item.polarity} · {item.element}象</div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (skillId === "numerology" && c?.grid_counts) {
    const counts = c.grid_counts as Record<string, number>;
    const gridOrder = [3, 6, 9, 2, 5, 8, 1, 4, 7];
    return (
      <div className="rounded-2xl bg-panel border border-line p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-gold">生命灵数 · 毕达哥拉斯九宫格</span>
          <span className="text-inkMuted">{c.primary_title}</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {gridOrder.map((n) => {
            const cnt = counts[String(n)] || 0;
            return (
              <div
                key={n}
                className={`rounded-xl border p-2.5 text-center ${
                  cnt > 0 ? "bg-gold/10 border-gold/40 text-ink" : "bg-obsidian border-line text-inkMuted/50"
                }`}
              >
                <div className="text-lg font-bold">{n}</div>
                <div className="text-[10px] text-gold">{cnt > 0 ? `出现 ${cnt} 次` : "空缺"}</div>
              </div>
            );
          })}
        </div>
        <div className="text-xs text-inkMuted">{c.personal_year_theme}</div>
      </div>
    );
  }

  if (skillId === "mayan-tzolkin" && c?.oracle) {
    const o = c.oracle;
    return (
      <div className="rounded-2xl bg-panel border border-line p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-gold">{c.kin_title}</span>
          <span className="text-inkMuted">{c.wavespell.split("（")[0]}</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 items-center text-center">
          <div />
          <div className="rounded-xl bg-obsidian border border-line p-2">
            <div className="text-[10px] text-inkMuted">指引</div>
            <div className="text-base">{o.guide.glyph}</div>
            <div className="text-[11px] font-bold text-ink">{o.guide.label}</div>
          </div>
          <div />
          <div className="rounded-xl bg-obsidian border border-line p-2">
            <div className="text-[10px] text-inkMuted">挑战</div>
            <div className="text-base">{o.challenge.glyph}</div>
            <div className="text-[11px] font-bold text-ink">{o.challenge.label}</div>
          </div>
          <div className="rounded-xl bg-gold/15 border border-gold p-2">
            <div className="text-[10px] text-gold">主印记</div>
            <div className="text-xl">{o.main.glyph}</div>
            <div className="text-xs font-bold text-ink">{o.main.label}</div>
          </div>
          <div className="rounded-xl bg-obsidian border border-line p-2">
            <div className="text-[10px] text-inkMuted">支持</div>
            <div className="text-base">{o.support.glyph}</div>
            <div className="text-[11px] font-bold text-ink">{o.support.label}</div>
          </div>
          <div />
          <div className="rounded-xl bg-obsidian border border-line p-2">
            <div className="text-[10px] text-inkMuted">隐藏推动</div>
            <div className="text-base">{o.hidden.glyph}</div>
            <div className="text-[11px] font-bold text-ink">{o.hidden.label}</div>
          </div>
          <div />
        </div>
      </div>
    );
  }

  if (skillId === "human-design" && c?.gates) {
    return (
      <div className="rounded-2xl bg-panel border border-line p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-gold">{c.energy_type}</span>
          <span className="text-inkMuted">{c.life_profile}</span>
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl bg-obsidian border border-line p-2.5">
            <div className="text-[10px] text-inkMuted">策略 / 权威</div>
            <div className="font-bold text-ink mt-0.5">{c.strategy} · {c.authority}</div>
          </div>
          <div className="rounded-xl bg-obsidian border border-line p-2.5">
            <div className="text-[10px] text-inkMuted">轮回交叉</div>
            <div className="font-bold text-gold mt-0.5">{c.incarnation_cross}</div>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(c.defined_centers as string[] || []).map((cen) => (
            <span key={cen} className="px-2 py-0.5 rounded-full bg-gold/15 border border-gold/40 text-gold text-[10px]">
              ● {cen}
            </span>
          ))}
        </div>
      </div>
    );
  }

  // V4 冷门术数藏经阁专属盘面
  if (skillId === "xiaochengtu") {
    return <XiaochengtuGridView data={c} onLookup={onLookup} />;
  }

  if (skillId === "yapai-shenshu" && Array.isArray(c?.triads)) {
    return (
      <div className="rounded-2xl bg-panel border border-line p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-gold">牙牌神数 · 32扇骨牌三副</span>
          <span className="px-2 py-0.5 rounded-full bg-gold/15 text-gold font-semibold">{c.overall_grade}</span>
        </div>
        <div className="space-y-2">
          {(c.triads as any[]).map((t) => (
            <button
              key={t.tier}
              type="button"
              onClick={() => onLookup?.(`牙牌神数 · ${t.tier}（${t.pattern}）`, ["牙牌神数", t.pattern])}
              className="w-full text-left rounded-xl bg-obsidian border border-line hover:border-gold/50 p-3 space-y-1.5"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-gold">{t.tier} · {t.pattern}</span>
                <span className="text-[11px] text-inkMuted">{t.total_dots}点</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(t.tiles as any[]).map((tile, i) => (
                  <span key={i} className="px-2 py-0.5 rounded-lg bg-panel border border-line text-[11px] text-ink">
                    {tile.name} [{tile.top}-{tile.bottom}]
                  </span>
                ))}
              </div>
              <div className="text-[11px] text-inkMuted">{t.rule_basis}</div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (skillId === "huangji-jingshi" && c?.year_gua) {
    return (
      <div className="rounded-2xl bg-panel border border-line p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-gold">皇极经世 · {c.target_year}年（{c.year_ganzhi}）</span>
          <span className="text-inkMuted">{c.hui?.branch}会 · 第{c.yun_in_hui}运</span>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          {[
            { label: "六十年世卦", val: c.shi_gua },
            { label: "十年旬卦", val: c.xun_gua },
            { label: "当年值年卦", val: c.year_gua },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              onClick={() => onLookup?.(`皇极经世 · ${item.label}${item.val}`, ["皇极经世", "元会运世", "值年卦"])}
              className="rounded-xl bg-obsidian border border-line hover:border-gold p-2.5"
            >
              <div className="text-[10px] text-inkMuted">{item.label}</div>
              <div className="text-sm font-bold text-gold mt-1">{item.val}</div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (skillId === "huangji-guice" && c?.ce_shu) {
    return (
      <div className="rounded-2xl bg-panel border border-line p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-gold">皇极轨策 · 太玄大衍数</span>
          <span className="text-inkMuted">{c.sizhu}</span>
        </div>
        <div className="grid grid-cols-3 gap-2 text-center">
          <button
            type="button"
            onClick={() => onLookup?.(`皇极轨策 · 大衍${c.ce_shu}策`, ["大衍", "策数", "轨数"])}
            className="rounded-xl bg-obsidian border border-line hover:border-gold p-2.5"
          >
            <div className="text-[10px] text-inkMuted">大衍策数</div>
            <div className="text-sm font-bold text-gold mt-1">{c.ce_shu} 策</div>
          </button>
          <div className="rounded-xl bg-obsidian border border-line p-2.5">
            <div className="text-[10px] text-inkMuted">轨数</div>
            <div className="text-sm font-bold text-ink mt-1">{c.gui_shu} 轨</div>
          </div>
          <div className="rounded-xl bg-obsidian border border-line p-2.5">
            <div className="text-[10px] text-inkMuted">天/地太玄数</div>
            <div className="text-sm font-bold text-ink mt-1">{c.heaven_sum} / {c.earth_sum}</div>
          </div>
        </div>
      </div>
    );
  }

  if (skillId === "yanqin" && c?.day_mansion) {
    return (
      <div className="rounded-2xl bg-panel border border-line p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-gold">演禽 · 二十八宿禽星课</span>
          <span className="text-inkMuted">{c.is_daytime ? "昼占" : "夜占"}</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {[
            { role: "日禽（值日宿）", m: c.day_mansion },
            { role: "时禽（我方主禽）", m: c.hour_mansion },
            { role: "翻禽（对方客禽）", m: c.fanqin_mansion },
            { role: "倒将（后势伏兵）", m: c.daojiang_mansion },
          ].map((item) => (
            <button
              key={item.role}
              type="button"
              onClick={() => onLookup?.(`演禽 · ${item.m?.fullName}`, ["演禽", "二十八宿", item.m?.fullName || ""])}
              className="rounded-xl bg-obsidian border border-line hover:border-gold p-2.5 text-left"
            >
              <div className="text-[10px] text-inkMuted">{item.role}</div>
              <div className="text-sm font-bold text-gold mt-0.5">{item.m?.fullName}</div>
              <div className="text-[10px] text-inkMuted mt-0.5">{item.m?.habitat} · {item.m?.group}</div>
            </button>
          ))}
        </div>
        <div className="rounded-xl bg-gold/10 border border-gold/25 px-3 py-2 text-xs text-gold">
          主客关系：{c.host_guest_relation}
        </div>
      </div>
    );
  }

  if (skillId === "cezi" && c?.characters) {
    return (
      <div className="rounded-2xl bg-panel border border-line p-4 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <span className="font-bold text-gold">传统测字 · 程省十法</span>
          <span className="text-inkMuted">{c.sizhu}</span>
        </div>
        <button
          type="button"
          onClick={() => onLookup?.(`传统测字 · 「${c.characters}」`, ["测字", "十法", "拆字"])}
          className="w-full rounded-xl bg-obsidian border border-gold/40 p-3 text-center space-y-1"
        >
          <div className="text-2xl font-cn-serif font-bold tracking-[0.35em] text-gold">{c.characters}</div>
          <div className="text-[11px] text-inkMuted">
            {(c.char_details as any[] || []).map((d) => `${d.char}(${d.stroke_verified ? `${d.kangxi_strokes}画·${d.wuxing}` : "待核笔画"})`).join(" ｜ ")}
          </div>
        </button>
        {c.meihua_mapping?.available && (
          <div className="rounded-xl bg-obsidian border border-line px-3 py-2 text-xs text-ink">
            梅花字卦：上卦 <strong className="text-gold">{c.meihua_mapping.upper_gua}</strong> · 下卦 <strong className="text-gold">{c.meihua_mapping.lower_gua}</strong> · 第 {c.meihua_mapping.moving_line} 爻动
          </div>
        )}
      </div>
    );
  }

  return null;
};
