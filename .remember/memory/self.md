# Self corrections

Mistake: rixin「加一笔」flashed main page, peek looked unchanged
Wrong: money ops called softRerender → full #main render; money accordion not forced open
Correct: `refreshMoneyPanel` patches peek money DOM only + `ensureMoneyPeekOpen`; focus new amount field

Mistake: rixin money save wiped unsaved drama title/note
Wrong: `saveMetrics({expense_cat})` then softRerender without flushing leisure DOM fields
Correct: every `saveMetrics` flushes drama/game/diet_note from DOM; expenses are multi-line `expenses[]` summed into `expense`

Mistake: rixin TODO title click no longer expanded notes drawer
Wrong: `.rx-item.open > .rx-drawer` after nested-accordion CSS tighten — drawer lives under `.rx-main`, never matched
Correct: `.rx-item.open > .rx-main > .rx-drawer`; keep `.rx-acc.open > .rx-drawer` for evening accordion

Mistake: rixin today list showed extra track-colored dots before 2nd+ items
Wrong: `todos.map(itemHtml)` — map passes index as 2nd arg; truthy index treated as dateIso → injects `rx-dot`
Correct: `todos.map((t) => itemHtml(t))`; week view keeps `itemHtml(t, sel.date)`

Mistake: Ran `npx skills add -g` from inside `~/.hermes`
Wrong: Skills landed in `~/.hermes/.agents/skills/` — `npx skills ls -g` / Cursor 仍只有旧全局包
Correct: `cd "$HOME"` 再 `npx skills add … -g -a cursor -a claude-code -a codex -a pi -y` → `~/.agents/skills/`

Mistake: Theme tokens only covered chrome; mindmap/cards kept chronicle hardcodes
Wrong: Light themes (v1/v3/eye) with cream sidebar while `.card` gradient ended `#1e261a` and mindmap side stayed navy; `--accent` dark red on dark panel → CANONICAL unreadable
Correct: Per-theme semantic tokens (`--card-grad-end`, `--mm-*`, `--on-accent`, `--code-bg`, …); CSS + canvas mindmap read vars; `applyTheme` dispatches `chiron:theme`

Mistake: Graph tree / detail / quiz-btn cascade still hardcoded after mindmap token fix
Wrong: `.graph-tree-wrap`/`.detail-wrap` used `#1a2016` gradient; later global `.quiz-btn{background:accent}` overrode 导图/树 ghost toggle → muddy red active on cream
Correct: Panels use `--bg-elev`/`--card-grad-end`; toggle owns inactive/active (`accent`+`--on-accent`); solid primary scoped to `.quiz-actions .quiz-btn:not(.ghost)`

Mistake: Sidebar「知识图谱」from settings looked dead
Wrong: click set `pickingGraphs=true` but left `settingsMode` true; `mode()`/`renderMain` still prefer settings
Correct: Graph catalog click (and `enterGraph`) clear settings/learn/practice flags like `selectDim` already does

Mistake: Assumed Clash CN CIDR would direct domestic sites under system proxy
Wrong: Trust IP-CIDR CN list while nameserver is 1.1.1.1/8.8.8.8 via 国外流量 (resolves douyu/bytedance to non-CN CDN IPs → MATCH→香港)
Correct: Domain DIRECT prepend + domestic DoH#DIRECT; verify `/connections` shows dstIP in CN and chain=DIRECT

Mistake: Douyin ASR worker inherited radar's stripped PROXY env → CDN/share download flaky vs shell
Wrong: `runPy(download_and_transcribe)` with only `DOUYIN_ASR_*` env after config deleted `ALL_PROXY`
Correct: Pass `...rssProxyEnv` into ASR `runPy` env (same pattern as RSS fetch); keep main process direct for Volc/Feishu

Mistake: Left agent smoke/deposit test units in Chiron after verifying pipelines
Wrong: Keep `OC02 gate test` / `example.com/glean-deposit-stability-*` / `douyin smoke001` units in `units/`
Correct: After any deposit/gate smoke, delete those units + related `_proposals` + `glean_deposits` rows, then `rebuild-indexes.sh`. Real user glean content may stay.

Mistake: Assumed claude-mem v14 ships Hermes IDE id from docs
Wrong: `npx claude-mem install --ide hermes` on 14.0.1
Correct: 14.0.1 Available IDEs 无 hermes（仅文档/图标）；等上游或手写 provider。本机已装 cursor/claude-code/openclaw/pi

Mistake: claude-mem `--provider claude` + subscription while Claude Code uses packyapi gateway
Wrong: OAuth subscription → health `unauthenticated`
Correct: `CLAUDE_MEM_CLAUDE_AUTH_METHOD=gateway` + `~/.claude-mem/.env`（`ANTHROPIC_BASE_URL`/`ANTHROPIC_AUTH_TOKEN`）；设 `CLAUDE_CODE_PATH`；LaunchAgent PATH 含 nvm claude

Mistake: Put product name `radar` into Chiron stacks facet
Wrong: `facets.stacks: [agent, radar]` while `projects: [radar]` — UI shows 项目·radar=4 vs 技术栈·radar=2
Correct: Product/repo names only in `projects`; stacks = tech domains (agent/ios/…). Register new project ids in `taxonomy/facets.yaml` first; `new-unit.py` + Radar deposit sanitize reject project-in-stacks

Mistake: Ran rea-agents setup under nvm Node 25
Wrong: `npx rea-agents@latest setup` with PATH from nvm v25.8.1 → EBADENGINE / needs_human
Correct: Prefer `PATH="$HOME/.hermes/node/bin:$PATH"` (Node 26+); pin Cursor MCP `rea.command` to `/Users/graves/.hermes/node/bin/npx`

Mistake: Assumed hermes CLI works without checking install tree
Wrong: Run `hermes gateway …` while `~/.hermes/hermes-agent/` is missing
Correct: First verify `~/.hermes/hermes-agent/venv/bin/hermes` exists; if missing, reinstall/update Hermes before any gateway ops

Mistake: Equating Cursor User API Key / `@cursor/sdk` with Hermes OpenAI-compatible providers
Wrong: Point Hermes `custom_providers.base_url` at Cursor Dashboard key as if it were `/v1/chat/completions`
Correct: interview-quiz uses `Agent.prompt` from `@cursor/sdk` (agent runtime). Hermes needs OpenAI/Anthropic-compatible chat APIs (Volc Coding Plan). Bridging requires a separate adapter, not a drop-in URL swap

Mistake: Hermes installer Node download via nodejs.org HTTP/2 fails in some networks
Wrong: Rely solely on installer-managed Node download from nodejs.org
Correct: Pre-install Node 26 under `~/.hermes/node` (e.g. npmmirror) and put it first on PATH

Mistake: unit_payload omitted quiz/answerMode fields from meta.yaml
Wrong: API JSON for interview units lacked `quiz`, so UI relied only on body heuristics
Correct: Include `quiz` and `answerMode` in `/api/unit/<id>` payload from meta

Mistake: launchd KB server PATH has no node → /api/review fails
Wrong: subprocess.run(["node", …]) under LaunchAgent with PATH=/usr/bin:/bin
Correct: Set NODE_BIN to absolute nvm node path (and PATH) in ~/Library/LaunchAgents/ai.hermes.kb.plist; server reads NODE_BIN

Mistake: Fascicle「面试项」rewrite left telegraph titles + thin answers
Wrong: title==题面==「包体手段？」and 参考答案 one-liners
Correct: enrich-interviews.py pulls dig-section from related fascicle + Volc Coding LLM to rewrite title/prompt/keypoints/answer; algo (interview-quiz) skipped

Mistake: Practice openUnit cleared detail → flash「加载中」
Wrong: state.unitDetail=null; render() on every question switch
Correct: Soft-swap: keep quiz card, add is-loading opacity, replace only when new unit arrives; card full-bleed with centered .quiz-body

Mistake: Categories view threw → main stuck on home
Wrong: renderMain categories branch called missing otherFiltersHint()
Correct: Restore otherFiltersHint(exceptDim); selecting a dim then shows category cards again

Mistake: Browse opened interview units as quiz cards inside knowledge flow
Wrong: isInterviewUnit → renderQuizDetail in all detail views
Correct: Knowledge card for browse (relatedInterviews → practice); quiz card only in practiceMode

Mistake: Agent graph spine followed local Harness 四平面
Wrong: Structure agent.yaml around local harness planes as the tree root
Correct: External-first (Anthropic + ETCLOVG + LangGraph); local units only as satellite mounts

Mistake: Knowledge card duplicated title + raw MD tables + huge empty bottom
Wrong: Always render meta title H1 plus body H1; mdToHtml without tables; knowledge-mode flex:1 full viewport
Correct: stripLeadingTitleH1; GFM table/blockquote in mdToHtml; knowledge card height:auto, #main scrolls

Mistake: Clicking sidebar dim while in graph stayed on graph page
Wrong: mode() checked graphId before pickingDim
Correct: pickingDim → categories first; cancel pick can return to graph via remaining graphId

Mistake: mdToHtml only h1–h3; leaf click auto-opened unit
Wrong: #{1,3} left #### raw; single-mount leaf called openUnit immediately
Correct: headings h1–h6 + ol/links/em; focus node then open via mount /「回图谱」

Mistake: Knowledge lived only under flat units/<id>/ — local browse lost graph shape
Wrong: Author only in units/chr_*/unit.md
Correct: content/<graph>/.../*.md as markdown vault; meta.body.path → ../../content/...; sync-graph-content.py

Mistake: Mermaid/hljs via jsDelivr CDN never loaded on this network
Wrong: <script src="https://cdn.jsdelivr.net/npm/...">
Correct: Vendor under static/vendor/ (npmmirror tarball); highlight-bundle + mermaid.min.js served locally

Mistake: 深挖「→ 分册 45」was plain text — not navigable
Wrong: Seed markdown pointer without unit: link / related
Correct: [分册名](unit:chr_…) + graph parent auto-related + kb-md-link click opens unit

Mistake: unit:chr_kb_… links broke — openUnit 404 /「private 未 unlock」
Wrong: inline() ran _italic_ after injecting HTML, so chr_kb_ → chr<em>kb</em>_
Correct: Park links/code in placeholders before emphasis; restore after

Mistake: ai.chiron.index-watch rebuild FAILED「PyYAML required」
Wrong: launchd PATH put /usr/bin before Homebrew → system python3 without yaml
Correct: PATH=/opt/homebrew/bin:… first; rebuild-indexes.sh hardcodes /opt/homebrew/bin/python3

Mistake: Practice「揭晓答案」后「更新历史」叠在参考答案首行
Wrong: quiz-history 作 quiz-scroll flex 底栏 + quiz-panel flex:1，答案溢出盖住 history
Correct: history 放进 quiz-panel 末尾；panel/draft 用 flex:0 0 auto，随内容增高由 quiz-scroll 滚动

Mistake: 平台抓取/沉淀逻辑糊进 Radar UI 或日报管道 → 一处挂全链路排查
Wrong: App.tsx / digest 内联微信抖音抓取与耦合状态机
Correct: 可复用能力进 packages/content-ingest；每 fetcher 独立单测（默认无网）；产品只做薄壳；Deposit Protocol 强制图谱评估/_proposals

Mistake: 改了 Radar web/src 用户仍看旧拾穗 UI
Wrong: 只改源码 + kickstart server；ai.radar.web 静态来自 web/dist
Correct: 必须 `npm run build -w web` 后再 kickstart；PRODUCT/arch 写明发布纪律

Mistake: 长期产品只有专题文档、无 PRODUCT/图谱 → Agent 答不全「产品是什么」
Wrong: 只写日报栏位/嗅探方案等枝叶，或只靠聊天记忆
Correct: Playbook §0.3 文档脊柱：`docs/PRODUCT.md` + 架构要点 + Chiron 图谱/hub；索引 `产品目录.md`；rule `documentation-spine.mdc`；同批更新目录表

Mistake: Radar 侧栏日期像被截断成「2024-10-20 …」
Wrong: side-foot 用 ` · …` 表示 busy + sidebar `100vh`/`overflow` 把脚注裁切
Correct: busy 写「处理中」；sidebar `100dvh`+safe-area；nav 内滚、foot `flex-shrink:0` 钉底

Mistake: 拾穗分析像卡住 + Failed to fetch
Wrong: 单次阻塞 POST、无进度；kickstart/刷新会掐断长请求
Correct: NDJSON stream + onProgress（detect/fetch/analyze/graph）；UI 显示步骤与已用时；友好错误文案；分析中可取消

Mistake: 拾穗「可应用到本机」只是文案，且沉淀可重复/无校验反馈
Wrong: tools_skills 仅 steps；confirm 直接 new-unit 无 URL 去重与 verify
Correct: effect/benefit/risk/backup + 白名单 apply API；glean_deposits 去重；写后 verifyChironUnit；失败带 stage；正式图只走 _proposals

Mistake: 微信「图片滑动」文报未能解析正文
Wrong: 只认 id=js_content；图文页无该节点就 need_body
Correct: 识别 picture_page_info_list；用 og:title/description 兜底并标注图中文字需另贴；未做自动 OCR

Mistake: Markdown code fences rendered with blank line between every code line
Wrong: mdToHtml pushed `line+"\n"` then `out.join("\n")` → double newlines in <pre>
Correct: `out.join("")`; pre/code line-height 1.4; highlight via language-swift + hl.highlight({language})

Mistake: Compacted Swift fences by deleting ALL blank lines
Wrong: strip every empty line inside ```swift → types/funcs stuck together
Correct: keep single blank between top-level decls/funcs; only collapse 2+ blanks / rtrim

Mistake: career-im sync-graph-content overwrote detailed bodies with stubs
Wrong: node_to_rel did not drop prefix `im` → wrote `content/career-im/im/*.md` stubs and retargeted body.path there; UI showed「待深写」
Correct: add `im` to node_to_rel drop list (like pexar); put filled markdown at `connection/README.md` etc.; never run migrate/seed against filled careers without checking size/path first

Mistake: sync-graph-content 后父节点变 partial，总览仍像未填完
Wrong: 以 sync 输出的 status 为最终态
Correct: 有 children 会被标 partial；正文齐后改 taxonomy 为 filled 并 rebuild-graphs-index

Mistake: Radar Node fetch to Volc hung / aborted under system proxy
Wrong: Inherit http_proxy/https_proxy/ALL_PROXY from shell for ark.cn-beijing + Feishu
Correct: On boot unset proxy env unless RADAR_KEEP_PROXY=1（对齐 morning-news unset）

Mistake: Fastify deposit routes missing :id param
Wrong: POST /api/ai/deposit/draft while client called /deposit/:id/draft → 404 not found
Correct: Register `/api/ai/deposit/:id/draft` and `/confirm`

Mistake: Radar digest treated git changelog markdown as a daily life tip
Wrong: walk all *.md except README, hash(date)%N → 「追加：第5节…」整段进飞书
Correct: Parse only structured entries (e.g. HowToLiveBetter `book/*.md` `### N. title`); AI compose_digest, never concatenate raw files or Top-N RSS as the brief

Mistake: Feishu post duplicated the digest headline
Wrong: post.title and first md line both 「Radar 日报 · date」
Correct: Single masthead; body starts at first section

Mistake: Radar fetch hung / BBC RSS empty after unsetting proxy
Wrong: Inherit no proxy for all outbound; Node fetch/undici to BBC; serial AI score during ingest
Correct: Snapshot Clash proxy for RSS curl only; keep Volc/Feishu direct; ingest = rule score; compose_digest does editorial AI

Mistake: Radar API curl without path token → 404
Wrong: POST http://127.0.0.1:8730/api/digest/build
Correct: POST http://127.0.0.1:8730/r/$RADAR_PATH_TOKEN/api/...

Mistake: fetchAllSources awaited localizePending per lane → hung minutes on AI timeout
Wrong: await localizePending inside each lane loop during /api/fetch
Correct: score+upsert only in fetch; localizePending fire-and-forget; UI still localizes on intel open

Mistake: Clear wallpaper flashed but image stayed
Wrong: style={undefined} after clear — previous inline backgroundImage lingered
Correct: When V4 has no wallpaper, still pass style={{ backgroundImage: "none" }}

Mistake: Wallpaper file-btn misaligned with clear button
Wrong: .settings label { display:block; margin-top } applied to label.btn.file-btn
Correct: .settings label.file-btn { display:inline-flex; margin:0 } + shared min-height

Mistake: V4 wallpaper used background-size cover and cropped the photo
Wrong: background-size: cover on .app with wallpaper image
Correct: background-size: 100% 100%, contain — dim layer fills; image layer shows full photo

Mistake: Digest greeting repeated the weather line
Wrong: greeting.text embeds 长沙开福区：阴天… plus weatherLine below
Correct: greeting 禁止报天气；weatherLine 独立一行；Soul 不要贴耳低语

Mistake: Open-Meteo/Binance flaky during parallel digest fetch
Wrong: Promise.all weather+markets; single curl attempt; swallow ETH fail
Correct: curlJson retry proxy→direct; markets then weather sequential; crypto Promise.allSettled

Mistake: compose_sniff single-shot / short timeout → always fallback
Wrong: One huge JSON call with timeoutMs≤150s; tsx --eval top-level await
Correct: Two-phase select(180s)+deepen(150s×N); slim ≤12 candidates; smoke via scripts/*.mts IIFE; ark-code ~100s even for tiny JSON

Mistake: Assumed「方案只在对话」+ 推嗅探到日报群
Wrong: No docs/ write; FEISHU_CHAT_ID for sniff
Correct: docs/方案落盘 + Playbook §0.2；嗅探用 FEISHU_PROJECT_CHAT_ID（项目群）

Mistake: 嗅探大类用题材混轴 → 一报多归属
Wrong: 八大类（数字产品/AI营销/企业服务…）作归档主键并允许多归属
Correct: **双轴各互斥**：浏览 L0=`topicId` 题材一项目一类；赚钱归档=`primaryCategory` 卖法六类一项目一类；能力/买家进 tags。勿用题材替代卖法，勿多归属

Mistake: 把「归档」当成否决 / 进度用在调研期
Wrong: 归档=killed；书卡对调研显示假 %
Correct: 归档=`stage_done` 已完成；否决进冷宫；progressPct 仅 `stage_building` 由清单推导

Mistake: 项目空间用按行纯文本冒充 Markdown
Wrong: checklist-md 逐行输出 raw `#`/`**`；动作全挤顶栏
Correct: `marked` 渲染；五台面操作台 + 动作就近；资料区默认折叠

Mistake: POST 无 body 仍带 Content-Type application/json
Wrong: `req()` 一律加 json header → Fastify FST_ERR_CTP_EMPTY_JSON_BODY（Finder reveal）
Correct: 仅 `init.body != null` 时设 Content-Type；资料用非受控 details，展开后再加载正文

Mistake: 研报 todo 勾选与文字中间大片空白
Wrong: 全局 `input { width: 100% }` 作用于 checkbox；flex 下勾选框撑满一行
Correct: `input[type=checkbox|radio] { width: auto }`；`.md-view` 内 checkbox 定宽 + task 行用 `.md-check` flex

Mistake: spawn('cursor') ENOENT crashed Radar server
Wrong: try/catch around spawn only — error event unhandled
Correct: child.on('error', …); detached+unref; fallback open -a Cursor; always return path for any Agent

Mistake: 研报双栏侧栏占正文 + 无项目空间
Wrong: 时间戳列表 + 长文堆字段
Correct: 书卡网格；一卡一项目；文档落盘；值得做再 PRD；迁 GetMoney + START_HERE

Mistake: Radar 冒烟用错路径 token 环境变量名
Wrong: grep RADAR_TOKEN → `/r//api/...` 404
Correct: 用 `RADAR_PATH_TOKEN`（日志亦打印完整 base，如 `/r/e39174ab/`）

Mistake: 抖音导入 body 字段名不一致
Wrong: POST `{items:[...]}` 而路由读 `body.data`
Correct: `{ data: rows|payload, sourceKind }`；行内兼容 `share_url`/aweme_id/链接

Mistake: FTA Bot 默认 8000 与本机 Finance 抢 127.0.0.1:8000
Wrong: WECHAT_FILEHELPER_URL=http://127.0.0.1:8000；上游 config 写死 port=8000
Correct: PORT=8010 + 补丁读 env；URL 用 8010；扫码 `/webui`

Mistake: faster-whisper 拉模型时 SOCKS/超时
Wrong: unset 代理直连 HF；或缺 socksio
Correct: 保留 ALL_PROXY；`pip install httpx[socks] socksio`；workers/.venv 用 python3.11

Mistake: Radar 日报 GitHub/政治栏反复英文化或整栏消失
Wrong: localize 失败 → `海外/英文来源`/`（要点）` → 成稿再 filter 掉 → 政治栏空；GitHub 用英文 description
Correct: `github_zh.enforceGithubZh` 硬闸（用途中文）；zh_fallback 禁止「海外/英文来源」；成稿不再丢栏；policy/github 优先 localize

Mistake: 市场速览拆成 take + 简单 outlook，还带「数字以脚本拉取为准」
Wrong: 流水账免责 + 无方向
Correct: `mergeMarketNarrative` 复盘进 take、方向判断进 outlook（前端分行）；去掉脚本字样；分析师口吻含结构/仓位/外围传导

Mistake: 要闻摘要变成「国际要闻：标题 · 要闻」且标签重复
Wrong: localize 写出中文壳后 `looksMostlyEnglish` 为 false → 硬闸跳过
Correct: 成稿一律 `stripNewsShell`；`isNewsShellSummary` / `zhFallbackSummary` 重写复读壳；标题去掉「· 要闻」

Mistake: GitHub 简介塞「主要语言 / 星标约」
Wrong: `githubChineseCard` 拼语言与星标
Correct: 只写用途（+近况一句）；`enforceGithubZh` 遇语言/星标噪音也重写

Mistake: Cursor 默认 Node 26 跑 Radar digest 崩 better-sqlite3
Wrong: PATH 上是 hermes node v26 → NODE_MODULE_VERSION 147 vs 编译时 141
Correct: `PATH="$HOME/.nvm/versions/node/v25.8.1/bin:$PATH"`（与 `ai.radar.web` LaunchAgent 一致）

Mistake: MD/飞书成稿用 else if 丢掉方向判断
Wrong: `if (take) … else if (outlook)` → 有复盘就不写 outlook
Correct: take 与 outlook 各自独立 push 一行（MD 标 **方向判断**）

Mistake: 抖音 Web「收藏」同步打成「喜欢」
Wrong: showTab=favorite + GET `/aweme/v1/web/aweme/favorite/`；把 listcollection 当 404 放弃
Correct: 「收藏」= **POST** `/aweme/v1/web/aweme/listcollection/`（body `count`+`cursor`）；「喜欢」才是 favorite/`max_cursor`；showTab=favorite 实际是喜欢 tab

Mistake: Fastify POST 带 content-type:application/json 但无 body → 400
Wrong: `fetch(..., { method:'POST' })` 不写 body
Correct: 空对象也要 `body: '{}'`（如 asr/cancel）

Mistake: 假定 radar.env 里 CURSOR_API_KEY 已填就能测 Cursor 视觉
Wrong: 空字符串仍走 cursor 主路径直接失败
Correct: `captionVideoFrames` 在 cursor 无 key / 失败时回退 openai-compat；stats 暴露 `cursorVisionReady`

Mistake: Radar 飞书「发菜单回卡」规划成 HTTP 事件订阅或 Radar 自建 WSClient
Wrong: 回调填 Tailscale `100.x`；或与 Hermes 枢衡同 `cli_a934…` 再开一条长连接
Correct: 飞书云打不进 Tailscale；同 App 双 WS 会抢事件。菜单短指令由 Hermes 收消息 → `radar/scripts/feishu_bot_cmd.sh`；Radar 只负责推卡/按需二维码 + URL 按钮

Mistake: 手机 Chiron 侧栏占满屏且点击无反应
Wrong: `isMobileShell` 只看 `max-width:860`；Safari「请求桌面网站」视口>860 走桌面栅格；`boot` 里等 `/api/*` 完才绑 click
Correct: 触控+短边判定 + `.shell.touch-ui` / `max-device-width` 抽屉布局；chrome 在 API 前 `bindShellChrome`；触控壳强制先收起侧栏

Mistake: Misread Chiron Topics screenshot as Cursor model billing multipliers
Wrong: Answered (4x)/(3x)/(0x) usage tips while user meant topic titles like「AI（30）」and blurbs「知识库 30–39 号段」
Correct: Anchor on user wording first; for UI screenshots verify card text / open taxonomy source (`facets.yaml` topics). Legal docs: PDF/text only, never image OCR as truth

Mistake: KB static HTML served as text/plain
Wrong: _static default ctype text/plain → browser shows life-timeline.html as source
Correct: map .html to text/html; never default HTML-capable assets to text/plain

Mistake: 日新侧滑内步进器/饮食点选后弹回顶端
Wrong: opts.rerender() 整页重绘，.rx-peek-scroll scrollTop 归零
Correct: softRerender 先 capturePeekScroll，bind 末/首 restorePeekScroll（rAF 再设一次）

Mistake: PWA manifest start_url 写成 ./ 相对 static/
Wrong: start_url/scope 为 ./ → 安装后落到 /static/
Correct: manifest 在 static/ 下时用 ../ 指回短码根；icons 仍用同目录相对路径

Mistake: PWA standalone 顶栏/☰ 钻进状态栏点不到
Wrong: viewport-fit=cover 但 .main-col 只垫了 left/right/bottom safe-area
Correct: .shell 用 box-sizing + padding-top:env(safe-area-inset-top)；standalone 再 min 28/47px；侧栏 fixed top 也避开 inset

Mistake: iPhone PWA 顶虚化 + 底大黑条
Wrong: sticky toolbar 渐变虚化；shell底+ #main + .rx-page 三层 safe-area-inset-bottom
Correct: 去掉 sticky 渐变；底安全区只留 #main 一处；.rx-page 普通 padding

Mistake: iPhone PWA 底黑条像系统条，且改 CSS 像没生效
Wrong: 安全区露默认黑；静态 CSS max-age=120；theme-color 写死
Correct: html/body/shell 统一 --bg；body::after 盖住 bottom inset；theme-color 跟 --bg；css/js Cache-Control: no-cache
