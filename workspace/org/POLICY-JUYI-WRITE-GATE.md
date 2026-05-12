# 剧绎（`juyi`）扩展读权限与「写闸」（枢衡 · 主人审批）

> **配置真源**：`openclaw.json` → `agents.list` 中 **`id: juyi`** 的 **`tools.fs`** 与 **`sandbox.docker.binds`**。  
> **安全前提**：剧绎会话仍走 **Docker 沙箱**（`sandbox.mode: all`）；**写**默认只允许落在 **已绑定为 `rw` 的卷** 与 **本岗 workspace**；**读**扩大到宿主机（见下）。

---

## 1. 读权限：为什么仍会说「沙箱限制读不了 org」？

OpenClaw 在 **`sandbox.mode: all`** 下，**`read` / `write` / `edit` 仍走「沙箱 FS bridge」**：路径必须先映射到 **`openclaw.json` → `juyi.sandbox.docker.binds`**（以及 workspace / agent workspace 自动挂载）里的某一棵目录树，否则会报 **Path escapes sandbox root** 一类错误。

**`tools.fs.workspaceOnly: false` 的含义**（易误解）：它只是 **关掉「只读 workspace 根」的那层 UI/包装**，**并不是**把 `read` 变成「任意本机路径不经映射可读」。在 **沙箱仍开启** 时，**`read` 与 `write` 一样要经过 bridge 的挂载表**。

### 1.1 推荐路径（按工具选用）

| 场景 | 推荐写法 | 说明 |
|------|-----------|------|
| **`read` 读组织规范** | 宿主机绝对路径 **`/Users/graves/.hermes/workspace/org/...`**（须已在 `binds` 覆盖范围内） | 与当前 `juyi` 配置一致；**改 `openclaw.json` 后须重启网关** 才生效。 |
| **短路径（容器内真路径）** | **`/openclaw-org/RUNBOOK.md`** 等 | 由绑定 **`/Users/graves/.hermes/workspace/org:/openclaw-org:ro`** 提供，便于自检「是否在挂载内」。 |
| **`exec` + `cat` / `rg`（在容器里跑）** | **`/host-openclaw/org/...`** 或 **`/openclaw-org/...`** 或 **`/host-users/graves/...`** | **禁止**在容器里用未挂载的 **`/Users/graves/...`** 原样路径（容器文件系统里没有这棵树）。 |

### 1.2 仍失败时的自检清单

1. **网关是否已重启**（配置热加载若未开，旧容器仍无新 `binds`）。  
2. **`read` 的路径**是否为 **绝对路径**（禁用 `~`）。  
3. 若用 **`exec`**：是否改成了 **`/host-openclaw/...`** 或 **`/openclaw-org/...`**。  
4. 仍不行：在主机上执行 **`docker inspect <剧绎沙箱容器名>`** 看 **Mounts** 是否含上述 bind（容器名以网关日志为准）。

**未挂载**到容器的系统路径，`exec` **不可见**；要新增只读卷须在 **`binds`** 增加 **`:ro`** 并由主人评估暴露面。

---

## 2. 写权限（默认允许范围）

剧绎 **`write` / `edit` / `apply_patch`** 仍须遵守 OpenClaw 沙箱与工具边界，默认可直接落盘的主要范围：

- **`/Users/graves/.hermes/workspace/juyi/`**（本岗 workspace）  
- **`/Users/graves/Workspace/`**（与默认一致，经 `:rw` 绑定为 `projects` / `host-workspace`）

**禁止**：在未获 **写闸批准** 前，对 **上述范围之外** 的路径执行 `write`/`edit`/`apply_patch`（含 `rm` 等破坏性命令）。

---

## 3. 「写闸」流程（受限路径 → 枢衡 → 主人）

当剧绎需要写入 **允许读但不在默认写范围内** 的路径（例如 `~/Workspace/小说库/...` 若未落在已绑定 rw 卷、或系统配置目录等）：

1. **剧绎**停止直接写入；在飞书或会话中发出 **写闸申请**，至少包含：  
   - **目标绝对路径**（禁用 `~`）  
   - **变更摘要**（新建 / 覆盖哪一段 / 是否可逆）  
   - **关联任务单** `org/tasks/TASK-*.md`（若有）  
2. **枢衡（`main`）** 汇总为 **一条主人可决策** 的消息（Go / No-Go / 改路径）；**不得**代主人批准高风险写入。  
3. **主人**明确回复 **批准** 后，由 **枢衡（`sandbox.mode: off`）** 或主人指定的 **匠作** 执行实际 **`write`/`edit`**，再把 **产物路径** 写回任务单 **`artifact_paths`**，并 `@剧绎` 继续。  
4. **剧绎**仅在收到「已写入」的 **绝对路径** 与内容确认后，再基于该文件继续创作。

**应急**：若主人希望剧绎 **自行**写入某目录一段时间，须在 **`openclaw.json`** 的 **`juyi.sandbox.docker.binds`** 中 **显式增加 `:rw` 绑定**（仍建议最小目录），并记录在任务单或 `harness-runs` 摘要中。

---

## 4. 与现有规范的关系

- **`DELIVERY-FAITH.md`**：飞书不编造路径；写闸落地后才能在回复中写 **已存在** 的绝对路径。  
- **`SECURITY.md`**：私聊白名单、高危工具；写闸 **不** 绕过司驳对工程变更的终局要求。  
- **`HARNESS-OPENCLAW-DESIGN.md`**：剧绎为 P2 执行面；跨岗写由 P1 枢衡在主人批准后执行，符合编排边界。

---

## 5. 审计与复盘

- 每次 **写闸** 在任务单或当日 **`memory/YYYY-MM-DD.md`** 留 **一行**：路径 + 批准人 + 执行岗。  
- 里程碑后 **`org/harness-runs/TASK-…/SUMMARY.md`** 可汇总「是否曾启写闸、为何需要」。
