# Resource Bindings

Resolve every path in this file relative to the skill root, which is the directory containing `SKILL.md`.
Do not hardcode machine-specific absolute paths. If you need an absolute shell path at runtime, derive it from the skill root first.

## Core Paths

- Skill root: `.`
- Chart wrapper: `scripts/run_qimen_chart.sh`
- Runtime root: `runtime`
- Docs root: `references/local-docs`
- Structured Qimen docs: `references/local-docs/qimen`
- Timing docs: `references/local-docs/qimen-timing`

## CLI Contract

Use the skill-bundled chart runtime, not hand calculation.

Primary command shape:

```bash
bash scripts/run_qimen_chart.sh --date YYYY-MM-DD --hour HH --method 时家
```

Use `--hour` with the normalized hour from `YYYY-MM-DD HH`.
If the current working directory is not the skill root, resolve `scripts/run_qimen_chart.sh` against the skill root before execution.

Keep the executed command text for the reviewer package.

## Docs Contract

Interpret only from the skill-bundled docs set rooted at:

```text
references/local-docs
```

When you cite a structured Qimen document, resolve it against the skill root at read time.

## Paths To Load Often

- `references/local-docs/qimen/index.md`
- `references/local-docs/qimen/02-排盘规则.md`
- `references/local-docs/qimen/03-用神与象意.md`
- `references/local-docs/qimen/08-用神状态与失效条件.md`
- `references/local-docs/qimen/04-格局与断法.md`
- `references/local-docs/qimen/09-双盘综合与出生盘辅助.md`
- `references/local-docs/qimen/10-专题格局与特殊时格.md`
- `references/local-docs/qimen/05-应用场景.md`
- `references/local-docs/qimen/11-专题场景扩展.md`
- `references/local-docs/qimen/12-风水与环境细化.md`
- `references/local-docs/qimen/06-争议与校注.md`
- `references/local-docs/qimen/07-十干克应与八门静应附录.md`
- `references/local-docs/qimen-timing/index.md`
- `references/local-docs/qimen-timing/05-应期规则主线.md`
- `references/local-docs/qimen-timing/08-专项应期规则补编.md`
- `references/runtime-boundary.md`

## Hard Stops

- Do not call the old repo CLI path from outside the skill.
- Do not use repo-external docs as the primary interpretation source when the skill-bundled docs already cover the topic.
- Do not cite runtime-generated interpretation fields such as `jiuGongAnalysis`, `analysis`, or `suggestions` as formal evidence.
