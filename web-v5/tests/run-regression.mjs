import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();
const testDir = path.resolve(rootDir, "tests/regression");
const outDir = path.resolve(rootDir, "tests/.compiled");

fs.mkdirSync(outDir, { recursive: true });

const testFiles = fs
  .readdirSync(testDir)
  .filter((f) => f.endsWith(".test.ts"))
  .sort();

if (testFiles.length === 0) {
  console.error("No *.test.ts files found in tests/regression");
  process.exit(1);
}

const compiledFiles = [];

for (const file of testFiles) {
  const entry = path.join(testDir, file);
  const outFile = path.join(outDir, file.replace(/\.ts$/, ".mjs"));
  await build({
    entryPoints: [entry],
    outfile: outFile,
    bundle: true,
    platform: "node",
    format: "esm",
    target: "node20",
    sourcemap: "inline",
    logLevel: "silent",
  });
  compiledFiles.push(outFile);
}

const result = spawnSync(process.execPath, ["--test", ...compiledFiles], {
  stdio: "inherit",
  cwd: rootDir,
});

process.exit(result.status ?? 1);
