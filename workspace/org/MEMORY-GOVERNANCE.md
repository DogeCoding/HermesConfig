# 记忆与会话治理（Hermes `/compress` · `/usage` 对齐）

> 目标：**长对话不爆上下文**、**可检索**、**可审计**、**禁止空口记忆**。OpenClaw 无内置 slash 命令，用 **文件 + 定时索引 + 行为约定** 等价实现。

---

## 1. 周索引（自动生成）

- **产物**：`org/MEMORY-INDEX-WEEKLY.md`（由 `org/scripts/collect-memory-index.sh` 写入）。
- **调度**：`cron/jobs.json` → **`weekly-memory-index`**（每周日 10:15，`systemEvent` 跑脚本）。
- **枢衡动作**：周一首条或当周任意时刻 **`read`** 该索引；需细节则 **`read` 索引里列出的原始 `memory/*.md`**，再把**可复用结论**合并进 `workspace/MEMORY.md`（摘要 + 路径指针），**禁止**只凭索引正文臆造未读文件内容。

---

## 2. 长任务「压缩检查点」（对齐 `/compress`）

在单会话内推进 **>15 轮** 或 **跨日** 的大任务时，**主动插入**一条用户可见小结（飞书/私聊均可），并**落盘**：

1. 写 5～10 行到 `memory/当日.md`：**当前目标**、**已确认事实**、**未决问题**、**下一步**。
2. 若小结中有「可跨会话复用」的规则，追加到本岗 **`MEMORY.md`** 一条 bullet。

---

## 3. 用量与健康（对齐 `/usage`）

- 本机：`openclaw health`；日志：`openclaw logs --follow` 或 `~/.openclaw/logs/gateway.log`。
- **每周**在 `workspace/RETRO.md` 或 `org/RETRO-WEEKLY.md` 记一行：**本周高频失败类型**（工具名 + 根因关键词），供 `memory_search` 命中。

---

## 4. 与 `self-improving` 的分工

- **个人/项目教训长文**：`~/self-improving/`（技能已约定）。
- **组织级短事实与飞书纪律**：`MEMORY.md` + `org/*.md`。
- 避免两处写**矛盾**结论：一处详稿、另一处 **「见 self-improving/xxx」**。

---

## 5. 可选：启用「LLM 周汇总」隔离会话（默认关）

若你希望模型自动把索引合并进 `MEMORY.md`，可另加 **`sessionTarget: "isolated"`** 的 `agentTurn` 任务；**务必**在 `message` 中强制「只读 `MEMORY-INDEX-WEEKLY.md` 与所列路径，禁止编造」。默认**不启用**，以降低假话与成本；索引脚本已提供主要价值。
