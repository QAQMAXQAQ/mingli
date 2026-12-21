#!/usr/bin/env node

const qimen = require("../lib/qimen");

function printHelp() {
  console.log(`用法:
  node cli/qimen.js --date YYYY-MM-DD [--time HH:mm] [--hour HH] [--method 时家] [--purpose 综合] [--location 默认位置]

示例:
  node cli/qimen.js --date 2026-03-31 --hour 18
  node cli/qimen.js --date 2026-03-31 --time 18:30 --purpose 财运
`);
}

function parseArgs(argv) {
  const args = {};

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith("--")) {
      throw new Error(`无法识别的参数: ${token}`);
    }

    const key = token.slice(2);
    const value = argv[i + 1];
    if (!value || value.startsWith("--")) {
      throw new Error(`参数缺少取值: --${key}`);
    }
    args[key] = value;
    i++;
  }

  return args;
}

function normalizeTime(args) {
  if (args.time && args.hour) {
    throw new Error("--time 和 --hour 只能二选一");
  }

  if (args.time) {
    if (!/^\d{1,2}:\d{2}$/.test(args.time)) {
      throw new Error("--time 格式必须是 HH:mm");
    }
    return args.time.padStart(5, "0");
  }

  if (args.hour) {
    if (!/^\d{1,2}$/.test(args.hour)) {
      throw new Error("--hour 必须是 0-23 的整数");
    }
    const hour = Number(args.hour);
    if (hour < 0 || hour > 23) {
      throw new Error("--hour 必须在 0 到 23 之间");
    }
    return `${String(hour).padStart(2, "0")}:00`;
  }

  return "00:00";
}

function buildDate(dateText, timeText) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText)) {
    throw new Error("--date 格式必须是 YYYY-MM-DD");
  }

  const date = new Date(`${dateText}T${timeText}:00`);
  if (Number.isNaN(date.getTime())) {
    throw new Error("无法解析给定的日期时间");
  }

  return date;
}

function main() {
  try {
    const argv = process.argv.slice(2);
    if (argv.length === 0 || argv.includes("--help")) {
      printHelp();
      process.exit(argv.length === 0 ? 1 : 0);
    }

    const args = parseArgs(argv);
    if (!args.date) {
      throw new Error("缺少必填参数 --date");
    }

    const time = normalizeTime(args);
    const date = buildDate(args.date, time);

    const options = {
      type: args.type || "四柱",
      method: args.method || "时家",
      purpose: args.purpose || "综合",
      location: args.location || "默认位置",
    };

    const result = qimen.calculate(date, options);
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(`错误: ${error.message}`);
    console.error("使用 --help 查看用法");
    process.exit(1);
  }
}

main();
