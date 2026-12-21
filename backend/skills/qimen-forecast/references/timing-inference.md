# Timing Inference

Use this file only in event-prediction mode, whenever the user asks `什么时候发生`, `几天`, `几小时`, `多久`, `何时有结果`, or any closely related timing question.

Do not use this file as the primary guide for pure life-trend mode.

## Required Timing Reading Shape

Do not collapse timing into one vague sentence. The timing section must explicitly answer:

1. `状态层是否允许事情成立`
2. `会不会发生`
3. `如果会发生，按什么尺度判断`
4. `主应点是什么`
5. `有没有专项修正规则改变了原始判断`
6. `如果主应点不够收敛，备选窗口是什么`
7. `还有哪些文档可支持的候选时间，即使概率较低，也必须列出`
8. `有没有被遗漏的更快分支，例如几小时内或当天内`

Recommended answer skeleton:

```text
状态层：
是否发生：
快慢判断：
时间尺度：
几小时内候选：
当天内候选：
几天后候选：
高概率候选：
中概率候选：
低概率候选：
主应点：
专项修正：
备选窗口：
依据文档：
```

## Coverage Output Rule

When timing matters in event mode, do not output only one candidate unless the local docs truly leave no second plausible path.

You must enumerate all materially supportable candidate timings that survive the priority rules, then rank them:

- `高概率`: the best-supported candidate or small cluster
- `中概率`: plausible alternatives that remain after the main trigger is chosen
- `低概率`: weaker but still doc-supportable timings that should remain visible as coverage

This is a coverage rule, not a license to invent extra dates.

Do:

- keep weak candidates visible when they are still supported by a real rule layer
- explain why each candidate is ranked where it is
- make clear which candidates are `主应点`, which are `外层期限`, and which are merely `保留覆盖`

Do not:

- collapse the output to one elegant answer and omit the rest
- list unsupported times just to make the list longer
- give all candidates the same weight when the docs clearly prioritize one over another
- skip faster branches just because slower branches feel safer

## Fast-First Rule

When timing matters in event mode, do not default to `几天后`, `日级`, or any similar delayed framing before the speed layer has been checked.

You must explicitly test whether the chart supports any of these branches:

1. `几小时内 / 时辰级`
2. `当天内`
3. `几天内 / 日级`
4. `更久 / 月级或更远`

Then rank them according to the actual chart evidence.

This means:

- a workflow, interview, callback, approval, or similar matter is not automatically `日级`
- a short-process matter may still resolve in `时辰级` if the chart converges there
- if the chart does not converge to `时辰级`, say so explicitly instead of silently downgrading to `几天后`

## Unit Selection Guardrail

Do not choose the time unit from scene stereotypes alone.

Wrong:

- `这是面试题，所以按日级`
- `这是流程题，所以一般几天后`

Right:

- first judge fast/slow from the chart
- then decide whether the matter should be read at `时辰 / 日 / 月`
- then map candidate timings into ranked outputs

## Timing Doc Load Order

Read these local docs in this order when timing matters:

1. `references/local-docs/qimen/08-用神状态与失效条件.md`
2. `references/local-docs/qimen-timing/02-应期总纲.md`
3. `references/local-docs/qimen-timing/03-快慢判断.md`
4. `references/local-docs/qimen-timing/04-时间单位与取期层级.md`
5. `references/local-docs/qimen-timing/05-应期规则主线.md`
6. `references/local-docs/qimen-timing/08-专项应期规则补编.md`
7. `references/local-docs/qimen-timing/06-规则冲突与优先级.md`
8. `references/local-docs/qimen-timing/quick-reference.md`

Use `references/local-docs/qimen-timing/07-案例总表.md` and the case files only when you need a real-case cross-check.

## Mandatory Timing Order

When inferring timing, always follow this order:

1. decide from the state layer whether the event is likely to happen at all
2. infer fast/slow and near/far
3. explicitly test faster branches before slower branches: `时辰 -> 日 -> 月 -> 年`
4. choose the timing scale: year, month, day, hour, or 时辰
5. check main trigger rules in priority order
6. apply specialized timing corrections such as `五不遇时`, `门迫`, `入墓`, `时干入墓`, `击刑`, and `天显时格`
7. use window rules to narrow or cross-check
8. state uncertainty when the chart does not converge

## Main Trigger Rule Priority

Use the local timing docs' ordering:

1. 空亡冲空、填实
2. 马星动、冲马星
3. 入墓、冲墓、出墓
4. 刑、冲、合到点

Treat these as primary timing triggers.

## Specialized Timing Corrections

Use these only after the main trigger path exists:

- `五不遇时`
- `门迫`
- `三奇入墓 / 奇仪入墓`
- `时干入墓`
- `六仪击刑`
- `天显时格`

Do not let a specialized correction overrule a primary trigger unless it materially changes the state-layer conclusion or clearly postpones the trigger from the docs' point of view.

## Window And Backup Rules

Use these as window and backup rules unless the matter is a special case:

- 伏吟 / 反吟
- 内盘 / 外盘
- 值使门落宫数字
- 庚格、时格
- 时干、门干、宫支

Do not let a backup rule overrule a primary trigger without a clear reason from the docs.

When these rules produce additional plausible timings, keep them in the final answer as lower-ranked candidates instead of deleting them.

## Time Scale Rules

Use the local timing docs' scale guidance:

- matters expected within years -> year
- matters expected within a year -> month
- matters expected within a month -> day
- same-day urgent matters -> 时辰

Do not jump directly to `几小时` unless the chart converges to a specific 时辰 and the matter is a same-day urgent matter.
Do not jump directly to `几天后` unless you have already checked and downgraded the `时辰级` and `当天内` branches.

## Hours vs 时辰

Default to 时辰, not raw clock-hour counts.

Only convert to modern clock ranges when:

- the chart already converges to a specific 时辰
- the matter is same-day and urgent
- the answer benefits from a modern time range

Example:

- `辰时` -> `07:00-09:00`
- `戌时` -> `19:00-21:00`

Do not turn a palace-number window directly into `几小时`.

## Special Cases

### Event chart vs birth chart

When both charts exist:

- the event chart stays primary for timing
- the birth chart may support, narrow, or reduce confidence
- do not let the birth chart replace the event chart's timing answer
- do not use the birth chart to rescue a failed event-chart timing conclusion

### Multiple stages in one matter

If the matter includes several stages, keep them separate:

- `什么时候有消息`
- `什么时候真正发生`
- `什么时候落实`

Do not merge them into one undifferentiated timing claim.

## Minimum Citation Habit For Timing

For each timing conclusion, keep at least:

- one timing-doc path
- one state-layer path when `会不会发生` is in doubt
- one short note on why the chosen timing rule outranked the alternatives
- one short note on why non-primary candidates were retained or downgraded
- one short note on why faster branches were rejected, if the final answer lands on slower branches

Examples:

- `主应点先看冲空，不先看宫数窗口`
- `先锁到戌时，再用值使门二数做外层窗口`
- `先确认用神未失效，再让天显时格修正伏吟的迟滞`

## Life-Trend Mode Boundary

If the request has been routed to life-trend mode:

- do not open this file as the main reasoning path
- do not convert trend questions into precise dates or 时辰
- do not answer `什么时候转好` with a fabricated trigger date
- say explicitly when the bundled docs support only phase tendency and environment advice, not concrete event timing
