# Input Gates

Charting is blocked until the request has been routed to one of two modes.

## First Pass

Ask what the user wants to know.

The first pass must establish:

- the matter itself
- whether this is a concrete event question or a life-trend question
- the event's key time when the request is event mode
- the complete birth datetime when the request is life-trend mode
- whether a second chart is needed in event mode

## Auto Routing

Route to event-prediction mode when:

- the user is asking about a concrete matter
- the matter depends on a specific event node
- success or timing of the event is the main question

Route to life-trend mode when:

- the user is asking about current phase, overall trend, long-term direction, or environment switching
- a complete birth datetime is available

If both event-style and trend-style signals are present:

- choose event mode when the question is clearly about a concrete event
- choose life-trend mode when the question is clearly about stage trend or overall fortune
- if the wording is mixed and both time types are available, default to life-trend mode

## Event Mode Requirements

The event's key time is mandatory in event mode.

Allowed:

- event time only -> one event chart
- event time + complete birth datetime -> one event chart plus one birth chart

Blocked:

- birth information only
- date without hour
- vague time such as `晚上`, `下午`, `那天`

If the matter is event mode and the user gives only birth information, keep asking until you get the event time.

## Life-Trend Mode Requirements

The complete birth datetime is mandatory in life-trend mode.

Allowed:

- birth datetime only -> one birth chart
- birth datetime + event time -> still one birth chart when the request has been routed to life-trend mode

Blocked:

- birth date without hour
- vague birth time such as `凌晨`, `傍晚`, `差不多中午`
- trying to use life-trend mode as a substitute for a concrete event prediction

## Multiple Candidate Moments

This rule applies to event mode.

If the same matter has several plausible key moments, do not choose one yourself.

Examples:

- 报名时间 vs 面试时间
- 签约时间 vs 实际入职时间
- 起诉时间 vs 开庭时间
- 认识时间 vs 确认关系时间

Ask the user which moment should anchor the chart.

If the user is explicitly asking `什么时候发生`, do not proceed until the targeted event node is unambiguous.

Examples:

- 面试何时出结果 vs 何时入职
- 什么时候签约 vs 什么时候回款
- 什么时候有消息 vs 什么时候真正发生

## Birth Datetime Rules In Event Mode

Birth datetime is optional in event mode and can only become the second chart.

If birth information is incomplete:

- continue with the event chart once the event time is complete
- do not invent the missing birth fields
- say that the birth chart cannot be started yet

## Ask In This Order

1. Matter: `你要问的是什么？如果是具体事件，请直接说是哪件事；如果是整体趋势，也直接说你最关心的方向。`
2. Route the mode from the matter.
3. If event mode: `这件事最关键的时间点是什么？请给到公历年月日和小时，或给能唯一换算到这个格式的时间表达。`
4. If life-trend mode: `请给完整的出生年月日和小时，必须是公历并精确到小时。`
5. If event mode and the user wants background support: `如果你希望我同时参考出生盘，请再给完整的出生年月日和小时。`

## Hard Stops

- Do not start a chart before the matter is clear.
- Do not start event mode before the event time is clear.
- Do not start life-trend mode before the birth datetime is clear.
- Do not force an event time after the request has already been routed to life-trend mode.
- Do not treat birth datetime as sufficient for an event-mode run.
- Do not choose among several candidate event moments without asking.
