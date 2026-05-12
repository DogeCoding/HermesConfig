# Hermes 记忆与复盘契约（记忆 · 上下文 · 反馈）

> 参考 [Hermes Agent](https://github.com/NousResearch/hermes-agent)：**持久记忆、会话可检索、上下文文件、闭环改进**。  
> 本文是 **多岗协作 + 组织镜像（`org/`）** 下的行为真源：用 **Markdown 文件 + 轮末写盘 + 可选 cron** 固定习惯，不依赖旧产品名称。

**组织镜像根（真源之一）**：`/Users/graves/.hermes/workspace/org/`

---

## 1. 问题根因（为何「像失忆」）

| 现象 | 常见原因 |
|------|----------|
| 换会话不记得 | 模型无状态；**未读** `MEMORY.md` / `memory/日期.md` / `CONTEXT.md` |
| 不会自动记 | **轮末未写盘**；只口头「记住了」 |
| 无反馈优化 | **无复盘条目**；`AGENTS.md`/技能未更新 |
| 飞书岗更糟 | 旧约定写「仅主会话读 MEMORY」→ **岗上从不加载长期记忆** |

**对策**：各岗 **每会话必读** `MEMORY.md`（内容为**岗设安全**的事实与流程，不写极敏私域）；极敏仍归 **枢衡 `main` workspace** 或主人自管。

---

## 2. 记忆分层（对应 Hermes 的 memory / context files）

| 层级 | 路径 | 用途 | 写入频率 |
|------|------|------|----------|
| **日札** | `<workspace>/memory/YYYY-MM-DD.md` | 当轮事实、命令、链接 | 每轮可记 |
| **岗史** | `<workspace>/MEMORY.md` | 可复用结论、坑、项目清单摘要 | 有学习信号就更新 |
| **项目快表** | `<workspace>/CONTEXT.md` | 多项目并行时的「当前事实表」（可选） | 项目切换时更新 |
| **复盘** | `<workspace>/RETRO.md` | 周复盘模板与记录 | 每周或里程碑 |
| **组织** | 上表 **组织镜像根** 下的 `*.md`、`tasks/` 等 | RUNBOOK、任务单、门禁 | 按流程 |

**枢衡扩展**：`~/self-improving/`（`self-improving` 技能）与上表 **互补**，不重复写矛盾结论；一处详稿、另一处 **摘要 + 链接**。

---

## 3. 工具（`memory_search` / `memory_get`）

- 长会话前：对 **本 workspace** 与 **组织镜像 `org/`** 做 `memory_search`，避免重复踩坑。
- 写入仍以 **文件编辑** 为主（`MEMORY.md`、`memory/日期.md`），工具作检索。

---

## 4. 轮末必检（自动记忆 + 反馈优化 · **每岗每轮**）

在回复主人**之前**，自问并执行（至少命中一条即写盘）：

1. **是否有新事实**（项目路径、API 版本、验收命令、群 ID）→ 更新 `MEMORY.md` 或当日 `memory/*.md`。
2. **是否被纠正 / 失败重试** → `MEMORY.md` 加一条「避坑」；大教训同步 `~/self-improving/corrections.md`（若适用）。
3. **是否重复第三次教同一工具** → 更新 `TOOLS.md` 或 `AGENTS.md` 或对应 **skill**。
4. **是否完成一阶段** → `RETRO.md` 写三行：做得好的 / 需改进 / 下一动作。

**禁止**：只说「已记住」而不 `read`/`edit` 落盘。

---

## 5. 定时（Hermes `cron`）

- **`~/.hermes/cron/jobs.json`**（及网关侧等价配置）中可维护周期任务；组织侧若保留 **`weekly-memory-index`**：由 `systemEvent` 触发 `org/scripts/collect-memory-index.sh`，生成 **`org/MEMORY-INDEX-WEEKLY.md`**（近 30 天各岗 `memory/*.md` 摘录索引）。
- **治理说明**：长对话压缩检查点、用量与健康、可选 LLM 周汇总等见 **`MEMORY-GOVERNANCE.md`**。
- 频率：**勿过高**（避免刷屏与假话）；默认**不**自动开「LLM 合并周记」隔离任务（见 `MEMORY-GOVERNANCE.md` §5）。

---

## 6. 新起 Agent / 新飞书岗（必须做）

1. 在 **Hermes** 侧为该岗建立 **profile**（或网关路由条目）并指向独立 **workspace** 目录（可与组织镜像中各岗目录对齐）。  
2. 初始化工作区文件：  
   `bash /Users/graves/.hermes/workspace/org/scripts/bootstrap-agent-workspace.sh <agentId>`  
   或手拷 `org/templates/agent-workspace/` 下模板到目标 workspace。  
3. 在 `org/ORG-CHART.md`（或你们维护的 org 图）登记职岗与飞书绑定。  
4. 首条 `MEMORY.md` 写明：**agentId、默认读哪些 org 文件、禁止事项**。

---

## 7. 应用到「所有项目」

- **代码仓库**：各项目根保留 `AGENTS.md` / `RUNBOOK.md`（若已有）；与 Hermes 各岗通过 **绝对路径** 在 `AGENTS.md` 中对齐。  
- **Hermes 分岗**：在 `CONTEXT.md` 维护 **项目名 → 路径 → 阶段** 表；换项目时先更新再干活。  
- **VPP**：平台内上下文注入见 workspace 内 `VPP-PLATFORM.md`（与本文互补）。

---

## 8. 与历史安装的边界

- 若机器上仍存在旧家目录，可用 **`hermes claw migrate`** 做一次性导入（自愿、先 `--dry-run`）。  
- 本文只规范 **可文件化** 的行为模式，保持 **多岗 + org + 飞书** 架构；CLI 与子命令以当前 `hermes --help` 为准。
