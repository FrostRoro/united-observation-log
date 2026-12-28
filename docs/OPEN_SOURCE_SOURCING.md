# GitHub 开源组件选型与接入流程

这份文档用于把“先找 GitHub 上更成熟的方案”变成可重复执行的流程，避免每次从零实现已经成熟的地图、图片、日历、后台和表单组件。

## 1. 什么时候必须先检索

以下需求在自研之前必须先做候选检索：

- 地图、底图、定位、地理编码、路线规划、点位聚合；
- 图片选择、压缩、裁剪、旋转、图库、灯箱、多图九宫格、上传队列；
- 日历、月/周视图、日程选择、时间轴；
- 后台管理、数据表格、筛选器、审核队列、表单校验；
- 弹窗、半屏抽屉、底部浮层、Toast、下拉菜单；
- Markdown/富文本编辑器、代码编辑器、日期选择器；
- 拖拽、排序、虚拟列表、无限滚动；
- 认证、权限、国际化、主题、动画等通用基础能力。

如果已有自研实现，也可以检索；但是否替换要比较迁移成本，而不是为了替换而替换。

## 2. 检索方法

仓库自带无额外依赖的检索脚本：

```bash
pnpm github:sourcing "browser image compression"
pnpm github:sourcing "react calendar" --language TypeScript
pnpm github:sourcing "react admin dashboard" --limit 15
```

脚本只检索仓库元数据（stars、许可证、最后推送、issue 数等），不代替后续验证。设置 `GITHUB_TOKEN` 可提高 GitHub API 限额。

建议同时做以下检查：

1. 搜索英文关键词和项目名，例如 `image compression browser`、`react image crop`、`react calendar`、`map lib`、`admin dashboard`；
2. 看 GitHub 官方仓库、README、Releases、npm 包名和实际维护频率；
3. 看 Issues/Pull Requests 是否长期无人处理；
4. 看 npm 周下载量、最新版本日期和依赖树；
5. 看浏览器端包体积、是否依赖 Node API、是否支持当前 React 19 / Vite / Cloudflare Workers；
6. 看是否能在现有深浅色、圆角毛玻璃视觉体系中定制，而不是强行引入一套不协调的 UI；
7. 检查许可证和传递依赖许可证；
8. 涉及地图、图片上传或用户数据时，额外检查国内地理信息合规、隐私、数据出境和第三方追踪。

## 3. 评估矩阵

每个候选至少按以下维度打分。这里只记录结论，不需要为了评分制造长篇报告。

| 维度 | 关注点 |
|---|---|
| 功能匹配 | 是否直接覆盖需求；是否需要大量二次开发 |
| 维护状态 | 最近提交、发版频率、issue 响应、是否归档 |
| 许可证 | 与 AGPL-3.0-or-later 项目兼容；无许可证代码不直接复制 |
| 安全 | 依赖数量、已知漏洞、上传/解析/富文本等攻击面 |
| 架构适配 | React 19、Vite、TypeScript、Cloudflare Worker、静态部署 |
| 体积与性能 | gzip 后体积、是否引入重型依赖、是否阻塞主线程 |
| 视觉适配 | 能否使用当前变量和组件外观；移动端与深色模式 |
| 可访问性 | 键盘、焦点、ARIA、屏幕阅读器 |
| 数据与合规 | 是否上传用户数据、是否有追踪、地图/图片是否合规 |
| 迁移成本 | 现有页面、类型、样式的改动范围 |
| 成本 | 免费额度、长期费用、CDN/存储/API 费用 |

## 4. 许可证注意事项

本项目是 AGPL-3.0-or-later：

- MIT、ISC、BSD-2-Clause、BSD-3-Clause、Apache-2.0 通常优先考虑；
- GPL、AGPL、LGPL、SSPL、商业限制许可证，以及没有明确许可证的仓库，先确认兼容性，不要直接引入；
- 不要只看仓库顶层 LICENSE，还要看子目录、字体、图标、地图瓦片、图片素材和传递依赖；
- 引入依赖后保留版权和许可证声明，必要时补充第三方声明文件；
- 本流程不是法律意见，涉及 AGPL 传染范围或商业使用时应做进一步确认。

## 5. 结论规则

优先顺序：

1. **直接采用官方 npm 包或仓库**：功能匹配、维护活跃、许可证兼容、视觉可定制、体积可接受；
2. **采用较小的核心库 + 自己包一层业务组件**：例如用成熟库处理压缩、拖拽或路由，自己保留项目视觉和数据规则；
3. **混合方案**：例如地图底图/路线与图片压缩分别使用不同库；
4. **自研**：只有候选明显不适配、维护已停滞、体积/安全成本过高，或需求极特殊时才选择；
5. **暂缓**：当前不实现，保留候选和评估结果。

不因“自己写得更可控”就拒绝成熟方案，也不因“GitHub 上有”就引入不兼容或无人维护的依赖。

## 6. 接入要求

- 用 `pnpm add` 安装，保留锁定版本和许可证；
- 先在小范围页面接入，验证桌面、移动、深浅色和错误态；
- 不直接把第三方组件默认样式铺满整站，优先用项目变量包装；
- 对图片压缩、上传、地图等组件，保留当前服务端校验和审核流程；
- 引入地图/图片库时检查 Cloudflare Worker 和浏览器兼容性，不把 Node-only 库打进前端；
- 若仓库需要外部 API key，必须通过环境变量或 Worker secret 管理，不写入前端源码；
- 为关键选型补一条决策记录。

## 7. 决策记录格式

```md
## YYYY-MM-DD — 需求名称

- 需求：
- 候选：
  - repo/npm 包（许可证、最近发版、star 数）
  - repo/npm 包（许可证、最近发版、star 数）
- 结论：采用 / 自研 / 暂缓
- 采用或放弃理由：
- 迁移范围：
- 验证方式：
- 许可证与合规备注：
```

## 8. 当前候选雷达

以下只是候选方向，尚未完成评估或接入；后续真正实现对应功能时，先按本流程评估，不要直接把“候选”当成“已选定”。

### 地图

- Leaflet（当前使用，BSD-2-Clause）
- MapLibre GL JS（BSD-3-Clause，矢量地图与自定义样式）
- React Leaflet / React Map GL（React 封装）
- 高德地图世界地图（国内合规与海外覆盖需要商务确认）
- 天地图（当前国内底图来源，海外 POI/路线覆盖有限）

### 图片压缩、上传与图库

- browser-image-compression
- compressorjs
- pica
- react-dropzone / Uppy（上传队列）
- yet-another-react-lightbox / react-photo-album（图库展示）

### 日历

- FullCalendar
- react-big-calendar

### 后台与表单

- refine
- react-admin
- shadcn/ui
- Ant Design / Pro Components
- React Hook Form + Zod

### 浮层与交互

- Radix UI
- Vaul
- React Aria

### 路由与通用能力

- React Router
- TanStack Query
- `@dnd-kit`
- `react-i18next`

后续每评估完一个方向，就把结论写入 `docs/OPEN_SOURCE_DECISIONS.md`。
