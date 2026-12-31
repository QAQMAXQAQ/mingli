const fs = require("node:fs");
const path = require("node:path");
const gradle = path.join(__dirname, "android/app/build.gradle");
const version = require("./package.json").version;
if (version !== require("../package.json").version) throw Error("Web and APK versions differ");
const source = fs.readFileSync(gradle, "utf8");
const updated = source
  .replace(/versionCode\s+\d+/, "versionCode 2")
  .replace(/versionName\s+"[^"]+"/, 'versionName "' + version + '"');
if (!updated.includes("versionCode 2") || !updated.includes('versionName "' + version + '"')) {
  throw Error("Unexpected Capacitor Android template");
}
fs.writeFileSync(gradle, updated);
