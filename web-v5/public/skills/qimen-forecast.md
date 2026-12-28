---
name: qimen-forecast
description: "Manual-invocation Qimen Dunjia forecasting workflow. Use only when the user explicitly invokes `$qimen-forecast` or explicitly asks to use the 奇门预测 / 奇门遁甲预测 skill. Auto-route between event-prediction mode and life-trend mode. In event mode require the event's key time and optionally use a birth chart as secondary support. In life-trend mode allow a single birth chart when the user is asking about stage trends and provides a complete birth datetime. Normalize times, run the skill-bundled runtime in `时家` mode, interpret from the bundled docs, keep event timing separate from trend reading, ignore runtime-generated interpretation fields as formal evidence, and verify the analysis with a second agent."
---

# Qimen Forecast

Use this skill only for explicit invocation. Do not invoke it implicitly.

Ask and answer in the user's language. Keep Chinese domain terms such as `奇门遁甲`, `值符`, `值使`, `八门`, `九星`, `八神`, `十干克应`.

## Load Order

Read these files first on every run:

- `references/resource-bindings.md`
- `references/input-gates.md`
- `references/workflow.md`
- `references/runtime-boundary.md`

Read these files when their step starts:

- `references/time-normalization.md` before normalizing any time that is not already exact `YYYY-MM-DD HH`
- `references/interpretation-order.md`, `references/docs-map.md`, and `references/timing-inference.md` before interpreting any chart
- `references/reviewer-prompt.md` before starting the reviewer loop

## Core Workflow

### 1. Gate the request

Follow `references/input-gates.md`.

- Ask what the user wants to know before charting.
- Route the request to either event-prediction mode or life-trend mode.
- In event mode, require the event's key time.
- In life-trend mode, require a complete birth datetime.
- If the event has multiple candidate key moments, ask the user to choose one. Do not choose for them.
- If the question mixes trend and event language and both time types are present, default to life-trend mode.

### 2. Normalize times

Follow `references/time-normalization.md`.

- Normalize every time that the chosen mode will actually use to `YYYY-MM-DD HH`.
- Never guess a missing date or hour.
- If the raw input was not already exact `YYYY-MM-DD HH`, reflect the normalized result back before charting.
- Keep a trace package: raw time text, chosen timezone, anchor time when relative time is used, normalized `YYYY-MM-DD HH`.

### 3. Run the chart(s)

Follow `references/workflow.md` and `references/runtime-boundary.md`.

- Use the skill-local chart wrapper path from `references/resource-bindings.md`.
- In event mode, run exactly one chart when only the event time is available.
- In event mode, run exactly two charts when both the event time and a complete birth datetime are available.
- In life-trend mode, run exactly one birth chart.
- Use `--method 时家` explicitly.
- Do not calculate the chart by hand.
- Do not skip the CLI even if you think you already know the answer.
- Do not treat runtime-generated interpretation text as the verdict.

### 4. Interpret the JSON

Follow `references/interpretation-order.md`, `references/docs-map.md`, `references/timing-inference.md`, and `references/runtime-boundary.md`.

- Interpret from the docs bundled inside this skill.
- Read the chart in a fixed order instead of free-form improvisation.
- Run the state layer before any timing claim.
- Name which local documents support the main conclusions.
- In event mode, distinguish `会不会发生` from `何时发生`.
- In event mode, when the matter asks for timing, produce:
  - whether the event is likely to happen at all
  - whether the timing is best expressed as year, month, day, hour, or 时辰
  - all materially supportable candidate timings, not just a single preferred one
  - the main trigger point
  - any specialized timing correction that materially changed the baseline
  - any backup timing window
  - probability ordering across candidates such as `高 / 中 / 低`
- In dual-chart event mode, interpret the two charts separately before synthesizing them.
- Keep the event chart primary in event mode. The birth chart may support, narrow, or reduce confidence, but must not replace the event-chart conclusion.
- In life-trend mode, use the birth chart to answer only trend questions such as phase tendency, environment fit, and longer-term pressure points.
- Do not use life-trend mode to manufacture a concrete event timing answer.

### 5. Run the reviewer loop

Follow `references/reviewer-prompt.md`.

- Spawn one reviewer agent if agent tools are available.
- Pass only the minimum evidence package required by `references/reviewer-prompt.md`.
- Do not pass your full conversation history.
- If the reviewer raises issues, revise and resend.
- Allow at most 3 revision rounds after the first review pass.
- If the reviewer still finds unresolved issues after the third revision round, surface the uncertainty to the user.

If agent tools are unavailable, say that the mandatory reviewer step could not be completed and stop unless the user explicitly accepts a degraded run.

## Non-Negotiables

- Do not use this skill unless the user explicitly invoked it.
- Do not start charting before the matter is clear.
- Do not start event mode without the event's key time.
- Do not start life-trend mode without a complete birth datetime.
- Do not use birth datetime as a substitute for the event time inside event mode.
- Do not force an event time when the request has already been routed to life-trend mode.
- Do not run an extra event chart inside life-trend mode.
- Do not guess missing hours, dates, or candidate moments.
- Do not assume the current working directory is the repo root.
- Resolve internal files relative to the skill root.
- Do not hardcode machine-specific absolute paths.
- Do not use any runtime method other than `时家`.
- Do not skip the docs lookup.
- Do not turn life-trend mode into a full命理 or 八字 system.
- Do not cite runtime-generated interpretation fields such as `jiuGongAnalysis`, `analysis`, or `suggestions` as formal evidence.
- Do not skip the reviewer loop.
- In event mode, do not return only one timing point or one narrow window when the docs support additional plausible candidates.
- In event mode, do not hide lower-confidence but still doc-supported candidate timings merely because one candidate looks cleaner.
- In event mode, if the main candidate is precise, still provide surrounding candidate windows or alternate candidates with lower probability so the final set does not collapse to a single unprotected point.

## Final Answer Shape

Return a concise result that is easy to audit.

Always include:

- mode
- matter summary
- normalized time(s) actually used
- chart count and CLI command(s) used
- main reading with document-backed evidence
- reviewer outcome and whether revisions were made
- explicit uncertainty when the evidence or review loop did not fully converge

In event mode also include:

- state-layer conclusion with document-backed evidence
- timing reading with document-backed evidence:
  - whether the event happens
  - probability-ranked candidate timings:
    - `高概率`
    - `中概率`
    - `低概率`
  - main timing conclusion
  - specialized timing correction, if one materially changed the baseline
  - backup timing window, if needed
  - why the chosen timing rule outranked alternatives

In life-trend mode also include:

- phase tendency such as `推进 / 收缩 / 观望`
- environment relation such as `环境助我 / 环境耗我`
- whether changing environment or path appears more favorable
- any stable long-term pressure layer that the docs and chart actually support
- explicit note when a popular subtopic could not be expanded from the available evidence
