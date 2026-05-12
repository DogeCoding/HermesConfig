# 飞书与网关安全（枢衡堂）

## 当前策略（见 `openclaw.json` → `channels.feishu`）

- **私聊**：`dmPolicy: allowlist`，仅 `allowFrom` 中的 **open_id**（主人 Graves）可与任意已绑定机器人私聊。
- **群聊**：`groupPolicy: allowlist` 且 `groupAllowFrom: []` — **暂不处理任何群消息**。若要在群内用机器人，必须显式写入群 `oc_xxx`，并在 `channels.feishu.groups.oc_xxx.allowFrom` 中仅列主人 open_id（或可信小号）。
- **网关**：`bind: loopback`，远程调用需自备隧道并保管 `gateway.auth.token`。

## 轮换与核对

- 修改 `allowFrom` 后 **重启网关**。
- `org/local.env` 中 `FEISHU_NOTIFY_OPEN_ID` 应与 `allowFrom` 为 **同一应用下** 的主人 open_id。
- 勿将 `openclaw.json`、`local.env` 提交 Git。

## 模型与工具

- 子 agent 已按职配不同 `model.primary`；**财务/交易/删库/对外付款** 类指令：无主人明确书面确认前 **拒绝执行**，并写入任务单待批。

## 高危工具与「显式批准」（Hermes 命令审批对齐）

以下操作 **必须先** 在回复中列出 **将要执行的精确命令/路径**，并等待主人 **明确同意**（飞书「可执行」/「准」等）后再调工具：

- 删除或覆盖：**`rm -rf`**、对 `/Users/graves/Data`、`*.tar.gz` 备份、生产库、**`openclaw.json`** 大面积替换。
- 网络与身份：`curl` 带密钥、`feishu` 发对外可见附件前未核对 `DELIVERY-FAITH.md`。
- 容器：`docker rm` / `sandbox recreate --all` 影响正在跑的长任务时，先确认无未保存产物。

拒绝模板：「该操作属高危，需主人书面确认后再执行；建议先写入 `org/tasks/TASK-*.md` 验收项。」

分会话要求见 **`RUNBOOK-SPAWN.md`**。
