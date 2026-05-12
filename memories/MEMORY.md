MEMORY: **备份**：主人说「做备份」= 执行 `bash /Users/graves/Data/OpenclawBackup/backup-hermes.sh`（`@backup-hermes.sh` 同指）。归档在 `/Users/graves/Data/OpenclawBackup/archives/hermes-*.tar.gz`，**只保留最近 5 个**，超出则删最旧（`OPENCLAW_BACKUP_KEEP` 可改个数）。环境变量 **`OPENCLAW_BACKUP_ROOT`** 可覆盖备份根目录。
§
MEMORY: **2026-03-23 观测**：`hermes.json` 已设 `logging.level: debug`；后续看 `/tmp/hermes/hermes-*.log`、`hermes logs --follow` 与飞书体感，再决定是否收日志级别。
§
MEMORY: **已做调优**：A1 枢衡 SOUL 收紧飞书中间禁言；B3 飞书 `renderMode: raw`、`textChunkLimit: 16000`；B4 `blockStreamingDefault`+`message_end`+`blockStreamingCoalesce`+飞书 `blockStreaming: true`；B5 全局 `hermes` 升级后若插件路径报错，把 `plugins.load.paths` 指到 `.../hermes/dist/extensions/feishu`（非旧版 `extensions/feishu`）。
§
MEMORY: **飞书 `/new`（2026-03-27）**：群内需 **@机器人** 发 `/new`；成功后 **session key 仍为** `agent:…:feishu:group:…`（会话列表**不会**多一行），但会换内部 `sessionId`/transcript，**模型上下文已清空**。**纯文字不再 400**、助手明确「新的开始」即表示生效。仪表盘仍可能向上翻到**归档前的旧消息**，属展示/审计，**不等于**仍整段送入模型。
§
MEMORY: **项目空间约定**：可交付项目只在 `~/Workspace/<项目名>/`。沙箱内同一主机目录挂 **`/host-workspace/…`** 与 **`/projects/…`**（两条 `binds`）。配置只有 **`binds`**，没有 `volumes`；**勿**挂到 `/workspace/*`（保留给 Hermes）。`json` 里用绝对路径 `/Users/graves/Workspace`，勿用 `~`。外挂目录需 `dangerouslyAllowExternalBindSources: true`。
§
MEMORY: **Edit/Write 路径硬规则**：工具 `read`/`edit`/`write` 传参**禁止 `~/Workspace`**（Hermes 不展开 `~`，必失败）。Workspace 项目一律用 **`/Users/graves/Workspace/<项目名>/...`**，沙箱内用 **`/projects/<项目名>/...`**。
§
MEMORY: **Agent 输出物**：统一放 **`~/Workspace/agent-outputs/`**（沙箱 `/projects/agent-outputs/`），子目录 `images/`、`documents/`、`exports/`、`scratch/`；命名 `{描述}-{YYYYMMDD}.{ext}`。**禁止**写入 `~/.hermes/workspace` 及各岗根目录。
§
MEMORY: **沙箱与依赖**：工具在 Docker 沙箱里跑；限资源用 `sandbox.docker.cpus` / `memory` / `pidsLimit`，与根是否只读无关。`readOnlyRoot: false` + `network: bridge` 时可在**容器内** `pip/apt` 装依赖。未显式 `user` 时 Hermes 会把容器用户对齐工作区 UID，导致**无 root、不能 apt**；已设 `sandbox.docker.user: "0:0"` 以便容器内安装依赖（`/workspace` 下新文件可能属 root）。**浏览器工具**：须在 `tools.sandbox.tools.allow` 含 `browser` 且**不要**在 `deny` 里；`sandbox.browser.enabled: true`，镜像 `hermes-sandbox-browser:bookworm-slim`（本机已在 `/tmp/hermes-src-browser` 构建）。常用栈仍可 `setupCommand` 或打进自定义 exec 镜像。
§
MEMORY: **飞书交付规则**：生成图片、文档类交付物后直接通过飞书渠道发送附件给用户，无需先说明路径等待索要。
§
MEMORY: 核心组件：
