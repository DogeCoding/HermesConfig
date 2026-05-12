# VPP（影视生产全链路平台）— OpenClaw / 飞书侧操作备忘

> **仓库**：`/Users/graves/Workspace/film-projects/video-production-platform`  
> **本机 Web 默认**：`http://127.0.0.1:3001`（可用 `WEB_PORT` 覆盖；与 `RUNBOOK-VPP.md` 一致）  
> **用途**：让枢衡（`main`）与主人在 **飞书** 上对话时，能稳定地「理解平台能力、代操作或指导主人点哪里」，而不靠对话里临时拼 URL。

---

## 1. 平台是什么（给 agent 的一句话）

**多用户项目 + 可组合能力管道（BullMQ Worker）+ 物料库 + 协作工作台（方舟 Coding / 可选子进程）+ 影视阶段 S1–S8 可视化**；脚本与密钥仍走 **`.env` + `VPP_SCRIPT_*` / `VPP_WORKFLOW_*` / `VPP_LIBRARY_URL_SKILL`**，与 `docs/VPP-OpenClaw-脚本沉淀.md` 一致。

---

## 2. 主人常用入口（飞书里可复述给主人）

| 能力 | Web 路径 | 说明 |
|------|-----------|------|
| 项目列表 | `/projects` | 创建项目、进详情 |
| 项目详情 | `/projects/{uuid}` | **制作方案**、物料库、协作、时间线、管道启动、分集、运行历史 |
| 运行详情 | `/runs/{uuid}` | 步骤、日志、产物路径 |
| 登录 | `/login` | 种子用户见 `RUNBOOK-VPP.md`（默认 `admin` / `admin`） |

深链给飞书卡片时，用 **`VPP_PUBLIC_URL` 或实际本机地址** 拼完整 URL（方案书 §2.4）。

---

## 3. 制作方案（即梦 / 小云雀 / Vidu）

- **位置**：项目详情 Tab **「制作方案」**。  
- **内容**：按供应商分栏的 **Markdown 说明与 SOP**、**非密钥环境变量**（写入 DB）、**默认视频方案**（`default_video_scheme`）。  
- **运行**：管道含 `video.generate` 时，Worker 设置 **`VPP_VIDEO_SCHEME`**，并把该项目下当前方案的非密钥变量以 **`schemeEnv`** 合并进子进程（见 `apps/worker/src/index.ts`）。  
- **密钥**：`VOLC_*`、`ARK_*` 等 **只放仓库根 `.env`**，不要写进平台数据库。  
- **经验来源**：仓库内默认模板合并了 `零下一百度生存日记漫剧/经验文档/视频生成问题记录-20260326.md` 与 OpenClaw **`jimeng-video-volc-sdk`** 技能路径说明。

---

## 4. 飞书侧「可操作」的边界（诚实口径）

- **当前**：飞书 **不内嵌** VPP UI；枢衡通过 **主人浏览器已登录的会话**、或 **CLI**、或后续 **HTTP API（方案书 §8）** 间接操作。  
- **CLI**（本机）：`npm run dev -w @vpp/cli -- login ...`、`project:list`、`project:create` 等（见 `RUNBOOK-VPP.md`）。  
- **agent 可执行**：在本机用 **Bash** 调 `vpp`/`npm run dev -w @vpp/cli`，或指导主人打开上述路径；需要无人值守集成时，走 **`/api/trpc`** 或专用 Route Handler（实施扩展）。

---

## 5. 与组织 RUNBOOK 的对应关系

- **film_phase S1–S8**：项目字段 `film_phase`，与 `~/.openclaw/org/RUNBOOK.md` 影视专线对齐；平台侧为可视化，**组织流程真源仍在 org**。  
- **职岗 agentId**：与 `ORG-CHART.md` 花名一致；Run 步骤主责见 `packages/api/src/modules.ts` 的 `MODULE_PRIMARY_AGENT`。

---

## 6. 会话启动时何时读本文

- 主人提到 **VPP、影视平台、即梦、小云雀、管道、物料库、项目详情** 并希望你 **代操作或给飞书可点击说明** 时：先读本文件，再查仓库内 **`RUNBOOK-VPP.md`**、**`.env.example`**、**`docs/VPP-OpenClaw-脚本沉淀.md`**。

路径硬规则：工具读写代码与配置时用 **`/Users/graves/Workspace/film-projects/video-production-platform/...`**，禁用 `~`。

---

## 7. 小说母本与 RUNBOOK `S2`（与剧绎衔接）

- **叙事与章节正文真源**仍在 **`film-projects/{项目}/`**（见 **`/Users/graves/.hermes/workspace/org/RUNBOOK.md`** 影视阶段 2）；VPP 管 **项目 / Run / 物料索引**，**不替代** `story/`、`progress.md` 等文件。  
- **编排**：枢衡按 **`/Users/graves/.hermes/workspace/org/WORKFLOW-NOVEL-CREATION.md`** 建任务单并填 **`vpp_project_id`**（若已建平台项目）；**执行**：**剧绎** 持 **`skills/novel-creation-harness`** 与 RUNBOOK 双岗规则。  
- **自我提升**：里程碑后 **`org/harness-runs/TASK-…/SUMMARY.md`** + **`/Users/graves/self-improving/`**（与主 **`workspace/skills/self-improving`** 一致）。
