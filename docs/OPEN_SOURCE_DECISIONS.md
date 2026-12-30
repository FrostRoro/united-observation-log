# 开源组件决策记录

格式见 `docs/OPEN_SOURCE_SOURCING.md`。只记录已经检索或评估过的方向；未评估的候选不写成结论。

## 2026-12-28 — 登录/注册人机验证（已采用）

- 需求：注册与登录表单加入 Cloudflare Turnstile 人机验证，服务端校验 token；注册同时增加确认密码。
- 候选：
  - **Cloudflare Turnstile 官方客户端脚本 + Siteverify API**：官方维护，免费，支持托管/非交互模式、主题、语言和动作（action）；需要自己写脚本加载与重置逻辑。
  - [marsidev/react-turnstile](https://github.com/marsidev/react-turnstile)：MIT，v1.7.0，约 882 stars，最近推送 2026-12-24；自动注入官方脚本，提供 React 组件和 `reset()`/`getResponse()` 实例方法，peer 支持 React 17/18/19，压缩后约 6.3 KB。
  - [Le0Developer/react-turnstile](https://github.com/Le0Developer/react-turnstile)：MIT，v1.1.5，约 160 stars，最近推送 2026-01-30；更轻量，API 更简单，但维护频率和功能完整度低于 marsidev 版本。
- 结论：**采用 `@marsidev/react-turnstile` 1.7.0 封装官方 Turnstile 组件，服务端直接调用 Cloudflare Siteverify API**。
- 采用理由：官方方案是唯一能保证验证有效性和长期兼容性的实现基础；marsidev 封装维护活跃、支持当前 React 19，减少脚本加载、重置和 SSR/重试处理的重复代码；Le0Developer 版本功能较少且更新较慢。
- 迁移范围：新增 `TurnstileField` 组件，主站登录/注册页和管理后台登录页接入；Worker 新增 `/api/v1/auth/config`，注册与登录接口强制校验 token；注册接口增加 `confirmPassword` 一致性校验。
- 验证方式：使用 Cloudflare 测试 sitekey/secret 在本地验证通过/失败路径；在 staging 用真实 widget 验证注册、登录、失败后重置，以及管理后台登录。测试密钥只用于本地开发，生产与 staging 使用各自 widget。
- 许可证与合规备注：`@marsidev/react-turnstile` 为 MIT；Turnstile 本身由 Cloudflare 提供，需在 Cloudflare 控制台创建 widget 并配置域名。Turnstile secret 仅作为 Worker secret 保存，不进入前端源码或仓库。

## 2026-12-28 — 图片前端压缩（已采用）

- 需求：在上传前对 JPG/PNG/WebP 做浏览器端缩放和压缩，降低 R2 存储与首屏加载压力。
- 候选：
  - [Donaldcwl/browser-image-compression](https://github.com/Donaldcwl/browser-image-compression)：MIT，约 1.7k stars，2.0.2；支持目标文件大小自适应、Web Worker、EXIF 方向、WebP。
  - [fengyuanchen/compressorjs](https://github.com/fengyuanchen/compressorjs)：MIT，约 5.8k stars，1.4.0，维护活跃；但本身按固定质量压缩，要达到 1MB 目标需要额外写尺寸/质量循环。
  - [nodeca/pica](https://github.com/nodeca/pica)：MIT，约 4.1k stars，维护活跃；优势是高画质缩放，不是按目标文件大小压缩。
- 结论：**采用 browser-image-compression 2.0.2**，并用本地 `libURL` 替代默认的 jsDelivr CDN，避免国内网络和离线场景依赖 CDN。
- 采用理由：直接支持 `maxSizeMB`，有 Web Worker 和 EXIF 处理，代码改动小；`compressorjs`/`pica` 需要额外实现目标文件大小循环。
- 迁移范围：`ImageUploadField` 在调用 `apiUploadImage` 前压缩；输入上限 10MB，目标约 1MB，安全上限 2MB；服务端同步收紧到 2MB。
- 验证方式：生成大尺寸高体积图片，在浏览器端上传，检查压缩后大小和上传结果。
- 实测结果：10.4MB、5000×3500 的 JPEG，在 staging 页面经 Web Worker 压缩为 3314×2319、886KB 的 WebP，保持宽高比；随后正常上传到 R2 并通过自定义域名访问。
- 许可证与合规备注：MIT；保留服务端文件头和类型校验；压缩不替代内容审核。

## 2026-12-28 — 活动封面裁剪

- 需求：活动封面上传后允许用户自行裁剪，用于活动卡片和详情页头图。
- 候选：
  - [ValentinH/react-easy-crop](https://github.com/ValentinH/react-easy-crop)：MIT，约 2.8k stars，6.3.0；React 组件，支持裁剪、缩放和固定宽高比。
  - [dominictobias/react-image-crop](https://github.com/dominictobias/react-image-crop)：ISC，约 4.1k stars，12.0.1；响应式，支持自由裁剪，但需要自己组织弹窗和缩放体验。
  - [fengyuanchen/cropperjs](https://github.com/fengyuanchen/cropperjs)：MIT，约 13.9k stars；功能更全，但 React 集成为命令式，接入成本更高。
- 结论：**采用 react-easy-crop**，活动封面按 16:9 裁剪；裁剪在压缩、上传之前完成。
- 采用理由：组件化、支持移动端拖动/缩放、体积可接受，直接符合活动封面的固定比例需求。
- 验证方式：上传活动封面，打开裁剪弹窗，调整位置/缩放后确认；检查输出宽高比和上传结果。
- 实测结果：2000×1500 的静态图在裁剪弹窗中按 16:9 裁剪，输出 2000×1125 WebP，压缩后 48KB，正常上传。
- 额外校验：动态 WebP 在打开裁剪弹窗之前即被拒绝，服务端也做 APNG / 动画 WebP 检测。
- 许可证与合规备注：MIT；依赖 normalize-wheel；保留裁剪前静态图校验。

## 2026-12-29 — 社区动态图片大图预览

- 需求：社区动态详情页的图片可点击查看大图，支持触屏滑动和键盘关闭。
- 候选：
  - [yet-another-react-lightbox](https://github.com/igordanchenko/yet-another-react-lightbox)：MIT，3.33.3，约 2.8k stars；支持 React 19，零运行时依赖，包体积约 253KB。
  - [react-photo-view](https://github.com/MinJieLiu/react-photo-view)：Apache-2.0，1.2.7，约 1.9k stars；支持手势和缩放，但历史 issue 较多。
  - [react-spring-lightbox](https://github.com/tim-soft/react-spring-lightbox)：MIT，约 246 stars；依赖 react-spring，性能与包体积成本更高。
- 结论：**采用 yet-another-react-lightbox 3.33.3**，仅在社区动态详情页按需加载，使用基础图片浏览能力和滑动手势。
- 许可证与合规备注：MIT；无运行时依赖；保留原有图片压缩与上传限制，不改变图片存储。

## 2026-12-30 — X 官方账号推文抓取（已采用）

- 需求：抓取指定 X 官方账号的公开推文，生成待审资讯；不改用 X 官方 API 付费档，不需要 X 登录。
- 候选：
  - [the-convocation/twitter-scraper](https://github.com/the-convocation/twitter-scraper)：MIT，0.22.3，约 644 stars，最近推送 2026-04-01；Node.js，访客时间线、单条推文和用户资料可在未登录状态下使用；搜索、登录等部分能力需要真实账号；npm 依赖约 66 个。
  - [ythx-101/x-tweet-fetcher](https://github.com/ythx-101/x-tweet-fetcher)：MIT，3.1.0，约 1,044 stars，最近推送 2026-11-12；Python CLI；单条推文走 FxTwitter，时间线/搜索依赖 Nitter 或浏览器，而 Nitter 已于 2026-10-09 归档，时间线路径维护风险高。
  - [vladkens/twscrape](https://github.com/vladkens/twscrape)：MIT，约 3.1k stars，最近推送 2026-12-25；Python，多账号轮换和限流处理较完整，但必须维护 X 账号池，账号封禁与凭据管理风险更高。
  - [d60/twikit](https://github.com/d60/twikit)：MIT，约 4.8k stars，最近推送 2026-03-10；Python，使用 X 内部接口并需要登录凭据，同样存在账号风险。
- 结论：**采用 `@the-convocation/twitter-scraper` 0.22.3 的访客时间线接口**，只读取 `ingest/x-accounts.json` 中启用的公开官方账号；不使用登录、搜索或发帖能力。
- 采用理由：Node.js 与现有 `scripts/*.mjs` 抓取流程一致；实测 `getTweets('jack', 5)`、`getTweet('20')`、`getProfile('jack')` 无需登录即可返回数据；不引入 Python 运行时，也不依赖已归档的 Nitter。`x-tweet-fetcher` 的时间线能力依赖 Nitter，`twscrape`/`twikit` 需要维护账号池，均不适合当前小规模官方账号抓取。
- 迁移范围：新增 `scripts/x-fetch.mjs`、`ingest/x-accounts.json`、`ingest/X_AUTOMATION.md`；通用化 `scripts/official-push.mjs`，按原始条目中的 `source_id` / `source_name` / `source_account_url` 写入 `ingest_sources` 和 `ingest_items`；README 的 X 只使用官方 API 规则改为允许第三方抓取工具。
- 验证方式：用测试账号运行访客时间线抓取并检查原始 JSON；用 staging D1 验证 X 来源推送、去重和清理；确认不下载图片/视频、不自动审核。
- 实测结果：`getTweets('jack', 5)` 返回 5 条推文；`getTweet('20')` 返回单条推文；`getProfile('jack')` 返回资料；`searchTweets('from:jack', 3)` 返回 `AuthenticationError: Scraper is not logged-in for search`，因此本接入不启用搜索。官方账号 `kamitsubaki_jp`、`uc_kamitsubaki`、`anm_kamitsubaki`、`VWP_virtual` 的访客时间线可读，`srd_kamitsubaki` 当前无可用推文；`kamitsubaki_eng` 默认停用。
- 许可证与合规备注：MIT；仅抓取公开推文和公开账号资料，不保存登录凭据或 cookies；保留原文链接与人工审核；X 前端接口和服务条款可能变化，需在维护时重新验证。第三方抓取不等同于官方 API，不承诺长期稳定性。

