# 新 Agent 工作区模板

复制到 `~/.openclaw/workspace-<agentId>/` 后按 `MEMORY.md` / `CONTEXT.md` 首行占位符替换。

推荐一键：

```bash
bash ~/.openclaw/org/scripts/bootstrap-agent-workspace.sh <agentId>
```

然后在 `openclaw.json` 的 `agents.list` 里增加对应 `id` 与 `workspace` 路径。
