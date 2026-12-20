# 联合观测日志

由 **神椿市联合观测站** 开发与维护的活动地图、观测记录与社区资讯平台。

> 命名约定：**站点/产品名称为“联合观测日志”**；**“神椿市联合观测站”是社群与开发运营主体**，不作为页面的主标题。英文产品名可用 United Observation Log。

> 非官方粉丝项目，与 KAMITSUBAKI STUDIO 及其关联方无关。项目中的活动、用户、评论、评分与资讯均为演示或用户生成内容，正式上线前需完成内容审核与合规确认。

## 当前状态

当前是 **v0.1.0 基础骨架**，已完成：

- React + Vite + TypeScript 前端；
- Cloudflare Workers API（`/api/v1/health`，会检查 D1 连接）；
- staging / production 两套 D1 数据库，首个核心表结构已应用到 staging；
- `cf` CLI 工程配置，按 `mode` 绑定不同 Worker 与 D1；
- GitHub Actions：CI、staging 自动部署、production 手动发布；
- GitHub 仓库与基础部署文档。

staging 已部署并绑定到 `https://staging.unitedobs.com`。`workers.dev` 在中国大陆网络下可能无法访问，验收请使用 staging 自定义域名。

尚未接入：登录、真实活动数据、地图、评论/投稿等业务功能。下一步会按模块逐步加入。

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

## 技术栈

- 前端：React 19 + Vite 8 + TypeScript
- 部署：Cloudflare Workers + Workers Static Assets
- CLI：Cloudflare `cf` CLI（不使用 Wrangler 配置文件）
- 数据库：Cloudflare D1（下一步接入）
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
| 沙箱 | `staging` | staging | `united-observation-log-staging` | `staging.unitedobs.com`（已绑定） |
| 生产 | `main` / tag | production | `united-observation-log` | `log.unitedobs.com`（已绑定） |

`www.unitedobs.com` 与 `unitedobs.com` 目前暂时 301 跳转到 `log.unitedobs.com`；以后社群主站建立时，再把这两个 hostname 从日志 Worker 上解绑并交给主站。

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
- 当前接口：`GET /api/v1/health`；
- 后续模块：认证、活动、打卡、神人事件、评分、评论、资讯、投稿、审核、管理员；
- 新增功能优先新增模块和接口，不扰动已有接口契约。

## 后续计划

1. 创建 staging / production 两个 D1 数据库，加入首个迁移与种子数据；
2. 迁移活动、地图、资讯与神人榜数据；
3. 加入登录与权限体系；
4. 实现打卡、评分、表情、评论、投稿与审核后台；
5. 已完成 `log.unitedobs.com` 绑定；后续把 `www.unitedobs.com` / 裸域名切换为社群主站，并完成真机测速和上线前检查。
