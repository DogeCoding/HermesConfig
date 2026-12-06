#!/usr/bin/env node
/**
 * Chiron KB review bridge — Cursor SDK, same contract as archived interview-quiz.
 * Usage: node review_agent.mjs < payload.json
 * Env: CURSOR_API_KEY (or loaded from interview-quiz server/.env)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRequire } from "node:module";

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
    const key = m[1];
    let val = m[2].trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvFile(QUIZ_ENV);
loadEnvFile(path.join(__dirname, ".env"));

const MODEL = process.env.CURSOR_MODEL || "composer-2.5";
const require = createRequire(import.meta.url);

async function loadSdk() {
  try {
    return await import(pathToFileURL(path.join(QUIZ_SDK, "dist", "index.js")).href);
  } catch {
    return await import("@cursor/sdk");
  }
}

function buildPrompt(body) {
  const isAlgo = body.kind === "algorithm" || body.answerMode === "swift";
  const hasRef = Boolean(String(body.reference || "").trim());
  const freeform = Boolean(body.freeform) || !hasRef;
  const correctnessRule = freeform
    ? `1. **以题干为准**定义正确性（本题为自由练习，可能无标准参考答案）。按题意与 iOS/算法面试通识判断；有「参考要点」时优先对齐要点。优化稿必须能通过题意下的典型正例与反例。不要发明与题意冲突的判定。`
    : `1. **以题干与参考答案为准**定义正确性；优化稿必须能通过题意下的典型正例与反例。不要发明与题意冲突的判定。`;
  const alignRule = freeform
    ? `5. 无完整参考答案时，给出面试官认可的主流正确写法；函数名可保留候选人习惯命名。`
    : `5. 优先对齐参考答案中的推荐方案（复杂度与核心结构）；函数名可保留候选人习惯命名。`;

  return `你是资深 iOS / 算法面试官。请评审候选人当前作答，并给出可执行的优化建议。
${freeform ? "\n【自由练习】无题库标准答案时，依据题干 + 行业通识 + 可选参考要点评审；不要因为缺少官方题解就一律判 fail。\n" : ""}
输出格式（必须严格遵守，不要 Markdown 围栏，不要其它说明）：
<<<JSON>>>
{"score":0,"verdict":"fail","missing":[],"wrong":[],"codeTips":[],"summary":""}
<<<REWRITE>>>
（优化稿正文，见规则）
<<<END>>>

JSON 字段说明（全部写在 <<<JSON>>> 与 <<<REWRITE>>> 之间，且必须是合法 JSON；不要把优化代码放进 JSON）：
- score: 0-100 整数
- verdict: "pass" | "weak" | "fail"
- missing: string[] 漏掉的关键点
- wrong: string[] 错误或不严谨处（尽量写成「输入 … → 期望 …；你的逻辑会 …」）
- codeTips: string[] 算法题专属；口述题用 []
- summary: string 一两句总评

<<<REWRITE>>> 与 <<<END>>> 之间是优化稿（userAnswer 非空时必填）：
- 算法 / Swift：必须是完整可套用的、**正确**的优化 Swift 源码（可用 // 注释写思路与复杂度）。禁止只给伪代码或「见 codeTips」。分数再高也要给可一键套用的推荐实现。
- 口述 / 面试简答：完整中文优化口述稿；可夹少量 API 名，不强制整段工程代码。
- 若 userAnswer 为空：score=0，verdict=fail，<<<REWRITE>>> 段可留空。

评分：要点覆盖、正确性、表述清晰、边界/复杂度（算法）。不要因措辞与参考答案不同就重扣。语气直接、可操作。

算法题额外硬性规则（务必遵守）：
${correctnessRule}
2. **先心算再下结论**：至少用 2～3 个具体输入逐步模拟用户代码（写出关键几步赋值/指针变化）。只有模拟确认会错，才写入 wrong；**禁止臆造「会得到 [2,1,2]」这类未推演的结论**。若与参考答案写法不同但模拟结果正确，不得判正确性失败，最多在 missing/codeTips 建议更清晰写法或口述补点。
3. 有效括号类题（含 LC20）：合法 = 类型匹配 + **后开先关（栈）**；等数量≠合法。经典反例必须按 false 处理："([)]"、"({)(})"、"({)}"；正例如 "()"、"{[]}"、"({[]})" → true。优化稿优先栈一次扫描；若附暴力删对方案须标注「仅开场/对照，非终稿」。
4. 优化稿只 push 合法左括号（或题干允许的字符），遇右括号用映射弹栈比对；结束 return stack.isEmpty。不要用「各类计数归零」冒充终稿。
${alignRule}
6. **排序 / 快排**：挖坑法（填坑）在内层带 \`l < r\`、比较用 \`>=\`/\`<=\`（或对称的 \`>\`/\`<\` 且保证指针推进）时是正确分区写法，与 Lomuto 等价可选，**不得仅因不是 Lomuto 就判错**。缺口述（最坏 O(n²)、不稳定、对比归并）应扣在 missing，verdict 可用 weak，不要因此判 fail。外层 \`var a = nums\` 再原地排是题面要求返回新数组时的常见写法，可提示「若允许改入参可省拷贝」，不宜当正确性硬伤。
7. score/verdict：正确性无误且主算法达标 → 即使缺口述也至少 weak（约 60–75），不要因「没写归并对比」打到 fail。

题型：${isAlgo ? "算法（Swift）" : "口述/面试简答"}
标题：${body.title || ""}
题干：
${body.prompt || ""}

思路参考（可空）：
${body.approach || "（无）"}

参考答案 / 参考要点：
${body.reference || "（无 — 请按题干与通识评审）"}

候选人作答：
${body.userAnswer || "（空）"}
`;
}

function normalizeReview(parsed, rewriteOverride) {
  const score = Math.max(0, Math.min(100, Number(parsed.score) || 0));
  let verdict = parsed.verdict;
  if (verdict !== "pass" && verdict !== "weak" && verdict !== "fail") {
    verdict = score >= 75 ? "pass" : score >= 45 ? "weak" : "fail";
  }
  const rewrite =
    rewriteOverride !== undefined ? rewriteOverride : String(parsed.rewrite || "");
  return {
    score,
    verdict,
    missing: Array.isArray(parsed.missing) ? parsed.missing.map(String) : [],
    wrong: Array.isArray(parsed.wrong) ? parsed.wrong.map(String) : [],
    rewrite: rewrite.trim(),
    codeTips: Array.isArray(parsed.codeTips) ? parsed.codeTips.map(String) : [],
    summary: String(parsed.summary || ""),
  };
}

function escapeRawNewlinesInJsonStrings(src) {
  let out = "";
  let inString = false;
  let escaped = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inString) {
      if (escaped) {
        out += ch;
        escaped = false;
        continue;
      }
      if (ch === "\\") {
        out += ch;
        escaped = true;
        continue;
      }
      if (ch === '"') {
        out += ch;
        inString = false;
        continue;
      }
      if (ch === "\n") {
        out += "\\n";
        continue;
      }
      if (ch === "\r") {
        out += "\\n";
        continue;
      }
      if (ch === "\t") {
        out += "\\t";
        continue;
      }
      out += ch;
      continue;
    }
    if (ch === '"') inString = true;
    out += ch;
  }
  return out;
}

function parseJsonObject(slice) {
  try {
    return JSON.parse(slice);
  } catch {
    const repaired = escapeRawNewlinesInJsonStrings(slice).replace(/,\s*([}\]])/g, "$1");
    return JSON.parse(repaired);
  }
}

function firstBalancedObject(src) {
  const start = src.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < src.length; i++) {
    const ch = src[i];
    if (inString) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === "\\") {
        escaped = true;
        continue;
      }
      if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      continue;
    }
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  return null;
}

function extractJson(text) {
  const raw = (text || "").trim();
  if (!raw) throw new Error("模型返回为空");
  const tagged = raw.match(
    /<<<JSON>>>\s*([\s\S]*?)\s*<<<REWRITE>>>\s*([\s\S]*?)\s*<<<END>>>/i
  );
  if (tagged) {
    const jsonPart = tagged[1].trim();
    const rewritePart = tagged[2];
    const obj = firstBalancedObject(jsonPart) || jsonPart;
    return normalizeReview(parseJsonObject(obj), rewritePart);
  }
  const fenced = raw.match(/```json\s*([\s\S]*?)```/i);
  const candidate = (fenced ? fenced[1] : raw).trim();
  const slice = firstBalancedObject(candidate);
  if (!slice) throw new Error("模型未返回 JSON 对象");
  return normalizeReview(parseJsonObject(slice));
}

async function main() {
  const raw = fs.readFileSync(0, "utf8");
  const body = JSON.parse(raw || "{}");
  const apiKey = process.env.CURSOR_API_KEY;
  if (!apiKey) {
    console.log(
      JSON.stringify({
        error: "缺少 CURSOR_API_KEY（interview-quiz/server/.env 或 kb/web/.env）",
        status: 503,
      })
    );
    process.exit(0);
  }
  if (!String(body.userAnswer || "").trim()) {
    console.log(
      JSON.stringify({
        status: 400,
        error: "请先填写作答再检测。",
        review: {
          score: 0,
          verdict: "fail",
          missing: ["尚未作答"],
          wrong: [],
          rewrite: "",
          codeTips: [],
          summary: "编辑器为空，无法评审。",
        },
      })
    );
    process.exit(0);
  }

  const { Agent, CursorAgentError } = await loadSdk();
  try {
    const run = await Agent.prompt(buildPrompt(body), {
      apiKey,
      model: { id: MODEL },
      local: { cwd: QUIZ_ROOT, settingSources: [] },
      tools: [],
    });
    if (run.status === "error") {
      console.log(
        JSON.stringify({
          status: 502,
          error: run.error?.message || "Cursor Agent 运行失败",
          runId: run.id,
        })
      );
      process.exit(0);
    }
    const review = extractJson(run.result || "");
    console.log(
      JSON.stringify({
        status: 200,
        review,
        meta: {
          runId: run.id,
          model: MODEL,
          durationMs: run.durationMs,
          usage: run.usage,
        },
      })
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const planHint =
      err && /plan_required|not available for free users/i.test(msg)
        ? "（Cursor API Key 账号需具备 Cloud Agent / Pro）"
        : "";
    console.log(
      JSON.stringify({
        status: 502,
        error: msg + planHint,
        retryable: Boolean(err?.isRetryable),
      })
    );
  }
}

main().catch((err) => {
  console.log(JSON.stringify({ status: 500, error: String(err?.message || err) }));
});
