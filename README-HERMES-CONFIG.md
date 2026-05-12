# HermesConfig 同步说明

本目录即 `~/.hermes`，与远程仓库 `git@github.com:DogeCoding/HermesConfig.git` 绑定，用于 **版本化管理可审阅的配置与组织文档**。

## 跟踪范围

- 根目录 `config.yaml`、`SOUL.md`、`MODEL-ALLOCATION.md`、`.cursor/rules/` 等
- `profiles/*/config.yaml`、`AGENTS.md`、`SOUL.md`、`memories/`、`skills/`（技能说明）
- `workspace/org/`、`workspace/main/` 等组织与主仓文档（**不含** `workspace/openclaw-root-state/`，见 `.gitignore`）

## 不跟踪范围

见 `.gitignore`：含 `.env`、各类 `*.db`、会话目录、`hermes-agent/` 源码树、旧 OpenClaw 大体积状态目录等。

另：`profiles/*/skills/`、`workspace/*/skills/`、`skills/` 默认排除（体积大且多 profile 重复）；`workspace/org/local.env`、`volc-api.env` 等含密钥的文件亦排除，仅保留对应的 `*.env.example`。

若你曾在 `workspace/org/volc-api.env` 存放过真实 AK/SK，**建议在火山控制台轮换密钥**，即使未推送过远程仓库。

## 首次推送（在本机执行）

```bash
cd ~/.hermes
git status
git remote -v   # 应指向 HermesConfig
git add -A
git status      # 确认无 .env / sessions
git commit -m "chore: 合并 workspace 至 ~/.hermes 并配置方舟模型与 Git 忽略规则"
git push -u origin main
```

若远程默认分支为 `master`，将 `main` 改为 `master` 或先 `git branch -M main` 与 GitHub 设置对齐。
