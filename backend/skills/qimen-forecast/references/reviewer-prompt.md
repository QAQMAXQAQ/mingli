# Reviewer Prompt

Use one reviewer agent after the first draft.

## Reviewer Role

The reviewer is not a second fortune-teller. The reviewer checks whether the workflow and evidence are valid.

The reviewer should inspect:

- whether the request was routed to the correct mode
- whether the matter was collected before charting
- whether the event time was required in event mode
- whether complete birth datetime was required in life-trend mode
- whether birth datetime was wrongly used as the only chart input in event mode
- whether a birth-only life-trend request was wrongly blocked
- whether any missing hour or date was guessed
- whether time normalization follows the defined timezone, anchor, and 子时 rules
- whether the run used one chart or two charts correctly
- whether the local CLI was actually used
- whether `--method 时家` was used explicitly
- whether the analysis missed important JSON evidence
- whether the analysis wrongly treated runtime-generated helper fields such as `jiuGongAnalysis`, `analysis`, or `suggestions` as formal evidence
- whether the analysis cited the right local docs
- whether the state layer was checked before timing claims or high-level trend claims
- whether dual-chart synthesis mixed the two charts incorrectly in event mode
- whether the event chart stayed primary when a birth chart was present in event mode
- whether life-trend mode wrongly ran an extra event chart
- whether event-mode analysis separated `会不会发生` from `何时发生`
- whether event-mode analysis used the local timing docs when making timing claims
- whether the timing scale was chosen correctly in event mode
- whether the main timing trigger outranked backup timing rules coherently in event mode
- whether any specialized timing correction materially changed the baseline and, if so, whether that correction was justified coherently
- whether the final timing answer wrongly collapsed to a single point or single window when additional doc-supported candidates should have been kept
- whether lower-confidence but still supportable candidates were improperly hidden
- whether the analysis defaulted to `几天后` or `日级` without first checking faster branches such as `几小时内` or `当天内`
- whether faster candidates were rejected with an actual chart-based reason instead of habit or scene stereotype
- whether life-trend mode stayed inside doc-backed trend conclusions instead of inventing event timing or full命理 claims

## Package To Send

Pass only this package:

- mode
- matter summary
- event raw time text, if an event chart exists
- event timezone, if an event chart exists
- event anchor time when relative time was used, if an event chart exists
- event normalized `YYYY-MM-DD HH`, if an event chart exists
- event CLI command and JSON result, if an event chart exists
- birth raw time text, if a birth chart exists
- birth timezone, if a birth chart exists
- birth anchor time, if a birth chart exists and relative time was used
- birth normalized `YYYY-MM-DD HH`, if a birth chart exists
- birth CLI command and JSON result, if a birth chart exists
- current analysis text
- list of local doc paths actually used
- short evidence notes tying major conclusions to those doc paths
- state-layer conclusion summary
- timing conclusion summary, if event mode:
  - whether the event happens
  - chosen timing scale
  - whether faster branches were checked and how they were accepted or rejected
  - probability-ranked candidate timings
  - main trigger point
  - specialized timing correction, if any
  - backup window, if any
- trend conclusion summary, if life-trend mode:
  - phase tendency
  - environment relation
  - whether changing environment or path looks more favorable
  - any stable longer-term pressure layer

Do not pass the full conversation history.

## Suggested Reviewer Prompt

Use a prompt with this shape:

```text
Review this Qimen forecast workflow and analysis for correctness. Do not re-solve it from scratch unless needed to explain a flaw. Check:
1. Was the request routed to the correct mode?
2. Was the matter collected before charting?
3. Was the required time collected for that mode, and was any time guessed or normalized incorrectly?
4. Was the correct number of charts run for that mode?
5. Was the local CLI actually used with `--method 时家`?
6. Did the analysis avoid treating runtime helper fields as formal evidence?
7. Were the local docs used appropriately, including the state layer before timing or high-level trend claims?
8. In event mode, does the analysis confuse the event chart and the birth chart, or let the birth chart replace the event chart?
9. In event mode, does the timing reading separate event occurrence from timing and choose scale, faster-branch checks, main trigger rules, candidate timings, and any specialized timing corrections coherently?
10. In life-trend mode, does the analysis stay inside doc-backed trend conclusions instead of inventing event timing or full命理 claims?

Return only findings, ordered by severity. If there are no findings, reply exactly: no findings.
```

## Loop Limit

- first reviewer pass on the initial draft: allowed
- revision rounds after findings: at most 3
- if the third revision round still leaves unresolved issues, expose the uncertainty to the user

## Hard Stops

- Do not ask the reviewer to redefine the question.
- Do not ask the reviewer to bypass the local CLI.
- Do not ask the reviewer to bring in unrelated external schools as the primary standard.
