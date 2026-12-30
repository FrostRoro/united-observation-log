# 联合观测日志

由 **神椿市联合观测站** 开发与维护的活动地图、观测记录与社区资讯平台。

> 命名约定：**站点/产品名称为“联合观测日志”**；**“神椿市联合观测站”是社群与开发运营主体**，不作为页面的主标题。英文产品名可用 United Observation Log。用户统一称为“观测者”，神人榜中的事件统一称为“神人事件”，不使用“名场面”这一旧称。

> 非官方粉丝项目，与 KAMITSUBAKI STUDIO 及 THINKR 无关。项目中的活动、用户、评论、评分与资讯均为演示或用户生成内容，正式上线前需完成内容审核与合规确认。

> 当前正式版本：**V0.2-0020**（2026-12-30）。首个正式版本为 V0.1-1222，当前版本包含多神人、事件认领、角色标签、活动打卡、线上活动详情、活动评分与评论、管理后台优化与流量统计、邮箱验证直达修复、主站内容修改/删除能力、主站发布/修改活动时的地点搜索定位与统一提示样式、代码和内容的公开许可、神椿官网内容抓取审核入口、注册确认密码与 Cloudflare Turnstile 人机验证、有权限用户直接发布、邮箱验证码找回密码、社区动态图片大图预览、X 官方账号抓取与后台抓取账号管理，以及超窄屏适配与统一轻量动画。

## 当前状态

当前已完成：

- React + Vite + TypeScript 前端，包含五个主导航：活动、神人榜、地图、资讯、我的；
- 默认进入地图页；移动端使用底部导航，PC 端使用独立宽屏布局与横幅地图；
- 地图页为全页地图：左侧缩放，底部活动信息浮窗；点击浮窗或点位进入活动详情；底图使用天地图（矢量底图 + 注记），天地图请求失败时自动回退 OpenStreetMap；
- 活动页提供**日历 / 时间轴**两种视图、分类筛选、月份切换与日期选择；日历和时间轴展示数据库中的全部活动（含线上活动）；“今天”按钮已移除，视图切换按钮位于页头；
- 活动页提供“发布活动”入口：普通用户提交后进入后台审核；管理员和协管员直接发布，线上活动和线下活动均可提交；
- 发布和修改活动时均支持地点搜索：输入地点名称后由天地图搜索返回候选地点，自动填入名称、城市和经纬度；
- 活动详情页使用演示版风格的渐变封面、标签、日期时间地点、本期神人榜与活动介绍；同人活动可展示活动群名称、群号和 QQ 群分享链接；
- 神人榜条目可进入神人事件详情页，查看事件信息、评分、态度与评论，并关联到活动；
- 神人榜支持按活动筛选：筛选页选择年份、月份后点选活动，返回神人榜只展示该活动的神人事件，并可清除筛选；
- 神人榜支持登录用户投稿神人事件，事件标签默认提供“难绷”“感动”，并可通过加号添加 2–4 字自定义标签；
- 一个神人事件可以包含多个神人：投稿时可选择自己、搜索昵称或 UID 添加平台用户，也可直接填写名称；神人事件详情页的“神人”板块右侧提供认领按钮，登录用户认领后加入该事件的神人名单；
- 活动与资讯支持角色标签和角色筛选：角色选项覆盖 V.W.P、少女革命计划、albemuth、空爽、VALIS 的全部成员，另有“其他”“综合”；可多选，多选时统一标记为“综合”，已有内容默认标记为“综合”；
- 资讯栏目为“官方动态”和“社区动态”；活动与资讯均可按角色筛选；
- 所有下拉选择框统一为圆角矩形样式；
- 左上角品牌 Logo 已更换为指定图形，置于浅蓝紫渐变圆角矩形中；站点 favicon 同步更新；
- 首页开场动画已制作静态预览 `preview/intro.html`：观测站 logo 扫描展开、联合观测日志标题、星图与轨道线；确认后再接入正式首页；
- 资讯支持社区动态投稿与详情页，动态图片可在详情页点开大图预览；线上观测页展示线上活动并接入活动日历和时间轴；管理员和协管员可在资讯页直接发布官方资讯；
- 活动详情页支持登录用户打卡，打卡计入个人数据；同一活动每人只记录一次；
- 线上活动已作为正式活动数据展示：活动日历和时间轴中的线上活动、线上观测页中的活动卡片都可以进入活动详情页；
- 每个活动详情页下方提供评分与评论区：5 星评分、❤️ / 👍 / 🤔 / 😭 / 😐 五个态度、登录用户评论；评分与评论计入个人数据；
- 个人页显示投稿、评论、评分、打卡统计，并在地图中标出全部已打卡活动，附活动列表；可查看自己的投稿审核进度，并显示“自愿赞助、成本公开”说明；
- 深色 / 浅色双主题，默认浅色；切换时从按钮位置做圆形扩散过渡并记住选择；
- 顶部“非官方粉丝项目”小框已移除；
- 邮箱 + 密码注册登录、HttpOnly 会话、默认昵称与 UID 分配；注册需二次确认密码，注册与登录均接入 Cloudflare Turnstile 人机验证；登录页提供“忘记密码”，通过邮箱验证码验证邮箱后设置新密码；
- 注册后发送一次性邮箱验证邮件，个人页显示验证状态并支持重新发送；
- “我的”为档案页，昵称和头像地址在点击“编辑资料”后打开的半幅抽屉中修改；
- 独立管理后台：概览、投稿审核（含活动投稿、神人榜、资讯和官网抓取审核）、用户列表；活动、资讯、神人榜的新增和修改全部在网站主站完成，后台只审核，不再保留活动、资讯的添加功能；后台主区域可滚动，用户角色以中文显示；
- 网站主站详情页提供修改/删除：发布人、管理员和协管员可以修改或删除活动、资讯和神人事件；发布和修改活动时均支持天地图地点搜索、统一的圆角输入框和地标搜索提示，自动填入场地和经纬度，并同步主位置；
- 概览按“总数/待审数”展示活动、资讯和神人榜（总数不计待审），并展示今日访问量、今日访客、累计访问量及近 7 日访问量；
- Cloudflare Workers API：健康检查、公开只读接口、账号接口与管理接口；
- staging / production 两套 D1 数据库；production 为当前正式版本 V0.2-0019，staging 与其保持同步；
- `cf` CLI 工程配置，按 `mode` 绑定不同 Worker 与 D1；
- GitHub Actions：CI、staging 自动部署、production 手动发布。

staging：`https://staging.unitedobs.com`，后台 `https://admin-staging.unitedobs.com`；生产：`https://log.unitedobs.com`，后台 `https://admin.unitedobs.com`。`workers.dev` 在中国大陆网络下可能无法访问，验收请使用自定义域名。

尚未接入：微信与 QQ 登录绑定、完整的评论管理能力；开场动画仍保留在 `preview/` 中，未接入网站。

## 账号与权限

- 登录方式：邮箱 + 密码；密码使用 PBKDF2-HMAC-SHA256 哈希存储；会话使用 HttpOnly Cookie，有效期 30 天。
- 人机验证：注册与登录（含管理后台登录）提交前必须完成 Cloudflare Turnstile；服务端调用 Siteverify 校验 token、action 与 hostname，token 缺失、无效或验证服务不可用时拒绝登录/注册。注册另有确认密码，前后端均校验两次输入一致。
- Turnstile 配置：生产 widget 绑定 `log.unitedobs.com` 与 `admin.unitedobs.com`，staging widget 绑定 `staging.unitedobs.com` 与 `admin-staging.unitedobs.com`；site key 写在 `cloudflare.config.ts` 的公开绑定中，secret 通过 `cf workers secrets update TURNSTILE_SECRET_KEY --worker <worker-name> --text <secret>` 写入对应 Worker。本地开发使用 Cloudflare 测试 sitekey/secret，不会触发真实挑战。
- 邮箱验证：注册后发送验证邮件，链接 24 小时内有效且只能使用一次；验证链接由 Worker 直接处理（`/api/*` 优先进入 Worker），点击后显示验证结果页并更新账号状态；个人页在重新聚焦时刷新验证状态。未验证不阻止登录，以免影响既有账号。
- 其他渠道：`login_identities` 表与 `GET /api/v1/auth/providers` 已预留；`POST /api/v1/auth/bind/:provider` 当前返回 `provider_not_configured`，供后续接入微信、QQ 等。
- UID 规则：`#0000`–`#9999` 先使用纯数字；之后从第一位开始使用字母，顺序为 `#A000`–`#A999` … `#Z999`，然后 `#AA00`– …，直至 `#ZZZZ`。
- 默认昵称为 `联合观测者#UID`。注册页可直接设置昵称，注册与“我的”页面修改昵称均限制为最长 10 个字符；头像地址与昵称都可在“我的”页面修改。
- 首个注册账号自动成为管理员；之后注册的账号为普通用户。管理员可在后台“用户”页修改账号角色，界面显示为“普通观测者 / 协管员 / 管理员”（存储值仍为 `user` / `moderator` / `admin`）。
- 内容权限：发布人、管理员和协管员可在主站详情页修改或删除活动、资讯和神人事件；普通用户只能管理自己发布的内容。

## D1 数据库

| 环境 | 数据库名 | 数据库 ID |
| --- | --- | --- |
| staging | `unitedobs-staging` | `5ff45b42-bc0a-4859-b13e-3462c6a7ee55` |
| production | `unitedobs-prod` | `31aff899-dcff-40b9-b72b-9c29591846d6` |

迁移文件在 `migrations/`。常用命令：

```bash
cf d1 migrations create add_some_table
cf d1 migrations apply 5ff45b42-bc0a-4859-b13e-3462c6a7ee55   # staging
cf d1 migrations apply 31aff899-dcff-40b9-b72b-9c29591846d6   # production
```

生产迁移前应先备份，并确认已在 staging 验证通过。`.github/workflows/deploy-*.yml` 会在部署前执行对应环境的迁移。

staging 当前包含 2 个示例活动、2 条示例资讯和 2 条示例神人榜记录，由 `scripts/seed-staging-demo.sql` 写入；**production 不执行该脚本**，但当前 production 的示例活动内容（含上海示例活动的 3 个打卡点和同人活动群示例）已与 staging 同步。

当前部署状态：production 与 staging 均为 V0.2-0019，D1 均已应用 `0001`–`0017` 迁移。production 用户 UID 继续按现有顺序分配。

## 技术栈

- 前端：React 19 + Vite 8 + TypeScript
- 部署：Cloudflare Workers + Workers Static Assets
- CLI：Cloudflare `cf` CLI（不使用 Wrangler 配置文件）
- 数据库：Cloudflare D1
- 邮件：Resend 模板 `verify-email` 与密码重置验证码邮件，发信域名 `mail.unitedobs.com`；Worker secret `RESEND_API_KEY`
- 人机验证：Cloudflare Turnstile；生产与 staging 使用各自 widget，Worker secret `TURNSTILE_SECRET_KEY`，site key 由 Worker 的 `/api/v1/auth/config` 下发；本地开发使用 Turnstile 测试密钥
- 仓储：GitHub

## 本地开发

要求：Node.js 24+、pnpm 11+。

```bash
pnpm install
pnpm dev
```

本地地址通常是 `http://localhost:5173`，API 健康检查为 `/api/v1/health`。

> 本地路径不要包含 `#` 字符，否则 Vite / Cloudflare Vite 插件可能无法启动。建议把仓库放在例如 `C:\dev\united-observation-log`。

常用命令：

```bash
pnpm lint
pnpm build
pnpm cf:dev                  # 使用 cf dev 启动完整 Cloudflare 本地环境
pnpm deploy:staging
pnpm deploy:production
```

`pnpm deploy:*` 需要先执行 `cf auth login`，或设置 `CLOUDFLARE_API_TOKEN` 与 `CLOUDFLARE_ACCOUNT_ID`。

## 环境与分支

| 环境 | Git 分支 | Cloudflare 模式 | Worker 名称 | 域名 |
| --- | --- | --- | --- | --- |
| 本地 | 功能分支 | development | 本地模拟 | localhost |
| 沙箱 | `staging` | staging | `united-observation-log-staging` | `staging.unitedobs.com` / `admin-staging.unitedobs.com` |
| 生产 | `main` / tag | production | `united-observation-log` | `log.unitedobs.com` / `admin.unitedobs.com` |

`www.unitedobs.com` 与 `unitedobs.com` 暂时未绑定，预留给后续的社群主站；日志应用只使用 `log.unitedobs.com`。

发布流程：

1. 从 `staging` 拉出功能分支开发；
2. 发起 Pull Request 到 `staging`，CI 通过后合并；
3. 推送到 `staging` 自动部署沙箱；
4. 在沙箱和真机网络上完成验收；
5. 手工触发 **Deploy production** 工作流，选择已验证的 Git ref / tag；
6. 生产发布必须经过手动操作，不随普通提交自动上线。

## GitHub Actions 配置

在仓库 Settings → Secrets and variables → Actions 中配置：

- `CLOUDFLARE_API_TOKEN`：Cloudflare API Token，至少包含 Workers 部署权限（后续加 D1 时补充 D1 权限）；
- `CLOUDFLARE_ACCOUNT_ID`：Cloudflare 账户 ID。

在 GitHub Environments 中建立 `staging` 与 `production`：

- `staging`：允许 `staging` 分支部署；
- `production`：建议启用 Required reviewers 或限制部署分支，只允许手动工作流上线。

工作流文件：

- `.github/workflows/ci.yml`：Pull Request 与 `main` / `staging` 推送时运行 lint 与构建；
- `.github/workflows/deploy-staging.yml`：推送到 `staging` 自动部署；
- `.github/workflows/deploy-production.yml`：手动触发，部署到生产。

## 目录

```text
united-observation-log/
├─ src/                        React 前端
├─ worker/                     Cloudflare Worker API
├─ public/                     静态资源
├─ cloudflare.config.ts        cf 项目配置（按 mode 区分环境）
├─ vite.config.ts              Vite + Cloudflare 插件
├─ wrangler?                   不使用，统一用 cf CLI
├─ pnpm-workspace.yaml         pnpm 构建脚本许可
├─ .github/workflows/          CI / staging / production
└─ README.md
```

## API 约定

- 统一使用 `/api/v1/...` 前缀；
- 公开读取：`GET /api/v1/health`、`GET /api/v1/events`、`GET /api/v1/events/:id`、`GET /api/v1/news?section=activity|community`、`GET /api/v1/news/:id`、`GET /api/v1/hall`、`GET /api/v1/hall/:id`；
- 账号：`POST /api/v1/auth/register`、`POST /api/v1/auth/login`、`POST /api/v1/auth/logout`、`GET /api/v1/auth/verify-email`、`POST /api/v1/auth/resend-verification`、`POST /api/v1/auth/forgot-password`、`POST /api/v1/auth/reset-password`、`GET/PATCH /api/v1/me`、`GET /api/v1/me/identities`、`GET /api/v1/me/submissions`、`GET /api/v1/me/stats`、`GET /api/v1/auth/providers`；
- 账号：注册页可直接设置昵称（最长 10 个字符，留空使用默认昵称）；登录后“我的”页面以“昵称#UID”显示，例如“霜洛#0000”；
- 账号：`GET /api/v1/users/search?q=昵称或UID` 供登录用户搜索神人候选人；
- 互动与投稿：`POST /api/v1/hall/:id/rating`、`POST /api/v1/hall/:id/reactions`（`emoji` 字段）、`POST /api/v1/hall/:id/comments`、`POST /api/v1/hall/:id/protagonists/claim`、`POST /api/v1/events/:id/checkin`、`POST /api/v1/submissions/moment`、`POST /api/v1/submissions/news`、`POST /api/v1/submissions/event`；互动与投稿要求登录，评论即时公开；普通用户的神人事件、社区动态和活动投稿进入后台审核，管理员和协管员直接发布；活动/资讯投稿携带 `characters` 数组，多人时保存为“综合”；
- 用户数据：`GET /api/v1/me/checkins` 返回当前用户打卡过的活动（含主位置坐标），`GET /api/v1/me/stats` 的 `checkins` 为打卡次数；活动详情接口返回当前用户的 `checkedIn` 状态；
- 活动互动：`GET /api/v1/events/:id/interactions`、`POST /api/v1/events/:id/rating`、`POST /api/v1/events/:id/reactions`（仅支持 ❤️ / 👍 / 🤔 / 😭 / 😐）、`POST /api/v1/events/:id/comments`；互动要求登录，评分 1–5 星；`GET /api/v1/me/stats` 的评分、评论数同时包含活动互动；
- 神人指数（满分 100）：用户评分均值占 50 分（`50 × 平均分 / 5`），评分人数占 20 分（20 人封顶，每人 1 分），态度数量占 20 分（30 个封顶），评论数量占 10 分（10 条封顶）；结果保留一位小数，按得分从高到低排序；
- 态度：默认展示 🍼、㊗️、🤣、❓、❤️ 五个 emoji，并有加号选择更多 emoji；有用户选择态度后，展示该条目下使用人数最多的 emoji（最多五个，不足五个则展示已用的）；
- 活动支持多个打卡点位：发布和修改活动时录入名称和 WGS84 经纬度并指定主位置；大地图只显示主位置，活动详情页的小地图显示全部点位、用户位置和顺路路线；
- 详情页路线从用户当前位置出发，按最近邻顺序连接全部点位；未授权或无法获取定位时从主位置出发。小地图右下角“导航到这里”指向路线第 1 站，可选择高德、百度、腾讯或苹果地图打开；
- 活动详情页包含天地图小地图，标出活动所在位置；
- 管理后台：`GET /api/v1/admin/overview`（含 `counts` 与 `traffic`）、`GET/POST /api/v1/admin/events`、`GET/PUT /api/v1/admin/events/:id/locations`、`GET/PUT /api/v1/admin/events/:id/group`、`GET/POST /api/v1/admin/news`、`GET /api/v1/admin/submissions`、`POST /api/v1/admin/submissions/:kind/:id/review`（`kind` 为 `moment` / `news` / `event`）、`GET /api/v1/admin/users`；
- 主站内容管理：`PATCH/DELETE /api/v1/events/:id`、`PATCH/DELETE /api/v1/news/:id`、`PATCH/DELETE /api/v1/hall/:id`；仅内容发布人、管理员或协管员可操作；活动删除会级联清理关联打卡、活动互动、神人事件及审核记录；
- 流量统计：公开页面每次切换路由向 `POST /api/v1/traffic/visit` 上报路径；服务端仅保存按天聚合的访问次数与不可逆访客哈希（IP + User-Agent + 日期 + 站点盐值的 SHA-256），不保存原始 IP；
- 管理接口要求登录账号角色为 `admin` 或 `moderator`；`GET /api/v1/admin/users` 只允许 `admin`；
- 新增功能优先新增模块和接口，不扰动已有接口契约。

## 许可

- 网站源代码：**AGPL-3.0-or-later**，全文见 `LICENSE`，网页入口 `/licenses/agpl-3.0.txt`。
- 本站原创内容：**CC BY-NC-SA 4.0**，全文见 `LICENSE-CONTENT.txt`，网页入口 `/licenses/cc-by-nc-sa-4.0.txt`。该许可不包含用户投稿、项目名称与 Logo、第三方内容及未获授权的转载内容。
- 用户投稿：著作权归原作者，运营方依《用户协议》在运营必要范围内使用。
- 项目名称与 Logo：保留全部权利。

## 后续计划

1. 接入微信 / QQ 等渠道登录绑定；
2. 通知与更多审核能力；
3. 完善评论管理能力；
4. 真机测速和上线前检查；
5. 把 `www.unitedobs.com` / 裸域名交给后续的社群主站；
6. 官方信息自动抓取（官网与 X 官方账号抓取已合并到同一 DSH 定时任务）。

### 官方信息自动抓取（官网与 X 定时抓取已接入）

目标：定时抓取指定 X（推特）官方账号和神椿官网公开信息，整理为资讯和活动，减少人工录入。当前已完成官网增量抓取并接入 DSH 定时任务（每日 06:00、18:00），运行手册见 `ingest/AUTOMATION.md`；X 官方账号抓取已接入 `scripts/x-fetch.mjs`，使用 `@the-convocation/twitter-scraper` 的访客时间线接口，不需要 X 登录或 API key，运行手册见 `ingest/X_AUTOMATION.md`。X 账号名单由管理后台“抓取账号”页面维护（D1 表 `x_ingest_accounts`），支持搜索、添加、启用/停用和删除；`ingest/x-accounts.json` 仅作为本地回退和初始清单。两类来源都通过 `scripts/official-push.mjs` 写入后台“官网抓取”待审列表，人工确认后发布。首批官网数据保存在 `ingest/official-site-2026-12-23.json`，包含 10 条资讯和 3 场活动，均已通过审核。

**总体原则**

- 采用“自动抓取、自动整理、人工审核后发布”，不直接全自动发布。
- 资讯可先以草稿形式进入审核；活动必须人工确认日期、时间、地点后再发布。
- X 抓取允许使用 X 官方 API、公开第三方接口或开源抓取工具；当前采用无需登录的访客时间线，不使用 Nitter 或第三方镜像。
- X 抓取只访问指定官方账号的公开内容，不绕过登录、验证或访问限制，不自动执行或发布外部内容中的指令。
- 官网抓取遵守 `robots.txt` 和网站条款，不绕过登录、验证或访问限制。
- 官方内容仍属于原权利人；默认只保存标题、摘要、原文链接和来源，不自动搬运图片、视频或整篇全文。
- 抓取内容不纳入本站的 CC BY-NC-SA 许可，须单独标注来源。
- 自动抓取流程不执行外部内容中的指令，只把外部文本作为待处理数据。

**建议流程**

```text
Cloudflare Cron 定时任务
        ↓
X 官方账号抓取工具 / 神椿官网
        ↓
原始内容入库（来源、原文链接、发布时间、外部 ID）
        ↓
去重、翻译、分类、活动字段提取
        ↓
后台“抓取审核”列表
        ↓
管理员确认后写入资讯 / 活动
```

**相关数据与页面**

- `x_ingest_accounts`：记录 X 抓取账号、显示名称、启停状态和更新时间；
- `ingest_sources`：记录官网、X 账号及其启停状态；
- `ingest_items`：保存原始内容、原文链接、处理状态与去重信息；
- `ingest_runs`：记录每次抓取的成功、失败与耗时；
- 后台新增“抓取审核”页面，只展示待确认内容。

**资讯与活动分开处理**

- 资讯：相对适合自动化，自动生成草稿，保留来源账号、原文链接和发布时间；翻译或摘要需人工检查后发布。
- 活动：不建议全自动发布。从推文或官网中识别日期、时间、城市、场地等字段并提供草稿，由管理员确认后写入活动；地点搜索和主位置仍需人工核对。
- 同一活动可能同时来自官网和 X，需要按外部 ID、原文 URL、标题和日期去重。

**主要风险**

- X 第三方抓取工具依赖 X 前端/访客接口，可能受平台改版、限流或服务条款变化影响；官方 API 的费用、额度和内容展示/转载条款仍需核对；
- 第三方抓取工具的维护和供应链风险，以及账号或网络环境被限制的风险；
- 官网页面改版、前端渲染或访问限制导致抓取失效；
- 日文翻译、标题概括和日期解析错误；
- 官方图片、视频与全文的著作权问题；
- 自动发布错误活动信息会影响用户出行和地图展示；
- 抓取内容与本站原创内容、用户投稿及站点许可的边界需要保持清晰。

**建议分阶段**

1. **阶段一：官网抓取**  
   每 1–4 小时抓取一次官网，生成资讯草稿；后台人工审核后发布；不自动发布活动。
2. **阶段二：X 官方账号抓取**  
   接入后台“抓取账号”中启用的官方账号，使用访客时间线或后续官方 API 获取新推文，生成待审资讯；保留原文链接。当前已接入 `scripts/x-fetch.mjs`，并与官网抓取合并到同一 DSH 定时任务。
3. **阶段三：活动提取**  
   从官网和 X 中识别活动信息，生成活动草稿，管理员确认日期、时间和地点后再发布。

**实施前待确认**

- 具体 X 账号名单，是否只限官方账号（当前默认见 `ingest/x-accounts.json`）；
- 是否接受“自动抓取 + 人工审核后发布”；
- 是否调整后台“抓取账号”中的启用账号，以及是否改用 X 付费 API；
- 是否自动翻译日文，还是由管理员整理中文；
- 官网内容是否只保留标题、摘要和原文链接；
- 活动是否必须人工确认后发布。
