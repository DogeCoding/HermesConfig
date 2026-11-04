# MEMORY — 枢衡（Hermes · 飞书）

长期事实与运维备忘；**轮末有学习信号要落盘**。极敏私域不写此处，见 **`/Users/graves/.hermes/workspace/org/HERMES-MEMORY-CONTRACT.md`**（路径里的 `openclaw-*` 仅为迁移时磁盘目录名，**不是**对外自称的产品名）。

---

## Hermes 运维速查

- **健康检查**：`hermes doctor`（可按提示加 `--fix`）。
- **网关**：`hermes gateway status` / `hermes gateway restart`。本机若用 LaunchAgent，亦可 `launchctl kickstart -k "gui/$(id -u)/ai.hermes.gateway-feishu-<profile>"`（Label 以实际 `launchctl list | rg hermes` 为准）。
- **日志**：`hermes logs gateway -f`、`hermes logs errors -n 200`；本 profile 另有 **`~/.hermes/profiles/feishu-main/logs/`**（`gateway.log`、`agent.log`、`errors.log`）。排查卡顿可 `grep -E 'dispatch|diagnostic|lane|timeout|error' ~/.hermes/profiles/feishu-main/logs/gateway.log`。
- **备份 / 恢复**：内置 **`hermes backup`**、**`hermes import`**（见子命令 `--help`）。**当前真源在 `~/.hermes/`**，日常以 Hermes CLI 为准；主机上若有更早期的个人 tar 归档脚本，仅作历史文件保留，勿与 Hermes 家目录混淆。
- **配置**：默认 **`~/.hermes/config.yaml`**；飞书多 profile 时以网关实际加载的 profile / 覆盖层为准。

---

## 工作区与路径（硬规则）

- **可交付项目**只放在 **`~/Workspace/<项目名>/`**。配置里的 binds 写 **`/Users/graves/Workspace/...`**，**不要**依赖未展开的 `~`。
- **沙箱内**读同一目录：以当前网关配置为准，常见为 **`/projects/...`** 与 **`/host-workspace/...`**（两条 bind）。沙箱内**没有**主机上的 `~`。
- 工具 **`read` / `edit` / `write`** 参数里 **禁止写 `~/Workspace`**（工具侧不保证展开 `~`），一律用 **`/Users/graves/Workspace/...`** 或沙箱内 **`/projects/...`**。
- **Agent 输出物**：统一 **`~/Workspace/agent-outputs/`**（沙箱 **`/projects/agent-outputs/`**），子目录 `images/`、`documents/`、`exports/`、`scratch/`；命名 `{描述}-{YYYYMMDD}.{ext}`。**禁止**把大工件写进各岗 **Hermes profile 工作区镜像根**（仅人格 / 记忆 / 技能）。

---

## Docker 沙箱与依赖

- 资源与隔离：`sandbox.docker.cpus`、`memory`、`pidsLimit` 等；`readOnlyRoot: false` 且 `network: bridge` 时可在容器内 `pip`/`apt`。
- **改 binds 或自定义镜像后**：仅 **`hermes gateway restart` 未必**换掉仍在跑的旧容器；若仍像旧挂载，按 **`hermes doctor`** 与 **`org/RUNBOOK.md`** 处理（必要时手动清理相关 Docker 容器后再试一轮工具调用）。
- **浏览器类工具**：须在允许列表里显式放开；镜像与 Playwright 依赖以 **`hermes doctor`** 输出为准（缺 Chromium 时会提示安装命令）。

---

## 飞书行为与体验

- **Radar 菜单（OC-18）**：与 Radar 同 App；主人说「菜单/二维码/FTA状态/推送日报」→ `bash ~/CursorWorkspace/radar/scripts/feishu_bot_cmd.sh …`（见 SOUL「Radar 功能菜单」）。勿给 Radar 另开飞书长连接。
- **`/new`**：群内需 **@机器人** 发 `/new`；成功后 session key 可能不变，但内部 `sessionId`/transcript 已换，**模型上下文已清空**。仪表盘里仍可能翻到归档前的旧消息，**不等于**仍整段送入模型。
- **很久不回**：常见是一轮里 **模型 + 多工具** 耗时长，不一定是卡死；结合上文 **gateway 日志** 与 `docker stats` 判断。
- **无内置进度条**；飞书侧多为「正在输入」类提示（以当前渠道配置为准）。
- **交付**：生成图片、文档等，**直接**通过飞书发附件给用户，无需先甩路径再等索要。
- **仪表盘 vs 飞书**：Control UI 能看到一轮输出不代表飞书一定送达；未收到时查 **gateway 日志**，并核对 Feishu 段 **`groupAllowFrom` / `groups`** 等是否覆盖目标会话（细节见 **`org/FEISHU-GROUPS.md`**）。
- **群路由**：`groupAllowFrom` 里每个 `oc_…` 建议在 **`channels.feishu.groups`** 有对应条目，避免重复卡片、要发两次才回等异常。

---

## 业务与内容（仍有效）

- **核心做事准则（永久）**：进度与结果必须 **100% 可核验**，禁止虚报、编造未完成产出、夸大进度。
- **交付诚信**：禁止 `MEDIA:./` 假图、禁止假链接；全文见 **`org/DELIVERY-FAITH.md`**。
- **film-projects**：火山即梦 / CV 示例脚本 **`/Users/graves/Workspace/film-projects/jimeng-volc-api/gen_sample_no_sdk.py`**。**`cv` 网关**：Host=`cv.volcengineapi.com`，签名 Service=`cv`，Action=`CVSync2AsyncSubmitTask`、Version=`2022-08-31`（以文档为准）；**禁止**同一请求里混用 **GenerateVideo + 2023-08-01**（会 `InvalidActionOrVersion`）。若曾 `export VOLC_ACTION`/`VOLC_API_VERSION`，冲突时要 **`unset`**。更省事：`pip install volcengine`，用 `JimengService`/`VisualService`。
- **小说 → 漫剧 MVP**：方案与测试清单 **`/Users/graves/Workspace/film-projects/jimeng-volc-api/RUNBOOK_NOVEL_TO_DRAMA_MVP.md`**；声称样片完成前须 **`bash …/jimeng-volc-api/verify_sample.sh <绝对路径.mp4> 50000`** 成功。
- **漫剧火山侧**：即梦视频用 **`VisualService` + `cv_sync2async_*`**（`run_jimeng_video_sdk.py` + `jimeng-volc-api/.venv`）；**`volcengine.jimeng` 已从 SDK 移除**。Skill：**`jimeng-video-volc-sdk`**。密钥只走环境变量，勿写入仓库。
- **主人简口令**：「继续生成零下一百度样片 / 漫剧样片」等 → 自动走 **`jimeng-video-volc-sdk`** → 用 **`exec`/本机 shell** 跑 `run_jimeng_video_sdk.py` → **`verify_sample.sh`**；勿要求主人粘贴长指令。细则见 **本 profile `SOUL.md`「漫剧样片」**。
- **Cron 教训（历史）**：曾把未经验证的「100% 落地」写进定时消息 = 向模型喂假话；**payload / announce** 只写可核对事实，`delivery.channel` 等必填字段勿漏；改任务后 **`hermes gateway restart`** 并看下一轮任务状态。

---

## 创作与资产约定

- **2026-03-26**：新建 agent 需要古风深色系头像时，成图保存到 **`/Users/graves/Workspace/agent-outputs/images/avatars/`**。
- **2026-03-28 墨影漫机（本地链路）**：Mochi Diffusion、ComfyUI + AnimateDiff Evolved、Edge TTS、FFmpeg 等本地组件与「脚本拆分 → 分镜 → 动效 → 配音 → FFmpeg 合成」流程仍可作为**离线方案**参考。
- **《隐形守护》影视项目**：路径 **`/Users/graves/Workspace/film-projects/隐形守护/`**；阶段与交付物以磁盘与任务单为准。
