#!/usr/bin/env node
/** 日新系列编排草案。stdin JSON → stdout {tasks:[...]}。失败非0。 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const QUIZ_ROOT = path.resolve(
  process.env.INTERVIEW_QUIZ_ROOT ||
    path.join(process.env.HOME || "", "Data/Archive/interview-quiz")
);
const QUIZ_ENV = path.join(QUIZ_ROOT, "server", ".env");
const QUIZ_SDK = path.join(QUIZ_ROOT, "server", "node_modules", "@cursor", "sdk");

function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let val = m[2].trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'")))
      val = val.slice(1, -1);
    if (!process.env[m[1]]) process.env[m[1]] = val;
  }
}
loadEnvFile(QUIZ_ENV);
loadEnvFile(path.join(__dirname, ".env"));

const MODEL = process.env.CURSOR_MODEL || "composer-2.5";

async function loadSdk() {
  try {
    return await import(pathToFileURL(path.join(QUIZ_SDK, "dist", "index.js")).href);
  } catch {
    return await import("@cursor/sdk");
  }
}

function readStdin() {
  return fs.readFileSync(0, "utf8");
}

function extractJson(text) {
  const m = text.match(/\{[\s\S]*\}/);
  if (!m) throw new Error("no json");
  return JSON.parse(m[0]);
}

const body = JSON.parse(readStdin() || "{}");
const prompt = `你是日新计划助手。根据系列目标，输出本周可执行任务编排草案。
只输出一个 JSON 对象，不要 Markdown 围栏。格式：
{"tasks":[{"title":"...","date":"YYYY-MM-DD","estimate_min":30,"track":"job","kind":"review","notes":"...","keep_id":false}]}

规则：
- 最多 8 条；title 短；date 必须在本周且 >= today
- week_start=${body.week_start} today=${body.today}
- mode=${body.mode} name=${body.name}
- goal: ${body.goal || "（无）"}
- 已有任务(JSON)：${JSON.stringify(body.existing || []).slice(0, 4000)}
- mode=replan 时尽量 keep_id=true 保留未完成任务的 id，只改 date
- 不要写日历，不要假设用户已完成
`;

try {
  if (!process.env.CURSOR_API_KEY) throw new Error("no key");
  const sdk = await loadSdk();
  const Agent = sdk.Agent || sdk.default?.Agent;
  if (!Agent) throw new Error("no Agent");
  // Prefer simple generate if available; else fail to heuristic
  if (typeof sdk.generateText === "function") {
    const r = await sdk.generateText({ model: MODEL, prompt });
    const parsed = extractJson(String(r.text || r));
    process.stdout.write(JSON.stringify(parsed));
    process.exit(0);
  }
  throw new Error("no generateText");
} catch (e) {
  process.stderr.write(String(e && e.message || e));
  process.exit(2);
}
