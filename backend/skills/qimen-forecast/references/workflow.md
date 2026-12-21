# Workflow

Use this file for execution order, command shapes, the runtime boundary, and the reviewer loop.

## Event Single-Chart Run

Use this path in event mode when only the event time is available.

1. Collect the matter.
2. Normalize the event time.
3. Run one event-chart CLI command.
4. Read the JSON result.
5. Interpret from the local docs.
6. Infer whether the event happens and when it is most likely to happen.
7. Send the analysis to the reviewer.
8. If needed, revise and resend.

## Event Dual-Chart Run

Use this path in event mode when both the event time and a complete birth datetime are available.

1. Collect the matter.
2. Normalize the event time.
3. Normalize the birth datetime.
4. Run the event chart.
5. Run the birth chart.
6. Interpret the event chart on its own.
7. Interpret the birth chart on its own.
8. Infer timing from the event chart first, then use the birth chart only as secondary support.
9. Synthesize the two readings.
10. Send the synthesis package to the reviewer.
11. If needed, revise and resend.

## Life-Trend Run

Use this path when the request has been routed to life-trend mode.

1. Collect the trend question.
2. Normalize the birth datetime.
3. Run one birth-chart CLI command.
4. Read the JSON result.
5. Interpret from the local docs with the life-trend order.
6. Answer only the trend layer: phase tendency, environment fit, and longer-term pressure points that the docs support.
7. Send the analysis to the reviewer.
8. If needed, revise and resend.

## Command Templates

Event chart:

```bash
bash scripts/run_qimen_chart.sh --date YYYY-MM-DD --hour HH --method 时家
```

Birth chart:

```bash
bash scripts/run_qimen_chart.sh --date YYYY-MM-DD --hour HH --method 时家
```

Trend chart:

```bash
bash scripts/run_qimen_chart.sh --date YYYY-MM-DD --hour HH --method 时家
```

The commands may use different dates and hours. Label them clearly as `event_chart` and `birth_chart`.
When life-trend mode is used, the only chart label should still be `birth_chart`.
If the current working directory is not the skill root, resolve the script path against the skill root before execution.

## Event Timing Output Requirement

Every completed event-mode run must make the timing layer explicit.

At minimum include:

- the state-layer conclusion that supports `会不会发生`
- whether the event is likely to happen at all
- whether the timing should be read at year, month, day, hour, or 时辰 scale
- the main trigger point
- any specialized timing correction that materially changed the baseline
- a backup window if the timing does not fully converge

Do not answer timing questions with only vague fast/slow language when the chart and docs support a narrower window.

## Life-Trend Output Requirement

Every completed life-trend run must make the trend layer explicit.

At minimum include:

- the phase tendency such as `推进 / 收缩 / 观望`
- whether the current environment appears supportive or consumptive
- whether changing environment or path appears more favorable
- any longer-term pressure layer that the docs and chart clearly support
- any important boundary where the chart does not justify further detail

Do not turn a life-trend run into a concrete event timing answer.

## Reviewer Loop Definition

Use one reviewer after the first draft.

Counting rule:

- first reviewer pass on the initial draft does not count as a revision round
- after that, allow at most 3 revision rounds
- total reviewer submissions therefore cap at 4: 1 initial review + at most 3 revised resubmissions

## Reviewer Invocation

If agent tools are available:

- spawn one review agent
- pass only the package defined in `references/reviewer-prompt.md`
- do not pass the full conversation history

If agent tools are unavailable:

- say that the mandatory reviewer step could not be completed
- stop unless the user explicitly accepts a degraded run

## Hard Stops

- Do not run the birth chart without the event chart in event mode.
- Do not run an extra event chart in life-trend mode.
- Do not require an event chart in life-trend mode.
- Do not use life-trend mode as a shortcut for a concrete event timing run.
- Do not merge the two charts before separate readings exist.
- Do not quote runtime-generated interpretation fields such as `jiuGongAnalysis`, `analysis`, or `suggestions` as the official conclusion.
- Do not skip the reviewer loop.
