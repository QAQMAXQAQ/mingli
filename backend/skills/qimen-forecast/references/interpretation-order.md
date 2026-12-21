# Interpretation Order

Interpret each chart in a fixed order. Do not improvise from isolated symbols.

## Step 0: Identify The Mode

Before interpretation, decide which mode is active:

- `event_mode`
- `life_trend_mode`

Do not use one mode's reading order inside the other.

## Event-Mode Per-Chart Order

1. Restate the matter and the chart identity.
2. Record the normalized time used to chart it.
3. Record the raw chart structure and any directly relevant fields.
4. Identify the palace, door, star, deity, stem, and other signals most tied to the matter.
5. Run the state layer first:
   - whether the use god is viable
   - whether the chart shows suspension, delay, or clear failure
6. Check structure and pattern context from the local docs.
7. Route the matter to the correct scenario layer.
8. Separate `事情成不成` from `事情何时发生`.
9. Infer the timing scale first: year, month, day, hour, or 时辰.
10. Check the timing rules in order instead of jumping to a single symbol:
   - whether the matter can happen at all
   - fast/slow and near/far
   - main trigger rules
   - specialized timing corrections
   - timing window rules
   - backup timing rules
11. Form an initial reading.
12. Record which documents support that reading.

## Life-Trend Mode Order

Use this order when the request is about life trend, overall phase, or environment shift and the chart in use is a birth chart.

1. Restate the trend question and the chart identity.
2. Record the normalized birth time used to chart it.
3. Record the raw chart structure and any directly relevant fields.
4. Identify `日干` and `年命` first.
5. Identify `时干` and `值使门` as the current-environment layer.
6. Run the state layer on the main trend entries before making high-level claims.
7. Check `值符`, `空亡宫`, and any optional `来人方位` clue when the user explicitly provided one.
8. Check structure and pattern context from the local docs.
9. Route the matter to the life-trend scenario layer instead of the event timing layer.
10. Separate stable trend conclusions from unsupported subtopics.
11. Form an initial reading about phase tendency, environment fit, and longer-term pressure points.
12. Record which documents support that reading.

Do not import the event timing order into life-trend mode.

## Suggested Evidence Order

Use the docs in this order when useful for event mode:

1. `references/local-docs/qimen/02-排盘规则.md`
2. `references/local-docs/qimen/03-用神与象意.md`
3. `references/local-docs/qimen/08-用神状态与失效条件.md`
4. `references/local-docs/qimen/04-格局与断法.md`
5. `references/local-docs/qimen/10-专题格局与特殊时格.md`
6. `references/local-docs/qimen/07-十干克应与八门静应附录.md`
7. `references/local-docs/qimen/05-应用场景.md`
8. `references/local-docs/qimen/11-专题场景扩展.md`
9. `references/local-docs/qimen/12-风水与环境细化.md`
10. `references/local-docs/qimen-timing/02-应期总纲.md`
11. `references/local-docs/qimen-timing/03-快慢判断.md`
12. `references/local-docs/qimen-timing/04-时间单位与取期层级.md`
13. `references/local-docs/qimen-timing/05-应期规则主线.md`
14. `references/local-docs/qimen-timing/08-专项应期规则补编.md`
15. `references/local-docs/qimen-timing/06-规则冲突与优先级.md`
16. `references/local-docs/qimen/06-争议与校注.md`

Use the docs in this order when useful for life-trend mode:

1. `references/local-docs/qimen/02-排盘规则.md`
2. `references/local-docs/qimen/03-用神与象意.md`
3. `references/local-docs/qimen/08-用神状态与失效条件.md`
4. `references/local-docs/qimen/13-人生趋势模式与出生盘主读.md`
5. `references/local-docs/qimen/11-专题场景扩展.md`
6. `references/local-docs/qimen/09-双盘综合与出生盘辅助.md`
7. `references/local-docs/qimen/04-格局与断法.md`
8. `references/local-docs/qimen/10-专题格局与特殊时格.md`
9. `references/local-docs/qimen/12-风水与环境细化.md`
10. `references/local-docs/qimen/06-争议与校注.md`

## Dual-Chart Synthesis

When two charts exist in event mode:

1. complete the event-chart reading first, including the state layer and timing layer
2. complete the birth-chart reading second, with emphasis on long-term background and `年命`
3. compare agreements and tensions
4. state the combined reading
5. make clear which conclusion comes from which chart

Do not let the birth chart erase the event chart. The event chart is the primary chart.

## Timing Priority

When the user asks when something will happen in event mode:

1. infer timing from the event chart first
2. use the birth chart only to support, narrow, or warn against overconfidence
3. apply specialized timing corrections only after the main trigger path exists
4. do not let the birth chart replace an event-chart timing conclusion

Do not collapse timing into a single sentence like `很快` when the local timing docs support a narrower answer.

## Life-Trend Guardrails

In life-trend mode:

- do not force a `会不会发生 / 何时发生` frame when the user did not ask about a concrete event
- do not open the timing docs as the primary reading path
- do not manufacture a date, month, or 时辰 for `转运`
- do not expand unsupported subtopics into fixed four-part life reports

## Final Answer Content

Include:

- mode
- matter summary
- normalized time(s) actually used
- command(s) run
- main reading
- document-backed evidence
- reviewer outcome
- uncertainty, if still unresolved

In event mode also include:

- state-layer conclusion
- timing reading:
  - whether it happens
  - timing scale
  - main trigger point
  - specialized timing correction when material
  - backup window if needed

In life-trend mode also include:

- phase tendency
- environment relation
- whether changing environment or path appears more favorable
- any stable longer-term pressure layer that the docs actually support
