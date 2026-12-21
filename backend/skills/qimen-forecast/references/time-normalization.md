# Time Normalization

Normalize every usable time to:

```text
YYYY-MM-DD HH
```

Use the normalized hour with the local CLI `--hour` flag.

## Timezone Rule

Default timezone: `Asia/Shanghai`.

If the user explicitly gives another timezone, keep that timezone for normalization and for the final `YYYY-MM-DD HH`. Do not convert it again to the machine timezone before calling the CLI.

## Supported Input Types

- numeric Gregorian time, for example `2026-03-31 23:40`
- natural-language time, for example `明天晚上十一点`, `上周二凌晨一点`
- shichen labels, for example `子时`, `酉时`

If the input cannot be uniquely normalized, ask again. Do not guess.

## Relative-Time Anchor

For relative expressions such as `明天`, `后天`, `上周二`, first determine an anchor time:

- if the user did not specify a timezone, use the current turn's time in `Asia/Shanghai`
- if the user specified a timezone, use the current turn's time in that timezone

Keep the anchor in the trace package for the reviewer.

## Hour Handling

When the user gives a modern clock time with minutes:

- keep the local calendar day after timezone resolution
- apply any explicit cross-day rule below
- drop the minutes and keep the hour as `HH`

Examples:

- `2026-03-31 18:30` -> `2026-03-31 18`
- `2026-03-31 01:20` -> `2026-03-31 01`

## Shichen Mapping

Use these fixed entry hours for shichen labels:

- 子时 -> `23`
- 丑时 -> `01`
- 寅时 -> `03`
- 卯时 -> `05`
- 辰时 -> `07`
- 巳时 -> `09`
- 午时 -> `11`
- 未时 -> `13`
- 申时 -> `15`
- 酉时 -> `17`
- 戌时 -> `19`
- 亥时 -> `21`

## Cross-Day Rule For 子时

Use this rule exactly:

- explicit `23:00` to `23:59` -> same calendar day, hour `23`
- explicit `00:00` to `00:59` -> previous calendar day, hour `23`
- `某日子时` without saying whether it means `00:xx` or `23:xx` -> ambiguous, ask again

Examples:

- `2026-04-01 00:30` -> `2026-03-31 23`
- `2026-04-01 23:20` -> `2026-04-01 23`

## Confirmation Rule

If the user's original input was not already exact `YYYY-MM-DD HH`, reflect the normalized result back before charting.

Examples:

- `你这次问事时间我按 2026-03-31 23 起盘。`
- `你的出生时间我按 1992-08-14 05 作为第二盘。`

## Trace Package

Keep these fields for the reviewer package:

- raw time text
- chosen timezone
- anchor time when relative time was used
- normalized `YYYY-MM-DD HH`

## Hard Stops

- Do not guess a missing hour.
- Do not guess which calendar day a relative expression refers to if the anchor does not make it unique.
- Do not guess whether `某日子时` means `00:xx` or `23:xx`.
